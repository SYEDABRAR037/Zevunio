import "server-only";

import { lookup } from "node:dns/promises";
import { createConnection, type Socket } from "node:net";
import { isIP } from "node:net";

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
const MAX_REPLY_BYTES = 4_096;
const CHUNK_BYTES = 64 * 1024;

export type ClamAvScanResult =
  | { allowed: true; status: "clean" }
  | { allowed: false; status: "infected" | "disabled" | "invalid" | "unavailable" | "scanner_error" };
export type ClamAvHealth = { available: boolean; signaturesUpdatedAt: string | null };

export type ClamAvConfig = {
  enabled: boolean;
  host?: string;
  port?: number;
  timeoutMs?: number;
  maxBytes?: number;
};

export function clamAvConfigFromEnvironment(env: NodeJS.ProcessEnv = process.env): ClamAvConfig {
  const port = Number(env.ZEVUNIO_CLAMAV_PORT ?? "3310");
  const timeoutMs = Number(env.ZEVUNIO_CLAMAV_TIMEOUT_MS ?? "5000");
  return {
    enabled: env.ZEVUNIO_MALWARE_SCAN_ENABLED === "true",
    host: env.ZEVUNIO_CLAMAV_HOST,
    port: Number.isInteger(port) ? port : -1,
    timeoutMs: Number.isInteger(timeoutMs) ? timeoutMs : -1,
    maxBytes: DEFAULT_MAX_BYTES,
  };
}

function privateAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const parts = address.split(".").map(Number);
    return parts[0] === 10
      || parts[0] === 127
      || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31)
      || (parts[0] === 192 && parts[1] === 168);
  }
  if (family === 6) {
    const normalized = address.toLowerCase().split("%")[0];
    return normalized === "::1" || normalized.startsWith("fc") || normalized.startsWith("fd") || /^fe[89ab]/.test(normalized);
  }
  return false;
}

async function resolvedPrivateAddresses(host: string): Promise<Array<{ address: string; family: 4 | 6 }> | null> {
  if (isIP(host)) return privateAddress(host) ? [{ address: host, family: isIP(host) as 4 | 6 }] : null;
  const normalized = host.toLowerCase().replace(/\.$/, "");
  if (normalized !== "localhost" && normalized !== "clamav" && normalized !== "clamd" && !normalized.endsWith(".internal")) return null;
  try {
    const records = await lookup(host, { all: true, verbatim: true });
    if (!records.length || records.some((record) => !privateAddress(record.address))) return null;
    return records.map((record) => ({ address: record.address, family: record.family as 4 | 6 }));
  } catch {
    return null;
  }
}

function socketScan(address: { address: string; family: 4 | 6 }, port: number, input: Uint8Array, timeoutMs: number): Promise<"clean" | "infected" | "error"> {
  return new Promise((resolve) => {
    let socket: Socket | null = null;
    let response = Buffer.alloc(0);
    let settled = false;
    const finish = (result: "clean" | "infected" | "error") => {
      if (settled) return;
      settled = true;
      socket?.destroy();
      resolve(result);
    };
    try {
      socket = createConnection({ host: address.address, family: address.family, port });
      socket.setTimeout(timeoutMs, () => finish("error"));
      socket.once("error", () => finish("error"));
      socket.once("connect", () => {
        try {
          socket?.write(Buffer.from("zINSTREAM\0", "ascii"));
          for (let offset = 0; offset < input.byteLength; offset += CHUNK_BYTES) {
            const part = Buffer.from(input.buffer, input.byteOffset + offset, Math.min(CHUNK_BYTES, input.byteLength - offset));
            const size = Buffer.allocUnsafe(4);
            size.writeUInt32BE(part.length);
            socket?.write(size);
            socket?.write(part);
          }
          const end = Buffer.alloc(4);
          end.writeUInt32BE(0);
          socket?.end(end);
        } catch {
          finish("error");
        }
      });
      socket.on("data", (chunk: Buffer) => {
        response = Buffer.concat([response, chunk]);
        if (response.length > MAX_REPLY_BYTES) return finish("error");
        if (!response.includes(0) && !response.includes(10)) return;
        const text = response.toString("utf8").replace(/[\0\n]+$/, "").trim();
        if (/\bFOUND$/.test(text)) finish("infected");
        else if (/\bOK$/.test(text)) finish("clean");
        else finish("error");
      });
      socket.once("end", () => { if (!settled) finish("error"); });
    } catch {
      finish("error");
    }
  });
}

function socketVersion(address: { address: string; family: 4 | 6 }, port: number, timeoutMs: number): Promise<string | null> {
  return new Promise((resolve) => {
    let socket: Socket | null = null;
    let response = Buffer.alloc(0);
    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      socket?.destroy();
      resolve(value);
    };
    try {
      socket = createConnection({ host: address.address, family: address.family, port });
      socket.setTimeout(timeoutMs, () => finish(null));
      socket.once("error", () => finish(null));
      socket.once("connect", () => socket?.write(Buffer.from("zVERSION\0", "ascii")));
      socket.on("data", (chunk: Buffer) => {
        response = Buffer.concat([response, chunk]);
        if (response.length > MAX_REPLY_BYTES) return finish(null);
        if (response.includes(0) || response.includes(10)) {
          const value = response.toString("utf8").replace(/[\0\r\n]+$/, "").trim();
          finish(value || null);
        }
      });
      socket.once("end", () => { if (!settled) finish(null); });
    } catch {
      finish(null);
    }
  });
}

/**
 * Query clamd's documented VERSION command and parse its signature database
 * timestamp. A responding daemon without a parseable database timestamp is
 * available but cannot satisfy the quarantine freshness gate.
 */
export async function inspectClamAvHealth(config: ClamAvConfig): Promise<ClamAvHealth> {
  if (!config.enabled) return { available: false, signaturesUpdatedAt: null };
  const timeoutMs = config.timeoutMs ?? 5_000;
  const port = config.port ?? 3310;
  if (!config.host || !Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30_000
      || !Number.isInteger(port) || port < 1 || port > 65_535) {
    return { available: false, signaturesUpdatedAt: null };
  }
  const addresses = await resolvedPrivateAddresses(config.host);
  if (!addresses) return { available: false, signaturesUpdatedAt: null };
  for (const address of addresses) {
    const response = await socketVersion(address, port, timeoutMs);
    if (!response) continue;
    const match = /^ClamAV\s+[^/\s]+\/\d+\/(.+)$/i.exec(response);
    // CVD/CLD timestamps are emitted without a timezone. Interpret the
    // signature build timestamp as UTC so health checks do not depend on the
    // web process's host timezone.
    const parsed = match ? Date.parse(`${match[1]} UTC`) : NaN;
    return { available: true, signaturesUpdatedAt: Number.isFinite(parsed) ? new Date(parsed).toISOString() : null };
  }
  return { available: false, signaturesUpdatedAt: null };
}

/**
 * Stream bytes to a private clamd endpoint using the documented INSTREAM
 * framing. Only a valid `stream: OK` reply permits promotion. No daemon error,
 * timeout, misconfiguration, or disabled switch may be treated as clean.
 */
export async function scanWithClamAvInstream(bytes: Uint8Array, config: ClamAvConfig): Promise<ClamAvScanResult> {
  if (!config.enabled) return { allowed: false, status: "disabled" };
  const maxBytes = config.maxBytes ?? DEFAULT_MAX_BYTES;
  const timeoutMs = config.timeoutMs ?? 5_000;
  const port = config.port ?? 3310;
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0 || bytes.byteLength > maxBytes
      || !Number.isSafeInteger(maxBytes) || maxBytes <= 0
      || !Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30_000
      || !Number.isInteger(port) || port < 1 || port > 65_535 || !config.host) {
    return { allowed: false, status: "invalid" };
  }
  const addresses = await resolvedPrivateAddresses(config.host);
  if (!addresses) return { allowed: false, status: "invalid" };
  for (const address of addresses) {
    const result = await socketScan(address, port, bytes, timeoutMs);
    if (result === "infected") return { allowed: false, status: "infected" };
    if (result === "error") return { allowed: false, status: "unavailable" };
    if (result === "clean") return { allowed: true, status: "clean" };
  }
  return { allowed: false, status: "scanner_error" };
}

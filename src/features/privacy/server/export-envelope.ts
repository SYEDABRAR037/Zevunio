import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ENVELOPE_VERSION = "zevunio-personal-export-v1" as const;
const MAX_PLAINTEXT_BYTES = 16 * 1024 * 1024;
const AAD = Buffer.from(ENVELOPE_VERSION, "utf8");

export type EncryptedExportEnvelope = {
  version: typeof ENVELOPE_VERSION;
  algorithm: "AES-256-GCM";
  createdAt: string;
  expiresAt: string;
  nonce: string;
  authenticationTag: string;
  ciphertext: string;
};

function keyFromBase64(value: string): Buffer {
  if (!/^(?:[A-Za-z0-9+/]{4}){10}[A-Za-z0-9+/]{3}=?$/.test(value)) {
    throw new Error("Export encryption key is unavailable or invalid.");
  }
  const key = Buffer.from(value, "base64");
  if (key.length !== 32 || key.toString("base64") !== value) {
    throw new Error("Export encryption key is unavailable or invalid.");
  }
  return key;
}

/** Encrypts an export before any temporary object-store write. This module does not write files. */
export function encryptPersonalExport(
  payload: unknown,
  encodedKey: string,
  now = new Date(),
  ttlMs = 60 * 60 * 1000,
): EncryptedExportEnvelope {
  if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0 || ttlMs > 24 * 60 * 60 * 1000) {
    throw new Error("Export expiry is outside the permitted temporary window.");
  }
  const serialized = JSON.stringify(payload);
  if (typeof serialized !== "string") throw new Error("Export payload could not be serialized.");
  const plaintext = Buffer.from(serialized, "utf8");
  if (plaintext.length === 0 || plaintext.length > MAX_PLAINTEXT_BYTES) {
    throw new Error("Export payload is outside the supported size.");
  }
  const key = keyFromBase64(encodedKey);
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(AAD);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return {
    version: ENVELOPE_VERSION,
    algorithm: "AES-256-GCM",
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ttlMs).toISOString(),
    nonce: nonce.toString("base64"),
    authenticationTag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

/** Server-side test/worker primitive. Callers must check expiry and owner authorization separately. */
export function decryptPersonalExport(envelope: EncryptedExportEnvelope, encodedKey: string, now = new Date()): unknown {
  if (!envelope || typeof envelope !== "object" || envelope.version !== ENVELOPE_VERSION || envelope.algorithm !== "AES-256-GCM"
      || typeof envelope.createdAt !== "string" || typeof envelope.expiresAt !== "string"
      || typeof envelope.nonce !== "string" || typeof envelope.authenticationTag !== "string" || typeof envelope.ciphertext !== "string"
      || envelope.ciphertext.length > Math.ceil(MAX_PLAINTEXT_BYTES * 4 / 3) + 4) {
    throw new Error("Export envelope format is unsupported.");
  }
  const createdAt = Date.parse(envelope.createdAt);
  const expiresAt = Date.parse(envelope.expiresAt);
  if (!Number.isFinite(createdAt) || !Number.isFinite(expiresAt)
      || expiresAt <= createdAt || expiresAt - createdAt > 24 * 60 * 60 * 1000
      || now.getTime() >= expiresAt) throw new Error("Export has expired or has invalid timestamps.");
  const nonce = Buffer.from(envelope.nonce, "base64");
  const tag = Buffer.from(envelope.authenticationTag, "base64");
  if (nonce.length !== 12 || tag.length !== 16) throw new Error("Export envelope is invalid.");
  const decipher = createDecipheriv("aes-256-gcm", keyFromBase64(encodedKey), nonce);
  decipher.setAAD(AAD);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, "base64")), decipher.final()]);
  if (plaintext.length > MAX_PLAINTEXT_BYTES) throw new Error("Export envelope is outside the supported size.");
  return JSON.parse(plaintext.toString("utf8")) as unknown;
}

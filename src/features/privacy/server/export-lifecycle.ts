import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { buildPersonalDataExport } from "./personal-data-export";
import { decryptPersonalExport, encryptPersonalExport, type EncryptedExportEnvelope } from "./export-envelope";

const MAX_TTL_MS = 24 * 60 * 60 * 1000;
const CAPABILITY_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const REQUEST_KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

export type ExportRecord = {
  id: string;
  subjectUserId: string;
  state: "processing" | "ready" | "consumed" | "failed" | "expired";
  objectKey: string | null;
  keyVersion: string | null;
  capabilityHash: string | null;
  expiresAt: string;
  leaseToken: string | null;
};

/**
 * Implementations must provide transactional uniqueness and single-use consume
 * semantics. `begin` acquires an attempt lease, returning `created: true` for a
 * new or safely reclaimed failed/stale request. Active/ready/consumed requests
 * return `created: false`. The adapter must reclaim stale processing rows only
 * after their lease expires.
 */
export interface PersonalExportStore {
  begin(input: { subjectUserId: string; idempotencyHash: string; createdAt: string; expiresAt: string }): Promise<{ record: ExportRecord; created: boolean }>;
  reserveArtifact(requestId: string, input: { subjectUserId: string; leaseToken: string; objectKey: string; keyVersion: string; capabilityHash: string; expiresAt: string }): Promise<void>;
  markReady(requestId: string, leaseToken: string): Promise<void>;
  markFailed(requestId: string, leaseToken: string, code: "export_prepare_failed"): Promise<boolean>;
  readyForOwner(requestId: string, subjectUserId: string, capabilityHash: string): Promise<Pick<ExportRecord, "id" | "subjectUserId" | "objectKey" | "keyVersion" | "expiresAt"> | null>;
  consume(input: { requestId: string; subjectUserId: string; capabilityHash: string; now: string }): Promise<Pick<ExportRecord, "id" | "subjectUserId" | "objectKey" | "keyVersion" | "expiresAt"> | null>;
  expired(now: string, limit: number): Promise<Array<Pick<ExportRecord, "id" | "objectKey">>>;
  markExpired(requestId: string): Promise<void>;
  markCleanupRetry(requestId: string, code: "artifact_cleanup_failed"): Promise<void>;
}

/** The adapter must target a private bucket and use no-store, non-upserting writes. */
export interface PrivateExportStorage {
  putEncrypted(objectKey: string, bytes: Uint8Array): Promise<void>;
  getEncrypted(objectKey: string): Promise<Uint8Array>;
  remove(objectKey: string): Promise<void>;
  exists(objectKey: string): Promise<boolean>;
}

/** Key material is held outside Storage/SQL and addressed by non-secret version labels. */
export interface ExportKeyCustodian {
  activeVersion(): Promise<string>;
  keyForVersion(version: string): Promise<string>;
}

export interface ExportRateLimiter {
  /** Reserves one persistent UTC-day slot idempotently for this exact request. */
  allow(subjectUserId: string, idempotencyHash: string, now: string): Promise<boolean>;
}

export interface ExportAudit {
  write(event: "export_prepared" | "export_download_consumed" | "export_cleanup_retry" | "export_expired", requestId: string): Promise<void>;
}

export type ExportRequestResult =
  | { status: "ready"; requestId: string; expiresAt: string; downloadCapability: string; duplicate: false }
  | { status: ExportRecord["state"]; requestId: string; expiresAt: string; downloadCapability: null; duplicate: true };

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function assertRecentOwner(claims: Record<string, unknown>, subjectUserId: string, now: Date): void {
  const authTime = claims.auth_time;
  if (claims.sub !== subjectUserId || typeof authTime !== "number" || !Number.isSafeInteger(authTime)
      || authTime > Math.floor(now.getTime() / 1000) + 60
      || Math.floor(now.getTime() / 1000) - authTime > 900) {
    throw new Error("Recent authentication for this account is required.");
  }
}

function safeVersion(value: string): string {
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(value)) throw new Error("Export key version is invalid.");
  return value;
}

/**
 * Server-side lifecycle engine. Its adapters must be backed by transactional private
 * persistence and private Storage before an application route can call it. The
 * production gate intentionally remains closed in this source checkpoint.
 */
export async function preparePersonalDataExport(input: {
  enabled: boolean;
  policyApproved: boolean;
  policyVersion: string | null;
  claims: Record<string, unknown>;
  subjectUserId: string;
  source: Record<string, unknown> | (() => Promise<Record<string, unknown>>);
  idempotencyKey: string;
  now?: Date;
  ttlMs?: number;
  store: PersonalExportStore;
  storage: PrivateExportStorage;
  keys: ExportKeyCustodian;
  rateLimiter: ExportRateLimiter;
  audit: ExportAudit;
}): Promise<ExportRequestResult> {
  const now = input.now ?? new Date();
  const ttlMs = input.ttlMs ?? MAX_TTL_MS;
  if (!input.enabled) throw new Error("Personal-data export is disabled.");
  if (!input.policyApproved || !input.policyVersion || !/^[A-Za-z0-9._-]{1,80}$/.test(input.policyVersion)) {
    throw new Error("An approved export scope is required.");
  }
  assertRecentOwner(input.claims, input.subjectUserId, now);
  if (!REQUEST_KEY_PATTERN.test(input.idempotencyKey)) throw new Error("Export request identifier is invalid.");
  if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0 || ttlMs > MAX_TTL_MS) throw new Error("Export expiry is outside the permitted temporary window.");
  const expiresAt = new Date(now.getTime() + ttlMs).toISOString();
  const idempotencyHash = sha256(`zevunio-export-request-v1\0${input.subjectUserId}\0${input.idempotencyKey}`);
  if (!await input.rateLimiter.allow(input.subjectUserId, idempotencyHash, now.toISOString())) throw new Error("Export request rate limit reached.");
  const { record, created } = await input.store.begin({ subjectUserId: input.subjectUserId, idempotencyHash, createdAt: now.toISOString(), expiresAt });
  if (!created) return { status: record.state, requestId: record.id, expiresAt: record.expiresAt, downloadCapability: null, duplicate: true };

  let reservedObjectKey: string | null = null;
  try {
    // A retry may reclaim a request whose prior attempt uploaded an artifact but
    // crashed before publishing a ready state. Remove and confirm that old object
    // before replacing its reference.
    if (record.objectKey) {
      await input.storage.remove(record.objectKey);
      if (await input.storage.exists(record.objectKey)) throw new Error("previous_artifact_still_present");
    }
    const keyVersion = safeVersion(await input.keys.activeVersion());
    const key = await input.keys.keyForVersion(keyVersion);
    // Data collection happens only after the persistent rate reservation and
    // idempotent request lease are acquired. Duplicate requests therefore do
    // not repeat an expensive read of private account data.
    const source = typeof input.source === "function" ? await input.source() : input.source;
    const payload = buildPersonalDataExport(input.subjectUserId, input.subjectUserId, source, now);
    const envelope = encryptPersonalExport(payload, key, now, ttlMs);
    const capability = randomBytes(32).toString("base64url");
    const capabilityHash = sha256(`zevunio-export-download-v1\0${capability}`);
    const objectKey = `personal-exports/${randomBytes(24).toString("hex")}.enc`;
    if (!record.leaseToken) throw new Error("export_lease_missing");
    reservedObjectKey = objectKey;
    await input.store.reserveArtifact(record.id, {
      subjectUserId: record.subjectUserId,
      leaseToken: record.leaseToken,
      objectKey,
      keyVersion,
      capabilityHash,
      expiresAt: envelope.expiresAt,
    });
    await input.storage.putEncrypted(objectKey, Buffer.from(JSON.stringify(envelope), "utf8"));
    await input.store.markReady(record.id, record.leaseToken);
    await input.audit.write("export_prepared", record.id);
    return { status: "ready", requestId: record.id, expiresAt: envelope.expiresAt, downloadCapability: capability, duplicate: false };
  } catch {
    let failureOwned = false;
    try {
      if (record.leaseToken) failureOwned = await input.store.markFailed(record.id, record.leaseToken, "export_prepare_failed");
    } catch {
      // Keep the safe failure response. The durable lease can be reclaimed
      // after expiry if the failure-state write was interrupted.
    }
    if (failureOwned && reservedObjectKey) {
      try {
        await input.storage.remove(reservedObjectKey);
        if (await input.storage.exists(reservedObjectKey)) throw new Error("artifact_cleanup_unconfirmed");
      } catch {
        // The durable expiry cleanup queue is the final retry path. This object
        // key is unique to this attempt and cannot alias another request.
      }
    }
    throw new Error("Export preparation failed. No download was issued.");
  }
}

/** Capability is opaque, subject-bound, request-bound, expired, then atomically consumed. */
export async function consumePersonalDataExport(input: {
  enabled: boolean;
  policyApproved: boolean;
  claims: Record<string, unknown>;
  subjectUserId: string;
  requestId: string;
  capability: string;
  now?: Date;
  store: PersonalExportStore;
  storage: PrivateExportStorage;
  keys: ExportKeyCustodian;
  audit: ExportAudit;
}): Promise<unknown> {
  const now = input.now ?? new Date();
  if (!input.enabled || !input.policyApproved) throw new Error("Personal-data export is disabled.");
  assertRecentOwner(input.claims, input.subjectUserId, now);
  if (!/^[0-9a-f-]{36}$/i.test(input.requestId) || !CAPABILITY_PATTERN.test(input.capability)) throw new Error("Download capability is invalid or expired.");
  const capabilityHash = sha256(`zevunio-export-download-v1\0${input.capability}`);
  const candidate = await input.store.readyForOwner(input.requestId, input.subjectUserId, capabilityHash);
  if (!candidate || candidate.subjectUserId !== input.subjectUserId || !candidate.objectKey || !candidate.keyVersion || Date.parse(candidate.expiresAt) <= now.getTime()) {
    throw new Error("Download capability is invalid or expired.");
  }
  // Read and authenticate the encrypted artifact before atomically consuming
  // the one-use capability. Storage outages or corrupt artifacts do not burn a
  // valid capability before the server can produce a response.
  const raw = await input.storage.getEncrypted(candidate.objectKey);
  if (raw.byteLength > 24 * 1024 * 1024) throw new Error("Export artifact exceeds the supported size.");
  const envelope = JSON.parse(Buffer.from(raw).toString("utf8")) as EncryptedExportEnvelope;
  const payload = decryptPersonalExport(envelope, await input.keys.keyForVersion(candidate.keyVersion), now);
  const record = await input.store.consume({
    requestId: input.requestId,
    subjectUserId: input.subjectUserId,
    capabilityHash,
    now: now.toISOString(),
  });
  if (!record || record.id !== candidate.id || record.subjectUserId !== input.subjectUserId) {
    throw new Error("Download capability is invalid or expired.");
  }
  await input.audit.write("export_download_consumed", record.id);
  return payload;
}

/** Cleanup is idempotent and records a retry instead of claiming deletion on failure. */
export async function cleanupExpiredPersonalExports(input: {
  now?: Date;
  limit: number;
  store: PersonalExportStore;
  storage: PrivateExportStorage;
  audit: ExportAudit;
}): Promise<{ expired: number; retryable: number }> {
  if (!Number.isSafeInteger(input.limit) || input.limit < 1 || input.limit > 500) throw new Error("Cleanup batch size is invalid.");
  const rows = await input.store.expired((input.now ?? new Date()).toISOString(), input.limit);
  let expired = 0;
  let retryable = 0;
  for (const row of rows) {
    try {
      if (row.objectKey) {
        await input.storage.remove(row.objectKey);
        if (await input.storage.exists(row.objectKey)) throw new Error("object_still_present");
      }
      await input.store.markExpired(row.id);
      await input.audit.write("export_expired", row.id);
      expired += 1;
    } catch {
      await input.store.markCleanupRetry(row.id, "artifact_cleanup_failed");
      await input.audit.write("export_cleanup_retry", row.id);
      retryable += 1;
    }
  }
  return { expired, retryable };
}

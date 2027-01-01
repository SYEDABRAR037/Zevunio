import "server-only";

import { createHash, randomBytes } from "node:crypto";

export type UploadValidation = { accepted: true; decodedBytes: Uint8Array; detectedType: string } | { accepted: false };
export type MalwareScanOutcome = { status: "clean" | "infected" | "unavailable" | "invalid" | "scanner_error" };
export type ScannerHealth = { available: boolean; signaturesUpdatedAt: string | null };
type QuarantineRejectionReason = "unauthorized" | "invalid_content" | "scanner_unavailable" | "stale_signatures" | "infected" | "scanner_error";

/** Implementations must use private Storage and expose promoted objects only through reviewer checks. */
export interface QuarantineStorage {
  putQuarantine(objectKey: string, bytes: Uint8Array, detectedType: string): Promise<void>;
  promoteForAuthorizedReview(quarantineKey: string, reviewKey: string): Promise<void>;
  remove(objectKey: string): Promise<void>;
  exists(objectKey: string): Promise<boolean>;
  expired(now: string, limit: number): Promise<Array<{ objectKey: string }>>;
  markCleaned(objectKey: string): Promise<void>;
  enqueueCleanup(objectKey: string, safeCode: "scan_rejected_cleanup_failed" | "retention_cleanup_failed"): Promise<void>;
}

export interface QuarantineScanner {
  health(): Promise<ScannerHealth>;
  scan(bytes: Uint8Array): Promise<MalwareScanOutcome>;
}

export interface QuarantineAudit {
  write(event: "upload_quarantined" | "scan_rejected" | "scan_promoted" | "cleanup_retry" | "cleanup_complete", objectKeyDigest: string): Promise<void>;
}

export type QuarantineResult =
  | { status: "promoted_for_review" }
  | { status: "rejected"; reason: QuarantineRejectionReason; cleanupPending: boolean; auditPending?: true };

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
const MAX_SIGNATURE_AGE_MS = 24 * 60 * 60 * 1000;

function digestObjectKey(value: string): string {
  // Object keys are generated here. The audit receives a digest, never the key.
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Synthetic-ready quarantine operation. Caller must provide server-derived upload
 * authorization and a validator that decodes content. No client or direct Storage
 * route is added here. Scanner health and signature freshness are mandatory before
 * a private reviewer-only promotion can occur.
 */
export async function quarantineAndScanDocument(input: {
  authenticatedSubject: string | null;
  authorizedForUpload: boolean;
  bytes: Uint8Array;
  now?: Date;
  maxBytes?: number;
  maxSignatureAgeMs?: number;
  validate: (bytes: Uint8Array) => Promise<UploadValidation>;
  scanner: QuarantineScanner;
  storage: QuarantineStorage;
  audit: QuarantineAudit;
}): Promise<QuarantineResult> {
  const now = input.now ?? new Date();
  const maxBytes = input.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxSignatureAgeMs = input.maxSignatureAgeMs ?? MAX_SIGNATURE_AGE_MS;
  if (!input.authenticatedSubject || !input.authorizedForUpload) return { status: "rejected", reason: "unauthorized", cleanupPending: false };
  if (!(input.bytes instanceof Uint8Array) || input.bytes.byteLength === 0 || input.bytes.byteLength > maxBytes
      || !Number.isSafeInteger(maxBytes) || maxBytes <= 0) return { status: "rejected", reason: "invalid_content", cleanupPending: false };
  const validation = await input.validate(input.bytes);
  if (!validation.accepted || !(validation.decodedBytes instanceof Uint8Array) || validation.decodedBytes.byteLength === 0
      || validation.decodedBytes.byteLength > maxBytes || !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(validation.detectedType)) {
    return { status: "rejected", reason: "invalid_content", cleanupPending: false };
  }

  const quarantineKey = `quarantine/${randomBytes(24).toString("hex")}`;
  const reviewKey = `review/${randomBytes(24).toString("hex")}`;
  const keyDigest = digestObjectKey(quarantineKey);
  await input.storage.putQuarantine(quarantineKey, validation.decodedBytes, validation.detectedType);

  let rejection: QuarantineRejectionReason | null = null;
  try {
    await input.audit.write("upload_quarantined", keyDigest);
    const health = await input.scanner.health();
    const signatureTime = health.signaturesUpdatedAt ? Date.parse(health.signaturesUpdatedAt) : NaN;
    if (!health.available) rejection = "scanner_unavailable";
    else if (!Number.isFinite(signatureTime) || signatureTime > now.getTime() + 60_000
        || !Number.isSafeInteger(maxSignatureAgeMs) || maxSignatureAgeMs <= 0 || now.getTime() - signatureTime > maxSignatureAgeMs) rejection = "stale_signatures";
    else {
      const result = await input.scanner.scan(validation.decodedBytes);
      if (result.status === "infected") rejection = "infected";
      else if (result.status !== "clean") rejection = result.status === "unavailable" ? "scanner_unavailable" : "scanner_error";
    }
    if (!rejection) {
      await input.storage.promoteForAuthorizedReview(quarantineKey, reviewKey);
      await input.audit.write("scan_promoted", digestObjectKey(reviewKey));
      return { status: "promoted_for_review" };
    }
  } catch {
    rejection = "scanner_error";
  }

  let rejectionAuditFailed = false;
  try {
    await input.audit.write("scan_rejected", keyDigest);
  } catch {
    rejectionAuditFailed = true;
  }
  let cleanupPending = false;
  // A promotion can partially succeed before throwing, or be rolled back when
  // its success audit fails. Remove both opaque keys on every rejected path.
  for (const objectKey of [quarantineKey, reviewKey]) {
    const digest = digestObjectKey(objectKey);
    try {
      await input.storage.remove(objectKey);
      if (await input.storage.exists(objectKey)) throw new Error("object_still_present");
      await input.storage.markCleaned(objectKey);
    } catch {
      cleanupPending = true;
      await input.storage.enqueueCleanup(objectKey, "scan_rejected_cleanup_failed");
      try { await input.audit.write("cleanup_retry", digest); } catch { rejectionAuditFailed = true; }
    }
  }
  return {
    status: "rejected",
    reason: rejection ?? "scanner_error",
    cleanupPending,
    ...(rejectionAuditFailed ? { auditPending: true as const } : {}),
  };
}

/** Expired-object cleanup is bounded, verifies absence, and leaves failed work retryable. */
export async function cleanExpiredQuarantine(input: {
  now?: Date;
  limit: number;
  storage: QuarantineStorage;
  audit: QuarantineAudit;
}): Promise<{ cleaned: number; retryable: number }> {
  if (!Number.isSafeInteger(input.limit) || input.limit < 1 || input.limit > 500) throw new Error("Cleanup batch size is invalid.");
  const expired = await input.storage.expired((input.now ?? new Date()).toISOString(), input.limit);
  let cleaned = 0;
  let retryable = 0;
  for (const item of expired) {
    const digest = digestObjectKey(item.objectKey);
    try {
      await input.storage.remove(item.objectKey);
      if (await input.storage.exists(item.objectKey)) throw new Error("object_still_present");
      await input.storage.markCleaned(item.objectKey);
      await input.audit.write("cleanup_complete", digest);
      cleaned += 1;
    } catch {
      await input.storage.enqueueCleanup(item.objectKey, "retention_cleanup_failed");
      await input.audit.write("cleanup_retry", digest);
      retryable += 1;
    }
  }
  return { cleaned, retryable };
}

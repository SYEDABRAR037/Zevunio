import "server-only";

import { createHash, randomUUID } from "node:crypto";

const QUARANTINE_BUCKET = "zevunio-document-quarantine";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ScanGate = "clean" | "infected" | "unavailable";
type DocumentKind = "student" | "organisation";
type StorageClient = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown | null }>;
  storage: {
    from(bucket: string): {
      upload(path: string, bytes: Uint8Array, options: Record<string, unknown>): Promise<{ error: unknown | null }>;
      move(from: string, to: string, options?: { destinationBucket?: string }): Promise<{ error: unknown | null }>;
      remove(paths: string[]): Promise<{ error: unknown | null }>;
      list(path: string, options: { limit: number; search: string }): Promise<{ data: Array<{ name: string }> | null; error: unknown | null }>;
    };
  };
};

async function objectExists(client: StorageClient, bucket: string, path: string) {
  const slash = path.lastIndexOf("/");
  const { data, error } = await client.storage.from(bucket).list(path.slice(0, slash), {
    limit: 100,
    search: path.slice(slash + 1),
  });
  if (error) throw new Error("Quarantine Storage could not verify an object.");
  return data?.some((object) => object.name === path.slice(slash + 1)) ?? false;
}

/**
 * Persist a private quarantine record before object upload, then scan and move
 * only clean sanitized bytes into their existing private review bucket. Failure
 * states remain cleanup-eligible. No client receives a quarantine object path.
 */
export async function scanAndPromoteVerificationDocument(input: {
  client: StorageClient;
  subjectId: string;
  documentKind: DocumentKind;
  targetBucket: "student-verification" | "organisation-verification";
  targetPath: string;
  bytes: Uint8Array;
  scan: () => Promise<ScanGate>;
}): Promise<ScanGate> {
  const pathParts = input.targetPath.split("/");
  if (!UUID.test(input.subjectId) || !UUID.test(input.targetPath.split("/")[0] ?? "")
      || pathParts.length !== 2 || pathParts[0]?.toLowerCase() !== input.subjectId.toLowerCase()
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/i.test(pathParts[1] ?? "")
      || !(input.bytes instanceof Uint8Array) || input.bytes.byteLength < 1 || input.bytes.byteLength > 5 * 1024 * 1024
      || (input.documentKind === "student" && input.targetBucket !== "student-verification")
      || (input.documentKind === "organisation" && input.targetBucket !== "organisation-verification")) {
    return "unavailable";
  }

  const id = randomUUID();
  const objectPath = `pending/${id}.jpg`;
  const subjectDigest = createHash("sha256").update(`zevunio-document-quarantine:v1:${input.subjectId}`, "utf8").digest("hex");
  let promotionAttempted = false;
  const { data: created, error: createError } = await input.client.rpc("begin_document_quarantine", {
    p_id: id,
    p_subject_digest: subjectDigest,
    p_document_kind: input.documentKind,
    p_object_path: objectPath,
  });
  if (createError || created !== true) return "unavailable";

  try {
    const { error: uploadError } = await input.client.storage.from(QUARANTINE_BUCKET).upload(objectPath, input.bytes, {
      contentType: "image/jpeg",
      cacheControl: "0",
      upsert: false,
    });
    if (uploadError || !(await objectExists(input.client, QUARANTINE_BUCKET, objectPath))) throw new Error("quarantine_upload_failed");
    const { data: stored, error: storedError } = await input.client.rpc("advance_document_quarantine", { p_id: id, p_state: "quarantined" });
    if (storedError || stored !== true) throw new Error("quarantine_state_failed");
    const { data: scanning, error: scanningError } = await input.client.rpc("advance_document_quarantine", { p_id: id, p_state: "scanning" });
    if (scanningError || scanning !== true) throw new Error("quarantine_state_failed");

    const result = await input.scan();
    if (result !== "clean") {
      await input.client.rpc("advance_document_quarantine", { p_id: id, p_state: "rejected" });
      return result;
    }

    if (await objectExists(input.client, input.targetBucket, input.targetPath)) throw new Error("quarantine_destination_already_exists");
    promotionAttempted = true;
    const { error: moveError } = await input.client.storage.from(QUARANTINE_BUCKET).move(objectPath, input.targetPath, {
      destinationBucket: input.targetBucket,
    });
    if (moveError || await objectExists(input.client, QUARANTINE_BUCKET, objectPath)
        || !(await objectExists(input.client, input.targetBucket, input.targetPath))) {
      throw new Error("quarantine_promotion_failed");
    }
    const { data: promoted, error: promoteError } = await input.client.rpc("advance_document_quarantine", { p_id: id, p_state: "promoted" });
    if (promoteError || promoted !== true) throw new Error("quarantine_state_failed");
    return "clean";
  } catch {
    if (promotionAttempted) {
      // A Storage request can fail after the server has applied its side effect.
      // Remove and verify any destination before releasing the upload reservation.
      // If this cleanup cannot be confirmed, throw so the route retains its
      // reservation and the existing stale-upload worker can retry safely.
      const { error: cleanupError } = await input.client.storage.from(input.targetBucket).remove([input.targetPath]);
      if (cleanupError || await objectExists(input.client, input.targetBucket, input.targetPath)) {
        throw new Error("The failed verification promotion could not be cleaned safely.");
      }
    }
    // Best effort only. The durable 24-hour abandoned-object deadline remains
    // available to the lease-based cleanup worker if the database is unavailable.
    try { await input.client.rpc("advance_document_quarantine", { p_id: id, p_state: "rejected" }); } catch { /* fail closed */ }
    return "unavailable";
  }
}

export { QUARANTINE_BUCKET };

import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ErasureStep } from "./erasure-plan";
import type {
  ErasureExecutionStore,
  ErasureJob,
  ErasureStepState,
} from "./erasure-executor";
import type {
  ExportAudit,
  ExportKeyCustodian,
  ExportRateLimiter,
  ExportRecord,
  PersonalExportStore,
  PrivateExportStorage,
} from "./export-lifecycle";

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;
type RpcClient = { rpc(name: string, args?: Record<string, unknown>): Promise<{ data: unknown; error: { message: string; code?: string } | null }> };

function rpc(client: AdminClient, name: string, args?: Record<string, unknown>) {
  return (client as unknown as RpcClient).rpc(name, args);
}

function fail(error: { message: string; code?: string } | null, safeMessage: string): never | void {
  if (error) throw new Error(safeMessage);
}

function jsonObject(value: unknown, safeMessage: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(safeMessage);
  return value as Record<string, unknown>;
}

function exportRecord(value: unknown): ExportRecord {
  const row = jsonObject(value, "Export store response was invalid.");
  if (typeof row.id !== "string" || typeof row.subjectUserId !== "string"
      || !["processing", "ready", "consumed", "failed", "expired"].includes(String(row.state))
      || (row.objectKey !== null && typeof row.objectKey !== "string")
      || (row.keyVersion !== null && typeof row.keyVersion !== "string")
      || (row.capabilityHash !== null && typeof row.capabilityHash !== "string")
      || typeof row.expiresAt !== "string" || (row.leaseToken !== null && typeof row.leaseToken !== "string")) throw new Error("Export store response was invalid.");
  return {
    id: row.id,
    subjectUserId: row.subjectUserId,
    state: row.state as ExportRecord["state"],
    objectKey: row.objectKey as string | null,
    keyVersion: row.keyVersion as string | null,
    capabilityHash: row.capabilityHash as string | null,
    expiresAt: row.expiresAt,
    leaseToken: row.leaseToken as string | null,
  };
}

export class SupabasePersonalExportStore implements PersonalExportStore {
  constructor(private readonly client: AdminClient = createSupabaseAdminClient()) {}

  async begin(input: { subjectUserId: string; idempotencyHash: string; createdAt: string; expiresAt: string }) {
    const { data, error } = await rpc(this.client, "begin_personal_data_export_job", {
      p_subject_user_id: input.subjectUserId,
      p_idempotency_hash: input.idempotencyHash,
      p_expires_at: input.expiresAt,
    });
    fail(error, "Export request could not be recorded.");
    const result = jsonObject(data, "Export store response was invalid.");
    if (typeof result.created !== "boolean") throw new Error("Export store response was invalid.");
    return { record: exportRecord(result.record), created: result.created };
  }

  async reserveArtifact(requestId: string, input: { subjectUserId: string; leaseToken: string; objectKey: string; keyVersion: string; capabilityHash: string; expiresAt: string }) {
    const { data, error } = await rpc(this.client, "reserve_personal_data_export_artifact", {
      p_request_id: requestId,
      p_subject_user_id: input.subjectUserId,
      p_lease_token: input.leaseToken,
      p_object_key: input.objectKey,
      p_key_version: input.keyVersion,
      p_capability_hash: input.capabilityHash,
      p_expires_at: input.expiresAt,
    });
    fail(error, "Export artifact reservation failed.");
    if (data !== true) throw new Error("Export artifact reservation failed.");
  }

  async markReady(requestId: string, leaseToken: string) {
    const { data, error } = await rpc(this.client, "mark_personal_data_export_ready", { p_request_id: requestId, p_lease_token: leaseToken });
    fail(error, "Export request could not be finalized.");
    if (data !== true) throw new Error("Export request could not be finalized.");
  }

  async markFailed(requestId: string, leaseToken: string) {
    const { data, error } = await rpc(this.client, "mark_personal_data_export_failed", { p_request_id: requestId, p_lease_token: leaseToken });
    fail(error, "Export failure status could not be recorded.");
    return data === true;
  }

  async readyForOwner(requestId: string, subjectUserId: string, capabilityHash: string) {
    const { data, error } = await rpc(this.client, "get_ready_personal_data_export", {
      p_request_id: requestId,
      p_subject_user_id: subjectUserId,
      p_capability_hash: capabilityHash,
    });
    fail(error, "Export request could not be verified.");
    if (data === null) return null;
    const row = jsonObject(data, "Export store response was invalid.");
    if (typeof row.id !== "string" || typeof row.subjectUserId !== "string" || typeof row.objectKey !== "string"
        || typeof row.keyVersion !== "string" || typeof row.expiresAt !== "string") throw new Error("Export store response was invalid.");
    return { id: row.id, subjectUserId: row.subjectUserId, objectKey: row.objectKey, keyVersion: row.keyVersion, expiresAt: row.expiresAt };
  }

  async consume(input: { requestId: string; subjectUserId: string; capabilityHash: string; now: string }) {
    const { data, error } = await rpc(this.client, "consume_personal_data_export_capability", {
      p_request_id: input.requestId,
      p_subject_user_id: input.subjectUserId,
      p_capability_hash: input.capabilityHash,
    });
    fail(error, "Export capability could not be consumed.");
    if (data === null) return null;
    const row = jsonObject(data, "Export store response was invalid.");
    if (typeof row.id !== "string" || typeof row.subjectUserId !== "string" || typeof row.objectKey !== "string"
        || typeof row.keyVersion !== "string" || typeof row.expiresAt !== "string") throw new Error("Export store response was invalid.");
    return { id: row.id, subjectUserId: row.subjectUserId, objectKey: row.objectKey, keyVersion: row.keyVersion, expiresAt: row.expiresAt };
  }

  async expired(_now: string, limit: number): Promise<Array<Pick<ExportRecord, "id" | "objectKey">>> {
    const { data, error } = await rpc(this.client, "claim_expired_personal_data_exports", { p_limit: limit });
    fail(error, "Export cleanup jobs could not be claimed.");
    if (!Array.isArray(data)) throw new Error("Export cleanup response was invalid.");
    return data.map((item) => {
      const row = jsonObject(item, "Export cleanup response was invalid.");
      if (typeof row.id !== "string" || (row.object_key !== null && typeof row.object_key !== "string")) throw new Error("Export cleanup response was invalid.");
      return { id: row.id, objectKey: row.object_key as string | null };
    });
  }

  async markExpired(requestId: string) {
    const { data, error } = await rpc(this.client, "finish_personal_data_export_cleanup", { p_request_id: requestId, p_success: true });
    fail(error, "Export cleanup completion could not be recorded.");
    if (data !== true) throw new Error("Export cleanup lease expired.");
  }

  async markCleanupRetry(requestId: string) {
    const { data, error } = await rpc(this.client, "finish_personal_data_export_cleanup", { p_request_id: requestId, p_success: false });
    fail(error, "Export cleanup retry could not be recorded.");
    if (data !== true) throw new Error("Export cleanup lease expired.");
  }
}

export class SupabasePersonalExportSource {
  constructor(private readonly client: AdminClient = createSupabaseAdminClient()) {}
  async load(subjectUserId: string): Promise<Record<string, unknown>> {
    const { data, error } = await rpc(this.client, "my_personal_data_export_source_v1", { p_subject_user_id: subjectUserId });
    fail(error, "Export source data could not be collected.");
    return jsonObject(data, "Export source data was invalid.");
  }
}

export class SupabasePrivateExportStorage implements PrivateExportStorage {
  private readonly bucket = "zevunio-personal-exports";
  constructor(private readonly client: AdminClient = createSupabaseAdminClient()) {}

  async putEncrypted(objectKey: string, bytes: Uint8Array) {
    if (!/^personal-exports\/[a-f0-9]{48}\.enc$/.test(objectKey)) throw new Error("Export artifact key is invalid.");
    const { error } = await this.client.storage.from(this.bucket).upload(objectKey, bytes, {
      contentType: "application/octet-stream", cacheControl: "0", upsert: false,
    });
    fail(error, "Private export artifact upload failed.");
  }

  async getEncrypted(objectKey: string) {
    if (!/^personal-exports\/[a-f0-9]{48}\.enc$/.test(objectKey)) throw new Error("Export artifact key is invalid.");
    const { data, error } = await this.client.storage.from(this.bucket).download(objectKey);
    fail(error, "Private export artifact is unavailable.");
    if (!data) throw new Error("Private export artifact is unavailable.");
    return new Uint8Array(await data.arrayBuffer());
  }

  async remove(objectKey: string) {
    if (!/^personal-exports\/[a-f0-9]{48}\.enc$/.test(objectKey)) throw new Error("Export artifact key is invalid.");
    const { error } = await this.client.storage.from(this.bucket).remove([objectKey]);
    fail(error, "Private export artifact cleanup failed.");
  }

  async exists(objectKey: string) {
    if (!/^personal-exports\/[a-f0-9]{48}\.enc$/.test(objectKey)) return false;
    const separator = objectKey.lastIndexOf("/");
    const { data, error } = await this.client.storage.from(this.bucket).list(objectKey.slice(0, separator), {
      limit: 100, search: objectKey.slice(separator + 1),
    });
    if (error) throw new Error("Private export artifact presence could not be confirmed.");
    return Boolean(data?.some((object) => object.name === objectKey.slice(separator + 1)));
  }
}

export class SupabaseExportRateLimiter implements ExportRateLimiter {
  constructor(private readonly client: AdminClient = createSupabaseAdminClient()) {}
  async allow(subjectUserId: string, idempotencyHash: string) {
    const { data, error } = await rpc(this.client, "reserve_personal_data_export_rate", {
      p_subject_user_id: subjectUserId,
      p_idempotency_hash: idempotencyHash,
    });
    fail(error, "Export request rate could not be checked.");
    if (typeof data !== "boolean") throw new Error("Export rate response was invalid.");
    return data;
  }
}

export class EnvironmentExportKeyCustodian implements ExportKeyCustodian {
  async activeVersion() {
    const version = process.env.ZEVUNIO_EXPORT_ACTIVE_KEY_VERSION?.trim();
    if (!version || !/^[A-Za-z0-9._-]{1,80}$/.test(version)) throw new Error("Export key custody is not configured.");
    return version;
  }
  async keyForVersion(version: string) {
    if (!/^[A-Za-z0-9._-]{1,80}$/.test(version)) throw new Error("Export key version is invalid.");
    const variable = `ZEVUNIO_EXPORT_KEY_${version.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}_BASE64`;
    const value = process.env[variable];
    if (!value) throw new Error("Export key custody is not configured.");
    return value;
  }
}

export class SupabaseExportAudit implements ExportAudit {
  // Each corresponding state-transition RPC writes the lifecycle event in the
  // same PostgreSQL transaction. A second insert here would create duplicates.
  async write() {}
}

export type ErasureStorageObject = { bucketId: "student-profile-photos" | "student-verification" | "zevunio-personal-exports" | "zevunio-document-quarantine"; objectPath: string };

/**
 * Resolves references through a service-only ownership RPC, removes content
 * through the Supabase Storage API, and confirms absence before the caller may
 * advance its durable checkpoint. It never lists an entire bucket.
 */
export class SupabaseOwnedErasureStorage {
  constructor(private readonly client: AdminClient = createSupabaseAdminClient()) {}

  async listOwnedObjects(subjectUserId: string): Promise<ErasureStorageObject[]> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(subjectUserId)) {
      throw new Error("Erasure subject is invalid.");
    }
    const { data, error } = await rpc(this.client, "list_account_erasure_storage_objects", { p_subject_user_id: subjectUserId });
    fail(error, "Owned private Storage references could not be loaded.");
    if (!Array.isArray(data)) throw new Error("Owned private Storage response was invalid.");
    return data.map((item) => {
      const row = jsonObject(item, "Owned private Storage response was invalid.");
      const bucketId = row.bucket_id;
      const objectPath = row.object_path;
      if ((bucketId !== "student-profile-photos" && bucketId !== "student-verification" && bucketId !== "zevunio-personal-exports" && bucketId !== "zevunio-document-quarantine")
          || typeof objectPath !== "string" || !this.validPath(bucketId, subjectUserId, objectPath)) {
        throw new Error("Owned private Storage response was invalid.");
      }
      return { bucketId, objectPath };
    });
  }

  async removeOwnedObjects(subjectUserId: string): Promise<number> {
    const objects = await this.listOwnedObjects(subjectUserId);
    for (const object of objects) {
      const bucket = this.client.storage.from(object.bucketId);
      const { error } = await bucket.remove([object.objectPath]);
      if (error && await this.objectExists(object)) throw new Error("Private Storage deletion could not be confirmed.");
      if (await this.objectExists(object)) throw new Error("Private Storage deletion could not be confirmed.");
    }
    return objects.length;
  }

  private validPath(bucketId: ErasureStorageObject["bucketId"], subjectUserId: string, objectPath: string): boolean {
    if (bucketId === "zevunio-personal-exports") return /^personal-exports\/[a-f0-9]{48}\.enc$/.test(objectPath);
    if (bucketId === "zevunio-document-quarantine") return /^pending\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/i.test(objectPath);
    return new RegExp(`^${subjectUserId}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.jpg$`, "i").test(objectPath);
  }

  private async objectExists(object: ErasureStorageObject): Promise<boolean> {
    const separator = object.objectPath.lastIndexOf("/");
    const { data, error } = await this.client.storage.from(object.bucketId).list(object.objectPath.slice(0, separator), {
      limit: 100,
      search: object.objectPath.slice(separator + 1),
    });
    if (error) throw new Error("Private Storage deletion could not be confirmed.");
    return Boolean(data?.some((item) => item.name === object.objectPath.slice(separator + 1)));
  }
}

function erasureJob(value: unknown): ErasureJob | null {
  if (value === null) return null;
  const row = jsonObject(value, "Erasure job response was invalid.");
  if (typeof row.request_id !== "string" || typeof row.subject_user_id !== "string"
      || typeof row.requested_at !== "string" || typeof row.owner_reauthenticated_at !== "string" || typeof row.eligible_after !== "string") {
    throw new Error("Erasure job response was invalid.");
  }
  return {
    requestId: row.request_id,
    subjectUserId: row.subject_user_id,
    verifiedSubjectUserId: row.subject_user_id,
    state: "processing",
    requestedAt: row.requested_at,
    ownerReauthenticatedAt: row.owner_reauthenticated_at,
    eligibleAfter: row.eligible_after,
    cancelledAt: null,
  };
}

/** Uses a persisted worker lease; each checkpoint RPC verifies the same token. */
export class SupabaseErasureExecutionStore implements ErasureExecutionStore {
  private readonly leaseContext = new AsyncLocalStorage<string>();
  constructor(private readonly client: AdminClient = createSupabaseAdminClient()) {}

  async withRequestLock<T>(requestId: string, action: () => Promise<T>): Promise<T | null> {
    const { data, error } = await rpc(this.client, "claim_account_erasure_request", { p_request_id: requestId });
    fail(error, "Erasure job could not be claimed.");
    if (data === null) return null;
    const claim = jsonObject(data, "Erasure claim response was invalid.");
    if (typeof claim.lease_token !== "string") throw new Error("Erasure claim response was invalid.");
    return this.leaseContext.run(claim.lease_token, action);
  }

  private token() {
    const token = this.leaseContext.getStore();
    if (!token) throw new Error("Erasure worker lease is unavailable.");
    return token;
  }

  async current(requestId: string) {
    const { data, error } = await rpc(this.client, "get_account_erasure_job", { p_request_id: requestId, p_lease_token: this.token() });
    fail(error, "Erasure job could not be read.");
    return erasureJob(data);
  }
  async setProcessing(requestId: string) {
    const { data, error } = await rpc(this.client, "activate_account_erasure_access_restriction", {
      p_request_id: requestId,
      p_lease_token: this.token(),
    });
    fail(error, "Erasure access restriction could not be activated.");
    if (data !== true) throw new Error("Erasure worker lease expired.");
  }
  async stepState(requestId: string, step: ErasureStep): Promise<ErasureStepState> {
    const { data, error } = await rpc(this.client, "get_account_erasure_step", {
      p_request_id: requestId, p_lease_token: this.token(), p_step_code: step,
    });
    fail(error, "Erasure checkpoint could not be read.");
    if (!["pending", "running", "retryable", "completed"].includes(String(data))) throw new Error("Erasure checkpoint response was invalid.");
    return data as ErasureStepState;
  }
  async markStep(requestId: string, step: ErasureStep, state: ErasureStepState, safeCode: string | null) {
    const { data, error } = await rpc(this.client, "checkpoint_account_erasure_step", {
      p_request_id: requestId, p_lease_token: this.token(), p_step_code: step, p_state: state, p_safe_code: safeCode,
    });
    fail(error, "Erasure checkpoint could not be persisted.");
    if (data !== true) throw new Error("Erasure worker lease expired.");
  }
  async addTombstone(requestId: string, subjectDigest: string) {
    const { data, error } = await rpc(this.client, "add_account_erasure_tombstone", {
      p_request_id: requestId, p_lease_token: this.token(), p_subject_digest: subjectDigest,
    });
    fail(error, "Erasure restoration tombstone could not be recorded.");
    if (data !== true) throw new Error("Erasure worker lease expired.");
  }
  async complete(requestId: string) {
    const { data, error } = await rpc(this.client, "finish_account_erasure_job", {
      p_request_id: requestId, p_lease_token: this.token(), p_success: true,
    });
    fail(error, "Erasure completion could not be recorded.");
    if (data !== true) throw new Error("Erasure completion was not accepted.");
  }
  async retryable(requestId: string, safeCode: string) {
    const { data, error } = await rpc(this.client, "finish_account_erasure_job", {
      p_request_id: requestId, p_lease_token: this.token(), p_success: false, p_safe_code: safeCode,
    });
    fail(error, "Erasure retry state could not be recorded.");
    if (data !== true) throw new Error("Erasure retry was not accepted.");
  }
}

export function createPersonalExportAdapters() {
  const client = createSupabaseAdminClient();
  return {
    source: new SupabasePersonalExportSource(client),
    store: new SupabasePersonalExportStore(client),
    storage: new SupabasePrivateExportStorage(client),
    keys: new EnvironmentExportKeyCustodian(),
    rateLimiter: new SupabaseExportRateLimiter(client),
    audit: new SupabaseExportAudit(),
  };
}

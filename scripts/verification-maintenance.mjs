import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { setTimeout as sleep } from "node:timers/promises";
import { QA_PORTS, assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

function requireLocalConfiguration() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!rawUrl || !secretKey) throw new Error("Set local Supabase values in the ignored .env.local file first.");
  const url = new URL(rawUrl);
  let expectedApiPort = "54321";
  if (process.env.ZEVUNIO_QA_MODE === "1") {
    expectedApiPort = String(QA_PORTS.api);
    assertIsolatedQaEnvironment({ projectRoot: process.cwd(), requireServices: true });
  }
  if (url.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(url.hostname) || url.port !== expectedApiPort || !secretKey.startsWith("sb_secret_")) {
    throw new Error("Refusing to run verification maintenance outside the local Supabase API.");
  }
  return { url: url.toString(), secretKey };
}

export function createLocalMaintenanceClient() {
  const { url, secretKey } = requireLocalConfiguration();
  return createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

const ERROR_CODES = new Set(["storage_api_unavailable", "storage_delete_failed", "storage_confirmation_failed"]);

async function storageObjectExists(admin, bucket, path) {
  const slash = path.lastIndexOf("/");
  const { data, error } = await admin.storage.from(bucket).list(path.slice(0, slash), {
    limit: 100,
    search: path.slice(slash + 1),
  });
  if (error) {
    const failure = new Error("Storage listing failed.");
    failure.category = "storage_api_unavailable";
    throw failure;
  }
  return data?.some((object) => object.name === path.slice(slash + 1)) ?? false;
}

async function deleteAndConfirm(admin, job) {
  const safePath = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/i;
  const expectedBucket = job.verification_kind === "student" ? "student-verification" : "organisation-verification";
  if (job.bucket_id !== expectedBucket || !safePath.test(job.object_path) || !job.object_path.toLowerCase().startsWith(`${job.subject_id.toLowerCase()}/`)) {
    const failure = new Error("Cleanup job failed path validation.");
    failure.category = "storage_delete_failed";
    throw failure;
  }

  if (!(await storageObjectExists(admin, job.bucket_id, job.object_path))) return;
  const { error } = await admin.storage.from(job.bucket_id).remove([job.object_path]);
  if (error) {
    const failure = new Error("Storage deletion failed.");
    failure.category = "storage_delete_failed";
    throw failure;
  }
  if (await storageObjectExists(admin, job.bucket_id, job.object_path)) {
    const failure = new Error("Storage still lists the deleted object.");
    failure.category = "storage_confirmation_failed";
    throw failure;
  }
}

export async function processVerificationCleanupJob(admin, job) {
  try {
    await deleteAndConfirm(admin, job);
  } catch (error) {
    const category = ERROR_CODES.has(error?.category) ? error.category : "storage_api_unavailable";
    const { error: retryError } = await admin.rpc("fail_verification_document_cleanup", {
      p_job_id: job.job_id,
      p_claim_token: job.claim_token,
      p_error_code: category,
    });
    if (retryError) return { completed: 0, retried: 0, abandoned: 1 };
    return { completed: 0, retried: 1, abandoned: 0 };
  }

  const { error } = await admin.rpc("complete_verification_document_cleanup", {
    p_job_id: job.job_id,
    p_claim_token: job.claim_token,
  });
  if (error) {
    return { completed: 0, retried: 0, abandoned: 1 };
  }
  return { completed: 1, retried: 0, abandoned: 0 };
}

const QUARANTINE_BUCKET = "zevunio-document-quarantine";
const QUARANTINE_PATH = /^pending\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/i;

/** Remove only an opaque quarantine object claimed by the database cleanup lease. */
export async function processDocumentQuarantineCleanupJob(admin, job) {
  const valid = job && typeof job.item_id === "string" && typeof job.claim_token === "string"
    && QUARANTINE_PATH.test(job.object_path);
  let success = false;
  if (valid) {
    try {
      if (await storageObjectExists(admin, QUARANTINE_BUCKET, job.object_path)) {
        const { error } = await admin.storage.from(QUARANTINE_BUCKET).remove([job.object_path]);
        if (error || await storageObjectExists(admin, QUARANTINE_BUCKET, job.object_path)) throw new Error("quarantine_delete_unconfirmed");
      }
      success = true;
    } catch {
      success = false;
    }
  }
  if (!valid) return { completed: 0, retried: 0, abandoned: 1 };
  const { data, error } = await admin.rpc("finish_document_quarantine_cleanup", {
    p_id: job.item_id,
    p_claim_token: job.claim_token,
    p_success: success,
  });
  if (error || data !== true) return { completed: 0, retried: success ? 0 : 1, abandoned: 1 };
  return success ? { completed: 1, retried: 0, abandoned: 0 } : { completed: 0, retried: 1, abandoned: 0 };
}

export async function runVerificationMaintenance(admin = createLocalMaintenanceClient()) {
  const { data: expiredCount, error: expiryError } = await admin.rpc("expire_verifications");
  if (expiryError) throw new Error("Could not expire stale approvals.");
  const { data: staleReservationCount, error: reservationsError } = await admin.rpc("schedule_stale_verification_upload_cleanup");
  if (reservationsError) throw new Error("Could not schedule abandoned verification uploads.");

  const totals = { expiredVerifications: expiredCount ?? 0, staleReservations: staleReservationCount ?? 0, deletedObjects: 0, retryScheduled: 0, leaseRecoveryRequired: 0,
    quarantineDeleted: 0, quarantineRetryScheduled: 0 };
  for (let batch = 0; batch < 4; batch += 1) {
    const { data: jobs, error } = await admin.rpc("claim_verification_document_cleanup", { p_limit: 25 });
    if (error) throw new Error("Could not claim due verification cleanup jobs.");
    if (!jobs?.length) break;
    const results = await Promise.all(jobs.map((job) => processVerificationCleanupJob(admin, job)));
    for (const result of results) {
      totals.deletedObjects += result.completed;
      totals.retryScheduled += result.retried;
      totals.leaseRecoveryRequired += result.abandoned;
    }
  }
  for (let batch = 0; batch < 4; batch += 1) {
    const { data: jobs, error } = await admin.rpc("claim_document_quarantine_cleanup", { p_limit: 25 });
    if (error) throw new Error("Could not claim due quarantine cleanup jobs.");
    if (!jobs?.length) break;
    const results = await Promise.all(jobs.map((job) => processDocumentQuarantineCleanupJob(admin, job)));
    for (const result of results) {
      totals.quarantineDeleted += result.completed;
      totals.quarantineRetryScheduled += result.retried;
      totals.leaseRecoveryRequired += result.abandoned;
    }
  }
  return totals;
}

async function main() {
  const admin = createLocalMaintenanceClient();
  if (process.argv.includes("--watch")) {
    const configuredInterval = Number(process.env.ZEVUNIO_MAINTENANCE_INTERVAL_SECONDS ?? "60");
    const interval = Number.isInteger(configuredInterval) && configuredInterval >= 15 && configuredInterval <= 3600
      ? configuredInterval * 1000
      : 60_000;
    for (;;) {
      try {
        console.log(JSON.stringify(await runVerificationMaintenance(admin)));
      } catch {
        console.error("Verification maintenance cycle failed; sensitive paths and API details were not logged.");
      }
      await sleep(interval);
    }
  }

  const result = await runVerificationMaintenance(admin);
  console.log(JSON.stringify(result));
  if (result.leaseRecoveryRequired > 0) process.exitCode = 1;
}

if (import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch(() => {
    console.error("Verification maintenance failed. Check the local Supabase stack and retry; sensitive details were not logged.");
    process.exitCode = 1;
  });
}

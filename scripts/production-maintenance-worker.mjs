import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { processDocumentQuarantineCleanupJob, processVerificationCleanupJob } from "./verification-maintenance.mjs";

function validHttpsOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash
      && !["localhost", "127.0.0.1", "::1"].includes(url.hostname.toLowerCase());
  } catch { return false; }
}

export function validateMaintenanceWorkerConfig(env) {
  const errors = [];
  if (env.NODE_ENV !== "production") errors.push("production_runtime_required");
  if (env.ZEVUNIO_MAINTENANCE_WORKER_ENABLED !== "true") errors.push("worker_gate_closed");
  if (env.ZEVUNIO_MAINTENANCE_POLICY_APPROVED !== "true") errors.push("worker_policy_not_approved");
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(env.ZEVUNIO_MAINTENANCE_POLICY_VERSION ?? "")) errors.push("worker_policy_version_missing");
  if (env.ZEVUNIO_QA_MODE === "1" || env.ZEVUNIO_QA_PROJECT_ID || env.ZEVUNIO_QA_PROJECT_ROOT) errors.push("qa_environment_not_allowed");
  try {
    const api = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    if (api.protocol !== "https:" || api.username || api.password || api.pathname !== "/" || api.search || api.hash
        || ["localhost", "127.0.0.1", "::1"].includes(api.hostname.toLowerCase())) errors.push("supabase_origin_invalid");
  } catch { errors.push("supabase_origin_invalid"); }
  if (!env.SUPABASE_SECRET_KEY?.startsWith("sb_secret_") || /replace|placeholder|example/i.test(env.SUPABASE_SECRET_KEY ?? "")) {
    errors.push("server_secret_unavailable");
  }
  if (!validHttpsOrigin(env.NEXT_PUBLIC_APP_URL ?? "")) errors.push("application_origin_invalid");
  const interval = Number(env.ZEVUNIO_MAINTENANCE_INTERVAL_SECONDS ?? "60");
  if (!Number.isSafeInteger(interval) || interval < 15 || interval > 3600) errors.push("worker_interval_invalid");
  const retentionEnabled = env.ZEVUNIO_DOCUMENT_RETENTION_WORKER_ENABLED === "true";
  const retentionApproved = env.ZEVUNIO_DOCUMENT_RETENTION_POLICY_APPROVED === "true";
  if (retentionEnabled !== retentionApproved) errors.push("retention_gate_mismatch");
  const exportEnabled = env.ZEVUNIO_PERSONAL_DATA_EXPORT_ENABLED === "true";
  const exportApproved = env.ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_APPROVED === "true";
  if (exportEnabled !== exportApproved) errors.push("export_gate_mismatch");
  if (exportEnabled && (!/^[A-Za-z0-9._-]{1,80}$/.test(env.ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_VERSION ?? "")
      || typeof env.ZEVUNIO_PRIVACY_WORKER_TOKEN !== "string" || env.ZEVUNIO_PRIVACY_WORKER_TOKEN.length < 32)) {
    errors.push("export_cleanup_auth_unavailable");
  }
  return errors;
}

async function claimAndProcess(admin, rpcName, processor, key, limit = 25) {
  const total = { completed: 0, retried: 0, abandoned: 0 };
  for (let batch = 0; batch < 4; batch += 1) {
    const { data, error } = await admin.rpc(rpcName, { p_limit: limit });
    if (error || !Array.isArray(data)) throw new Error("maintenance_claim_failed");
    if (!data.length) break;
    const results = await Promise.all(data.map((job) => processor(admin, job)));
    for (const result of results) {
      total.completed += Number(result.completed ?? 0);
      total.retried += Number(result.retried ?? 0);
      total.abandoned += Number(result.abandoned ?? 0);
    }
  }
  return { [key]: total.completed, [`${key}Retried`]: total.retried, [`${key}NeedsRecovery`]: total.abandoned };
}

async function processExpiredExports(env, fetchImpl) {
  if (env.ZEVUNIO_PERSONAL_DATA_EXPORT_ENABLED !== "true" || env.ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_APPROVED !== "true") return { exportCleanup: "disabled" };
  const response = await fetchImpl(new URL("/api/privacy/export-cleanup", env.NEXT_PUBLIC_APP_URL), {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Bearer ${env.ZEVUNIO_PRIVACY_WORKER_TOKEN}` },
  });
  if (!response.ok) throw new Error("export_cleanup_failed");
  const payload = await response.json();
  if (!payload || !Number.isSafeInteger(payload.cleaned) || !Number.isSafeInteger(payload.retried)) throw new Error("export_cleanup_response_invalid");
  return { exportsCleaned: payload.cleaned, exportsRetried: payload.retried };
}

/** One bounded cycle. It never claims erasure jobs or enables scanner intake. */
export async function runMaintenanceCycle({ admin, env, fetchImpl = fetch }) {
  const configErrors = validateMaintenanceWorkerConfig(env);
  if (configErrors.length) throw new Error(`maintenance_worker_configuration_invalid:${configErrors.join(",")}`);
  const totals = {};
  if (env.ZEVUNIO_DOCUMENT_RETENTION_WORKER_ENABLED === "true") {
    const { error: expiredError } = await admin.rpc("expire_verifications");
    if (expiredError) throw new Error("verification_expiry_failed");
    const { error: staleError } = await admin.rpc("schedule_stale_verification_upload_cleanup");
    if (staleError) throw new Error("verification_cleanup_schedule_failed");
    Object.assign(totals, await claimAndProcess(admin, "claim_verification_document_cleanup", processVerificationCleanupJob, "verificationObjectsDeleted"));
    Object.assign(totals, await claimAndProcess(admin, "claim_document_quarantine_cleanup", processDocumentQuarantineCleanupJob, "quarantineObjectsDeleted"));
  } else {
    totals.documentRetention = "disabled";
  }
  Object.assign(totals, await processExpiredExports(env, fetchImpl));
  return totals;
}

export async function runProductionMaintenanceWorker({ env = process.env, fetchImpl = fetch, logger = console } = {}) {
  const errors = validateMaintenanceWorkerConfig(env);
  if (errors.length) throw new Error(`maintenance_worker_configuration_invalid:${errors.join(",")}`);
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const intervalMs = Number(env.ZEVUNIO_MAINTENANCE_INTERVAL_SECONDS ?? "60") * 1000;
  let lastCycleAt = 0;
  let lastCycleNeedsAttention = false;
  let stopped = false;
  const health = createServer((request, response) => {
    if (request.url !== "/health" || request.method !== "GET") {
      response.writeHead(404, { "cache-control": "no-store" }).end();
      return;
    }
    const healthy = lastCycleAt > 0 && Date.now() - lastCycleAt <= intervalMs * 3 && !lastCycleNeedsAttention;
    response.writeHead(healthy ? 200 : 503, { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" });
    response.end(JSON.stringify({ status: healthy ? "ok" : "waiting" }));
  });
  await new Promise((resolve, reject) => {
    health.once("error", reject);
    health.listen(9091, "127.0.0.1", resolve);
  });
  const stop = () => { stopped = true; };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  while (!stopped) {
    try {
      const counts = await runMaintenanceCycle({ admin, env, fetchImpl });
      lastCycleAt = Date.now();
      lastCycleNeedsAttention = Object.entries(counts).some(([key, value]) => /Retried|NeedsRecovery/.test(key) && Number(value) > 0);
      logger.info(JSON.stringify({ event: lastCycleNeedsAttention ? "maintenance_cycle_needs_attention" : "maintenance_cycle_completed", at: new Date(lastCycleAt).toISOString(), ...counts }));
    } catch {
      logger.error(JSON.stringify({ event: "maintenance_cycle_failed", at: new Date().toISOString(), code: "cycle_failed" }));
    }
    if (!stopped) await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  health.close();
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  runProductionMaintenanceWorker().catch(() => {
    console.error(JSON.stringify({ event: "maintenance_worker_start_failed", code: "configuration_or_start_failure" }));
    process.exitCode = 1;
  });
}

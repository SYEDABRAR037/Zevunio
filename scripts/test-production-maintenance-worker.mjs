import assert from "node:assert/strict";
import test from "node:test";
import {
  runMaintenanceCycle,
  validateMaintenanceWorkerConfig,
} from "./production-maintenance-worker.mjs";

const base = {
  NODE_ENV: "production",
  ZEVUNIO_MAINTENANCE_WORKER_ENABLED: "true",
  ZEVUNIO_MAINTENANCE_POLICY_APPROVED: "true",
  ZEVUNIO_MAINTENANCE_POLICY_VERSION: "synthetic-v1",
  NEXT_PUBLIC_APP_URL: "https://app.example.test",
  NEXT_PUBLIC_SUPABASE_URL: "https://project.example.test",
  SUPABASE_SECRET_KEY: "sb_secret_synthetic_value",
  ZEVUNIO_MAINTENANCE_INTERVAL_SECONDS: "30",
  ZEVUNIO_DOCUMENT_RETENTION_WORKER_ENABLED: "false",
  ZEVUNIO_DOCUMENT_RETENTION_POLICY_APPROVED: "false",
  ZEVUNIO_PERSONAL_DATA_EXPORT_ENABLED: "false",
  ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_APPROVED: "false",
};

test("maintenance worker refuses closed, unapproved, QA, loopback, and malformed configurations", () => {
  assert.deepEqual(validateMaintenanceWorkerConfig(base), []);
  assert.ok(validateMaintenanceWorkerConfig({ ...base, ZEVUNIO_MAINTENANCE_WORKER_ENABLED: "false" }).includes("worker_gate_closed"));
  assert.ok(validateMaintenanceWorkerConfig({ ...base, ZEVUNIO_MAINTENANCE_POLICY_APPROVED: "false" }).includes("worker_policy_not_approved"));
  assert.ok(validateMaintenanceWorkerConfig({ ...base, ZEVUNIO_QA_MODE: "1" }).includes("qa_environment_not_allowed"));
  assert.ok(validateMaintenanceWorkerConfig({ ...base, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:56321" }).includes("supabase_origin_invalid"));
  assert.ok(validateMaintenanceWorkerConfig({ ...base, SUPABASE_SECRET_KEY: "placeholder" }).includes("server_secret_unavailable"));
  assert.ok(validateMaintenanceWorkerConfig({ ...base, ZEVUNIO_DOCUMENT_RETENTION_WORKER_ENABLED: "true" }).includes("retention_gate_mismatch"));
  assert.ok(validateMaintenanceWorkerConfig({ ...base, ZEVUNIO_PERSONAL_DATA_EXPORT_ENABLED: "true" }).includes("export_gate_mismatch"));
});

test("approved synthetic maintenance cycles process only enabled retention queues and never claim erasure", async () => {
  const calls = [];
  const admin = { async rpc(name, args) { calls.push([name, args]); return { data: name.startsWith("claim_") ? [] : 0, error: null }; } };
  const result = await runMaintenanceCycle({
    admin,
    env: { ...base, ZEVUNIO_DOCUMENT_RETENTION_WORKER_ENABLED: "true", ZEVUNIO_DOCUMENT_RETENTION_POLICY_APPROVED: "true" },
    fetchImpl: async () => { throw new Error("export should stay disabled"); },
  });
  assert.deepEqual(result, {
    verificationObjectsDeleted: 0,
    verificationObjectsDeletedRetried: 0,
    verificationObjectsDeletedNeedsRecovery: 0,
    quarantineObjectsDeleted: 0,
    quarantineObjectsDeletedRetried: 0,
    quarantineObjectsDeletedNeedsRecovery: 0,
    exportCleanup: "disabled",
  });
  assert.deepEqual(calls.map(([name]) => name), [
    "expire_verifications",
    "schedule_stale_verification_upload_cleanup",
    "claim_verification_document_cleanup",
    "claim_document_quarantine_cleanup",
  ]);
  assert.equal(calls.some(([name]) => name.includes("erasure")), false);
});

test("export cleanup is called only behind both gates with a bounded same-origin bearer request", async () => {
  const calls = [];
  const admin = { async rpc(name) { calls.push(name); return { data: 0, error: null }; } };
  let request;
  const env = {
    ...base,
    ZEVUNIO_PERSONAL_DATA_EXPORT_ENABLED: "true",
    ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_APPROVED: "true",
    ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_VERSION: "synthetic-v1",
    ZEVUNIO_PRIVACY_WORKER_TOKEN: "synthetic-worker-token-that-is-long-enough-123456",
  };
  const result = await runMaintenanceCycle({
    admin,
    env,
    fetchImpl: async (url, init) => {
      request = { url: String(url), init };
      return { ok: true, async json() { return { cleaned: 2, retried: 1 }; } };
    },
  });
  assert.equal(result.exportsCleaned, 2);
  assert.equal(result.exportsRetried, 1);
  assert.equal(request.url, "https://app.example.test/api/privacy/export-cleanup");
  assert.equal(request.init.method, "POST");
  assert.equal(request.init.redirect, "error");
  assert.equal(request.init.headers.authorization, `Bearer ${env.ZEVUNIO_PRIVACY_WORKER_TOKEN}`);
  assert.equal(calls.length, 0);
});

test("export cleanup provider errors fail the cycle without exposing response bodies", async () => {
  const admin = { async rpc() { return { data: 0, error: null }; } };
  const env = {
    ...base,
    ZEVUNIO_PERSONAL_DATA_EXPORT_ENABLED: "true",
    ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_APPROVED: "true",
    ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_VERSION: "synthetic-v1",
    ZEVUNIO_PRIVACY_WORKER_TOKEN: "synthetic-worker-token-that-is-long-enough-123456",
  };
  await assert.rejects(
    runMaintenanceCycle({ admin, env, fetchImpl: async () => ({ ok: false, status: 503 }) }),
    /export_cleanup_failed/,
  );
});

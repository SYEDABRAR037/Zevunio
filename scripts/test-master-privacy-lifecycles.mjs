import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const root = resolve(new URL("..", import.meta.url).pathname);
const require = createRequire(import.meta.url);
const moduleCache = new Map();
function load(relative) {
  const file = resolve(root, relative.endsWith(".ts") ? relative : `${relative}.ts`);
  if (moduleCache.has(file)) return moduleCache.get(file).exports;
  const source = readFileSync(file, "utf8");
  const js = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true });
  const current = { exports: {} };
  moduleCache.set(file, current);
  const localRequire = (name) => name === "server-only" ? {}
    : name === "@/lib/supabase/admin" ? { createSupabaseAdminClient: () => { throw new Error("Synthetic adapter test requires an injected client."); } }
      : name.startsWith(".") ? load(resolve(dirname(file), name).replace(`${root}/`, "")) : require(name);
  new Function("require", "module", "exports", "process", "Buffer", js)(localRequire, current, current.exports, process, Buffer);
  return current.exports;
}

const exportLifecycle = load("src/features/privacy/server/export-lifecycle");
const erasure = load("src/features/privacy/server/erasure-executor");
const erasurePlan = load("src/features/privacy/server/erasure-plan");
const quarantine = load("src/features/privacy/server/document-quarantine");
const recovery = load("src/features/privacy/server/synthetic-recovery");
const supabaseAdapters = load("src/features/privacy/server/supabase-adapters");
const now = new Date("2027-01-02T12:00:00.000Z");
const subject = "2b5e7e50-0ec3-4f21-a2f0-1d7a98b1db61";
const requestId = "d75fda8a-cc70-4c12-95a6-4b2b31ee33f0";
const claims = { sub: subject, auth_time: Math.floor(now.getTime() / 1000) - 60 };

class MemoryExportStore {
  rows = new Map();
  byKey = new Map();
  async begin(input) {
    const old = this.byKey.get(input.idempotencyHash);
    if (old) {
      const existing = this.rows.get(old);
      if (existing.state === "failed") {
        existing.state = "processing";
        existing.expiresAt = input.expiresAt;
        existing.leaseToken = `synthetic-lease-retry-${existing.objectKey ?? "fresh"}`;
        return { record: { ...existing }, created: true };
      }
      return { record: { ...existing }, created: false };
    }
    const record = { id: requestId, subjectUserId: input.subjectUserId, state: "processing", objectKey: null, keyVersion: null, capabilityHash: null, expiresAt: input.expiresAt, leaseToken: "synthetic-lease-initial" };
    this.rows.set(record.id, record); this.byKey.set(input.idempotencyHash, record.id);
    return { record: { ...record }, created: true };
  }
  async reserveArtifact(id, value) {
    const row = this.rows.get(id);
    if (!row || row.leaseToken !== value.leaseToken || row.state !== "processing") throw new Error("stale synthetic lease");
    Object.assign(row, value);
  }
  async markReady(id, leaseToken) {
    const row = this.rows.get(id);
    if (!row || row.leaseToken !== leaseToken || row.state !== "processing") throw new Error("stale synthetic lease");
    row.state = "ready"; row.leaseToken = null;
  }
  async markFailed(id, leaseToken) {
    const row = this.rows.get(id);
    if (!row || row.leaseToken !== leaseToken || row.state !== "processing") return false;
    row.state = "failed"; row.leaseToken = null; return true;
  }
  async readyForOwner(id, subjectUserId, capabilityHash) {
    const row = this.rows.get(id);
    if (!row || row.state !== "ready" || row.subjectUserId !== subjectUserId || row.capabilityHash !== capabilityHash || Date.parse(row.expiresAt) <= now.getTime()) return null;
    return { id: row.id, subjectUserId: row.subjectUserId, objectKey: row.objectKey, keyVersion: row.keyVersion, expiresAt: row.expiresAt };
  }
  async consume(input) {
    const row = this.rows.get(input.requestId);
    if (!row || row.state !== "ready" || row.subjectUserId !== input.subjectUserId || row.capabilityHash !== input.capabilityHash || Date.parse(row.expiresAt) <= Date.parse(input.now)) return null;
    row.state = "consumed";
    return { id: row.id, subjectUserId: row.subjectUserId, objectKey: row.objectKey, keyVersion: row.keyVersion, expiresAt: row.expiresAt };
  }
  async expired(at, limit) { return [...this.rows.values()].filter((row) => row.state === "ready" && Date.parse(row.expiresAt) <= Date.parse(at)).slice(0, limit).map(({ id, objectKey }) => ({ id, objectKey })); }
  async markExpired(id) { this.rows.get(id).state = "expired"; }
  async markCleanupRetry(id) { this.rows.get(id).cleanupRetry = true; }
}

function createExportAdapters({ removeFails = false } = {}) {
  const store = new MemoryExportStore();
  const objects = new Map();
  const events = [];
  const keys = { active: "key-v1", values: new Map([["key-v1", Buffer.alloc(32, 9).toString("base64")], ["key-v2", Buffer.alloc(32, 10).toString("base64")]]), activeVersion: async function () { return this.active; }, keyForVersion: async function (version) { const value = this.values.get(version); if (!value) throw new Error("key unavailable"); return value; } };
  const storage = {
    async putEncrypted(key, bytes) { assert.equal(objects.has(key), false); objects.set(key, Buffer.from(bytes)); },
    async getEncrypted(key) { const value = objects.get(key); if (!value) throw new Error("missing"); return value; },
    async remove(key) { if (removeFails) throw new Error("synthetic storage failure"); objects.delete(key); },
    async exists(key) { return objects.has(key); },
  };
  return { store, objects, events, keys, storage, rateLimiter: { allow: async () => true }, audit: { write: async (event, id) => events.push({ event, id }) } };
}

const exportSource = {
  account: { id: subject, email: "synthetic@example.invalid", password_hash: "excluded", role: "administrator" },
  profile: { full_name: "Synthetic Student", profile_photo_object_path: "private/path.jpg" },
  socialProfiles: { github_url: "https://github.com/example.invalid" },
  academic: { institution_name: "Synthetic College", reviewer_notes: "excluded", verified_institution_name: "Verified Synthetic College" },
  bookmarks: [{ opportunity_id: "synthetic-opportunity", saved_at: "2027-01-01T00:00:00Z", other_student: "excluded" }],
  submissions: [{ id: "synthetic-submission", title: "Synthetic listing", description: "may include third-party details", status: "pending" }],
  referrals: [{ code: "SYNTHETIC", status: "pending", referred_user_email: "excluded" }],
  pointsLedger: [{ entry_type: "award", amount: 100, description: "excluded" }],
  notifications: [{ category: "review", title: "possibly private", body: "excluded", access_token: "excluded" }],
};

test("personal export is disabled without policy approval and rejects stale or cross-account authentication", async () => {
  const adapters = createExportAdapters();
  const base = { enabled: false, policyApproved: false, policyVersion: null, claims, subjectUserId: subject, source: exportSource, idempotencyKey: "0123456789abcdef", now, ...adapters };
  await assert.rejects(exportLifecycle.preparePersonalDataExport(base), /disabled/);
  await assert.rejects(exportLifecycle.preparePersonalDataExport({ ...base, enabled: true, policyApproved: true, policyVersion: "v1", claims: { ...claims, sub: "f7be8e0b-8098-4401-a9b1-832211fcaa2e" } }), /Recent authentication/);
  await assert.rejects(exportLifecycle.preparePersonalDataExport({ ...base, enabled: true, policyApproved: true, policyVersion: "v1", claims: { ...claims, auth_time: Math.floor(now.getTime() / 1000) - 901 } }), /Recent authentication/);
});

test("personal export rate limits before creating a request or an artifact", async () => {
  const adapters = createExportAdapters();
  adapters.rateLimiter.allow = async () => false;
  let sourceReads = 0;
  await assert.rejects(exportLifecycle.preparePersonalDataExport({ enabled: true, policyApproved: true, policyVersion: "synthetic-v1", claims, subjectUserId: subject, source: async () => { sourceReads += 1; return exportSource; }, idempotencyKey: "0123456789abcdef", now, ...adapters }), /rate limit/);
  assert.equal(adapters.store.rows.size, 0);
  assert.equal(adapters.objects.size, 0);
  assert.equal(sourceReads, 0);
});

test("export preparation encrypts allowlisted data, binds capability to its owner, survives key rotation, and prevents replay", async () => {
  const a = createExportAdapters();
  const prepared = await exportLifecycle.preparePersonalDataExport({ enabled: true, policyApproved: true, policyVersion: "synthetic-v1", claims, subjectUserId: subject, source: exportSource, idempotencyKey: "0123456789abcdef", now, ...a });
  assert.equal(prepared.status, "ready");
  assert.equal(prepared.duplicate, false);
  const record = a.store.rows.get(prepared.requestId);
  assert.match(record.objectKey, /^personal-exports\/[a-f0-9]+\.enc$/);
  const envelope = JSON.parse(a.objects.get(record.objectKey).toString("utf8"));
  assert.equal(envelope.algorithm, "AES-256-GCM");
  assert.equal(envelope.ciphertext.includes("Synthetic Student"), false);
  assert.equal(record.capabilityHash.includes(prepared.downloadCapability), false);
  a.keys.active = "key-v2";
  const payload = await exportLifecycle.consumePersonalDataExport({ enabled: true, policyApproved: true, claims, subjectUserId: subject, requestId: prepared.requestId, capability: prepared.downloadCapability, now: new Date(now.getTime() + 1), ...a });
  assert.equal(payload.schemaVersion, "1.0");
  assert.equal(payload.data.profile.full_name, "Synthetic Student");
  assert.equal(payload.data.account.role, undefined);
  assert.equal(payload.data.profile.profile_photo_object_path, undefined);
  assert.equal(payload.data.academic.reviewer_notes, undefined);
  assert.equal(payload.data.bookmarks[0].opportunity_id, "synthetic-opportunity");
  assert.equal(payload.data.submissions, undefined);
  assert.equal(payload.data.referrals[0].referred_user_email, undefined);
  assert.equal(payload.data.pointsLedger[0].description, undefined);
  assert.equal(payload.data.notifications[0].title, undefined);
  await assert.rejects(exportLifecycle.consumePersonalDataExport({ enabled: true, policyApproved: true, claims, subjectUserId: subject, requestId: prepared.requestId, capability: prepared.downloadCapability, now: new Date(now.getTime() + 2), ...a }), /invalid or expired/);
  await assert.rejects(exportLifecycle.consumePersonalDataExport({ enabled: true, policyApproved: true, claims: { ...claims, sub: "f7be8e0b-8098-4401-a9b1-832211fcaa2e" }, subjectUserId: "f7be8e0b-8098-4401-a9b1-832211fcaa2e", requestId: prepared.requestId, capability: prepared.downloadCapability, now, ...a }), /invalid or expired/);
});

test("duplicate export retries do not create a second artifact or reissue a single-use capability", async () => {
  const a = createExportAdapters();
  let sourceReads = 0;
  const args = { enabled: true, policyApproved: true, policyVersion: "synthetic-v1", claims, subjectUserId: subject, source: async () => { sourceReads += 1; return exportSource; }, idempotencyKey: "0123456789abcdef", now, ...a };
  const first = await exportLifecycle.preparePersonalDataExport(args);
  assert.equal(first.status, "ready");
  const duplicate = await exportLifecycle.preparePersonalDataExport(args);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.downloadCapability, null);
  assert.equal(a.objects.size, 1);
  assert.equal(sourceReads, 1);
});

test("cross-account export capability checks do not consume the owner's one-use capability", async () => {
  const a = createExportAdapters();
  const prepared = await exportLifecycle.preparePersonalDataExport({ enabled: true, policyApproved: true, policyVersion: "synthetic-v1", claims, subjectUserId: subject, source: exportSource, idempotencyKey: "owner-bound-key-0123", now, ...a });
  assert.equal(await a.store.readyForOwner(prepared.requestId, "f7be8e0b-8098-4401-a9b1-832211fcaa2e", "0".repeat(64)), null);
  const ownerPayload = await exportLifecycle.consumePersonalDataExport({ enabled: true, policyApproved: true, claims, subjectUserId: subject, requestId: prepared.requestId, capability: prepared.downloadCapability, now: new Date(now.getTime() + 1), ...a });
  assert.equal(ownerPayload.data.account.id, subject);
});

test("temporary Storage failure leaves the export capability usable for a retry", async () => {
  const a = createExportAdapters();
  const prepared = await exportLifecycle.preparePersonalDataExport({ enabled: true, policyApproved: true, policyVersion: "synthetic-v1", claims, subjectUserId: subject, source: exportSource, idempotencyKey: "storage-retry-key-0123", now, ...a });
  const getEncrypted = a.storage.getEncrypted.bind(a.storage);
  let failOnce = true;
  a.storage.getEncrypted = async (key) => {
    if (failOnce) { failOnce = false; throw new Error("synthetic transient Storage outage"); }
    return getEncrypted(key);
  };
  const args = { enabled: true, policyApproved: true, claims, subjectUserId: subject, requestId: prepared.requestId, capability: prepared.downloadCapability, now: new Date(now.getTime() + 1), ...a };
  await assert.rejects(exportLifecycle.consumePersonalDataExport(args), /Storage outage/);
  assert.equal(a.store.rows.get(prepared.requestId).state, "ready");
  const payload = await exportLifecycle.consumePersonalDataExport(args);
  assert.equal(payload.data.account.id, subject);
  assert.equal(a.store.rows.get(prepared.requestId).state, "consumed");
});

test("interrupted export retries reclaim the same request and remove the abandoned encrypted artifact", async () => {
  const a = createExportAdapters();
  const markReady = a.store.markReady.bind(a.store);
  let interrupt = true;
  a.store.markReady = async (id, token) => {
    if (interrupt) { interrupt = false; throw new Error("synthetic process interruption"); }
    await markReady(id, token);
  };
  const args = { enabled: true, policyApproved: true, policyVersion: "synthetic-v1", claims, subjectUserId: subject, source: exportSource, idempotencyKey: "0123456789abcdef", now, ...a };
  await assert.rejects(exportLifecycle.preparePersonalDataExport(args), /Export preparation failed/);
  const request = [...a.store.rows.values()][0];
  const abandonedKey = request.objectKey;
  assert.equal(request.state, "failed");
  assert.equal(a.objects.has(abandonedKey), false);
  const retry = await exportLifecycle.preparePersonalDataExport(args);
  assert.equal(retry.status, "ready");
  assert.equal(retry.requestId, request.id);
  assert.notEqual(a.store.rows.get(request.id).objectKey, abandonedKey);
  assert.equal(a.objects.has(abandonedKey), false);
  assert.equal(a.objects.size, 1);
});

test("export cleanup retries deletion and marks completion only after absence is confirmed", async () => {
  const a = createExportAdapters({ removeFails: true });
  const prepared = await exportLifecycle.preparePersonalDataExport({ enabled: true, policyApproved: true, policyVersion: "synthetic-v1", claims, subjectUserId: subject, source: exportSource, idempotencyKey: "0123456789abcdef", now, ...a, ttlMs: 1 });
  await assert.rejects(exportLifecycle.consumePersonalDataExport({ enabled: true, policyApproved: true, claims, subjectUserId: subject, requestId: prepared.requestId, capability: prepared.downloadCapability, now: new Date(now.getTime() + 2), ...a }), /invalid or expired/);
  let result = await exportLifecycle.cleanupExpiredPersonalExports({ now: new Date(now.getTime() + 2), limit: 10, store: a.store, storage: a.storage, audit: a.audit });
  assert.deepEqual(result, { expired: 0, retryable: 1 });
  assert.equal(a.store.rows.get(prepared.requestId).state, "ready");
  a.storage.remove = async (key) => { a.objects.delete(key); };
  result = await exportLifecycle.cleanupExpiredPersonalExports({ now: new Date(now.getTime() + 3), limit: 10, store: a.store, storage: a.storage, audit: a.audit });
  assert.deepEqual(result, { expired: 1, retryable: 0 });
  assert.equal(a.store.rows.get(prepared.requestId).state, "expired");
});

test("simultaneous export downloads consume one capability exactly once", async () => {
  const a = createExportAdapters();
  const prepared = await exportLifecycle.preparePersonalDataExport({ enabled: true, policyApproved: true, policyVersion: "synthetic-v1", claims, subjectUserId: subject, source: exportSource, idempotencyKey: "0123456789abcdef", now, ...a });
  const args = { enabled: true, policyApproved: true, claims, subjectUserId: subject, requestId: prepared.requestId, capability: prepared.downloadCapability, now: new Date(now.getTime() + 1), ...a };
  const results = await Promise.allSettled([
    exportLifecycle.consumePersonalDataExport(args),
    exportLifecycle.consumePersonalDataExport(args),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected").length, 1);
  assert.equal(a.store.rows.get(prepared.requestId).state, "consumed");
});

function erasureStore(job) {
  const states = new Map(erasurePlan.ACCOUNT_ERASURE_ORDER.map((step) => [step, "pending"]));
  let lockTail = Promise.resolve();
  return {
    job: { ...job }, states, tombstones: [],
    async withRequestLock(_id, action) {
      const prior = lockTail;
      let release;
      lockTail = new Promise((resolve) => { release = resolve; });
      await prior;
      try { return await action(); } finally { release(); }
    },
    async current() { return { ...this.job }; },
    async setProcessing() {},
    async stepState(_id, step) { return this.states.get(step); },
    async markStep(_id, step, state) { this.states.set(step, state); },
    async addTombstone(...value) { this.tombstones.push(value); },
    async complete() { this.job.state = "completed"; },
    async retryable() { this.job.state = "retryable"; },
  };
}
const actions = () => Object.fromEntries(erasurePlan.ACCOUNT_ERASURE_ORDER.map((step) => [step, async () => {}]));
const job = { requestId, subjectUserId: subject, verifiedSubjectUserId: subject, state: "scheduled", requestedAt: "2027-01-02T11:30:00.000Z", ownerReauthenticatedAt: "2027-01-02T11:20:00.000Z", eligibleAfter: "2027-01-09T11:30:00.000Z", cancelledAt: null };
const erasureArgs = (store, extra = {}) => ({ gate: { allowed: true }, subjectUserId: subject, requestId, now, store, actions: actions(), ...extra });

test("erasure executor blocks closed gates, unverified request-time auth, and the proposed cancellation window", async () => {
  const store = erasureStore({ ...job, eligibleAfter: "2027-01-09T12:00:00.000Z" });
  assert.equal((await erasure.executeAccountErasure(erasureArgs(store, { gate: { allowed: false } }))).status, "blocked");
  const unauthenticated = erasureStore({ ...job, ownerReauthenticatedAt: "2027-01-02T10:00:00.000Z" });
  assert.equal((await erasure.executeAccountErasure(erasureArgs(unauthenticated))).reason, "owner_auth_required");
  const earlySchedule = erasureStore({ ...job, eligibleAfter: "2027-01-02T12:00:00.000Z" });
  assert.equal((await erasure.executeAccountErasure(erasureArgs(earlySchedule))).reason, "not_actionable");
  const cancelled = erasureStore({ ...job, state: "cancelled", cancelledAt: now.toISOString() });
  assert.equal((await erasure.executeAccountErasure(erasureArgs(cancelled))).reason, "not_actionable");
  const otherAccount = "f7be8e0b-8098-4401-a9b1-832211fcaa2e";
  assert.equal((await erasure.executeAccountErasure(erasureArgs(store, { subjectUserId: otherAccount }))).reason, "not_actionable");
  assert.equal((await erasure.executeAccountErasure(erasureArgs(store))).status, "deferred");
  assert.equal(store.states.get(erasurePlan.ACCOUNT_ERASURE_ORDER[0]), "pending");
});

test("erasure worker resumes after the approved delay, checkpoints steps, and writes a digest tombstone", async () => {
  const store = erasureStore(job);
  const calls = [];
  const stepActions = Object.fromEntries(erasurePlan.ACCOUNT_ERASURE_ORDER.map((step) => [step, async (context) => { calls.push(step); if (step === "reconcile_referrals_and_impact_ledger") assert.equal(context.pointsLedgerDisposition, "append_compensating_entries_only"); }]));
  const result = await erasure.executeAccountErasure(erasureArgs(store, { now: new Date("2027-01-09T12:00:00.000Z"), actions: stepActions }));
  assert.equal(result.status, "completed");
  assert.equal(result.stepsCompleted, erasurePlan.ACCOUNT_ERASURE_ORDER.length);
  assert.equal(calls.length, erasurePlan.ACCOUNT_ERASURE_ORDER.length);
  assert.equal(store.tombstones.length, 1);
  assert.match(store.tombstones[0][1], /^[a-f0-9]{64}$/);
  assert.notEqual(store.tombstones[0][1], subject);
  assert.equal((await erasure.executeAccountErasure(erasureArgs(store, { now: new Date("2027-01-09T12:00:01.000Z"), actions: stepActions }))).status, "blocked");
});

test("synthetic erasure disposition executes each ordered handler, preserves append-only ledger history, and sends completion last", async () => {
  const store = erasureStore(job);
  const other = "f7be8e0b-8098-4401-a9b1-832211fcaa2e";
  const synthetic = {
    authUsers: new Set([subject, other]),
    personalRows: [{ owner: subject, kind: "profile" }, { owner: subject, kind: "private-preference" }, { owner: other, kind: "profile" }],
    sharedRows: [{ creator: subject, title: "retained synthetic shared listing" }],
    objects: new Set([`${subject}/synthetic-photo.jpg`, `${other}/synthetic-photo.jpg`]),
    ledger: [{ owner: subject, amount: 100, kind: "award" }, { owner: other, amount: 100, kind: "award" }],
    queued: new Set([subject, other]),
    notices: [],
    audit: [],
    restriction: false,
  };
  const calls = [];
  const stepActions = {
    verify_recent_auth_and_ownership: async ({ subjectUserId }) => { assert.equal(synthetic.authUsers.has(subjectUserId), true); calls.push("verified"); },
    cancel_before_irreversible_work: async () => { calls.push("cancellation_window_elapsed"); },
    mark_processing_and_block_access: async () => { synthetic.restriction = true; calls.push("restricted"); },
    cancel_queued_jobs_and_revoke_public_tokens: async () => { synthetic.queued.delete(subject); calls.push("queues_revoked"); },
    delete_private_storage_through_storage_api_and_confirm: async () => { for (const key of [...synthetic.objects]) if (key.startsWith(`${subject}/`)) synthetic.objects.delete(key); calls.push("storage_removed"); },
    remove_or_anonymize_owned_relational_records: async () => { synthetic.personalRows = synthetic.personalRows.filter((row) => row.owner !== subject); synthetic.sharedRows = synthetic.sharedRows.map((row) => row.creator === subject ? { ...row, creator: null } : row); calls.push("relational_dispositioned"); },
    reconcile_referrals_and_impact_ledger: async ({ requestId, pointsLedgerDisposition }) => {
      assert.equal(pointsLedgerDisposition, "append_compensating_entries_only");
      if (!synthetic.ledger.some((entry) => entry.requestId === requestId && entry.kind === "erasure_reversal")) {
        const balance = synthetic.ledger.filter((entry) => entry.owner === subject).reduce((sum, entry) => sum + entry.amount, 0);
        if (balance !== 0) synthetic.ledger.push({ owner: subject, amount: -balance, kind: "erasure_reversal", requestId });
      }
      calls.push("ledger_reconciled");
    },
    write_minimized_processing_audit: async ({ subjectDigest }) => { synthetic.audit.push({ subjectDigest, event: "synthetic_erasure_processed" }); calls.push("audit_written"); },
    delete_auth_user_after_storage_cleanup: async ({ subjectUserId }) => { assert.equal([...synthetic.objects].some((key) => key.startsWith(`${subjectUserId}/`)), false); synthetic.authUsers.delete(subjectUserId); calls.push("auth_deleted"); },
    verify_no_owned_objects_or_actionable_rows: async ({ subjectUserId }) => { assert.equal(synthetic.authUsers.has(subjectUserId), false); assert.equal(synthetic.personalRows.some((row) => row.owner === subjectUserId), false); assert.equal([...synthetic.objects].some((key) => key.startsWith(`${subjectUserId}/`)), false); calls.push("absence_verified"); },
    create_backup_erasure_tombstone: async () => { calls.push("tombstone_created"); },
    send_policy_approved_completion_notice: async ({ requestId }) => { assert.equal(store.tombstones.length, 1); synthetic.notices.push({ requestId, to: "synthetic@example.invalid" }); calls.push("completion_notice"); },
  };
  const result = await erasure.executeAccountErasure(erasureArgs(store, { now: new Date("2027-01-09T12:00:00.000Z"), actions: stepActions }));
  assert.equal(result.status, "completed");
  assert.equal(synthetic.authUsers.has(subject), false);
  assert.equal(synthetic.authUsers.has(other), true);
  assert.deepEqual(synthetic.personalRows, [{ owner: other, kind: "profile" }]);
  assert.deepEqual(synthetic.sharedRows, [{ creator: null, title: "retained synthetic shared listing" }]);
  assert.deepEqual([...synthetic.objects], [`${other}/synthetic-photo.jpg`]);
  assert.deepEqual(synthetic.ledger.map(({ amount }) => amount), [100, 100, -100]);
  assert.equal(synthetic.ledger.filter((entry) => entry.kind === "erasure_reversal").length, 1);
  assert.equal(synthetic.audit[0].subjectDigest, store.tombstones[0][1]);
  assert.deepEqual(synthetic.notices, [{ requestId, to: "synthetic@example.invalid" }]);
  assert.equal(calls.at(-1), "completion_notice");
  const completedStepCalls = calls.slice();
  await stepActions.reconcile_referrals_and_impact_ledger({ requestId, subjectUserId: subject, subjectDigest: store.tombstones[0][1], step: "reconcile_referrals_and_impact_ledger", pointsLedgerDisposition: "append_compensating_entries_only" });
  assert.equal(synthetic.ledger.filter((entry) => entry.kind === "erasure_reversal").length, 1);
  assert.deepEqual(completedStepCalls, ["verified", "cancellation_window_elapsed", "restricted", "queues_revoked", "storage_removed", "relational_dispositioned", "ledger_reconciled", "audit_written", "auth_deleted", "absence_verified", "tombstone_created", "completion_notice"]);
  assert.equal(calls.at(-1), "ledger_reconciled");
});

test("erasure resumes after interruption without replaying completed checkpoints", async () => {
  const store = erasureStore(job);
  const counts = new Map();
  let fail = true;
  const stepActions = Object.fromEntries(erasurePlan.ACCOUNT_ERASURE_ORDER.map((step) => [step, async () => {
    counts.set(step, (counts.get(step) ?? 0) + 1);
    if (step === "delete_private_storage_through_storage_api_and_confirm" && fail) { fail = false; throw new Error("synthetic interruption"); }
  }]));
  const first = await erasure.executeAccountErasure(erasureArgs(store, { now: new Date("2027-01-09T12:00:00.000Z"), actions: stepActions }));
  assert.equal(first.status, "retryable");
  assert.equal(counts.get("verify_recent_auth_and_ownership"), 1);
  const second = await erasure.executeAccountErasure(erasureArgs(store, { now: new Date("2027-01-09T12:00:01.000Z"), actions: stepActions }));
  assert.equal(second.status, "completed");
  assert.equal(counts.get("verify_recent_auth_and_ownership"), 1);
  assert.equal(counts.get("delete_private_storage_through_storage_api_and_confirm"), 2);
});

test("concurrent erasure workers serialize on the request and execute each step once", async () => {
  const store = erasureStore(job);
  const counts = new Map();
  const stepActions = Object.fromEntries(erasurePlan.ACCOUNT_ERASURE_ORDER.map((step) => [step, async () => {
    counts.set(step, (counts.get(step) ?? 0) + 1);
    await new Promise((resolve) => setImmediate(resolve));
  }]));
  const at = new Date("2027-01-09T12:00:00.000Z");
  const results = await Promise.all([
    erasure.executeAccountErasure(erasureArgs(store, { now: at, actions: stepActions })),
    erasure.executeAccountErasure(erasureArgs(store, { now: at, actions: stepActions })),
  ]);
  assert.equal(results.filter((result) => result.status === "completed").length, 1);
  assert.equal(results.filter((result) => result.status === "blocked").length, 1);
  for (const step of erasurePlan.ACCOUNT_ERASURE_ORDER) assert.equal(counts.get(step), 1, step);
  assert.equal(store.tombstones.length, 1);
});

function quarantineStorage({ failDelete = false } = {}) {
  const objects = new Map(); const queued = []; const cleaned = [];
  return {
    objects, queued, cleaned,
    async putQuarantine(key, bytes) { objects.set(key, Buffer.from(bytes)); },
    async promoteForAuthorizedReview(from, to) { const bytes = objects.get(from); if (!bytes) throw new Error("missing"); objects.delete(from); objects.set(to, bytes); },
    async remove(key) { if (failDelete && objects.has(key)) throw new Error("synthetic storage failure"); objects.delete(key); },
    async exists(key) { return objects.has(key); },
    async expired() { return [...objects.keys()].filter((key) => key.startsWith("quarantine/")).map((objectKey) => ({ objectKey })); },
    async markCleaned(key) { cleaned.push(key); },
    async enqueueCleanup(key, code) { queued.push({ key, code }); },
  };
}
const validBytes = Buffer.from("synthetic decoded image");
const validate = async (bytes) => ({ accepted: true, decodedBytes: bytes, detectedType: "image/jpeg" });
const healthyScanner = (status = "clean", updatedAt = now.toISOString()) => ({ health: async () => ({ available: true, signaturesUpdatedAt: updatedAt }), scan: async () => ({ status }) });

test("quarantine promotes only authorized, decoded, clean content with fresh scanner signatures", async () => {
  const storage = quarantineStorage(); const events = [];
  const args = { authenticatedSubject: subject, authorizedForUpload: true, bytes: validBytes, now, validate, scanner: healthyScanner(), storage, audit: { write: async (...event) => events.push(event) } };
  const result = await quarantine.quarantineAndScanDocument(args);
  assert.deepEqual(result, { status: "promoted_for_review" });
  assert.equal([...storage.objects.keys()].length, 1);
  assert.match([...storage.objects.keys()][0], /^review\//);
  assert.ok(events.every((event) => event.length === 2));
});

test("quarantine fails closed for unauthorized, invalid, infected, unavailable, and stale scanner states", async () => {
  const base = { authenticatedSubject: subject, authorizedForUpload: true, bytes: validBytes, now, validate, storage: quarantineStorage(), audit: { write: async () => {} } };
  assert.equal((await quarantine.quarantineAndScanDocument({ ...base, authorizedForUpload: false, scanner: healthyScanner() })).reason, "unauthorized");
  assert.equal((await quarantine.quarantineAndScanDocument({ ...base, bytes: Buffer.alloc(0), scanner: healthyScanner() })).reason, "invalid_content");
  for (const [scanner, expected] of [
    [healthyScanner("infected"), "infected"],
    [{ health: async () => ({ available: false, signaturesUpdatedAt: null }), scan: async () => ({ status: "clean" }) }, "scanner_unavailable"],
    [healthyScanner("clean", "2026-12-30T00:00:00.000Z"), "stale_signatures"],
    [healthyScanner("scanner_error"), "scanner_error"],
  ]) {
    const storage = quarantineStorage();
    const result = await quarantine.quarantineAndScanDocument({ ...base, storage, scanner });
    assert.equal(result.status, "rejected");
    assert.equal(result.reason, expected);
    assert.equal([...storage.objects.keys()].some((key) => key.startsWith("review/")), false);
  }
});

test("quarantine rolls back a promoted object when the promotion audit fails", async () => {
  const storage = quarantineStorage();
  const result = await quarantine.quarantineAndScanDocument({
    authenticatedSubject: subject,
    authorizedForUpload: true,
    bytes: validBytes,
    now,
    validate,
    scanner: healthyScanner(),
    storage,
    audit: { write: async (event) => { if (event === "scan_promoted" || event === "scan_rejected") throw new Error("synthetic audit failure"); } },
  });
  assert.deepEqual(result, { status: "rejected", reason: "scanner_error", cleanupPending: false, auditPending: true });
  assert.equal(storage.objects.size, 0);
});

test("quarantine queues failed cleanup and retries expired private objects only after absence", async () => {
  const storage = quarantineStorage({ failDelete: true });
  const base = { authenticatedSubject: subject, authorizedForUpload: true, bytes: validBytes, now, validate, scanner: healthyScanner("infected"), storage, audit: { write: async () => {} } };
  const rejected = await quarantine.quarantineAndScanDocument(base);
  assert.equal(rejected.cleanupPending, true);
  assert.equal(storage.queued.length, 1);
  storage.remove = async (key) => { storage.objects.delete(key); };
  const cleaned = await quarantine.cleanExpiredQuarantine({ now, limit: 10, storage, audit: { write: async () => {} } });
  assert.deepEqual(cleaned, { cleaned: 1, retryable: 0 });
});

test("synthetic recovery requires the independent marker and verifies migrations, private buckets, and erasure replay", async () => {
  const target = { projectId: "ZevunioPhase41QA", disposableMarker: "marker-synthetic", syntheticOnly: true, apiOrigin: "http://127.0.0.1:56321", databaseHost: "127.0.0.1" };
  const calls = [];
  const adapter = {
    async restoreDatabaseArtifact() { calls.push("database"); }, async restoreStorageArtifact() { calls.push("storage"); },
    async migrationLedger() { return { migrationCount: 72, lastAppliedMigration: "20270101190000_phase_9e1_privacy_lifecycle.sql" }; },
    async storageBucketPolicies() { return [{ name: "verification-documents", public: false }, { name: "student-profile-photos", public: false }]; },
    async replayErasureTombstones() { calls.push("tombstones"); return 3; }, async verifyTombstonedAccountsAbsent() { calls.push("verified-absent"); return true; },
  };
  const args = { enabled: true, target, expectedProjectId: target.projectId, expectedMarker: target.disposableMarker, expectedMigrationCount: 72, expectedLastMigration: "20270101190000_phase_9e1_privacy_lifecycle.sql", expectedPrivateBuckets: ["verification-documents", "student-profile-photos"], adapter };
  assert.deepEqual(await recovery.rehearseSyntheticRecovery(args), { status: "verified", migrationCount: 72, privateBucketCount: 2, tombstonesReplayed: 3 });
  assert.deepEqual(calls, ["database", "storage", "tombstones", "verified-absent"]);
  await assert.rejects(recovery.rehearseSyntheticRecovery({ ...args, target: { ...target, disposableMarker: "wrong" } }), /marker-verified/);
  await assert.rejects(recovery.rehearseSyntheticRecovery({ ...args, target: { ...target, databaseHost: "54322" } }), /marker-verified/);
});

test("erasure Storage adapter accepts only subject-owned allowlisted references and confirms deletion through the Storage API", async () => {
  const objectPaths = new Map([
    ["student-profile-photos", new Set([`${subject}/2b5e7e50-0ec3-4f21-a2f0-1d7a98b1db60.jpg`])],
    ["student-verification", new Set([`${subject}/2b5e7e50-0ec3-4f21-a2f0-1d7a98b1db61.jpg`])],
    ["zevunio-personal-exports", new Set(["personal-exports/" + "a".repeat(48) + ".enc"])],
    ["zevunio-document-quarantine", new Set(["pending/2b5e7e50-0ec3-4f21-a2f0-1d7a98b1db62.jpg"])],
  ]);
  const rows = [
    { bucket_id: "student-profile-photos", object_path: [...objectPaths.get("student-profile-photos")][0] },
    { bucket_id: "student-verification", object_path: [...objectPaths.get("student-verification")][0] },
    { bucket_id: "zevunio-personal-exports", object_path: [...objectPaths.get("zevunio-personal-exports")][0] },
    { bucket_id: "zevunio-document-quarantine", object_path: [...objectPaths.get("zevunio-document-quarantine")][0] },
  ];
  const client = {
    async rpc(name, args) {
      assert.equal(name, "list_account_erasure_storage_objects");
      assert.equal(args.p_subject_user_id, subject);
      return { data: rows, error: null };
    },
    storage: {
      from(bucketId) {
        return {
          async remove(paths) {
            for (const path of paths) objectPaths.get(bucketId)?.delete(path);
            return { error: null };
          },
          async list(prefix, options) {
            const targetName = options.search;
            const fullPath = prefix ? `${prefix}/${targetName}` : targetName;
            return { data: objectPaths.get(bucketId)?.has(fullPath) ? [{ name: targetName }] : [], error: null };
          },
        };
      },
    },
  };
  const storage = new supabaseAdapters.SupabaseOwnedErasureStorage(client);
  assert.equal((await storage.listOwnedObjects(subject)).length, 4);
  assert.equal(await storage.removeOwnedObjects(subject), 4);
  assert.deepEqual([...objectPaths.values()].map((set) => set.size), [0, 0, 0, 0]);

  rows[0] = { bucket_id: "organisation-verification", object_path: "shared-org/document.jpg" };
  await assert.rejects(storage.listOwnedObjects(subject), /response was invalid/);
  rows[0] = { bucket_id: "zevunio-document-quarantine", object_path: "pending/../private.jpg" };
  await assert.rejects(storage.listOwnedObjects(subject), /response was invalid/);
});

import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = new URL("../", import.meta.url);

function loadTypeScript(relativePath) {
  const source = readFileSync(new URL(relativePath, root), "utf8");
  const js = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true });
  const compiledModule = { exports: {} };
  const localRequire = (name) => name === "server-only" ? {} : require(name);
  new Function("require", "module", "exports", "process", "Buffer", js)(localRequire, compiledModule, compiledModule.exports, process, Buffer);
  return compiledModule.exports;
}

const proxy = loadTypeScript("src/lib/security/trusted-proxy.ts");
const privacyGates = loadTypeScript("src/features/privacy/server/execution-gates.ts");
const exportEnvelope = loadTypeScript("src/features/privacy/server/export-envelope.ts");
const personalExport = loadTypeScript("src/features/privacy/server/personal-data-export.ts");
const erasurePlan = loadTypeScript("src/features/privacy/server/erasure-plan.ts");
const clamav = loadTypeScript("src/features/privacy/server/clamav-instream.ts");
const operationalContext = loadTypeScript("src/lib/security/operational-context.ts");
const cspCandidate = await import(new URL("../scripts/lib/csp-candidate.mjs", import.meta.url));

const proxySecret = "synthetic-proxy-hmac-key-for-tests-only-32-bytes";
const proxyNow = 1_800_000_000;
const signingMessage = (address, timestamp) => `zevunio-trusted-proxy-client-ip-v1\0${address}\0${timestamp}`;
const signedHeaders = (address, key = proxySecret, timestamp = String(proxyNow)) => new Headers({
  "x-zevunio-client-ip": address,
  "x-zevunio-proxy-timestamp": timestamp,
  "x-zevunio-proxy-signature": `v1=${createHmac("sha256", key).update(signingMessage(address, timestamp)).digest("hex")}`,
});

test("trusted proxy context accepts only a canonical signed address and ignores client-supplied forwarding headers", () => {
  assert.equal(proxy.trustedProxyClientIp(signedHeaders("203.0.113.10"), proxySecret, proxyNow), "203.0.113.10");
  assert.equal(proxy.trustedProxyClientIp(new Headers({ "x-real-ip": "203.0.113.10", "x-forwarded-for": "203.0.113.10" }), proxySecret, proxyNow), null);
  assert.equal(proxy.trustedProxyClientIp(signedHeaders("203.0.113.10"), "short", proxyNow), null);
  assert.equal(proxy.trustedProxyClientIp(signedHeaders("203.0.113.10"), "wrong-synthetic-key-that-is-at-least-32-bytes", proxyNow), null);
  assert.equal(proxy.trustedProxyClientIp(signedHeaders("203.0.113.10"), proxySecret, proxyNow + 120), null);
  const modified = signedHeaders("203.0.113.10");
  modified.set("x-zevunio-client-ip", "203.0.113.11");
  assert.equal(proxy.trustedProxyClientIp(modified, proxySecret, proxyNow), null);
  assert.equal(proxy.trustedProxyClientIp(signedHeaders("203.0.113.10, 203.0.113.11"), proxySecret, proxyNow), null);
  assert.equal(proxy.trustedProxyClientIp(signedHeaders("2001:0db8:0:0:0:0:0:1"), proxySecret, proxyNow), null);
});

test("privacy execution gates require runtime enablement, policy approval, and a version", () => {
  assert.deepEqual(privacyGates.privacyOperationGate("account_erasure", {}), { allowed: false, code: "operation_disabled" });
  const enabled = { ZEVUNIO_ACCOUNT_ERASURE_EXECUTION_ENABLED: "true" };
  assert.deepEqual(privacyGates.privacyOperationGate("account_erasure", enabled), { allowed: false, code: "policy_unapproved" });
  enabled.ZEVUNIO_ACCOUNT_ERASURE_POLICY_APPROVED = "true";
  assert.deepEqual(privacyGates.privacyOperationGate("account_erasure", enabled), { allowed: false, code: "policy_version_missing" });
  enabled.ZEVUNIO_ACCOUNT_ERASURE_POLICY_VERSION = "approved-policy-v1";
  assert.deepEqual(privacyGates.privacyOperationGate("account_erasure", enabled), { allowed: true, policyVersion: "approved-policy-v1" });
  assert.equal(privacyGates.privacyOperationGate("account_erasure", { ...enabled, ZEVUNIO_ACCOUNT_ERASURE_POLICY_VERSION: "unsafe value" }).allowed, false);
});

test("recent-auth and subject ownership helpers accept only server-verified claim shapes", () => {
  const subject = "2b5e7e50-0ec3-4f21-a2f0-1d7a98b1db61";
  assert.equal(privacyGates.hasRecentAuthentication({ sub: subject, auth_time: 1_000 }, 1_899), true);
  assert.equal(privacyGates.hasRecentAuthentication({ sub: subject, auth_time: 1_000 }, 1_901), false);
  assert.equal(privacyGates.hasRecentAuthentication({ sub: subject, auth_time: "1000" }, 1_100), false);
  assert.equal(privacyGates.hasRecentAuthentication({ sub: subject, amr: [{ method: "password", timestamp: 1000 }] }, 1899), true);
  assert.equal(privacyGates.hasRecentAuthentication({ sub: subject, amr: [{ method: "password", timestamp: 1000 }] }, 1901), false);
  assert.equal(privacyGates.hasRecentAuthentication({ sub: subject, amr: [{ method: "token_refresh", timestamp: 1000 }] }, 1100), false);
  assert.equal(privacyGates.hasRecentAuthentication({ sub: subject, amr: [{ method: "password", timestamp: 1101 }] }, 1100), false);
  assert.equal(privacyGates.hasRecentAuthentication({ sub: subject, iat: 1099 }, 1100), false);
  assert.equal(privacyGates.verifiedSubjectOwnsRecord({ sub: subject }, subject.toUpperCase()), true);
  assert.equal(privacyGates.verifiedSubjectOwnsRecord({ sub: subject }, "e2a1af2d-77a1-44f2-9c15-e5150b2aef8c"), false);
});

test("personal export builder keeps only allowlisted self data and excludes internal or other-user fields", () => {
  const subject = "2b5e7e50-0ec3-4f21-a2f0-1d7a98b1db61";
  const result = personalExport.buildPersonalDataExport(subject, subject, {
    account: { id: subject, email: "student@example.invalid", password_hash: "never-export", role: "administrator" },
    profile: { full_name: "Synthetic Student", biography: "Test profile", profile_photo_object_path: "private/path.jpg" },
    verification: { status: "approved", reviewer_notes: "internal-only", student_visible_reason_text: null },
    referrals: [{ code: "SYNTHETIC", status: "pending", referred_user_email: "other@example.invalid" }],
    notifications: [{ category: "review", title: "A review update", body: "unapproved message body", provider_token: "secret" }],
  }, new Date("2027-01-01T00:00:00Z"));
  assert.deepEqual(result.data.account, { id: subject, email: "student@example.invalid" });
  assert.deepEqual(result.data.profile, { full_name: "Synthetic Student", biography: "Test profile" });
  assert.deepEqual(result.data.verification, { status: "approved", student_visible_reason_text: null });
  assert.deepEqual(result.data.referrals, [{ code: "SYNTHETIC", status: "pending" }]);
  assert.deepEqual(result.data.notifications, [{ category: "review" }]);
  assert.throws(() => personalExport.buildPersonalDataExport(subject, "e2a1af2d-77a1-44f2-9c15-e5150b2aef8c", { account: { id: subject } }), /ownership/);
  assert.throws(() => personalExport.buildPersonalDataExport(subject, subject, { account: { id: "e2a1af2d-77a1-44f2-9c15-e5150b2aef8c" } }), /did not match/);
});

test("personal export envelope authenticates ciphertext and enforces short expiry", () => {
  const key = randomBytes(32).toString("base64");
  const now = new Date("2027-01-01T00:00:00Z");
  const payload = { schemaVersion: "1.0", account: { id: "synthetic" } };
  const envelope = exportEnvelope.encryptPersonalExport(payload, key, now, 60_000);
  assert.equal(envelope.ciphertext.includes("synthetic"), false);
  assert.deepEqual(exportEnvelope.decryptPersonalExport(envelope, key, new Date(now.getTime() + 59_999)), payload);
  assert.throws(() => exportEnvelope.decryptPersonalExport(envelope, key, new Date(now.getTime() + 60_000)), /expired/);
  assert.throws(() => exportEnvelope.encryptPersonalExport(payload, "not-a-key", now), /key/);
  assert.throws(() => exportEnvelope.encryptPersonalExport(payload, key, now, 24 * 60 * 60 * 1000 + 1), /expiry/);
  assert.throws(() => exportEnvelope.decryptPersonalExport({ ...envelope, ciphertext: Buffer.from("tampered").toString("base64") }, key, now), /Unsupported state|authenticate|unable|bad decrypt/i);
});

test("erasure plan keeps storage deletion before Auth removal and requires a tombstone", () => {
  const blocked = erasurePlan.planAccountErasure({ allowed: false, code: "operation_disabled" });
  assert.equal(blocked.executionAvailable, false);
  assert.equal(erasurePlan.planAccountErasure({ allowed: true, policyVersion: "synthetic-v1" }).reason, "destructive_actions_and_policy_acceptance_required");
  assert.equal(blocked.policyGateOpen, false);
  assert.ok(blocked.steps.indexOf("delete_private_storage_through_storage_api_and_confirm") < blocked.steps.indexOf("delete_auth_user_after_storage_cleanup"));
  assert.ok(blocked.steps.includes("create_backup_erasure_tombstone"));
});

test("operational context is allowlisted and drops personal, credential, and object fields", () => {
  const result = operationalContext.safeOperationalContext({
    event: "worker.retry", status: "deferred", attempt: 2, retryable: true,
    email: "student@example.invalid", access_token: "synthetic-secret", objectPath: "private/key.jpg",
    error: "student name and stack trace", durationMs: 125,
  });
  assert.deepEqual(result, { event: "worker.retry", status: "deferred", attempt: 2, retryable: true, durationMs: 125 });
});

test("CSP report-only candidate remains narrow and never uses unsafe-eval or wildcards", () => {
  const policy = cspCandidate.buildReportOnlyCspCandidate("https://app.example.test", "https://project.example.test");
  assert.match(policy, /default-src 'self'/);
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.doesNotMatch(policy, /unsafe-eval|\*/);
  assert.throws(() => cspCandidate.buildReportOnlyCspCandidate("https://user:pass@app.example.test", "https://project.example.test"), /credential-free/);
});

async function fakeClamServer(reply, { stall = false, versionReply = null } = {}) {
  const server = createServer((socket) => {
    let input = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      input = Buffer.concat([input, chunk]);
      if (input.includes(Buffer.from("zVERSION\0"))) {
        if (!stall && versionReply) socket.end(versionReply);
        return;
      }
      if (stall || !input.includes(Buffer.from("zINSTREAM\0"))) return;
      const prefix = Buffer.from("zINSTREAM\0").length;
      let offset = prefix;
      let complete = false;
      while (input.length >= offset + 4) {
        const length = input.readUInt32BE(offset);
        offset += 4;
        if (length === 0) { complete = true; break; }
        if (input.length < offset + length) return;
        offset += length;
      }
      if (complete) socket.end(reply);
    });
  });
  await new Promise((resolve, reject) => server.listen(0, "127.0.0.1", resolve).once("error", reject));
  return { server, port: server.address().port };
}

test("ClamAV INSTREAM mock permits only clean files and fails closed on infection or scanner failure", async () => {
  const bytes = Buffer.from("synthetic document bytes");
  const clean = await fakeClamServer(Buffer.from("stream: OK\0"));
  try {
    assert.deepEqual(await clamav.scanWithClamAvInstream(bytes, { enabled: true, host: "127.0.0.1", port: clean.port }), { allowed: true, status: "clean" });
  } finally { await new Promise((resolve) => clean.server.close(resolve)); }
  const infected = await fakeClamServer(Buffer.from("stream: Synthetic-Test-Signature FOUND\0"));
  try {
    assert.deepEqual(await clamav.scanWithClamAvInstream(bytes, { enabled: true, host: "127.0.0.1", port: infected.port }), { allowed: false, status: "infected" });
  } finally { await new Promise((resolve) => infected.server.close(resolve)); }
  const failure = await fakeClamServer(Buffer.from("INSTREAM size limit exceeded. ERROR\0"));
  try {
    assert.deepEqual(await clamav.scanWithClamAvInstream(bytes, { enabled: true, host: "127.0.0.1", port: failure.port }), { allowed: false, status: "unavailable" });
  } finally { await new Promise((resolve) => failure.server.close(resolve)); }
});

test("ClamAV health requires a reachable private daemon and parses its signature timestamp", async () => {
  const version = Buffer.from("ClamAV 1.4.3/321/Wed Jan 01 12:00:00 2027\0");
  const healthy = await fakeClamServer(Buffer.alloc(0), { versionReply: version });
  try {
    const result = await clamav.inspectClamAvHealth({ enabled: true, host: "127.0.0.1", port: healthy.port });
    assert.equal(result.available, true);
    assert.equal(result.signaturesUpdatedAt, new Date("Wed Jan 01 12:00:00 2027 UTC").toISOString());
  } finally { await new Promise((resolve) => healthy.server.close(resolve)); }

  const malformed = await fakeClamServer(Buffer.alloc(0), { versionReply: Buffer.from("not a clamd version\0") });
  try {
    const result = await clamav.inspectClamAvHealth({ enabled: true, host: "127.0.0.1", port: malformed.port });
    assert.deepEqual(result, { available: true, signaturesUpdatedAt: null });
  } finally { await new Promise((resolve) => malformed.server.close(resolve)); }

  assert.deepEqual(await clamav.inspectClamAvHealth({ enabled: false }), { available: false, signaturesUpdatedAt: null });
});

test("ClamAV adapter rejects disabled, oversized, public-host and unreachable scans", async () => {
  const bytes = Buffer.from("synthetic document bytes");
  assert.deepEqual(await clamav.scanWithClamAvInstream(bytes, { enabled: false }), { allowed: false, status: "disabled" });
  assert.equal(clamav.clamAvConfigFromEnvironment({}).enabled, false);
  assert.deepEqual(await clamav.scanWithClamAvInstream(bytes, { enabled: true, host: "127.0.0.1", port: 3310, maxBytes: 4 }), { allowed: false, status: "invalid" });
  assert.deepEqual(await clamav.scanWithClamAvInstream(bytes, { enabled: true, host: "scanner.example.com", port: 3310 }), { allowed: false, status: "invalid" });
  const closed = createServer();
  await new Promise((resolve) => closed.listen(0, "127.0.0.1", resolve));
  const port = closed.address().port;
  await new Promise((resolve) => closed.close(resolve));
  assert.deepEqual(await clamav.scanWithClamAvInstream(bytes, { enabled: true, host: "127.0.0.1", port, timeoutMs: 150 }), { allowed: false, status: "unavailable" });
});

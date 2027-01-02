import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { chmod, lstat, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { decryptSyntheticBackupArtifact, encryptSyntheticBackupArtifact } from "./encrypted-backup-artifacts.mjs";
import { verifyEncryptedBackupManifest } from "./verify-encrypted-backup-manifest.mjs";
import { createSyntheticBackup, downloadStorageSnapshot, verificationCascadeProbeSql } from "./create-synthetic-backup.mjs";
import { restoreStorageObjects, restoreSyntheticBackup } from "./restore-synthetic-backup.mjs";
import { recoveryApiConfiguration, STORAGE_METADATA_FILE, recoveryDatabaseConnection, isSyntheticRestoreDatabase, classifyRecoveryDatabaseError, recoveryDatabaseDiagnostic } from "./synthetic-recovery-config.mjs";

const key = randomBytes(32).toString("base64");
const backupId = "synthetic-backup-20270103";
const keyVersion = "synthetic-v1";

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), "zevunio-enc-backup-"));
  await chmod(directory, 0o700);
  const sourcePath = join(directory, "synthetic-dump.bin");
  await writeFile(sourcePath, Buffer.from("synthetic database bytes\0never real user data"), { mode: 0o600, flag: "wx" });
  return { directory, sourcePath, encryptedPath: join(directory, "database.enc"), restoredPath: join(directory, "restored.bin") };
}

test("streams synthetic backup encryption and publishes private authenticated ciphertext", async () => {
  const f = await fixture();
  try {
    const metadata = await encryptSyntheticBackupArtifact({ sourcePath: f.sourcePath, destinationPath: f.encryptedPath, keyBase64: key, keyVersion, backupId, kind: "database" });
    const encrypted = await readFile(f.encryptedPath);
    assert.ok(encrypted.length > 0);
    assert.notDeepEqual(encrypted, await readFile(f.sourcePath));
    assert.equal(metadata.algorithm, "AES-256-GCM");
    assert.equal(metadata.bytes, encrypted.length);
    assert.equal(metadata.sha256, createHash("sha256").update(encrypted).digest("hex"));
    assert.equal((await lstat(f.encryptedPath)).mode & 0o077, 0);
    const restored = await decryptSyntheticBackupArtifact({ sourcePath: f.encryptedPath, destinationPath: f.restoredPath, keyBase64: key, backupId, kind: "database", expected: metadata });
    assert.deepEqual(await readFile(f.restoredPath), await readFile(f.sourcePath));
    assert.equal(restored.sha256, createHash("sha256").update(await readFile(f.sourcePath)).digest("hex"));
    assert.equal((await lstat(f.restoredPath)).mode & 0o077, 0);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test("GCM metadata binds backup id, artifact kind, key version and ciphertext", async () => {
  const f = await fixture();
  try {
    const metadata = await encryptSyntheticBackupArtifact({ sourcePath: f.sourcePath, destinationPath: f.encryptedPath, keyBase64: key, keyVersion, backupId, kind: "database" });
    for (const overrides of [
      { backupId: `${backupId}-other` },
      { kind: "storage" },
      { expected: { ...metadata, keyVersion: "rotated-key" } },
    ]) {
      await assert.rejects(decryptSyntheticBackupArtifact({ sourcePath: f.encryptedPath, destinationPath: join(f.directory, `wrong-${randomBytes(3).toString("hex")}`), keyBase64: key, backupId, kind: "database", expected: metadata, ...overrides }));
    }
    const changedKey = randomBytes(32).toString("base64");
    await assert.rejects(decryptSyntheticBackupArtifact({ sourcePath: f.encryptedPath, destinationPath: join(f.directory, "wrong-key"), keyBase64: changedKey, backupId, kind: "database", expected: metadata }));
    await assert.rejects(decryptSyntheticBackupArtifact({ sourcePath: f.encryptedPath, destinationPath: join(f.directory, "wrong-tag"), keyBase64: key, backupId, kind: "database", expected: { ...metadata, authenticationTag: randomBytes(16).toString("base64") } }));
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test("retained key versions decrypt prior backups while new versions encrypt separately", async () => {
  const f = await fixture();
  try {
    const rotatedKey = randomBytes(32).toString("base64");
    const oldArtifact = await encryptSyntheticBackupArtifact({ sourcePath: f.sourcePath, destinationPath: f.encryptedPath, keyBase64: key, keyVersion: "synthetic-v1", backupId, kind: "database" });
    const newArtifactPath = join(f.directory, "database-v2.enc");
    const newArtifact = await encryptSyntheticBackupArtifact({ sourcePath: f.sourcePath, destinationPath: newArtifactPath, keyBase64: rotatedKey, keyVersion: "synthetic-v2", backupId: `${backupId}-v2`, kind: "database" });
    await decryptSyntheticBackupArtifact({ sourcePath: f.encryptedPath, destinationPath: join(f.directory, "old-restored"), keyBase64: key, backupId, kind: "database", expected: oldArtifact });
    await decryptSyntheticBackupArtifact({ sourcePath: newArtifactPath, destinationPath: join(f.directory, "new-restored"), keyBase64: rotatedKey, backupId: `${backupId}-v2`, kind: "database", expected: newArtifact });
    assert.equal(oldArtifact.keyVersion, "synthetic-v1");
    assert.equal(newArtifact.keyVersion, "synthetic-v2");
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test("rejects source symlinks, invalid key material and artifact overwrite", async () => {
  const f = await fixture();
  const linkPath = join(f.directory, "source-link");
  try {
    await symlink(f.sourcePath, linkPath);
    await assert.rejects(encryptSyntheticBackupArtifact({ sourcePath: linkPath, destinationPath: f.encryptedPath, keyBase64: key, keyVersion, backupId, kind: "database" }), /regular file/);
    await assert.rejects(encryptSyntheticBackupArtifact({ sourcePath: f.sourcePath, destinationPath: f.encryptedPath, keyBase64: "not-a-key", keyVersion, backupId, kind: "database" }), /key is missing or invalid/);
    await encryptSyntheticBackupArtifact({ sourcePath: f.sourcePath, destinationPath: f.encryptedPath, keyBase64: key, keyVersion, backupId, kind: "database" });
    await assert.rejects(encryptSyntheticBackupArtifact({ sourcePath: f.sourcePath, destinationPath: f.encryptedPath, keyBase64: key, keyVersion, backupId, kind: "database" }));
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test("schema v2 manifest validates authenticated-encryption metadata and artifact digests", async () => {
  const f = await fixture();
  try {
    const artifacts = [];
    for (const kind of ["database", "storage", "tombstones"]) {
      const sourcePath = join(f.directory, `${kind}.source`);
      const destinationPath = join(f.directory, `${kind}.enc`);
      await writeFile(sourcePath, `synthetic ${kind} archive`, { mode: 0o600 });
      artifacts.push(await encryptSyntheticBackupArtifact({ sourcePath, destinationPath, keyBase64: key, keyVersion, backupId, kind }));
    }
    const manifestPath = join(f.directory, "manifest.json");
    await writeFile(manifestPath, JSON.stringify({ schemaVersion: 2, syntheticOnly: true, profile: "phase9e1", projectId: "ZevunioPhase9E1QA", backupId, createdAt: "2027-01-03T00:00:00.000Z", expiresAt: "2027-02-02T00:00:00.000Z", migrationLedger: { lastAppliedMigration: "20270102050000_phase_9e1_erasure_quarantine_storage.sql", migrationCount: 77 }, storage: { bucketNames: ["student-verification"], objectCount: 1, totalBytes: 100 }, tombstoneCount: 0, artifacts }), { mode: 0o600, flag: "wx" });
    const verified = await verifyEncryptedBackupManifest(manifestPath, new Date("2027-01-04T00:00:00.000Z"));
    assert.equal(verified.encrypted, true);
    assert.equal(verified.schemaVersion, 2);
    assert.equal(verified.artifacts.length, 3);
    assert.ok(verified.artifacts.every((item) => item.sha256Verified));
    const expired = await verifyEncryptedBackupManifest(manifestPath, new Date("2027-03-01T00:00:00.000Z"));
    assert.equal(expired.expired, true);
    const incomplete = JSON.parse(await readFile(manifestPath, "utf8"));
    incomplete.artifacts = incomplete.artifacts.filter((item) => item.kind !== "tombstones");
    await writeFile(manifestPath, JSON.stringify(incomplete), { mode: 0o600 });
    await assert.rejects(verifyEncryptedBackupManifest(manifestPath), /missing its erasure tombstone ledger/);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test("refuses synthetic backup creation unless the explicit Phase 9E.1 profile and gate are selected", async () => {
  await assert.rejects(createSyntheticBackup(), /disabled outside the explicit Phase 9E\.1 QA operation/);
});

test("refuses synthetic backup restoration unless the explicit Phase 9E.1 profile and gate are selected", async () => {
  await assert.rejects(restoreSyntheticBackup(), /disabled outside the explicit Phase 9E\.1 QA operation/);
});

test("Storage snapshot copies nested private synthetic objects and rejects unsafe paths", async () => {
  const directory = await mkdtemp(join(tmpdir(), "zevunio-storage-backup-"));
  await chmod(directory, 0o700);
  const content = Buffer.from("synthetic private image");
  const client = {
    storage: {
      listBuckets: async () => ({ data: [{ name: "student-verification", public: false }], error: null }),
      from: () => ({
        list: async (prefix, options) => ({ data: options.offset > 0 ? [] : prefix === "" ? [{ id: null, metadata: null, name: "synthetic-user" }] : [{ id: "synthetic-object", metadata: { size: content.length, mimetype: "image/jpeg" }, name: "evidence.jpg" }], error: null }),
        download: async () => ({ data: new Blob([content]), error: null }),
      }),
    },
  };
  try {
    const snapshot = await downloadStorageSnapshot(client, directory);
    assert.deepEqual(snapshot.bucketNames, ["student-verification"]);
    assert.equal(snapshot.objectCount, 1);
    assert.equal(snapshot.totalBytes, content.length);
    assert.deepEqual(JSON.parse(await readFile(join(directory, STORAGE_METADATA_FILE), "utf8")), { "student-verification/synthetic-user/evidence.jpg": "image/jpeg" });
    assert.deepEqual(await readFile(join(directory, "student-verification", "synthetic-user", "evidence.jpg")), content);
    const unsafe = { storage: { ...client.storage, from: () => ({ list: async () => ({ data: [{ id: null, metadata: null, name: ".." }], error: null }) }) } };
    await assert.rejects(downloadStorageSnapshot(unsafe, directory), /unsafe object path/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("restore rehearsal verifies private Storage bytes, blocks anonymous reads, and removes its temporary copies", async () => {
  const directory = await mkdtemp(join(tmpdir(), "zevunio-storage-restore-"));
  await chmod(directory, 0o700);
  const bucketName = "student-verification";
  const objectKey = "synthetic-subject/evidence.jpg";
  const sourcePath = join(directory, bucketName, ...objectKey.split("/"));
  const content = Buffer.from("synthetic restored evidence bytes");
  await mkdir(join(directory, bucketName, "synthetic-subject"), { recursive: true, mode: 0o700 });
  await writeFile(sourcePath, content, { mode: 0o600 });
  await writeFile(join(directory, STORAGE_METADATA_FILE), JSON.stringify({ [`${bucketName}/${objectKey}`]: "image/jpeg" }), { mode: 0o600 });
  const stored = new Map();
  const service = { storage: { from: (bucket) => ({
    upload: async (key, bytes, options) => { assert.equal(options.contentType, "image/jpeg"); stored.set(`${bucket}/${key}`, Buffer.from(bytes)); return { data: {}, error: null }; },
    download: async (key) => stored.has(`${bucket}/${key}`) ? { data: new Blob([stored.get(`${bucket}/${key}`)]), error: null } : { data: null, error: new Error("missing") },
    remove: async (keys) => { for (const key of keys) stored.delete(`${bucket}/${key}`); return { data: [], error: null }; },
    list: async (prefix, options) => ({ data: [...stored.keys()].filter((key) => key.startsWith(`${bucket}/${prefix}/`) && key.endsWith(`/${options.search}`)).map(() => ({ name: options.search })), error: null }),
  }) } };
  const anonymous = { storage: { from: () => ({ download: async () => ({ data: null, error: new Error("private") }) }) } };
  try {
    const result = await restoreStorageObjects(service, anonymous, directory, [bucketName], "synthetic-20270103-0123456789abcdef");
    assert.deepEqual(result, { objectCount: 1, privateDenials: 1 });
    assert.equal(stored.size, 0);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("recovery configuration consumes the real QA guard shape and current publishable key", () => {
  const identity = { projectId: "ZevunioPhase9E1QA", apiPort: "58321", databaseContainer: "supabase_db_ZevunioPhase9E1QA" };
  const env = { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:58321", SUPABASE_SECRET_KEY: "sb_secret_fixture", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture" };
  assert.deepEqual(recoveryApiConfiguration(identity, env), { url: env.NEXT_PUBLIC_SUPABASE_URL, secretKey: env.SUPABASE_SECRET_KEY, anonKey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY });
  for (const invalid of [{ ...identity, projectId: "Zevunio" }, { ...identity, apiPort: "54321" }, { ...identity, databaseContainer: "supabase_db_Zevunio" }]) assert.throws(() => recoveryApiConfiguration(invalid, env), /invalid/);
  for (const invalid of [{ ...env, NEXT_PUBLIC_SUPABASE_URL: "https://example.invalid" }, { ...env, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" }, { ...env, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: undefined, NEXT_PUBLIC_SUPABASE_ANON_KEY: "old-key" }]) assert.throws(() => recoveryApiConfiguration(identity, invalid), /invalid/);
});

test("database restore commands explicitly target the marked temporary database and local bootstrap role", () => {
  const database = "zevunio_restore_" + "a".repeat(32);
  assert.equal(isSyntheticRestoreDatabase(database), true);
  assert.deepEqual(recoveryDatabaseConnection(database), ["--host=127.0.0.1", "--port=5432", "--username=supabase_admin", "--no-password", "--dbname=" + database]);
  assert.throws(() => recoveryDatabaseConnection("postgres"), /invalid/);
  assert.throws(() => recoveryDatabaseConnection("zevunio"), /invalid/);
  assert.throws(() => recoveryDatabaseConnection("zevunio_restore_x;drop database postgres"), /invalid/);
  assert.equal(recoveryDatabaseConnection("postgres", { maintenance: true }).at(-1), "--dbname=postgres");
  assert.equal(classifyRecoveryDatabaseError("ERROR: permission denied for schema auth"), "DB-PERMISSION");
  assert.equal(classifyRecoveryDatabaseError('ERROR: role "root" does not exist'), "DB-AUTHENTICATION_OR_ROLE");
  assert.equal(classifyRecoveryDatabaseError("ERROR: can only create extension in database postgres"), "DB-EXTENSION");
  assert.equal(classifyRecoveryDatabaseError("private raw diagnostic with arbitrary data"), "DB-UNKNOWN");
});

test("restore diagnostics extract constraint metadata without exposing row values or credentials", () => {
  const raw = [
    'pg_restore: processing data for table "private.account_erasure_requests"',
    'pg_restore: error: COPY failed for table "private.account_erasure_requests": ERROR: 23503: insert or update on table "private.account_erasure_requests" violates foreign key constraint "account_erasure_requests_subject_id_fkey"',
    'DETAIL: Key (subject_id)=(synthetic-private-row-value) is not present in table "users".',
    'Command was: COPY private.account_erasure_requests (subject_id) FROM stdin;',
    'password=synthetic-never-print-this',
  ].join("\n");
  const detail = recoveryDatabaseDiagnostic(raw);
  assert.deepEqual(detail, {
    sqlstate: "23503",
    table: "private.account_erasure_requests",
    constraint: "account_erasure_requests_subject_id_fkey",
    operation: "data-copy",
  });
  const rendered = JSON.stringify(detail);
  assert.doesNotMatch(rendered, /synthetic-private-row-value|never-print-this|DETAIL|Command was/);
});

test("restore diagnostics accept psql verbose protocol fields and ignore detail text", () => {
  const raw = [
    'pg_restore: processing data for table "account_erasure_requests"',
    'ERROR: 23503: insert or update violates a foreign key constraint',
    'DETAIL: synthetic row value must not be included',
    'SCHEMA NAME: private',
    'TABLE NAME: account_erasure_requests',
    'CONSTRAINT NAME: account_erasure_requests_subject_id_fkey',
  ].join("\n");
  assert.deepEqual(recoveryDatabaseDiagnostic(raw), {
    sqlstate: "23503",
    table: "private.account_erasure_requests",
    constraint: "account_erasure_requests_subject_id_fkey",
    operation: "data-copy",
  });
});


test("verification cascade rehearsal is rollback-only, uses generated synthetic identities and exercises trusted organisation and Auth deletion", () => {
  const user = "10000000-0000-4000-8000-000000000099";
  const organisation = "30000000-0000-4000-8000-000000000099";
  const sql = verificationCascadeProbeSql(user, organisation);
  assert.match(sql, /^begin;/);
  assert.match(sql, /rollback;$/);
  assert.ok(sql.includes("@example.invalid"));
  assert.ok(sql.includes("set local role service_role;"));
  assert.ok(sql.includes("delete from public.organisations where id='" + organisation + "'"));
  assert.ok(sql.includes("delete from auth.users where id='" + user + "'"));
  assert.ok(sql.includes("Synthetic organisation verification cascade failed"));
  assert.ok(sql.includes("Synthetic student verification cascade failed"));
  assert.throws(() => verificationCascadeProbeSql(user, user), /distinct generated UUIDs/);
  assert.throws(() => verificationCascadeProbeSql("invalid", organisation), /distinct generated UUIDs/);
});

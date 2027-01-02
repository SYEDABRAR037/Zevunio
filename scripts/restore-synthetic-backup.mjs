import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { createHash, randomUUID } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { createReadStream } from "node:fs";
import { chmod, lstat, mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { QA_CONTAINER, QA_PROFILE_NAME, QA_PROJECT_ROOT, assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";
import { decryptSyntheticBackupArtifact } from "./encrypted-backup-artifacts.mjs";
import { verifyEncryptedBackupManifest } from "./verify-encrypted-backup-manifest.mjs";
import { recoveryApiConfiguration, STORAGE_METADATA_FILE, validStorageMime, recoveryDatabaseConnection, isSyntheticRestoreDatabase, classifyRecoveryDatabaseError, recoveryDatabaseDiagnostic } from "./synthetic-recovery-config.mjs";

const { loadEnvConfig } = nextEnv;
const BACKUP_ROOT = resolve(QA_PROJECT_ROOT, "..", "backup-artifacts");
const MAX_RESTORED_OBJECT_BYTES = 50 * 1024 * 1024;
const BUCKET_NAME = /^[a-z0-9][a-z0-9-]{0,62}$/;
const SEGMENT = /^[A-Za-z0-9_.-]{1,180}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOMBSTONE_DOMAIN = "zevunio-erasure-tombstone-v1\0";

function fail(message) { throw new Error(message); }

function configuration() {
  if (QA_PROFILE_NAME !== "phase9e1" || process.env.ZEVUNIO_SYNTHETIC_BACKUP_RESTORE !== "1") {
    fail("Synthetic restore is disabled outside the explicit Phase 9E.1 QA operation.");
  }
  const identity = assertIsolatedQaEnvironment({ projectRoot: QA_PROJECT_ROOT, requireServices: true, env: process.env });
  return recoveryApiConfiguration(identity, process.env);
}

function databaseFailure(message, stderr) {
  const error = new Error(message);
  error.recoveryDatabaseReason = classifyRecoveryDatabaseError(stderr);
  error.recoveryDatabaseDetail = recoveryDatabaseDiagnostic(stderr);
  throw error;
}

function runCapture(args, database = "postgres") {
  const connection = recoveryDatabaseConnection(database, { maintenance: database === "postgres" });
  try {
    return execFileSync("docker", ["exec", QA_CONTAINER, "psql", "--no-psqlrc", "--set=ON_ERROR_STOP=1", "--set=VERBOSITY=verbose",
      ...connection, "--tuples-only", "--no-align", "--command", args], {
      cwd: QA_PROJECT_ROOT, encoding: "utf8", maxBuffer: 2 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "1" },
    }).trim();
  } catch (error) { databaseFailure("Synthetic restore database validation failed.", error?.stderr); }
}

async function restoreDatabaseArchive(file, database) {
  const generator = spawn("docker", ["exec", "-i", QA_CONTAINER, "pg_restore", "--verbose", "--file=-"], {
    cwd: QA_PROJECT_ROOT, env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "1" }, stdio: ["pipe", "pipe", "pipe"],
  });
  const importer = spawn("docker", ["exec", "-i", QA_CONTAINER, "psql", "--no-psqlrc", "--set=ON_ERROR_STOP=1", "--set=VERBOSITY=verbose",
    ...recoveryDatabaseConnection(database)], {
    cwd: QA_PROJECT_ROOT, env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "1" }, stdio: ["pipe", "ignore", "pipe"],
  });
  let generatorStderr = "";
  let importerStderr = "";
  let spawnFailure = false;
  const appendTail = (current, chunk) => (current + chunk).slice(-128 * 1024);
  generator.stderr.setEncoding("utf8");
  importer.stderr.setEncoding("utf8");
  generator.stderr.on("data", (chunk) => { generatorStderr = appendTail(generatorStderr, chunk); });
  importer.stderr.on("data", (chunk) => { importerStderr = appendTail(importerStderr, chunk); });
  generator.once("error", () => { spawnFailure = true; });
  importer.once("error", () => { spawnFailure = true; });
  const generatorClosed = new Promise((resolveClose) => generator.once("close", (code) => resolveClose(code)));
  const importerClosed = new Promise((resolveClose) => importer.once("close", (code) => resolveClose(code)));
  let inputFailed = false;
  let applyFailed = false;
  const input = pipeline(createReadStream(file), generator.stdin).catch(() => {
    inputFailed = true;
    generator.kill("SIGTERM");
    importer.kill("SIGTERM");
  });
  const apply = pipeline(generator.stdout, importer.stdin).catch(() => {
    applyFailed = true;
    generator.kill("SIGTERM");
    importer.kill("SIGTERM");
  });
  const [generatorCode, importerCode] = await Promise.all([generatorClosed, importerClosed]);
  await Promise.all([input, apply]);
  if (spawnFailure || inputFailed || applyFailed || generatorCode !== 0 || importerCode !== 0) {
    databaseFailure("Synthetic database restore command failed.", `${importerStderr}\n${generatorStderr}`);
  }
}

function safeManifestDirectories() {
  return readdir(BACKUP_ROOT, { withFileTypes: true }).catch(() => []);
}

async function latestManifest() {
  const rootStat = await lstat(BACKUP_ROOT).catch(() => null);
  if (!rootStat?.isDirectory() || rootStat.isSymbolicLink() || (rootStat.mode & 0o077) !== 0) {
    fail("Synthetic backup directory is missing or not private.");
  }
  const candidates = [];
  for (const item of await safeManifestDirectories()) {
    if (!item.isDirectory() || item.isSymbolicLink() || !/^synthetic-[0-9]+-[a-f0-9]{16}$/.test(item.name)) continue;
    const manifestPath = join(BACKUP_ROOT, item.name, "manifest.json");
    try {
      const verified = await verifyEncryptedBackupManifest(manifestPath);
      if (!verified.encrypted || verified.expired || verified.schemaVersion !== 2) continue;
      candidates.push({ manifestPath, verified, createdAt: Date.parse(verified.createdAt) });
    } catch { /* Ignore incomplete or invalid prior synthetic artifacts. */ }
  }
  candidates.sort((left, right) => right.createdAt - left.createdAt);
  if (!candidates.length) fail("No unexpired encrypted synthetic backup is available for restore.");
  return candidates[0];
}

function manifestKey(keyVersion) {
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(keyVersion)) fail("Synthetic restore key version is invalid.");
  const envName = `ZEVUNIO_BACKUP_KEY_${keyVersion.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}_BASE64`;
  const key = process.env[envName] ?? "";
  if (!key) fail("Synthetic restore key custody is unavailable.");
  return key;
}

function digestSubject(userId) {
  return createHash("sha256").update(`${TOMBSTONE_DOMAIN}${userId}`).digest("hex");
}

function validateTombstones(ledger) {
  if (!ledger || ledger.schemaVersion !== 1 || !Array.isArray(ledger.entries) || ledger.entries.length > 100_000) {
    fail("Synthetic erasure tombstone ledger is invalid.");
  }
  const seen = new Set();
  for (const entry of ledger.entries) {
    if (!entry || !UUID.test(entry.requestId ?? "") || seen.has(entry.requestId)
        || !/^[a-f0-9]{64}$/.test(entry.subjectDigest ?? "")
        || !Number.isFinite(Date.parse(entry.completedAt ?? "")) || entry.status !== "completed") {
      fail("Synthetic erasure tombstone ledger contains an invalid entry.");
    }
    seen.add(entry.requestId);
  }
}

async function filesUnder(root) {
  const files = [];
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      const stat = await lstat(path);
      if (stat.isSymbolicLink()) fail("Restored Storage archive contains a symbolic link.");
      if (stat.isDirectory()) { await visit(path); continue; }
      if (!stat.isFile() || stat.size < 1 || stat.size > MAX_RESTORED_OBJECT_BYTES || (stat.mode & 0o077) !== 0) {
        fail("Restored Storage object is outside the supported test limits.");
      }
      const key = relative(root, path).split(sep).join("/");
      if (key === STORAGE_METADATA_FILE) continue;
      const [bucketName, ...segments] = key.split("/");
      if (!BUCKET_NAME.test(bucketName ?? "") || !segments.length
          || segments.some((segment) => !SEGMENT.test(segment) || segment === "." || segment === "..")) {
        fail("Restored Storage archive has an unsafe object key.");
      }
      files.push({ path, bucketName, objectKey: segments.join("/"), bytes: stat.size });
      if (files.length > 50_000) fail("Restored Storage archive exceeds its object count limit.");
    }
  }
  await visit(root);
  return files;
}

function validateStorageArchive(archivePath, allowedBuckets) {
  let listing = "";
  try {
    listing = execFileSync("tar", ["--list", "--verbose", "--file", archivePath], {
      cwd: QA_PROJECT_ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch { fail("Synthetic Storage archive listing failed."); }
  const seen = new Set();
  for (const line of listing.split(/\r?\n/).filter(Boolean)) {
    const mode = line[0];
    const rawPath = line.trim().split(/\s+/).at(-1);
    if (rawPath === "." || rawPath === "./") continue;
    const path = rawPath?.replace(/^\.\//, "").replace(/\/$/, "");
    if ((mode !== "-" && mode !== "d") || !path) fail("Synthetic Storage archive contains an unsupported file type.");
    if (path === STORAGE_METADATA_FILE && mode === "-" && !seen.has(path)) { seen.add(path); continue; }
    const segments = path.split("/");
    if (!allowedBuckets.includes(segments[0])
        || segments.some((segment) => !SEGMENT.test(segment) || segment === "." || segment === "..")
        || seen.has(path)) fail("Synthetic Storage archive contains an unsafe or duplicate path.");
    seen.add(path);
  }
}

async function storageExists(client, bucketName, objectKey) {
  const separator = objectKey.lastIndexOf("/");
  const { data, error } = await client.storage.from(bucketName).list(objectKey.slice(0, separator), {
    limit: 100, search: objectKey.slice(separator + 1),
  });
  if (error) fail("Synthetic restored Storage cleanup could not be confirmed.");
  return Boolean(data?.some((item) => item.name === objectKey.slice(separator + 1)));
}

async function restoreStorageObjects(service, anonymous, root, bucketNames, backupId) {
  const objects = await filesUnder(root);
  const metadataPath = join(root, STORAGE_METADATA_FILE);
  const metadataStat = await lstat(metadataPath);
  if (!metadataStat.isFile() || metadataStat.isSymbolicLink() || metadataStat.size > 50 * 1024 * 1024 || (metadataStat.mode & 0o077) !== 0) fail("Synthetic Storage MIME metadata is not private or valid.");
  const metadata = JSON.parse(await readFile(metadataPath, "utf8"));
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata) || Object.keys(metadata).length !== objects.length
      || objects.some((object) => !Object.hasOwn(metadata, `${object.bucketName}/${object.objectKey}`) || !validStorageMime(metadata[`${object.bucketName}/${object.objectKey}`]))) fail("Synthetic Storage MIME metadata does not match the archive.");
  if (objects.some((object) => !bucketNames.includes(object.bucketName))) fail("Restored Storage archive references an unknown private bucket.");
  const restoreToken = randomUUID();
  const created = [];
  let deniedCount = 0;
  try {
    for (const object of objects) {
      const objectKey = `zevunio-restore-validation/${backupId}/${restoreToken}/${object.objectKey}`;
      const bytes = await readFile(object.path);
      const expectedHash = createHash("sha256").update(bytes).digest("hex");
      const candidate = { bucketName: object.bucketName, objectKey, expectedHash };
      const { error } = await service.storage.from(object.bucketName).upload(objectKey, bytes, {
        contentType: metadata[`${object.bucketName}/${object.objectKey}`], cacheControl: "0", upsert: false,
      });
      if (error) {
        if (await storageExists(service, object.bucketName, objectKey)) created.push(candidate);
        fail("Synthetic Storage restore upload failed.");
      }
      created.push(candidate);
      const { data, error: downloadError } = await service.storage.from(object.bucketName).download(objectKey);
      if (downloadError || !data) fail("Synthetic Storage restored object could not be read back.");
      const restoredHash = createHash("sha256").update(Buffer.from(await data.arrayBuffer())).digest("hex");
      if (restoredHash !== expectedHash) fail("Synthetic Storage restored object integrity check failed.");
      const { data: anonymousData, error: anonymousError } = await anonymous.storage.from(object.bucketName).download(objectKey);
      if (!anonymousError || anonymousData) fail("Private restored Storage object was accessible anonymously.");
      deniedCount += 1;
    }
    return { objectCount: created.length, privateDenials: deniedCount };
  } finally {
    const grouped = new Map();
    for (const item of created) {
      const paths = grouped.get(item.bucketName) ?? [];
      paths.push(item.objectKey);
      grouped.set(item.bucketName, paths);
    }
    for (const [bucketName, paths] of grouped) {
      for (let index = 0; index < paths.length; index += 100) {
        const { error } = await service.storage.from(bucketName).remove(paths.slice(index, index + 100));
        if (error) fail("Synthetic restored Storage cleanup failed.");
      }
    }
    for (const item of created) {
      if (await storageExists(service, item.bucketName, item.objectKey)) fail("Synthetic restored Storage cleanup could not be confirmed.");
    }
  }
}

function replaySyntheticTombstones(database, ledger) {
  if (!isSyntheticRestoreDatabase(database)) fail("Synthetic tombstone replay requires a uniquely named temporary restore database.");
  configuration();
  const marker = runCapture(`select shobj_description(oid,'pg_database') from pg_database where datname='${database}'`);
  if (!/^zevunio-synthetic-restore:synthetic-[0-9]+-[a-f0-9]{16}$/.test(marker)) fail("Synthetic tombstone replay requires a marked temporary restore database.");
  const fixtureId = randomUUID();
  const fixtureRequest = randomUUID();
  const fixtureEmail = `zevunio-restore-replay-${fixtureId}@example.invalid`;
  const fixtureDigest = digestSubject(fixtureId);
  const fixtureAt = new Date().toISOString();
  const fixtureSql = `insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values ('${fixtureId}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','${fixtureEmail}','','${fixtureAt}','{}','{}','${fixtureAt}','${fixtureAt}')`;
  runCapture(fixtureSql, database);
  const testLedger = { ...ledger, entries: [...ledger.entries, { requestId: fixtureRequest, subjectDigest: fixtureDigest, completedAt: fixtureAt, status: "completed" }] };
  validateTombstones(testLedger);
  const candidateDigests = new Set(testLedger.entries.map((entry) => entry.subjectDigest));
  const identities = runCapture("select id::text||'|'||coalesce(email,'') from auth.users order by id", database)
    .split(/\r?\n/).map((line) => {
      const [userId, ...emailParts] = line.trim().split("|");
      return { userId, email: emailParts.join("|") };
    }).filter((item) => UUID.test(item.userId ?? ""));
  const matched = identities.filter((identity) => candidateDigests.has(digestSubject(identity.userId)));
  if (!matched.some((item) => item.userId === fixtureId) || matched.length > candidateDigests.size
      || matched.some((item) => !/@example\.invalid$/i.test(item.email))) {
    fail("Synthetic restore replay fixture did not match only synthetic accounts.");
  }
  for (const identity of matched) {
    runCapture(`delete from auth.users where id='${identity.userId}'`, database);
  }
  const remaining = runCapture("select id::text from auth.users order by id", database).split(/\r?\n/).filter((line) => UUID.test(line.trim())).map((line) => line.trim());
  if (remaining.some((userId) => candidateDigests.has(digestSubject(userId)))) fail("Synthetic tombstone replay left a matching account in the restored database.");
  const secondPass = remaining.filter((userId) => candidateDigests.has(digestSubject(userId)));
  if (secondPass.length !== 0) fail("Synthetic tombstone replay is not idempotent.");
  return { replayed: matched.length, idempotent: true };
}

async function createDatabaseRestore(manifest, databaseArtifact, progress) {
  const database = `zevunio_restore_${randomUUID().replaceAll("-", "")}`;
  if (!isSyntheticRestoreDatabase(database)) fail("Synthetic restore database name is invalid.");
  backupIdSafe(manifest.backupId);
  progress("DATABASE_ADMIN_IDENTITY");
  const identity = runCapture("select current_user || '|' || current_database() || '|' || (select rolsuper::text from pg_roles where rolname=current_user)");
  if (identity !== "supabase_admin|postgres|true") fail("The expected local Supabase recovery administrator is unavailable.");
  let created = false;
  try {
    progress("DATABASE_CREATE");
    runCapture(`create database ${database} template template0 owner postgres`);
    created = true;
    runCapture(`comment on database ${database} is 'zevunio-synthetic-restore:${manifest.backupId}'`);
    runCapture(`revoke connect on database ${database} from public`);
    progress("DATABASE_IMPORT");
    // Generate the equivalent SQL stream with pg_restore and apply it through
    // psql. psql's verbose diagnostics retain SQLSTATE and object fields while
    // this adapter emits only allowlisted identifiers to the workflow log.
    // Original owners and grants remain in the archive and are restored.
    await restoreDatabaseArchive(databaseArtifact, database);
    progress("DATABASE_VALIDATE");
    const sql = `select json_build_object('migrationCount',(select count(*) from supabase_migrations.schema_migrations),'lastAppliedMigration',(select version::text||'_'||name||'.sql' from supabase_migrations.schema_migrations order by version desc limit 1),'buckets',coalesce((select json_agg(json_build_object('name',id,'public',public) order by id) from storage.buckets),'[]'::json),'tombstones',coalesce((select json_agg(json_build_object('requestId',request_id,'subjectDigest',subject_digest,'completedAt',completed_at,'status','completed') order by completed_at) from private.account_erasure_tombstones),'[]'::json))::text`;
    const restored = JSON.parse(runCapture(sql, database));
    if (restored.migrationCount !== manifest.migrationLedger.migrationCount
        || restored.lastAppliedMigration !== manifest.migrationLedger.lastAppliedMigration
        || !Array.isArray(restored.buckets) || restored.buckets.some((bucket) => bucket.public !== false)
        || manifest.storage.bucketNames.some((name) => !restored.buckets.some((bucket) => bucket.name === name))) {
      fail("Restored database migration or private bucket verification failed.");
    }
    const securitySql = "select coalesce(json_agg(json_build_object('table',n.nspname||'.'||c.relname,'owner',pg_get_userbyid(c.relowner),'rls',c.relrowsecurity,'anonSelect',has_table_privilege('anon',c.oid,'SELECT'),'authSelect',has_table_privilege('authenticated',c.oid,'SELECT')) order by n.nspname,c.relname),'[]'::json)::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where (n.nspname,c.relname) in (('auth','users'),('storage','objects'),('public','student_profiles'),('private','account_erasure_tombstones'))";
    const sourceSecurity = JSON.parse(runCapture(securitySql));
    const restoredSecurity = JSON.parse(runCapture(securitySql, database));
    if (sourceSecurity.length !== 4 || JSON.stringify(sourceSecurity) !== JSON.stringify(restoredSecurity)) fail("Restored table ownership, RLS or effective grants do not match the synthetic source.");
    const tombstones = { schemaVersion: 1, entries: restored.tombstones };
    validateTombstones(tombstones);
    return { database, created, tombstones, bucketCount: restored.buckets.length, migrationCount: restored.migrationCount };
  } catch (error) {
    if (created) {
      try { runCapture(`drop database ${database} with (force)`); }
      catch (cleanupError) { progress("DATABASE_CLEANUP"); throw cleanupError; }
    }
    throw error;
  }
}

async function restoreSyntheticBackup(progress = () => {}) {
  progress("CONFIGURATION");
  const config = configuration();
  progress("MANIFEST_SELECTION");
  const selected = await latestManifest();
  const manifest = JSON.parse(await readFile(selected.manifestPath, "utf8"));
  const backupId = manifest.backupId;
  const backupDirectory = dirname(selected.manifestPath);
  const working = await mkdtemp(join(backupDirectory, ".restore-"));
  await chmod(working, 0o700);
  let restoredDatabase = null;
  try {
    progress("ARTIFACT_AUTHENTICATION");
    const decrypted = new Map();
    for (const artifact of manifest.artifacts) {
      const destination = join(working, `${artifact.kind}.restored`);
      await decryptSyntheticBackupArtifact({ sourcePath: join(backupDirectory, artifact.file), destinationPath: destination,
        keyBase64: manifestKey(artifact.keyVersion), backupId, kind: artifact.kind, expected: artifact });
      decrypted.set(artifact.kind, destination);
    }
    const ledger = JSON.parse(await readFile(decrypted.get("tombstones"), "utf8"));
    validateTombstones(ledger);
    if (ledger.entries.length !== manifest.tombstoneCount) fail("Synthetic tombstone count does not match its backup manifest.");
    progress("DATABASE_RESTORE");
    restoredDatabase = await createDatabaseRestore(manifest, decrypted.get("database"), progress);
    const archivedTombstones = new Set(ledger.entries.map((entry) => `${entry.requestId}:${entry.subjectDigest}`));
    if (restoredDatabase.tombstones.entries.some((entry) => !archivedTombstones.has(`${entry.requestId}:${entry.subjectDigest}`))) {
      fail("Restored database tombstones do not reconcile with the encrypted ledger.");
    }
    const storageRoot = join(working, "storage");
    await mkdir(storageRoot, { mode: 0o700 });
    progress("STORAGE_ARCHIVE_VALIDATION");
    validateStorageArchive(decrypted.get("storage"), manifest.storage.bucketNames);
    const extraction = spawn("tar", ["--extract", "--no-same-owner", "--no-same-permissions", "--file", decrypted.get("storage"), "--directory", storageRoot], {
      cwd: QA_PROJECT_ROOT, env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "1" }, stdio: ["ignore", "ignore", "ignore"],
    });
    const extractionCode = await new Promise((resolveClose) => {
      extraction.once("error", () => resolveClose(-1));
      extraction.once("close", resolveClose);
    });
    if (extractionCode !== 0) fail("Synthetic Storage archive extraction failed.");
    const service = createClient(config.url, config.secretKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
    const anonymous = createClient(config.url, config.anonKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
    progress("STORAGE_RESTORE");
    const storageResult = await restoreStorageObjects(service, anonymous, storageRoot, manifest.storage.bucketNames, backupId);
    if (storageResult.objectCount !== manifest.storage.objectCount || storageResult.privateDenials !== storageResult.objectCount) fail("Synthetic Storage restore inventory does not match the manifest.");
    progress("TOMBSTONE_REPLAY");
    const replay = replaySyntheticTombstones(restoredDatabase.database, ledger);
    return { backupId, migrationCount: restoredDatabase.migrationCount, privateBuckets: restoredDatabase.bucketCount,
      storageObjects: storageResult.objectCount, anonymousDenials: storageResult.privateDenials, tombstonesReplayed: replay.replayed, replayIdempotent: replay.idempotent };
  } finally {
    try {
      if (restoredDatabase?.created) {
        const comment = runCapture(`select shobj_description(oid,'pg_database') from pg_database where datname='${restoredDatabase.database}'`).trim();
        if (comment !== `zevunio-synthetic-restore:${backupIdSafe(backupId)}`) fail("Temporary restore database identity changed before cleanup.");
        runCapture(`drop database ${restoredDatabase.database} with (force)`);
      }
    } catch (error) {
      progress("DATABASE_CLEANUP");
      throw error;
    } finally {
      await rm(working, { recursive: true, force: true });
    }
  }
}

function backupIdSafe(backupId) {
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(backupId)) fail("Synthetic backup identifier is invalid.");
  return backupId;
}

async function main() {
  loadEnvConfig(process.cwd());
  let stage = "CONFIGURATION";
  try {
    const result = await restoreSyntheticBackup((next) => { stage = next; });
    process.stdout.write(`Synthetic restore verified. Migrations ${result.migrationCount}; private buckets ${result.privateBuckets}; Storage objects ${result.storageObjects}; anonymous read denials ${result.anonymousDenials}; tombstones replayed ${result.tombstonesReplayed}; replay idempotent ${result.replayIdempotent}. Temporary restore data removed.\n`);
  } catch (error) {
    if (error?.recoveryDatabaseReason) process.stderr.write(`ZEVUNIO_RECOVERY_DB_REASON ${error.recoveryDatabaseReason}\n`);
    if (error?.recoveryDatabaseDetail) {
      const detail = error.recoveryDatabaseDetail;
      const fields = [detail.sqlstate && `SQLSTATE=${detail.sqlstate}`, detail.table && `TABLE=${detail.table}`,
        detail.constraint && `CONSTRAINT=${detail.constraint}`, detail.operation && `OPERATION=${detail.operation}`].filter(Boolean);
      if (fields.length) process.stderr.write(`ZEVUNIO_RECOVERY_DB_DETAIL ${fields.join(" ")}\n`);
    }
    process.stderr.write(`ZEVUNIO_RECOVERY_STAGE RESTORE-${stage}\n${error instanceof Error ? error.message : "Synthetic restore failed."}\nOnly uniquely identified synthetic restore data may have been touched.\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

export { restoreSyntheticBackup, restoreStorageObjects, replaySyntheticTombstones };

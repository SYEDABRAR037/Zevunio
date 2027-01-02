import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { chmod, lstat, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { QA_CONTAINER, QA_PROFILE, QA_PROFILE_NAME, QA_PROJECT_ROOT, assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";
import { decryptSyntheticBackupArtifact, encryptSyntheticBackupArtifact } from "./encrypted-backup-artifacts.mjs";
import { verifyEncryptedBackupManifest } from "./verify-encrypted-backup-manifest.mjs";
import { recoveryApiConfiguration, STORAGE_METADATA_FILE, validStorageMime } from "./synthetic-recovery-config.mjs";

const { loadEnvConfig } = nextEnv;
const MAX_STORAGE_OBJECTS = 50_000;
const MAX_STORAGE_BYTES = 20 * 1024 * 1024 * 1024;
const BUCKET_NAME = /^[a-z0-9][a-z0-9-]{0,62}$/;
const SEGMENT = /^[A-Za-z0-9_.-]{1,180}$/;

function fail(message) { throw new Error(message); }

function configuration() {
  if (QA_PROFILE_NAME !== "phase9e1" || process.env.ZEVUNIO_SYNTHETIC_BACKUP_CREATE !== "1") {
    fail("Synthetic backup creation is disabled outside the explicit Phase 9E.1 QA operation.");
  }
  const identity = assertIsolatedQaEnvironment({ projectRoot: QA_PROJECT_ROOT, requireServices: true, env: process.env });
  const api = recoveryApiConfiguration(identity, process.env);
  const version = process.env.ZEVUNIO_BACKUP_ACTIVE_KEY_VERSION?.trim() ?? "";
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(version)) fail("Synthetic backup key version is missing or invalid.");
  const variable = `ZEVUNIO_BACKUP_KEY_${version.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}_BASE64`;
  const keyBase64 = process.env[variable] ?? "";
  if (!/^(?:[A-Za-z0-9+/]{4}){10}[A-Za-z0-9+/]{3}=$/.test(keyBase64) || Buffer.from(keyBase64, "base64").length !== 32) {
    fail("Synthetic backup key custody is unavailable.");
  }
  return { ...api, version, keyBase64 };
}

function runCapture(binary, args, input = undefined) {
  try {
    return execFileSync(binary, args, { cwd: QA_PROJECT_ROOT, input, encoding: "utf8", maxBuffer: 2 * 1024 * 1024, stdio: ["pipe", "pipe", "ignore"], env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "1" } }).trim();
  } catch {
    fail("A synthetic backup metadata command failed.");
  }
}

async function commandToFile(binary, args, file) {
  const child = spawn(binary, args, { cwd: QA_PROJECT_ROOT, env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "1" }, stdio: ["ignore", "pipe", "ignore"] });
  let spawnFailure = null;
  child.once("error", (error) => { spawnFailure = error; });
  const closed = new Promise((resolveClose) => child.once("close", (code) => resolveClose(code)));
  try {
    await pipeline(child.stdout, createWriteStream(file, { flags: "wx", mode: 0o600 }));
  } catch {
    child.kill("SIGTERM");
  }
  const code = await closed;
  if (spawnFailure || code !== 0) fail("A synthetic backup artifact command failed.");
  const stat = await lstat(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > MAX_STORAGE_BYTES || (stat.mode & 0o077) !== 0) {
    fail("Synthetic backup artifact is empty, oversized, or not private.");
  }
}

async function pipeFileToCommand(file, binary, args) {
  const child = spawn(binary, args, { cwd: QA_PROJECT_ROOT, env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "1" }, stdio: ["pipe", "ignore", "ignore"] });
  let spawnFailure = null;
  child.once("error", (error) => { spawnFailure = error; });
  const closed = new Promise((resolveClose) => child.once("close", (code) => resolveClose(code)));
  let streamFailed = false;
  try { await pipeline(createReadStream(file), child.stdin); } catch { streamFailed = true; child.kill("SIGTERM"); }
  const code = await closed;
  if (spawnFailure || streamFailed || code !== 0) fail("Synthetic restore archive validation failed.");
}

function validateStorageArchive(path, bucketNames) {
  let listing = "";
  try {
    listing = execFileSync("tar", ["-t", "-f", path], { cwd: QA_PROJECT_ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  } catch { fail("Synthetic Storage backup archive could not be listed."); }
  for (const entry of listing.split(/\r?\n/).filter(Boolean)) {
    const clean = entry.replace(/^\.\//, "").replace(/\/$/, "");
    if (!clean || clean === STORAGE_METADATA_FILE) continue;
    const parts = clean.split("/");
    if (!bucketNames.includes(parts[0]) || parts.some((part) => !SEGMENT.test(part) || part === "." || part === "..")) {
      fail("Synthetic Storage backup contains an unsafe restore path.");
    }
  }
}

// Run only in the marker-verified synthetic source, inside a rolled-back transaction.
function assertVerificationCascadeIntegrity() {
  const args = ["exec", QA_CONTAINER, "psql", "--no-psqlrc", "--set=ON_ERROR_STOP=1",
    "--no-password", "--username=postgres", "--dbname=postgres", "--tuples-only", "--no-align", "--quiet"];
  // Detect existing orphans before capturing an archive. Never repair or drop data.
  const orphanCheck = `select case when exists(
    select 1 from public.organiser_verifications v
    where not exists(select 1 from public.organisations o where o.id=v.organisation_id)
  ) or exists(
    select 1 from public.student_verifications v
    where not exists(select 1 from public.profiles p where p.user_id=v.user_id)
  ) then 'orphan' else 'clean' end`;
  if (runCapture("docker", [...args, "--command", orphanCheck]) !== "clean") {
    fail("Synthetic source contains orphan verification records; backup refused.");
  }
  const userId = randomUUID();
  const organisationId = randomUUID();
  const sql = verificationCascadeProbeSql(userId, organisationId);
  runCapture("docker", [...args, "--command", sql]);
}

function verificationCascadeProbeSql(userId, organisationId) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(userId) || !uuid.test(organisationId) || userId === organisationId) {
    fail("Synthetic verification cascade probe requires distinct generated UUIDs.");
  }
  // Match the role and null user context used by browser fixture cleanup.
  // Generated identities are synthetic; no existing account is selected or deleted.
  return `begin;
set local request.jwt.claim.sub = '';
set local request.jwt.claim.role = '';
set local request.jwt.claims = '{}';
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values ('${userId}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','zevunio-cascade-${userId}@example.invalid','',now(),'{}','{}',now(),now());
insert into public.organisations(id,name,created_by) values ('${organisationId}','Synthetic recovery cascade fixture','${userId}');
insert into public.organiser_verifications(organisation_id) values ('${organisationId}');
do $probe$ begin
  if not exists(select 1 from public.student_verifications where user_id='${userId}')
     or not exists(select 1 from public.organiser_verifications where organisation_id='${organisationId}') then
    raise exception 'Synthetic verification cascade fixture was not created';
  end if;
end $probe$;
set local role service_role;
set local request.jwt.claim.role = 'service_role';
set local request.jwt.claims = '{"role":"service_role"}';
delete from public.organisations where id='${organisationId}';
reset role;
set local request.jwt.claim.role = '';
set local request.jwt.claims = '{}';
do $probe$ begin
  if exists(select 1 from public.organisations where id='${organisationId}')
     or exists(select 1 from public.organiser_verifications where organisation_id='${organisationId}') then
    raise exception 'Synthetic organisation verification cascade failed';
  end if;
end $probe$;
delete from auth.users where id='${userId}';
do $probe$ begin
  if exists(select 1 from auth.users where id='${userId}')
     or exists(select 1 from public.profiles where user_id='${userId}')
     or exists(select 1 from public.student_verifications where user_id='${userId}') then
    raise exception 'Synthetic student verification cascade failed';
  end if;
end $probe$;
rollback;`;
}

function migrationLedger() {
  const sql = "select json_build_object('migrationCount',count(*),'lastAppliedMigration',(select version::text || '_' || name || '.sql' from supabase_migrations.schema_migrations order by version desc limit 1))::text from supabase_migrations.schema_migrations";
  const output = runCapture("docker", ["exec", QA_CONTAINER, "psql", "--no-psqlrc", "--set=ON_ERROR_STOP=1", "--no-password", "--username=postgres", "--dbname=postgres", "--tuples-only", "--no-align", "--command", sql]);
  const ledger = JSON.parse(output);
  if (!ledger || !Number.isSafeInteger(ledger.migrationCount) || ledger.migrationCount < 1
      || !/^\d{14}_[a-z0-9_]+\.sql$/.test(ledger.lastAppliedMigration ?? "")) fail("Synthetic migration ledger could not be verified.");
  return ledger;
}

function erasureTombstones() {
  const sql = "select json_build_object('schemaVersion',1,'entries',coalesce(json_agg(json_build_object('requestId',request_id,'subjectDigest',subject_digest,'completedAt',completed_at,'status','completed') order by completed_at),'[]'::json))::text from private.account_erasure_tombstones";
  const output = runCapture("docker", ["exec", QA_CONTAINER, "psql", "--no-psqlrc", "--set=ON_ERROR_STOP=1", "--no-password", "--username=postgres", "--dbname=postgres", "--tuples-only", "--no-align", "--command", sql]);
  const ledger = JSON.parse(output);
  if (!ledger || ledger.schemaVersion !== 1 || !Array.isArray(ledger.entries) || ledger.entries.length > 100_000) fail("Synthetic tombstone ledger response is invalid.");
  for (const entry of ledger.entries) {
    if (!entry || !/^[0-9a-f-]{36}$/i.test(entry.requestId ?? "") || !/^[a-f0-9]{64}$/.test(entry.subjectDigest ?? "")
        || !Number.isFinite(Date.parse(entry.completedAt ?? "")) || entry.status !== "completed") fail("Synthetic tombstone ledger entry is invalid.");
  }
  return ledger;
}

function objectPath(parts) {
  if (parts.some((part) => typeof part !== "string" || !SEGMENT.test(part) || part === "." || part === "..")) {
    fail("Synthetic Storage inventory contains an unsafe object path.");
  }
  return parts.join("/");
}

async function downloadStorageSnapshot(client, stageRoot) {
  const { data: buckets, error: bucketError } = await client.storage.listBuckets();
  if (bucketError || !Array.isArray(buckets)) fail("Synthetic Storage bucket inventory is unavailable.");
  if (buckets.some((bucket) => !BUCKET_NAME.test(bucket.name) || bucket.public !== false)) fail("Synthetic Storage contains an invalid or public bucket.");
  const bucketNames = buckets.map((bucket) => bucket.name).sort();
  let objectCount = 0;
  let totalBytes = 0;
  const metadata = Object.create(null);
  for (const bucketName of bucketNames) {
    const bucket = client.storage.from(bucketName);
    const pending = [""];
    const visited = new Set();
    while (pending.length) {
      const prefix = pending.pop();
      if (visited.has(prefix)) fail("Synthetic Storage listing repeated a folder.");
      visited.add(prefix);
      for (let offset = 0; ; offset += 100) {
        const { data: entries, error } = await bucket.list(prefix, { limit: 100, offset, sortBy: { column: "name", order: "asc" } });
        if (error || !Array.isArray(entries)) fail("Synthetic Storage object listing failed.");
        for (const entry of entries) {
          if (typeof entry?.name !== "string") fail("Synthetic Storage object metadata is invalid.");
          const parts = [...(prefix ? prefix.split("/") : []), entry.name];
          const key = objectPath(parts);
          const isFolder = entry.id === null && entry.metadata === null;
          if (isFolder) { pending.push(key); continue; }
          objectCount += 1;
          if (objectCount > MAX_STORAGE_OBJECTS) fail("Synthetic Storage object count exceeds the backup limit.");
          const { data, error: downloadError } = await bucket.download(key);
          if (downloadError || !data) fail("Synthetic Storage object download failed.");
          const mime = entry.metadata?.mimetype ?? data.type;
          if (!validStorageMime(mime)) fail("Synthetic Storage object MIME metadata is invalid.");
          metadata[`${bucketName}/${key}`] = mime;
          const bytes = new Uint8Array(await data.arrayBuffer());
          totalBytes += bytes.byteLength;
          if (bytes.byteLength < 1 || totalBytes > MAX_STORAGE_BYTES) fail("Synthetic Storage snapshot exceeds the backup size limit.");
          const destination = join(stageRoot, bucketName, ...parts);
          const parent = dirname(destination);
          await mkdir(parent, { recursive: true, mode: 0o700 });
          await writeFile(destination, bytes, { flag: "wx", mode: 0o600 });
        }
        if (entries.length < 100) break;
      }
    }
  }
  await writeFile(join(stageRoot, STORAGE_METADATA_FILE), JSON.stringify(metadata), { flag: "wx", mode: 0o600 });
  return { bucketNames, objectCount, totalBytes };
}

async function createSyntheticBackup(progress = () => {}) {
  progress("CONFIGURATION");
  const config = configuration();
  progress("SOURCE_INTEGRITY");
  assertVerificationCascadeIntegrity();
  progress("PRIVATE_OUTPUT");
  const root = resolve(QA_PROJECT_ROOT, "..", "backup-artifacts");
  await mkdir(root, { recursive: true, mode: 0o700 });
  const rootStat = await lstat(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink() || (rootStat.mode & 0o077) !== 0) fail("Synthetic backup output directory must be private.");
  const backupId = `synthetic-${Date.now()}-${randomBytes(8).toString("hex")}`;
  const backupDirectory = join(root, backupId);
  await mkdir(backupDirectory, { mode: 0o700 });
  const working = await mkdtemp(join(backupDirectory, ".working-"));
  await chmod(working, 0o700);
  try {
    // Use a timestamp before pg_dump's snapshot begins. Tombstones read later
    // than this point are eligible for replay after restoration.
    const createdAt = new Date().toISOString();
    progress("DATABASE_DUMP");
    const databasePath = join(working, "database.dump");
    await commandToFile("docker", ["exec", QA_CONTAINER, "pg_dump", "--format=custom", "--username=postgres", "--no-password", "--dbname=postgres"], databasePath);
    const storageRoot = join(working, "storage");
    await mkdir(storageRoot, { mode: 0o700 });
    const client = createClient(config.url, config.secretKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
    progress("STORAGE_SNAPSHOT");
    const storage = await downloadStorageSnapshot(client, storageRoot);
    const storagePath = join(working, "storage.tar");
    await commandToFile("tar", ["--create", "--file=-", "--directory", storageRoot, "."], storagePath);
    progress("METADATA_LEDGER");
    const tombstonePath = join(working, "tombstones.json");
    const tombstones = erasureTombstones();
    await writeFile(tombstonePath, JSON.stringify(tombstones), { flag: "wx", mode: 0o600 });
    const ledger = migrationLedger();
    progress("ARTIFACT_ENCRYPTION");
    const artifacts = [];
    for (const [kind, sourcePath] of [["database", databasePath], ["storage", storagePath], ["tombstones", tombstonePath]]) {
      const artifact = await encryptSyntheticBackupArtifact({ sourcePath, destinationPath: join(backupDirectory, `${kind}.enc`), keyBase64: config.keyBase64, keyVersion: config.version, backupId, kind });
      artifacts.push(artifact);
    }
    progress("ARTIFACT_AUTHENTICATION");
    const restoredDatabase = join(working, "restored-database.dump");
    const restoredStorage = join(working, "restored-storage.tar");
    const restoredTombstones = join(working, "restored-tombstones.json");
    for (const [kind, artifact, destinationPath] of [["database", artifacts[0], restoredDatabase], ["storage", artifacts[1], restoredStorage], ["tombstones", artifacts[2], restoredTombstones]]) {
      await decryptSyntheticBackupArtifact({ sourcePath: join(backupDirectory, artifact.file), destinationPath, keyBase64: config.keyBase64, backupId, kind, expected: artifact });
    }
    progress("DATABASE_ARCHIVE_VALIDATION");
    await pipeFileToCommand(restoredDatabase, "docker", ["exec", "-i", QA_CONTAINER, "pg_restore", "--exit-on-error", "--file=/dev/null"]);
    progress("STORAGE_ARCHIVE_VALIDATION");
    validateStorageArchive(restoredStorage, storage.bucketNames);
    const restoredLedger = JSON.parse(await readFile(restoredTombstones, "utf8"));
    if (JSON.stringify(restoredLedger) !== JSON.stringify(tombstones)) fail("Synthetic tombstone ledger did not survive authenticated restore validation.");
    progress("MANIFEST_VERIFICATION");
    const manifest = {
      schemaVersion: 2,
      syntheticOnly: true,
      profile: QA_PROFILE.name,
      projectId: QA_PROFILE.projectId,
      backupId,
      createdAt,
      // 30 days is a synthetic fixture value pending owner/legal policy approval.
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      migrationLedger: ledger,
      storage: { bucketNames: storage.bucketNames, objectCount: storage.objectCount, totalBytes: storage.totalBytes },
      tombstoneCount: tombstones.entries.length,
      artifacts,
    };
    const manifestPath = join(backupDirectory, "manifest.json");
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx", mode: 0o600 });
    await chmod(manifestPath, 0o600);
    const verified = await verifyEncryptedBackupManifest(manifestPath);
    if (!verified.encrypted || verified.expired || verified.artifacts.length !== 3) fail("Synthetic backup manifest verification failed.");
    return { backupId, migrationCount: ledger.migrationCount, artifactCount: verified.artifacts.length, storageObjects: storage.objectCount, tombstones: tombstones.entries.length };
  } catch (error) {
    await rm(backupDirectory, { recursive: true, force: true });
    throw error;
  } finally {
    await rm(working, { recursive: true, force: true });
  }
}

async function main() {
  loadEnvConfig(process.cwd());
  let stage = "CONFIGURATION";
  try {
    const result = await createSyntheticBackup((next) => { stage = next; });
    process.stdout.write(`Synthetic backup encrypted and verified. Backup ${result.backupId}; migrations ${result.migrationCount}; artifacts ${result.artifactCount}; Storage objects ${result.storageObjects}; tombstones ${result.tombstones}.\n`);
  } catch (error) {
    process.stderr.write(`ZEVUNIO_RECOVERY_STAGE BACKUP-${stage}\n${error instanceof Error ? error.message : "Synthetic backup failed."}\nNo source database was modified.\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

export { createSyntheticBackup, downloadStorageSnapshot, migrationLedger, verificationCascadeProbeSql };

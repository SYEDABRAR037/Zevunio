import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, readFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const HASH_PATTERN = /^[a-f0-9]{64}$/;
const MIGRATION_PATTERN = /^\d{14}_[a-z0-9_]+\.sql$/;

function isoDate(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

async function digestFile(path) {
  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of createReadStream(path)) {
    bytes += chunk.byteLength;
    hash.update(chunk);
  }
  return { bytes, sha256: hash.digest("hex") };
}

/** Read-only integrity check. It never decrypts, restores, expires, or deletes. */
export async function verifyEncryptedBackupManifest(manifestPath, now = new Date()) {
  const absoluteManifest = resolve(manifestPath);
  const manifestStat = await lstat(absoluteManifest);
  if (!manifestStat.isFile() || manifestStat.isSymbolicLink()) throw new Error("Manifest must be a regular non-symlink file.");
  if (manifestStat.size > 1024 * 1024) throw new Error("Manifest exceeds the one-megabyte metadata limit.");
  const manifest = JSON.parse(await readFile(absoluteManifest, "utf8"));
  if (!manifest || ![1, 2].includes(manifest.schemaVersion) || typeof manifest.backupId !== "string"
      || !/^[a-zA-Z0-9_-]{8,100}$/.test(manifest.backupId)
      || !isoDate(manifest.createdAt) || !isoDate(manifest.expiresAt)
      || Date.parse(manifest.expiresAt) <= Date.parse(manifest.createdAt)
      || !manifest.migrationLedger || !MIGRATION_PATTERN.test(manifest.migrationLedger.lastAppliedMigration ?? "")
      || !Number.isSafeInteger(manifest.migrationLedger.migrationCount) || manifest.migrationLedger.migrationCount < 1
      || !Array.isArray(manifest.artifacts)) {
    throw new Error("Backup manifest metadata is invalid.");
  }
  const artifactKinds = new Set();
  const artifactResults = [];
  for (const artifact of manifest.artifacts) {
    if (!artifact || !["database", "storage", ...(manifest.schemaVersion === 2 ? ["tombstones"] : [])].includes(artifact.kind)
        || typeof artifact.file !== "string" || basename(artifact.file) !== artifact.file
        || isAbsolute(artifact.file) || !(manifest.schemaVersion === 1 ? artifact.file.endsWith(".age") : artifact.file.endsWith(".enc"))
        || !HASH_PATTERN.test(artifact.sha256 ?? "") || !Number.isSafeInteger(artifact.bytes) || artifact.bytes <= 0) {
      throw new Error("Backup artifact metadata is invalid.");
    }
    if (manifest.schemaVersion === 2) {
      const nonce = Buffer.from(artifact.nonce ?? "", "base64");
      const tag = Buffer.from(artifact.authenticationTag ?? "", "base64");
      if (manifest.syntheticOnly !== true || manifest.profile !== "phase9e1"
          || manifest.projectId !== "ZevunioPhase9E1QA"
          || !manifest.storage || !Array.isArray(manifest.storage.bucketNames)
          || manifest.storage.bucketNames.some((name) => typeof name !== "string" || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(name))
          || new Set(manifest.storage.bucketNames).size !== manifest.storage.bucketNames.length
          || !Number.isSafeInteger(manifest.storage.objectCount) || manifest.storage.objectCount < 0
          || !Number.isSafeInteger(manifest.storage.totalBytes) || manifest.storage.totalBytes < 0
          || !Number.isSafeInteger(manifest.tombstoneCount) || manifest.tombstoneCount < 0 || manifest.tombstoneCount > 100_000
          || artifact.algorithm !== "AES-256-GCM"
          || artifact.envelopeVersion !== "zevunio-synthetic-backup-aes-gcm-v1"
          || typeof artifact.keyVersion !== "string" || !/^[A-Za-z0-9._-]{1,80}$/.test(artifact.keyVersion)
          || nonce.length !== 12 || nonce.toString("base64") !== artifact.nonce
          || tag.length !== 16 || tag.toString("base64") !== artifact.authenticationTag) {
        throw new Error("Backup encryption metadata is invalid.");
      }
    }
    if (artifactKinds.has(artifact.kind)) throw new Error("Backup manifest contains duplicate required artifact kinds.");
    artifactKinds.add(artifact.kind);
    const artifactPath = resolve(join(dirname(absoluteManifest), artifact.file));
    const fromManifest = relative(dirname(absoluteManifest), artifactPath);
    if (!fromManifest || fromManifest.startsWith(`..${sep}`) || fromManifest === "..") throw new Error("Backup artifact path escapes the manifest directory.");
    const stat = await lstat(artifactPath);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Backup artifact must be a regular non-symlink file.");
    const actual = await digestFile(artifactPath);
    if (actual.bytes !== artifact.bytes || actual.sha256 !== artifact.sha256) throw new Error("Backup artifact integrity check failed.");
    artifactResults.push({ kind: artifact.kind, bytes: actual.bytes, sha256Verified: true });
  }
  if (!artifactKinds.has("database") || !artifactKinds.has("storage")) throw new Error("Both database and Storage artifacts are required.");
  if (manifest.schemaVersion === 2 && !artifactKinds.has("tombstones")) {
    throw new Error("Synthetic backup is missing its erasure tombstone ledger.");
  }
  return {
    backupId: manifest.backupId,
    schemaVersion: manifest.schemaVersion,
    encrypted: manifest.schemaVersion === 2,
    createdAt: manifest.createdAt,
    expiresAt: manifest.expiresAt,
    expired: now.getTime() >= Date.parse(manifest.expiresAt),
    migrationLedger: manifest.migrationLedger,
    artifacts: artifactResults,
  };
}

export async function runBackupManifestCheck(argv = process.argv.slice(2)) {
  if (argv.length !== 1) {
    process.stderr.write("Usage: node scripts/verify-encrypted-backup-manifest.mjs <manifest.json>\n");
    return 64;
  }
  try {
    const result = await verifyEncryptedBackupManifest(argv[0]);
    process.stdout.write(`${result.expired ? "Manifest verified; backup has expired and must not be restored." : "Manifest and artifact integrity verified."}\n`);
    process.stdout.write(`Artifact count: ${result.artifacts.length}. Migration ledger metadata present. No restore or deletion was attempted.\n`);
    return result.expired ? 2 : 0;
  } catch (error) {
    const message = error instanceof SyntaxError ? "Manifest JSON is invalid." : error instanceof Error ? error.message : "Backup manifest validation failed.";
    process.stderr.write(`${message}\nNo restore or deletion was attempted.\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await runBackupManifestCheck();

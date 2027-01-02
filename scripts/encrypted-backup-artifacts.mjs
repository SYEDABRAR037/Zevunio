import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { link, lstat, mkdir, rm, unlink } from "node:fs/promises";
import { dirname, basename, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const VERSION = "zevunio-synthetic-backup-aes-gcm-v1";
const KEY_BYTES = 32;
const MAX_ARTIFACT_BYTES = 20 * 1024 * 1024 * 1024;
const HASH = /^[a-f0-9]{64}$/;
const KEY_VERSION = /^[A-Za-z0-9._-]{1,80}$/;
const BACKUP_ID = /^[A-Za-z0-9_-]{8,100}$/;
const KINDS = new Set(["database", "storage", "tombstones"]);

function parseKey(value) {
  if (typeof value !== "string" || !/^(?:[A-Za-z0-9+/]{4}){10}(?:[A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{2}==)$/.test(value)) {
    throw new Error("Backup key is missing or invalid.");
  }
  const key = Buffer.from(value, "base64");
  if (key.length !== KEY_BYTES || key.toString("base64") !== value) throw new Error("Backup key is missing or invalid.");
  return key;
}

function aad(backupId, kind, keyVersion) {
  if (!BACKUP_ID.test(backupId) || !KINDS.has(kind) || !KEY_VERSION.test(keyVersion)) {
    throw new Error("Backup artifact identity is invalid.");
  }
  return Buffer.from(`${VERSION}\0${backupId}\0${kind}\0${keyVersion}`, "utf8");
}

async function regularFile(path, maxBytes = MAX_ARTIFACT_BYTES) {
  const absolute = resolve(path);
  const stat = await lstat(absolute);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size <= 0 || stat.size > maxBytes) {
    throw new Error("Backup artifact source must be a bounded regular file.");
  }
  return { absolute, stat };
}

async function privateOutputDirectory(path) {
  const absolute = resolve(path);
  await mkdir(dirname(absolute), { recursive: true, mode: 0o700 });
  const directory = await lstat(dirname(absolute));
  if (!directory.isDirectory() || directory.isSymbolicLink() || (directory.mode & 0o077) !== 0) {
    throw new Error("Backup output directory must be a private non-symlink directory.");
  }
  return absolute;
}

async function hashFile(path) {
  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of createReadStream(path)) {
    bytes += chunk.length;
    hash.update(chunk);
  }
  return { bytes, sha256: hash.digest("hex") };
}

async function publishNewFile(temporaryPath, destinationPath) {
  // Hard-link publication is atomic and fails if a prior artifact already
  // occupies the destination. No retry can silently overwrite another backup.
  await link(temporaryPath, destinationPath);
  await unlink(temporaryPath);
}

/** Stream one synthetic dump/archive into an authenticated encrypted artifact. */
export async function encryptSyntheticBackupArtifact(input) {
  const { absolute: sourcePath } = await regularFile(input.sourcePath);
  const destinationPath = await privateOutputDirectory(input.destinationPath);
  const key = parseKey(input.keyBase64);
  const associatedData = aad(input.backupId, input.kind, input.keyVersion);
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(associatedData);
  const temporaryPath = `${destinationPath}.${randomBytes(12).toString("hex")}.partial`;
  try {
    await pipeline(createReadStream(sourcePath), cipher, createWriteStream(temporaryPath, { flags: "wx", mode: 0o600 }));
    const tag = cipher.getAuthTag();
    const digest = await hashFile(temporaryPath);
    if (digest.bytes < 1 || digest.bytes > MAX_ARTIFACT_BYTES) throw new Error("Encrypted backup artifact is outside the supported size.");
    await publishNewFile(temporaryPath, destinationPath);
    return {
      kind: input.kind,
      file: basename(destinationPath),
      bytes: digest.bytes,
      sha256: digest.sha256,
      algorithm: "AES-256-GCM",
      envelopeVersion: VERSION,
      keyVersion: input.keyVersion,
      nonce: nonce.toString("base64"),
      authenticationTag: tag.toString("base64"),
    };
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
}

/** Authenticate fully to a private temporary file before publishing plaintext. */
export async function decryptSyntheticBackupArtifact(input) {
  const { absolute: sourcePath } = await regularFile(input.sourcePath);
  if (input.expected?.algorithm !== "AES-256-GCM" || input.expected?.envelopeVersion !== VERSION
      || typeof input.expected?.nonce !== "string" || typeof input.expected?.authenticationTag !== "string"
      || !HASH.test(input.expected.sha256 ?? "") || !Number.isSafeInteger(input.expected.bytes)
      || input.expected.bytes < 1 || input.expected.bytes > MAX_ARTIFACT_BYTES) {
    throw new Error("Backup encryption metadata is invalid.");
  }
  const digest = await hashFile(sourcePath);
  if (digest.bytes !== input.expected.bytes || digest.sha256 !== input.expected.sha256) {
    throw new Error("Encrypted backup artifact integrity check failed.");
  }
  const nonce = Buffer.from(input.expected.nonce, "base64");
  const tag = Buffer.from(input.expected.authenticationTag, "base64");
  if (nonce.length !== 12 || tag.length !== 16 || nonce.toString("base64") !== input.expected.nonce
      || tag.toString("base64") !== input.expected.authenticationTag) throw new Error("Backup encryption metadata is invalid.");
  const key = parseKey(input.keyBase64);
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAAD(aad(input.backupId, input.kind, input.expected.keyVersion));
  decipher.setAuthTag(tag);
  const destinationPath = await privateOutputDirectory(input.destinationPath);
  const temporaryPath = `${destinationPath}.${randomBytes(12).toString("hex")}.partial`;
  try {
    await pipeline(createReadStream(sourcePath), decipher, createWriteStream(temporaryPath, { flags: "wx", mode: 0o600 }));
    const plain = await regularFile(temporaryPath);
    if (plain.stat.mode & 0o077) throw new Error("Restored artifact permissions are not private.");
    await publishNewFile(temporaryPath, destinationPath);
    return { bytes: plain.stat.size, sha256: (await hashFile(destinationPath)).sha256 };
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw new Error("Backup authentication or decryption failed.", { cause: error });
  }
}

export { MAX_ARTIFACT_BYTES, VERSION as BACKUP_ENVELOPE_VERSION };

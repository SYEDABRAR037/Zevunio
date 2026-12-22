import {
  chmodSync,
  closeSync,
  existsSync,
  fchmodSync,
  mkdirSync,
  openSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";

const magic = Buffer.from("ZEVREC01", "ascii");
const aad = Buffer.from("Zevunio local recovery snapshot v1", "utf8");
const keyDirectory = join(homedir(), "Library", "Application Support", "Zevunio", "RecoveryKeys");
const keyPath = join(keyDirectory, "recovery-v1.key");

function fail(message) {
  process.stderr.write(`recovery crypto: ${message}\n`);
  process.exit(1);
}

function getKey(createIfMissing) {
  mkdirSync(keyDirectory, { recursive: true, mode: 0o700 });
  chmodSync(keyDirectory, 0o700);
  if (!existsSync(keyPath)) {
    if (!createIfMissing) fail("no recovery key exists on this Mac user account");
    const descriptor = openSync(keyPath, "wx", 0o600);
    try {
      fchmodSync(descriptor, 0o600);
      writeFileSync(descriptor, randomBytes(32));
    } finally {
      closeSync(descriptor);
    }
  }
  const metadata = statSync(keyPath);
  if ((metadata.mode & 0o077) !== 0 || metadata.uid !== process.getuid()) {
    fail("recovery key ownership or file permissions are not owner-only");
  }
  const key = readFileSync(keyPath);
  if (key.length !== 32) fail("recovery key has an invalid length");
  return key;
}

function readInput(path) {
  return path === "-" ? readFileSync(0) : readFileSync(path);
}

function writeOutput(path, data) {
  if (path === "-") {
    process.stdout.write(data);
    return;
  }
  const descriptor = openSync(path, "wx", 0o600);
  try {
    fchmodSync(descriptor, 0o600);
    writeFileSync(descriptor, data);
  } finally {
    closeSync(descriptor);
  }
}

const [mode, inputPath, outputPath, ...extra] = process.argv.slice(2);
if (!(["encrypt", "decrypt"].includes(mode)) || !inputPath || !outputPath || extra.length) {
  fail("usage: node scripts/local-recovery-crypto.mjs <encrypt|decrypt> <input-file|-> <output-file|->");
}

try {
  const input = readInput(inputPath);
  const key = getKey(mode === "encrypt");
  if (mode === "encrypt") {
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    cipher.setAAD(aad);
    const ciphertext = Buffer.concat([cipher.update(input), cipher.final()]);
    writeOutput(outputPath, Buffer.concat([magic, nonce, ciphertext, cipher.getAuthTag()]));
  } else {
    if (input.length < magic.length + 12 + 16 || !input.subarray(0, magic.length).equals(magic)) {
      fail("encrypted snapshot format is invalid");
    }
    const nonceStart = magic.length;
    const nonce = input.subarray(nonceStart, nonceStart + 12);
    const tag = input.subarray(input.length - 16);
    const ciphertext = input.subarray(nonceStart + 12, input.length - 16);
    const decipher = createDecipheriv("aes-256-gcm", key, nonce);
    decipher.setAAD(aad);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    writeOutput(outputPath, plaintext);
  }
} catch (error) {
  fail(error instanceof Error ? `operation failed: ${error.message}` : "operation failed");
}

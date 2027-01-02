import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { verifyEncryptedBackupManifest } from "./verify-encrypted-backup-manifest.mjs";

test("verifies encrypted database and Storage artifact digests without mutating them", async () => {
  const directory = await mkdtemp(join(tmpdir(), "zevunio-backup-check-"));
  try {
    const database = Buffer.from("synthetic encrypted database artifact");
    const storage = Buffer.from("synthetic encrypted storage artifact");
    await writeFile(join(directory, "database.age"), database, { mode: 0o600 });
    await writeFile(join(directory, "storage.age"), storage, { mode: 0o600 });
    const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
    const manifestPath = join(directory, "manifest.json");
    await writeFile(manifestPath, JSON.stringify({
      schemaVersion: 1,
      backupId: "synthetic-restore-check",
      createdAt: "2027-01-01T00:00:00.000Z",
      expiresAt: "2027-01-03T00:00:00.000Z",
      migrationLedger: { lastAppliedMigration: "20270101190000_phase_9e1_privacy_lifecycle.sql", migrationCount: 72 },
      artifacts: [
        { kind: "database", file: "database.age", bytes: database.length, sha256: digest(database) },
        { kind: "storage", file: "storage.age", bytes: storage.length, sha256: digest(storage) },
      ],
    }), { mode: 0o600 });
    const result = await verifyEncryptedBackupManifest(manifestPath, new Date("2027-01-01T12:00:00.000Z"));
    assert.equal(result.expired, false);
    assert.equal(result.artifacts.length, 2);
    assert.deepEqual(await readFile(join(directory, "database.age")), database);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects path traversal, missing artifacts, and integrity mismatches", async () => {
  const directory = await mkdtemp(join(tmpdir(), "zevunio-backup-check-"));
  try {
    const bytes = Buffer.from("synthetic encrypted artifact");
    await writeFile(join(directory, "database.age"), bytes);
    const base = {
      schemaVersion: 1,
      backupId: "synthetic-restore-check",
      createdAt: "2027-01-01T00:00:00.000Z",
      expiresAt: "2027-01-03T00:00:00.000Z",
      migrationLedger: { lastAppliedMigration: "20270101190000_phase_9e1_privacy_lifecycle.sql", migrationCount: 72 },
      artifacts: [{ kind: "database", file: "database.age", bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }, { kind: "storage", file: "../outside.age", bytes: 1, sha256: "0".repeat(64) }],
    };
    const manifestPath = join(directory, "manifest.json");
    await writeFile(manifestPath, JSON.stringify(base));
    await assert.rejects(verifyEncryptedBackupManifest(manifestPath), /artifact metadata is invalid/);
    base.artifacts[1] = { kind: "storage", file: "database.age", bytes: bytes.length, sha256: "0".repeat(64) };
    await writeFile(manifestPath, JSON.stringify(base));
    await assert.rejects(verifyEncryptedBackupManifest(manifestPath), /integrity check failed/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("reports expiry without deleting or restoring artifacts", async () => {
  const directory = await mkdtemp(join(tmpdir(), "zevunio-backup-check-"));
  try {
    const artifacts = [];
    for (const kind of ["database", "storage"]) {
      const bytes = Buffer.from(`synthetic ${kind}`);
      const file = `${kind}.age`;
      await writeFile(join(directory, file), bytes);
      artifacts.push({ kind, file, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
    }
    const manifestPath = join(directory, "manifest.json");
    await writeFile(manifestPath, JSON.stringify({
      schemaVersion: 1,
      backupId: "synthetic-expired-check",
      createdAt: "2027-01-01T00:00:00.000Z",
      expiresAt: "2027-01-02T00:00:00.000Z",
      migrationLedger: { lastAppliedMigration: "20270101190000_phase_9e1_privacy_lifecycle.sql", migrationCount: 72 },
      artifacts,
    }));
    const result = await verifyEncryptedBackupManifest(manifestPath, new Date("2027-01-03T00:00:00.000Z"));
    assert.equal(result.expired, true);
    assert.equal((await readFile(join(directory, "database.age"))).length > 0, true);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { planErasureReplay } from "./plan-erasure-replay.mjs";

test("plans only completed erasures newer than a valid backup snapshot", async () => {
  const directory = await mkdtemp(join(tmpdir(), "zevunio-erasure-replay-"));
  try {
    const artifacts = [];
    for (const kind of ["database", "storage"]) {
      const content = Buffer.from(`synthetic ${kind} artifact`);
      const file = `${kind}.age`;
      await writeFile(join(directory, file), content);
      artifacts.push({ kind, file, bytes: content.length, sha256: createHash("sha256").update(content).digest("hex") });
    }
    const manifest = join(directory, "manifest.json");
    await writeFile(manifest, JSON.stringify({
      schemaVersion: 1,
      backupId: "synthetic-replay-check",
      createdAt: "2027-01-02T00:00:00.000Z",
      expiresAt: "2027-02-02T00:00:00.000Z",
      migrationLedger: { lastAppliedMigration: "20270101190000_phase_9e1_privacy_lifecycle.sql", migrationCount: 72 },
      artifacts,
    }));
    const ledger = join(directory, "ledger.json");
    await writeFile(ledger, JSON.stringify({ schemaVersion: 1, entries: [
      { requestId: randomUUID(), subjectDigest: "1".repeat(64), status: "completed", completedAt: "2027-01-01T00:00:00.000Z" },
      { requestId: randomUUID(), subjectDigest: "2".repeat(64), status: "completed", completedAt: "2027-01-03T00:00:00.000Z" },
    ] }));
    const result = await planErasureReplay(manifest, ledger, new Date("2027-01-04T00:00:00.000Z"));
    assert.equal(result.completedAfterSnapshot, 1);
    assert.equal(result.executorAvailable, false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects invalid and duplicate erasure tombstones", async () => {
  const directory = await mkdtemp(join(tmpdir(), "zevunio-erasure-replay-"));
  try {
    const artifacts = [];
    for (const kind of ["database", "storage"]) {
      const content = Buffer.from(`synthetic ${kind} artifact`);
      const file = `${kind}.age`;
      await writeFile(join(directory, file), content);
      artifacts.push({ kind, file, bytes: content.length, sha256: createHash("sha256").update(content).digest("hex") });
    }
    const manifest = join(directory, "manifest.json");
    await writeFile(manifest, JSON.stringify({ schemaVersion: 1, backupId: "synthetic-replay-check", createdAt: "2027-01-02T00:00:00.000Z", expiresAt: "2027-02-02T00:00:00.000Z", migrationLedger: { lastAppliedMigration: "20270101190000_phase_9e1_privacy_lifecycle.sql", migrationCount: 72 }, artifacts }));
    const id = randomUUID();
    const ledger = join(directory, "ledger.json");
    await writeFile(ledger, JSON.stringify({ schemaVersion: 1, entries: [
      { requestId: id, subjectDigest: "1".repeat(64), status: "completed", completedAt: "2027-01-03T00:00:00.000Z" },
      { requestId: id, subjectDigest: "1".repeat(64), status: "completed", completedAt: "2027-01-03T00:00:00.000Z" },
    ] }));
    await assert.rejects(planErasureReplay(manifest, ledger, new Date("2027-01-04T00:00:00.000Z")), /entry is invalid/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

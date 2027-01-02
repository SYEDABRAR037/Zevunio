import { lstat, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { verifyEncryptedBackupManifest } from "./verify-encrypted-backup-manifest.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Plan-only restore safeguard. It never mutates a database or executes erasure. */
export async function planErasureReplay(backupManifestPath, tombstoneLedgerPath, now = new Date()) {
  const backup = await verifyEncryptedBackupManifest(backupManifestPath, now);
  if (backup.expired) throw new Error("Expired backup cannot be used for restore planning.");
  const ledgerPath = resolve(tombstoneLedgerPath);
  const ledgerStat = await lstat(ledgerPath);
  if (!ledgerStat.isFile() || ledgerStat.isSymbolicLink() || ledgerStat.size > 1024 * 1024) throw new Error("Erasure replay ledger is unavailable or outside its size limit.");
  const ledger = JSON.parse(await readFile(ledgerPath, "utf8"));
  if (!ledger || ledger.schemaVersion !== 1 || !Array.isArray(ledger.entries) || ledger.entries.length > 100_000) {
    throw new Error("Erasure replay ledger metadata is invalid.");
  }
  const ids = new Set();
  const snapshotTime = Date.parse(backup.createdAt);
  let completedAfterSnapshot = 0;
  for (const entry of ledger.entries) {
    if (!entry || !UUID.test(entry.requestId ?? "") || ids.has(entry.requestId)
        || !/^[a-f0-9]{64}$/.test(entry.subjectDigest ?? "")
        || typeof entry.completedAt !== "string" || !Number.isFinite(Date.parse(entry.completedAt))
        || entry.status !== "completed") throw new Error("Erasure replay ledger entry is invalid.");
    ids.add(entry.requestId);
    if (Date.parse(entry.completedAt) > snapshotTime) completedAfterSnapshot += 1;
  }
  return { backupId: backup.backupId, snapshotAt: backup.createdAt, completedAfterSnapshot, executorAvailable: false };
}

export async function runErasureReplayPlan(argv = process.argv.slice(2)) {
  if (argv.length !== 2) {
    process.stderr.write("Usage: node scripts/plan-erasure-replay.mjs <verified-backup-manifest.json> <protected-tombstone-ledger.json>\n");
    return 64;
  }
  try {
    const plan = await planErasureReplay(argv[0], argv[1]);
    process.stdout.write(`Restore erasure replay plan prepared for backup ${plan.backupId}.\n`);
    process.stdout.write(`Completed erasures newer than snapshot: ${plan.completedAfterSnapshot}. No database changes were made.\n`);
    process.stdout.write("Replay executor is disabled until policy approval and isolated restore acceptance.\n");
    return 0;
  } catch (error) {
    const message = error instanceof SyntaxError ? "Replay metadata JSON is invalid." : error instanceof Error ? error.message : "Replay planning failed.";
    process.stderr.write(`${message}\nNo database changes were made.\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await runErasureReplayPlan();

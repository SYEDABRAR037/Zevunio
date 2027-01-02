import "server-only";

export type SyntheticRestoreTarget = {
  projectId: string;
  disposableMarker: string;
  syntheticOnly: boolean;
  apiOrigin: string;
  databaseHost: string;
};

export interface SyntheticRestoreAdapter {
  restoreDatabaseArtifact(): Promise<void>;
  restoreStorageArtifact(): Promise<void>;
  migrationLedger(): Promise<{ migrationCount: number; lastAppliedMigration: string }>;
  storageBucketPolicies(): Promise<Array<{ name: string; public: boolean }>>;
  replayErasureTombstones(): Promise<number>;
  verifyTombstonedAccountsAbsent(): Promise<boolean>;
}

function loopbackHost(value: string): boolean {
  const host = value.toLowerCase().replace(/^\[|\]$/g, "");
  return host === "localhost" || host === "::1" || /^127(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(host);
}

/** No action proceeds unless the independently configured disposable identity matches exactly. */
export function assertSyntheticRestoreTarget(target: SyntheticRestoreTarget, expected: { projectId: string; marker: string }): void {
  let api: URL;
  try { api = new URL(target.apiOrigin); } catch { throw new Error("Synthetic restore target is invalid."); }
  if (!target.syntheticOnly || target.projectId !== expected.projectId || target.disposableMarker !== expected.marker
      || !["http:", "https:"].includes(api.protocol) || api.username !== "" || api.password !== "" || api.pathname !== "/" || api.search !== "" || api.hash !== ""
      || !loopbackHost(api.hostname) || !loopbackHost(target.databaseHost)) {
    throw new Error("Synthetic restore requires the exact marker-verified disposable loopback project.");
  }
}

/** Synthetic-only restore sequence. Real backup data and preserved databases are not accepted by this API. */
export async function rehearseSyntheticRecovery(input: {
  enabled: boolean;
  target: SyntheticRestoreTarget;
  expectedProjectId: string;
  expectedMarker: string;
  expectedMigrationCount: number;
  expectedLastMigration: string;
  expectedPrivateBuckets: readonly string[];
  adapter: SyntheticRestoreAdapter;
}): Promise<{ status: "verified"; migrationCount: number; privateBucketCount: number; tombstonesReplayed: number }> {
  if (!input.enabled) throw new Error("Synthetic recovery rehearsal is disabled.");
  assertSyntheticRestoreTarget(input.target, { projectId: input.expectedProjectId, marker: input.expectedMarker });
  if (!Number.isSafeInteger(input.expectedMigrationCount) || input.expectedMigrationCount < 1 || !/^\d{14}_[a-z0-9_]+\.sql$/.test(input.expectedLastMigration)) {
    throw new Error("Expected migration ledger is invalid.");
  }
  await input.adapter.restoreDatabaseArtifact();
  await input.adapter.restoreStorageArtifact();
  const ledger = await input.adapter.migrationLedger();
  if (ledger.migrationCount !== input.expectedMigrationCount || ledger.lastAppliedMigration !== input.expectedLastMigration) {
    throw new Error("Restored migration ledger does not match the accepted manifest.");
  }
  const buckets = await input.adapter.storageBucketPolicies();
  const privateNames = new Set(buckets.filter((bucket) => bucket.public === false).map((bucket) => bucket.name));
  if (input.expectedPrivateBuckets.some((name) => !privateNames.has(name))) throw new Error("A required Storage bucket is missing or public after restore.");
  const tombstonesReplayed = await input.adapter.replayErasureTombstones();
  if (!Number.isSafeInteger(tombstonesReplayed) || tombstonesReplayed < 0 || !await input.adapter.verifyTombstonedAccountsAbsent()) {
    throw new Error("Erasure tombstone replay did not verify.");
  }
  return { status: "verified", migrationCount: ledger.migrationCount, privateBucketCount: input.expectedPrivateBuckets.length, tombstonesReplayed };
}

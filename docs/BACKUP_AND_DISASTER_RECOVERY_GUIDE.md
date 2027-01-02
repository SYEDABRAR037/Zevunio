# Backup and disaster recovery guide

Status: design and preparation only. No production backup provider, key custodian, recovery objective or retention policy is approved. No database or Storage backup was created or restored for this checkpoint.

## Current source and evidence

The repository includes encrypted-artifact manifest verification and a read-only erasure tombstone replay planner. Workflow #23 validated the migration chain and the synthetic privacy test file. It did not create, decrypt, restore or replay a backup. A manifest extension or hash is not proof of encryption or a completed recovery.

## Proposed recovery design

1. Cover Postgres and private Storage object bytes. Database-only snapshots do not restore the objects referenced by rows.
2. Encrypt backup artifacts using an independently managed key. Store backup manifests, integrity hashes, source migration ledger, bucket privacy expectations and capture timestamps without private row values.
3. Restrict backup and restore operations to individual operators with strong MFA, separate credentials, audited access and a second-person restore approval.
4. Keep development, QA, staging and production backup destinations isolated. Never copy production records into a non-production environment.
5. Restore to an isolated environment with no public ingress. Verify checksums, migrations, RLS, grants, private buckets and Storage-object consistency before enabling service.
6. Replay approved deletion tombstones newer than the snapshot. Verify that erased subjects are not reintroduced before any restored system serves users.
7. Record sanitized restore result, snapshot age and elapsed time. Do not log raw rows, object keys, signed URLs or credentials.

## Proposed values requiring approval

The following are engineering proposals. They are not policy or service guarantees.

- Rolling backup retention up to 30 days.
- Database RPO at most 24 hours.
- RTO at most 8 hours.
- Separate and shorter object retention where approved.
- Tombstone retention long enough to cover every restorable backup plus operational recovery window.

The owner and counsel must decide permissible retention, deletion propagation, key custody and data residency. Operations must validate provider capabilities and actual restore time.

## Runbook once a provider is approved

- Confirm the incident commander and restore approver.
- Stop affected traffic and workers when integrity is uncertain.
- Identify the last verified backup without exposing its location in public logs.
- Verify artifact manifest and key version in a restricted environment.
- Restore database and objects into a quarantined network.
- Check migration ledger, RLS, roles, buckets, ownership and expected synthetic probes.
- Replay post-snapshot erasure tombstones and verify completion.
- Run access and health checks before controlled traffic restoration.
- Preserve a redacted timeline and review unresolved records with counsel before service resumes.

## Acceptance required

A production readiness claim requires an approved provider and key custodian, a synthetic database-plus-Storage restore rehearsal, measured RPO/RTO, failure/retry evidence, restored RLS and bucket checks, and deletion replay proof. None has been completed yet.

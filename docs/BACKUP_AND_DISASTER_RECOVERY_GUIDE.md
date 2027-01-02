# Backup and disaster recovery guide

Status: synthetic backup creation passed in hosted Workflow #26. Full restoration failed at the database restore stage; a complete recovery rehearsal has not passed. No production backup provider, key custodian, recovery objective or retention policy is approved.

## Current source and evidence

The repository includes streaming AES-256-GCM artifact handling, schema-v2 manifest verification, and `npm run qa:phase9e1:backup` / `npm run qa:phase9e1:restore`. Both require the marker-verified disposable `phase9e1` profile and separate explicit synthetic gates. Backup reads the QA database and private Storage and writes encrypted database, Storage and tombstone artifacts. Restore decrypts privately, creates a uniquely named temporary database, checks migration/bucket metadata, exercises objects under a unique temporary prefix, verifies anonymous denial, replays only synthetic tombstone matches in the temporary database, and confirms cleanup. Unit results are 9/9 artifact and 3/3 manifest. The local default-binding preflight stopped local service startup. Hosted Workflow #26 subsequently executed the sequence in disposable QA: backup passed; restoration failed at the database restore stage. The follow-up code explicitly selects the existing local Supabase bootstrap role, preserves archive ownership and permissions, compares representative restored table RLS and grants, and reports allowlisted failure stages and reason codes. Its runtime acceptance remains pending. No shared or production database or Storage volume was touched.

Workflow #24 [passed](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53277494332) its 77-migration/866-assertion synthetic database and browser acceptance. It did not create or restore a backup. [Workflow #26](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53316221154) passed 23 of 24 QA groups, including encrypted backup creation, 866 database assertions and 68 browser tests. It failed temporary database restoration. A manifest extension or hash alone is not proof of encryption or completed recovery.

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

A production readiness claim requires an approved provider and key custodian, a synthetic database-plus-Storage restore rehearsal, measured RPO/RTO, failure/retry evidence, restored RLS and bucket checks, and deletion replay proof. The encrypted synthetic backup has passed; complete recovery, production provider and operational approval remain outstanding.

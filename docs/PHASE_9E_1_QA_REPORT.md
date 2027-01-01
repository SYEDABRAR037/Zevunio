# Phase 9E.1 production privacy and account lifecycle checkpoint

## Scope and baseline

The worktree was synchronized fast-forward-only on `feature/phase-9d-campus-ambassador` to `66a173f3fc1f09f3166478681b333ac27836c060`. Hosted Android workflow [#18](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53169564043) completed successfully on that exact commit. Its seven synthetic Android scenarios passed. No hosted workflow was rerun during this checkpoint.

No migration, account data, database, Storage object, Docker resource, provider, or production feature flag was changed. The source migration/test inventory remains 71 migrations, 14 SQL files, and 771 planned assertions. The preferred worktree initially had no local `.qa` directory or disposable marker/configuration. A guarded Phase81 start created a fresh local marker and source copy, then stopped before Supabase startup because the pre-existing Docker network named `zevunio_phase81_qa_loopback` carries a different marker identity. Read-only inspection confirmed the network has the IPv4 `127.0.0.1` binding and Phase81 label, but its marker label does not match the newly generated independent marker. A read-only Docker listing also found the existing Phase81 database and Storage containers/volumes, stopped three days earlier. None was started, reset, removed, or modified. Do not bypass this identity check, start against the existing volumes, or attach the new marker to the existing network. Stateful database, REST/Storage, browser, retention, catalog, and account-lifecycle execution remains blocked.

## Existing implementation review

| Area | Present source | Current status and boundary |
| --- | --- | --- |
| Request intake | `20261231000000_account_privacy_requests.sql`, privacy RPCs, web/mobile settings and administrator review | Implemented and previously covered by the accepted 37/37 privacy SQL assertions in workflow #19. Creates, lists, cancels and reviews requests. It does not fulfill exports or erase accounts. |
| Export data scope | `personal-data-export.ts` | Versioned v1 allowlist and subject check. Selects permitted profile, academic, verification, preferences, bookmarks, referral/points, ambassador and privacy-request fields. It intentionally excludes credentials, object keys, free-form notification content, reviewer-only information and selected third-party values. Scope still needs owner/legal review. |
| Export cryptography | `export-envelope.ts`, `execution-gates.ts` | AES-256-GCM envelope with authenticated data, bounded payload, versioned key interface, recent-auth/subject checks and max 24-hour TTL. Keys are not implemented through production KMS/HSM custody. |
| Export lifecycle | `export-lifecycle.ts` | Logic for idempotency, rate limiting, encrypted artifact writes, single-use subject/request-bound capabilities, expiry, cleanup confirmation, retry and audit interfaces. Store/Storage/key adapters are injected contracts. No route, durable repository, private artifact bucket, cleanup worker or delivery audit sink is connected. |
| Erasure | `erasure-plan.ts`, `erasure-executor.ts` | Ordered plan and resumable worker contract with request lock, step checkpoints, delay, retry and hashed tombstone. No database-backed lock/checkpoint store, access-restriction integration, Storage/Auth deletion adapter, relationship disposition, backup replay job or completion notice is connected. No deletion was executed. |
| Quarantine | `clamav-instream.ts`, `document-quarantine.ts` | Bounded ClamAV protocol adapter and synthetic fail-closed orchestration. Not connected to verification/profile upload routes, a private quarantine bucket, a live scanner, scanner-health monitoring or actual retention scheduling. |
| Recovery | `synthetic-recovery.ts` and erasure replay planning | Synthetic marker validation, migration/bucket checks and tombstone-replay contract. No real backup provider, encrypted database-plus-Storage backup, isolated restore, key custody, or recovery drill exists. |
| Web/mobile privacy center | `/settings/privacy`, `/admin/privacy-requests`, `apps/mobile/.../privacy_screen.dart` | Authenticated request, status, review and cancellation experience. It correctly tells users that request intake is not a completed export or deletion. No export download or deletion execution is exposed. |

## Targeted regression improvements

Added two tests to `scripts/test-master-privacy-lifecycles.mjs`:

- Concurrent attempts to consume one export capability yield exactly one successful consumer.
- Concurrent erasure workers serialize through the store lock and execute each step and tombstone once.

These are deterministic in-memory adapter tests. They validate the orchestration contract and do not prove PostgreSQL transaction/lock behavior or Storage idempotency.

## Actual validation

| Command | Result |
| --- | --- |
| `npm run test:master-privacy-lifecycles` | 16/16 passed, including the two new race cases. |
| `npm run test:production-privacy` | 3/3 passed. |
| `npm run test:erasure-replay` | 2/2 passed. |
| `npm run test:production-config` | 7/7 passed; export, erasure and media gates remain required to reject `true`. |
| Combined focused Node tests | 28/28 passed. |
| `flutter test test/privacy_screen_test.dart` | 3/3 passed. The first sandbox attempt could not write Flutter’s SDK engine cache; a narrowly scoped retry succeeded. |
| `flutter analyze` | No issues found. |
| `flutter test` | 55/55 unit/widget tests passed. |
| `npm run lint` | Passed with 0 errors and 2 existing warnings in `scripts/qa-isolated.mjs` and `scripts/test-supabase-rest.mjs`. |
| `npm run typecheck` | Passed after a narrowly scoped retry allowed Next route-type generation in the ignored `.next` directory. |
| `npm run build` | Webpack production build passed and generated 24 static pages. |
| Database lint, pgTAP, REST/Storage, retention, browser, `npm audit`, hosted workflow | Not run in this checkpoint. No source migration or package dependency changed. |

The Flutter test and Next build wrote only their normal generated SDK/build cache outputs. No secrets, screenshots, user data, or database artifacts were added to Git.

## Required owner/legal/operations decisions

Before production fulfillment or destructive execution, record explicit decisions for:

1. Export field-level scope, treatment of authored/shared content and third-party data, disclosure of reviewer-approved snapshots, access to referral and ambassador records, delivery format, expiry, rate limits and request fulfillment timing.
2. Legal identity/controller and privacy contact, approved notice and rights instructions, and completion/appeal communications.
3. Deletion cancellation window, identity re-authentication, legal holds, fraud/security evidence, immutable or append-only points history, shared organisation/opportunity records, referral effects, anonymization versus deletion, and retention exceptions.
4. Verification/profile media retention, scanner operation and signature freshness, reviewer access, incident response and deletion proof.
5. Backup coverage, retention, key custody, restore objectives, erasure tombstone retention/replay, and provider deletion guarantees.
6. Production key management, worker identity, schedules, alert ownership, administrator separation/MFA, monitoring access and operational log retention.

The proposed 24-hour export lifetime, seven-day deletion cancellation period, seven-day reviewed evidence, thirty-day unreviewed evidence, thirty-day backup/log retention, and adult-only registration are engineering proposals or provisional product defaults, not legal approvals. The adult-only acknowledgement is not age assurance.

## Remaining blockers and next acceptance

1. Make an independent disposable synthetic privacy QA environment available with its own project marker, database and private Storage. Do not use the preserved shared database or the owner’s account.
2. In that environment, obtain and review a fresh schema/foreign-key/trigger/Auth/Storage catalog and run a forward-only migration for durable export requests/artifacts, deletion jobs/checkpoints, and tombstones only after the schema and RPC tests are ready.
3. Implement database-backed transactional adapters, private Storage integration and gated server routes/workers. Keep production environment gates false.
4. Add SQL/RLS/API tests for ownership, service-worker scope, idempotency, cancellation, concurrency, expiry and recovery. Run the migration chain and assertions in the marked disposable environment, then run focused browser/mobile contract coverage.
5. Run one coherent full hosted regression only after this durable batch is ready. Do not dispatch automatically.

Until these steps pass, Phase 9E.1 is **in progress**, export and erasure requests are not fulfilled by the application, media intake/scanning remains disabled, and no account deletion can be claimed. The immediate test-environment blocker is that the existing stopped Phase81 containers/volumes have no matching marker in this worktree, while their existing loopback network marker conflicts with the newly created marker. Resolve this only through the owner supplying/restoring the matching marker through the protected workflow or authorizing a distinct new project/network/ports. Do not reuse/delete existing volumes, loosen the loopback guard, or repeat setup. Do not begin Phase 9E.2. Public launch, production processing and real-user deletion remain unauthorized.

# Phase 9 final acceptance report

Status as of 2027-01-02. This report records a successful synthetic regression and the remaining production gates. It is not public-launch approval.

## Consolidated engineering cycle after commit 7f51f356 — pending hosted acceptance

This source cycle adds `20270102030000_phase_9e1_erasure_tombstone_order.sql`. It corrects the tombstone start/completion ordering, serializes worker checkpoint and tombstone writes against lease reclamation, requires the tombstone checkpoint to be running with all predecessors complete, and makes an identical digest retry safe while rejecting replacement. The SQL regression file now plans 65 assertions. The exact inventory is 75 migrations, 15 SQL files and 836 planned assertions. The SQL migration has not been applied or executed in PostgreSQL.

ClamAV verification upload handling now checks daemon `VERSION` health and signature freshness before reserving or writing student/organisation evidence when `ZEVUNIO_MALWARE_SCAN_ENABLED=true`. Scanner outage, invalid or stale health, infection, and protocol errors reject the upload. The existing local synthetic upload mode remains available with scanning disabled. This is scan-before-storage integration, not a durable quarantine queue, scanner deployment, or production evidence intake. Production uploads remain disabled.

The Next.js application now has standalone output, a non-root `Dockerfile`, a hardened single-service Compose template with loopback ingress and health check, and an expanded Docker build ignore list. Android Gradle no longer uses the debug key for release variants. Release tasks require a production application ID and external signing inputs. Compose configuration parsed successfully, but no image was built or service started and no release key or signed artifact was created.

Focused local validation for this source cycle passed 110 Node tests: production config 7, production privacy 7, ClamAV/security primitives 11, QA diagnostics 42, QA isolation 16, master privacy lifecycles 19, encrypted backup manifest 3, erasure replay plan 2, and Android/deployment configuration 3. Flutter analyze passed with no issues and Flutter unit/widget tests passed 55/55. ESLint completed with zero errors and two pre-existing warnings. Strict TypeScript and webpack production build passed. Compose configuration parsed and `docker compose config --quiet` succeeded without starting containers. `npm audit` could not reach `registry.npmjs.org` because name resolution failed, including on the scoped retry. The full hosted workflow was not dispatched.

Still incomplete and not accepted: actual database execution of the 836 assertions, DB lint, REST/Storage/browser regression at this source SHA, a concrete policy-bound relational/Auth/ledger erasure executor and restoration replay, durable quarantine persistence and retry cleanup, backup/restore execution, operational monitoring/worker scheduling, production MFA/secret custody, and Android release signing. No database, preserved owner data, production service, or real provider was modified or contacted. Production gates remain off.

## Verified acceptance

Workflow [#23](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53236007377) ran on `feature/phase-9d-campus-ambassador` at `5964c96526d7d079afbe0c0b548756369d59de9a`. GitHub reports `success`. The job log summary records 22/22 groups passed, 821/821 SQL assertions, 68/68 browser tests, 46/46 REST/Storage checks, 5/5 notification checks, database lint, migration validation, type generation, retention, search, academic catalog, lint, strict typecheck, production build, and dependency audit. The Phase 9E.1 SQL test file executed 50/50 assertions. The preflight reported 73 migrations and 15 SQL files. No assertions were skipped or left unexecuted.

Hosted Android workflow [#18](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53169564043) previously passed 7/7 synthetic scenarios on `66a173f3fc1f09f3166478681b333ac27836c060`. Its scope remains the accepted native evidence. iOS native acceptance has not been established.

## Source changes after the accepted workflow

The source at commit `7f51f35613cf59515d2da95ae5323dc27cd485ef` added `20270102020000_phase_9e1_erasure_checkpoint_guards.sql` and nine SQL assertions. The current unaccepted source adds `20270102030000_phase_9e1_erasure_tombstone_order.sql` and six more SQL assertions. It serializes checkpoint transitions with lease reclamation, permits the tombstone step to enter `running` before the tombstone exists, requires it to be `running` before the service write, enforces prior-step completion, makes identical digest retries idempotent, rejects digest replacement, and requires the tombstone before completion. The exact source inventory is 75 migrations, 15 SQL files and 836 planned assertions.

On this source delta, the four focused Node suites passed **82/82 tests**: production privacy 5, QA diagnostics 42, QA isolation 16, and master privacy lifecycles 19. ESLint passed with two existing warnings and zero errors. Strict TypeScript passed. The webpack production build passed. `git diff --check` passed. The earlier `npm run typecheck` attempt initially stopped on a sandbox permission error writing ignored `.next` route types; a scoped retry completed successfully. `npm audit --audit-level=moderate` passed with zero vulnerabilities after a scoped registry-access retry. No SQL, DB lint, API/Storage, browser or native test was run on this delta. All 836 assertions remain planned, not passed, until the hosted disposable PostgreSQL workflow executes them.

## Implemented engineering

- Student opportunity discovery, organiser workflows, moderation, notifications, referrals and Campus Ambassador functionality remain covered by the accepted synthetic web/database regression.
- Personal-data export has a versioned allowlist, recent-auth and owner checks, durable quota/idempotency/job state, AES-256-GCM envelope, private Storage artifact adapter, one-use capability and expiry cleanup path. The migration and synthetic API, Storage and browser assertions passed workflow #23.
- Account-erasure request review, cancellation, scheduling, access restriction, leases, checkpoints, retry state, pseudonymous tombstone persistence and owner-scoped private Storage inventory/deletion adapters are implemented and tested as a control plane.
- The source-only checkpoint guard migration adds ordered, monotonic checkpoint transitions and a tombstone-gated successful finish. It remains pending isolated runtime acceptance.
- Production configuration validation, existing trusted-proxy/CSP candidate controls, server-side role checks, RLS and private media policies remain in place. Automated checks provide evidence for their covered assertions only.

## Engineering still incomplete

- Account-erasure execution does not yet have an accepted complete set of relational disposition handlers, referral and points reconciliation, Auth deletion, backup-restoration replay execution, completion notice action or end-to-end destructive synthetic workflow. `planAccountErasure()` remains fail-closed. No account was erased.
- The ClamAV adapter remains fail-closed and has synthetic protocol tests. Durable quarantine lifecycle and verification-upload integration are not complete. No scanner service was contacted.
- Backup manifests and replay planning are present. Backup creation, independent key custody, database plus Storage restoration and tombstone replay were not executed.
- No production scheduler, monitoring destination, production secret manager, production Supabase project, deployed web service or production CSP enforcement exists.
- No independent penetration test, full WCAG audit, TalkBack/VoiceOver acceptance or iOS native test is claimed.

## Current legal and operational blockers

The operating identity and official support/privacy email are unresolved. Qualified legal review has not approved the controller identity, privacy notices, terms, adult eligibility and age assurance, consent/withdrawal, export scope, erasure dispositions, retention exceptions, document processing, provider processing, international transfers, appeals, ambassador terms, analytics, or support/incident ownership. The proposed 24-hour export artifact expiry, seven-day erasure cancellation window, seven-day/30-day evidence periods, 30-day backup/log periods, and RPO/RTO proposals are not approved policies.

Real identity intake, production export and erasure, provider delivery, public indexing, paid services, deployment, store signing and public recruitment remain disabled or unauthorized. The website and Android source are candidates for private release work, not public launch.

## Next required sequence

1. Record actual legal operator and support contact and obtain qualified privacy/security review of rights, retention and data dispositions.
2. Complete a synthetic per-table erasure disposition using the workflow’s isolated catalog, then add idempotent relational/Auth/Storage actions and a test-only account fixture. Keep production execution disabled.
3. Integrate a durable private quarantine path with scanner health and freshness checks, fail-closed promotion, cleanup leases and synthetic clean/infected/outage tests.
4. Implement an isolated encrypted database plus Storage backup and restore rehearsal, then verify migration state, bucket privacy and deletion tombstone replay.
5. Select an affordable commercial-use-compatible host and database configuration only after owner approval of region, terms, cost ceiling, controller and operational owner. Do not provision during this checkpoint.
6. Run one manual hosted acceptance through Actions → “Zevunio Phase 9E.1 synthetic privacy QA” on `feature/phase-9d-campus-ambassador` at the pushed final commit. It verifies the 75-migration/836-assertion inventory, DB lint, REST/Storage, browser and privacy workflows. Do not run local Docker/Supabase for this checkpoint or claim new acceptance until the hosted run passes.
7. Complete security and accessibility review, production operations ownership, support, incident response, signing custody and explicit launch authorization before any public release.

Phase 10 remains deferred until this consolidated Phase 9 report is reviewed.

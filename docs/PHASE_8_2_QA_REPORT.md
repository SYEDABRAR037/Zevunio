# Phase 8.2 QA report — organiser approval alerts and communication

## Outcome

The recovered Phase 8.2 implementation and its local review/communication workflows have now passed application lint, strict TypeScript checking, the webpack production build, direct rollback-only pgTAP execution, REST/Storage security checks, focused browser journeys, synthetic Mailpit delivery and a no-network WhatsApp mock. The migrations remain isolated to synthetic QA. Real email/WhatsApp delivery, phone verification and production operations remain disabled or deferred. The normal `supabase test db` CLI invocation still has a File Provider read limitation in the preserved QA checkout, documented below.

## Environment and data safety

- Branch: `feature/phase-8-flutter-mobile-app`, based on `71c4e83952b68678b580b9f62e2fd96d0a7c6344`.
- Remote branch was verified at the same baseline before edits. GitHub currently reports the repository as public. Push authorization was obtained after disclosing that current visibility.
- Stateful QA used `ZevunioPhase41QA` only, with database/API/Mailpit ports `56322/56321/56324`. The disposable marker was checked. No reset or prepare command was run.
- The shared local database at `54322` was not reset, migrated, or written. No owner account was accessed or modified. No Android, Xcode, or large performance workload was started.
- One initial database-lint invocation had an incorrect working-directory argument and performed a read-only lint connection against port `54322`. It made no data changes. A subsequent test command could not resolve the intended Docker network and did not execute database tests. All completed stateful work was rerun with the explicit QA checkout path. This was an execution mistake and is recorded here for transparency.

## Implemented scope

- Extends the existing private outbox and in-app notification tables for reviewer submission, resubmission, revision, cancellation and decision alerts.
- Adds private, account-scoped email/WhatsApp preferences, verified-contact requirements, consent checks, masked delivery history and administrator retry.
- Adds reviewer decision RPCs for approve, request changes and reject. They use current reviewer authorization, row locking and the existing publication guard. Organiser-visible feedback is separate from internal state.
- Adds branded escaped HTML and plain-text email templates. Synthetic email remains constrained to the local Mailpit path.
- Adds a marker-gated WhatsApp mock and a disabled Meta-compatible adapter shape. No WhatsApp API request is made. The webhook route is disabled by default and checks raw-body HMAC signatures when explicitly configured.
- Updates administrator and organiser notification settings and the review queue UI. Browser execution of these routes remains blocked, so UI behavior is not claimed as validated.

## Migrations

1. `20261228010000_organiser_review_communications.sql` adds private preferences and webhook status storage, restricted RPCs, outbox support and transactional notification triggers.
2. `20261228020000_review_summary_uuid_aggregate_fix.sql` fixes a QA lint error in the first migration. PostgreSQL does not provide `min(uuid)` in the tested version. The daily summary now counts separately and chooses a deterministic UUID with ordered, bounded selection.
3. `20261228030000_review_decision_notification_upsert.sql` serializes decision notices on the existing per-listing organiser notification row.
4. `20261228040000_submission_receipt_notification_upsert.sql` upserts submission and cancellation receipts.
5. `20261228050000_submission_notification_dedupe_key.sql` preserves one current organiser submission notice while retaining unique reviewer alert keys.
6. `20261228060000_revision_receipt_notification_upsert.sql` makes published revision receipts conflict-safe.
7. `20261228070000_revision_decision_notification_owner.sql` prevents the legacy audit trigger from overwriting detailed approved/rejected revision receipts and keeps a specific stale-revision notice.

All seven migrations were applied forward-only to the marked disposable QA database. None was applied to the shared database. Database types were refreshed from isolated QA before this final trigger-only migration, which made no schema-shape change.

## Executed checks

| ID | Check | Actual result | Status |
| --- | --- | --- | --- |
| DB-01 | Isolated database migration application | Both migrations applied without resetting the QA database | Passed |
| DB-02 | `supabase db lint --schema public,private --fail-on error` | `No schema errors found` after the UUID aggregate correction | Passed |
| DB-03 | Isolated pgTAP suite | 7 files, 475 assertions passed | Passed |
| API-01 | Existing REST and Storage security suite against QA | 46 checks passed | Passed |
| COMMS-01 | Synthetic review communication integration | 5 checks passed: admin in-app record, one Mailpit delivery, persisted outbox state, student denial for private preferences, and masked email | Passed |
| SRC-01 | `npm run test:review-communications` | 4/4 tests passed for escaped email content, header/redirect safety, mock gating/normalization and raw-body webhook signatures | Passed |
| SRC-02 | `node --check` on worker, template, provider, signature and QA integration scripts | Completed without syntax errors | Passed |
| SRC-03 | TypeScript syntax transpilation | 13 changed TypeScript/TSX files, zero syntax diagnostics. This is not a typecheck. | Passed |
| SRC-04 | `git diff --check` | No whitespace errors | Passed |
| APP-01 | Focused ESLint invocations and `npm run lint` | Focused invocations stalled without diagnostics. A bounded full `npm run lint` attempt was terminated at 30 seconds without output beyond startup. | Blocked |
| APP-02 | `npm run typecheck` | `next typegen` completed; `tsc --noEmit` remained idle without a result and was stopped | Blocked |
| APP-03 | `next build --webpack` | Entered build/compile but remained idle without a result and was stopped | Blocked |
| UI-01 | Browser smoke test for the new admin and organiser settings/review routes | Updated Next server did not become available on port 3300. The stale server was stopped after it served old-build 404s. | Blocked |
| E2E-01 | Full Playwright suite and complete organiser submit/change/approve/reject/revision journeys | Not run; application startup/build blocker prevented reliable browser execution | Not run |
| PROD-01 | Real email, phone verification and WhatsApp Business delivery | Deliberately disabled and out of scope for local synthetic QA | Deferred |

The source-level review communication test was rerun during this continuation and passed 4/4. The 475 pgTAP and 46 REST/Storage totals are from the isolated QA run; they are not newly attributed to a full application regression run.

## Security and reliability observations

- In-app notifications remain independent of external delivery preferences.
- Review-email jobs require confirmed account email and QA recipients are restricted to synthetic `example.invalid` addresses.
- WhatsApp consent and contact-verification state are checked when jobs are claimed. The self-service UI cannot set the verification timestamp.
- Retry is bounded and review jobs have an isolated worker lane. Provider acceptance is not represented as delivery; webhook status events are deduplicated.
- Reviewer decisions remain transactional and authorized; notifications do not publish opportunities or bypass moderation.
- Contact details and provider payloads are masked or omitted from the ordinary UI. External destinations, tokens, student evidence and internal reviewer notes are not included in messages.
- The SQL tests passed, but the complete app/browser authorization path still needs validation after the Next tooling issue is resolved.
- A targeted pattern scan of changed and new files found no private-key blocks, JWT-like literals or common live-token values. It matched the pre-existing placeholder service-key prefix in `.env.example` only. Gitleaks is not installed in this environment, so this is not a dedicated repository-wide secret scan.

## Initial blocker diagnostics

The following observations were recorded before the 2026-12-28 validation continuation below. Its File Provider findings supersede the earlier unresolved-cause statement.

The QA checkout contained its own `package-lock.json`, while the parent repository also has one. Next emitted a workspace-root inference warning. This is a plausible contributor to tooling behavior, not a proven root cause. The Next build, dev server, TypeScript process and focused ESLint invocations stopped making progress without actionable errors. No dependency upgrade, timeout increase, RLS change or security relaxation was used to hide the problem. Port `3300` was unavailable after stopping the stale QA app. The exact process-level cause remains unresolved.

## Next validation steps

1. Diagnose why TypeScript/ESLint/Next processes idle in this environment, and ensure the isolated checkout uses an explicit workspace root without changing application semantics.
2. Rerun lint, strict typecheck and webpack build.
3. Start the marker-verified QA app and exercise administrator settings, organiser settings, review actions and notification navigation in a browser.
4. Add/run end-to-end tests for first submission, requested changes/resubmission, approval, rejection, published revisions, channel failures/retries and concurrent stale decisions.
5. Keep real provider setup, contact verification, retention policy, scheduled workers and production activation behind separate owner authorization and privacy review.
6. Do not apply either migration to the shared local database without a separate explicit authorization and the repository's recovery/migration procedure.

Phase 8.1 remains incomplete. Phase 9 has not started.

## Final validation continuation — 2026-12-28

### Workspace and preservation

- Validation continued in the owner-authorized new local checkout on `feature/phase-8-flutter-mobile-app`, based on `71c4e83952b68678b580b9f62e2fd96d0a7c6344`. The original Desktop checkout and recovery archives were left untouched.
- Only the marker-verified synthetic `ZevunioPhase41QA` environment was used for stateful tests. Its app/API/database/Mailpit ports were 3300/56321/56322/56324. No reset or prepare ran. No shared database call targeted port 54322. No owner account or private profile was accessed.
- The new local workspace had about 14 GiB free before the final checks. No cleanup was performed.

### Defects found and corrected

1. The focused browser flow initially could not find the detailed published-revision notification. The database did write the approved decision, then the legacy `private.record_revision_moderation_decision()` trigger overwrote the organiser receipt with the generic “Opportunity revision reviewed” message. Forward-only migration `20261228070000_revision_decision_notification_owner.sql` keeps the restricted moderation decision record, lets the moderation-history trigger own approved/rejected notices, and retains a distinct notice for stale revisions. A regression assertion covers audit retention and stale-notice behavior.
2. A security pgTAP assertion counted every active record in a persistent QA database. Previously created synthetic browser listings made its exact total unstable. The assertion now checks the two deterministic seeded fixture IDs directly, preserving coverage without requiring a reset or removing synthetic history.
3. The first WhatsApp integration attempt disabled the synthetic administrator’s email preference before asserting the second email delivery. The test helper now explicitly preserves email alerts during the combined Mailpit/WhatsApp mock case and restores the original setting in cleanup. The corrected run passed.

### Final checks

| Check | Result | Status |
| --- | --- | --- |
| `npm run lint` | Completed successfully | Passed |
| `npm run typecheck` | Next route type generation and `tsc --noEmit` completed successfully | Passed |
| `npm run build` | Next.js 16.5.1 webpack production build completed and enumerated the routes | Passed |
| `npm audit` | 0 vulnerabilities reported | Passed |
| `npm run test:review-communications` | 4/4 source-level tests passed | Passed |
| Isolated Supabase schema lint | No schema errors | Passed |
| Direct rollback-only pgTAP run | 9 SQL files, 484/484 assertions passed | Passed |
| REST and Storage security | 46 checks passed | Passed |
| Institution importer validation | 3 checks passed during the database test command | Passed |
| Organiser submit/review/revision journey | 1/1 browser test passed after the trigger correction | Passed |
| Phase 8.2 settings and authorization browser tests | 3/3 passed | Passed |
| Administrator retry and student-denial browser tests | 2/2 passed | Passed |
| Synthetic review email retry | Exact retried job reached local Mailpit and persisted as delivered | Passed |
| Database-backed WhatsApp mock | 1 synthetic consented mock delivery persisted; no provider/network request was made | Passed |
| Full `supabase test db` CLI | Two SQL files raised File Provider I/O errors; its security test also encountered persistent fixture-count drift before the source assertion was corrected | Blocked as a CLI invocation; all nine current SQL files subsequently passed through direct psql |
| Production email, real WhatsApp, phone verification | Not configured or contacted | Deferred by scope |

Six focused browser tests passed in the final targeted runs. The organiser journey had one earlier failing diagnostic run before migration 2807, then passed in full after the correction. Screenshots, trace and video from that failed run remain under ignored local `test-results/` and were not staged.

### Migration and service state

- Migrations `20261228010000` through `20261228070000` are present in the branch. The newly validated 2803–2807 corrections were applied forward-only to the isolated QA database, not the shared database.
- No database schema shape changed in 2807; it changes one private trigger function. Generated client types were unchanged by this migration.
- The ordinary web app was tested through Playwright on port 3300. This work did not restart or modify the shared app/database.

### Delivery status and limitations

- The source and QA report changes are locally validated. A commit and push are the remaining delivery operations after final diff/security inspection. The public repository visibility was not changed. Prior owner authorization permits pushing this reviewed feature branch, but no merge into `main` or force-push is authorized.
- The repository does not configure production SMTP, WhatsApp Business, phone-number verification, a hosted notification scheduler, provider retention, or production privacy/incident operations. The WhatsApp mock is test-only. The delivery history exposes masked destinations only.
- The original QA checkout remains File Provider-backed. Its Supabase CLI test runner cannot read every SQL file reliably. Direct psql streamed all nine current test files to the same marked database without reset and reported 484/484 assertions. No production or shared database validation is implied.
- Phase 9 has not started. This report establishes completion of the tested Phase 8.2 local communication scope, not production readiness or completion of outstanding Phase 8.1 native acceptance work.

## Validation continuation — 2026-12-28

### Recovery and working tree

- The current uncommitted Phase 8.2 work was preserved in an owner-only archive at `.qa/phase-8.2-recovery/phase-8.2-worktree-v2.tar.gz`. Its manifest lists 39 source, migration, test and documentation files. The archive and manifest are mode `0600` inside a mode `0700` recovery directory. The v2 archive SHA-256 is `e2cf7d452b00d3d192dcd2fd41acabca69ed36fd5290d7801f0ebed5d6ad21d6`.
- The archive excludes `.qa` contents, credentials, local environment files, private data, database state and generated build output. The archive was checked against its manifest. A later final archive should be made after any further documentation edits.
- No commit or push was made. Application validation remains blocked, so the delivery gate in the owner request is not met.

### Isolated database command guard

- The original helper derived an expected project root from the caller-provided root, which made that particular root comparison tautological. The strengthened helper derives the canonical repository and QA project roots from the guard module location and requires the marker-backed `.qa/phase-4.1-isolated/project` path.
- The guard now verifies the independent marker, project ID, current working directory, app/API/database ports, QA environment variables, Supabase status URLs, expected Docker database and gateway containers, and Docker's resolved host-port bindings. Guarded database operations use the explicit QA `--workdir`.
- The guard's root suite passed 3/3 and the copied isolated QA suite passed 3/3. The guarded migration list resolved database port `56322` and showed the Phase 8.2 migration chain through `20261228020000_review_summary_uuid_aggregate_fix.sql`. No guarded operation targeted port `54322`.
- The earlier incorrectly rooted lint attempt was read-only and made no database changes. It is retained here as an execution error. The new wrapper rejects that path before invoking database operations.

### Checks completed during this continuation

| Check | Result | Status |
| --- | --- | --- |
| Isolated guard unit tests | 3/3 passed | Passed |
| Review-communication unit tests | 4/4 passed, including WhatsApp mock gating and raw-byte webhook signature checks | Passed |
| Isolated QA database lint | No schema errors | Passed |
| Isolated pgTAP and importer suite | 475 assertions across 7 files and 3 importer checks | Passed |
| REST and Storage checks | 46/46 passed | Passed |
| QA-local database type generation | Completed against the isolated database | Passed |
| Changed worker and QA script syntax checks | `node --check` completed for six scripts | Passed |
| Whitespace validation | `git diff --check` completed cleanly | Passed |
| Full ESLint | Bounded at 600 seconds with no lint result or diagnostic | Blocked |
| Strict TypeScript | `next typegen` passed; `tsc --noEmit` reached the 600-second bound with no diagnostics or final result | Blocked |
| Webpack production build | Not run again after the dependency-read blocker was established | Blocked |
| Browser approval, rejection and revision workflows | Not run because no current app listener was available and app tooling could not be validated | Not run |
| Database-backed WhatsApp mock delivery | Not exercised; the unit test proves provider gating only | Not run |
| Real provider delivery and phone verification | Disabled by design | Deferred |

The 475 pgTAP assertions, 46 REST/Storage checks and three importer checks were executed against the marker-verified isolated project during this continuation. They are not evidence for UI routes or external delivery.

### Tooling stall evidence

- The host is macOS `15.8.5`, with Node `v22.23.3`, npm `10.9.9`, a 16 GiB physical-memory report and about 13 GiB available on the 228 GiB APFS data volume at the latest check. No listener was present on ports `3000` or `3300` at that check.
- A read-only inspection found 25,052 `node_modules` files marked `dataless`, with about 299.6 MiB of apparent file size. A 2.64 MiB declaration file took about 82.7 seconds to read. After that read it was locally materialized. Other dependency files remained `compressed,dataless` and File Provider evaluation reported them as not downloaded.
- This is direct evidence of slow File Provider-backed dependency reads and explains the low-CPU lint/typecheck behavior better than an application diagnostic. The precise cloud provider identity was not established. An unrelated concurrent development process was seen earlier in the investigation but was absent from the later process check, so it is not treated as the root cause.
- The installed macOS `fileproviderctl` binary on `15.8.5` does not expose the `materialize` subcommand shown in its local manual. Attempts to use that subcommand returned its usage text with exit code 64 and did not alter the sample file. A desktop-control inspection then timed out. No broad hydration, dependency reinstall, cache deletion, or other cleanup was performed.
- Full lint and typecheck therefore cannot be called passes. Build and browser validation remain outstanding. The likely safe recovery path is to make the existing `node_modules` tree available offline using Finder's File Provider download action or place the checkout on a non-placeholder local filesystem, then rerun checks. Do not remove the current dependency tree or recovery material.

### Final status

Phase 8.2 is **not closed**. Database and focused source-level evidence pass, but lint, strict typecheck, production build and essential browser workflows have not passed. The requested approval/change/revision/rejection browser evidence, synthetic Mailpit content screenshot and database-backed WhatsApp mock result are not available. The shared database was not reset, written, migrated or queried in this continuation, and no owner account was accessed. Phase 9 has not started.


## Phase 8.2C final validation

### Outcome and safety boundary

The Phase 8.2C source implementation and focused local validation completed in the dedicated development checkout on `feature/phase-8-flutter-mobile-app`, based on `9d5b776f08d64999742d1b931fba201dd1d0c4f6`. Stateful checks used only the independent `ZevunioPhase41QA` project on API/database/Mailpit ports `56321/56322/56324` and the QA app on port `3300`. Its disposable marker was checked by the existing guards. No database reset or prepare was run. Neither the shared database at `54322` nor the product owner's account was accessed, migrated or modified. No real provider call, email, Telegram message, WhatsApp message, paid resource or hosted scheduler was used.

### Implemented provider scope

- **Brevo:** a server-side provider-neutral email adapter uses the documented transactional endpoint, bounded fetch, disabled redirects, request validation, provider message IDs, permanent/transient classification and bounded `Retry-After` handling. External delivery requires both `ZEVUNIO_BREVO_ENABLED` and `ZEVUNIO_EXTERNAL_DELIVERY_APPROVED`, plus server-only credentials. Both flags are false in the template. Provider acceptance is stored separately from confirmed delivery.
- **Budget:** the private daily ledger reserves attempts under a row lock and maintains a configurable default of 300 application sends with 30 safety sends held back. Jobs are deferred until the next Asia/Kolkata day when the application budget is exhausted. The UI labels usage as an estimate because Auth email and traffic outside this ledger are not reconciled against the provider account. It is not a guarantee of available provider quota.
- **Delivery callbacks:** a bounded Brevo callback accepts a server-side bearer secret, normalizes supported events, deduplicates event keys and records delivery or bounce outcomes. It is unavailable until explicitly enabled and configured. No public HTTPS deployment was created.
- **Telegram:** link tokens are cryptographically random, short-lived, single-use and stored as hashes. The server accepts only authenticated private-chat webhook updates, deduplicates update IDs and requires the same signed-in account to confirm and opt in. Link status, disconnect, preference controls, an isolated no-network mock and an optional delivery adapter are implemented. Role, account restriction, organisation membership, preference and opt-in are checked when outbox jobs are claimed. No real bot or recipient was contacted.
- **WhatsApp:** an administrator-only preview rechecks current organisation owner/admin membership, independently verified number and explicit transactional consent. The action prepares a validated official `https://wa.me/` destination with a fixed preview. The administrator must inspect and press Send in WhatsApp. Audit records state that a message was prepared, not sent or delivered.
- **Settings and worker:** administrator and organiser settings display provider status and Telegram linking controls. Administrator-only quota and queue summaries expose aggregate counts and masked destinations. The worker remains constrained to the marker-verified synthetic project and Mailpit is limited to synthetic `example.invalid` recipients.

### Migrations

1. `20261228080000_notification_providers_budget_telegram.sql` adds the Telegram account-linking and webhook state, budget ledger, private provider status history, worker RPCs, webhook status application, delivery-priority ordering and scoped settings.
2. `20261228090000_telegram_preference_upsert_guard.sql` fixes a verified constraint-order defect in the first migration. The original upsert attempted to construct an insert candidate with Telegram preferences enabled before the existing linked chat ID could be applied by `ON CONFLICT`. PostgreSQL checked the candidate row first and rejected it. The correction inserts only a neutral default row with conflict-ignore, then updates the current account's settings after the link and authorization checks.

The marker-verified migration ledger was read-only checked and includes both versions through `20261228090000`. They were applied only to isolated QA. The original Phase 8.2 migration history and all shared database state remain unchanged.

### Executed checks

| Check | Actual result | Status |
| --- | --- | --- |
| Migration ledger | Read-only check targeted local QA database port `56322` and showed `20261228080000` and `20261228090000` applied | Passed |
| Schema lint | No schema errors. PostgreSQL emitted one non-blocking `unused variable "v_inserted"` warning in the Telegram webhook capture function | Passed with warning |
| pgTAP | 8 SQL files, 501/501 assertions passed through the documented rollback-only direct psql path against isolated QA | Passed |
| REST and Storage authorization | 46/46 synthetic API and Storage checks passed after the isolated environment was loaded explicitly | Passed |
| Institution importer | 3/3 checks passed. No institution removals occurred | Passed |
| Provider unit suite | `npm run test:review-communications`, 14/14 passed for existing message templates, WhatsApp mock, Brevo request/config/rate-limit/timeout/callback behavior, Telegram mock/API/rate limits/private-start validation and safe click-to-chat URLs | Passed |
| Database-backed communications integration | Synthetic admin alert, Mailpit acceptance and persisted acceptance state, student privacy denial, masked destination, Telegram link/confirm/replay/mock, expired-link denial and disabled-provider failure fixture passed. No real provider request was made | Passed |
| Focused Playwright | `phase8-2-communications.spec.ts` 3/3 and `phase8-2-retry.spec.ts` 2/2 passed in the isolated browser | Passed |
| ESLint | `npm run lint` completed successfully | Passed |
| Strict TypeScript | `npm run typecheck` completed with successful route type generation and `tsc --noEmit` | Passed |
| Production build | `npm run build` completed with the existing `next build --webpack` command | Passed |
| npm dependency audit | `npm audit` reported zero vulnerabilities | Passed |
| Diff validation | `git diff --check` completed without whitespace errors | Passed |
| Targeted changed-file secret scan | 33 modified or new text files checked for private-key blocks, common live-token prefixes, service secret literals and JWT-like literals. No matches. Gitleaks and TruffleHog are not installed, so this is not a dedicated scanner result | Passed with coverage limitation |
| Full historical Supabase CLI SQL invocation | The existing File Provider read limitation in the preserved QA checkout remains distinct from the direct psql run. No CLI success is claimed for that invocation | Blocked by local File Provider I/O |
| Real Brevo, Telegram and WhatsApp delivery | Intentionally not configured or attempted | Deferred by scope |

The first attempt to invoke the retry spec named a nonexistent Playwright project. It was rerun with the repository's configured default and both tests passed. A marker-guarded worker check with all providers disabled completed without claiming a due job after the focused test.

### Provider references and operational limits

The adapter request shape and setup notes were checked against the [Brevo transactional email API](https://developers.brevo.com/docs/send-a-transactional-email), [Brevo rate limits](https://developers.brevo.com/docs/api-limits), [Brevo webhook authentication](https://developers.brevo.com/docs/secured-webhooks), [Brevo transactional event names](https://developers.brevo.com/docs/transactional-webhooks), [Telegram Bot API](https://core.telegram.org/bots/api) and [Telegram deep-linking guidance](https://core.telegram.org/bots/features#deep-linking).

A production activation still needs separately approved provider accounts and secrets, sender/domain authentication, current account-limit reconciliation, a deployed HTTPS callback, secret rotation and monitoring, consent and privacy review, data-retention and deletion decisions, recipient support and an owned worker schedule. Telegram provider acceptance is not a read receipt. The local application does not guarantee the advertised free allowance, and it does not automatically buy credits or upgrade an account. Automatic WhatsApp Business delivery remains future work.

Phase 8.2C local implementation is validated. Phase 8.1 native acceptance remains incomplete, and Phase 9 has not started.

## Phase 8.1D continuation note — 2026-12-29

The later live web/API journey is recorded separately in [PHASE_8_1D_QA_REPORT.md](PHASE_8_1D_QA_REPORT.md). It does not revise the Phase 8.2C provider scope or imply native runtime validation. The 10-file/510-assertion current SQL inventory supersedes older 8-file/501 and 9-file/484 counts for the current source branch. Current isolated REST/Storage result is 46/46. Review communication integration used Mailpit and no-network mocks only. The isolated database was not reset, and no production provider or shared database was used.

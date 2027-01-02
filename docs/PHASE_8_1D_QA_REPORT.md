# Phase 8.1D live student journey and shared-backend validation

## Scope and safety

This continuation used the recovered source checkout on `feature/phase-8-flutter-mobile-app` and the independent disposable `ZevunioPhase41QA` services at API `56321`, database `56322`, Mailpit `56324`, and app `3300`. Existing marker and service checks ran before stateful tests. No database reset, migration application, regular database operation, owner-account login, native emulator, Xcode installation, public deployment, or production provider call occurred.

The journey uses fictional `example.invalid` accounts, generated images labelled `SYNTHETIC TEST ONLY`, local Mailpit, and the existing reviewer/admin interfaces. Persistent synthetic accounts and review history remain in the disposable QA project. The applicant is revoked at the end of the journey. Its synthetic evidence and profile photo are private QA objects and are not copied into source control.

An earlier trial used seeded synthetic referrers and submitted confirmed-fraud reviews to exercise the real reversal flow. Those fixtures are now referral-ineligible by the intended policy. The final scenario creates a unique, fully verified synthetic referrer through the web application on each run, so it no longer consumes or depends on those shared synthetic referral fixtures. No owner data was involved.

## Implemented test coverage

Added `tests/e2e/phase81d-live-student-journey.spec.ts` and read-only synthetic state helpers in `tests/e2e/helpers.ts`.

The scenario creates a unique student referrer through signup, Mailpit confirmation, academic onboarding, synthetic evidence upload, moderator approval and mandatory profile completion. It then registers a separate referred student using the referrer's actual referral code and exercises the following through the web UI and authenticated Supabase/mobile API contracts.

- Persisted referral attribution at signup, with no premature ledger transaction.
- Canonical institution, higher-secondary class/stream, interests and adult-pilot acknowledgement saved as claims. Reviewer-approved snapshots remained empty before review.
- Anonymous, malformed and oversized verification upload rejection.
- Private synthetic verification upload and object existence.
- Reviewer rejection and student-facing status.
- Authenticated mobile API resubmission, duplicate pending-submission denial, and replacement of the old private object.
- Moderator approval, expiry, and reviewer-approved academic snapshots.
- Protected dashboard denial while approved but profile-incomplete. The authenticated opportunity RPC returned the expected authorization error.
- Authenticated mobile API profile-photo upload and no-store retrieval. Cross-account photo retrieval was denied.
- Website mandatory profile completion, then matching current completion, verification and profile fields through mobile RPCs.
- Exactly one 100-point award after all eligibility requirements were met. Two repeated reconciliation calls left exactly one award ledger row.
- Administrator confirmed-fraud review and the single compensating -100-point ledger entry. The referral summary correctly became unavailable with SQLSTATE `42501` because the confirmed-fraud policy restricts both participants.
- Administrator verification revocation, website route restriction and mobile RPC denial. The student did not regain opportunity access after revocation.

The test does not emulate native Android/iOS UI or device synchronization. It verifies real persisted shared-backend behavior through the authenticated contracts used by mobile.

## Later hosted Android runtime acceptance

The owner-dispatched [workflow #18](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53169564043) passed on `feature/phase-9d-campus-ambassador` at `66a173f3fc1f09f3166478681b333ac27836c060`. Its hosted Android job passed all seven native scenarios: runtime smoke, authentication callbacks, academic onboarding, bookmarks and notifications, submissions and reports, access gates/account isolation, and verification/profile/referral journey. The final scenario exercised synthetic native image selection/upload and administrator approval/revocation, then verified mobile profile completion, website profile synchronization, and referral qualification. This is separate evidence from the browser/backend assertions documented above. It does not establish iOS or physical-device acceptance.

## Actual validation results

| Check | Result | Notes |
| --- | --- | --- |
| Current pgTAP inventory | 10 SQL files, 510/510 assertions passed | Executed through direct `psql` against the disposable database. Each file used a transaction and rollback. The Supabase CLI test runner was not claimed as successful. |
| Database lint | Passed with one warning | No errors. `public.capture_telegram_link_start` reports an unused `v_inserted` variable. No migration was changed to silence the warning. |
| REST and Storage | 46/46 passed | Includes anonymous and unverified discovery denial, current verified reads, reports, profiles, institution search, private photos and verification-object denial. |
| Institution importer | Four grouped regression checks passed | Duplicate rejection, curated-source idempotency/provenance, Wikidata duplicate rejection, and national snapshot dry-run/idempotency/provenance. |
| National directory idempotent import | Passed | 26,281 source records, 0 inserted and 26,281 updated. No records were deleted. This ran only in disposable QA. |
| Review communication integration | 10 emitted PASS results | Synthetic in-app/email through local Mailpit, student privacy denial, no-network WhatsApp mock, Telegram link/confirmation/replay/mock, expiry and disabled-provider behavior. No external provider was contacted. |
| New unified student journey | 1/1 passed | Latest clean run completed in about 1.4 minutes and covered signup through revocation, including the notification read/archive cross-platform checks. |
| Bookmark and notification-preference synchronization | 1/1 passed | Latest focused run completed in 5.7 seconds. Mobile API bookmark and preference mutations were read through the website, web changes were read through the mobile API, and fixture state was restored and verified. |
| Existing mobile bearer API test | 1/1 passed | Invalid token denial and user-scoped request behavior. |
| ESLint | Passed | `npm run lint`, rerun after the final test edits. |
| Strict TypeScript | Passed | `npm run typecheck`, rerun after adding null checks for notification query rows. |
| Production build | Passed | `npm run build` retained `next build --webpack`. |
| npm audit | Passed | Zero vulnerabilities reported. |
| `git diff --check` | Passed | Run after the final source and documentation edits. |

Two transient browser failures occurred during intermediate attempts. One expanded journey attempt remained on the upload pending state, while the subsequent clean journey completed the same upload, review, profile and referral path successfully. One bookmark/preferences run completed its UI and persisted-state assertions, then its teardown diagnostics recorded a Chromium `ERR_NETWORK_IO_SUSPENDED` login request; the isolated retry passed, and the final run with explicit fixture restoration passed. Neither failure produced a 5xx response. No application correction was made for these transient attempts because the latest isolated runs did not reproduce them. They remain noted as intermittent browser/environment instability rather than silently counted as passes.

The SQL inventory is:

| File | Assertions |
| --- | ---: |
| `organiser_workspace_test.sql` | 46 |
| `phase_6_1_moderation_completion_test.sql` | 27 |
| `phase_6_trust_safety_test.sql` | 60 |
| `phase_7_1_referrals_test.sql` | 60 |
| `phase_7_notifications_test.sql` | 34 |
| `phase_8_2_review_communications_test.sql` | 18 |
| `phase_8_2_review_notification_upsert_test.sql` | 4 |
| `phase_8_2_submission_notification_upsert_test.sql` | 5 |
| `phase_8_2c_notification_provider_security_test.sql` | 26 |
| `security_policies_test.sql` | 230 |
| **Total** | **510** |

The earlier 501-assertion inventory omitted two files totalling nine assertions. The source inventory now has all ten files. The current end-to-end change adds no SQL test files or schema changes.

## QA database migration ledger

A read-only ledger check against port `56322` shows 62 migrations applied through `20261228090000_telegram_preference_upsert_guard.sql`. Initially, the preserved disposable QA checkout was missing five already-applied migration files (`20261228030000` through `20261228070000`) from its local source copy. The five exact files from the current source branch were copied into that disposable QA project after validating its marker. A second ledger check showed every local and database version aligned. No SQL was executed by that copy operation and no migration was applied.

## Not run or still outstanding

- The full Playwright suite and full `qa:isolated:test` runner were not run. This existing QA database contains persistent synthetic review/referral history, and those suites assume fixtures without prior decisions. No reset was authorized. The two Phase 8.1D browser scenarios and the existing mobile bearer API test were run without reset.
- Full synthetic signup rejection/invalid/self-referral browser matrix, broad notification inbox mutations, and all independent access cases were not repeated here. The rollback-only pgTAP and REST/Storage suites cover their recorded database/API assertions, but this report does not claim every product checklist item was re-exercised in a browser.
- No Android or iOS native-runtime test was run. There is no native screenshot evidence in this report.
- No performance benchmark was run. The historical 50,000-row performance result remains in the earlier reports and was not repeated.
- No new migration was needed.

Phase 8.1D's current fresh-account journey, focused bookmark/preference synchronization, API security check and listed database/API regressions passed. The validation is still scoped. It does not establish native Android/iOS runtime behavior or complete every broad synchronization/security checklist item. Phase 8.1 remains incomplete because native Android workflow coverage, iOS Simulator validation and full-suite QA are outstanding. Phase 9 has not started.

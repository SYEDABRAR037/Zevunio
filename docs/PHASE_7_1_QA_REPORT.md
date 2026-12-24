# Phase 7.1 — Referral System and Z Points QA

## Scope and outcome

The Phase 7.1 implementation is on `feature/phase-7.1-referrals-and-z-points`. Fresh, marker-protected isolated QA completed 15/15 runner steps before final local integration. The separately marked legacy fixture was upgraded from the 50-migration Phase 7 baseline to 51 migrations without a reset; schema lint and the original 454-assertion pgTAP suite passed. On 2026-12-24, the owner-authorized migration was applied to the regular local database and the added orphan-security assertions passed in isolated QA.

The regular development database at `127.0.0.1:54322` was not reset or queried for personal data. Only privacy-preserving aggregate counts and schema metadata were checked. No student documents, photographs, paid service, hosted resource or external data upload was used.

## Implemented behaviour

- Eligible students receive a stable random `ZEV-` code. Their link uses the configured trusted origin and the existing `/signup/student?ref=` route. Students can copy the code or link and use native sharing where supported; signup visitors can edit/remove the prefilled code. Invalid or disabled codes do not block normal signup.
- Signup metadata is an untrusted hint. A database Auth trigger attributes a code only at new student account creation and does not grant a role. One referred account can have one referrer; existing accounts cannot claim referrals retroactively; self-referrals and cycles are rejected.
- Awards require current confirmed email, student role, approved/unexpired verification, reviewer-approved academic snapshots, completed mandatory profile, adult-pilot acknowledgement, eligible referrer and referred student, and no disqualifying active restriction or confirmed fraud. Pending and incomplete accounts earn no points. Bounded reconciliation handles time-based expiry without a row update.
- Version 1 awards a provisional 100 Z Points. The value is configurable by future policy version and has no cash, transfer or redemption value. Milestones only show progress.
- The private, integer, append-oriented ledger records awards, compensating fraud reversals and reasoned administrator adjustments. Database uniqueness and idempotency prevent duplicate rewards and reversals. Administrators can search/filter/page referrals, review fraud, disable or rotate codes, record adjustments, and create a future policy version. Reinstatement is not implemented.
- Students see coarse referral progress without another student's name, email, profile or verification details. Trusted attribution, milestone and reversal operations create deduplicated in-app notifications without document or account-sensitive payloads.

## Database and migration

Migration `20261220000000_referrals_and_z_points.sql` adds four RLS-enabled tables: `referral_reward_policies`, `student_referral_codes`, `student_referrals` and `z_points_ledger`. API roles have no direct table privileges. Narrow functions validate current student/admin authority, use pinned `search_path` values and lock rows for decisions. Unique constraints cover code ownership, one active code per student, one referrer per referred account, one reward per referral, one reversal per award and ledger idempotency.

On the fresh QA project, the full 51-migration chain applied successfully. On a distinct synthetic legacy project at local port 56422, the migration was applied forward-only to the existing 50-migration baseline. Its post-migration aggregate query found 10 synthetic Auth accounts, one seeded policy, zero referral codes, zero referral rows and zero ledger entries; existing accounts received no retroactive attribution or reward. The migration contains no bulk update/delete of existing account or academic data. The legacy upgrade then passed schema lint and 454/454 pgTAP assertions.

## Final validation results

| Check | Result |
| --- | ---: |
| Isolated runner steps | 15/15 passed |
| pgTAP | 454/454 passed across 6 files |
| Institution importer | 3/3 checks passed |
| REST and Storage authorization | 44/44 passed |
| Notification integration | 5/5 passed |
| Notification operation benchmark | 8 operations, 7 samples each |
| Opportunity search matrix | 52/52 passed |
| Academic catalogue | Passed: 89 courses, 14 higher-secondary streams, 301 general specialisations |
| Retention integration | 2/2 passed |
| Playwright | 46/46 passed |
| ESLint | Passed |
| Strict TypeScript | Passed; generated types include Phase 7.1 schema |
| Webpack production build | Passed |
| `npm audit` | 0 vulnerabilities reported |

The 46-test browser suite includes referral code generation and signup prefill, private student referral access, administrator-only access, clipboard feedback, filtering/URL state and responsive reflow at 375, 390, 768, 1280 and 1440 px. After the full run, the signup link received a concise invitation message with no referrer identity; the isolated webpack build, root lint/typecheck, and both referral browser tests were rerun and passed. The shared suite retains authentication, onboarding, opportunity, notification, moderation, accessibility and route regression coverage. Representative axe checks cover shared screens, not a dedicated referral-page scan. No manual screen-reader test was run.

## Opportunity benchmark context

The inherited authenticated benchmark made seven measurements per operation at each synthetic opportunity count. This is a loopback development measurement, not a production capacity guarantee.

| Synthetic opportunities | Radar p95 | Keyword p95 | Combined filters p95 | Pagination p95 | Details p95 | Saved list p95 | Dashboard bundle p95 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 182.02 ms | 152.84 ms | 121.32 ms | 121.82 ms | 45.91 ms | 3.82 ms | 101.79 ms |
| 5,000 | 173.86 ms | 168.61 ms | 127.96 ms | 145.91 ms | 55.62 ms | 9.03 ms | 155.68 ms |
| 10,000 | 192.65 ms | 581.55 ms | 138.02 ms | 183.21 ms | 47.21 ms | 3.68 ms | 219.30 ms |
| 25,000 | 275.22 ms | 673.04 ms | 161.52 ms | 241.17 ms | 45.79 ms | 3.87 ms | 447.68 ms |
| 50,000 | **449.51 ms** | 962.85 ms | 184.56 ms | 406.35 ms | 45.01 ms | 4.24 ms | 807.94 ms |

At 50,000 rows, the Opportunity Radar p95 was under the prior 500 ms engineering target in this local run. The complete 50,000-row operation set finished, and the benchmark removed its synthetic rows/bookmark afterward. No ranking, RLS or eligibility control was bypassed.

## Defects and corrections

- A reversed qualified referral retains its historical `qualified_at` timestamp. The migration check was corrected to permit that history while still requiring `reversed_at` for reversed state.
- Referral expiry could change eligibility without a table update. Added a bounded authenticated reconciliation RPC, invoked by the student page, with live account checks.
- The first added adjustment test attempted a direct authenticated ledger read. It correctly received a permission denial; the test was changed to verify idempotency through the authorized RPC and inspect persisted rows only as the test owner. The final clean database suite passed.
- A follow-up pgTAP rerun against a previously exercised fixture hit an unrelated fixed-count assertion because prior browser tests had added synthetic records. The final runner used a newly marker-verified and reseeded QA project, where all baseline checks passed.

## Evidence

Screenshots and HTML reports are local synthetic test artifacts under the ignored `.qa/phase-4.1-isolated/project/test-results/` and `playwright-report/` directories. They are intentionally excluded from Git.

- [Student referrals and share controls](/Users/syedabrarahmed/Desktop/Zevunio/.qa/phase-4.1-isolated/project/test-results/phase71-student-referrals.png)
- [Referral signup invitation](/Users/syedabrarahmed/Desktop/Zevunio/.qa/phase-4.1-isolated/project/test-results/phase71-signup-invitation.png)
- [Administrator referral controls](/Users/syedabrarahmed/Desktop/Zevunio/.qa/phase-4.1-isolated/project/test-results/phase71-admin-referrals.png)
- Full test report: `.qa/phase-4.1-isolated/project/playwright-report/index.html`
- Runner summary and measurements: `.qa/phase-4.1-isolated/qa-summary.json` and `.qa/phase-4.1-isolated/performance.json`

## Remaining limits

The 100-point reward remains provisional. No redemption, reinstatement, referral-specific rate-limit policy, production fraud operations, account-erasure/ledger retention policy, hosted scheduling, production notifications, legal/privacy approval or independent security review is implemented. The project is local-development ready, not production launch ready.

## Final owner-authorized local integration — 2026-12-24

- The owner-only recovery snapshot is outside the repository at `~/Library/Application Support/Zevunio/Recovery/phase-7.1-20261224T061242Z`. Four AES-256-GCM encrypted artifacts cover the PostgreSQL database (including Auth and Storage metadata), database globals/roles, the actual Storage volume and local configuration. The manifest hashes and owner-only modes were checked. Decryption authenticated successfully; PostgreSQL archive TOC, globals SQL, Storage archive and configuration archive were readable.
- A recovery rehearsal restored the snapshot into a separate network-disabled, no-port, tmpfs-only PostgreSQL container. All 93 aggregate table counts across `public`, `private`, `auth` and `storage` matched. The restored Storage tree matched all 32 entries. The two pre-existing orphan-sensitive foreign keys were represented as `NOT VALID` only in the temporary recovery copy. The recovery container and plaintext temporary files were removed. The live database and its unresolved orphan records were not changed by the rehearsal.
- The regular local database was confirmed at 50 migrations through `20261219040000`, with exactly `20261220000000_referrals_and_z_points.sql` pending. Its checksum matched the validated migration. Supabase CLI applied only that migration to `127.0.0.1:54322`; the final ledger is 51/51 with no pending migration.
- Before/after aggregate counts matched for all 93 pre-existing tables. The orphan-reference aggregates stayed at 44 organiser-verification references without an organisation (25 approved) and 150 student-verification references without an Auth user. No private row values, account contents, photographs, credentials or document objects were inspected or modified.
- The four referral tables have RLS enabled and no direct `anon` or `authenticated` table privileges. Version 1 is configured for 100 Z Points. Referral codes, referrals and ledger rows remain empty. No historical users were attributed or rewarded.
- Current integration checks passed database lint, local type generation, application lint, strict typecheck, webpack production build, and `npm audit` (zero vulnerabilities). The full synthetic run initially reported 14/15 steps because the new orphan fixture omitted its required submission timestamp. That fixture was corrected, and the full database test command passed 457/457 pgTAP assertions across six files plus 3/3 importer checks. The other 14 full-run checks passed, including 44 REST/Storage checks, 5 notification checks, 2 retention checks, 52 search assertions and 46 Playwright tests. The complete runner was not repeated after the targeted pgTAP fix.
- The full runner also repeated the local 50,000-opportunity benchmark. Opportunity Radar p95 measured 601.65 ms, compared with 449.51 ms in the prior run. No application or query code changed during this integration, and this loopback synthetic measurement is variable rather than a production capacity claim.
- Anonymous smoke checks of the app at `http://127.0.0.1:3000` returned 200 for `/` and `/signup/student`; `/referrals`, `/admin/referrals`, `/dashboard`, organiser dashboard and moderation routes redirected to login. Auth health returned 200 on the regular API at `127.0.0.1:54321`. No shared authenticated session was used. The notification worker was not started.
- The only shared-database writes were the authorized migration's schema and version-1 policy initialization. No reset, seed, referral attribution, reward, account mutation or owner-profile access occurred.

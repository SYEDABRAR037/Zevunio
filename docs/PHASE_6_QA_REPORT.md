# Phase 6 and 6.1 — Moderation, trust and local integration QA

**Validation date:** 2026-12-22
**Branch:** `feature/phase-6-content-moderation`
**Isolated project:** `ZevunioPhase41QA` (Supabase API `127.0.0.1:56321`, database `127.0.0.1:56322`, test app `127.0.0.1:3300`, Mailpit `127.0.0.1:56324`)
**Shared development project:** database `127.0.0.1:54322`; not reset, migrated or used for account-level testing.

## Completion status

| Workstream | Status | Result |
| --- | --- | --- |
| 6A — Moderation architecture and permissions | Passed in isolated local QA | Current moderator/administrator checks, scoped permissions, restricted workflow tables and RPC-only decisions are covered by database and API tests. Organisation membership does not confer platform moderation authority. |
| 6B — Trust and Safety workspace | Passed in isolated local QA | The role-protected overview and organisation/account oversight paths were exercised in browser tests. |
| 6C — Opportunity review queue | Passed in isolated local QA | Listing, student-submission and reviewer decision paths remain moderation-gated and conflict-checked. |
| 6D — Reports and investigations | Passed in isolated local QA | Search/filter/sort/pagination, reviewer assignment, case creation and report association were exercised. Reviewer-only fields remain private. |
| 6E — Duplicate and risk review | Passed in isolated local QA | Candidate comparisons and reviewer decisions are explicit human actions. No automatic merge, deletion or restriction occurs. |
| 6F — Restrictions and enforcement | Passed in isolated local QA | Account and organisation restrictions, lifting, current-state route gates and discovery exclusion were exercised. |
| 6G — Appeals, audit and notifications | Passed with documented limits | Decision context/history and audit views are restricted. Appeals do not automatically restore access. Audit rows are application-protected, not tamper-proof against privileged database owners. |
| 6H — Regression and security validation | Passed in clean isolated QA | The final marker-protected runner completed 13/13 steps; the exact results are below. |
| 6.1 — Local integration and reviewer capability | Passed in isolated local QA; shared integration blocked | Report management, duplicate review, appeal context and an administrator-assigned verification-reviewer capability passed tests. Shared owner-data migration is gated pending a legacy upgrade test and explicit approval for recovery and migration. |

This is local synthetic validation, not shared-development integration or production approval.

## Implemented Phase 6.1 changes

Forward-only migrations add the following:

- `20261218020000_report_management_and_duplicate_reviews.sql` adds indexed report queue filtering, safe reviewer directory/options, conflict checks and assignment history, plus an append-only human duplicate-review record. Duplicate decisions preserve both listings.
- `20261218030000_verification_reviewer_capability_and_appeal_context.sql` adds a private, explicit verification-reviewer assignment. Administrators can grant or revoke the capability for current platform moderators; it is not automatically granted to moderators. Appeal review responses include the authorized decision context and history.

The application adds or extends:

- `/admin/reports`: bounded report queue with search, reason/status/priority/reviewer/date filters, sorting, pagination, URL-backed filters and assignment. Return navigation is validated as same-origin and retains queue filters.
- `/admin/cases/[id]`: eligible reviewer assignment and case context.
- `/admin/moderation/[id]`: duplicate candidate comparison and human decision history.
- `/admin/appeals`: authorized appeal context, decision and history.
- `/admin/verifications/reviewers`: administrator-only grant/revoke for verification review.

Current database authority is rechecked by restricted RPCs and the server reviewer helper. Capability lookup failures are surfaced as access-data failures rather than being treated as an empty or unauthorized result. No service secret is exposed to browser code.

## Final clean validation

The final run followed `npm run qa:isolated:prepare`, after checking the independent marker for the dedicated disposable QA project. The command reset only database port `56322`, reapplied the complete migration chain and synthetic fixtures, then `npm run qa:isolated:test` completed **13/13 steps with zero failed steps**.

| Check | Actual result |
| --- | --- |
| Database lint | Passed; no findings. |
| pgTAP | **336/336 assertions passed** across four files. |
| Institution importer validation | **3/3 passed.** |
| REST and Storage authorization | **44/44 passed.** |
| Academic catalog | Passed: 89 required active course codes, 14 higher-secondary streams and 301 specialisations. |
| Search matrix | **52/52 exact-result assertions passed.** |
| Generated database types | Passed against local disposable Supabase; `src/types/database.types.ts` updated. |
| Retention integration | Both integration scenarios passed, including concurrent claims, confirmed Storage deletion, retry backoff and idempotent orphan cleanup. |
| ESLint | Passed. |
| Strict TypeScript | Passed. |
| Production build | Passed with the existing webpack build command. |
| Dependency audit | Passed; `npm audit` reported zero vulnerabilities. |
| Playwright | **39/39 passed** in the clean final run. The suite exercised authentication, onboarding, profile states, discovery, report submission, moderation, reviewer capability, route/access checks, responsive views and automated accessibility scans. |
| Performance | Completed at all five sizes without a timeout in the final clean run. Measurements and limits are below. |

The Playwright diagnostics assertions did not report an unexpected 5xx response or uncaught page exception in the final clean run. Axe was run on representative routes; this is not a screen-reader audit or a claim of full WCAG conformance.

## Opportunity performance observations

Measurements used the authenticated synthetic student, local loopback Supabase API, a warm-up plus seven timed requests for each operation at each size. The figures are median / p95 milliseconds. With seven samples, p95 is the maximum observation and is sensitive to local machine load.

| Synthetic opportunities | Radar | Keyword | Combined filters | Pagination | Details | Saved list | Dashboard bundle |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 165.36 / 190.25 | 146.37 / 158.72 | 115.81 / 151.98 | 123.55 / 136.75 | 44.38 / 50.79 | 4.05 / 4.45 | 101.91 / 105.36 |
| 5,000 | 188.91 / 192.56 | 173.43 / 193.41 | 128.72 / 137.42 | 147.21 / 168.85 | 42.86 / 44.92 | 3.67 / 3.81 | 152.88 / 160.86 |
| 10,000 | 219.08 / 230.81 | 208.10 / 216.63 | 153.38 / 159.34 | 187.73 / 200.49 | 42.75 / 43.70 | 3.74 / 4.12 | 216.09 / 256.63 |
| 25,000 | 256.46 / 264.10 | 261.27 / 265.89 | 164.82 / 182.83 | 230.39 / 305.35 | 41.79 / 44.87 | 3.41 / 3.52 | 447.17 / 468.18 |
| 50,000 | 546.29 / 563.75 | 1,057.36 / 1,086.54 | 261.50 / 279.14 | 324.85 / 533.62 | 44.33 / 58.39 | 3.48 / 3.57 | 810.55 / 833.21 |

At 50k, `EXPLAIN (ANALYZE, BUFFERS)` measured 74.315 ms for the representative authenticated discovery query and 356.015 ms for the recommendation RPC. These are database measurements; the table contains end-to-end API timings.

A comparable standalone run immediately before the clean suite measured 50k Radar p95 at 498.19 ms, keyword p95 at 999.43 ms, combined filters at 209.96 ms, pagination at 425.98 ms, detail at 49.07 ms, saved list at 8.43 ms and dashboard bundle at 904.21 ms. The clean-suite run therefore varied by +13.2% for Radar and +8.7% for keyword p95, among other operations. A prior performance attempt returned SQLSTATE `57014` for one authenticated pagination request at 50k; two subsequent complete performance runs did not reproduce the timeout.

The 1-second initial Radar target was met in the final run; the preferred 500 ms Radar target was not. The keyword p95 was above 1 second in the final run. This local variability is **not accepted as a performance SLO**. Additional controlled measurements and production-like profiling are required before treating the tail-latency risk as closed. No authorization, RLS, eligibility, lifecycle or result-bound checks were weakened to improve measurements.

## Defects and corrections

1. Report triage returned users to the unfiltered queue and dropped page/filter state. The server action now validates a same-origin `/admin/reports` return path and preserves normalized queue parameters; browser regression passed.
2. The verification reviewer directory needed a separate, explicit capability rather than implicitly giving identity-document access to every content moderator. The new private assignment table and current-state checks are administrator-controlled; the REST, pgTAP and browser tests passed.
3. The report assignment and duplicate-decision tests now cover conflict checks, ordinary-user denial, persisted decisions and audit records. A unique E2E report description avoids colliding with another synthetic test.
4. A rerun against previously used QA state produced synthetic fixture collisions in database/retention tests and browser failures from accumulated state. This was not treated as product success or failure. The dedicated QA project was re-prepared, and the clean full runner then passed all 13 steps.

No RLS policy or meaningful security assertion was removed or weakened.

## Evidence and local instructions

The synthetic HTML report, screenshots, traces, local credentials and performance JSON remain under the ignored path `.qa/phase-4.1-isolated/` and are not source-controlled. Representative screenshots include:

- `project/test-results/phase6-reports.png`
- `project/test-results/phase6-investigation-case.png`
- `project/test-results/phase6-cases.png`
- `project/test-results/phase6-appeals.png`
- `project/test-results/phase6-verification-reviewers.png`
- `project/test-results/phase6-moderation-queue.png`
- `project/test-results/phase6-trust-safety-mobile.png`
- `project/playwright-report/index.html`
- `performance.json`

Run the reusable QA sequence only for the disposable project:

```sh
npm run qa:isolated:start
npm run qa:isolated:prepare
npm run qa:isolated:test
npm run qa:isolated:stop
```

`prepare` is destructive only to the marker-verified QA database. Do not run `npm run db:reset` against shared database port `54322`.

## Data preservation and shared integration gate

The shared development DB was observed as applied through `20261216170000`. It has 16 original repository migrations pending: twelve Phase 5 migrations (`20261217000000` through `20261217110000`) and four Phase 6/6.1 migrations (`20261218000000` through `20261218030000`). The full ordered chain passed against an isolated legacy Phase 4 fixture. Migration `20261218040000_admin_subject_restriction_guard.sql` was added after that rehearsal found the sole-admin guard blocked an administrator from restricting a normal account. The additional migration also passed isolated database tests.

No reset, migration, data update, private profile read, credential change or media deletion was performed against the shared development DB. The regular migration ledger remains at 28 applied migrations through `20261216170000`. A marker-verified QA prepare reset only the synthetic project. The regular app at `127.0.0.1:3000` was not started because the shared schema still does not match the current application.

The owner authorized the encrypted local snapshot and original 16 forward migrations. The snapshot and a separate recovery rehearsal are complete. Applying the 16 together with the new seventeenth guard fix was blocked by automatic review because that extra migration was outside the authorization. Do not bypass the block. The legacy-upgrade evidence and backup are complete; shared integration now requires explicit owner approval for the extra migration.

## Final authorized local integration run — 2026-12-22

The final run started from `npm run qa:isolated:prepare` and completed **13/13 isolated QA steps**. It passed 336 pgTAP assertions, 3 institution importer checks, 44 REST/Storage checks, 52 exact search-matrix assertions, academic catalogue validation, retention integration, generated types, lint, strict TypeScript, webpack build, zero-vulnerability `npm audit`, 39 Playwright tests and the five-size performance suite. A separate performance repeat also passed. A prior run against accumulated QA state is retained only as historical troubleshooting evidence; the final fixture reset and complete run passed.

The final 50k synthetic measurements (loopback, one warm-up plus seven measured API calls) were: Radar median/p95 **467.83/538.62 ms**; keyword search **964.16/1,082.04 ms**; combined filters **185.10/201.40 ms**; pagination **453.86/524.78 ms**; detail **106.94/157.17 ms**; saved list **9.78/12.38 ms**; dashboard data bundle **893.28/934.95 ms**. These are local synthetic measurements, not production capacity claims. The initial 1s Radar target passed; the preferred 500ms Radar target and keyword 1s p95 target did not.

The owner-only encrypted snapshot is at the local path described in [the recovery runbook](LOCAL_DEVELOPMENT_MIGRATION_AND_RECOVERY.md), outside this repository. Authenticated decryption, tamper rejection, archive readability, aggregate row comparison for 12 representative tables and exact Storage-tree digest comparison passed in a separate network-isolated recovery rehearsal. Post-operation privacy-preserving checks confirmed the same counts in all 22 tracked shared tables and the same Storage-tree digest as before the operation. Existing shared rows include 44 `organiser_verifications` records with no matching organisation. To preserve all source rows, the temporary clone restored 103 foreign keys as `NOT VALID`; do not describe this as full validation of referential consistency. Neither the snapshot nor its key is tracked.

**Shared development integration:** blocked pending owner approval of `20261218040000_admin_subject_restriction_guard.sql`. None of the 16 original migrations have been applied to the shared DB. **Phase 7 implementation:** not started. **Public launch readiness:** not approved.

## Remaining limits and readiness

- Report/case/appeal retention periods, reviewer staffing, escalation, incident response and approved community guidelines need operational/privacy review.
- No malware scanner or production upload intake is enabled. Poster orphan cleanup, profile-photo retention, account erasure and backup deletion procedures remain outstanding.
- Audit history is protected from ordinary API users but is not cryptographically immutable from a privileged database owner.
- Under-18 consent, safety and eligibility requirements remain unresolved; the provisional adult-only pilot policy remains.
- Automated accessibility checks do not replace manual visual review or assistive-technology testing.
- Opportunity performance is variable and has not received owner acceptance as an SLO.
- Shared Phase 5/6/6.1 integration remains blocked by the missing migration chain, untested legacy upgrade and required owner approval.

**Phase 6.1 local readiness:** passed for isolated synthetic development and review.
**Shared development integration:** blocked pending the legacy upgrade test and owner-approved recovery/migration operation.
**Public launch:** not approved.
**Phase 7:** not started.

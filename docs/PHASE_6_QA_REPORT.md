# Phase 6 and 6.1 — Moderation, trust and local integration QA

**Validation date:** 2026-12-23
**Branch:** `feature/phase-6-content-moderation`
**Isolated project:** `ZevunioPhase41QA` (Supabase API `127.0.0.1:56321`, database `127.0.0.1:56322`, test app `127.0.0.1:3300`, Mailpit `127.0.0.1:56324`)
**Shared development project:** database `127.0.0.1:54322`; forward-migrated after explicit owner authorization, never reset or used for account-level testing.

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
| 6H — Regression and security validation | Functional checks passed; performance blocked | The latest clean marker-protected runner completed 12/13 steps. Its only failure was the authenticated 50k performance step, which timed out. A later focused DB run passed 344/344 pgTAP assertions. |
| 6.1 — Local integration and reviewer capability | Integrated locally; performance step remains open | All 17 pending migrations were applied forward-only to the regular local database after owner approval. The app is restored on port 3000. Synthetic database/API/browser checks passed; authenticated 50k keyword and pagination calls timed out. |

This report separates the shared local schema/app integration from synthetic stateful testing. Neither constitutes public production approval.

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

## Latest clean validation

The latest full run followed `npm run qa:isolated:prepare`, after checking the independent marker for the dedicated disposable QA project. The command reset only database port `56322`, reapplied the complete migration chain and synthetic fixtures, then `npm run qa:isolated:test` completed **12/13 steps**. The performance step failed on a PostgreSQL `57014` statement timeout at 50,000 opportunities. The 50k performance gate remains open.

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
| Performance | **Not passed:** a 50k authenticated pagination query timed out. A standalone retry timed out on keyword search at 50k. At 25k, the latest retry completed all operations; measurements are below. |

The Playwright diagnostics assertions did not report an unexpected 5xx response or uncaught page exception in the final clean run. Axe was run on representative routes; this is not a screen-reader audit or a claim of full WCAG conformance.

## Latest opportunity performance observations

Measurements used the authenticated synthetic student against the local loopback Supabase API. Each completed operation used one warm-up plus seven timed requests; with seven samples, p95 is the maximum observation and is sensitive to machine load.

At 25,000 synthetic opportunities, the latest standalone run recorded p95: Radar **369.20 ms**, keyword **770.34 ms**, combined filters **175.13 ms**, pagination **337.16 ms**, details **63.04 ms**, saved list **4.28 ms**, and dashboard bundle **467.84 ms**. At 50,000, the full run timed out on authenticated pagination and the standalone retry timed out on authenticated keyword search (`57014`). There is no valid current 50k median/p95 result. Previous completed 50k runs are historical and are not accepted as closing this current timeout.

No authorization, RLS, eligibility, lifecycle or result-bound checks were weakened to improve measurements. The preferred 500 ms Radar target and stable tail behavior remain unresolved; local loopback timings are not a production SLO.

## Defects and corrections

1. Report triage returned users to the unfiltered queue and dropped page/filter state. The server action now validates a same-origin `/admin/reports` return path and preserves normalized queue parameters; browser regression passed.
2. The verification reviewer directory needed a separate, explicit capability rather than implicitly giving identity-document access to every content moderator. The new private assignment table and current-state checks are administrator-controlled; the REST, pgTAP and browser tests passed.
3. The report assignment and duplicate-decision tests now cover conflict checks, ordinary-user denial, persisted decisions and audit records. A unique E2E report description avoids colliding with another synthetic test.
4. A rerun against previously used QA state produced synthetic fixture collisions in database/retention tests and browser failures from accumulated state. This was not treated as product success or failure. The dedicated QA project was re-prepared; the latest full runner passed 12/13 steps, with only the 50k performance step timing out.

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

## Final authorized local integration run — 2026-12-23

The encrypted recovery snapshot and rehearsal were rechecked. Supabase CLI confirmed the regular local target as `127.0.0.1:54322`; all 17 missing migrations applied in order and the final ledger is 45 migrations through `20261218040000`. Aggregate counts across all 22 tracked tables match their pre-migration values. All four Storage buckets remain private, and the live Storage content tree matches the encrypted snapshot. The regular app is running at `http://127.0.0.1:3000` with its API configured for `http://127.0.0.1:54321`. Anonymous route smoke checks passed; authenticated shared-account testing was intentionally skipped.

After a clean QA-only prepare, the full isolated runner completed **12/13** steps: 336/336 pgTAP, 3/3 importer checks, 44/44 REST/Storage checks, 52/52 search assertions, catalogue validation, retention, type generation, lint, strict TypeScript, webpack build, zero-vulnerability `npm audit`, and 39/39 Playwright tests passed. The only failed step was the 50,000-opportunity performance run, which hit PostgreSQL `57014` statement timeout on authenticated pagination. A standalone retry also timed out at 50,000 on authenticated keyword search. A later focused pgTAP run, after adding eight sole-administrator regression assertions, passed **344/344**.

On the latest standalone performance attempt, all measured operations completed through 25,000 opportunities (one warm-up plus seven measured API calls): Radar p95 **369.20 ms**, keyword **770.34 ms**, combined filters **175.13 ms**, pagination **337.16 ms**, detail **63.04 ms**, saved list **4.28 ms**, and dashboard bundle **467.84 ms**. The run timed out on keyword search at the 50,000 scale. This remains an unresolved local-scale performance issue; earlier 50k measurements are historical and not accepted as a current result. No production SLO is established.

The owner-only encrypted snapshot remains outside this repository. Authenticated decryption, tamper rejection and archive readability passed. Existing shared rows include 44 `organiser_verifications` records with no matching organisation. Their exact origin is not established; the FK catalog says validated and its triggers are enabled, yet aggregate joins still find 44 orphans. Twenty-five rows have approved status and pass the verification helper, but none has a matching organisation membership or opportunity. Preserve them for separate review; do not modify them in this integration.

**Shared development integration:** complete; 0 migrations remain pending. **Phase 7 implementation:** not started. **Local Phase 7 readiness:** core environment is restored, with a 50k search performance limitation to resolve or explicitly accept before scaling work. **Public launch readiness:** not approved.

## Remaining limits and readiness

- Report/case/appeal retention periods, reviewer staffing, escalation, incident response and approved community guidelines need operational/privacy review.
- No malware scanner or production upload intake is enabled. Poster orphan cleanup, profile-photo retention, account erasure and backup deletion procedures remain outstanding.
- Audit history is protected from ordinary API users but is not cryptographically immutable from a privileged database owner.
- Under-18 consent, safety and eligibility requirements remain unresolved; the provisional adult-only pilot policy remains.
- Automated accessibility checks do not replace manual visual review or assistive-technology testing.
- Authenticated opportunity search can time out at 50,000 synthetic rows. Performance remains variable and has not received owner acceptance as an SLO.
- The 44 orphan organiser-verification references remain a non-destructive data-quality issue; the apparent mismatch with the validated FK catalog needs a separate investigation.

**Phase 6.1 local readiness:** shared database integrated and app restored; performance limitation remains open.
**Shared development integration:** complete and forward-only; no reset performed.
**Public launch:** not approved.
**Phase 7:** not started.

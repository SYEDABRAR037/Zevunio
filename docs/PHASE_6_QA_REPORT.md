# Phase 6 — Content moderation, trust and safety QA report

**Validation date:** 2026-12-22
**Branch:** `feature/phase-6-content-moderation`
**Base commit:** `cef0d1a5092ece6610bcf40c520ed162e6b64046`
**Isolated QA project:** `ZevunioPhase41QA` (API `127.0.0.1:56321`, database `127.0.0.1:56322`, app `127.0.0.1:3300`)
**Shared development project:** database port `54322`; not reset or changed during Phase 6 validation.

## Completion summary

| Sub-phase | Status | Evidence and limits |
| --- | --- | --- |
| 6A — Moderation architecture and permissions | Passed locally | Forward-only schema, current role checks, restricted tables/RPCs, self-review/conflict checks, RLS/grants and cross-account REST/pgTAP coverage. Existing platform roles remain moderator and administrator; a distinct verification-reviewer role is unresolved. |
| 6B — Trust and Safety dashboard | Passed locally | `/admin` overview is exercised by the synthetic moderator and administrator browser journeys. |
| 6C — Unified content review queue | Passed with limitation | `/admin/moderation` and listing review details work. Submission/revision workflows are retained. Search/filter/pagination breadth and a dedicated reviewer assignment picker are incomplete. |
| 6D — Reports and investigations | Passed with limitation | `/admin/reports`, report triage, case creation, association and internal notes are exercised. Full search, category/priority/status/reviewer/date filters and pagination are incomplete; triage data is bounded. |
| 6E — Duplicate and suspicious listing detection | Passed with limitation | Similar-listing candidates and deterministic risk signals are displayed as human-review aids. They do not make decisions or remove content. Side-by-side adjudication and a richer review/feedback workflow are incomplete. |
| 6F — Organisation and account restrictions | Passed locally | Organisation/account restriction, active enforcement, separate lifting and current-state route/API gates are exercised. |
| 6G — Appeals, audit and notifications | Passed with limitation | Appeal submission/decision, restricted audit display and trusted notification behavior are covered. Full appeal history/evidence UX and operational retention policy are incomplete. Audit records are not cryptographically immutable against privileged database owners. |
| 6H — Automated QA and regression | Passed in isolated environment | Isolated runner completed 13/13 steps; details below. This validates local synthetic behavior, not production operations or the shared application/database. |

Phase 6 core workflows are implemented and the isolated regression suite is green. The limitations above remain product/operations work; this report does not claim every detailed UI requirement or production launch gate is complete.

## Architecture and permission model

Migration `20261218000000_content_moderation_trust_safety.sql` adds a moderation state separate from event lifecycle, report triage and safe reporter-visible updates, and restricted records for platform restrictions, cases, case/report associations, case notes, moderation decisions and appeals. The schema uses current `moderator`/`administrator` roles for platform authority. Organisation membership is not a platform role. Sensitive tables have RLS and ordinary API access revoked; narrow RPCs re-check permissions. Security-definer routines use a fixed empty search path and qualified references.

Current restrictions are evaluated at request time in server access helpers and database paths. Suspended/withdrawn opportunities are excluded from student discovery and related reads. Review decisions are transactional and row locked; conflicting/stale decisions fail instead of creating a second publication. Reports, duplicate candidates and risk signals never automatically establish misconduct or remove content. Reporter-facing updates are separate from confidential notes, and the report queue does not disclose reporter identity.

The new `20261218010000_opportunity_search_page_sort_optimization.sql` migration preserves filters, counts, stable ordering and bounded pagination while removing the redundant full-result window sort in keyword search.

## Validation results

The final `npm run qa:isolated:test` run completed **13/13 runner steps**, with **zero failed steps**:

| Check | Actual result |
| --- | --- |
| `npm run db:lint` | Passed; no database lint findings. |
| `npm run db:test` | Passed: **309/309 pgTAP assertions** and **3/3 institution importer validation checks**. |
| `npm run db:test:api` | Passed: **44/44 REST and Storage checks**. |
| Academic catalog | Passed: **89** required active course codes, **14** higher-secondary streams, **301** general specialisations; **54** courses require a specialisation. |
| Search matrix | Passed: **52/52** deterministic expected-result assertions, including pagination, invalid parameters and hidden lifecycle states. |
| `npm run db:types` | Passed against the isolated local database; generated source types were synchronized. |
| Retention integration | Passed: both integration checks, in the isolated environment only. |
| `npm run lint` | Passed in the isolated full runner. |
| `npm run typecheck` | Passed in the isolated full runner. |
| `npm run build` | Passed with the existing `next build --webpack` configuration. |
| `npm audit` | Passed in the isolated runner: **zero reported vulnerabilities**. A separate root audit attempt could not reach `registry.npmjs.org` because DNS/network access returned `ENOTFOUND`; the isolated audit used the copied lockfile/dependencies. |
| Playwright | **35/35 passed** in the final full suite. Tests use isolated synthetic accounts. |
| Browser diagnostics | No uncaught JavaScript page errors and no unexpected HTTP 5xx responses in the final suite. |

The full suite also includes the Phase 6 moderator/admin route and workflow tests, report privacy/triage, investigation case creation, organisation restrictions, appeals, audit access, and ordinary-student denial. Screenshots and the HTML report remain local and ignored by Git.

## Performance and search optimization

Measurements below are from the final isolated loopback run, after warm-up, with seven timed requests per operation and scale. Values are milliseconds, median / p95. p95 is sensitive to a single outlier at this sample size; these synthetic local results are not a production capacity forecast.

| Synthetic opportunities | Radar | Keyword search | Combined filters | Pagination | Details | Saved list | Dashboard bundle |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 162.69 / 170.73 | 146.83 / 159.12 | 111.98 / 117.40 | 123.27 / 128.47 | 45.34 / 47.35 | 4.22 / 4.42 | 101.47 / 104.25 |
| 5,000 | 168.75 / 176.46 | 167.82 / 179.42 | 127.50 / 138.52 | 144.86 / 171.93 | 43.42 / 46.76 | 4.42 / 5.21 | 150.28 / 173.69 |
| 10,000 | 206.63 / 217.78 | 202.90 / 209.34 | 151.66 / 156.48 | 179.98 / 182.50 | 44.07 / 59.74 | 3.58 / 4.25 | 218.98 / 276.36 |
| 25,000 | 253.03 / 283.78 | 265.30 / 755.88 | 175.61 / 188.49 | 302.86 / 309.97 | 42.61 / 45.33 | 3.44 / 4.08 | 452.70 / 494.77 |
| 50,000 | 553.43 / 577.06 | 1,023.37 / 1,038.37 | 169.55 / 171.29 | 296.04 / 302.13 | 42.79 / 47.76 | 3.78 / 5.99 | 807.41 / 855.59 |

At 50,000 rows, the discovery query's `EXPLAIN (ANALYZE, BUFFERS)` execution was **73.816 ms**, and the recommendation RPC was **345.865 ms**. Radar p95 was **577.06 ms**, 15.7% higher than the prior reported Phase 5 measurement of 498.69 ms. Keyword p95 was **1,038.37 ms**, 46.2% higher than the prior reported Phase 5 measurement of 710.16 ms and 8.3% higher than the earlier Phase 6 run of 958.51 ms. The migration removes the redundant full-result window sort, but the measured end-to-end figures remain variable and do not demonstrate an improvement over the immediately preceding measurements. The final run did not time out. At 25k, keyword p95 was 755.88 ms. The 500 ms preferred Radar target is not met at 50k; the 1 s initial Radar target is met in this latest run, while keyword search slightly exceeds 1 s. More samples, controlled resource conditions and query telemetry are needed before treating these as service-level performance.

## Defects found and fixed

1. The first responsive route audit repeatedly navigated between destinations while changing viewport, causing a timing race. It now loads each role/route once and adjusts viewport dimensions without repeating navigation; the focused test and final suite passed.
2. The admin student profile state test performed a second moderator/admin server-action login and could stall in the first full run. The profile-state cases were combined under one admin login. The final 35-test suite passed.
3. Broad keyword search could intermittently hit a 50k-row statement timeout due to a redundant full-result window sort. The forward-only page-sort migration removes that work while preserving stable ordering and totals. Final 50k keyword p95 was 958.51 ms with no timeout in the final run; variability remains.
4. Visual review found white Phase 6 action labels used with an undefined `bg-brand-midnight` token. The buttons now use the configured `bg-brand-ink` token, and the browser suite asserts the computed background and text colors. The updated dashboard screenshot confirms the dark button and white label.
5. REST/Storage coverage was expanded for moderation RPC-only paths and protected report fields. Retention test errors now include redacted stage labels without exposing sensitive values.

No RLS policy, meaningful assertion, or verification/profile gate was weakened to achieve a pass.

## Screenshots and reports

All paths below are under ignored `.qa/phase-4.1-isolated/project/` and are synthetic QA artifacts, not source-controlled assets:

- HTML report: `playwright-report/index.html`
- Trust and Safety dashboard: `test-results/phase6-trust-safety-desktop.png` and `phase6-trust-safety-mobile.png`
- Moderation queue/review: `test-results/phase6-moderation-queue.png`, `phase6-opportunity-review.png`
- Reports and investigation: `test-results/phase6-reports.png`, `phase6-investigation-case.png`, `phase6-cases.png`
- Organisation oversight/enforcement: `test-results/phase6-organisations.png`, `phase6-organisation-detail.png`, `phase6-organisation-restriction.png`
- Appeals and audit: `test-results/phase6-appeals.png`, `phase6-audit.png`
- Performance data: `.qa/phase-4.1-isolated/performance.json`

No credentials, test passwords, personal data, identity evidence, private photos, browser traces or reports are staged.

## Data preservation and local environment status

The isolated QA project was the only environment used for destructive preparation and stateful validation. The shared development DB at port `54322` was not reset or modified, and the owner's account, verification, profile and media were not opened or changed.

The shared local database is behind the source migration chain: `20261217000000` through `20261217110000` (Phase 5) and `20261218000000` / `20261218010000` (Phase 6) are missing. Since the prerequisite Phase 5 migrations are absent and owner data is present, this work did **not** apply the Phase 6 migrations to that shared database. It must be reconciled with a backup and reviewed forward migration plan before anyone uses the Phase 6 code against that database. The app at `127.0.0.1:3000` was not running at final check; a refused connection was observed. The synthetic isolated app at `127.0.0.1:3300` is the validated runtime when its QA stack is running.

## Partial scope and production blockers

- Report queue search plus category, priority, status, reviewer and date filters/pagination are not complete.
- Reviewer assignment is a UUID field rather than a validated user picker with a polished assignment/release workflow.
- Similar-listing candidates are heuristic signals; there is no full side-by-side adjudication or safe merge interface.
- Full appeal history/evidence presentation and operational reviewer escalation workflows remain incomplete.
- Verification reviewer permissions are not split into a dedicated platform role; current authority is moderator/administrator and should be reviewed before production.
- Community guidelines remain draft. Report/case/appeal retention windows, incident/escalation runbooks and reviewer staffing are unresolved.
- No malware scanner is integrated. Production uploads, poster orphan cleanup, profile-photo retention, account erasure, backup deletion semantics, abuse monitoring/rate limits and hosted worker scheduling need operational/privacy review.
- Audit records are restricted but not tamper-proof against privileged database owners.
- Under-18 consent, safety, privacy and eligibility policy remains unresolved; the adult-only pilot restriction remains in place.
- Automated browser accessibility checks are not a screen-reader or full WCAG audit. No assistive-technology session was performed.
- No public deployment, paid services, production email, production database, real identity document, or real student photograph was used.

## Phase 7 readiness assessment

The local codebase is ready to begin Phase 7 planning and implementation after the owner accepts the Phase 6 partials and reconciles the shared database migration chain. It is **not** a public production launch approval. Preserve Phase 7 notifications/reminders, Phase 7.1 referrals, Phase 8 mobile, Phase 9 launch, Phase 10 collaboration and Phase 11 networking as roadmap-only work until separately authorized.

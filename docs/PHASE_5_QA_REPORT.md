# Phase 5 organiser workspace QA report

**Assessment date:** 2026-12-21
**Branch:** `feature/phase-5-organiser-publishing`
**Environment:** marker-protected local project `ZevunioPhase41QA` (API 56321, database 56322, application 3300)
**Overall:** local Phase 5 implementation and automated regression suite passed. This is not production launch approval.

## Data safety and environment

The full runner checked the independent disposable-environment marker and used only the `ZevunioPhase41QA` project. Its reset/seed preparation did not target the shared development database at port 54322. The existing application was not used to sign into or modify the product owner's account. Test users, opportunities, public institution reference data, test environment files, browser artifacts and performance fixtures remain under ignored `.qa/phase-4.1-isolated/`.

The local Supabase services were available and the complete migration chain applied in the isolated project. Local QA uses synthetic identities and synthetic opportunity content. No real student document, profile photo or external event registration was used.

## Phase 5A–5H status

| Subphase | Status | Evidence and remaining scope |
| --- | --- | --- |
| 5A Organisation onboarding and permissions | **Passed** | Browser coverage confirmed email confirmation and supported organisation types. Database/API checks cover current membership scopes, role boundaries, and organisation-specific access. Public registration still grants no platform organiser/moderator/admin role. |
| 5B Organisation workspace and dashboard | **Passed** | Synthetic verified owner loaded scoped summary and dashboard at desktop/mobile sizes. Summary exposes bounded aggregates only, not student identities or per-user activity. |
| 5C Team invitations | **Passed with scope limits** | Owner created an invitation and local Mailpit received it. Invitation state and organisation scope are covered by database/API policies. The browser run did not exhaustively exercise every expiry, replay and last-owner scenario; those remain covered only where present in existing automated assertions and should receive additional dedicated coverage before production. |
| 5D Opportunity authoring and drafts | **Passed** | Six-step form, save/reopen, private poster selection/preview, failed `.invalid` URL recovery and valid resubmission were exercised. Posters use the existing server-mediated private upload. Rich category-specific forms, FAQ/rules and a pixel-exact student preview remain future product work. |
| 5E Eligibility and listing lifecycle | **Passed for implemented criteria** | Supported multi-value eligibility, restricted-to-unrestricted draft transition, review submission and post-approval student visibility passed. Reviewer-approved student academic snapshots remain authoritative. Not every schema criterion or arbitrary custom rule has a UI control. |
| 5F Independent publication review and revisions | **Passed for tested path** | Reviewer queue approved a pending listing and student discovery showed the approved record. Review operations are row-locked and exclude members of the submitting organisation. Full Phase 6 moderation/report triage and exhaustive revision conflict UX are out of scope. |
| 5G Analytics and privacy | **Passed** | REST/Storage and pgTAP cover organisation scoping, bounded aggregate output, receipt privacy/idempotency and no student-level activity exposure. Counts represent views/interactions, not registration or conversion. |
| 5H Regression, accessibility and performance | **Passed locally** | Full isolated runner passed all 13 commands. Browser suite passed 33/33. Automated axe coverage comes from the retained Phase 4.2 suite; it is not a complete WCAG assessment and no assistive-technology session was performed. Performance measurements are loopback-only synthetic results below. |

## Final automated results

`npm run qa:isolated:test` completed with **13/13 runner steps passed**:

| Command/check | Result |
| --- | --- |
| `npm run db:lint` | Passed. |
| `npm run db:test` | Passed, **257/257 pgTAP assertions** across the security and organiser suites. |
| Institution importer validation | **3/3 checks passed**, run through the database test script. |
| `npm run db:test:api` | Passed, **44/44 REST and Storage checks**. |
| `npm run qa:isolated:academic-catalog` | Passed: 89 required active course codes, 14 higher-secondary streams, 301 specialisations, and 54 courses requiring specialisations. |
| `npm run qa:isolated:search-matrix` | Passed, **52 assertions** against deterministic filter results. |
| `npm run db:types` | Passed against the isolated local database; root generated types match. |
| `npm run db:test:retention` | Passed, **2 integration checks** in the isolated project. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed with `next build --webpack`. |
| `npm audit` | Passed, **0 vulnerabilities** reported. |
| Playwright browser suite | Passed, **33/33 tests**. |
| Authenticated performance suite | Passed, 7 samples per operation at each of five dataset sizes. |

Test counts above describe the final run. An earlier browser run exposed slow broad route/axe checks and two stale state failures; the wait strategy was corrected and the organiser form retry and SQL lifecycle/notification issues were fixed. The final isolated runner completed cleanly after those changes.

## Database changes and security fixes

Phase 5 migrations are forward-only from `20261217000000_organiser_workspace.sql` through `20261217110000_organiser_submission_notifications.sql`. The final migrations:

- Clear draft eligibility groups and typed criteria before changing to unrestricted, respecting the existing opportunity guard trigger.
- Keep the legacy boolean direct-publish RPC revoked from `PUBLIC`, `anon` and `authenticated`; publication remains reviewer-mediated.
- Upsert a unique account/opportunity decision notification when a submission is approved, rejected or resubmitted, preventing retry duplicates.

Browser coverage caught an authoring retry defect: error recovery built `FormData` without the clicked submitter and then cleared the submit button's intent, so a retry could save a draft instead of submitting it. Recovery now preserves submit buttons and the regression verifies the publish intent remains present. No RLS, reviewer, verification, profile-completion or eligibility control was weakened.

## Phase 5 browser evidence

Synthetic screenshots are available locally under `.qa/phase-4.1-isolated/project/test-results/` and are intentionally ignored by Git:

- `phase5-organiser-dashboard-desktop.png`
- `phase5-organiser-dashboard-mobile-375.png`
- `phase5-team-invitation.png`
- `phase5-opportunity-draft-form.png`
- `phase5-opportunity-eligibility.png`
- `phase5-opportunity-poster-preview.png`
- `phase5-opportunity-poster-saved.png`
- `phase5-publication-review.png`
- `phase5-published-opportunity-student-view.png`

The isolated project retains its generated Playwright HTML report and traces locally. Do not publish these artifacts or place them in Git; local credentials and user data must not appear in screenshots.

## Performance measurements

The runner generated `.qa/phase-4.1-isolated/performance.json`. Each row below is from seven measured authenticated requests in the local loopback environment. Values are milliseconds. These are synthetic development measurements, not production capacity estimates.

| Opportunities | Radar median / p95 | Keyword search median / p95 | Combined filters p95 | Pagination p95 | Details p95 | Saved p95 | Dashboard bundle p95 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 109.24 / 123.64 | 75.30 / 91.56 | 59.49 | 67.50 | 35.79 | 4.09 | 89.17 |
| 5,000 | 105.69 / 125.16 | 92.91 / 110.19 | 85.91 | 94.70 | 36.03 | 4.08 | 138.19 |
| 10,000 | 126.73 / 131.02 | 214.57 / 224.58 | 64.59 | 108.22 | 34.75 | 3.36 | 202.97 |
| 25,000 | 265.95 / 273.17 | 357.86 / 362.53 | 71.94 | 216.65 | 38.24 | 3.80 | 463.26 |
| 50,000 | 474.34 / **498.69** | 662.58 / 710.16 | 117.93 | 430.95 | 32.70 | 3.46 | 836.61 |

At 50,000 opportunities, PostgreSQL `EXPLAIN ANALYZE` for the recommendation RPC reported 377.449 ms execution time, while the bounded discovery query reported 66.126 ms. The plan reported zero shared read blocks for that warmed sample. The current Radar p95 is below the proposed one-second target and near the preferred 500 ms target in this environment. The dashboard bundle p95 is 836.61 ms. Keyword search and pagination grow with catalogue size and remain the measured scaling hotspots. No percentage improvement is claimed because the former 3.39-second measurement was not rerun under demonstrably equivalent conditions.

## Remaining limitations and launch requirements

- The reviewer surface is a minimal organiser publication queue, not the full Phase 6 report-triage, appeals or moderation console.
- The authoring form covers supported structured criteria, not every possible criterion combination or arbitrary custom rules. Category-specific stipend/scholarship fields, FAQs/rules and richer student preview remain unimplemented.
- Poster storage has no integrated malware scanner or orphan-upload cleanup worker. Production poster intake is not enabled.
- Analytics aggregates are not registrations or conversions. Receipt cleanup has no hosted schedule.
- No screen-reader/manual assistive-technology validation or external security review was performed.
- Under-18 policy, identity-document privacy, profile-photo and poster retention, account erasure, backup deletion, production email, abuse controls, monitoring, incident response and recovery remain production/privacy work.

**Local Phase 5 validation:** passed.
**Phase 6:** not started.
**Public production readiness:** not established.

# Testing and validation

## Current acceptance checkpoint — workflow #32

Workflow [#32](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53333141190) passed at `3aebc3d47dfd2795e2a4893499632727104eb6a2`: 24/24 groups, 866/866 database assertions (95/95 privacy lifecycle), 68/68 Playwright, 46/46 REST and Storage, 5/5 notification integration, 78 migrations, and encrypted database plus Storage backup/restore. This supersedes prior hosted checkpoints for its exact commit only.

After #32, focused source validation passed 52/52 tests: production maintenance worker 4, administrator MFA assurance 2, production config 7, master privacy lifecycle 20, document quarantine 8, and production-security/ClamAV 11. ClamAV's three loopback mocks required the previously approved loopback-only permission. Type generation/strict TypeScript, ESLint, and webpack production build passed. Compose config passed using synthetic placeholder values. No hosted workflow or database/Storage runtime was run on this source delta. Full account erasure remains unaccepted and production-disabled.

## Historical hosted checkpoint — workflow #23

GitHub Actions workflow [#23](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53236007377) completed successfully on `feature/phase-9d-campus-ambassador` at commit `5964c96526d7d079afbe0c0b548756369d59de9a`. The run is independently verified through GitHub’s run and job APIs and sanitized logs. It passed **22/22 check groups**, **821/821 pgTAP assertions**, **68/68 Playwright tests**, **46/46 REST and Storage checks**, and **5/5 notification checks**. Database lint, migration inventory validation, strict TypeScript, production build, dependency audit, catalog metadata capture, retention, search, and academic catalog checks passed. The Phase 9E.1 privacy SQL file passed 50/50 assertions. No SQL assertions were failed or unexecuted.

The separately accepted hosted Android baseline remains workflow [#18](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53169564043), 7/7 scenarios at `66a173f3fc1f09f3166478681b333ac27836c060`. Workflow #23 did not replace or expand that native scope.

Workflow #23 validates only synthetic hosted QA at its exact commit. It does not establish production key custody, scheduled workers, complete account erasure, a deployed malware scanner, backup restoration, legal approval, or public-launch readiness. All production provider and privacy execution gates remain disabled. Historical checkpoints below are retained as history and are superseded by this section where their status differs.

The source after #23 now includes `20270102020000_phase_9e1_erasure_checkpoint_guards.sql` and `20270102030000_phase_9e1_erasure_tombstone_order.sql`, with 75 migrations, 15 SQL files and 836 planned pgTAP assertions. This source delta is not database-runtime accepted. Stateless results and the exact dedicated workflow to validate it are recorded in `PHASE_9_FINAL_ACCEPTANCE_REPORT.md`.


## Commands

```sh
npm run db:start
npm run db:reset       # destructive to the disposable local database only
npm run db:lint
npm run db:test
npm run db:test:api
npm run db:types
npm run lint
npm run typecheck
npm run build
npm run test:e2e
npm audit
```

Before `db:reset`, confirm `npx supabase status` reports the local target at `127.0.0.1:54322`. The project has no linked hosted Supabase project. Browser tests require Docker, local Supabase, local Mailpit and Playwright Chromium (`npx playwright install chromium`).

## Phase 3A results

Validated locally on 2026-12-15:

| Check | Result |
| --- | --- |
| Fresh `npm run db:reset` | Passed. Applied the foundation and auth display-name migrations and fictional seed to local Postgres. |
| `npm run db:lint` | Passed. No `public` or `private` schema errors. |
| `npm run db:test` | Passed. 45 pgTAP assertions. |
| `npm run db:test:api` | Passed. 10 REST and Storage access checks. |
| `npm run db:types` | Passed against local `public`; no generated type diff because Phase 3A added no public table, column or RPC. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed using the preserved `next build --webpack` command. |
| `npm run test:e2e` | Passed. Four Playwright browser tests, including confirmation/recovery through local Mailpit. |
| `npm audit` | Passed. Zero known vulnerabilities at audit time. |

The browser tests verify the responsive public navigation, illustrative-only public preview, signup and confirmation, user profile display name, baseline role assignment, login, protected-route redirect, open-redirect rejection, password recovery, generic resend feedback, and the absence of organiser-role escalation. Synthetic user rows are cleaned from the local Auth API. The landing capture is an ignored artifact under `test-results/phase3a-*.png`.

## Phase 3B results

Validated locally on 2026-12-15 after a fresh reset of the disposable database at `127.0.0.1:54322`:

| Check | Result |
| --- | --- |
| `npm run db:reset` | Passed. Applied the foundation, Auth display-name and onboarding migrations; loaded fictional seed data on the local stack. |
| `npm run db:lint` | Passed. No schema errors in `public` or `private`. |
| `npm run db:test` | Passed. 64 pgTAP assertions, including all original Phase 2.1 checks plus onboarding, request privacy/rate limits, organiser ownership, no role escalation, audit redaction and re-verification feed gating. |
| `npm run db:test:api` | Passed. 10 local REST/Storage authorization checks; synthetic PDF is deleted after the test. |
| `npm run db:types` | Passed. Types generated from the local `public` schema and used by both typed Supabase clients and onboarding routes/actions. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed with the existing `next build --webpack` configuration. |
| `npm run test:e2e` | Passed. Four Playwright tests: responsive public navigation; signup, email confirmation, student onboarding, college request, status, login and recovery; organiser onboarding without role escalation; generic resend response. |
| `npm audit` | Passed. Zero known vulnerabilities in the audited lockfile. |
| `npm run db:bootstrap:test-users` | Passed locally. Verified synthetic account sign-in and wrote generated credentials to the ignored mode-0600 file. |

The E2E suite writes ignored screenshots to `test-results/phase3b-student-onboarding.png`, `test-results/phase3b-student-dashboard.png` and `test-results/phase3b-organiser-dashboard.png`. No identity documents or non-synthetic personal data were used.

## Phase 3C–3D results

Validated against the disposable local Supabase stack on 2026-12-15. The current outcomes below supersede the historical Phase 3A/3B assertion totals above.

| Check | Result |
| --- | --- |
| `npm run db:reset` | Passed. Ordered migrations and fictional fixtures applied to local Postgres only. |
| `npm run db:lint` | Passed. No errors in the application `public` or restricted `private` schema. |
| `npm run db:test` | Passed. 84 pgTAP assertions, including verification lifecycle, server-only upload reservations, reviewer authorization, private cleanup queue, cleanup leases and lifecycle coordination. |
| `npm run db:test:api` | Passed. 12 direct local REST and Storage checks, including direct identity-document write/read/sign/delete denial, cross-account denial, anonymous denial and synthetic object cleanup. |
| `npm run db:test:retention` | Passed. Synthetic Storage removal, post-delete absence confirmation, stale reservation cleanup, retry/backoff, idempotency and concurrent worker claims were exercised. The test now drains due work from earlier local runs before creating its isolated synthetic jobs, so repeat runs do not accidentally claim stale jobs. |
| `npm run db:types` | Passed against the local database; generated types include Phase 3C/3D columns and restricted maintenance RPC signatures. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed with the existing `next build --webpack` configuration. |
| `npm run test:e2e` | Passed. Five Playwright tests covering responsive public navigation, student auth/onboarding/upload/review/access gating, organiser onboarding/evidence/review, unauthorized reviewer-queue access and resend confirmation. |
| `npm audit` | Passed. Zero known vulnerabilities in the audited dependency tree at run time. |

The screenshot `test-results/phase3c-review-queue.png` is a local ignored artifact from the synthetic reviewer workflow. The local worker and evidence endpoints are disabled outside local development. No real identity documents or personal student data were used.

## Phase 3.1 results

Validated locally on 2026-12-15. The reset target was the disposable Supabase database at `127.0.0.1:54322`. All reference data and account fixtures were synthetic or source-linked public institution metadata. No hosted project or production credentials were used.

| Check | Result |
| --- | --- |
| `npm run db:reset` | Passed. Applied all six ordered migrations and loaded synthetic seed data on the local database. |
| `npm run db:lint` | Passed. No public/private schema lint errors. |
| `npm run db:test` | Passed. 109/109 pgTAP assertions, plus importer tests for duplicate rejection and repeat-import idempotency. |
| `npm run db:test:api` | Passed. 16 REST/Storage authorization checks, including unverified name, alias and location search and direct private-document access denials. |
| `npm run db:test:retention` | Passed. Expiry scheduling, stale-reservation handling, three concurrent claims, confirmed Storage deletion, retry backoff and orphan cleanup. |
| `npm run db:types` | Passed against local `127.0.0.1:54322`. The Supabase CLI printed a generated-format notice; the repository normalization script completed and types compile. |
| `npm run test:e2e` | Passed. Eight Playwright tests, including student and organiser confirmation links through Mailpit, onboarding progress, Army Institute of Technology search by name/alias/location, programme request moderation and anonymous/cross-origin API denial. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed with the preserved `next build --webpack` configuration. |
| `npm audit` | Passed. Zero known vulnerabilities at audit time. |

The first pgTAP attempt after browser runs found a duplicate fixed synthetic Storage object from prior local test state and ran no assertions. No policy or test was removed. A reset of only `127.0.0.1:54322` cleared that local fixture, after which the complete database suite passed. The eight-test browser run passed after that reset.

Ignored screenshot artifacts are available under `test-results/phase3.1-student-check-email.png`, `phase3.1-organiser-check-email.png`, `phase3.1-college-search-army-institute.png` and `phase3.1-programme-request.png`. The institution importer reported two source records in Maharashtra, not nationwide coverage. Redistribution is still flagged for permission review.

## Phase 3.2 results

Validated locally on 2026-12-15. Supabase reset targeted only the disposable database at `127.0.0.1:54322`. The synthetic seed, two curated reference records and 26,281-row CC0 Wikidata snapshot were loaded. No hosted project, paid service, real student account or identity document was used.

| Check | Result |
| --- | --- |
| `npm run db:reset` | Passed. Applied the ordered migrations through `20261215060000_academic_levels_and_student_claims.sql` and loaded the fictional seed locally. |
| Institution imports | Passed. Two curated records and 26,281 Wikidata records imported. Re-import updated the same source IDs without duplicate rows. |
| `npm run db:lint` | Passed. No errors in the `public` or restricted `private` schema. |
| `npm run db:test` | Passed. 127/127 pgTAP assertions. The directory importer tests also passed duplicate rejection, idempotency, CC0 metadata, 35-region reporting and alias provenance checks. |
| `npm run db:test:api` | Passed. 16/16 local REST/Storage checks, including unverified directory search, cross-account denials, direct identity-object access denials and cleanup of the synthetic object. |
| `npm run db:test:retention` | Passed. Expiry invocation, stale reservation scheduling, concurrent claims, confirmed Storage deletion, retry/backoff and idempotent orphan cleanup. |
| `npm run db:types` | Passed from the local database. The Supabase CLI emitted its existing format advisory; the repository normalization step completed. |
| `npm run test:e2e` | Passed. Eight Playwright tests, including registration confirmation, custom higher-secondary onboarding, directory search, saved draft recovery, programme selection, reviewer access and organiser registration. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed using the preserved `next build --webpack` configuration. |
| `npm audit` | Passed. Zero known vulnerabilities at audit time. |

The local catalog contains 89 selectable course-catalog records, including 14 higher-secondary streams, and 293 course-linked specialisations. Immediately after the clean import, the local institution table contained 26,285 rows: 26,281 supplementary Wikidata records, two curated source-linked records and two fictional seed records. The final browser run added one synthetic reviewer-created institution, so the current local table contains 26,286 rows. The snapshot has direct state/UT labels for 35 of 36 regions. It is not an official or complete national directory.

An initial pgTAP retry encountered a pre-existing synthetic Storage metadata row and executed zero assertions. The target was confirmed as loopback-only, the disposable local database was reset, source data reimported, and the full 127-assertion suite then passed. No assertions or security policies were removed or weakened.

Ignored screenshot artifacts from the browser run are `test-results/phase3.2-class-12-and-other-institution.png`, `phase3.2-academic-year-options.png`, `phase3.2-class-11-custom-stream.png`, `phase3.2-course-and-branch-selection.png`, `phase3.2-institution-search.png` and `phase3.2-stream-selection.png`.

## Phase 3.3A results

Validated locally on 2026-12-15 against the disposable Supabase stack at `127.0.0.1:54322`. The database had no linked hosted project. Synthetic student, moderator and administrator identities were used. Profile and verification images were generated in memory. No real personal images, identity documents, production credentials or paid services were used.

| Check | Result |
| --- | --- |
| `npx supabase db reset --local` | Passed. Applied the full migration chain, including `20261215070000_student_profile_completion.sql`, and synthetic seed data. |
| `npm run db:lint` | Passed. No errors in `public` or restricted `private` schemas. |
| `npm run db:test` | Passed. 157/157 pgTAP assertions. Directory import tests also passed duplicate rejection, idempotency and provenance checks. |
| `npm run db:test:api` | Passed. 26 local REST and Storage assertions, including administrator RPC access, private social/photo data, direct upload denial and cross-account denials. |
| `npm run db:test:retention` | Passed. Expiry, concurrent claims, confirmed Storage deletion, retry backoff and idempotent orphan cleanup. |
| `npm run db:types` | Passed. TypeScript database types generated from local Supabase. Supabase CLI printed its existing formatting advisory, then repository normalization completed. |
| `npm run test:e2e` | Passed. 9/9 Playwright tests, including verified profile completion, social URL validation, administrator directory/profile, and photo deletion followed by dashboard re-gating. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed using the existing `next build --webpack` configuration. |
| `npm audit` | Passed. Zero known vulnerabilities reported. |

The local profile migration added three RLS-enabled public tables, for 29 application tables with RLS. Tests confirm explicitly clearing required profile fields recalculates completion, immediately blocks the opportunity feed, and restores access only after valid data is restored. Profile deletion uses Storage API confirmation before clearing the database reference. Profile-photo scheduled retention and full Auth-account erasure cleanup remain outstanding production requirements.

Screenshots from the successful synthetic browser run are kept under ignored `test-results/` paths:

- `phase3.3a-profile-personal.png`
- `phase3.3a-profile-photo-upload.png`
- `phase3.3a-profile-academics-skills.png`
- `phase3.3a-profile-social-links.png`
- `phase3.3a-profile-review.png`
- `phase3.3a-student-dashboard.png`
- `phase3.3a-completed-profile.png`
- `phase3.3a-admin-student-directory.png`
- `phase3.3a-admin-student-profile.png`

Early validation runs exposed and fixed a synthetic Storage seed conflict target, SQL variable/column typos, a profile-draft null insert, reviewer route precedence for accounts with baseline student and reviewer roles, and client-side LinkedIn path normalization. All final counts above are from successful runs after those corrections.

## Phase 3.3B results

Validated locally on 2026-12-16 against the running disposable Supabase stack at `127.0.0.1:54322`. The Phase 3.3B schema was applied with the forward migration `20261215080000_interests_preferences_and_status_updates.sql`. No database reset was run, preserving existing local accounts and data. Only generated synthetic test accounts and synthetic images were used.

| Check | Result |
| --- | --- |
| `npm run db:lint` | Passed. No errors in `public` or restricted `private` schemas. |
| `npm run db:test` | Passed. 188/188 pgTAP assertions. The directory importer suite also passed duplicate validation, source-key idempotency, duplicate reporting and alias-provenance checks. |
| `npm run db:test:api` | Passed. 26 REST and Storage authorization checks, including feed gating, private profile data, direct object access denial, cross-account denial and synthetic object cleanup. |
| `npm run db:test:retention` | Passed. Local expiry invocation, stale-reservation scheduling, three concurrent claims, confirmed Storage deletion, retry/backoff and orphan cleanup. |
| `npm run db:types` | Passed. Types generated from the local database and normalized by the repository script. Supabase CLI printed its formatting advisory before normalization. |
| `npm run test:e2e` | Passed. 11/11 Playwright tests, including interest selection/editing, pending/approved/rejected/expired/revoked states, manual refresh success and network failure, automatic pending-to-approved refresh without signing out, notification actions, and reviewer authorization. |
| `npm run lint` | Passed with no lint errors or warnings. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed using the preserved `next build --webpack` configuration. |
| `npm audit` | Passed. Zero known vulnerabilities reported on 2026-12-16. |

An earlier full browser run exposed a hydration timing race when selecting the synthetic verification image immediately after navigation. The test now waits for the status page load before selecting the file. The complete 11-test suite then passed, including browser checks for expiry, revocation, network failure handling and protected-route blocking. This is test synchronization only and does not relax upload validation or access controls.

The local `test-results/` directory contains ignored visual artifacts for the grouped interest selector, profile interest editing, pending status, approved status with incomplete and complete profiles, and rejected status. No screenshot or test fixture contains real student information or photographs.

## Local Auth test note

The current local GoTrue version returns a database scan error from `auth.admin.listUsers` after confirmed test accounts have null `confirmation_token`. The E2E helper avoids list-users and reads the exact generated `example.invalid` test identity from the local `auth.users` table, then deletes it through the local Auth Admin API. It refuses non-loopback Supabase API URLs, runs only in the Node test process and never prints keys, auth tokens or email links. This local CLI/Auth interaction should be rechecked when the Supabase CLI is upgraded.

## Phase 4.2 isolated QA closure

The Phase 4.2 repeatable QA environment is `ZevunioPhase41QA` on API/database/app ports 56321/56322/3300. Before destructive preparation, `scripts/qa-isolated-env.mjs` checks the independent marker, project identifier, expected database container and reserved service endpoints. Use only synthetic accounts with `example.invalid` emails. `npm run qa:isolated:prepare` resets that marked disposable database and reseeds it; never run it against the shared development project on port 54322. The owner-facing app on port 3000 is only used for read-only smoke checks. The full QA runner builds the isolated application and runs Playwright through `next start`; local-only uploads are enabled in that server only for the complete marker-verified QA environment, never for deployed production.

Run the complete suite with:

```sh
npm run qa:isolated:start
npm run qa:isolated:prepare
npm run qa:isolated:test
npm run qa:isolated:stop
```

The standalone `npm run qa:isolated:browser` and `npm run qa:isolated:retention` commands re-prepare the disposable project first. They do not operate on the shared project. The search/catalog tests can also be run as individual QA runner steps:

```sh
npm run qa:isolated:academic-catalog
npm run qa:isolated:search-matrix
```

The 2026-12-16 final clean run completed all 13 runner steps. Actual results: 230/230 pgTAP assertions and three institution import checks; 44/44 REST/Storage checks; 89 catalog courses and 301 specialisations validated; 52 exact search-result assertions; retention integration passed; 31/31 Playwright tests passed; five performance sizes with seven measured samples per operation after warm-up; lint, strict typecheck and webpack build passed; `npm audit` reported zero known vulnerabilities. The run produced zero uncaught browser exceptions and zero HTTP 5xx responses. HTTP 400 invalid-image responses were expected rejections; request aborts came from navigation and deliberate outage tests. A login E2E race was corrected and passed both focused and full-suite reruns. See [the Phase 4 QA report](PHASE_4_QA_REPORT.md) for scenario reconciliation, performance comparisons, blocked acceptance items and artifact paths.

The performance generator creates only `[QA PERF SYNTHETIC]` opportunities in the disposable database, removes those rows and its benchmark bookmark in a `finally` cleanup, and writes ignored results under `.qa/phase-4.1-isolated/`. Seven operations are measured at each of 1k/5k/10k/25k/50k rows. In the latest full run, 50k authenticated Radar median/p95 was 480.15/541.94 ms; keyword and pagination p95 were 2,955.42 and 2,764.70 ms. Other Radar repeats measured 711–767 ms and an intermediate run recorded 3,081 ms. The earlier optimized Radar p95 was 496.42 ms and the pre-optimization baseline was 3,393.78 ms. Seven-sample p95 is the maximum observation; the preferred 500 ms target and stable tail behavior remain unresolved, with owner acceptance pending. Do not interpret loopback timings as hosted capacity or an accepted production SLO.

Browser route checks cover 49 role/route combinations at five viewports (245 no-horizontal-overflow measurements). Axe scans cover 16 representative public, student and administrator routes. These checks do not replace manual overlap/clipping review or screen-reader testing; neither full WCAG conformance nor complete visual sign-off is claimed. Report triage decisions remain Phase 6 scope. All HTML reports, screenshots, traces, local environment files and synthetic credentials are ignored and must remain untracked.

## Remaining production coverage

Phase 3C/3D local flows are implemented and tested with synthetic accounts and images. Production still needs approved privacy/legal policy (including under-18 access), production email, distributed abuse controls, a malware-scanning decision, supervised expiry/cleanup scheduling and alerting, backup/versioning deletion procedures, reviewer operations and an external security review. Evidence upload and retrieval routes are disabled in deployed production; only the full marker-verified disposable QA project may exercise uploads under a production-mode test server. No real student information or identity document was used.

## Phase 4 local validation

Validated locally on 2026-12-16 against the existing Supabase stack at `127.0.0.1:54322`. No database reset, test-account bootstrap, remote database, deployment or production resource was used. Migrations `20261216000000` through `20261216100000` were applied forward-only. Local development kept the existing account data intact. A final aggregate check found 18 Auth users, including the same eight reserved `zevunio.local.*@example.invalid` test identities. The targeted browser flow used existing synthetic student and moderator identities, saved one bookmark, then removed it.

| Check | Result |
| --- | --- |
| `npx supabase migration up --local` | Passed for the Phase 4 additions, including configurable recommendation weights, paid/deadline filters and statement-cached stable access predicates. |
| `npm run db:lint` | Passed. No public/private schema errors. |
| `npm run db:test` | Passed. 211/211 pgTAP assertions plus institution-importer duplicate, idempotency and provenance checks. |
| `npm run db:test:api` | Passed. 34/34 REST and Storage checks. Includes protected feed/search, paid-only and deadline-range filters, inverted-range rejection, expired/cancelled exclusion, institution search, direct upload denial, cross-account data denial and private object access. |
| `npm run db:types` | Passed from the local database. The CLI emitted its format advisory, then repository normalization completed. |
| `npm run db:seed:opportunities` | Passed twice. Each run verified and upserted the same 50 deterministic synthetic records without duplicates. |
| `npx playwright test tests/e2e/opportunity-discovery.spec.ts --workers=1` | Passed. One targeted browser journey covers the dashboard, search/filter state, details, disabled placeholder registration, reporting form, bookmark save/remove, mobile navigation, submission form and reviewer queue. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed with the preserved `next build --webpack` configuration. |
| `npm audit` | Passed. Zero vulnerabilities reported by the registry audit. |

The 50 local demonstration listings cover 33 distinct state/territory labels, with 42 published, four pending review, one draft, one rejected and two cancelled. The three past-deadline published listings remain retained but are excluded from active search. This synthetic set does not represent real events or full geographic coverage.

## Phase 4 performance observations

A read-only `EXPLAIN (ANALYZE, BUFFERS)` of `discoverable_opportunities` under a reserved synthetic verified student took 68.2 ms and 5,410 shared buffer hits before statement-wide predicate caching. After `20261216100000_cache_discovery_access_predicates.sql`, the same view count took 9.7 ms and 592 buffer hits. The full protected search RPC took 216.8 ms and 12,680 shared buffer hits in one local run on 50 opportunity fixtures. That total includes eligibility, preference matching and policy checks. It is an observed local sample rather than a production benchmark.

A separate transaction-scoped temporary table with 25,000 synthetic search documents used its GIN index for a full-text search and a top-N deadline sort. The query returned 12 rows in 0.855 ms with five index buffer hits. The temporary table was rolled back. This isolates the text-index path and must not be compared with full RPC latency. The protected RPC remains a performance follow-up for nested eligibility/preference work at larger scale. The local image rejected loading `auto_explain`, so nested statements could not be profiled through that extension.

## Checks intentionally not run for data preservation

- `npm run test:e2e` was not run because it invokes `db:bootstrap:test-users`, which deletes and recreates the eight existing reserved local accounts and their synthetic evidence. Only the new targeted Playwright test was run.
- `npm run db:test:retention` was not run because its bootstrap also rotates reserved identities, and its worker drains due cleanup from the global verification queue before its isolated fixture work. That could affect unrelated existing local document cleanup. The previously validated Phase 3 retention result remains historical and was not reasserted during Phase 4.
- `npm run db:reset` was not run because it would replace the local development database.

## Phase 4.1 initial isolated QA results (historical)

Validated on 2026-12-16 against the separate, marker-protected `ZevunioPhase41QA` project (API `127.0.0.1:56321`, database `127.0.0.1:56322`, application `127.0.0.1:3300`). The shared development database at port `54322` was never reset or modified. The original app at port `3000` received only a read-only anonymous smoke check. All state-changing tests used generated accounts and fictional `example.invalid` data.

| Check | Result |
| --- | --- |
| `npm run db:lint` | Passed; no public/private schema findings. |
| `npm run db:test` | Passed; 225/225 pgTAP assertions and three importer validation checks. |
| `npm run db:test:api` | Passed; 34/34 REST and Storage authorization checks. |
| `npm run db:types` | Passed from the isolated local Supabase database. |
| Retention integration | Passed; expiry, leases, concurrent claims, confirmed Storage deletion, retry/backoff and orphan cleanup. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed. |
| `npm run build` | Passed with the existing `next build --webpack` command. |
| `npm audit` | Passed; zero reported vulnerabilities. |
| Playwright | Passed; 20/20 browser tests, including real signup/email confirmation, onboarding, verification review, admin incomplete/complete profiles, report de-duplication, submission moderation/publication, bookmarks and responsive discovery checks. |
| Authenticated performance | Passed at 1k, 5k, 10k, 25k and 50k synthetic opportunities; seven timed samples per operation and scale. |

The browser diagnostics captured 18 page contexts: zero uncaught page exceptions and zero HTTP 5xx responses. Two HTTP 400 responses were expected from malformed synthetic image uploads; two `net::ERR_FAILED` events were intentional request-abort tests. No hydration warning or missing-image 404 appeared after preparing the isolated fixtures. There were also navigation-abort events from normal route transitions.

The initial Phase 4.1 run produced 20 browser tests. The expanded Phase 4.2 final run produced the current 31-test HTML report, screenshots, diagnostics, performance measurements and 13-step summary; those results and their paths are recorded in the Phase 4.2 closure section above and in [the QA report](PHASE_4_QA_REPORT.md). All artifacts remain ignored and uncommitted.

The original Phase 4.1 grouped checklist recorded **23 pass, 5 partial, 4 not run, 0 failed** across 32 grouped scenarios. The expanded 33-scenario Phase 4.2 reconciliation above supersedes that historical snapshot and records the remaining blocked and deferred items explicitly.

Run `npm run qa:isolated:prepare` before `npm run qa:isolated:test`. The preparation command resets only the marker-verified QA database. `npm run qa:isolated:browser` also re-prepares that disposable database before a standalone browser run so immutable moderation history cannot make reserved test-account rotation unsafe. Never point these commands at the shared project on port `54322`.

Screenshots from the targeted synthetic browser run are ignored under `test-results/`. They include `phase4-opportunity-radar-desktop.png`, `phase4-search-results.png`, `phase4-deadline-and-paid-filters.png`, `phase4-opportunity-details.png`, `phase4-report-form.png`, `phase4-saved-opportunities.png`, `phase4-dashboard-mobile.png`, `phase4-student-submission-form.png` and `phase4-submission-review-queue.png`.

## Priority administrator student-profile regression

Validated locally on 2026-12-16 without resetting or bootstrapping the database. The crash was caused by `student_social_profiles.achievements` being null in the administrator RPC JSON when no social-profile row existed. The SQL now returns an empty array, the response parser checks the RPC shape and normalizes nullable collections, and the administrator page renders empty states while allowing database and authorization errors to surface.

| Check | Result |
| --- | --- |
| Forward migrations `20261216110000` and `20261216120000` | Applied to the existing local Supabase database. |
| `npm run db:lint` | Passed with no schema errors. |
| `npm run db:test` | Passed 223/223 pgTAP assertions; institution importer validation also passed. Includes pending verification, empty JSON collections, approved incomplete profile, missing profile rows, and protected profile gate assertions. |
| `npm run db:test:api` | Passed 34/34 local REST and Storage checks. The denied self-approval left persisted status unchanged; private profile/photo and reviewer authorization checks passed. Public directory imports were idempotent (0 inserts). |
| `npx playwright test tests/e2e/admin-student-profile.spec.ts` | Passed 4/4 focused browser tests using existing synthetic fixtures: approved incomplete and complete, not submitted, rejected, expired, revoked, and student/organiser denial. |
| `npm run db:types` | Passed from local Supabase; generated types required no diff because the RPC signature did not change. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed using the preserved webpack configuration. |

The E2E suite did not mutate verification state: its available unverified synthetic account has no submitted document and the database correctly rejects converting it to pending. Pending-state RPC behavior is covered in pgTAP using transaction-scoped fixtures. Screenshots are `test-results/admin-student-approved-incomplete.png` and `test-results/admin-student-complete.png` (ignored by Git). No database reset, test-account bootstrap, owner-account update, or approval change was performed.

## Earlier local integration validation — 2026-12-22 (historical; superseded by the 2026-12-23 results below)

The full run used the marker-verified disposable `ZevunioPhase41QA` project only (API/database/app ports `56321/56322/3300`). `npm run qa:isolated:prepare` reset and seeded only that synthetic database before the final runner. The product owner's shared database and application data were not used by tests.

| Check | Actual result |
| --- | --- |
| Legacy-schema migration rehearsal | Applied the 16 originally missing Phase 5/6/6.1 migrations, then the separately added admin restriction guard fix, one-by-one to a Phase 4 legacy fixture. Synthetic accounts, verification states, academic rows, profiles, opportunities, bookmark, submissions and private Storage bytes were preserved. |
| `npm run db:lint` | Passed with no public/private schema findings. |
| `npm run db:test` | Passed: 336/336 pgTAP assertions and 3/3 institution importer checks. |
| `npm run db:test:api` | Passed: 44/44 REST and Storage security checks. |
| `npm run qa:isolated:academic-catalog` | Passed: 89 required course codes, 14 streams, 301 specialisations and 19 disciplines. |
| `npm run qa:isolated:search-matrix` | Passed: 52/52 exact-result assertions. |
| `npm run db:types` | Passed from local disposable Supabase. |
| `npm run db:test:retention` | Passed: expiry, stale reservations, three concurrent cleanup claims, confirmed Storage deletion, retry/backoff and idempotent missing-object cleanup. |
| `npm run lint` / `npm run typecheck` / `npm run build` | Passed; the build retained `next build --webpack`. |
| `npm audit` | Passed; zero vulnerabilities reported. |
| Playwright | Passed: 39/39 real Chromium tests. Includes student/admin/organiser journeys, email confirmation, verification decisions, profile completion, bookmarks, search, moderation, route crawl, responsive layouts and representative axe scans. |
| Authenticated performance | Passed in the final runner and a standalone repeat. Each scale measured one warm-up plus seven API requests per operation. At 50,000 opportunities: Radar p95 538.62 ms, keyword 1,082.04 ms, combined filters 201.40 ms, pagination 524.78 ms, details 157.17 ms, saved list 12.38 ms and dashboard bundle 934.95 ms. The preferred 500 ms Radar target and the keyword 1 second target were not met; local synthetic timings are not an owner-accepted production SLO. |
| Complete QA runner | Passed: 13/13 steps. An earlier run used accumulated synthetic state and had failures; the documented QA-only prepare followed by the final complete run passed. |

The 16-migration upgrade was validated on an isolated legacy database. A separately discovered fix migration, `20261218040000_admin_subject_restriction_guard.sql`, also passed there and in the current synthetic migration chain. The fix corrects a function that had checked the acting administrator count for every user restriction rather than checking whether the target user was the final administrator. It retains per-subject advisory transaction locking, current administrator checks, audit and notification writes, `SECURITY DEFINER`, empty search path and restricted grants.

At the time of this earlier Phase 6.1 report (2026-12-22), the shared database had 28 migrations through `20261216170000`; automatic review blocked an operation that did not yet have explicit owner authorization for the additional migration. That historical state was superseded by the authorized 17-migration Phase 5/6/6.1 integration and then the five-migration Phase 7 integration documented in [the migration and recovery runbook](LOCAL_DEVELOPMENT_MIGRATION_AND_RECOVERY.md). The runbook now records the final 50-migration ledger, current app status, full recovery rehearsal and both preserved orphan-reference groups.
## Phase 5 organiser workspace validation

Validated on 2026-12-21 using the disposable, marker-checked `ZevunioPhase41QA` project (API 56321, database 56322, app 3300). The runner applied the full forward migration chain and ran `npm run qa:isolated:test`; it completed **13/13 steps** successfully. It did not reset the shared development database at 54322 or sign into the owner's account.

| Check | Actual result |
| --- | --- |
| `npm run db:lint` | Passed. |
| `npm run db:test` | Passed, **257/257 pgTAP assertions**; institution importer checks passed as part of this script. |
| `npm run db:test:api` | Passed, **44/44 REST and Storage checks**. |
| `npm run qa:isolated:academic-catalog` | Passed: 89 required active course codes, 14 higher-secondary streams, 301 specialisations and 54 courses requiring specialisations. |
| `npm run qa:isolated:search-matrix` | Passed, 52 deterministic result/filter assertions. |
| `npm run db:types` | Passed against the local QA database; generated types were synchronized to the root source tree. |
| `npm run db:test:retention` | Passed, 2 integration checks in the isolated environment. |
| `npm run lint` / `npm run typecheck` | Passed. |
| `npm run build` | Passed with the preserved `next build --webpack` command. |
| `npm audit` | Passed, zero reported vulnerabilities. |
| Playwright | Passed, **33/33** browser tests. |
| Authenticated opportunity performance | Passed; seven measured requests per operation at each of 1k, 5k, 10k, 25k and 50k records. |

The Phase 5 browser journey tested a newly confirmed organiser, supported organisation types, organisation-scoped workspace, invitation delivery to local Mailpit, draft save/reopen, private poster preview, invalid destination recovery, eligibility-mode change, review submission, administrator approval and student access after publication. Tests used synthetic fixtures and did not register for real events.

Screenshots are retained locally and ignored by Git under `.qa/phase-4.1-isolated/project/test-results/`: `phase5-organiser-dashboard-desktop.png`, `phase5-organiser-dashboard-mobile-375.png`, `phase5-team-invitation.png`, `phase5-opportunity-draft-form.png`, `phase5-opportunity-eligibility.png`, `phase5-opportunity-poster-preview.png`, `phase5-opportunity-poster-saved.png`, `phase5-publication-review.png` and `phase5-published-opportunity-student-view.png`. They are synthetic test artifacts, not release assets. HTML reports and traces also remain local under the ignored QA project.

The full details, 33 grouped scenario statuses, measured latency and remaining product/production limitations are in [PHASE_5_QA_REPORT.md](PHASE_5_QA_REPORT.md). Automated checks do not constitute production approval, screen-reader testing, external security review or a complete Phase 6 moderation operation.

## Phase 6 moderation and trust validation

On 2026-12-23, after explicit owner authorization, Supabase CLI applied all **17** pending Phase 5/6/6.1 migrations to the regular local database at `127.0.0.1:54322` using a forward-only migration command. The final ledger is 45 migrations through `20261218040000`; no migrations remain pending. No reset or account-level test was performed. The regular app is running at `127.0.0.1:3000` against the regular API at `127.0.0.1:54321`. Anonymous GET smoke checks returned 200 for public/auth pages and 307 login redirects for protected routes. Authenticated shared-account smoke testing was skipped to preserve the owner's account; authenticated functionality is validated in the isolated synthetic browser suite.

After a clean marker-verified QA prepare, the full isolated run passed **12/13 runner steps**: **336/336 pgTAP**, **3/3 institution importer checks**, **44/44 REST/Storage**, **52/52 search assertions**, academic catalogue validation, retention integration, generated types, lint, strict typecheck, webpack build, zero-vulnerability `npm audit` and **39/39 Playwright tests**. The only failure was the authenticated performance suite, which timed out with PostgreSQL `57014` on pagination at 50,000 synthetic opportunities. A standalone retry again timed out at 50,000, this time on keyword search. The final 25,000-row retry completed seven samples per operation after one warm-up: Radar p95 369.20 ms, keyword 770.34 ms, combined filters 175.13 ms, pagination 337.16 ms, details 63.04 ms, saved list 4.28 ms, and dashboard data bundle 467.84 ms. The 50,000-row performance gate remains open; no production performance SLO is claimed.

The restriction migration fix now has eight additional pgTAP regression assertions for a sole administrator restricting a student and organiser, an unauthorized denial preserving state, audit creation and self-lockout prevention. The focused database run passed **344/344 pgTAP assertions** plus all **3/3** importer checks. Application lint/typecheck/build and the 39-test browser suite had passed in the clean full run before this test-only addition.

The encrypted snapshot, aggregate-preservation check and 44 orphan-row caveat are detailed in [LOCAL_DEVELOPMENT_MIGRATION_AND_RECOVERY.md](LOCAL_DEVELOPMENT_MIGRATION_AND_RECOVERY.md). Always prepare the disposable QA environment only after verifying `.qa/phase-4.1-isolated/.zevunio-disposable.json` matches `ZevunioPhase41QA` and ports 56321/56322/3300. Keep reports, screenshots, credentials and performance fixtures under ignored QA paths; never reset shared port 54322.
# Phase 7 notification validation

Use only the marked disposable QA project. `npm run qa:isolated:prepare` resets only `ZevunioPhase41QA` on API/database/app ports `56321/56322/3300`; it must not target the shared database at 54322. `npm run qa:isolated:test` runs database lint/tests, REST and Storage, notification integration and benchmarks, catalogue/search checks, retention, browser, type generation, lint/typecheck/build, audit, and opportunity-scale performance checks.

The clean final Phase 7 run passed **15/15 runner steps**, including 388 pgTAP assertions, 3 institution importer checks, 44 REST/Storage checks, five notification worker integration checks, 52 search-matrix assertions, two retention integration checks, 44 Playwright tests, lint, strict typecheck, webpack build and zero known npm audit vulnerabilities. Representative axe scans are automated only; no screen-reader conformance claim is made.

Run `npm run qa:isolated:notification-performance` for the dedicated eight-operation notification benchmark. It measures seven samples each for inbox listing, unread counts, mark-all-read (120 synthetic rows), reminder scheduling, in-app job dispatch, email claim/digest composition, personalized alert fan-out, and the digest scheduler scan. The scheduled digest scan reports whether the database clock was inside a supported 08:00 local timezone window. Results are written only to the ignored `.qa/phase-4.1-isolated/project/notification-performance.json` file. The full measured results and their limitations are in [PHASE_7_QA_REPORT.md](PHASE_7_QA_REPORT.md).

Do not use `npm run notification:worker` against the shared development environment; it refuses non-QA targets. The Phase 7 migrations were applied there only after explicit owner authorization, while all stateful notification worker tests remain on the separate marked synthetic environment. The final local integration passed schema lint, 397/397 pgTAP on both synthetic upgrade/QA fixtures, unchanged row counts across the 91 pre-existing tables (plus two new empty worker tables), app/API/Mailpit smoke checks, lint, strict typecheck, webpack build and `npm audit` (zero vulnerabilities). See [the Phase 7 QA report](PHASE_7_QA_REPORT.md) and [the migration/recovery runbook](LOCAL_DEVELOPMENT_MIGRATION_AND_RECOVERY.md) for exact targets and limitations. No shared database reset or owner-account login was performed.

## Phase 7.1 referral and points validation

Run `npm run qa:isolated:prepare` only after checking the marker at `.qa/phase-4.1-isolated/.zevunio-disposable.json`; this resets only `ZevunioPhase41QA` on database port 56322. `npm run qa:isolated:test` copies current tracked source into that isolated project and runs the full suite. Never run `npm run db:reset` or state-changing database/API tests against the shared database at 54322. `npm run db:types` is read-only and explicitly targets the local database, and its generator writes atomically so a CLI failure preserves the previous types file.

The final isolated Phase 7.1 runner passed 15/15 steps: 454 pgTAP assertions, 3 importer checks, 44 REST/Storage checks, five notification integration cases, eight notification benchmark operations, 52 search-matrix assertions, academic catalogue validation, two retention checks, 46 Playwright tests, lint, strict typecheck, webpack build, `npm audit` with zero reported vulnerabilities, and the authenticated opportunity benchmark through 50,000 synthetic rows. Radar p95 at 50k was 449.51 ms in local loopback conditions. See [PHASE_7_1_QA_REPORT.md](PHASE_7_1_QA_REPORT.md) for the complete results and timings. No production capacity claim is made.

Migration compatibility was checked on the marked synthetic legacy project at ports 56421/56422: the existing 50-migration Phase 7 baseline advanced to migration 51 with `20261220000000_referrals_and_z_points.sql`, schema lint passed, and the original 454-assertion suite passed. Aggregate-only verification found 10 synthetic Auth accounts and zero referral codes, referrals or ledger transactions after upgrade. After adding three orphan-security assertions, the full isolated database suite passed 457 assertions across six files. The approved-orphan student fixture is inserted only inside its rollback-only test transaction. That legacy project was not reset. The owner later authorized application of this exact migration to the shared local database; its 93 pre-existing table aggregates and 44/25/150 orphan aggregates were unchanged.

After the 15/15 full run, a brief privacy-safe invitation message was added to the student signup page for valid referral links. The isolated webpack build, root lint/typecheck and both focused referral Playwright tests passed again on that final UI state; no database or authorization logic changed after the full runner. During final integration, a new orphan fixture initially failed because an approved synthetic verification row omitted `submitted_at`. The fixture was corrected and all 457 pgTAP assertions passed on the marker-verified QA database. The other 14 checks in that full runner passed, including 46 Playwright tests. The complete runner was not repeated after the targeted fix.

## Flutter mobile

Phase 8.1 continuation on 2026-12-26 used Flutter 3.44.2 / Dart 3.12.2 on a Pixel 7-profile ARM64 Android 16/API 36 AVD. Flutter analysis was clean and 13 unit/widget/contract tests passed. All six native integration targets passed in the final sequential run against the marker-protected QA backend and web API. They cover protected discovery/profile/photo reads and account switching, rejected-student gating, bookmark and notification mutations, a pending student submission with duplicate report protection, native registration validation/confirmation and Mailpit receipt, and custom institution/Class 11 onboarding with a persisted unverified claim. Screenshots are local and ignored in `.qa/phase-4.1-isolated/native-evidence/android/`.

The latest clean runner passed 14/15. It passed all 457 pgTAP assertions, 3 importer checks, 44 REST/Storage checks, 5 notification integration checks, 8 notification benchmark operations, 52 search-matrix assertions, 2 retention checks, catalog validation, lint, strict typecheck, webpack build, `npm audit` and all 47 Playwright tests. The 50,000-opportunity authenticated keyword search still fails with PostgreSQL `57014`. A separate institution search run passed 17/17 with p50 281.9 ms and p95 435.0 ms. See `docs/PHASE_8_QA_REPORT.md` for the complete run status, scale results and separate 50k diagnostic samples.

Five cold debug-emulator launches measured 5,240–6,418 ms with a 5,992 ms median. Five warm foreground resumes measured 139–930 ms with a 409 ms median. These are small samples from a software-rendered AVD, not production-device performance. Full Xcode remains unavailable, so no iOS Simulator build or runtime test was executed. Android email-link callbacks, academic onboarding, verification/photo uploads, full profile editing, broader mutation/synchronization and referral qualification remain untested on device. Phase 8.1 remains incomplete. The Phase 8.1 report records this blocker, screenshots, the native session-recovery fix, toolchain details and the distinction between Android local readiness and cross-platform/production readiness.

## Phase 8.2 targeted checks

`npm run test:review-communications` exercises email HTML escaping and plain-text alternatives, header injection and open-redirect rejection, mock-provider gating/normalization, and raw-body webhook signature verification. The current continuation passed lint, strict typecheck, webpack build, npm audit, isolated DB lint, 484 rollback-only pgTAP assertions, 46 REST/Storage checks, three importer checks, six focused Playwright tests, the local Mailpit retry, and the no-network WhatsApp mock integration. Migrations through `20261228070000` remain applied only to marker-verified ZevunioPhase41QA. The Supabase CLI test runner could not read two SQL files in the preserved File Provider checkout, so pgTAP was executed directly against the marked QA database without reset. No migration, reset or database write targeted shared port 54322. See `docs/PHASE_8_2_QA_REPORT.md` for exact command-level results and limitations.

### Phase 8.1D live web/API verification (2026-12-29)

The latest focused continuation is in [PHASE_8_1D_QA_REPORT.md](PHASE_8_1D_QA_REPORT.md). It used the marker-verified disposable Supabase project only and did not reset it. Ten current SQL files passed 510/510 rollback-only assertions, REST/Storage passed 46/46, four grouped institution-importer regressions passed, the review-communication integration emitted ten passing results, and three focused browser/API scenarios passed (the full journey, bookmark/preferences synchronization, and the mobile bearer API contract). Lint, strict typecheck, the existing webpack build and npm audit passed. Database lint passed with one unused-variable warning. This evidence is web/API contract validation and is not Android/iOS runtime synchronization or native-device acceptance.

## Phase 8.1E security and accessibility validation

`docs/PHASE_8_1E_SECURITY_ACCESSIBILITY_REPORT.md` records the source review, confirmed fixes and per-file pgTAP inventory. In this continuation, the review communication unit suite passed 14/14 and the QA isolation guard suite passed 3/3. Three new Playwright security tests were discovered but not executed. The isolated project's marker, environment and synthetic credential files were dataless placeholders, so stateful browser and database checks were blocked. The 510 pgTAP assertions and 46 REST/Storage checks remain Phase 8.1D evidence, not new Phase 8.1E results. No database was touched. No full browser accessibility or responsive audit was completed, and no native assistive technology was used. Final application check results are recorded in the Phase 8.1E report.

### Phase 8.1E continuation — 2026-12-29

The Authorization parser/Origin policy unit suite passed 5/5 using `npm run test:request-auth-header`. Full ESLint, strict TypeScript checking and the webpack production build passed. `npm audit` passed with zero known vulnerabilities after one retry with registry access because the sandboxed attempt could not resolve the npm registry. The browser security spec now contains five tests, including empty/malformed Authorization and authenticated student/organiser request paths. Playwright printed all five test names during discovery, then remained alive; it was interrupted before test execution. No QA database, Storage object or account was touched. See [PHASE_8_1E_SECURITY_ACCESSIBILITY_REPORT.md](PHASE_8_1E_SECURITY_ACCESSIBILITY_REPORT.md) for exact scope and blockers.

The preserved QA marker, environment and synthetic credentials were not readable in this workspace. Docker-only service names and bindings do not substitute for marker, database identity, volume or migration-ledger verification. Database, REST/Storage, retention, importer, notification, referral and browser runtime suites were therefore not run in this continuation. `3000` and `3300` had no host listeners. No accessibility or responsive browser assessment was performed. Phase 8.1 remains incomplete.


## Phase 8.1E GitHub-hosted regression workflow

`.github/workflows/zevunio-qa.yml` is a manual, standard-runner path for independent web, database, API, worker and browser QA. It does not run on pushes or pull requests. It is configured for the repository's default branch, `feature/phase-8-flutter-mobile-app`, with `contents: read`, no production secrets, no artifact uploads and a 120-minute job timeout.

The workflow first runs a fresh Linux preflight and small source tests. The preflight checks runner capacity, Node 22, npm 10, the locked Supabase CLI, port availability, project-specific container names, and exactly 62 migrations and 10 pgTAP files. The Phase 8.1 runner then creates a fresh marker in its temporary workspace and verifies that a harmless Docker port probe resolves to IPv4 loopback only before Supabase starts. It does not consume or transfer `.qa` files from a developer machine.

For public-data-only CI, `ZEVUNIO_QA_PUBLIC_DATA_ONLY=1` is fail-closed to GitHub Actions and omits `supabase/reference-data/institutions.csv`, whose redistribution permission review is unresolved. It uses the CC0 supplementary Wikidata snapshot and synthetic fixtures. Existing tests that need a deterministic campus use the synthetic `Example Fictional Institute` fixture. This mode does not change the normal local importer.

The full workflow runs DB lint, migration inventory, all current pgTAP tests, REST and Storage authorization, institution/catalog/search checks, notification and review-communication tests, retention, lint, strict typecheck, webpack build, npm audit and Playwright. It does not download Flutter or native SDKs and skips the 50,000-opportunity performance benchmark. Playwright screenshots, traces and runner credentials are not uploaded. Logs and the short summary are still visible according to the repository's public visibility.

To dispatch after the workflow file is present on the default branch, open the repository's **Actions** tab, select **Zevunio Phase 8.1E QA**, choose `feature/phase-8-flutter-mobile-app` in **Run workflow**, and start it. GitHub documents that a `workflow_dispatch` workflow must exist on the default branch to expose the UI dispatch control. This repository currently reports public visibility, so GitHub documents standard hosted Linux runner use as free. The repository Actions setting itself must still be confirmed in GitHub UI.

At that earlier source-only checkpoint no hosted workflow had been dispatched from that work session, so database, API, worker, browser, CSP and accessibility results were pending there. Workflow #17, recorded below, later passed the Phase 9D hosted SQL/API/browser suite. No local Docker or database command was authorized by that historical workflow task.

## Hosted Phase 8.1 diagnostic correction follow-up

Runs [52572596909](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52572596909) and [52572645895](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52572645895) both used commit `b4969703a8d7cf0f6552978a5e39fe93c6907f80` and failed database, REST-001, NOTIFY-004, and Playwright groups. Their available job logs did not contain the underlying pgTAP assertion, notification stage, or failed browser test identifier. The old 17/31 group count counted database parent and child diagnostics together.

After those runs, the local source-only suite passed 51/51: `test:qa-diagnostics` 21/21, `test:request-auth-header` 5/5, `test:review-communications` 14/14, and `test:qa-isolation` 11/11. Syntax checks passed for the changed diagnostic and test modules. This focused run did not access Docker, Supabase, a database, the notification worker, or a browser. It is not a replacement for hosted regression.

The REST test now asks Supabase CLI for JSON output with an explicit project workdir. The CLI reference documents pretty output as the default and provides JSON output. Database diagnostics remain file-scoped and rollback-only. The notification test reports a safe stage marker. The Playwright summary preserves normalized failures and cannot turn a failed subprocess into a pass. Review `docs/PHASE_8_QA_REPORT.md` for the group-by-group evidence. A single manual hosted run is still required before resolving the runtime failures.


### Phase 8.1E targeted hosted QA

The manual GitHub Actions workflow accepts `scope=focused|full` and defaults to `focused`. Focused mode is intended to resolve the five known Playwright failures efficiently while still running marker-verified disposable database initialization, all 510 rollback-only pgTAP assertions, REST/Storage authorization, notification worker integration, lint, typecheck, webpack build and dependency audit. The focused browser inventory fails closed unless exactly the five intended tests are selected. It is not full release acceptance. Use `scope=full` for the complete suite after focused defects are resolved.

Database TAP assertions execute via `psql` inside the exact marker-verified isolated QA database container. Each SQL file must begin with `BEGIN` and end with `ROLLBACK`. The runner verifies all ten files and 510 planned assertions, then requires a complete matching TAP plan and all assertions passed. It rejects SQL errors, incomplete output and failed TAP lines even if a client exits zero. Never run this flow against the shared local database.

Notification email integration validates a newly arrived Mailpit message for the exact synthetic recipient and the database provider state `accepted`, including provider message ID and acceptance timestamp. Provider acceptance is distinct from final recipient delivery.

## Final hosted Phase 8.1E result — 2026-12-30

Workflow [#9](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52667396623) passed on commit `770b6d44889b10867b2e11d563073bf17256458c` on `feature/phase-8-flutter-mobile-app`: 20/20 QA groups and 60/60 Playwright tests. The ten SQL files passed 510/510 pgTAP assertions. The diagnostics table separately reports 513/513 aggregate database records. Institution import passed 3/3, REST/Storage 46/46, notifications 5/5, review communication 14/14, authorization-header 5/5, and QA isolation 11/11. Database lint, type generation, retention, academic/catalog/search checks, lint, strict typecheck, webpack build and npm audit passed. This is hosted synthetic web/backend evidence only. The complete hosted result does not substitute for native Android/iOS acceptance.

On the preferred development checkout, Flutter 3.44.2/Dart 3.12.2 analysis passed and all 36 Flutter unit/widget/contract tests passed with `--no-pub`. A debug APK build passed at `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`. No emulator was attached, installed or launched, and no stateful mobile integration test ran because the preserved local QA stacks remain unavailable under their fail-closed binding checks. No database or account state was touched.


## Phase 9A–9C production-readiness source tests

Run `npm run test:production-config` and `npm run test:production-privacy` for stateless validator and source-boundary tests. Flutter privacy UI tests are in `apps/mobile/test/privacy_screen_test.dart`. The earlier source-only checkpoint reported 70 migrations and 767 planned assertions; it is superseded by hosted workflow #17 below, which passed the current 71-migration / 771-assertion chain in an isolated hosted environment.

## Final hosted Phase 9D acceptance — workflow #17

Workflow [#17](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53072730755) completed successfully against commit `a4b81ed89dd675bfba33d53030953d17fc6fa7be` on `feature/phase-9d-campus-ambassador`. The complete hosted QA runner passed **21/21 groups**, **771/771 pgTAP assertions**, and **67/67 Playwright tests**. The assertion subsets were Phase 9D foundation **129/129**, recognition **56/56**, and account privacy **37/37**. REST/Storage passed **46/46**, notifications passed **5/5**, and database lint, strict TypeScript, production build, and dependency audit passed. Zero SQL assertions failed or remained unexecuted.

This result closes the Phase 9D hosted SQL, API/Storage, notification and browser QA defects, including the leaderboard alias/runtime issue, the referral fixture role issue, and the two stale leaderboard function-definition formatting checks. It is hosted synthetic web/backend evidence. It does not establish Android/iOS native acceptance, TalkBack/VoiceOver sign-off, production security/privacy/operational readiness, or public-launch authorization. No repeat run was performed for this documentation update.

## Production privacy/security source-only validation checkpoint

Use `npm run test:production-security` for trusted-proxy signatures, privacy gates, recent-auth/ownership, export allowlisting/encryption, erasure order, safe log-context filtering, report-only CSP candidate properties and synthetic ClamAV protocol behavior. The ClamAV test starts an ephemeral loopback fake daemon and sends synthetic bytes only; it does not contact a real scanner.

Use `npm run test:backup-manifest` and `npm run test:erasure-replay` for synthetic files in operating-system temporary directories. These tools validate checksum/metadata/path/expiry and count eligible replay tombstones. They do not prove artifacts are actually encrypted, decrypt data, restore a database or Storage, delete backups, or replay erasure.

This checkpoint did not add migrations or change the accepted inventory of 71 migrations, 14 SQL files and 771 assertions. It did not run SQL, REST/Storage, retention, browser integration, hosted workflows, Docker/Supabase, a production proxy, a real scanner or restore. These new stateless tests do not replace workflow #17 and do not establish production, Android or iOS acceptance. The exact results from the current run should be added below only after commands complete.

### Executed source validation — 2027-01-01

The six focused Node files passed **37/37 tests**. The first invocation in the default sandbox had 35 passes and two loopback-listen `EPERM` failures in the synthetic ClamAV mock; a permissioned retry of the same command passed all 37. ESLint passed with two existing warnings, and `git diff --check` passed. Strict TypeScript and the webpack production build passed. To compensate for the shared linked `node_modules` tree missing locked QR packages, a temporary source-local overlay used only local npm-cache contents matching the lockfile's versions and SHA-512 values. It was removed after the run. The build completed with 21 static pages and emitted a Tailwind content-glob warning while the temporary overlay was nested under `src`. Dependencies and lockfile were unchanged. No database/API/browser/native suites or `npm audit` were rerun.


## Master launch synthetic privacy checkpoint

After the accepted hosted workflow #19, the following local stateless suites were actually run in a temporary source worktree: `npm run test:master-privacy-lifecycles` 14/14, `npm run test:production-security` 10/10, `npm run test:production-privacy` 3/3, `npm run test:backup-manifest` 3/3, `npm run test:erasure-replay` 2/2, and `npm run test:jade-design-system` 7/7. `npm run qa:phase81:android-avd-path-test` also passed its source regression. These do not execute database, Storage, browser, scanner daemon, backup restore or Android device operations. The security-primitives test needs permission to open ephemeral loopback sockets for synthetic ClamAV mocks.

Workflow #19 [passed](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53099311706) on `eaf1578e5d2bd6d69c5fde054e39fde66c0c676a` with 21/21 groups, 771/771 database diagnostics, 67/67 browser tests, 46/46 REST/Storage, 5/5 notifications, database lint, migration validation, strict TypeScript, production build and dependency audit. Later source/workflow changes are not covered by that result. A new full hosted regression is required once the coherent batch is pushed.

### Phase 9E.1 lifecycle concurrency follow-up

On the synchronized Phase 9D branch, `npm run test:master-privacy-lifecycles` passed **16/16** after adding deterministic concurrent one-time export consumption and concurrent erasure-worker lock/checkpoint regressions. `npm run test:production-privacy` passed **3/3**, `npm run test:erasure-replay` passed **2/2**, and `npm run test:production-config` passed **7/7**. These focused Node suites total **28/28**. `flutter test test/privacy_screen_test.dart` passed **3/3** after a narrowly scoped Flutter SDK cache permission retry. `npm run lint` passed with 0 errors and two existing warnings; strict typecheck and the webpack production build passed.

The preferred worktree initially did not contain a local `.qa` disposable project or marker/configuration. A guarded Phase81 start created a fresh marker/source copy but refused to continue because a pre-existing same-name Docker network had a different marker identity. The guard verified the network’s IPv4 loopback option and Phase81 label but found a mismatched marker label. Read-only Docker inspection found stopped Phase81 containers and their database/Storage volumes. No container/volume started, reset, removed or changed, so this checkpoint ran no SQL, RLS, REST/Storage, retention or browser tests. It added no migration and did not change the 71-migration / 14-file / 771-assertion source inventory. Workflow #18 is separate hosted Android evidence for its exact commit, not database acceptance for this checkpoint. Do not claim durable export, account deletion, quarantine or backup restore acceptance from these unit tests.

### Earlier Phase 9E.1 durable privacy source checkpoint — superseded by workflow #23 and current source delta

Eight focused Node suites passed **103/103**: lifecycle 19, privacy source boundaries 4, QA diagnostics 42, production security primitives 10, QA isolation 16, encrypted backup manifest 3, erasure replay plan 2, and production config 7. The ClamAV mock suite required local loopback permission. ESLint passed with no errors and two existing warnings. Strict TypeScript, webpack production build, `git diff --check`, and `npm audit --audit-level=moderate` passed; audit found zero vulnerabilities.

At the earlier checkpoint, source inventory was **72 migrations, 15 database test files, 821 planned pgTAP assertions**. The migration was not applied to local PostgreSQL. A separate Phase9E1 marker/project/network/ports was created. Docker Desktop resolved Supabase CLI's default-published ports to wildcard binding. The guarded first start stopped the new Phase9E1 services before explicit reset, fixture import or account bootstrap. A new real default-binding probe failed before Supabase startup on that host. Existing Phase81/shared services were not changed. Workflow #23 later accepted 73 migrations and 821 assertions at its exact SHA. Current inventory is recorded at the top of this document.

Not run for this source batch: database lint or pgTAP, REST/Storage, actual schema catalog, retention/notification integration, browser export/download/cleanup, full hosted QA, backup restore, account erasure, scanner daemon or native mobile tests. The manual workflow `.github/workflows/zevunio-phase-9e1-privacy-qa.yml` has been prepared for owner dispatch. Do not infer runtime acceptance from this source-only result.

### Phase 9 recovery restore failure and focused acceptance

Workflow [#27](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53320663865) passed the recorded database, browser, REST/Storage, notification and other groups except `RESTORE-DATABASE_IMPORT`, classified as `DB-CONSTRAINT`. The workflow log contains no SQLSTATE, table or constraint details, and the run produced no artifact with raw restore diagnostics. Therefore the exact PostgreSQL constraint and source of the invalid restore data were not established from that run. No constraint or fixture has been changed speculatively.

The Phase 9E.1 workflow now has a manual `recovery` scope. It prepares only its independently marked, fresh hosted synthetic project, creates the encrypted synthetic backup, runs the database/Storage restore rehearsal, checks private Storage access and cleanup, compares ownership/RLS/grants and migration state, replays erasure tombstones, and stops the same disposable Supabase project. It does not install Chromium or run browser, API, notification, or unrelated regression suites. Restore SQL is generated by `pg_restore` and streamed into `psql` with verbose errors. A strict allowlist emits only SQLSTATE, schema/table, constraint, and operation identifiers. Row values, SQL text, paths and credentials remain excluded from workflow output.

Source validation for this diagnostic/scope change passed `test:backup-artifacts` **12/12** and `test:qa-diagnostics` **45/45**, plus Node syntax checks. The hosted recovery-only database and Storage rehearsal has not yet been run against this change. The underlying restore constraint remains unresolved until that focused mode produces sanitized runtime diagnostics. Do not run full Phase 9 acceptance before the recovery-only scope passes.

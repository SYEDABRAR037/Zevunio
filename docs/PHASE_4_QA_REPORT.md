# Zevunio Phase 4 QA report

This document preserves the Phase 4.1 baseline and adds the Phase 4.2 closure results below. The Phase 4.1 statuses are historical; the per-scenario Phase 4.2 table is the current reconciliation.

The Phase 5 readiness statement later in this report reflects the boundary at Phase 4.2 completion. Subsequent Phase 5 implementation and local validation are recorded separately in [PHASE_5_QA_REPORT.md](PHASE_5_QA_REPORT.md).

**Run date:** 2026-12-16
**Branch:** `feature/phase-4-opportunity-discovery`
**Baseline commit:** `af574a925727e9df32e69e528e51e71814ef0f25`
**QA Supabase project:** `ZevunioPhase41QA` (disposable; API `127.0.0.1:56321`, database `127.0.0.1:56322`)
**QA app:** `http://127.0.0.1:3300`
**Owner development app:** `http://127.0.0.1:3000`

## Data safety and test boundary

The owner development database on port `54322` was not reset or modified. No owner account was opened, signed into, or changed. The only destructive reset was guarded by the independent `.qa/phase-4.1-isolated/.zevunio-disposable.json` marker and targeted the `ZevunioPhase41QA` database on port `56322`. Browser, API, retention, and load tests used synthetic `example.invalid` users and generated images. Performance fixtures and their bookmark were removed after each run.

The existing app received a read-only public smoke check: the landing page returned HTTP 200, the login page rendered, anonymous `/dashboard` navigation redirected to login, and anonymous verification status returned 401. A local screenshot is retained at `.qa/phase-4.1-isolated/original-public-landing.png`. A later sandboxed curl could not reach loopback, so the check was repeated with permitted local execution and returned HTTP 200; the existing app process was not restarted.

## Validation summary

The final full isolated runner completed **11/11 checks successfully**. The Playwright suite discovered and passed **20/20 tests**; two tests without a browser page fixture do not emit per-page diagnostic JSON. A clean marker-verified QA database was prepared before the run, and the final evidence below is from that run.

| Check | Result |
| --- | --- |
| `npm run db:lint` | Passed; no schema lint findings. |
| `npm run db:test` | Passed; 225/225 pgTAP assertions and all three institution importer checks. The assertion plan was updated from 223 to 225 for the two new directory photo-presence assertions. |
| `npm run db:test:api` | Passed; 34/34 local REST and Storage authorization checks. |
| `npm run db:types` | Passed against the isolated local database; generated `admin_student_directory.photo_available` and copied to `src/types/database.types.ts`. |
| Retention integration | Passed; expiry, reservation scheduling, three concurrent claims, confirmed Storage deletion, retry backoff and idempotent orphan cleanup. |
| `npm run lint` | Passed on the full implementation; passed again after the accessible contrast change. |
| `npm run typecheck` | Passed with strict TypeScript; passed again after the accessible contrast change. |
| `npm run build` | Passed with the existing `next build --webpack`; passed again after the accessible contrast change. The nested QA copy emits a Next.js workspace-root warning because it has a second lockfile; the build completes successfully. |
| `npm audit` | Passed; zero vulnerabilities reported. |
| Playwright | Passed 20/20, including full student submission → reviewer approval → discovery visibility, report persistence/de-duplication, and the existing auth, onboarding, verification, admin-profile, saved-opportunity and responsive checks. |
| Authenticated performance | Passed at 1k, 5k, 10k, 25k and 50k opportunities; seven measured samples per operation and size. |

## Browser checklist

This checklist has 33 grouped scenarios. “Tested” counts pass, pass-with-limit, and partial rows. It is distinct from the raw assertion totals above.

| ID | Feature and scenario | Expected result | Actual result and evidence | Status |
| --- | --- | --- | --- | --- |
| QA-01 | Public app smoke and anonymous route protection | Public landing works; protected routes redirect/deny | HTTP 200 landing, login rendered, dashboard redirected to login, verification status returned 401. | PASS |
| AUTH-01 | Invalid student registration | Inline error; no false confirmation | Invalid form remained on signup and showed mismatch feedback. | PASS |
| AUTH-02 | Student signup, Mailpit confirmation, login and recovery | Confirmed identity follows onboarding; reset works | Synthetic student journey confirmed the email through local Mailpit, completed the recovery flow, and retained student-only role. | PASS |
| AUTH-03 | Duplicate signup and wrong-password enumeration behavior | Safe generic response without account disclosure | These exact cases were not independently exercised in the final browser suite. | NOT RUN |
| AUTH-04 | Resend confirmation | Generic response and valid confirmation callback | Resend journey and generic response passed; confirmation led to onboarding. | PASS |
| AUTH-05 | Organiser signup and role boundaries | Onboarding works; selector cannot grant privileged role | Synthetic organiser completed onboarding and evidence submission; database role remained student until reviewer approval. | PASS |
| ONB-01 | Unverified directory search and draft resume | Search remains available before verification; saved form resumes | Browser searched and selected institutions and resumed a saved onboarding draft. | PASS |
| ONB-02 | Custom institution, Class 12, stream, interests and custom preference | Unverified claims save without becoming trusted directory data | Class 12, PCM, custom institution, custom interest and Explore Everything were exercised. Class 11 and every course/branch option were not all traversed in this browser run. | PARTIAL |
| VER-01 | Student evidence validation and pending submission | Invalid/oversized files rejected; valid synthetic image enters review | Malformed image feedback, oversized 413, valid synthetic PNG submission and pending state passed. | PASS |
| VER-02 | Manual/automatic status refresh and network error | Refresh is current, errors are recoverable, polling is bounded | Manual refresh, simulated network failure, successful recovery and administrator decision refresh passed. | PASS |
| VER-03 | Rejection, resubmission and prior-object cleanup | Reviewer reason is student-safe; resubmission replaces prior evidence | Reviewer rejected synthetic evidence, student saw the reason, resubmitted and old object removal was confirmed. | PASS |
| VER-04 | Approval and mandatory profile continuation | Approval appears without signing out; incomplete student remains gated | Reviewer approval refreshed the student page and directed the student to mandatory profile completion. | PASS |
| VER-05 | Expired and revoked verification | Both states deny dashboard access | Browser verified current status copy and protected-route denial for expired and revoked synthetic accounts. | PASS |
| ADMIN-01 | Admin directory, search and student profile | Admin can inspect complete/incomplete records and empty states | Approved incomplete and complete profiles rendered; null collections, absent photo, biography, skills, links and achievements showed empty states. No runtime crash. | PASS |
| ADMIN-02 | All profile verification states and role denials | Admin sees current state; student/organiser cannot view admin detail | Not-submitted, rejected, expired and revoked profile cases and student/organiser route denials passed with freshly bootstrapped fixtures. | PASS |
| PROFILE-01 | Mandatory profile completion and removal regression | Required data gates dashboard; removing photo restores gate | Synthetic profile photo validation/upload, biography, skill, interest, social URLs, completion and photo removal/re-gating passed. | PASS |
| DISC-01 | Student dashboard and Opportunity Radar | Verified complete student sees personalized active listings | Dashboard greeting, recommendation sections, status badges and explanations rendered for a synthetic verified student. Eligibility and authorization are also covered by pgTAP/REST. | PASS |
| DISC-02 | Search, price/deadline filters, details and external link | Results honor tested filters; unsafe placeholder registration is disabled | Search query, paid-only/deadline filters, details and `.invalid` registration disablement passed. | PASS |
| DISC-03 | All search filters, sorts, pagination and empty/error combinations | Server results match every supported filter and sort | REST checks cover key paid/deadline/eligibility cases; the full matrix of location, mode, date, sorting, pagination, empty results and network failures was not traversed. | PARTIAL |
| DISC-04 | Save and remove an opportunity | Bookmark persists across pages and can be removed | Browser saved from detail, opened Saved, then removed. Cross-account bookmark behavior was not separately asserted in the browser suite. | PARTIAL |
| SUB-01 | Student submission form and reviewer queue | Verified student can submit; pending review is visible to reviewer | Synthetic student submitted through the UI; moderator saw the pending row in the review queue. | PASS |
| SUB-02 | Submission approval/rejection and publication visibility | Reviewer decision is row-locked; only approved listing publishes | Moderator approved the synthetic listing; it appeared in discovery and My Submissions as “Approved and published.” Rejection and concurrent duplicate-decision paths were not tested. | PARTIAL |
| REPORT-01 | Opportunity reporting | Report persists, duplicate is safe, listing is not auto-removed | Browser submitted a report, repeated the same report, verified persisted count remained one and the listing stayed visible. A reviewer report queue/visibility workflow is not implemented or tested. | PARTIAL |
| SEC-01 | Anonymous/unverified access, direct REST, private Storage and cross-account checks | RLS and server checks deny unauthorized reads/writes | pgTAP and 34 REST/Storage checks passed, including anonymous/unverified feed, protected profile fields, identity evidence, profile photos and cross-account denial. | PASS |
| SEC-02 | Admin/organiser access, role escalation and publication boundary | Client role claims cannot grant administrator/reviewer rights | Organiser registration remained student-role; ordinary student/organiser admin access was denied. | PASS |
| RET-01 | Document retention and deletion retries | No SQL success before object deletion confirmation | Concurrent claims, leases, actual Storage deletion, retries and orphan cleanup passed in the isolated environment. | PASS |
| PERF-01 | Authenticated discovery/search at 1k–50k records | Measure complete student API operations and inspect plans | 30 operation/scale combinations measured, seven samples each; see performance section. Radar p95 was 3.39s at 50k in this local run. | PASS WITH LIMIT |
| RESP-01 | Dashboard and Explore at 375/390/768/1280/1440 px | No horizontal overflow | Dashboard and Explore passed no-overflow checks at all five widths; mobile dashboard and desktop Explore screenshots retained. | PASS |
| RESP-02 | Every form, admin table, dialog and route at every target width | No clipping/overlap across the complete application | Only representative dashboard/Explore widths were automated. A full responsive audit of all routes and dialogs was not run. | NOT RUN |
| A11Y-01 | Keyboard activation, accessible names and primary text contrast | Core keyboard journey works; measured text meets 4.5:1 | Login and Explore activated by keyboard. Browser computed primary button/link contrast passed after the accessible violet variant was added. | PASS |
| A11Y-02 | Full WCAG/assistive technology audit | No WCAG 2.2 AA or screen-reader violations | No axe/assistive-technology audit was run. Primary-violet text on white was measured at 4.44:1 and corrected to `#6B5CDB` for text/filled controls (5.03:1 on white; 4.74:1 on `#F7F8FC`). | NOT RUN |
| LINK-01 | Whole-site broken-link and external destination crawl | All internal routes resolve and all external URLs are safe | Relevant tested routes and a synthetic `.invalid` destination were checked; no full-site crawl was run. | NOT RUN |
| PRESERVE-01 | Owner data and original app availability | Shared data remains untouched; app remains available | No shared DB reset or account mutation occurred. Port 3000 returned HTTP 200 after a read-only check; isolated tests used only port 56322. | PASS |

**Grouped checklist totals:** 33 scenarios; 29 tested (23 pass, 1 pass with limit, 5 partial), 0 failed, 4 not run. The incomplete items are listed explicitly above and below; this report does not claim full feature coverage.

## Browser diagnostics and screenshots

The QA Playwright fixture captures console errors, uncaught exceptions, failed requests, HTTP error responses, 5xx responses, and top-level navigations into per-test JSON attachments. The final 31-test run emitted 26 diagnostic records: zero uncaught page exceptions and zero HTTP 5xx responses. Two HTTP 400 responses and two matching console errors were expected malformed synthetic-image rejections; two `net::ERR_FAILED` console messages and their request failures came from deliberate outage simulation. Other canceled requests were expected route-navigation aborts. No hydration warning or missing-image 404 appeared. The isolated browser wrapper re-prepares the marked disposable database before standalone browser tests, because immutable moderation rows make account deletion an unsafe fixture-reset strategy. No credentials, tokens, identity images, private paths, or real personal data are included in source-controlled QA artifacts.

The local HTML report and screenshot directory are ignored by Git:

- Full HTML report: `.qa/phase-4.1-isolated/project/playwright-report/index.html`
- Browser screenshots: `.qa/phase-4.1-isolated/project/test-results/`
- Sanitized diagnostics: `browser-diagnostics.json` attached per test in the report.
- Performance data: `.qa/phase-4.1-isolated/performance.json`

Key screenshots include:

- `test-results/phase3.1-student-check-email.png`
- `test-results/phase3.2-class-12-and-other-institution.png`
- `test-results/phase3c-review-queue.png`
- `test-results/admin-student-approved-incomplete.png`
- `test-results/admin-student-complete.png`
- `test-results/phase3.3b-approved-incomplete-profile.png`
- `test-results/phase3.3b-approved-complete-profile.png`
- `test-results/phase3.3b-rejected-verification.png`
- `test-results/phase3.3b-expired-verification.png`
- `test-results/phase3.3b-revoked-verification.png`
- `test-results/phase4-opportunity-radar-desktop.png`
- `test-results/phase4-search-results.png`
- `test-results/phase4-opportunity-details.png`
- `test-results/phase4-saved-opportunities.png`
- `test-results/phase4-student-submission-form.png`
- `test-results/phase4-submission-review-queue.png`
- `test-results/phase4-report-form.png`
- `test-results/phase4-dashboard-mobile-375.png`
- `test-results/phase4-explore-desktop-1440.png`
- `test-results/phase42-duplicate-neutral-confirmation.png`
- `test-results/phase42-class-11-stream.png`
- `test-results/phase42-class-12-stream.png`
- `test-results/phase42-academic-course-matrix.png`
- `test-results/phase42-explore-mobile-375.png`
- `test-results/phase42-admin-students-desktop.png`
- `test-results/phase42-rejected-submission-feedback.png`
- `test-results/phase42-concurrent-review-final-state.png`

All screenshots use synthetic accounts and fictional listings. Private QA artifacts are not committed.

## Security and database findings

- The administrator profile crash root cause was a missing `student_social_profiles` row causing `jsonb_agg(achievements)` to return SQL `NULL`. The RPC now normalizes empty aggregates to JSON arrays; server parsing validates the response shape instead of hiding errors. The admin page supports incomplete records and renders empty states.
- The admin list previously attempted private image requests for profiles without photos. Forward migration `20261216140000_admin_directory_photo_presence.sql` adds only a `photo_available` boolean to the admin-only RPC. It does not expose Storage paths. The shared avatar component skips absent photos and falls back to initials if a private object cannot be loaded.
- A fixed synthetic seed had Storage metadata without matching image bytes; the isolated-only bootstrap now writes a generated fictional image for that seed object. No real profile photo was used.
- Two added pgTAP checks verify the photo flag for seeded complete/missing-photo fixtures. The plan now declares 225 assertions; no assertions or RLS rules were removed.
- An unauthenticated feed, incomplete profiles, expired/revoked verification, role boundaries, private Storage and cross-account restrictions remain denied by server checks and RLS.
- `npm audit` found zero advisories. The dependency set did not change.

## Performance measurements

Conditions: isolated local Supabase, loopback API, authenticated synthetic verified student, 7 timed samples per operation after a warm-up. The complete `search_opportunities` API RPC was used for Radar, keyword, combined filters, pagination and details; saved-list used its authenticated API table query. The separate query-plan sample measured full-text retrieval from the security-invoker `discoverable_opportunities` view.

| Total opportunities | Radar median / p95 (ms) | Keyword p95 (ms) | Combined filter p95 (ms) | Pagination p95 (ms) | Detail p95 (ms) | Saved p95 (ms) | View FTS plan execution (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 197.67 / 217.98 | 145.95 | 79.55 | 297.95 | 73.46 | 4.01 | 16.328 |
| 5,000 | 424.16 / 426.89 | 155.96 | 114.39 | 302.38 | 77.00 | 3.64 | 19.617 |
| 10,000 | 703.54 / 767.16 | 204.92 | 144.54 | 313.11 | 73.80 | 3.94 | 25.350 |
| 25,000 | 1,657.20 / 1,704.15 | 362.84 | 245.73 | 392.19 | 72.47 | 3.22 | 51.783 |
| 50,000 | 3,288.91 / 3,393.78 | 522.68 | 425.14 | 536.10 | 104.81 | 3.69 | 74.335 |

The 50k dataset is a local synthetic stress case. Radar and several search/sort p95 values show a query-scaling risk; there is no product latency SLA yet. Do not treat these loopback measurements as production capacity. Profile the ranking/count path before materially increasing live inventory, and retain the eligibility-first checks.

## Phase 4.1 coverage gaps (historical)

1. Exercise the student submission rejection path, conflicting/concurrent moderation decisions and duplicate-publication prevention. Approval and resulting discovery visibility passed.
2. Add/validate authorized reviewer report visibility; report persistence and duplicate suppression passed, but a report-review queue is not implemented.
3. Exercise duplicate signup and incorrect-password enumeration responses explicitly.
4. Traverse the full search/sort/filter matrix, pagination, empty results and network failure states.
5. Run a full responsive pass over every route, admin table, modal and form at the requested widths.
6. Run an automated WCAG scan and assistive-technology review; the contrast fix covers the identified brand-violet text issue only.
7. Crawl internal links and validate external destinations across all listing states.
8. Profile the complete authenticated recommendation path at larger inventory and decide a latency target; the measured 50k median/p95 was 3.29/3.39 seconds in this loopback setup.

## Phase 4.2 closure results

**Run date:** 2026-12-16

**Branch:** `feature/phase-4-opportunity-discovery`

**Source baseline:** `c97522af4e527ada5a56f9c2e35ef6d1d4c3a299`

**Isolated environment:** `ZevunioPhase41QA`, API `127.0.0.1:56321`, database `127.0.0.1:56322`, app `127.0.0.1:3300`. The independent disposable marker was verified before preparation. Only that database was reset.
**Shared development environment:** The app at `127.0.0.1:3000` received a read-only public smoke check. Its database at `127.0.0.1:54322` was not reset. Five pending migrations (`20261216130000` through `20261216170000`) were applied forward-only there; the three Phase 4.2 additions are `20261216150000`, `20261216160000` and `20261216170000`. No owner account was opened or changed and no private profile data was queried.

The final clean isolated runner completed **13/13 steps**. It executed 230/230 pgTAP assertions, all three institution importer checks, 44/44 REST and Storage checks, the complete retention integration suite, catalog validation for 89 courses and 301 specialisations, 52 exact-result search assertions, local type generation, lint, strict typecheck, the webpack build, `npm audit` (zero known vulnerabilities), all **31/31 Playwright tests**, and authenticated performance measurements. A focused rerun of the login regression also passed. The prior full attempt was blocked by an orphaned QA server on port 3300 and a test race; only the server whose working directory was the isolated QA checkout was stopped, the disposable database was re-prepared, and the final 13/13 run passed. No existing assertion or access-control policy was removed or weakened.

Browser diagnostics from the full run recorded zero uncaught page exceptions and zero HTTP 5xx responses. The HTTP 400 responses were expected invalid-image rejections. Failed request events were expected navigation aborts and the deliberately simulated PostgREST outage. The 245 role/route/viewport measurements found no horizontal document overflow. The role-aware crawl found no same-origin 404/500 responses, and axe reported zero WCAG 2.2 A/AA violations on 16 representative pages. These automated checks do not replace visual overlap review or assistive-technology testing. The isolated Playwright HTML report, screenshots, recordings and failure traces are retained under ignored `.qa/phase-4.1-isolated/` paths.

### Defects found and corrections

- The first production-mode QA browser run exposed a test-environment mismatch: the shared signup helper expected the development-only Mailpit shortcut to appear while `next start` correctly hid it. The tests now assert that the shortcut is absent in the isolated production-mode run, while confirmation and recovery continue to be verified through local Mailpit.
- The same first run showed that the unconditional `NODE_ENV=production` upload block prevented synthetic verification/profile-image workflows from running in the isolated local QA server. The upload gate now permits only the fully marker-verified QA project, requiring its exact project root, marker ID, database container, loopback API endpoint and reserved ports. Deployed production remains disabled. The focused three-flow regression and the final complete suite passed with that restriction.
- An upstream PostgREST outage is exercised through the production-mode server; the interface fails closed and recovers after the local service returns. No production service or owner account was involved.
- The first clean browser run exposed a race in the new login regression: it compared an unchanged generic error before the second server action had completed, then the late response cleared the password before retry. The test now waits for each login POST response and retries with freshly entered synthetic credentials; the focused test and all 31 browser tests passed. Product behavior was unchanged.
- An earlier interrupted test command left a `next-server` process from the isolated checkout on port 3300. Its working directory was verified before it was gracefully stopped. The shared application listener on port 3000 remained running.

### Reconciliation of the original 33 grouped scenarios

“Previous” is the status in the Phase 4.1 table above. “Current” uses the requested status vocabulary. The two blocked rows identify checks that require an unavailable human capability; the report-triage operations are explicitly deferred to Phase 6.

| ID | Previous | Current | Phase 4.2 test, actual result and evidence | Remaining limitation |
| --- | --- | --- | --- | --- |
| QA-01 | Passed | Passed | Read-only smoke: public page HTTP 200; anonymous dashboard redirected to login; no private owner account used. | None found. |
| AUTH-01 | Passed | Passed | Invalid registration remains on the form and displays validation feedback; Playwright. | Production email service is out of scope. |
| AUTH-02 | Passed | Passed | Synthetic student confirmation, recovery, login and later successful login after an invalid attempt; Mailpit and Playwright. | Local Mailpit only. |
| AUTH-03 | Not run | Passed | Duplicate signup gets the same neutral confirmation as a new address; unknown account and incorrect password produce the same generic login error; recovery after failure succeeds. | Error text was checked locally; no production abuse-rate service is configured. |
| AUTH-04 | Passed | Passed | Confirmation resend and callback remain generic, cooldown-protected and lead to the correct onboarding state; Playwright regression suite. | Mailpit only. |
| AUTH-05 | Passed | Passed | Organiser signup and route checks preserve baseline student role; no public role escalation; Playwright and API/RLS tests. | Organiser publication remains a future phase. |
| ONB-01 | Passed | Passed | Unverified search, institution selection and onboarding draft restoration remain covered; Playwright regression. | None found in tested flows. |
| ONB-02 | Partial | Passed | Class 11/12 and all six visible year choices; representative B.Tech, B.Com, BBA, BCA, B.Sc, BA, MBBS and professional course flows; custom course/branch and institution; 89-course/301-specialisation database catalog checks. | Browser sampled representative catalog entries; it did not click every specialisation. Existing longer-duration rows are preserved by schema behavior. |
| VER-01 | Passed | Passed | Synthetic image validation, submission and pending state; covered by retained browser and REST suites. | No real document intake. |
| VER-02 | Passed | Passed | Manual refresh, polling, simulated network failure and recovery; existing browser tests. | Local environment only. |
| VER-03 | Passed | Passed | Rejection feedback, resubmission and cleanup regression; existing browser and retention tests. | No production reviewer operations. |
| VER-04 | Passed | Passed | Approval refreshes current status without relogin; incomplete profile remains gated; existing browser, API and RLS tests. | None found in tested flows. |
| VER-05 | Passed | Passed | Expired/revoked records remain denied by current server/RLS gates; pgTAP, REST and browser regression. | Expiry scheduling still needs production operations. |
| ADMIN-01 | Passed | Passed | Incomplete and complete student records render, including null collections and absent photo; focused administrator profile test plus full Playwright run. | Admin remains restricted to authorized synthetic reviewers in QA. |
| ADMIN-02 | Passed | Passed | Student, organiser, moderator and administrator route groups were crawled; admin profile data remained protected. | None found in tested routes. |
| PROFILE-01 | Passed | Passed | Mandatory profile completion remains a live access gate; removal/incomplete states tested in Playwright and database/API suites. | No change to mandatory fields. |
| DISC-01 | Passed | Passed | One authenticated dashboard RPC returns recommended, closing, recent and upcoming sections; eligibility stays ahead of ranking. | Recommendation ordering is deterministic, not AI-based. |
| DISC-02 | Passed | Passed | Details, deadlines, safe external links and disabled `.invalid` destinations remain covered by Playwright. | No external event site was contacted. |
| DISC-03 | Partial | Passed | 52 exact-result assertions cover keyword, category/type, host, state/city, mode, fee, registration/event dates, eligibility, sorting, combined filters, pagination, invalid ranges and hidden lifecycle rows; browser checks URL persistence, empty state and outage recovery. | None found in the supported filter matrix. |
| DISC-04 | Partial | Passed | Two synthetic verified students independently save the same listing; browser checks account isolation, reload/session persistence and direct REST denial; each can remove only their own bookmark. | No production-scale user load. |
| SUB-01 | Passed | Passed | Synthetic submission appears pending for the reviewer; full browser flow. | Full moderation dashboard remains Phase 6. |
| SUB-02 | Partial | Passed | Approval publishes once; rejection stays unpublished and shows feedback; stale retry, student decision denial and concurrent reviewer decisions leave one consistent final state. 31-test Playwright suite. | Reviewer UI is the existing restricted workflow, not the Phase 6 moderation dashboard. |
| REPORT-01 | Partial | Deferred to Phase 6 | REST/API tests confirm reporter read, authorized reviewer read, cross-account privacy, duplicate-open-report rejection, ordinary update denial with persisted state unchanged, and no automatic hiding. | Report queue and reviewer decision/triage operations are not implemented; do not treat them as complete. |
| SEC-01 | Passed | Passed | Existing 230 pgTAP and 44 REST/Storage runs preserve anonymous/unverified denials, RLS, private storage and account isolation. | External security review remains a launch requirement. |
| SEC-02 | Passed | Passed | Role-boundary and unauthorized publication checks pass; no client metadata grants privilege. | None found in local tests. |
| RET-01 | Passed | Passed | Full isolated retention suite passes concurrent claims, leases, confirmed storage deletion, retries and orphan cleanup. | Backup deletion and production scheduling remain open. |
| PERF-01 | Passed with limitation | Blocked pending owner acceptance | Final clean run: at 50k Radar median/p95 was 480.15/541.94 ms, 84% below the 3,393.78 ms initial p95. In the same run, keyword-search and pagination p95 were 2,955.42 and 2,764.70 ms; previous repetitions also showed Radar p95 above 3 seconds. | The preferred 500 ms Radar target was missed, and high-tail variability remains. The owner has not accepted that risk. Seven samples make p95 the maximum observation; loopback is not a production capacity test. |
| RESP-01 | Passed | Passed | Dashboard/Explore existing mobile checks remain green; responsive fixes also included admin student directory cards. | None in the prior sampled flows. |
| RESP-02 | Not run | Blocked | Role/route/viewport matrix covered 49 route-role combinations at 375, 390, 768, 1280 and 1440 px (245 measurements); no horizontal document overflow. Representative screenshots are retained. | Automated overlap and all clipped-content states were not fully assessed visually across every route. This row is not marked passed. |
| A11Y-01 | Passed | Passed | 16 representative public/student/admin routes had zero axe WCAG 2.2 A/AA violations; keyboard focus and contrast regression passed. | Axe scans are automated checks, not conformance certification. |
| A11Y-02 | Not run | Blocked | The same 16-route axe scan and keyboard checks passed. | No screen reader or other assistive-technology session was available; manual AT review remains unrun. No full WCAG 2.2 AA claim is made. |
| LINK-01 | Not run | Passed | Role-aware crawl checked more than 20 same-origin destinations with no 404/500; external link syntax/HTTPS/credential and `noopener` checks passed without contacting third parties. | The crawl covers links exposed by sampled implemented routes; external destination availability was not probed. |
| PRESERVE-01 | Passed | Passed | Shared DB was not reset; only forward schema migrations, lint and type generation ran there. Port 3000 public smoke passed; no owner profile was read or changed. | Private profile contents were intentionally not inspected as part of preservation verification. |

**Current grouped status:** 33 scenarios: 29 passed, 3 blocked (performance variability pending owner acceptance, responsive visual overlap/clipping review, and assistive-technology review), 1 deferred to Phase 6, 0 failed and 0 not run. The automated performance measurement suite passed; the product performance acceptance gate remains blocked. The blocked checks are not counted as passing.

### Performance before and after

The initial Phase 4 measurement at 50k had Radar median/p95 of 3,288.91/3,393.78 ms. An earlier clean optimized run measured 475.94/496.42 ms. The latest clean full runner measured 480.15/541.94 ms, an 84.0% p95 improvement against the original baseline. Other repeats measured Radar p95 between 711 and 767 ms, and an intermediate repeat reached 3,081 ms. The latest run also had 2,955 ms keyword-search and 2,765 ms pagination p95 values. These are reported as measured; the preferred 500 ms Radar target was missed and the latency variance has not been accepted by the owner.

The detailed tables use the same loopback-only isolated Supabase API, authenticated synthetic verified student, 1k/5k/10k/25k/50k total rows, one warm-up and seven timed samples per operation. Values are median/p95 milliseconds. Seven observations make the reported p95 equal to the maximum observation, so tails are noisy. These were warm runs; cold-start figures were not captured. At each size, seven operations were measured: authenticated Radar, keyword search, combined filters, pagination, detail, saved opportunities and the parallel seven-request dashboard data bundle.

#### Previous clean optimized run

| Opportunities | Radar | Keyword | Combined filters | Pagination | Detail | Saved | Dashboard bundle |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 116.06 / 122.00 | 75.77 / 87.96 | 52.70 / 54.17 | 57.56 / 70.67 | 32.93 / 34.68 | 3.51 / 4.19 | 80.34 / 84.77 |
| 5,000 | 120.85 / 129.85 | 88.96 / 94.76 | 58.19 / 58.80 | 72.46 / 75.41 | 31.51 / 31.75 | 3.12 / 3.37 | 134.71 / 141.95 |
| 10,000 | 132.87 / 137.31 | 113.30 / 121.71 | 67.82 / 71.88 | 93.42 / 96.59 | 33.75 / 35.43 | 3.44 / 4.14 | 201.10 / 210.24 |
| 25,000 | 216.61 / 272.85 | 366.93 / 379.58 | 74.42 / 82.00 | 214.28 / 226.10 | 31.74 / 45.62 | 2.99 / 3.22 | 428.10 / 431.42 |
| 50,000 | 475.94 / 496.42 | 641.00 / 660.68 | 107.88 / 112.96 | 415.41 / 438.78 | 31.37 / 43.67 | 3.55 / 5.34 | 776.93 / 799.07 |

#### Prior idle repeat

| Opportunities | Radar | Keyword | Combined filters | Pagination | Detail | Saved | Dashboard bundle |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 148.76 / 159.56 | 75.42 / 81.31 | 57.30 / 61.59 | 64.36 / 72.14 | 34.50 / 36.79 | 4.20 / 13.20 | 106.25 / 114.82 |
| 5,000 | 114.47 / 174.41 | 407.88 / 422.65 | 59.67 / 64.39 | 74.40 / 87.72 | 35.10 / 37.79 | 3.83 / 6.00 | 140.18 / 156.33 |
| 10,000 | 145.60 / 153.54 | 202.52 / 206.63 | 54.75 / 70.07 | 109.16 / 124.90 | 33.44 / 34.33 | 4.62 / 9.64 | 208.65 / 240.70 |
| 25,000 | 313.99 / 426.05 | 433.60 / 532.79 | 90.19 / 117.43 | 269.18 / 299.06 | 38.76 / 41.28 | 4.27 / 5.85 | 543.31 / 672.44 |
| 50,000 | 605.34 / 767.39 | 802.87 / 1,065.72 | 137.97 / 182.80 | 542.14 / 652.76 | 41.27 / 45.91 | 5.16 / 7.45 | 1,157.44 / 1,468.61 |

#### Latest clean full runner

| Opportunities | Radar | Keyword | Combined filters | Pagination | Detail | Saved | Dashboard bundle |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 105.09 / 119.56 | 83.18 / 96.49 | 54.46 / 59.70 | 56.47 / 71.62 | 33.48 / 34.37 | 3.56 / 3.88 | 81.67 / 84.15 |
| 5,000 | 110.22 / 119.35 | 90.76 / 122.52 | 58.38 / 61.94 | 71.50 / 74.84 | 31.78 / 33.17 | 3.20 / 3.40 | 133.81 / 136.88 |
| 10,000 | 136.63 / 142.73 | 110.28 / 117.51 | 68.33 / 69.37 | 96.05 / 106.72 | 32.26 / 38.50 | 3.25 / 3.37 | 191.66 / 198.90 |
| 25,000 | 307.53 / 313.60 | 404.75 / 422.65 | 123.60 / 126.71 | 179.63 / 275.33 | 32.77 / 43.34 | 3.26 / 3.41 | 417.91 / 428.16 |
| 50,000 | 480.15 / 541.94 | 643.60 / 2,955.42 | 118.10 / 406.97 | 430.38 / 2,764.70 | 38.40 / 52.52 | 3.43 / 3.83 | 770.82 / 800.75 |

At 50k in the latest run, `EXPLAIN (ANALYZE, BUFFERS)` measured the authenticated recommendation RPC function scan at 375.487 ms (23,046 shared-buffer hits, zero reads) and the authenticated full-text discovery plan at 66.493 ms (8,174 hits, zero reads). The multi-sample API p95 values show occasional large stalls in keyword and offset pagination operations despite lower medians. Seven samples make p95 the maximum observation. The initial one-second Radar target was met in this run, but the 500 ms preferred target was not; the search outliers and earlier Radar spikes leave a performance acceptance decision open.

The planner sees the RPC as a function scan, so the plan does not expose all internal statements. Remaining work is to profile nested ranking statements, investigate tail latency in keyword and offset pagination, and repeat on representative hosted hardware before setting any production SLO. No correctness or RLS gate was bypassed to improve latency.

The forward migrations `20261216150000_opportunity_radar_narrow_ranking.sql`, `20261216160000_academic_specialisation_completeness.sql` and `20261216170000_opportunity_dashboard_shared_candidates.sql` narrow candidate ranking, complete catalog integrity checks, and use a single authenticated `SECURITY INVOKER` dashboard RPC while retaining the same live discoverability/RLS gates. No cross-user result cache was introduced. The Supabase SSR client now aborts upstream server requests after 10 seconds so a dependency outage can render an access-safe retry state.

### Artifacts and limitations

- Full isolated HTML report: `.qa/phase-4.1-isolated/project/playwright-report/index.html`.
- Screenshots, traces and redacted browser diagnostics: `.qa/phase-4.1-isolated/project/test-results/`.
- Full scale data: `.qa/phase-4.1-isolated/performance.json`.
- Runner summary: `.qa/phase-4.1-isolated/qa-summary.json`.
- The QA directory, credentials, videos, traces, performance fixtures and database files are ignored and must not be committed.
- Report triage is Phase 6 scope. Screen-reader testing needs an available assistive-technology environment. Responsive visual overlap/clipping review remains a human QA item. These limits prevent claiming complete WCAG conformance or full visual sign-off.

### Phase 4 / Phase 5 readiness

The final automated Phase 4 regression suite and database/API/security checks are green. The latest Radar p95 is 541.94 ms at 50k, while recent repetitions include a Radar p95 above three seconds and latest keyword/pagination p95 outliers near three seconds. The preferred 500 ms target is missed, so performance acceptance remains blocked pending owner review. Two human QA items also remain blocked (visual overlap/clipping review and assistive-technology review); report triage is deferred to Phase 6. **Phase 5 local development is not recommended until the owner accepts or directs remediation of these three blocked items and explicitly authorizes Phase 5.** This work did not start Phase 5. The system is **not ready for public production**: no hosted capacity/SLO review, external security assessment, assistive-technology sign-off, complete report operations, production retention scheduling or launch privacy decisions were performed.

## Local commands

From the repository root:

```sh
npm run qa:isolated:start
npm run qa:isolated:prepare
npm run qa:isolated:test
npm run qa:isolated:browser
npm run qa:isolated:performance
npm run qa:isolated:stop
```

`prepare` resets only the marker-verified disposable project. The regular shared development database must not be reset. The standalone browser command calls `prepare` first, so it also rebuilds only the isolated synthetic database before running. The app and local Supabase service credentials remain in ignored `.qa` files.

## Phase 4.1 completion note (historical)

The Phase 4.1 runner completed 11/11 checks, including 225 pgTAP assertions, 34 REST/Storage checks, retention, lint, strict typecheck, webpack production build, zero-advisory dependency audit, 20/20 Playwright tests and authenticated performance measurements. Phase 4.2 results above supersede its grouped scenario statuses. The shared application was not reset or restarted, and the product owner’s account and approval were not accessed or modified.

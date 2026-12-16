# Zevunio Phase 4.1 QA report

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

The QA Playwright fixture captures console errors, uncaught exceptions, failed requests, HTTP error responses, 5xx responses, and top-level navigations into per-test JSON attachments. Across 18 instrumented browser contexts, the final run recorded zero uncaught page exceptions and zero HTTP 5xx responses. The two HTTP 400 responses were expected rejections of malformed synthetic images. Two console `net::ERR_FAILED` messages came from deliberate request-abort tests; other request-failure events were route-navigation aborts. No hydration warning or missing-image 404 appeared in the clean run. The isolated browser wrapper now re-prepares the marked disposable database before standalone browser tests, because immutable moderation rows make account deletion an unsafe fixture-reset strategy. No credentials, tokens, identity images, private paths, or real personal data are included in source-controlled QA artifacts.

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

## Remaining coverage gaps

1. Exercise the student submission rejection path, conflicting/concurrent moderation decisions and duplicate-publication prevention. Approval and resulting discovery visibility passed.
2. Add/validate authorized reviewer report visibility; report persistence and duplicate suppression passed, but a report-review queue is not implemented.
3. Exercise duplicate signup and incorrect-password enumeration responses explicitly.
4. Traverse the full search/sort/filter matrix, pagination, empty results and network failure states.
5. Run a full responsive pass over every route, admin table, modal and form at the requested widths.
6. Run an automated WCAG scan and assistive-technology review; the contrast fix covers the identified brand-violet text issue only.
7. Crawl internal links and validate external destinations across all listing states.
8. Profile the complete authenticated recommendation path at larger inventory and decide a latency target; the measured 50k median/p95 was 3.29/3.39 seconds in this loopback setup.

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

## Completion note

The final full runner completed 11/11 checks, including 225 pgTAP assertions, 34 REST/Storage checks, retention, lint, strict typecheck, webpack production build, zero-advisory dependency audit, 20/20 Playwright tests and authenticated performance measurements. The shared application was not reset or restarted, and the product owner’s account and approval were not accessed or modified. Phase 4.1 still has the explicit untested/partial items above; this is a green regression run, not a claim that every requested checklist item is complete. Do not begin Phase 5 until the remaining essential coverage is closed and the product owner approves.

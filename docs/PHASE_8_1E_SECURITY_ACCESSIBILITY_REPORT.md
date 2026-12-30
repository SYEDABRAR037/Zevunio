# Phase 8.1E security, accessibility and regression report

## Scope and safety

This review started from commit `49dfa9f7a0f2aa4c0e45f73d53380798ea7eb661` on `feature/phase-8-flutter-mobile-app`. It did not reset or modify a database, access an owner account, start an emulator, install Xcode, contact a live messaging provider, run the large performance benchmark, deploy the application, or begin Phase 9. No migration was created or applied.

Stateful testing was limited by unavailable files in the preserved local QA workspace. The independent marker, environment and synthetic credential files were exposed as File Provider `dataless` placeholders. File metadata was visible while their contents could not be read. The marker-bound test helper could not verify project identity and credentials. No stateful test was attempted by bypassing that guard. The regular database and owner data were not contacted.

## Confirmed findings and disposition

| ID | Severity | Component | Finding and impact | Correction | Regression evidence | Status |
| --- | --- | --- | --- | --- | --- | --- |
| SEC-8.1E-001 | Medium | Student and organisation verification upload routes | Cookie-authenticated multipart writes did not reject a foreign `Origin` before processing upload data. SameSite cookies reduce exposure but do not fully replace an explicit origin check, especially with sibling subdomains. | Both upload entry points now require an exact configured application origin for cookie-authenticated calls. Bearer calls continue through Supabase token validation and user-scoped authorization. | Added a Playwright regression that sends synthetic malformed multipart data to both routes with an attacker origin and expects an early 403. Browser execution is blocked by unavailable marker and credentials. | Fixed in source, browser test not run |
| SEC-8.1E-002 | Low | Private page response caching | Several authenticated profile, notification, referral, signup-confirmation and password-reset routes lacked the proxy's explicit private no-store response headers. | Added these route prefixes to the existing no-store handling. | Added a browser regression for profile, profile completion, notifications and referrals. It was not run because the isolated environment could not be verified. | Fixed in source, browser test not run |
| SEC-8.1E-003 | Low | HTTP response headers | The application configuration did not set baseline MIME-sniffing, framing, referrer or unused browser-feature restrictions. | Added `nosniff`, `DENY`, `strict-origin-when-cross-origin`, and a restrictive camera, microphone and geolocation Permissions Policy. | Added a homepage response-header assertion. It was discovered but not executed in Chromium. | Fixed in source, browser test not run |
| SEC-8.1E-004 | Medium environment risk | Disposable QA database port | A previous read-only container inspection showed the isolated database port published on all host interfaces. Exposure outside the machine depends on host networking and firewall configuration. | No runtime container change was made. This task does not alter the preserved QA environment. | No network reachability test was performed. | Open environment hardening item |
| SEC-8.1E-005 | Low defense-in-depth risk | Content Security Policy | No CSP was found. A safe policy needs testing against Next.js script/style behavior and current external resource usage. | No untested policy was added. | No CSP browser audit was run. | Open, requires compatibility-tested policy |
| SEC-8.1E-006 | Low, source-level authorization inconsistency | Verification upload Authorization parsing | An empty `Authorization` header skipped the upload Origin check while request auth treated the same empty value as absent and could use cookies. No runtime exploit was demonstrated. | Added a shared absent/invalid/Bearer parser. Only well-formed Bearer syntax skips Origin and the token still passes Supabase Auth `getUser`; malformed values cannot fall back to cookies. | Five stateless Node tests passed. Added student and authorised-organiser browser regressions, not executed because the original QA marker is unreadable. | Fixed in source, browser regression blocked |
| PRIV-8.1E-001 | Medium privacy | Existing Git commit metadata | The local reachable history includes author records using consumer email domains. GitHub noreply configuration for future commits does not remove existing author metadata. | The repository-local future commit identity already uses the owner-provided GitHub noreply address. No historical commit was rewritten. | Metadata was counted without printing addresses. | Existing history exposure remains |

## Continuation — 2026-12-29

### Authorization header edge

Source inspection found an inconsistency between `upload.ts` and `request-auth.ts`. The upload route treated any present `Authorization` header as sufficient to skip the cookie Origin check. The request authentication helper used a truthiness check, so an empty header could fall through to cookie authentication. This is a source-level authorization consistency defect. No runtime exploit was demonstrated.

The routes now share a parser that distinguishes an absent header from an empty or malformed header. Only a syntactically valid Bearer header can use the bearer path, and that path still calls Supabase Auth `getUser` before constructing the user-scoped request context. Cookie requests, empty headers and malformed headers require an exact configured Origin before parsing multipart data. A trusted Origin does not make a malformed Authorization header valid.

Five dependency-free Node tests passed for absent/empty/malformed values, bearer token syntax and casing, exact cookie Origin checks, invalid-header behavior and bearer routing. Two additional Playwright scenarios were added for student cookie/bearer behavior and an authorised synthetic organisation member. Their rejected-image cases compare document references before and after requests. The browser scenarios were not executed because the original independent marker and credentials remain unavailable. Existing Phase 8.1D synthetic valid-image journey evidence is historical and was not rerun here.

### QA recovery and service state

The recovered source checkout contains no `.qa` directory. The original QA marker, `.env.local` and `.local-test-credentials.json` remain File Provider placeholders in the preserved Desktop QA path, as established by the earlier bounded metadata inspection. No hydration retry, marker replacement, credential reconstruction or symlink workaround was performed. Docker container names and ports are insufficient to prove the original independent marker or database identity. Database, Storage and migration-ledger checks therefore remain blocked. No request was sent to the regular database at port `54322`.

Read-only Docker inspection found the `ZevunioPhase41QA` database, Studio, Inbucket, Kong/API, Storage, Auth, REST, Realtime, analytics, vector and Postgres-meta containers present. The database and Studio reported healthy, Inbucket and analytics reported healthy, and the Edge Runtime was exited. Docker published API `56321`, database `56322`, Studio `56323`, Mailpit UI `56324`, Mailpit SMTP `56325` and analytics `56327` on both `0.0.0.0` and `::`. This demonstrates all-interface host bindings, not external reachability. No external scan or live configuration change occurred. The app ports `3000` and `3300` had no host listener during the read-only check.

Supabase's local-development guide documents starting a local stack on a Docker network created with `com.docker.network.bridge.host_binding_ipv4=127.0.0.1` and passing that network via `supabase start --network-id`. This procedure was not run because the project marker could not be checked and changing the existing stack would require a separate explicit authorization. Any future procedure must preserve the same verified project ID and named database/Storage volumes, avoid reset or volume-removal flags, and compare mounts, storage objects and migration ledger before and after. See the [Supabase local development guidance](https://supabase.com/docs/guides/local-development).

### CSP and accessibility

Static source review found no configured third-party script or iframe integrations. The app uses same-origin Next assets and API routes, local `blob:` image previews, Supabase API connections and externally sourced opportunity image URLs. No CSP was added. Next.js 16's local guidance says nonce-based CSP requires per-request dynamic rendering, while this app retains static public pages. No report-only or enforced CSP was compatibility-tested against rendered authenticated routes, so CSP remains open.

No rendered accessibility or responsive audit was possible because neither app port had a listener and the QA marker is unreadable. Keyboard interaction, accessible naming, errors, focus, contrast, dialogs, route reflow and role-specific pages remain unverified in this continuation. No screen-reader session or WCAG conformance claim is made.

### Validation in this continuation

| Check | Result | Scope |
| --- | --- | --- |
| `npm run test:request-auth-header` | Passed, 5/5 | Stateless parser and Origin policy tests |
| `npm run lint` | Passed | Full repository ESLint |
| `npm run typecheck` | Passed after narrow permission escalation | Next route type generation and strict TypeScript check |
| `npm run build` | Passed | Next.js 16.5.1 webpack production build |
| `npm audit` | Passed, 0 known vulnerabilities | JavaScript package advisory endpoint; audit required a network-enabled retry |
| `git diff --check` | Passed | Source diff at the time of this check; rerun after documentation edits |
| Playwright test discovery | Five cases listed, discovery command interrupted before exit | No browser test executed |
| Database, REST/Storage, retention, importer, notification, referral and full browser checks | Blocked/not run | Marker/configuration/credentials not readable; no stateful test attempted |
| Flutter analysis/tests | Not run | No Flutter source changed |

No migration or database operation was performed. Phase 8.1 is incomplete. Phase 9 has not started.

No new critical or high-severity application defect was confirmed in the limited source review. That statement is not a penetration-test result or a claim that the full application was dynamically audited.

## Review coverage

The code and project security guidance were reviewed for server-side identity checks, current database role and verification checks, RLS-backed user-scoped data access, protected private media, upload decode and re-encoding, bearer-token use, account-switch cache clearing, external URL validation, webhook body/signature handling, notification provider gating, and referral award/reversal boundaries. The fixes above do not change database grants, RLS, eligibility rules, profile requirements, role assignment or provider activation.

Historical 46/46 REST and Storage checks and 510/510 pgTAP assertions are documented in the Phase 8.1D report. They were not rerun in this continuation. Private verification, profile-photo and opportunity-poster integration tests were not rerun. Production malware scanning, poster orphan cleanup, account erasure, media retention and backup deletion remain unresolved launch requirements.

## Accessibility and responsive review

The WCAG 2.2 AA target remains an engineering goal. No browser, axe or viewport run was possible in this continuation because the QA browser setup depends on the unreadable marker-bound environment and synthetic credentials. Keyboard-only navigation, modal focus behavior, contrast in rendered themes, responsive reflow, touch targets, tables and actual announcements therefore remain unverified here. No TalkBack or VoiceOver session was available or claimed. Flutter source-level widget tests are not assistive-technology evidence.

The new response headers are unrelated to accessibility certification. Do not infer WCAG conformance from lint, typecheck, build, Flutter tests or source inspection.

## Repository and dependency review

The current source snapshot and proposed changes contain 480 non-ignored files. A local pattern review scanned 457 readable text files for private-key blocks, common Supabase and provider credential forms, JWT-shaped literals and absolute owner paths. Binary files and text files above the scan size bound were excluded. Two matches for Supabase secret syntax were in a configuration placeholder and a mobile contract-test input. A separate scan found seven phone-shaped literals only in provider mock/test code. Current tracked text had no consumer-email-domain match. No live credential was confirmed. Gitleaks, TruffleHog and OSV-Scanner were unavailable. A full Git object-history secret scan was not completed.

The current tree had three absolute owner-workspace references in an older QA report. They were converted to relative ignored-artifact wording in the working tree. Existing Git history was not rewritten. A check of 47 reachable commit author records found 11 using a GitHub noreply address. The remaining records include consumer email domains. Those historical addresses remain part of existing commit metadata and were not printed or rewritten. The repository-local commit identity is configured to use the owner-provided GitHub noreply setting for future commits.

`.gitignore` excludes local environment and test-credential files, private upload/evidence directories, backup and database export patterns, signing material, generated mobile packages, build output, logs, and QA/browser artifacts while retaining `.env.example`, migrations, source assets and approved reference data.

`npm audit` reported zero known JavaScript dependency vulnerabilities. It does not cover Dart, Android Gradle or iOS native dependencies. No Dart vulnerability database scanner was available in the environment. Existing Flutter lockfile compatibility and analyzer results are not a substitute for a complete advisory scan. The legacy two-row institution source still has a redistribution-review flag in its provenance documentation. This review did not establish additional dataset licensing rights.

## Validation performed in this continuation

| Check | Result | Scope |
| --- | --- | --- |
| `npm run lint` | Passed | Final run after the organisation-route guard extension and documentation updates |
| `npm run typecheck` | Passed | Final strict TypeScript and Next route type generation run |
| `npm run build` | Passed | Final `next build --webpack` run |
| `npm audit` | Passed, zero findings | JavaScript packages only |
| `git diff --check` | Passed | Final working-tree whitespace and patch check |
| Review communication unit tests | 14/14 passed | Mocked/local unit tests. No external provider was contacted. |
| QA isolation guard unit tests | 3/3 passed | Validated fail-closed environment checks without touching a database. |
| New Phase 8.1E Playwright tests | 3 discovered, 0 executed | Runtime blocked by the unavailable isolated marker and credential file contents. |
| Flutter unit/widget/contract suite | 36/36 passed earlier in this Phase 8.1E work | No Flutter source changed in this continuation. No native runtime was started. |
| Flutter analyze | Passed earlier in this Phase 8.1E work | No Flutter source changed in this continuation. |
| pgTAP, REST/Storage, retention, importer and full Playwright suite | Not run | Marker verification was blocked. The 510/510 and 46/46 results remain historical Phase 8.1D evidence. |

The final application checks completed after the code and documentation edits. The TypeScript generator wrote only generated `.next` files. No database or other local service was contacted.

## SQL inventory reference

The current source has ten pgTAP files. The Phase 8.1D report records the last measured assertion counts. They were not executed during Phase 8.1E.

| SQL file | Last recorded assertions |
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
| **Historical total** | **510** |

## Remaining acceptance requirements

- Use Finder or the File Provider's supported UI to choose Download Now or Keep Downloaded for only the existing QA marker, `.env.local` and `.local-test-credentials.json`. Continue only after their dataless placeholders are materialized, owner-only permissions are confirmed, and the guard verifies the original project. Do not create substitute marker or credential files.
- Rerun the five Phase 8.1E Chromium tests against the existing project without resetting it, then add valid synthetic image upload assertions only with disposable test accounts whose before/after Storage state is checked.
- Run the existing SQL/API/security checks only after the marker helper confirms the project, ports and container. Do not substitute the regular database.
- Complete browser accessibility and responsive audits across the requested role routes and viewports.
- Restrict published QA ports to loopback through an owner-authorized, volume-preserving environment change. Supabase's documented network binding requires stopping and restarting the stack; no such change was made.
- Design and test a CSP, or document a deliberate product security exception.
- Run an appropriate Dart/native dependency advisory scan when available.
- Complete native TalkBack and VoiceOver testing when authorized devices and toolchains are available.
- Continue the outstanding Android/iOS native workflows and shared-backend synchronization. Phase 8.1 remains incomplete, and Phase 9 has not started.


## GitHub Actions implementation status — 2026-12-29

The manual workflow is implemented at `.github/workflows/zevunio-qa.yml`. It targets the default branch `feature/phase-8-flutter-mobile-app`, pins checkout and Node setup actions to commit SHAs, uses standard `ubuntu-24.04`, limits permissions to `contents: read`, disables checkout credential persistence, and does not configure secrets or upload artifacts. The workflow performs a fresh capacity/tool/port/container/migration-inventory preflight. The isolated profile then performs a live harmless Docker loopback-publish test before any Supabase startup. CI-only public-data mode excludes the permission-review CSV and uses the CC0 snapshot plus synthetic fixtures.

GitHub confirms public repository visibility and administrator/push permission for the connected account. Official GitHub documentation lists standard `ubuntu-24.04` public-repository runners as 4 vCPU, 16 GB RAM, 14 GB SSD and free. The current GitHub connector does not expose the repository's Actions enablement switch or runner/billing UI settings.

The workflow is intentionally not represented as passed. It has not been manually dispatched from this session. The workflow dispatch control should appear after the workflow exists on the repository's default branch. The owner should confirm GitHub Actions is enabled and start **Zevunio Phase 8.1E QA** from the Actions tab on `feature/phase-8-flutter-mobile-app`. Until that run completes, evidence is absent for Ubuntu capacity, Supabase image downloads, effective host binding, fresh marker/database identity, migration ledger, SQL/API/worker results, browser suite, rendered CSP compatibility, and rendered accessibility/responsive results. No hosted run URL or screenshots exist yet.

The existing public repository still tracks a curated institution CSV whose redistribution permission is unresolved. Excluding it from the CI temporary checkout prevents this workflow from importing it but does not retract it from Git history or resolve its existing public availability. No history rewrite or file deletion was performed.

No local Docker, Supabase, database, Android, iOS or performance test was started for this work. Phase 8.1E remains pending hosted execution and Phase 9 has not started.

### Local source-only checks for the hosted workflow

The following checks ran without Docker, Supabase, database, native SDK, or local application startup:

- `node --check` passed for `scripts/qa-isolated.mjs`, `scripts/qa-isolated-env.mjs`, `scripts/qa-github-preflight.mjs`, `scripts/test-institution-directory-import.mjs` and `scripts/test-qa-isolated-env.mjs`.
- `npm run test:qa-isolation` passed 11/11, including the new loopback-publish and public-data-only guards.
- `npm run test:request-auth-header` passed 5/5.
- `npm run test:review-communications` passed 14/14. These are local mocked/unit tests, not provider calls.
- Ruby Psych parsed the workflow YAML successfully. A separate attempted Node YAML parse could not run because the `yaml` package is not installed; no dependency was added for this check.
- `git diff --check` passed.

No hosted runner, migration, pgTAP, REST/Storage, retention, full Playwright, rendered accessibility, CSP runtime, web production build, Flutter or native test ran in this continuation. The hosted test status remains pending.

## Final hosted acceptance update — 2026-12-30

The preceding pending-status statements are historical and are superseded by workflow [#9](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52667396623) at commit `770b6d44889b10867b2e11d563073bf17256458c`. The full hosted run passed 20/20 groups and 60/60 Playwright tests, including the report-only candidate CSP route test and the representative automated axe scan. Ten SQL test files passed 510/510 pgTAP assertions, REST/Storage passed 46/46, notifications passed 5/5, and review communication tests passed 14/14.

This provides hosted browser evidence for the candidate report-only policy and automated scans at the tested routes and viewport. No enforced production CSP was deployed or validated. The axe scan does not establish full WCAG 2.2 AA conformance. Keyboard-only and manual assistive-technology testing, Android TalkBack, iOS VoiceOver, and native responsive/accessibility checks remain incomplete. Local Flutter analysis, 36 unit/widget/contract tests, and an Android debug APK build passed after that hosted run. No Android device was attached or launched. Phase 8.1 native acceptance remains open.

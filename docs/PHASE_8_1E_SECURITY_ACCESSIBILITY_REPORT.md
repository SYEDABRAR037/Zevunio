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
| PRIV-8.1E-001 | Medium privacy | Existing Git commit metadata | The local reachable history includes author records using consumer email domains. GitHub noreply configuration for future commits does not remove existing author metadata. | The repository-local future commit identity already uses the owner-provided GitHub noreply address. No historical commit was rewritten. | Metadata was counted without printing addresses. | Existing history exposure remains |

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

- Restore safe readability of the existing QA marker and synthetic credential files, then rerun the exact three new Chromium tests against the already existing project without resetting it.
- Run the existing SQL/API/security checks only after the marker helper confirms the project, ports and container. Do not substitute the regular database.
- Complete browser accessibility and responsive audits across the requested role routes and viewports.
- Review the database port binding and restrict it to loopback through an authorized environment change.
- Design and test a CSP, or document a deliberate product security exception.
- Run an appropriate Dart/native dependency advisory scan when available.
- Complete native TalkBack and VoiceOver testing when authorized devices and toolchains are available.
- Continue the outstanding Android/iOS native workflows and shared-backend synchronization. Phase 8.1 remains incomplete, and Phase 9 has not started.

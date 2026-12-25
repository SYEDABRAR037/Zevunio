# Phase 8 QA report

Validation completed on 2026-12-24 UTC against the marker-protected `ZevunioPhase41QA` project. This report distinguishes compiled source and browser/API coverage from device runtime coverage.

## Phase 8.1 runtime validation update — 2026-12-25

This dated update supersedes the historical Android and iOS runtime rows below. Phase 8.1 is **partially validated**: the native Android development flow ran on an ARM64 API 36 emulator, while iOS remains blocked by the missing full Xcode installation.

| Area | Phase 8.1 result |
| --- | --- |
| Android environment | Pixel 7 profile AVD `ZevunioPhase81Pixel`, Google APIs ARM64 Android 16/API 36; ADB device `emulator-5554`; Flutter recognized the device. |
| Android APK | Built, installed, and launched. `adb install -r` returned `Success`; `am start -W` returned `Status: ok`, `LaunchState: COLD`, `TotalTime: 8974 ms` (one debug-emulator observation, not a percentile). |
| Android integration | One real-device integration scenario passed against the isolated API and Next.js app: wrong-password feedback then successful login, authenticated Radar, Explore results, opportunity details and action controls, Saved, Notifications, notification preferences, referral and points-history screens, serialized secure-session persistence, private profile-photo retrieval, skills display, logout and cross-account profile isolation. The run read screens and account data; it did not mutate notification, referral, profile or bookmark records. |
| Flutter checks | 13/13 unit/widget/contract tests passed; `flutter analyze --no-pub` reported no issues. |
| Browser/database regression | Clean full isolated runner passed 14/15 steps. 457 pgTAP, 3 importer, 44 REST/Storage, 5 notification, 52 search-matrix and 2 retention checks passed. One of 47 Playwright cases failed once with an institution-search RPC statement timeout (`57014`); a clean focused rerun passed 1/1. This remains a full-suite load/timeout limitation, not a clean 15/15 result. |
| Web quality | Root lint, strict TypeScript, webpack build and `npm audit` passed after the mobile changes; `npm audit` found zero vulnerabilities. |
| iOS | Blocked. `xcode-select -p` still points to Command Line Tools, `xcodebuild` requires full Xcode, no Simulator runtime exists, and CocoaPods is absent. No iOS build or runtime test was produced. |
| Data preservation | Only the marker-verified disposable QA DB on port 56322 was prepared/reset. The regular DB on 54322 and the owner's account were not accessed or modified. No migration was added. |

The full-run timeout occurred in the unverified-student institution search test while the browser suite was under load. The API returned HTTP 503 after PostgreSQL reported `57014`; the same scenario passed in a clean focused rerun. No schema or access-policy change was made from this single transient result.

### Android artifacts and screenshots

- APK: `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk` (ignored local QA artifact, built with the isolated QA endpoint and public client key).
- Actual native screenshots: `.qa/phase-4.1-isolated/native-evidence/android/` (ignored): `launcher.png`, `standalone-launch.png`, `welcome.png`, `login.png`, `opportunity-radar.png`, `explore.png`, `opportunity-details.png`, `saved.png`, `notifications.png`, `notification-preferences.png`, `referrals.png`, `points-history.png`, `student-profile.png`, and `account-switched-profile.png`.
- The Android app was installed and launched on the AVD. The integration test did not submit documents, register accounts, change profiles, or create opportunity data. It used the existing synthetic verified accounts and read their synthetic profile data.

### Defects found and corrected

1. `SecureSessionStorage.accessToken()` returned the extracted raw JWT, but Supabase Flutter's recovery path passes this value to `recoverSession()`, which expects the serialized session JSON. On a later process startup this raised a `FormatException` and discarded session restoration. The store now returns only a validated serialized session record and clears malformed values; unit tests cover both valid records and raw/incomplete values. The Android integration now verifies the serialized record after login.
2. The mobile model enabled registration for credential-bearing or trailing-dot `.invalid` URLs even though the click handler later rejected some of them. A shared HTTPS destination validator now rejects credentials, empty hosts, and normalised `.invalid` hosts before enabling the action. Contract tests cover these cases.
3. The mobile QA wrapper checked the Supabase marker but not whether the isolated Next.js API was listening on port 3300. A missing app server produced a profile error during native testing. The wrapper now performs a bounded HTTP 200 preflight and prints the exact start command on failure.

### Remaining Phase 8.1 limitations

The native test does not cover registration/confirmation, password reset, academic onboarding, ID upload, profile completion, filter combinations, bookmark mutation, notification mutation, referral attribution or reward mutation, or web/mobile synchronization. It opened implemented Explore, detail, Saved, Notifications, preferences, referral and points screens with real backend reads. After the integration run, ADB installed the normal QA APK and cold-launched it; the app restored a signed-in synthetic student and rendered that student's private profile. This is one observed cold-start restoration, backed by the session serialization unit and on-device persistence assertion, not a repeated lifecycle matrix. TalkBack and VoiceOver were unavailable. Debug startup logged skipped frames on this emulator; this is not a release performance measurement. iOS, cross-platform synchronization, device accessibility and the remaining native workflows are not run.

**Readiness:** Android local development is ready for continued emulator work. Phase 8.1 is not complete across platforms; iOS needs full Xcode and an available simulator runtime. Phase 9 and public production/store readiness have not started.

## Phase 8 baseline summary (2026-12-24)

| Area | Result |
| --- | --- |
| Full isolated QA runner | 15/15 steps passed after a clean QA-only preparation. |
| Database | 457/457 pgTAP assertions, three institution importer checks and database lint passed. |
| REST and Storage | 44/44 authorization checks passed. |
| Browser | 47/47 Chromium tests passed. The new mobile bearer-token API contract test passed. |
| Retention and notifications | Two retention checks, five notification integration checks and eight notification benchmark operations passed. |
| Search and academic catalog | 52 search assertions passed. Catalog validation covered 89 course codes, 14 higher-secondary streams and 301 general specialisations. |
| Web quality | Lint, strict TypeScript, webpack production build and `npm audit` passed. npm audit reported zero vulnerabilities. |
| Flutter | Six unit/widget/contract tests passed. `flutter analyze` reported no issues. |
| Android | ARM64 debug APK compiled with isolated QA public configuration. No Android emulator or physical device was available for installation or launch. |
| iOS | Blocked because full Xcode and CocoaPods are not installed. No simulator build or device test ran. |

## Toolchain and environment at the Phase 8 baseline

- macOS 15.8.3 on Apple Silicon ARM64
- Flutter 3.44.2 stable and Dart 3.12.2
- Android SDK 37.0.0, Build Tools 37.0.0, emulator tooling 36.6.11 and Java 25.0.1
- Android SDK licenses accepted
- Android devices discovered by Flutter were macOS and Chrome only
- Active Apple developer directory was `/Library/Developer/CommandLineTools`
- `xcodebuild -version` reported that full Xcode is required
- Flutter Doctor reported CocoaPods missing

The Android 36 Google APIs ARM64 system image installation was attempted through the SDK manager after checking the existing SDK. It produced no image files or progress after several minutes and was stopped. No Android runtime claim is based on that attempt.

## Mobile implementation covered

The Flutter project is under `apps/mobile`. Development IDs are `com.zevunio.mobile.dev` for Android and iOS, with the `zevunio-dev://auth/callback` development scheme.

The default Flutter launcher icon was replaced with a small compass mark drawn from Zevunio's existing violet and midnight palette. The source is `apps/mobile/assets/zevunio_app_icon.svg`, and `npm run mobile:icons` regenerates Android densities, the iOS icon set and launch assets using the already-installed `sharp` dependency.

Implemented route groups include welcome, login, sign-up, email confirmation, resend, password recovery and reset, current access gate, student onboarding, verification status and submission, profile completion, home, Explore, saved opportunities, opportunity details, opportunity submission and submission history, notifications, notification preferences, referrals, Z Points history, profile and settings. Organiser and administrator accounts receive the web-workspace explanation rather than native publishing or moderation access.

The app uses the existing Supabase Auth, PostgreSQL and Storage service. Student permissions and eligibility remain server-authoritative. Supabase sessions and PKCE state use platform secure storage. Supabase client credentials are publishable only. The Flutter client has no service-role credential and no separate database.

`src/lib/supabase/request-auth.ts` adds a server-only request context that verifies a native bearer access token with Supabase Auth before returning a user-scoped client. Existing profile-photo and verification upload routes now accept this verified bearer transport while retaining their cookie path, current database checks, RLS, local-only intake gates and image validation. The browser contract test rejects an invalid token and confirms a verified synthetic token reaches ordinary request validation. The test does not upload an identity document.

No database migrations were added or applied. Mobile features reuse existing RPCs, tables and server routes.

## Test results at the Phase 8 baseline

The final clean runner summary is stored locally at `.qa/phase-4.1-isolated/qa-summary.json`. Its 15 successful steps were database lint, database tests, REST/Storage tests, notification integration, notification performance, academic catalog validation, search matrix, type generation, retention integration, lint, typecheck, webpack build, npm audit, Playwright and authenticated opportunity performance.

| Suite | Executed | Result |
| --- | ---: | --- |
| pgTAP | 457 | 457 passed |
| Institution importer | 3 | 3 passed |
| REST and Storage | 44 | 44 passed |
| Notification integration | 5 | 5 passed |
| Search matrix | 52 | 52 passed |
| Retention integration | 2 | 2 passed |
| Playwright | 47 | 47 passed |
| Flutter unit/widget/contract tests | 6 | 6 passed |
| Flutter analyzer | — | No issues found |
| Full isolated QA runner | 15 steps | 15 passed, 0 failed |

The runner was first invoked after an earlier browser run had left three synthetic published opportunities. One exact-count pgTAP assertion then observed five rows where its clean-fixture expectation was two. This was test-state drift. The runner was stopped, only the marker-verified disposable QA project was prepared again, and the complete runner then passed 15/15. No shared-database state was targeted.

## Performance measurements

Measurements are local loopback API timings. Each operation had one uncounted warm-up request and seven measured requests. The benchmark inserts and removes clearly labelled synthetic rows and deletes its synthetic bookmark. The final full-run values are below. They are not production capacity estimates and do not include cold-device startup, cellular latency, browser scrolling or memory measurement.

| Opportunities | Operation | Median ms | p95 ms |
| ---: | --- | ---: | ---: |
| 1,000 | Opportunity Radar | 163.75 | 176.76 |
| 1,000 | Keyword search | 134.30 | 136.87 |
| 1,000 | Combined filters | 112.17 | 128.80 |
| 1,000 | Pagination | 108.82 | 134.11 |
| 1,000 | Opportunity detail | 45.91 | 51.97 |
| 1,000 | Saved opportunities | 3.67 | 3.95 |
| 1,000 | Dashboard data bundle | 93.29 | 98.66 |
| 5,000 | Opportunity Radar | 162.80 | 169.53 |
| 5,000 | Keyword search | 144.06 | 168.90 |
| 5,000 | Combined filters | 114.91 | 127.16 |
| 5,000 | Pagination | 123.04 | 126.91 |
| 5,000 | Opportunity detail | 42.64 | 43.19 |
| 5,000 | Saved opportunities | 3.24 | 3.49 |
| 5,000 | Dashboard data bundle | 141.80 | 153.00 |
| 10,000 | Opportunity Radar | 182.97 | 223.13 |
| 10,000 | Keyword search | 177.47 | 588.54 |
| 10,000 | Combined filters | 104.40 | 117.16 |
| 10,000 | Pagination | 132.10 | 181.05 |
| 10,000 | Opportunity detail | 45.15 | 56.72 |
| 10,000 | Saved opportunities | 3.38 | 3.67 |
| 10,000 | Dashboard data bundle | 205.63 | 208.34 |
| 25,000 | Opportunity Radar | 262.19 | 291.68 |
| 25,000 | Keyword search | 675.52 | 706.38 |
| 25,000 | Combined filters | 122.17 | 151.89 |
| 25,000 | Pagination | 237.60 | 271.19 |
| 25,000 | Opportunity detail | 42.78 | 43.72 |
| 25,000 | Saved opportunities | 3.37 | 3.95 |
| 25,000 | Dashboard data bundle | 430.82 | 444.75 |
| 50,000 | Opportunity Radar | 422.38 | 482.99 |
| 50,000 | Keyword search | 929.11 | 1,012.79 |
| 50,000 | Combined filters | 166.10 | 219.77 |
| 50,000 | Pagination | 415.45 | 499.09 |
| 50,000 | Opportunity detail | 45.91 | 66.14 |
| 50,000 | Saved opportunities | 3.42 | 3.58 |
| 50,000 | Dashboard data bundle | 804.57 | 842.52 |

At 50,000 rows, the authenticated recommendation RPC plan was a `Function Scan` with 348.452 ms measured database execution and 25,983 shared buffer hits. The discovery text query plan took 11.520 ms and recorded zero shared reads. Opportunity Radar p95 was 19.7% lower than the immediately preceding 601.65 ms measurement. It was 7.4% above the earlier 449.51 ms measurement, showing local-run variability. The final full run met the proposed 500 ms Radar p95 target. Keyword search remained just over one second at p95.

## Android artifact and iOS blocker at the Phase 8 baseline

The final debug APK was built with the QA marker, the QA project's public publishable key and Android Emulator host mappings. It is local and ignored by Git.

`apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`

The build is not device integration evidence. No mobile screenshots were captured because no Android emulator or iOS Simulator could be launched. The Playwright HTML report and synthetic browser screenshots are available locally under `.qa/phase-4.1-isolated/project/playwright-report/` and `.qa/phase-4.1-isolated/project/test-results/`. These artifacts are ignored and must not be committed.

To proceed with iOS after the owner's Xcode installation, select the full developer directory, complete Xcode first launch and license setup, install an iOS Simulator runtime, then run Flutter Doctor and add CocoaPods if required. Device integration should then cover authentication callbacks, onboarding, verification, profile completion, discovery, bookmarks, notifications, referrals and account switching.

## Security, data preservation and limitations

- No new database migration was required.
- Mobile access uses verified bearer identity and user-scoped backend operations. Existing RLS and current verification/profile gates remain authoritative.
- Identity and profile image intake remain local-only. No real documents or photos were used.
- The isolated database was reset only after verifying `ZevunioPhase41QA` and its reserved ports. The shared database on port 54322 was not reset or modified. The owner's account was not accessed, copied, or changed.
- The regular website on port 3000 returned HTTP 200 when checked through the permitted loopback execution context. No account was signed into.
- No cross-platform mobile/device synchronization run was possible without a device. Its behavior remains unverified.
- The Dart SDK exposes no `pub audit` command and `osv-scanner` was unavailable. `flutter pub outdated --no-transitive` found direct dependencies at their newest resolvable versions. The SDK pins `intl` at 0.20.2. The unused direct `cupertino_icons` dependency was removed. This review is not a CVE database scan.
- There was no TalkBack or VoiceOver run. Flutter widget tests and web axe tests do not establish full native WCAG conformance.
- Production identifiers, signing, email/push services, live media intake, legal/privacy review, under-18 safeguards and store release remain out of scope.

## Defects corrected

1. The generated Android package path used `in` as a Dart/Kotlin package segment, which is a language keyword. Android and iOS development IDs and the Android source path now use `com.zevunio.mobile.dev`.
2. Local picked-image previews used a network image widget. They now read the selected file locally.
3. Dart analysis found style diagnostics, an unused taxonomy field and two async context checks. Mechanical fixes and targeted cleanup produced a clean analyzer run.
4. Mobile upload requests could not use the web-only cookie context. The server now validates Supabase bearer tokens and keeps data operations user-scoped. The Playwright API contract covers invalid and valid synthetic bearer requests.
5. The first clean-run attempt exposed accumulated synthetic QA rows. Re-preparing only the disposable environment restored fixture isolation and the final full suite passed.

## Readiness at the Phase 8 baseline

Android source, Flutter tests and a development APK are ready for emulator runtime validation once an ARM64 image or device is available. Android device readiness is not established. iOS development remains blocked by Xcode setup. Phase 8 is not fully validated for mobile release, Phase 9 has not started, and no production or store-readiness claim is made.

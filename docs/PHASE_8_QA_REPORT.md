# Phase 8 QA report

Baseline validation was completed on 2026-12-24 UTC, with Phase 8.1 continuation results refreshed on 2026-12-26 against the marker-protected `ZevunioPhase41QA` project. This report distinguishes compiled source and browser/API coverage from device runtime coverage.

## Final student journey attempt — 2026-12-28

| Checkpoint | Status | Evidence |
| --- | --- | --- |
| Isolated QA targeting | Passed | `ZevunioPhase41QA` marker and reserved API/database/app ports were checked before stateful synthetic QA setup. API and app root returned HTTP 200 on ports 56321 and 3300. No shared-database operation or owner-account access occurred. |
| Journey implementation | Implemented, partially exercised | `qa_student_journey_test.dart` and its host-side coordinator include Android registration, Mailpit callback, canonical onboarding, native verification picker/upload, web admin review, profile completion, synchronization, referral qualification and revocation. Only the completed checkpoints below are evidenced. Admin credentials remain host-side. |
| Flutter static checks | Passed | On 2026-12-28, format verification reported no changes, `flutter analyze` reported no issues, `flutter test --no-pub` passed 36/36, both runner files passed `node --check`, and `git diff --check` passed. |
| Repository lint/typecheck | Blocked / not run | Earlier `npm run lint` and targeted ESLint attempts stalled without progress. Typecheck was not reached. No web application source changed in this continuation. |
| Android journey build and install | Passed | The ignored arm64-only QA source copy built in 31.2 seconds and installed on `ZevunioPhase81Pixel` / `emulator-5554`. The existing root APK was not the build target. |
| Android student journey | Partial, stopped at native picker | A fresh synthetic user registered, confirmed through Mailpit and the native callback, searched and selected AIT, selected `1st Year`, B.Tech and Computer Engineering, and saved onboarding. Persisted academic claims remained unverified. `get_opportunity_dashboard` was denied with SQLSTATE `42501`, as required. The run opened the native verification picker but did not return after selection. |
| Native picker diagnosis | Blocked by emulator runtime | A captured emulator screen shows “System UI isn't responding” above the Android photo picker. The exact system-level ANR cause is undetermined. The run stopped before image upload. Evidence: `.qa/phase-4.1-isolated/native-evidence/android/journey-verification-picker-failure.png`. |
| Student journey persisted state | Partial / not complete | No verification image reached Storage, no admin decision occurred, and profile completion, referral award/reversal, web/mobile synchronization and revocation were not demonstrated. Isolated QA may contain synthetic records from partial runs. |
| Journey screenshots | Partial evidence | Earlier synthetic screenshots document registration confirmation, institution search and year options. The new picker failure screenshot documents the blocking emulator state. All remain ignored under `.qa/phase-4.1-isolated/native-evidence/android/`. |
| Data preservation | Passed | The root debug APK retained its recorded inode, size and modification time. No regular database reset/migration, owner login, or owner-data mutation occurred. Partial Gradle output remains in ignored QA state and was not cleaned. |

**Disposition:** Phase 8.1 remains incomplete. The latest run verified native registration and confirmation, persisted academic claims, and correct unverified-user denial. It stopped before verification upload because the emulator displayed a System UI ANR over the photo picker. The cause remains unknown. Verification, profile completion, referral qualification, full synchronization and revocation are not passed. Avoid more attempts on this unresponsive emulator until its runtime stability is addressed. The 50,000-row opportunity-search timeout, cold-start callback coverage, assistive-technology coverage and iOS validation remain outstanding.

## Android picker recovery and smoke follow-up — 2026-12-28

| Check | Result | Evidence |
| --- | --- | --- |
| AVD recovery | Cold boot completed without loading Quick Boot state. No emulator data was wiped. | `ZevunioPhase81Pixel`, Android 16/API 36, ARM64, emulator 36.6.11.0. |
| Runtime diagnosis | System UI instability reproduced in the native picker. Exact Android ANR cause remains unknown. | Emulator startup reported 4596 MiB available versus 5120 MiB for hardware graphics and selected SwiftShader/llvmpipe software rendering. AVD config is 2 GiB RAM with GPU disabled. The host has 16 GiB RAM. Clean shutdown later emitted `glTexImage2D` and context-restore errors. These observations suggest graphics/runtime instability but do not prove the cause of the ANR. |
| Fixture indexing | The runner staged unique synthetic images before launch and queried exact filename/path rows from MediaStore. | Initial attempts exposed Android shell filter quoting in the test harness. The filter was corrected and exact-row verification passed before app launch. |
| Picker automation | Updated to use current resumed activity/current focus, semantic album/image targets, per-command ADB timeouts and cancellation, explicit ANR detection, and no blind-coordinate fallback. | `scripts/mobile-qa-student-journey.mjs`. |
| Focused smoke | Failed on its first intended image selection after Android System UI ANR detection. **0/3 selection/preview cycles passed.** | Local failure metadata `.qa/phase-4.1-isolated/native-evidence/android/picker-selection-failed.json`. A new screenshot could not be captured after ADB became unresponsive. Previous ANR screenshot `.qa/phase-4.1-isolated/native-evidence/android/journey-verification-picker-failure.png`. |
| Backend effects | No upload, database write, review decision, profile edit or referral change occurred during the picker-only smoke. | The smoke uses `VerificationScreen` with a local fake status repository and intentionally never taps Submit. |
| Flutter checks | `flutter analyze` passed; `flutter test --no-pub` passed 36/36. Formatting and Node syntax checks passed. | Commands were run after the smoke scenario and runner were added. |

**Disposition:** The cold boot was a bounded recovery attempt. The picker-only smoke reproduced System UI instability. The emulator was stopped with SIGINT after it stopped answering ADB diagnostics. Stop testing this path on the current AVD. Recommend an authorized physical Android device or a stable emulator/runtime before resuming the full journey. No checkpoint continuation was used. Phase 8.1 remains incomplete.

## Phase 8.1 continuation results — 2026-12-26

This report contains historical Phase 8 validation as well as the later continuation. The six-target Android suite and 14/15 isolated runner results below are historical baseline evidence, not the latest run. In the most recent continuation, the focused native authentication scenario passed after callback and recovery-flow fixes, Flutter analysis passed, and all 13 Flutter unit/widget/contract tests passed. A new sequential six-target attempt passed `qa_runtime_test.dart`, then stalled without returning a result in `qa_mutations_test.dart`; the run was stopped before the remaining four targets. The complete Android suite therefore remains partial. The 50,000-row authenticated keyword-search timeout (`57014`) is unresolved. iOS remains blocked by unavailable full Xcode. Phase 8.1 is incomplete.

### Latest continuation correction — 2026-12-26

- Passed: focused `qa_auth_registration_test.dart` 1/1, including synthetic registration, local Mailpit confirmation and resend, already-running-app confirmation callback, recovery callback, password update, logout and login with the updated synthetic password.
- Passed: `flutter analyze` and Flutter unit/widget/contract tests, 13/13, after the final immediate-navigation correction.
- Partial: sequential Android suite. Runtime target passed; mutations target stalled and was interrupted without a test result; four targets were not run.
- Not rerun: full backend/REST/Storage, retention, Playwright, institution/search matrix and performance runner. Their earlier passing results remain historical only.
- Unresolved: 50,000-row authenticated opportunity keyword search timeout; no query/index/RLS change was made.
- Dependency audit: the sandboxed `npm audit` attempt could not resolve `registry.npmjs.org` (`ENOTFOUND`). A read-only retry with approved network access completed and reported zero vulnerabilities in the npm dependency tree. This does not audit Dart/native dependencies.
- Blocked: iOS build and runtime because full Xcode and Simulator are unavailable.
- Storage: owner-approved cleanup removed only the isolated QA-copy mobile `.dart_tool` (~1.2 GiB), isolated QA-copy `build` (~823 MiB), and generated `apps/mobile/build/flutter_driver_commands_0.log` (~244 MiB). The latest check showed about 4.1 GiB available, so no further resource-heavy suite or Xcode download was started.
- Data safety: no shared database reset or migration, owner account access, or private-data copy occurred. The isolated QA marker was checked before stateful native testing.
- Latest native artifacts remain ignored under `.qa/phase-4.1-isolated/native-evidence/android/`. The root debug APK remains at `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`.

| Area | Actual result |
| --- | --- |
| Android toolchain | Flutter 3.44.2, Dart 3.12.2, Android SDK/Build Tools 37.0.0, emulator 36.6.11, Java 25.0.1. The `ZevunioPhase81Pixel` Pixel 7-profile AVD booted as Android 16/API 36, Google APIs ARM64, ADB `emulator-5554`. |
| Android install and launch | The ARM64 debug APK built and installed. ADB confirmed `com.zevunio.mobile.dev/.MainActivity` as the resumed foreground activity and captured an actual 1080×2400 native landing screen at `.qa/phase-4.1-isolated/native-evidence/android/phase-8-1-continuation-runtime.png`. No app crash marker was found. An earlier `adb am start -W` call was blocked by the sandbox's ADB socket restriction. The host-level ADB retry confirmed the app process and foreground activity. Exact APK path is `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`. |
| Android integration | All 6/6 independent native targets passed in `.qa/phase-4.1-isolated/mobile-integration-final-suite.log`: runtime, access gate, mutations, submission/report, registration/auth and onboarding. The new onboarding journey selected a custom institution, Maharashtra, Class 11 and Science, enabled Explore Everything and the adult-pilot acknowledgement, saved through the normal UI, then checked persisted unverified academic claims and denied discovery. It also asserted exactly six standard year/class options. Existing targets cover protected Radar/Explore/details/profile/photo reads, account switching, rejected-student access denial, bookmark and notification mutations, pending submission and duplicate-report protection, and signup validation, confirmation UI, Mailpit receipt, resend cooldown and generic recovery feedback. The suite does not exercise all course/year combinations or all verification/profile/referral workflows. |
| Android lifecycle timing | Five cold debug-emulator `am start -W` samples: 6,311, 5,992, 5,955, 6,418 and 5,240 ms (median 5,992 ms; range 5,240–6,418 ms). Five warm foreground resume samples: 930, 699, 154, 409 and 139 ms (median 409 ms; range 139–930 ms). A five-sample tail percentile is not meaningful. Debug/software-rendered AVD results are not production-device estimates. |
| Flutter checks | `flutter analyze` found no issues. `flutter test` passed 13/13 unit/widget/contract tests. |
| Institution search | 17/17 authenticated directory searches passed. Median 281.9 ms, p95 and maximum 435.0 ms in the sequential loopback run. Tested Army Institute of Technology, AIT, Pune, IIT Bombay/Madras/Hyderabad, Delhi University, VIT, Anna University, Andhra University and JNTU variants. This is separate from the opportunity keyword-search timeout. |
| Full isolated suite | 14/15 runner steps passed: DB lint, 457 pgTAP, 3 institution-importer checks, 44 REST/Storage checks, 5 notification checks, 8 notification benchmark operations, academic catalogue validation, 52 search assertions, type generation, 2 retention checks, lint, strict typecheck, webpack build, npm audit and Playwright 47/47. Only the opportunity performance matrix failed at 50,000 rows when keyword search returned `57014`. The latest Playwright run itself passed in the full runner. |
| npm audit | Passed with zero reported vulnerabilities in the JavaScript lockfile. This says nothing about Dart or native dependency CVEs. |
| iOS | Blocked. Fresh `flutter doctor -v` reports incomplete Xcode. Active developer directory is `/Library/Developer/CommandLineTools`; `xcodebuild` requires full Xcode and `xcrun simctl` is unavailable. No Simulator runtime or CocoaPods is installed. The current filesystem check showed about 4 GiB available, so no Xcode installation was attempted. No iOS build, install, runtime test, synchronization check or screenshot exists. |
| Data and shared site | State-changing QA ran only against the marker-protected project `ZevunioPhase41QA` at database port 56322. No regular database reset, owner-account access or owner-data change occurred. No migration was applied to the regular database. The regular website landing page at `http://127.0.0.1:3000/` returned HTTP 200 during this check. |
| Dart advisory review | `flutter pub get --offline` resolved the existing lockfile without reporting a package advisory. Current Flutter package advisories for `image_picker_android` and `shared_preferences_android` list patched versions 0.8.12+18 and 2.3.4. The lockfile contains 0.8.13+26 and 2.5.5. `file_selector_android` is absent. Neither OSV Scanner nor Trivy is installed, so this is a targeted advisory review rather than a comprehensive vulnerability scan. |

### Android scenario detail

The integration wrapper runs each scenario separately so one failure does not skip later checks.

| Scenario | Result and persisted evidence |
| --- | --- |
| `qa_runtime_test.dart` | Passed synthetic sign-in, protected discovery reads, opportunity detail, profile and private-photo retrieval, secure session record persistence and account switching without showing the prior account's name. |
| `qa_access_gate_test.dart` | Passed. Rejected synthetic student remained outside Opportunity Radar and protected search. |
| `qa_mutations_test.dart` | Passed. Bookmark state changed and was restored. Notification preference changed and was restored. A notification was marked read, mark-all-read updated unread count, and the synthetic row was restored for test isolation. |
| `qa_submission_report_test.dart` | Passed. A fictional student submission persisted as `pending_review` and remained undiscoverable. Repeating the same report returned the existing report and did not create a second one. |
| `qa_auth_registration_test.dart` | Passed in a focused Android run after fixing resend cooldown behavior. Invalid fields did not display success. Duplicate registration stayed generic. A fresh `example.invalid` signup opened confirmation, its message was found in isolated Mailpit, resend feedback stayed generic and entered a disabled 60-second cooldown, and password-recovery feedback did not disclose account existence. The test did not open an email callback, reset a password or finish onboarding. |
| `qa_onboarding_test.dart` | Passed. Saved a custom synthetic junior-college claim through native onboarding, chose Class 11 and Science, persisted location and Explore Everything, and confirmed database state remained unverified with no canonical college or verified academic snapshot. The six visible class/year labels were asserted. |

This is useful native runtime evidence, not complete native workflow coverage. Existing screens alone are not counted as workflow validation. Remaining Android coverage includes opening confirmation and recovery links, completing password reset, full academic-level/course/specialisation journeys, draft restoration, native ID picker and upload, reviewer approval/rejection/resubmission, profile-photo upload and edit, invalid/expired callbacks, full notification preference/archive synchronization, referral attribution and qualification/reversal, and the complete web/mobile synchronization matrix. Admin-only and organiser-only account handling is not fully exercised on Android. iOS has no native coverage because its toolchain is unavailable.

### Native implementation completeness inventory

| Area | Current evidence | Assessment |
| --- | --- | --- |
| Authentication | Native sign-in, invalid password followed by successful recovery, duplicate registration handling, fresh registration, confirmation UI, Mailpit delivery, resend cooldown and generic recovery messaging passed. | Implemented and partially runtime-tested. Email callback, password reset completion, app restart/session restoration, deep-link cold/warm delivery and restricted/admin/organiser role cases remain untested. |
| Academic onboarding | Native custom institution, state, Class 11/Science, Explore Everything and adult-pilot acknowledgement saved. Persisted student claims remain unverified. | Implemented and partially runtime-tested. Class 12, all undergraduate years, broad course/branch choices, other stream/custom course, editing draft after restart and full preference matrix remain untested. |
| Student verification | Native status UI, image picker and bearer upload code are present. | Workflow implementation is present, but native picker, permissions, actual upload validation, reviewer decisions, resubmission, expiry and revocation were not exercised on Android. |
| Mandatory profile | Read-only profile data and private profile-photo retrieval work in the tested session. | Profile completion/edit controls and photo upload are present, but save/validation/recompletion and loss-of-access mutation workflows remain untested on device. |
| Discovery and opportunity mutations | Authenticated Radar/dashboard RPC, directory lookup, Explore, detail, saved-list read, bookmark toggle, student submission and duplicate report behavior passed against persisted QA state. | Partially runtime-tested. Search/filter combinations, pagination mutation paths, cancellation/suspension visibility, full report categories and cross-account synchronization are not complete native coverage. |
| Notifications | Inbox read, mark-read, mark-all-read and preference save/restore were exercised against persisted QA rows. | Partially runtime-tested. Archive, safe destination handling and web/mobile synchronization remain untested. |
| Referrals and points | Referral and points screens were opened and rendered. | Screen-level evidence only. Attribution, qualification, reward ledger, reversal and duplicate award prevention were not exercised on native. |
| iOS | No full Xcode, Simulator runtime or native build. | Blocked before compilation and runtime testing. |

### Native defect fixed

The mobile resend handler started its local cooldown only when Supabase accepted a resend request. A provider rate-limit/error response returned generic text but left the button immediately active, allowing rapid repeated requests. The screen now starts the 60-second cooldown in the `finally` path after every completed attempt. The new Android auth scenario verifies that the response remains generic and the button is disabled with a countdown after a resend attempt.

### Opportunity search and performance

The former institution-search timeout and the current opportunity benchmark timeout are different cases. The forward-only migration `20261225070000_institution_search_candidate_prefilter.sql` changes `search_colleges` to materialize bounded matching candidate IDs before expensive relevance scoring and changes RLS policies to evaluate current role helpers once per statement. Search grants and the same live RLS checks remain. The migration was applied only in the disposable QA project as part of the reset migration chain. It was not applied to the regular local database.

After a fresh migration-chain reset, the institution search test passed 17/17 at p50 281.9 ms and p95 435.0 ms. The clean Playwright run passed the prior timeout scenario as part of 47/47. These results do not establish that the 50,000-opportunity search matrix is healthy.

A read-only authenticated `EXPLAIN (ANALYZE, BUFFERS)` of `search_colleges('Pune', 12, 0)` after the full suite showed a `Function Scan` at 396.983 ms, with 31,920 shared-buffer hits and 5,474 shared-buffer reads. PostgreSQL does not expose the SQL function's inner CTE plan in this top-level `Function Scan`, so the measurement is function-level rather than proof of a particular inner index path. The 17-request API loop had p50 281.9 ms and p95 435.0 ms.

The latest full opportunity benchmark used seven samples per operation and the exact authenticated call `search_opportunities(p_query => 'performance discovery fixture', p_sort => 'recent', p_page_size => 12, p_offset => 0)`. Keyword-search p95 was 163.68 ms at 1,000 rows, 203.73 ms at 5,000, 691.60 ms at 10,000 and 812.26 ms at 25,000. At 50,000, the API returned PostgreSQL `57014` (`canceling statement due to statement timeout`) before the scale's result bundle was written. The search predicate combines the indexed opportunity search document with category, type, host, interest and skill text alternatives under `OR`; the API exposes only a top-level function scan, so the exact inner planner bottleneck is not proven. A previous standalone 50,000-row diagnostic completed with a different workload sequence, so the sequence-dependent timeout remains a real reproducible risk. No timeout was raised and no RLS, eligibility or publication gate was removed.

The final complete performance-matrix run recorded seven requests per operation at each completed scale. The 50,000-row stage timed out at the API boundary on keyword search with PostgreSQL error `57014` before results could be recorded. The matrix removed its synthetic performance rows and bookmark.

| Rows | Radar median/p95 ms | Keyword median/p95 ms | Combined filters median/p95 ms | Pagination median/p95 ms | Detail median/p95 ms | Saved median/p95 ms | Dashboard bundle median/p95 ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 194.40 / 212.29 | 155.62 / 163.68 | 109.18 / 120.99 | 110.32 / 122.40 | 51.73 / 53.85 | 4.65 / 5.62 | 108.01 / 120.44 |
| 5,000 | 210.37 / 375.16 | 164.55 / 203.73 | 126.38 / 142.44 | 142.26 / 195.36 | 51.93 / 59.30 | 6.87 / 9.51 | 153.57 / 164.09 |
| 10,000 | 220.69 / 340.55 | 645.20 / 691.60 | 115.19 / 134.54 | 163.33 / 189.79 | 69.23 / 96.89 | 4.23 / 5.94 | 236.28 / 278.22 |
| 25,000 | 317.75 / 428.02 | 717.07 / 812.26 | 156.80 / 190.25 | 264.68 / 304.25 | 57.91 / 107.31 | 4.24 / 6.43 | 471.92 / 611.56 |
| 50,000 full matrix | Not recorded | Timed out with `57014` | Not recorded | Not recorded | Not recorded | Not recorded | Not recorded |

Seven-sample standalone diagnostics in the same isolated QA environment did complete at 50,000 rows, but their workload was not equivalent to the full scale-by-scale matrix. The direct-batch diagnostic observed Radar median/p95 398.94/475.24 ms, keyword 405.30/448.96 ms and pagination 339.15/350.06 ms. A progressive-insert diagnostic observed 339.26/362.17 ms, 346.59/351.01 ms and 277.60/303.13 ms respectively. These samples show the same-size operations can complete in isolation. They do not clear the reproducible full-matrix timeout or prove the proposed target is met under the full sequence.

Earlier measurements are not an equivalent before/after comparison because workload sequence and resource contention varied. The current full matrix still times out at 50,000 rows. The current 50,000-row Radar p95 is therefore unavailable, and the proposed 1-second target is not verified for this run. Treat previous standalone 50,000-row diagnostic values as non-equivalent observations rather than validated improvements.

At 25,000 rows, the latest authenticated recommendation `Function Scan` plan recorded 235.404 ms and 18,553 shared buffer hits. The latest 50,000-row plan from the separate diagnostic was 386.801 ms with 114,000+ shared hits. Instrumentation shows an authenticated set-based function scan remains the main Radar database cost, while keyword filtering degrades sharply after 10,000 rows. The precise cause of the sequence-dependent timeout is not established. Planner statistics are refreshed after each inserted scale, so stale statistics alone are not demonstrated as the root cause. Do not increase timeouts or remove eligibility/RLS checks to mask this issue.

### Screenshot and trace evidence

Actual Android screenshots are local ignored QA artifacts under `.qa/phase-4.1-isolated/native-evidence/android/`. They include login, launcher, Radar, Explore, opportunity details, Saved, notifications, notification preferences, referrals, points history, student profile, account switching, verification gate, submission entry/form/pending state, report confirmation, onboarding class/year and institution-type selectors, and `phase-8-1-continuation-runtime.png` captured from the foreground native landing page. They use synthetic data. The Playwright HTML report and browser artifacts are local under `.qa/phase-4.1-isolated/project/playwright-report/` and `test-results/`. Do not commit these artifacts.

The emulator reported low available host memory relative to its configured requirement and used software rendering. Android debug logs contained skipped frames and long frames. The earlier 8,974 ms cold-start value is one debug-emulator observation. There is no repeated startup distribution, profile/release-mode result or production-device benchmark. No TalkBack or VoiceOver run was available.

### Disposition

The native session-restore and safe HTTPS destination fixes remain covered. The integration wrapper now always restores placeholder-only Dart credential source, including after an interrupted previous run. No generated synthetic account password is left in tracked Dart source. Full Xcode 26.3 is compatible with this machine's macOS 15.8.3 according to Apple's minimum OS requirement, but it is not installed. Available disk space was approximately 10 GiB at the check and was not changed. iOS setup still needs full Xcode installation, initial setup/license acceptance and a Simulator runtime.

**Phase 8.1 completion:** incomplete. Six Android integration targets and native app foreground launch passed, but deeper auth callbacks, verification upload/review, profile mutations, referral qualification, complete synchronization and iOS workflows remain untested. iOS is blocked by missing Xcode and low available disk space. The full 50,000-row performance acceptance is unresolved. **Phase 9 is not ready and has not started.**

## Earlier Phase 8.1 runtime validation update — 2026-12-25 (superseded)

This dated update supersedes the historical Android and iOS runtime rows below. Phase 8.1 is **partially validated**: the native Android development flow ran on an ARM64 API 36 emulator, while iOS remains blocked by the missing full Xcode installation.

| Area | Phase 8.1 result |
| --- | --- |
| Android environment | Pixel 7 profile AVD `ZevunioPhase81Pixel`, Google APIs ARM64 Android 16/API 36; ADB device `emulator-5554`; Flutter recognized the device. |
| Android APK | Built, installed, and launched. `adb install -r` returned `Success`; `am start -W` returned `Status: ok`, `LaunchState: COLD`, `TotalTime: 8974 ms` (one debug-emulator observation, not a percentile). |
| Android integration | One real-device integration scenario passed against the isolated API and Next.js app: wrong-password feedback then successful login, authenticated Radar, Explore results, opportunity details and action controls, Saved, Notifications, notification preferences, referral and points-history screens, serialized secure-session persistence, private profile-photo retrieval, skills display, logout and cross-account profile isolation. The run read screens and account data; it did not mutate notification, referral, profile or bookmark records. |
| Flutter checks | 13/13 unit/widget/contract tests passed; `flutter analyze --no-pub` reported no issues. |
| Browser/database regression at that point | The full isolated runner passed 14/15 steps. One of 47 Playwright cases failed once with an institution-search RPC statement timeout (`57014`); its focused rerun passed 1/1. The forward-only institution candidate-prefilter migration and later 47/47 rerun are documented in the newest section above. |
| Web quality | Root lint, strict TypeScript, webpack build and `npm audit` passed after the mobile changes; `npm audit` found zero vulnerabilities. |
| iOS | Blocked. `xcode-select -p` still points to Command Line Tools, `xcodebuild` requires full Xcode, no Simulator runtime exists, and CocoaPods is absent. No iOS build or runtime test was produced. |
| Data preservation at that point | Only the marker-verified disposable QA DB on port 56322 was prepared/reset. The regular DB on 54322 and the owner's account were not accessed or modified. A later continuation added and validated the forward-only institution search migration in isolated QA only; it was not applied to the regular DB. |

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

## Phase 8.1 focused continuation — storage and performance hold (2026-12-26)

This continuation performed read-only environment, source, migration-ledger and isolated-database inspection. It did not run a new native, full-suite or 50,000-row benchmark, remove caches, reset a database, apply a migration, or inspect the owner's account.

The first loopback check received connection-refused from both `127.0.0.1:3000` and `127.0.0.1:3300`. A later final read-only check returned HTTP 200 from both ports. Neither web process was started by this continuation. These root-page checks do not establish authenticated workflow or synchronization coverage.

### Storage and runtime environment

- `/System/Volumes/Data` measured 228 GiB total, 200 GiB used, 6.0 GiB available, and 98% capacity. The host is still too constrained for an Xcode download and a complete resource-heavy regression run.
- The host's read-only memory-pressure report showed 47% system-wide free memory. The Zevunio Pixel 7-profile Android 16/API 36 AVD was already running and appeared as `emulator-5554` through an explicitly authorized read-only ADB listing. No emulator was started, stopped or wiped.
- Full Xcode remains absent. The active developer directory is `/Library/Developer/CommandLineTools`; `xcodebuild` reports that Xcode is required, `simctl` is unavailable, and CocoaPods is not installed. No iOS Simulator build or runtime test ran.
- The targeted audit found regenerable or re-downloadable space candidates, including the npm cache (about 12 GiB), isolated QA-copy Flutter `.dart_tool` and `build` directories (about 2.0 GiB combined), and Gradle caches (about 5.0 GiB combined). The Android SDK image/AVD, root APK/builds, running app builds, Docker images and persistent volumes were excluded from cleanup. No cleanup was performed. Owner approval for the narrowly identified npm-cache and isolated QA Flutter-cache options is still required before deleting them.

### Authenticated 50,000-opportunity keyword timeout

- The benchmark source defines the failing request as `search_opportunities(p_query => 'performance discovery fixture', p_sort => 'recent', p_page_size => 12, p_offset => 0)`, with other filters at their defaults. It uses a synthetic authenticated verified student, one warm-up, then seven measured requests per operation.
- The isolated database role setting is an 8-second `statement_timeout` for `authenticated`. The observed failure was PostgreSQL `57014` (`canceling statement due to statement timeout`) at 50,000 rows. The runner stopped that scale's sequence and removed the clearly labelled synthetic performance rows in its `finally` cleanup.
- The inserted benchmark titles and descriptions intentionally contain the same phrase, so the query is a broad, non-selective match at 50,000 rows. `search_opportunities` combines indexed full-text matching with category/type/host and correlated interest/skill name matches, filters through the current invoker discovery view and RLS, computes an exact `count(*) over()` and ranks/sorts the complete matching set before pagination. Those correctness and authorization gates were not changed.
- The table has a GIN index on `search_document`, a trigram index on lowercased opportunity titles, and opportunity-first indexes on interest and skill relationships. These facts do not establish which paths the failed 50,000-row request used.
- No actual inner SQL plan for the failing request was captured. The benchmark throws on the failed RPC before its later `EXPLAIN ANALYZE` calls, and then cleans up the 50,000-row fixture. The current isolated database therefore has 61 opportunities, so a post-cleanup plan cannot represent the failed scale. Host CPU, memory and disk contention were not sampled during that historical request. Contention is plausible but unproven. The exact plan and root bottleneck remain unresolved.
- The last completed scale in the failed run was 25,000 opportunities. Keyword search measured a 717.07 ms median and 812.26 ms p95 across seven samples. No comparable new 50,000-row timing was produced. No index or query change was made on speculation, and no timeout was increased.

### Institution search and migration ledger

- The prior isolated institution-directory search result remains 17/17 passed. This continuation did not rerun that suite. The candidate-prefilter migration preserves the existing substring/fuzzy candidate predicates and RLS policy shape in the migration source.
- A read-only `supabase migration list` against the shared local database at `127.0.0.1:54322` found one pending migration: `20261225070000_institution_search_candidate_prefilter.sql`. No application or database change was made there. It remains unapplied until explicit owner authorization.
- Before any later shared-local application, obtain a fresh encrypted recovery snapshot and verify its integrity, capture before-state aggregate checks without exporting private rows, confirm the target is the regular local port 54322, apply only the named migration, then verify the final ledger and preserved counts/buckets. The previously stored snapshot predates this pending migration and is not treated as a substitute for a fresh pre-change snapshot.

### Native-flow status for this continuation

No Android or iOS integration target was rerun in this continuation. Previously reported Android tests remain historical evidence only: six independent Android scenarios passed before this continuation, while device confirmation/recovery callbacks, the full course/branch journey, native ID upload and reviewer completion, full mandatory-profile completion, referral qualification/reversal, and complete web/Android synchronization still lack end-to-end evidence. The AVD is online, but additional builds and the full suite are held until storage is improved with owner-approved cleanup. iOS remains blocked by missing Xcode and Simulator tooling. Phase 8.1 is not complete; Phase 9 has not started.

## Phase 8.1 native callback correction and storage hold (2026-12-26, later continuation)

- Current filesystem capacity was rechecked at 5.8 GiB available and 98% used. After explicit owner approval, only the isolated QA copy's Flutter `.dart_tool` (~1.2 GiB), QA `build` (~823 MiB), and generated root driver log (~244 MiB) were removed. Free space rose to 8.1 GiB, then measured 6.2 GiB after QA startup and focused builds. No other cache or user data was removed.
- The Android emulator is reachable when ADB is run with the narrowly authorized host socket access. No emulator was started, stopped or wiped. The QA and regular websites returned HTTP 200 in prior root-only checks. No account was used.
- A host-level read-only probe returned HTTP 200 on the regular website at `127.0.0.1:3000` and no response on isolated QA port `3300`. The regular site was not signed into or changed. Later, the isolated app was started with `next start` on port 3300 and the QA stack was started through its marker-checked command without database reset.
- **Confirmed auth callback root cause:** the Auth signup email's `redirect_to` fell back to the isolated web origin because `zevunio-dev://auth/callback` was missing from Supabase's exact `additional_redirect_urls` allow-list. Added the development callback to tracked `supabase/config.jsonc` and the marker-verified QA copy, then restarted only the QA Supabase services without resetting its database. The running Auth configuration was checked for the exact native scheme. The public callback allow-list change is local development configuration only.
- The first callback-focused Android attempt, before the allow-list correction, failed to find a delivered email link with the native callback URL. After correction, synthetic Mailpit verification links were resolved and dispatched. This exposed an unmatched GoRouter callback URI (`Page Not Found`) whose framework error line included the one-time synthetic callback code. A `/callback` route and explicit session/recovery redirect were added. Repeated attempts then failed before signup confirmation because the copied QA Auth config's default limit is two emails per hour. The isolated copied config is now set to 30 emails per hour only to support synthetic signup, resend and recovery through local Mailpit. Tracked local and production limits are unchanged. The QA Auth service must be restarted without resetting the database before retesting. The callback flow is not passed.
- The exact opportunity-search timeout findings and lack of a retained 50k SQL plan remain unchanged. No query, index, RLS, eligibility or timeout modification was made.
- Exactly one migration remains pending on the shared local database: `20261225070000_institution_search_candidate_prefilter.sql`. It was not applied. The prior isolated 17/17 directory-search result remains historical and no coverage regression is established. A fresh, verified encrypted recovery snapshot and specific owner approval remain prerequisites for shared-local application.
- No migration was added in this continuation. Phase 8.1 remains incomplete. Verification upload and reviewer approval, full mandatory profile completion, referral qualification/reversal, cross-platform synchronization, and iOS runtime are not demonstrated by this work. Phase 9 has not started.

## Focused Android authentication result (2026-12-26, latest)

- Storage cleanup was completed only for the three exact generated targets approved by the owner. They were the disposable QA copy's mobile `.dart_tool` and `build` directories and the root Flutter driver log. The AVD, root APK, database volumes, source, recovery snapshots and private data were retained. Available disk measured 6.3 GiB after the final focused test.
- The first rerun was stopped by a Supabase CLI telemetry write outside the sandbox. `scripts/qa-isolated-env.mjs` had supplied the string `true`; the official CLI requires the exact value `1`. The guard now uses `SUPABASE_TELEMETRY_DISABLED=1`, and the subsequent run passed marker, port, service and emulator preflight without a destructive preparation/reset.
- **Passed: 1/1 Android integration scenario** — `qa_auth_registration_test.dart` on `emulator-5554`, against the marked isolated backend and Mailpit. It exercised invalid and duplicate signup behavior, fresh synthetic registration, confirmation email delivery, resend response/cooldown, native confirmation callback, onboarding redirect, recovery email and native callback, password update, sign-out, and sign-in using the new password. This was an already-running-app callback path. Cold-start callback behavior was not tested.
- **Defects fixed:** the local exact redirect allow-list did not include the development custom scheme; the router had no `/callback` route and rendered a framework error with a one-time synthetic code; and the recovery route guard stayed active across password update and redirected the user back to the reset page. The callback route was added and the guard now clears on `userUpdated` and `signedOut` events. The Auth callback test passed after those changes.
- **Passed: Flutter analysis and 13/13 unit/widget/contract tests.** The full six-scenario native suite, backend and REST/Storage regressions, retention, Playwright, performance tests, cross-platform synchronization and iOS were not rerun. The 50k authenticated opportunity-search timeout remains unresolved. Direct host probes after the native test found ports 3000 and 3300 unavailable; the QA wrapper had successfully checked port 3300 before its test. No shared local database migration or reset occurred, and no owner account was accessed.
- Screens captured by the native test are synthetic local artifacts under ignored `.qa/phase-4.1-isolated/native-evidence/android/`. They are not committed. Phase 8.1 remains incomplete and Phase 9 has not started.

### Superseding result after password-reset correction

The final focused auth run passed after moving navigation to login ahead of completion of the asynchronous Supabase sign-out future. The wrapper also passed synthetic credentials through its ignored mode-0600 define file, so interruption no longer modifies tracked Dart source. Flutter analysis and the 13/13 unit/widget/contract tests were rerun after the credential-file change. The final immediate-navigation tweak has not yet had another Flutter analyze/widget run, though its Android integration scenario passed.

The sequential six-target run is partial. `qa_runtime_test.dart` passed. `qa_mutations_test.dart` stalled without returning a test result, and the app process was absent when checked. No crash or ANR marker was found. The run was stopped before the remaining four targets. This remains blocked/inconclusive and prevents a full Android regression claim. At the final direct host probe, ports 3000 and 3300 were unavailable. No database reset or shared migration ran. No owner account was accessed. Remaining verification upload/review, profile completion, referral qualification/reversal, cross-platform persisted-state synchronization, iOS, and the 50k opportunity-search performance gate remain unvalidated.

## Source-level verification status correction — 2026-12-26

The initial mobile verification status request previously caught backend errors while leaving the status map empty. The screen then interpreted the empty map as `not_submitted` and showed the image picker and submit action. That was misleading when the account's actual status had not been confirmed.

The screen now exposes a retry state without upload controls until a status request succeeds. A later refresh failure keeps the last loaded status visible and displays the network error. Status reads now use the shared repository client rather than a global Supabase singleton. No database authorization or upload policy changed.

Validation ran in the local source checkout. The focused widget regression suite passed 3/3. `flutter analyze` passed. The complete Flutter unit/widget/contract suite passed 16/16. Cloud runtime access was unavailable from this chat, and the local checkout remained one documentation/build commit behind the remote while this report was prepared. No live database, Android runtime, iOS, backend, or web/mobile synchronization tests ran. Phase 8.1 remains incomplete.

## Student verification and profile continuation — 2026-12-27

### Corrections

- A verification refresh error could leave the previously loaded state on screen. Status-dependent submission and navigation actions were still present and could appear usable. The screen now models initial loading, current status, refresh in progress, stale status, and unavailable status separately. It retains the last confirmed status for explanation, disables all status-dependent actions until a successful current refresh, provides retry, coalesces same-account refreshes, discards old-generation responses, and clears prior status when the authenticated account changes. The repository validates returned status values and checks the current user again after reading verification and academic re-verification state. Database policies and storage authorization were not changed.
- The mandatory profile editor did not preload required social URLs or optional portfolio and achievements. Saving sent an empty achievements array and omitted custom interests, so editing could lose existing values. The editor now reads and resubmits these fields, validates required HTTPS social profile URLs, and keeps existing profile-completion requirements. It shows a retry state when its initial data load fails.
- A profile editor could retain a prior account's draft in a mounted screen after an account switch. It now clears the in-memory controllers, photo selection, selection sets, and completion state on an auth identity change, then loads the new account's data. Save checks also compare the current identity before and after uploads and database calls.

### Local automated validation

| Check | Result | Scope |
|---|---:|---|
| `dart format` | Passed | Five touched Dart source/test files were formatted. |
| `flutter analyze` | Passed, no issues | `apps/mobile` source. |
| `flutter test --no-pub` | Passed, 36/36 | Unit, widget, and contract tests. The suite includes verification failure/retry/stale states, malformed responses, account switches, out-of-order and overlapping requests, profile field preservation, required-field and URL validation, synthetic photo upload success/failure, profile load retry, and profile account switching. |
| Database/API, Android/iOS integration, native image picker, reviewer approval/revocation, referral qualification, persisted cross-platform sync | Not run | No local API or Mailpit endpoint was responding, `adb` was unavailable in this shell, and the available Cloud environments had no execution tool in this session. |

The profile photo upload success/failure assertions use injected synthetic callbacks and a fake repository. They validate client screen behavior only. They do not establish that a real image was uploaded, that Storage accepted it, or that profile completion was persisted. Likewise, verification screen regressions use a fake repository. They do not replace live API tests.

### Integration journey status

The existing integration targets remain separate. `qa_auth_registration_test.dart` covers native registration and local email callbacks, while `qa_onboarding_test.dart` covers a synthetic academic onboarding case. A single end-to-end native journey that includes real image selection/upload, an approval through the web administrator UI, profile completion, website recognition, and subsequent revocation has not been implemented or run. The backend and app endpoints at `127.0.0.1:56321`, `:56324`, and `:3300` were unavailable when checked. No approval was simulated in client state and no account was touched. Referral qualification and its 100-point ledger award remain untested in this continuation.

### Environment and disposition

At the read-only check, the data volume showed about 33 GiB available. Ports `3000`, `3300`, `54321`, `56321`, and `56324` did not respond, and `adb` was not on the shell path. Cloud environment configurations were listed as runnable, but this session exposed no Cloud execution tool. Only lightweight formatting, analysis, and Flutter tests were run. No app build, emulator launch, database reset, migration, or live account operation occurred.

No database migration was required. The previously unresolved authenticated 50,000-opportunity keyword-search timeout and pending migration status are unchanged. Phase 8.1 remains incomplete. Phase 9 has not started.

## Backend opportunity-search optimization — 2026-12-28

This section supersedes earlier entries that describe the opportunity keyword timeout as unchanged. Work was limited to the marker-verified `ZevunioPhase41QA` project on API/database ports 56321/56322. No shared local database, owner account, Android emulator or iOS toolchain was accessed.

- **Confirmed cause:** the pre-change authenticated `search_opportunities` plan materialized 49,943 matching rows, then used `count(*) over()` before page sorting. It estimated 3,543,000 rows, spilled 831 temporary blocks read and 1,865 written, and did not use the search-document GIN index. The exact benchmark phrase matched almost every synthetic description, so the query still had to process nearly all rows for exact totals.
- **Correction:** forward migration `20261228000000_opportunity_search_defer_nonrecommended_scoring.sql` separates exact candidate counting and defers full-set ranking arithmetic for recent, closing and upcoming sorts. Recommended ordering still scores all candidates. RLS, live verification/profile/eligibility checks, grants, result count, score values and stable ordering remain unchanged.
- **Post-change evidence:** the exact 50k authenticated request returned 12 rows and `total_count=49,943`. The nested plan took 426.418 ms, contains no `WindowAgg`, and still reports candidate estimate 1,256 versus 49,943 actual rows plus temporary IO of 683 blocks read and 1,189 written. The migration is applied in QA only.
- **Performance:** the focused 50k keyword-only run completed 7/7 requests at median 365.12 ms and p95 411.42 ms. A separate full seven-operation matrix also completed all 245 measured requests across 1k, 5k, 10k, 25k and 50k with no `57014`. Its 50k keyword median/p95 were 2,279.67/3,981.20 ms, so the preferred 1-second p95 target is not consistently demonstrated. Radar p95 was 4,932.79 ms. Earlier full-run measurements through 25k are compared in [the performance report](OPPORTUNITY_SEARCH_PERFORMANCE.md).
- **Regression:** database lint passed, pgTAP passed 457/457, REST/Storage passed 44/44, opportunity search matrix passed 52/52, institution search passed 17/17, four importer checks passed, and local QA type generation passed. Unique benchmark rows returned the database to its 57-row baseline. No performance rows or cleanup index remain.
- **Diagnostic correction:** fixed the auto_explain log-header regular expression and removed a tail limit that truncated the inner plan. The exact post-change plan was recovered from the same run's logs without another 50k load. The runner now has bounded 60-second log reads and verifies fixture cleanup postconditions.
- **Tooling limitation:** root-wide ESLint did not finish and remained idle for nearly two minutes. The isolated-copy lint attempt also did not complete within its bounded window. `next typegen` passed, but `tsc --noEmit` remained idle and was stopped. The modified JavaScript passed `node --check`. A production build was not run because application TypeScript was unchanged.

The timeout was not observed in the final matrix, but the marked difference between focused and full-matrix 50k latency is unresolved. Treat this as a successful functional timeout regression with an open performance stability risk, not a production performance acceptance. The new migration remains unapplied to the shared local database. Phase 8.1 native validation remains incomplete and Phase 9 has not started.

## Phase 8.1D live web/API continuation — 2026-12-29

The newest focused results are documented in [PHASE_8_1D_QA_REPORT.md](PHASE_8_1D_QA_REPORT.md). A unique synthetic referrer and referred student completed the website and authenticated mobile API journey through signup/Mailpit, academic onboarding, verification rejection/resubmission/approval, mandatory profile completion, one idempotent 100-point award, administrator fraud reversal and verification revocation. The full journey passed 1/1, the separate bookmark/preferences sync scenario passed 1/1, and the existing mobile bearer API test passed 1/1. REST/Storage passed 46/46, four importer groups and ten mock review-communication integration results passed, and lint, strict typecheck, webpack build and npm audit passed. Database lint had no errors and retained one unused-variable warning.

All ten current source pgTAP files (510 assertions) passed using rollback-only direct `psql`. A read-only ledger check showed all 62 migrations aligned through `20261228090000` after five already-applied files were copied into the disposable QA checkout. No migration was applied, and no shared database was used. The previous seeded synthetic referrer fixtures touched by early fraud-reversal trials remain referral-ineligible by policy; the final test now provisions fresh run-scoped synthetic accounts. The full Playwright suite, full runner, native Android/iOS workflows and historical performance benchmark were not rerun. Phase 8.1 is still incomplete and Phase 9 has not started.

## Phase 8.1E security and accessibility continuation — 2026-12-29

This continuation added same-origin checks to both cookie-authenticated verification upload endpoints, extended explicit no-store response handling to additional private routes, and added conservative application-wide browser security headers. Three Chromium regressions were added for the headers, private-page cache policy and cross-origin upload denial. They were discovered but not run because the marker-bound QA configuration and synthetic credentials were unavailable as readable File Provider contents. No database, owner account, native runtime or external provider was used. The full scope and findings are in [PHASE_8_1E_SECURITY_ACCESSIBILITY_REPORT.md](PHASE_8_1E_SECURITY_ACCESSIBILITY_REPORT.md). Phase 8.1 remains incomplete. Phase 9 has not started.

## Independent QA profile recovery — 2026-12-29

The owner authorized a separate `ZevunioPhase81QA` project under `.qa/phase-8.1-isolated/project`, with API/database ports 57321/57322 and app port 3400. The existing `ZevunioPhase41QA` project was left stopped and intact. The regular project at 54322 and all other Docker projects were not reset, restarted or queried for account data. No migration or fixture seeding ran in the new project.

The new profile is explicitly allowlisted and has a distinct project ID, marker, Docker bridge network and named PostgreSQL/Storage volumes. Its copied Supabase configuration and owner-only local environment were created. Docker reported an 8.32 GB memory limit, about 4,915 MiB in running containers at preflight, 11 GiB host free space, and all ten reserved host ports free. No images, caches or volumes were deleted.

### Startup defect and safety outcome

The first start reached the new Supabase containers, then the QA guard rejected the copied config because its parser omitted `shadow_port`. The profile stopped only its own containers with a 300-second Docker stop timeout. A unit regression was added and the parser now includes `shadow_port`.

The second start reached the runtime host-binding check and was rejected. The dedicated network reports the intended `com.docker.network.bridge.host_binding_ipv4=127.0.0.1` option, while the newly created Supabase containers expose empty `HostIp` entries in Docker's configured `PortBindings`. The guard therefore could not certify IPv4-loopback-only publication and stopped only the new project containers. The new project remains stopped. Its fresh database and Storage volumes, marker and network are preserved. No migration, database reset, fixture import, application launch or authenticated test followed.

Docker's bridge documentation says the network option changes the default host address for published ports when the publishing request omits one. Supabase CLI documents `--network-id` as selecting a Docker network and `--exclude` for optional services. The installed CLI accepted both options, but the effective Supabase service bindings did not meet the project's runtime loopback assertion. See [Docker bridge network options](https://docs.docker.com/engine/network/drivers/bridge/) and [Supabase CLI reference](https://supabase.com/docs/reference/cli/global-flags).

### Executed checks

- QA profile and guard unit tests passed 9/9. These cover profile separation, wrong project/marker/ports, credential presence, host binding rejection, and parsing of the shadow database port.
- Review communication and provider adapter unit tests passed 14/14.
- Request authentication-header tests passed 5/5.
- JavaScript syntax checks passed for the changed QA profile and guard modules.
- Docker preflight confirmed the original Phase41 containers were stopped. Its Analytics container remains at the previously acknowledged exit code 137. No old container or volume was modified.
- The direct Playwright helper now checks the Phase81 marker, network labels and every running project container's published bindings. This prevents a standalone browser invocation from skipping the central runner's loopback gate. TypeScript and targeted ESLint checks passed for this change. Browser execution remains blocked by the service-binding finding above.

Database lint/pgTAP, REST and Storage, institution import/search, retention, database-backed notification and referral integrations, Playwright, rendered accessibility, responsive testing and CSP compatibility were not run because a verified safe service binding was unavailable. `npm run lint` passed. The `npm run typecheck` script stopped in `next typegen` with `EPERM` while writing `.next/types/routes.d.ts`; direct `npx tsc --noEmit --tsBuildInfoFile /private/tmp/zevunio-phase81-typecheck.tsbuildinfo` passed. The production build was not run. `npm audit --audit-level=low` passed with 0 vulnerabilities after the sandboxed registry request failed and an approved read-only retry succeeded. Android and iOS tasks were not started. Phase 8.1 remains incomplete. Phase 9 has not started.

### Required resolution

Do not run `qa:phase81:prepare`, `qa:phase81:browser` or `qa:phase81:test` while the loopback guard fails. The next step is a separately approved solution that causes Supabase's actual published host bindings to be explicitly `127.0.0.1`, followed by reinspection of every published service. Do not weaken the guard, set a global Docker daemon option, or use a wildcard binding to continue.

## Docker Desktop binding probe — 2026-12-29

A bounded port probe used the already cached `node:22-alpine` image, the marked Phase81 network, two temporary containers without volumes, and two previously unused test ports. Both exact-name probe containers were removed after the run. Their test ports are clear. No Supabase service, QA database, personal data or external host was contacted.

- Default publishing requested an empty `HostIp`. Effective `NetworkSettings.Ports` showed `0.0.0.0` and `::`, and `docker port` reported IPv4 and IPv6 wildcard endpoints. `lsof` classified the listener as wildcard. Loopback returned HTTP 200, and the same service returned HTTP 200 through the Mac's active non-loopback IPv4 address.
- Explicit publishing to `127.0.0.1` showed that address in both Docker metadata surfaces and `docker port`. `lsof` showed only an IPv4 loopback listener. Loopback returned HTTP 200 and the active non-loopback IPv4 connection failed.
- The custom bridge's `host_binding_ipv4=127.0.0.1` option did not change the default-published probe. No Docker Desktop setting was changed programmatically and Docker Desktop was not restarted.

This confirms that empty `HostIp` cannot be accepted as safe on this machine. The current central and standalone Playwright guards reject the default publishing result. Their existing tests accept an explicit `127.0.0.1` endpoint and reject IPv4 wildcard, IPv6 wildcard and other binding lines. The replacement Supabase project was not restarted after this probe. Both QA projects remain stopped and their volumes remain preserved. The Phase81 migration ledger was not queried, and no database preparation or application testing was performed.

The next safe step requires an explicitly supported way to make Supabase's generated host-publish configuration specify `127.0.0.1`, or an owner-authorized isolated runtime that provides that behavior. After the probe result, do not try the same network-default setting again or alter global Docker configuration. Phase 8.1E remains blocked.

### Independent checks after the probe

Checks that do not start Docker or contact a database were completed separately:

- `npm run typecheck` passed after granting the local process workspace write access. Next.js had previously received `EPERM` when the sandbox blocked writes to generated files. A fresh-output path is also available through `ZEVUNIO_NEXT_DIST_DIR=phase81-validation`; its TypeScript include globs and ESLint ignore are explicit.
- `npm run lint` passed after excluding that generated validation directory from ESLint input.
- `ZEVUNIO_NEXT_DIST_DIR=phase81-validation npm run build` passed with the existing webpack production command.
- `npm run test:qa-isolation` passed 9/9 tests, including rejection of wildcard and IPv6 published bindings.
- `npm audit --audit-level=low` passed with 0 reported vulnerabilities after the first restricted-network attempt could not resolve the npm registry.
- `git diff --check` is recorded after the final documentation edits.

Database lint, pgTAP, REST/Storage, retention, institution/search suites, browser/accessibility tests, CSP compatibility and migration-ledger inspection remain unrun. The wildcard probe is the stopping condition, so these results must not be inferred from prior baseline runs.


## Phase 8.1E hosted regression follow-up

An Actions workflow is defined at `.github/workflows/zevunio-qa.yml` for manual execution on the default feature branch. It runs with standard `ubuntu-24.04`, has read-only repository permission, and does not upload artifacts. The GitHub connector confirms the repository is public and the feature branch is the default. GitHub documents standard hosted Linux runners as free for public repositories. The repository-specific Actions enablement setting is not visible through the connected API.

Current status is **prepared, not dispatched**. The actual Ubuntu runner resource report, Docker image downloads, network-binding probe, independent marker, migration ledger, database/API tests, browser tests, accessibility findings and CSP report-only outcome are not available yet. Prior results in this document are historical and do not count as this workflow's results. See `docs/PHASE_8_1E_SECURITY_ACCESSIBILITY_REPORT.md` for the exact coverage boundary.

The CI source copy omits the tracked `institutions.csv` because redistribution permission is unresolved. CI uses the CC0 supplementary Wikidata snapshot and the synthetic seed institution instead. The tracked CSV and any historical copies remain an unresolved repository-publication concern.

## Hosted QA follow-up after diagnostic corrections

### Runs reviewed

- [Run 52572596909](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52572596909) used `b4969703a8d7cf0f6552978a5e39fe93c6907f80` and failed the database, REST-001, NOTIFY-004, and Playwright groups.
- [Run 52572645895](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52572645895) used the same commit and failed the same four groups.
- Both completed the Docker loopback probe and Supabase startup and preparation. Institution search, review communications, academic catalogue, search matrix, generated database types, retention, lint, typecheck, webpack build, and dependency audit were logged as passed.
- The job logs available to this review contained only group-level failure markers. They did not expose the SQL assertion, notification substage, or Playwright test title. The failed runtime causes remain unresolved.
- The printed `17/31 checks passed; 14 failed` was inflated by database parent and child diagnostic rows. It did not mean 14 independent failure groups.

### Confirmed source correction

`REST-001` runs before the first anonymous-feed assertion while reading local Supabase connection status. At the reviewed commit, it called `supabase status` with the default human-readable output and then attempted `JSON.parse`. The [current Supabase CLI reference](https://supabase.com/docs/reference/cli/supabase-status) documents `pretty` as the default and supports JSON machine output. The corrected test requests `--output-format json`, supplies the exact isolated project workdir, validates the response envelope, and retains checks that reject non-loopback URLs or a linked project. This correction is not considered hosted-pass evidence until the new run executes.

### Diagnostic corrections

- Database test output is separated into importer and individual pgTAP-file results. Safe diagnostics include assertion IDs, source file/line, SQLSTATE, and whether a stage never ran. The SQL test suite is unchanged. The current file-scoped `supabase test db [path]` invocation is supported by the [CLI reference](https://supabase.com/docs/reference/cli/supabase-test-db), which states each test runs in a transaction that is rolled back.
- NOTIFY-004 now identifies one safe failure stage: worker process, Mailpit API, receipt matching, or persisted delivery state. No recipient, message body, credentials, or raw worker output is printed to the workflow log.
- Playwright normalization preserves failure rows through a JSON round trip and reconciles the reporter result with the child process status. Failure identifiers and sanitized test titles are emitted when available.
- Summary totals count top-level groups once and show discovered, executed, passed, failed, skipped, and not-started counts. The allowlisted summary is written to the local report, workflow job summary, and workflow log. Raw test output and browser artifacts remain excluded.

### Validation completed for the correction

- `npm run test:qa-diagnostics`: 21 passed, 0 failed.
- `npm run test:request-auth-header`: 5 passed, 0 failed.
- `npm run test:review-communications`: 14 passed, 0 failed.
- `npm run test:qa-isolation`: 11 passed, 0 failed.
- Total focused stateless tests: 51 passed, 0 failed.
- `node --check` passed for `scripts/qa-diagnostics.mjs`, `scripts/qa-isolated.mjs`, `scripts/test-supabase-rest.mjs`, `scripts/test-notification-worker.mjs`, and `scripts/test-qa-diagnostics.mjs`.
- No local database, Supabase stack, REST/Storage suite, worker integration, Playwright suite, web build, or complete hosted runner was executed for these corrections.

### Remaining status

| Group | Result after source correction | Evidence still required |
| --- | --- | --- |
| Database regression | Not rerun. Cause not confirmed. | New hosted per-file diagnostic result, including importer/pgTAP stage and any assertion IDs or SQLSTATE. |
| REST-001 | Source setup correction implemented, not hosted-validated. | New isolated hosted REST/Storage run must pass the anonymous feed check and all remaining REST checkpoints. |
| NOTIFY-004 | Stage instrumentation added, runtime cause not confirmed. | New worker/Mailpit run must show the exact stage and persisted delivery result. |
| Playwright | Reporter correction implemented, browser cause not confirmed. | New hosted run must identify any failing test or prove the suite passes. |
| Counts | Counting correction implemented. | New summary must show distinct group totals and actual test counts. |
| Android and iOS | Not changed by this correction. | Native acceptance remains separately outstanding. |

Phase 8.1 is not complete. Phase 9 is not started. The next workflow execution should be a single manual run against the corrected branch head. No database assertions or security policies were removed or weakened.


## Targeted correction after hosted run 52601883900

Run 5 used `cf69acdff2f318316e9ed9a91f52ebee3256c44` and completed 17/20 grouped checks. REST/Storage passed 46/46, the institution importer passed 3/3, and lint, typecheck, webpack build and npm audit passed. It reported 510 planned pgTAP assertions with zero executed, notification checkpoint `NOTIFY-004-PERSISTED-STATE`, and five Playwright failures. The available workflow logs contained only sanitized test IDs, source lines and categories, so they did not establish the underlying browser assertions. No application authorization changes are inferred from those summaries.

The SQL harness is corrected to verify the marker-identified disposable project, execute each rollback-only SQL file through `psql` in the exact QA database container, parse TAP output, and fail unless the planned inventory is exactly 510 and all 510 assertions execute and pass. It also fails on SQL/process errors, incomplete TAP output, or any `not ok` assertion even when the process exits zero. This correction has source-level tests only until the next hosted focused run.

The notification integration assertion now matches the implemented provider lifecycle. It requires a newly observed Mailpit message addressed to the synthetic account and exactly one persisted notification job in `accepted` state with `provider_status='accepted'`, a provider message ID, and `provider_accepted_at`. It does not call provider acceptance final delivery. Consent, deduplication, retry and authorization behavior are unchanged. The worker integration has not yet been executed against hosted QA.

The manual workflow now offers `focused` and `full` scopes and defaults to `focused`. Focused mode retains marker-verified database preparation, all SQL assertions, REST/Storage, notification integration, lint, strict typecheck, build and dependency audit, plus the five named browser cases. Safe diagnostics may disclose only status numbers, selected lifecycle-state words, timeouts and source locations. A fail-closed inventory check requires exactly five focused browser tests. The five browser causes remain unconfirmed until a hosted run produces these diagnostics.

Targeted local source tests passed 29/29, including SQL inventory/rollback checks, malformed and partial TAP rejection, exact Mailpit recipient/new-message matching, diagnostic redaction and focused browser inventory. Node syntax checks and `package.json` parsing passed. These results do not validate the hosted database, REST/Storage, worker, browser, build or audit stages.

Phase 8.1E remains open. Do not use focused-mode success as full release acceptance. The shortest next step is one manual `focused` workflow dispatch on the corrected feature branch, then review its exact five browser outcomes. If those pass, run `full` once for release acceptance before public launch.

## Phase 8.1E final hosted acceptance — 2026-12-30

Workflow [#9](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52667396623) completed successfully against `feature/phase-8-flutter-mobile-app` at commit `770b6d44889b10867b2e11d563073bf17256458c`. This supersedes preceding pending and failed hosted-run statements in this report. The complete hosted acceptance passed 20/20 groups with 0 failures and 0 not-run groups. Playwright passed 60/60 tests.

All ten SQL files executed and passed their complete 510/510 pgTAP assertions. The workflow diagnostic's aggregate database row reports 513/513 records, while the TAP inventory is 510 assertions. Institution import passed 3/3, REST and Storage 46/46, notification integration 5/5, review-communication unit tests 14/14, auth-header tests 5/5, and QA-isolation tests 11/11. Database lint, migration inventory, academic catalog, institution search, search matrix, generated types, retention, ESLint, strict typecheck, webpack production build, and npm audit passed. Browser coverage included the multi-bookmark removal/synchronization regression, report-only CSP candidate test, and representative axe scan. These automated results do not establish full WCAG conformance or production CSP enforcement.

## Android and iOS preflight — 2026-12-30

The preferred development checkout remained clean at the accepted workflow commit. The host reported macOS 15.8.5 and 45 GiB available storage. Flutter 3.44.2 and Dart 3.12.2 are installed. `flutter analyze --no-pub` found no issues, and `flutter test --no-pub` passed all 36 unit/widget/contract tests. `flutter build apk --debug --no-pub` succeeded at `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`. This is a debug build artifact only.

The `ZevunioPhase81Pixel` AVD definition and Android SDK are present. ADB listed no connected devices. No emulator was launched, application installed, or native journey run. The prior system-image picker ANR remains unresolved. Native callbacks, onboarding, document/photo upload and review, full profile completion, referral qualification/reversal, complete web/Android synchronization, and TalkBack remain without final device acceptance evidence. The prior local isolated Docker QA binding check failed closed. Do not restart either preserved local stack. A new test backend requires a reviewed exact project/port configuration, loopback verification, synthetic-only state, resource budget, and owner approval before creation or startup.

Full Xcode remains unavailable, the active developer directory is Command Line Tools, and `simctl` is absent. No iOS build or runtime check occurred. No database, Storage volume, account, or recovery archive was changed. Phase 8.1 hosted web/backend acceptance is passed. Full Phase 8.1 mobile acceptance and Phase 9 production readiness remain open.

## Phase 9D.5 mobile source-only checkpoint

Flutter source now integrates the Campus Ambassador workspace, anonymous invitation resolution, strict same-app link destinations, local QR, and bearer-authenticated owner-scoped certificate PDF retrieval. The web tracking endpoint distinguishes invalid/expired links from service failures with private no-store responses. No migration was added.

This checkpoint passed Flutter analysis, **49/49** Flutter unit/widget tests, growth source tests **10/10**, recognition source tests **12/12**, QA diagnostics **32/32**, and QA isolation **11/11**. ESLint passed with zero errors and one existing warning at `scripts/test-supabase-rest.mjs:585`, and a focused TypeScript check passed for the changed web routes and signup modules. The full root TypeScript check was attempted twice and exhausted Node heap at 4 GiB and 6 GiB without diagnostics. The root production build was not run. `npm audit --audit-level=low` reported zero vulnerabilities for the unchanged JavaScript lockfile; Dart/native advisory scanning was not available. The 714 pgTAP assertions remain planned and were not run. No database, REST/Storage, notifications, Playwright, hosted workflow, emulator, iOS Simulator, authenticated native workflow, share sheet, or cross-platform persisted-state check ran. These results do not close the Phase 8.1 native blockers or Phase 9D.5 runtime acceptance.

## Latest repository-wide hosted baseline

The latest successful full hosted web/backend regression is workflow [#19](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53099311706), tested at commit `eaf1578e5d2bd6d69c5fde054e39fde66c0c676a` on `feature/phase-9d-campus-ambassador`. It passed 21/21 groups, 771/771 SQL diagnostics, 67/67 browser tests, 46/46 REST and Storage checks, 5/5 notification tests, database lint, migration validation, strict TypeScript, production build, and dependency audit. This is not Android or iOS native acceptance and does not cover later source changes.

The Android workflow's latest KVM permission adjustment and source-level regression are in the current launch continuation. No new emulator boot, app installation, or native flow has yet been evidenced.
# Hosted Android runtime follow-up

Workflow [#18](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53169564043) passed at `66a173f3fc1f09f3166478681b333ac27836c060` on `feature/phase-9d-campus-ambassador`. All seven named synthetic Android scenarios passed. This later result supersedes earlier Phase 8.1 notes that the hosted Android runtime had not been accepted. It does not establish iOS runtime, physical-device, TalkBack/VoiceOver, release signing, or production acceptance. The complete scenario inventory is recorded in `docs/PHASE_8_1_ANDROID_HOSTED_QA.md`.

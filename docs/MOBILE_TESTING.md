# Mobile testing

## Flutter tests

Run from `apps/mobile`:

```sh
dart format lib test integration_test
flutter analyze
flutter test
flutter devices
flutter emulators
```

Current Phase 8.1 validation on 2026-12-25 passed 13/13 unit/widget/contract tests. `flutter analyze` reports no issues. Coverage includes local/QA endpoint validation, privileged-key rejection, nullable response handling, role/verification/profile access projections, synthetic and credential-bearing external URL rejection, and session-record serialization validation.

## Backend regressions

The full isolated QA command is `npm run qa:isolated:test`. It runs database lint, pgTAP, REST/Storage authorization, notification and retention integrations, catalog/search checks, types, lint/typecheck/build, npm audit, Playwright and authenticated performance tests. Verify the marker before destructive `qa:isolated:prepare` or `qa:isolated:browser` actions. All test users are synthetic.

## Android device integration

The full integration command is `npm run mobile:qa:integration` from the repository root. It requires the marked QA project, synthetic local credentials, a booted Android emulator and the QA Next.js server at `127.0.0.1:3300`. The wrapper fails early if any prerequisite is missing, then runs each selected native scenario independently. It uses `example.invalid` accounts only and always restores placeholder-only credential source.

All six Android integration targets passed on AVD `ZevunioPhase81Pixel` / `emulator-5554` in the final sequential suite. `qa_runtime_test.dart` checks invalid then valid sign-in, protected screens, serialized session persistence, private profile-photo GET, account switching and opportunity navigation. `qa_access_gate_test.dart` verifies a rejected student remains blocked. `qa_mutations_test.dart` changes and restores a bookmark and notification settings and reads persisted notification state. `qa_submission_report_test.dart` verifies pending student submission and duplicate report protection. `qa_auth_registration_test.dart` checks invalid signup input, enumeration-safe duplicate signup, fresh synthetic signup, confirmation UI, actual Mailpit receipt, generic resend feedback with a 60-second disabled cooldown and generic password-recovery messaging. `qa_onboarding_test.dart` saves a custom institution, state, Class 11 and stream through the UI, checks exactly six standard class/year choices and confirms persisted academic claims remain unverified. It does not complete confirmation/reset deep links or the full course/branch catalog journey.

Five `adb shell am start -W` debug-emulator samples measured cold starts at 6,311, 5,992, 5,955, 6,418 and 5,240 ms (median 5,992 ms, range 5,240–6,418 ms). Five warm foreground resumes measured 930, 699, 154, 409 and 139 ms (median 409 ms, range 139–930 ms). These small samples use a software-rendered, memory-constrained Android 16 emulator and debug build. They are not profile/release-mode benchmarks or production-device guarantees.

No iOS Simulator or iOS plugin integration test ran because full Xcode and CocoaPods remain unavailable. Android email-link confirmation/password reset, full academic onboarding, ID picker and upload, reviewer approval/rejection, profile-photo upload and profile editing, deep-link callbacks, complete web/mobile synchronization, notification archive/preferences synchronization, and referral attribution/qualification/reversal remain untested in device flows. The current Android suite tests selected bookmark and notification mutations but does not cover all platform mutations. Android screen reads for referrals and points do not validate referral rewards.

`flutter pub outdated --no-transitive` reports that direct dependency versions are at their newest resolvable versions. `intl` remains at 0.20.2 because the installed Flutter SDK's `flutter_localizations` pins that version. The package resolver rejected 0.20.3 while `go_router` and SDK localization were present, so it was not forced. The unused direct `cupertino_icons` dependency was removed. The Dart SDK has no `pub audit` command, and `osv-scanner` was not installed, so this is a version and compatibility review rather than a CVE database scan. The root JavaScript dependency audit is separate.

The native screenshots are local and ignored under `.qa/phase-4.1-isolated/native-evidence/android/`. Automated widget tests do not establish full WCAG compliance or substitute for VoiceOver/TalkBack testing; neither TalkBack nor VoiceOver was exercised.

The latest clean isolated runner passed 14/15 after marker-verified QA preparation. It passed all 47 Playwright tests within the run. The 50,000-opportunity authenticated keyword-search benchmark remains unresolved with PostgreSQL `57014`. All other runner steps passed. A separate 17/17 institution-directory search run passed with p50 281.9 ms and p95 435.0 ms. See `docs/PHASE_8_QA_REPORT.md` for measured performance and exact results.

## Focused continuation check — 2026-12-26

No native integration or full regression tests were rerun in this continuation because the host had 6.0 GiB free at 98% disk capacity and the owner-approved cleanup request is pending. The Android AVD was already online and visible to ADB. Prior six-scenario Android results remain historical and do not cover native email-confirmation/password-reset callbacks, native image upload plus reviewer approval, full profile completion, referral qualification/reversal, or complete web/Android synchronization. Full Xcode, `simctl`, iOS Simulator runtime and CocoaPods remain unavailable.

The first smoke check received connection-refused on local app ports 3000 and 3300. A later read-only check returned HTTP 200 from both ports. No app process was started by this continuation. This establishes basic root-page availability only, not browser-backed synchronization or admin-review results.

The authenticated opportunity keyword request uses `performance discovery fixture`, `recent`, page size 12 and offset 0. The `authenticated` database role has an 8-second statement timeout. At 50,000 matching synthetic rows, the last full runner received PostgreSQL `57014`. Since the benchmark cleans its fixtures in `finally`, no actual 50k inner plan remains available. The last completed scale in that failed run was 25,000 rows, with 717.07 ms median and 812.26 ms p95. The isolated QA database was confirmed back at its 61-opportunity baseline after cleanup. No performance fix or timeout increase was made.

The read-only storage audit identified 12 GiB of npm cache and approximately 2.0 GiB of isolated QA-copy Flutter build/cache directories as possible, explicitly scoped cleanup candidates. Nothing was deleted. Use the separate owner approval response before cleanup or resource-heavy tests. Xcode downloads remain blocked until storage is adequate.

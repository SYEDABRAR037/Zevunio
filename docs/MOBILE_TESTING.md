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

The Phase 8.1 Flutter suite passed 13/13 unit/widget/contract tests. `flutter analyze --no-pub` reports no issues. Coverage includes local/QA endpoint validation, privileged-key rejection, nullable response handling, role/verification/profile access projections, synthetic and credential-bearing external URL rejection, and session-record serialization validation.

## Backend regressions

The full isolated QA command is `npm run qa:isolated:test`. It runs database lint, pgTAP, REST/Storage authorization, notification and retention integrations, catalog/search checks, types, lint/typecheck/build, npm audit, Playwright and authenticated performance tests. Verify the marker before destructive `qa:isolated:prepare` or `qa:isolated:browser` actions. All test users are synthetic.

## Android device integration

The full integration command is `npm run mobile:qa:integration` from the repository root. It requires the marked QA project, synthetic local credentials, a booted Android emulator and the QA Next.js server at `127.0.0.1:3300`. The wrapper fails early if any prerequisite is missing. It installs and launches the native app and runs one scenario with real UI assertions: wrong-password error followed by successful sign-in, protected Opportunity Radar, Explore results, opportunity details and visible action controls, Saved, Notifications, notification preferences, referral and points-history screens, serialized secure-session persistence, profile/skill display, private profile-photo GET, logout and account switching without showing the first account's name. It uses `example.invalid` accounts only and does not write profile, opportunity, bookmark, referral or notification data.

The final integration run passed on AVD `ZevunioPhase81Pixel` / `emulator-5554`. Afterward, ADB installed and cold-launched the normal QA APK; the app restored a signed-in synthetic student and rendered that student's profile. The raw-JWT recovery defect was reproduced and fixed, and serialized session storage is covered by unit tests plus an on-device persistence assertion. This is one observed cold-start restoration, not a repeated lifecycle matrix.

No iOS Simulator or iOS plugin integration test ran because full Xcode and CocoaPods remain unavailable. Native onboarding, verification upload, profile completion, full filter combinations, bookmark mutations, notification mutations, referral attribution/reward changes, deep links and web/mobile synchronization remain untested in device flows. Android opened Saved, Notifications, referral and points screens but did not validate persistence-changing actions there.

`flutter pub outdated --no-transitive` reports that direct dependency versions are at their newest resolvable versions. `intl` remains at 0.20.2 because the installed Flutter SDK's `flutter_localizations` pins that version. The package resolver rejected 0.20.3 while `go_router` and SDK localization were present, so it was not forced. The unused direct `cupertino_icons` dependency was removed. The Dart SDK has no `pub audit` command, and `osv-scanner` was not installed, so this is a version and compatibility review rather than a CVE database scan. The root JavaScript dependency audit is separate.

The native screenshots are local and ignored under `.qa/phase-4.1-isolated/native-evidence/android/`. Automated widget tests do not establish full WCAG compliance or substitute for VoiceOver/TalkBack testing; neither TalkBack nor VoiceOver was exercised.

The full isolated web/backend runner passed 14/15 checks after fresh QA preparation. Its only failure was one browser institution-search request returning HTTP 503 after PostgreSQL `57014` during the parallel browser run. The same test passed 1/1 in a clean focused retry; record the full runner as 14/15, not 15/15. Database, API, Storage, notification, retention, search, catalog, lint, typecheck, build and audit checks passed. See `docs/PHASE_8_QA_REPORT.md` for details.

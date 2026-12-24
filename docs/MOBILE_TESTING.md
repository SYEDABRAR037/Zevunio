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

The current Flutter suite passed 6/6 tests after the final dependency lockfile and analyzer cleanup. `flutter analyze --no-pub` reports no issues. Coverage includes the Zevunio brand widget, local/QA endpoint validation, privileged-key rejection, QA host/port rejection, nullable response collection handling and refusal of unsafe or synthetic registration destinations. There are no device integration tests yet, so these checks do not replace signed-in Android or iOS flows.

## Backend regressions

The full isolated QA command is `npm run qa:isolated:test`. It runs database lint, pgTAP, REST/Storage authorization, notification and retention integrations, catalog/search checks, types, lint/typecheck/build, npm audit, Playwright and authenticated performance tests. Verify the marker before destructive `qa:isolated:prepare` or `qa:isolated:browser` actions. All test users are synthetic.

## Device integration

No Android emulator image/device was available during this validation. Full Xcode setup is pending, so no iOS simulator or iOS plugin integration test ran. The Android ARM64 debug APK compiled successfully, but no installation or launch was claimed. Once tooling is installed, add and execute repeatable flows for auth/deep links, current server access, onboarding, synthetic verification upload, profile completion, discovery, bookmarks, notifications, referrals and account switching on both platforms.

`flutter pub outdated --no-transitive` reports that direct dependency versions are at their newest resolvable versions. `intl` remains at 0.20.2 because the installed Flutter SDK's `flutter_localizations` pins that version. The package resolver rejected 0.20.3 while `go_router` and SDK localization were present, so it was not forced. The unused direct `cupertino_icons` dependency was removed. The Dart SDK has no `pub audit` command, and `osv-scanner` was not installed, so this is a version and compatibility review rather than a CVE database scan. The root JavaScript dependency audit is separate.

Automated widget tests do not establish full WCAG compliance or substitute for VoiceOver/TalkBack testing.

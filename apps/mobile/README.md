# Zevunio mobile

This Flutter application is the native student client for the existing Zevunio Supabase backend. It is not a second database or an authorization authority. Current role, student verification, account restrictions, profile completion and academic eligibility continue to be decided by the existing backend and RLS.

## Toolchain

- Flutter 3.44.2 stable
- Dart 3.12.2
- Android SDK 37.0.0
- Development identifiers `com.zevunio.mobile.dev` on Android and iOS
- The development authentication callback is `zevunio-dev://auth/callback`

## Run

Start the desired local backend first. Then use `npm run mobile:run -- <local|qa> <android|ios>` from the repository root. The helper reads only the public Supabase URL and publishable key, rejects secret/service keys, checks the isolated QA marker when using QA, and selects `10.0.2.2` for Android Emulator networking.

For isolated QA, the Next.js app must also be running from `.qa/phase-4.1-isolated/project` on port 3300. Start or prepare that disposable project only through the documented guarded scripts.

After booting the marker-verified QA services and starting the QA app, `npm run mobile:qa:integration` runs six independent Android scenarios. They cover protected discovery/profile reads and account switching, a rejected-student gate, bookmark and notification mutations, a pending student submission with duplicate report protection, registration validation with a Mailpit receipt, and native custom-institution/Class 11 onboarding with persisted unverified claims. The helper checks the QA marker, synthetic `.invalid` credentials, online emulator and port 3300 before running. It passes compile-time test values through an ignored mode-0600 JSON file under `.qa`, not tracked Dart source. Normal completion removes the file. Its onboarding setup only clears that named synthetic account's unsubmitted profile and `not_submitted` placeholder, and refuses if review history exists. The integration command does not reset the regular database.

See [mobile development setup](../../docs/MOBILE_DEVELOPMENT_SETUP.md) for exact commands, simulator setup and safe environment rules.

The native app icon and launch image use the Zevunio compass mark. Regenerate platform raster assets from `apps/mobile/assets/zevunio_app_icon.svg` with `npm run mobile:icons` at the repository root.

## Validate

```sh
cd apps/mobile
flutter pub get
dart format lib test integration_test
flutter analyze
flutter test
flutter build apk --debug --target-platform android-arm64
```

Phase 8.1 has 13 passing Flutter unit/widget/contract tests and 6/6 Android emulator integration targets. A fresh isolated runner passed 14/15 steps, including 457 pgTAP, 44 REST/Storage, 47 Playwright and all application checks. Its authenticated opportunity keyword benchmark still timed out at 50,000 rows with PostgreSQL `57014`. Full Xcode remains unavailable and current disk space is about 4 GiB. See [mobile testing](../../docs/MOBILE_TESTING.md) and the dated [Phase 8 QA report](../../docs/PHASE_8_QA_REPORT.md) for actual coverage and limitations.

Device-level integration tests require a running emulator or authorized test device. Do not use real student documents or production credentials.

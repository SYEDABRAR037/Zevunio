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

For isolated QA, use the guarded `qa:isolated:*` npm scripts against a disposable local project. Never point stateful tests at shared or hosted data.

Native integration tests use isolated local services and synthetic accounts. Their fixtures and credentials stay outside tracked source, and test helpers verify the disposable-project marker before any state-changing workflow. Never point stateful tests at a shared or hosted database.

For local backend prerequisites and repository setup, start with the root [README](../../README.md). Native runtime-specific checks should use local synthetic accounts and a local Supabase backend.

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

Run `flutter test` and `flutter analyze` from this directory. Integration tests need a separately prepared disposable local backend. Build artifacts, screenshots, credentials, traces, and database state are development-only and are not part of a public source snapshot.

Device-level integration tests require a running emulator or authorized test device. Do not use real student documents or production credentials.

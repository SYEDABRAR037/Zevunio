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

## Campus Ambassador workspace

The authenticated `/ambassadors` route uses the existing server-authorized RPCs for applications, training, campaigns, tasks, growth, recognition, approved resources, and private partnership proposals. It does not contain moderator controls and does not enable any default-off programme or growth flag. The public `/g/:code` route is only an invitation resolver and does not confer membership. Referral/tracking values remain server-validated signup hints.

Issued certificate PDFs are fetched from the Next.js mobile API using the current Supabase bearer token and the owner-scoped certificate RPC. The app shares the bytes using the native share sheet. This source and its widget/contract tests do not establish native device behavior, persisted attribution, cross-platform synchronization, or production readiness. See [MOBILE_API_CONTRACT.md](../../docs/MOBILE_API_CONTRACT.md) and [MOBILE_TESTING.md](../../docs/MOBILE_TESTING.md).

QR images are rendered locally with `qr_flutter` 4.1.0 and its `qr` 3.0.3 dependency. The resolved package licenses are BSD 3-Clause. No external QR generation service receives tracking data. Dart/native dependency advisory scanning remains outstanding.

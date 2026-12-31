# Mobile development setup

## Verified environment

Validated toolchain: Flutter 3.44.2 stable, Dart 3.12.2, macOS 15.8.3 ARM64, Android SDK/Build Tools 37.0.0, emulator 36.6.11, Java 25.0.1. Android licenses are accepted. The booted `ZevunioPhase81Pixel` AVD uses a Pixel 7 profile, Google APIs ARM64 system image, Android 16/API 36, and appears as `emulator-5554` in ADB and Flutter. `flutter doctor -v` confirms Android is ready.

Full Xcode is still not installed. The active Apple developer directory is `/Library/Developer/CommandLineTools`; `xcodebuild` reports that full Xcode is required, and no Simulator runtime is available. macOS is 15.8.3 and the latest filesystem check showed about 4 GiB available. Apple's Xcode requirements identify Xcode 26.3 as compatible with macOS Sequoia 15.6 or later, so this OS meets that version's minimum. No Xcode installation or cache deletion was attempted because available space is limited. The project has no Podfile or installed CocoaPods. Its generated Flutter plugin metadata says Swift Package Manager is disabled, although several resolved iOS plugins ship package manifests and the generated Xcode project references Flutter's generated plugin package. Dependency resolution cannot be determined or validated without Xcode. After Xcode installation, first try Flutter's supported Swift Package Manager integration for every resolved plugin. If the dependency set cannot resolve there, use the plugin-supported CocoaPods path. Do not install redundant package managers before that validation. Do not automatically upgrade macOS or delete Docker, Supabase or personal files to create space. See [Apple Xcode system requirements](https://developer.apple.com/xcode/system-requirements) and [Flutter iOS setup](https://docs.flutter.dev/platform-integration/ios/setup).

## Existing regular local backend

The web app is expected at `127.0.0.1:3000` and Supabase at `127.0.0.1:54321`. The mobile run helper reads only public values from the ignored root `.env.local` and refuses a non-loopback URL or privileged key.

```sh
# From the repository root
npm run dev -- --hostname 127.0.0.1 --port 3000
npm run mobile:run -- local android
npm run mobile:run -- local ios
```

Android Emulator uses `10.0.2.2` as the host alias. The iOS Simulator uses `127.0.0.1`. A physical device needs an explicitly configured secure reachable backend and is not supported by this loopback helper.

## Isolated synthetic QA

Only use the reserved project marker and ports `56321` API, `56322` database, `56324` Mailpit and `3300` app. The run helper verifies the independent marker before reading the QA environment.

```sh
# Safe to start the existing marked project. This does not reset its database.
npm run qa:isolated:start

# Start the already-built QA app in a separate terminal.
npm --prefix .qa/phase-4.1-isolated/project run start -- --hostname 127.0.0.1 --port 3300

# In another terminal, from the repository root
npm run mobile:run -- qa android
# Or after Xcode is configured
npm run mobile:run -- qa ios

# Run the repeatable Android integration scenario after the QA app is listening.
npm run mobile:qa:integration
```

The native QA wrapper verifies the marker, local synthetic account file, online Android emulator and HTTP 200 response from port 3300. It writes compile-time test values to `.qa/phase-4.1-isolated/.mobile-integration-defines.json` with mode 0600. The path is ignored and is removed after normal completion. If a process is forcibly interrupted, the file may remain only in the ignored QA directory and the next marker-verified wrapper run removes that exact path before using it. Credentials are never inserted into tracked Dart source or printed. The Android emulator reaches host services through `10.0.2.2`. Six separate integration targets run so a failed scenario does not prevent later scenarios. The registration target uses only a fresh `example.invalid` account and checks delivery through isolated Mailpit on port 56324. The onboarding target resets only the named synthetic account's unsubmitted onboarding rows, and refuses to alter a record with submitted or reviewed verification history.

`npm run qa:isolated:prepare` destructively resets only the separately marked disposable QA project and reseeds synthetic records. `npm run qa:isolated:test` now performs the same guarded preparation before its full run. Never use either against the regular project at port 54322. Do not copy credentials from `.qa` into documentation or source control.

## Flutter checks

```sh
cd apps/mobile
flutter pub get
dart format lib test integration_test
flutter analyze
flutter test
flutter devices
flutter emulators
flutter build apk --debug --target-platform android-arm64
```

Launch the current AVD with `flutter emulators --launch ZevunioPhase81Pixel`. The tested APK path is `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`; actual installation and launch commands are in `docs/MOBILE_BUILD_AND_RELEASE.md`. iOS Simulator builds and SPM/CocoaPods plugin integration must be validated after full Xcode installation, first-launch setup and simulator runtime installation. Do not run a production or release build with local URLs or test credentials.

### Separate Phase 8.1E QA profile (currently blocked)

The owner-authorized replacement profile is `ZevunioPhase81QA`. It uses `.qa/phase-8.1-isolated/project`, app port 3400, API port 57321 and database port 57322. The profile is explicitly selected through `npm run qa:phase81:start`, `prepare`, `browser`, `test` and `stop`. It has its own marker, named database and Storage volumes, and Docker network. Do not change the existing Phase41 profile or point this profile at regular port 54322.

On the current Docker runtime, the custom network's configured loopback option did not produce service bindings that pass the runtime `127.0.0.1` assertion. Startup stopped only the new project's containers. The project is preserved but stopped, and no migrations or synthetic fixture setup ran. Do not run `qa:phase81:prepare`, `qa:phase81:browser` or `qa:phase81:test` until Docker publishes every service explicitly on IPv4 loopback and this is independently verified. Do not disable or loosen the guard. The Phase41 project remains stopped and unchanged. See [the Phase 8 QA report](PHASE_8_QA_REPORT.md) for exact results.

### Current storage gate (2026-12-26)

The latest read-only check found 6.0 GiB available on a 228 GiB data volume at 98% capacity. This is insufficient for downloading full Xcode and is a reason to defer the complete native regression suite. The read-only audit found a 12 GiB npm content cache and about 2.0 GiB of copied isolated-QA Flutter `.dart_tool` and `build` artifacts as possible cleanup candidates. No cleanup was performed. Obtain the owner's explicit choice before removing either named cache. Preserve the Android SDK image, `ZevunioPhase81Pixel` AVD, root application builds, Docker volumes and recovery snapshots. Do not run broad Docker prune commands.

A later check found 5.8 GiB available. The exact generated-artifact cleanup candidates are the copied isolated-QA `apps/mobile/.dart_tool` (~1.2 GiB), copied `apps/mobile/build` (~823 MiB), and root `apps/mobile/build/flutter_driver_commands_0.log` (~244 MiB). This set could recover roughly 2.2 GiB. No deletion has occurred; wait for explicit owner approval. The large root APK is excluded from cleanup.

The owner approved and the cleanup was completed for exactly those three targets. No other data was removed. After focused Android integration builds, 6.3 GiB remained available. Do not delete additional caches or application artifacts without a separate approval. Full Xcode remains unavailable and no iOS download was attempted.

The `mobile:qa:integration` preflight invokes Supabase CLI status. In a sandbox, set `SUPABASE_TELEMETRY_DISABLED=1` for that command. The QA guard itself now supplies this exact documented value to its child process. The focused auth test passed against the existing marker-verified project without running `qa:isolated:prepare` or resetting its database. It verified the password update and login path after the router and reset-flow corrections.

The most recent continuation passed that focused Android auth scenario, Flutter analysis, and 13/13 Flutter unit/widget/contract tests. A later attempt at the complete six-target native suite passed its runtime target, then stalled in the mutations target and was interrupted without a result; the remaining four targets did not run. The approved cleanup removed only the QA-copy mobile `.dart_tool` and `build` directories plus the generated root Flutter driver log. Latest free space was about 4.1 GiB. Do not infer full suite success from the focused result.

### Current preflight and validation — 2026-12-30

The preferred feature checkout is at the verified hosted-acceptance commit. Free space was 45 GiB before the debug build and 40 GiB afterward on macOS 15.8.5. Flutter 3.44.2 and Dart 3.12.2 are installed. The Android SDK contains platform tools, emulator and system-image directories, and the `ZevunioPhase81Pixel` AVD definition. ADB reported no attached device; no emulator was launched or wiped. `flutter analyze --no-pub` passed and `flutter test --no-pub` passed 36/36. The Android debug APK build passed at `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`.

The active Apple developer directory remains Command Line Tools, and `simctl` is unavailable. Apple documents Xcode 26.3 for macOS 15.6 or later, making it OS-compatible with macOS 15.8.5. Xcode and simulator-runtime installation were not attempted. The actual installation size for Xcode plus a runtime is unverified. The preserved local QA stacks remain unsuitable for native integration until effective loopback bindings pass the existing guard. Do not start a replacement backend without owner approval of its configuration and safeguards.

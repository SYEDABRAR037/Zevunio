# Mobile development setup

## Verified environment

Validated toolchain: Flutter 3.44.2 stable, Dart 3.12.2, macOS 15.8.3 ARM64, Android SDK/Build Tools 37.0.0, emulator 36.6.11, Java 25.0.1. Android licenses are accepted. The booted `ZevunioPhase81Pixel` AVD uses a Pixel 7 profile, Google APIs ARM64 system image, Android 16/API 36, and appears as `emulator-5554` in ADB and Flutter. `flutter doctor -v` confirms Android is ready.

Full Xcode is still not installed. The active Apple developer directory is `/Library/Developer/CommandLineTools`; `xcodebuild` reports that full Xcode is required, and CocoaPods is absent. The owner previously said they would install and configure Xcode, but the current machine check still shows the iOS toolchain blocked.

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

The native QA wrapper verifies the marker, local synthetic account file, online Android emulator and HTTP 200 response from port 3300. It writes credentials temporarily to an ignored Dart test support file and restores its placeholder in a `finally` block. It never prints the password. The Android emulator reaches host services through `10.0.2.2`.

`npm run qa:isolated:prepare` destructively resets only the separately marked disposable QA project and reseeds synthetic records. Never use it against the regular project at port 54322. Do not copy credentials from `.qa` into documentation or source control.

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

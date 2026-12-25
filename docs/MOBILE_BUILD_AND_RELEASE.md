# Mobile build and release

## Development build

Regenerate the native launcher and launch-screen assets after editing `apps/mobile/assets/zevunio_app_icon.svg` with `npm run mobile:icons` from the repository root.

The validated Android development artifact was built for ARM64 with the public publishable key from the marker-verified `ZevunioPhase41QA` project:

`apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`

The APK is ignored and must not be committed. The build used Flutter 3.44.2, Dart 3.12.2, Android SDK 37.0.0, Java 25.0.1 and Gradle 9.1.0. It targets `10.0.2.2:56321` for Supabase and `10.0.2.2:3300` for the QA web API. Phase 8.1 installed and launched this APK on the `ZevunioPhase81Pixel` Pixel 7-profile AVD (Android 16/API 36, ARM64). The integration test exercised synthetic login, protected Radar and profile reads, session storage, photo retrieval and account switching. `adb shell am start -W` returned an 8,974 ms cold-start observation on the debug emulator; this single sample is not a percentile or a production-device guarantee.

Install and open the built APK on the booted emulator:

```sh
adb -s emulator-5554 install -r apps/mobile/build/app/outputs/flutter-apk/app-debug.apk
adb -s emulator-5554 shell am start -W -n com.zevunio.mobile.dev/com.zevunio.mobile.dev.MainActivity
```

The integration run and standalone install/launch are distinct checks: Flutter drive performed the real authenticated test journey, and ADB then installed/launched the APK as a normal app. Debug builds may log skipped frames during first startup and keyboard animation.

To build again from `apps/mobile`:

```sh
flutter build apk --debug --target-platform android-arm64 \
  --dart-define=ZEVUNIO_ENV=qa \
  --dart-define=SUPABASE_URL=http://10.0.2.2:56321 \
  --dart-define=SUPABASE_PUBLISHABLE_KEY=<local-public-publishable-key> \
  --dart-define=ZEVUNIO_SITE_ORIGIN=http://10.0.2.2:3300
```

The local QA key is public by design, but keep the ignored APK local because it is bound to a disposable environment. For interactive runs, use the root `npm run mobile:run -- qa android` helper. It reads the public key from the marker-verified QA environment without printing it.

## iOS

iOS Simulator build remains blocked because full Xcode is not installed and the active developer directory is `/Library/Developer/CommandLineTools`. `xcodebuild` cannot run, Flutter Doctor reports incomplete Xcode, CocoaPods is absent, and no Simulator runtime is available. The owner earlier indicated they would install Xcode, but the latest check still shows this blocker. After Xcode is installed, select its developer directory, complete first-launch/license setup, install a simulator runtime, install/validate CocoaPods as needed, and rerun Flutter Doctor. No iOS app bundle, IPA, code signing or store upload has been produced.

## Release gates

Production app identifiers, Apple/Google signing, store accounts, legal/privacy review, production endpoint configuration, hosted email/push and live media intake are intentionally not configured. A development debug build is not production-ready.

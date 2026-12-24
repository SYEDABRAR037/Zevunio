# Mobile build and release

## Development build

Regenerate the native launcher and launch-screen assets after editing `apps/mobile/assets/zevunio_app_icon.svg` with `npm run mobile:icons` from the repository root.

The validated Android development artifact was built for ARM64 with the public publishable key from the marker-verified `ZevunioPhase41QA` project:

`apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`

The APK is ignored and must not be committed. The build used Flutter 3.44.2, Dart 3.12.2, Android SDK 37.0.0, Java 25.0.1 and Gradle 9.1.0. It targets `10.0.2.2:56321` for Supabase and `10.0.2.2:3300` for the QA web API. No Android emulator image or attached device was available, so install, launch, authentication and runtime connectivity were not validated.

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

iOS Simulator build is blocked because full Xcode is not installed and the active developer directory is `/Library/Developer/CommandLineTools`. `xcodebuild` cannot run and Flutter cannot enumerate an iOS Simulator runtime. The owner has said they will install Xcode and complete first-launch setup. After that, run `sudo xcode-select --switch /Applications/Xcode.app/Contents/Developer`, accept the Xcode license and first-launch prompts, install a simulator runtime in Xcode, then validate Flutter and CocoaPods before building. No IPA, code signing or store upload has been produced.

## Release gates

Production app identifiers, Apple/Google signing, store accounts, legal/privacy review, production endpoint configuration, hosted email/push and live media intake are intentionally not configured. A development debug build is not production-ready.

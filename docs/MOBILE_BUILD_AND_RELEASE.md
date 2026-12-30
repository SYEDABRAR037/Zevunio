# Mobile build and release

## Hosted Android acceptance

The manual-only Android hosted QA workflow is documented in PHASE_8_1_ANDROID_HOSTED_QA.md. It uses the public standard ubuntu-24.04 runner, checks capacity and KVM before setup, and runs an API 36 x86_64 emulator against a fresh marker-verified Phase81 synthetic backend. It installs no signing credentials and uploads no APK or QA evidence. The smoke and focused workflow scopes have not yet been run, so the local debug APK build is still distinct from hosted installation and runtime acceptance.

Flutter's QA endpoint guard permits only two explicit disposable local tuples. Phase41 is API 56321, app 3300, Mailpit 56324. Phase81 is API 57321, app 3400, Mailpit 57324. The native test helpers derive these values from the selected profile and preserve the marker checks.

## Development build

Regenerate the native launcher and launch-screen assets after editing `apps/mobile/assets/zevunio_app_icon.svg` with `npm run mobile:icons` from the repository root.

The validated Android development artifact was built for ARM64 with the public publishable key from the marker-verified `ZevunioPhase41QA` project:

`apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`

The APK is ignored and must not be committed. The build used Flutter 3.44.2, Dart 3.12.2, Android SDK 37.0.0, Java 25.0.1 and Gradle 9.1.0. It targets `10.0.2.2:56321` for Supabase and `10.0.2.2:3300` for the QA web API. Phase 8.1 installed and launched this APK on the `ZevunioPhase81Pixel` Pixel 7-profile AVD (Android 16/API 36, ARM64). All six native integration targets passed in a final sequential run. The onboarding scenario persisted a custom institution and Class 11 claim while confirming the student remained unverified. A final host-level ADB check confirmed the native main activity resumed and captured `phase-8-1-continuation-runtime.png` in the ignored evidence directory. Earlier debug-emulator start samples were five cold starts at 5,240–6,418 ms (median 5,992 ms) and five warm foreground resumes at 139–930 ms (median 409 ms). These small samples are from a software-rendered emulator, not release-mode or production-device estimates.

Install and open the built APK on the booted emulator:

```sh
adb -s emulator-5554 install -r apps/mobile/build/app/outputs/flutter-apk/app-debug.apk
adb -s emulator-5554 shell am start -W -n com.zevunio.mobile.dev/com.zevunio.mobile.dev.MainActivity
```

The integration run and standalone install/launch are distinct checks: Flutter integration_test performed the authenticated test journeys, and ADB installed/launched the APK as a normal app. Debug builds may log skipped frames during first startup and keyboard animation. This AVD was resource constrained and used software rendering, so its frame performance is not representative of a release build or physical device.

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

iOS Simulator build remains blocked because full Xcode is not installed and the active developer directory is `/Library/Developer/CommandLineTools`. `xcodebuild` cannot run, Flutter Doctor reports incomplete Xcode, no Simulator runtime is available, and current disk space is about 4 GiB. macOS 15.8.3 meets Apple's published Xcode 26.3 minimum of macOS 15.6. The project has no Podfile, CocoaPods is absent, and generated plugin metadata currently reports Swift Package Manager disabled. Several resolved native plugins have Swift package manifests, but the complete plugin dependency graph has not been resolved. After Xcode is installed, enable and validate the supported Flutter Swift Package Manager path first. Add CocoaPods only if that graph cannot resolve all plugins. Then complete Xcode first-launch/license setup, install a Simulator runtime, resolve native dependencies and rerun Flutter Doctor. No iOS app bundle, IPA, code signing or store upload has been produced.

## Release gates

Production app identifiers, Apple/Google signing, store accounts, legal/privacy review, production endpoint configuration, hosted email/push and live media intake are intentionally not configured. A development debug build is not production-ready.

On 2026-12-26, a fresh disk check measured 6.0 GiB available and 98% volume capacity. `xcodebuild -version` still reports that full Xcode is required, `xcrun simctl` is unavailable and no `pod` executable is installed. No download or installation was attempted. Defer Xcode until the owner approves a safe, explicitly scoped cache cleanup and there is sufficient free space for Xcode and a Simulator runtime.

## 2026-12-30 build check

Without changing dependencies, `flutter build apk --debug --no-pub` completed successfully with Flutter 3.44.2/Dart 3.12.2. The generated debug artifact is `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`. It was not installed or launched and is not a signed release artifact. The host had 45 GiB before the build and 40 GiB after it. The `ZevunioPhase81Pixel` AVD exists, while the ADB device list was empty. Native runtime acceptance remains open.

Full Xcode remains absent and `simctl` is unavailable. Apple lists Xcode 26.3 as compatible with macOS Sequoia 15.6 or later, so macOS 15.8.5 meets that version requirement. Installation, first-launch/license setup, Swift Package Manager or CocoaPods resolution, Simulator runtime download, iOS build, and iOS testing were not performed. Xcode installation still requires separate owner approval.

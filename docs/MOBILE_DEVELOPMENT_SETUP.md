# Mobile development setup

## Verified environment

Validation used Flutter 3.44.2 stable, Dart 3.12.2, macOS 15.8.3 ARM64, Android SDK 37.0.0, Java 25.0.1 and Android Build Tools 37.0.0. Android licenses are accepted. No emulator or physical Android device was registered during this run. Full Xcode was unavailable during validation. The owner stated they will install Xcode and complete first launch setup. CocoaPods was also absent when `flutter doctor -v` ran.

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
```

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

Use `flutter run` through the guarded helper after an emulator is installed. iOS Simulator builds and SPM/CocoaPods plugin integration must be validated after Xcode's first-launch/license setup. Do not run a production or release build with local URLs or test credentials.

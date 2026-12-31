# Phase 8.1 hosted Android acceptance

## Status

The separate workflow source is .github/workflows/zevunio-android-qa.yml. It is manual-only and has not yet been dispatched. A workflow definition is not evidence of Android execution or acceptance.

## Run the workflow

1. Open the repository's **Actions** tab.
2. Select **Zevunio Phase 8.1 Android hosted QA**.
3. Select **Run workflow** and choose the feature/phase-8-flutter-mobile-app branch.
4. Choose **smoke** first. This boots the API 36 x86_64 emulator and runs one authenticated native runtime scenario against synthetic QA.
5. After reviewing the run and resource report, dispatch **focused** to run the additional native integration scenarios.

The workflow stops before setup if the selected branch is wrong, the repository is not public, available runner disk or memory is below its thresholds, or the KVM device and x86 virtualization capability are absent. Its job timeout is bounded at 120 minutes. A preflight failure is recorded as blocked infrastructure and does not count as a passed Android test.

## Isolated services and test data

The hosted job selects only the phase81 profile: project ZevunioPhase81QA, API 57321, database 57322, Mailpit 57324, and web app 3400. It creates a fresh runner-local marker and uses the existing QA guard to verify project, port, network and loopback binding identities before database preparation. The disposable hosted database is prepared from the migration chain with public-data-only institution import, synthetic adult accounts, fictional images, local Mailpit and no-network notification mocks.

Android reaches the host's loopback-bound services through the emulator's supported 10.0.2.2 host alias. The backend continues to use the verified marker and effective loopback checks. No wildcard port, regular Zevunio database, local Mac service, production provider or private fixture is permitted.

The job uses read-only repository permissions, signature-verified pinned GitHub Actions, Flutter 3.44.2, the lockfile, runner Java constrained to the checked Gradle-compatible range, and a Pixel 7 profile with an API 36 google_apis x86_64 image installed from the official Android SDK repository. It uploads no artifact. Job output and the summary must not include credentials, confirmation links, raw authentication logs, identity images, screenshots or database content. Test result rows contain scenario names and pass/fail status only.

The smoke scope runs qa_runtime_test.dart. The focused scope also installs the Chromium version matched to the repository lockfile for the host-side review flow, then runs authentication callbacks, academic onboarding, bookmarks and notifications, submissions and reports, access gates and account isolation, and the end-to-end verification/profile/referral journey. The integrated journey uses the real native image picker with generated synthetic images and web administrator review. These are emulator results, not physical-device results.

## Coverage limits

The Flutter widget suite includes automated Android tap-target and accessible-label guidelines for the welcome actions. This is representative automated coverage, not a whole-app accessibility audit. TalkBack and physical-device acceptance remain manual requirements. The focused run exercises the integration scenarios available in the repository. It does not claim physical-device compatibility, Google Play release signing, public distribution, iOS coverage, production email or push delivery, complete TalkBack acceptance, or full release readiness. The full Phase 8.1E web workflow remains separate and unchanged.

The repository's prior Dart package review was targeted, not a comprehensive CVE scan. This workflow does not claim that npm audit covers Dart or Android Gradle dependencies. A scanner against the Dart lockfile and resolved Android Gradle graph remains a release-preparation requirement.

No QA result is accepted until a real workflow run completes. Record its URL, head commit, emulator/API/ABI, preflight capacity, scenario counts, failures and blocked scenarios in the mobile testing and release-readiness reports. Do not upload raw test artifacts when summarizing the run.

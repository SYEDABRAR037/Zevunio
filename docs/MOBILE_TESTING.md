# Mobile testing

## Phase 9A–9C source checkpoint — 2026-12-31

The Flutter Settings privacy entry now opens `/settings/privacy`. The privacy screen shows the signed-in email and private-profile status, links to existing notification and Campus Ambassador consent controls, and uses the shared account privacy RPCs. Privacy/settings widget tests passed **4/4**. The complete `flutter test --no-pub` run passed **53/53**, and `flutter analyze` reported no issues. These are unit/widget results only. No native runtime, accessibility technology, backend RPC, store acceptance or persisted web/mobile synchronization was tested. See [PHASE_9_PRODUCTION_CONTINUATION_CHECKLIST.md](PHASE_9_PRODUCTION_CONTINUATION_CHECKLIST.md) for the current source-validation evidence.

## Historical Phase 9D.5 source-only integration status

The Campus Ambassador workspace, public `/g/{code}` invite resolution, local QR and bearer-authenticated owner-scoped certificate PDF route have source-level coverage. Flutter analysis passed and Flutter tests passed **49/49**. The growth source suite passed **10/10**, recognition passed **12/12**, QA diagnostics passed **32/32**, and QA isolation passed **11/11**. ESLint passed with zero errors and one existing warning. A focused web TypeScript check passed for changed route and signup modules.

The full root TypeScript check was attempted twice, with 4 GiB and 6 GiB Node heap limits. Both attempts ended in heap exhaustion without TypeScript diagnostics. The production build was not run. `npm audit --audit-level=low` reported zero vulnerabilities for the JavaScript lockfile. No Dart/native advisory scanner was available. No database, REST/Storage, notification, authenticated browser, hosted workflow, Android or iOS runtime, native share sheet, or persisted cross-platform sync test ran. The 714 pgTAP assertions remain planned. These source checks do not close Phase 9D.5 acceptance or Phase 8.1 native acceptance.

## Hosted Android workflow preparation

The separate manual-only workflow described in PHASE_8_1_ANDROID_HOSTED_QA.md is intended for a fresh GitHub-hosted Ubuntu runner. It selects the existing marker-guarded Phase81 profile and checks runner RAM, disk and KVM before expensive setup. The workflow source has been added but no Android run has occurred yet. Dispatch smoke before focused. The local Mac Phase81 project, ports, Docker state and databases remain outside this workflow.

## Final student journey integration — 2026-12-28

The dedicated cross-platform scenario is implemented as `apps/mobile/integration_test/qa_student_journey_test.dart`, coordinated by `scripts/mobile-qa-student-journey.mjs` and selected with `npm run mobile:qa:student-journey`. The runner selects its marker and ports from the explicit QA profile. Local runs retain the Phase41 defaults, while the hosted Android workflow selects the independent Phase81 profile. The host-side Playwright process keeps administrator credentials out of Dart defines and uses only synthetic `example.invalid` accounts. Flutter builds from an ignored source-only QA workspace so it cannot overwrite the existing root APK. The isolated build copy is restricted to the connected emulator's `arm64-v8a` ABI.

The full journey remains **incomplete**. The latest actual Android run used a freshly generated synthetic `example.invalid` account and the marker-verified QA backend. Registration, Mailpit confirmation, the native callback, AIT search and selection, `1st Year`, B.Tech, Computer Engineering, and persisted onboarding all completed. Academic claims remained unverified, and the protected dashboard request was denied with SQLSTATE `42501` as required.

The run then opened the native Android photo picker and stopped before selecting or uploading an image. An emulator screenshot shows a system “System UI isn't responding” dialog over the picker. The coordinator timed out waiting for the picker to return. Evidence is `.qa/phase-4.1-isolated/native-evidence/android/journey-verification-picker-failure.png`. This confirms an emulator runtime failure, while the underlying Android ANR cause remains undetermined. No ID image was uploaded, no admin review occurred, and no profile, referral, reward, synchronization or revocation workflow was reached.

The runner built and installed an arm64-only APK from an ignored source-copy workspace. The existing root debug APK was not its build target. After the latest integration-test changes, `dart format --set-exit-if-changed` reported no changes, `flutter analyze` passed, and `flutter test --no-pub` passed 36/36. No migration was added. The isolated database may contain synthetic records from partial journeys. The regular database and owner account were not accessed or changed.

Earlier repository-wide `npm run lint` and targeted ESLint invocations stalled without progress. No web application source changed in this work. iOS, assistive-technology and 50,000-opportunity search limitations remain unchanged.

## Android picker recovery continuation — 2026-12-28

The existing `ZevunioPhase81Pixel` AVD was cold-booted with `-no-snapshot-load`; its data was not wiped. Android reported boot complete and initially reported no ANR since that boot. The AVD is Android 16/API 36 Google APIs ARM64, emulator 36.6.11.0. Its config specifies 2 GiB RAM and disables GPU acceleration. Emulator startup increased guest RAM to 2560 MiB and reported 4596 MiB host memory available against 5120 MiB for hardware rendering, selecting SwiftShader/llvmpipe software rendering. The host has 16 GiB physical RAM and had 22–25 GiB free disk during this continuation. This resource/renderer condition is a plausible contributor to UI stalls. The clean shutdown emitted a `glTexImage2D` error and a context-restore error, adding evidence of renderer instability without proving it caused the picker ANR. The precise ANR cause is unknown. Existing ANR log entries were older and did not provide a current picker stack.

The runner now reads only the current resumed activity/current focus, checks for ANR dialogs, applies per-ADB-command timeouts with abort support, prepares images before opening the picker, waits for exact MediaStore rows, and chooses only a semantic album/image accessibility target. The blind coordinate fallback was removed. A shell quoting defect in the first MediaStore filter attempt was corrected after a read-only exact-file query.

`npm run mobile:qa:picker-smoke` built and installed its isolated APK, indexed three synthetic fixtures, and started the actual Android picker screen. The first selection did not complete. The runner detected the Android System UI ANR in the picker UI and stopped. Result: **0/3 image preview cycles passed**. No document was uploaded. Android became unresponsive to the final diagnostic screenshot command, so the latest failure has redacted JSON state at `.qa/phase-4.1-isolated/native-evidence/android/picker-selection-failed.json`; the earlier captured ANR screen remains at `.qa/phase-4.1-isolated/native-evidence/android/journey-verification-picker-failure.png`. The emulator was then stopped with SIGINT and saved its normal boot snapshot without wiping data. No profile picker, verification, admin review, referral, or full student journey was attempted after this smoke failure.

The project code and all 36 Flutter unit/widget/contract tests passed static validation in this continuation. The dedicated native smoke remains blocked by AVD System UI responsiveness. Do not keep rerunning it on this AVD. Use an authorized physical Android device or a stable emulator/runtime with reliable graphics support. The independent full student journey was not resumed because its prerequisite picker smoke failed.

## Flutter tests

Run from `apps/mobile`:

```sh
dart format lib test integration_test
flutter analyze
flutter test
flutter devices
flutter emulators
```

Current Flutter unit/widget/contract suite passed 36/36 on 2026-12-28. `flutter analyze` reported no issues. Coverage includes local/QA endpoint validation, privileged-key rejection, nullable response handling, role/verification/profile access projections, synthetic and credential-bearing external URL rejection, session-record serialization, verification stale-state handling, account switching and mandatory profile editing.

## Backend regressions

The full isolated QA command is `npm run qa:isolated:test`. It runs database lint, pgTAP, REST/Storage authorization, notification and retention integrations, catalog/search checks, types, lint/typecheck/build, npm audit, Playwright and authenticated performance tests. Verify the marker before destructive `qa:isolated:prepare` or `qa:isolated:browser` actions. All test users are synthetic.

## Android device integration

The full integration command is `npm run mobile:qa:integration` from the repository root. It requires the marked QA project, synthetic local credentials, a booted Android emulator and the QA Next.js server at `127.0.0.1:3300`. The wrapper fails early if any prerequisite is missing, then runs each selected native scenario independently. It uses `example.invalid` accounts only and always restores placeholder-only credential source.

All six Android integration targets passed on AVD `ZevunioPhase81Pixel` / `emulator-5554` in the final sequential suite. `qa_runtime_test.dart` checks invalid then valid sign-in, protected screens, serialized session persistence, private profile-photo GET, account switching and opportunity navigation. `qa_access_gate_test.dart` verifies a rejected student remains blocked. `qa_mutations_test.dart` changes and restores a bookmark and notification settings and reads persisted notification state. `qa_submission_report_test.dart` verifies pending student submission and duplicate report protection. `qa_auth_registration_test.dart` checks invalid signup input, enumeration-safe duplicate signup, fresh synthetic signup, confirmation UI, actual Mailpit receipt, generic resend feedback with a 60-second disabled cooldown and generic password-recovery messaging. `qa_onboarding_test.dart` saves a custom institution, state, Class 11 and stream through the UI, checks exactly six standard class/year choices and confirms persisted academic claims remain unverified. It does not complete confirmation/reset deep links or the full course/branch catalog journey.

Five `adb shell am start -W` debug-emulator samples measured cold starts at 6,311, 5,992, 5,955, 6,418 and 5,240 ms (median 5,992 ms, range 5,240–6,418 ms). Five warm foreground resumes measured 930, 699, 154, 409 and 139 ms (median 409 ms, range 139–930 ms). These small samples use a software-rendered, memory-constrained Android 16 emulator and debug build. They are not profile/release-mode benchmarks or production-device guarantees.

No iOS Simulator or iOS plugin integration test ran because full Xcode and CocoaPods remain unavailable. Android email-link confirmation/password reset, full academic onboarding, ID picker and upload, reviewer approval/rejection, profile-photo upload and profile editing, deep-link callbacks, complete web/mobile synchronization, notification archive/preferences synchronization, and referral attribution/qualification/reversal remain untested in device flows. The current Android suite tests selected bookmark and notification mutations but does not cover all platform mutations. Android screen reads for referrals and points do not validate referral rewards.

`flutter pub outdated --no-transitive` reports that direct dependency versions are at their newest resolvable versions. `intl` remains at 0.20.2 because the installed Flutter SDK's `flutter_localizations` pins that version. The package resolver rejected 0.20.3 while `go_router` and SDK localization were present, so it was not forced. The unused direct `cupertino_icons` dependency was removed. The Dart SDK has no `pub audit` command, and `osv-scanner` was not installed, so this is a version and compatibility review rather than a CVE database scan. The root JavaScript dependency audit is separate.

The native screenshots are local and ignored under `.qa/phase-4.1-isolated/native-evidence/android/`. Automated widget tests do not establish full WCAG compliance or substitute for VoiceOver/TalkBack testing; neither TalkBack nor VoiceOver was exercised.

## Verification and profile regressions — 2026-12-27

The complete Flutter suite now passes 36/36 tests after adding verification stale-state and account-switch coverage and mandatory profile editor preservation and retry coverage. Run from `apps/mobile`:

```sh
flutter analyze
flutter test --no-pub
```

The new photo success/failure widget cases inject synthetic picker/upload callbacks and use a fake repository. They validate form behavior, not the native picker, API upload, private Storage, or persisted completion. The verification widget tests also use a fake repository. They are not live backend evidence.

No live native or backend integration ran in the 2026-12-27 continuation. The local API, Mailpit and QA web endpoints were unavailable, and `adb` was not present in the active shell. Existing native integration targets are still separate. Do not report a complete student journey, reviewer approval, revocation, or referral qualification as passed until one isolated end-to-end run verifies persisted state through both Android and the web administrator workflow. See `docs/PHASE_8_QA_REPORT.md` for the current disposition.

The latest clean isolated runner passed 14/15 after marker-verified QA preparation. It passed all 47 Playwright tests within the run. The 50,000-opportunity authenticated keyword-search benchmark remains unresolved with PostgreSQL `57014`. All other runner steps passed. A separate 17/17 institution-directory search run passed with p50 281.9 ms and p95 435.0 ms. See `docs/PHASE_8_QA_REPORT.md` for measured performance and exact results.

## Focused continuation check — 2026-12-26

No native integration or full regression tests were rerun in this continuation because the host had 6.0 GiB free at 98% disk capacity and the owner-approved cleanup request is pending. The Android AVD was already online and visible to ADB. Prior six-scenario Android results remain historical and do not cover native email-confirmation/password-reset callbacks, native image upload plus reviewer approval, full profile completion, referral qualification/reversal, or complete web/Android synchronization. Full Xcode, `simctl`, iOS Simulator runtime and CocoaPods remain unavailable.

The first smoke check received connection-refused on local app ports 3000 and 3300. A later read-only check returned HTTP 200 from both ports. No app process was started by this continuation. This establishes basic root-page availability only, not browser-backed synchronization or admin-review results.

A later host-level read-only check in this continuation returned HTTP 200 on the regular website at port 3000 and no response on isolated QA port 3300. No process was started. The regular landing response does not verify authenticated functionality; the isolated server must be brought up by the documented QA start command before native integration.

The authenticated opportunity keyword request uses `performance discovery fixture`, `recent`, page size 12 and offset 0. The `authenticated` database role has an 8-second statement timeout. At 50,000 matching synthetic rows, the last full runner received PostgreSQL `57014`. Since the benchmark cleans its fixtures in `finally`, no actual 50k inner plan remains available. The last completed scale in that failed run was 25,000 rows, with 717.07 ms median and 812.26 ms p95. The isolated QA database was confirmed back at its 61-opportunity baseline after cleanup. No performance fix or timeout increase was made.

The read-only storage audit identified 12 GiB of npm cache and approximately 2.0 GiB of isolated QA-copy Flutter build/cache directories as possible, explicitly scoped cleanup candidates. Nothing was deleted. Use the separate owner approval response before cleanup or resource-heavy tests. Xcode downloads remain blocked until storage is adequate.

### Later continuation update — 2026-12-26

The read-only disk audit found about 1.2 GiB in the isolated QA copy's `.dart_tool`, 823 MiB in its Flutter `build`, and a generated 256,252,583-byte root Flutter driver log. After explicit owner approval, only those three targets were removed. The AVD, root APK, source, databases, Docker volumes and recovery snapshots were preserved. Free space rose from 5.8 GiB to 8.1 GiB; after QA services and a focused Android build, it was 6.2 GiB.

The registration email used the web redirect because `zevunio-dev://auth/callback` was absent from Supabase's exact redirect allow-list. The scheme is now listed in tracked local `supabase/config.jsonc` and the isolated QA config. The synthetic Mailpit link is consumed without Chrome, then the resulting native URI is dispatched to Android. The first post-fix runs exposed a second defect: GoRouter had no callback route and logged a `Page Not Found` exception containing the one-time callback code. A `/callback` route and explicit current-session/recovery redirect were added. The callback route fix has not yet been successfully rerun because later attempts hit the isolated Auth email quota before new signup could complete.

The default QA config allowed two Auth emails per hour. Repeated synthetic callback runs exhausted it, causing subsequent signup screens to report an error before confirmation. The QA-copy config is being raised to 30 emails per hour only for the disposable Mailpit project. Tracked local config and production email policy remain unchanged. The Auth service must be restarted without resetting the QA database for this test-only setting to take effect.

The focused auth integration scenario has failed on each attempted run so far and is not passed. No iOS test, full regression runner or 50k benchmark ran. Android image upload/reviewer approval, complete profile workflow, referral qualification/reversal and web/Android persisted-state synchronization remain untested. iOS remains blocked by missing Xcode and limited disk space.

### Latest continuation status — 2026-12-26

The owner approved removal of exactly the copied QA mobile `.dart_tool`, copied QA mobile `build`, and generated root Flutter driver log. Those files were removed. No other cleanup was performed. The latest free-space reading is about 4.1 GiB, so Xcode installation and another resource-intensive full suite remain deferred.

After adding the development Auth callback allow-list entry, an explicit `/callback` route, recovery-guard clearing, immediate post-reset navigation, and guarded ignored credential defines, the focused Android auth scenario passed 1/1. `flutter analyze` and Flutter tests passed, 13/13. A subsequent six-target attempt passed the runtime scenario, stalled in the mutations scenario without a result, and was stopped before four remaining scenarios. This is not a full Android pass. The rest of the complete regression suite was not rerun. No owner data or shared database was used. The 50k authenticated opportunity keyword timeout remains unresolved and iOS remains blocked.

### Latest focused rerun — 2026-12-26

The owner-approved deletion was limited to the three named regenerable artifacts. After a focused build and native run, the volume had 6.3 GiB available. The isolated QA marker and services were revalidated, and the test ran on `emulator-5554` against the disposable QA project. `qa_auth_registration_test.dart` passed its single end-to-end scenario: invalid signup validation, duplicate-account generic response, synthetic signup, Mailpit confirmation receipt and resend, native confirmation callback, onboarding landing, synthetic password-recovery email, native recovery callback, password update, sign-out and successful login with the new password. The reset callback previously left the route guard active after `userUpdated`, which sent the login navigation back to the reset page. `AuthRouterRefresh` now clears recovery state on the trusted `userUpdated` and `signedOut` events. No real email or account was used.

The final focused `qa_auth_registration_test.dart` rerun passed after a further reset-flow correction. The password-update request returned 200 and Auth logout returned 204 in redacted, status-only local logs. The UI could remain on `Saving…` because the screen waited for the Auth sign-out future before navigating. It now starts sign-out, routes to login after local session clearing begins, and caps awaited cleanup at eight seconds. The router allows login/welcome when no session is present even if the recovery event has not yet been processed.

An attempt to run all six Android targets sequentially passed `qa_runtime_test.dart`, then stalled in `qa_mutations_test.dart`. The app process was no longer present and the emulator was at its launcher. No crash or ANR marker was found. The wrapper was manually stopped before the test emitted a result, so `qa_mutations_test.dart` is blocked/inconclusive and the remaining four targets in that attempt did not run. This is not a full native-suite pass. The full backend runner, browser suite, iOS workflows and cross-platform synchronization were not rerun. The 50k opportunity timeout remains unresolved. The shared local database was not reset or changed. At the last direct host probe, ports 3000 and 3300 did not answer, although the marker-guarded wrapper confirmed port 3300 immediately before a focused scenario. Treat availability as time-dependent. Phase 8.1 remains incomplete.

The QA wrapper no longer writes synthetic credentials into tracked Dart source. It uses an ignored mode-0600 JSON define file under `.qa/phase-4.1-isolated/`, removes it after normal completion, and clears that exact stale path after the disposable marker is verified on the next run. A forced termination can leave the ignored file until that next guarded invocation. The latest focused auth run completed normally and left no define file behind.

The sandboxed `npm audit` attempt was blocked because DNS resolution for `registry.npmjs.org` failed. A read-only retry with approved network access completed and reported zero vulnerabilities in the npm dependency tree. This does not audit Dart/native dependencies.

## Source-level verification status regression — 2026-12-26

The student verification screen now distinguishes a successfully loaded `not_submitted` state from an unavailable status response. An initial status-read failure shows a retry state and does not offer image upload. If a later refresh fails after a status was loaded, the last trusted status remains visible with an error notice.

The focused `verification_screen_test.dart` suite passed 3/3 widget tests for initial failure, successful retry, and preservation of an already-loaded status after a later refresh failure. `flutter analyze` passed, and the full Flutter unit/widget/contract suite passed 16/16. These checks ran in the local source checkout. No database, API, Android runtime, iOS, or cross-platform synchronization test ran during this source-only correction.

## Master launch continuation — Android branch and device assessment

The Android hosted workflow's emulator-only and application scopes now accept both `feature/phase-8-flutter-mobile-app` and `feature/phase-9d-campus-ambassador`. `npm run qa:phase81:android-avd-path-test` passed its deterministic AVD and branch-guard regression. No workflow was dispatched. The previous hosted KVM access failure occurred before emulator boot or app execution, so it provides no native app result.

The latest documented native evidence is mixed and not a full acceptance. A focused synthetic Android authentication/deep-link scenario passed 1/1 in the isolated QA environment in the December 2026 continuation. An earlier image-picker attempt encountered Android System UI unresponsiveness/ANR before selection completed. The complete six-target run later passed its runtime scenario, then stalled during mutations and was stopped without a result. Verification image upload followed by web reviewer approval, full native profile completion, complete referral qualification/reversal, and persisted web/mobile synchronization are not accepted as passed. Source/widget tests do not replace these journeys.

If the owner has an Android test device, a physical-device journey is likely more efficient than repeating the hosted setup that stopped at KVM. Use a synthetic adult account and fictional image, do not wipe the device, and connect to a marker-verified isolated backend. Prefer USB reverse port-forwarding to loopback-bound QA services. If there is no authorized device, first run the lightweight `emulator-only` workflow on the Phase 9D branch and require it to pass before one native smoke run. No device is currently connected in this validation.

## Phase 8.1 final acceptance update — 2026-12-30

Hosted workflow [#9](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52667396623), commit `770b6d44889b10867b2e11d563073bf17256458c`, passed 20/20 check groups and 60/60 browser tests. Database/API, synthetic review, communication, retention, and browser results are recorded in [PHASE_8_QA_REPORT.md](PHASE_8_QA_REPORT.md). The full browser suite included the scoped two-bookmark regression, report-only CSP compatibility scenario, and representative axe scan. This does not provide Android or iOS device coverage.

Local Flutter 3.44.2 / Dart 3.12.2 validation passed `flutter analyze --no-pub` and `flutter test --no-pub` with 36/36 tests. `flutter build apk --debug --no-pub` built `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`. The `ZevunioPhase81Pixel` AVD is defined, but ADB returned no attached devices. No emulator was started and no app was installed/launched. Device callbacks, native picker, upload/reviewer flow, full profile, referrals, complete state synchronization, and TalkBack remain pending. The prior picker ANR was not reproduced or diagnosed.

The 2026-12-30 preflight measured 45 GiB free before the APK build and 40 GiB after it. No cleanup occurred. The standard Flutter command stalled during dependency resolution and was stopped. Validation then used the existing package configuration with `--no-pub`. No package manifest or lockfile change was needed. Read-only Docker inspection found preserved Supabase services with wildcard IPv4/IPv6 host bindings. They were not restarted or changed. The local QA service binding issue remains a blocker to authenticated native integration. A replacement backend must not be created or started without owner approval of its exact isolated project, ports, loopback safeguards, resource estimate, and disposal boundaries.

### Proposed isolated mobile integration target — not created or started

The source tree's existing `phase81` profile defines project `ZevunioPhase81QA`, marker version 2 under `.qa/phase-8.1-isolated`, a dedicated Docker network named `zevunio_phase81_qa_loopback`, and a Next.js app at port 3400. Its Supabase API is 57321, database 57322, shadow database 57320, Studio 57323, Mailpit 57324, SMTP 57325, analytics 57327, edge inspector 57328, and pooler 57329. An Android emulator would use `10.0.2.2:57321` to reach the host API. These are existing source-defined profile values, not permission to start or reset that project.

Before use, a supported mechanism must bind every published host port to `127.0.0.1` before service startup. Runtime inspection must confirm no `0.0.0.0`, empty/wildcard host binding, or IPv6 `::` exposure, and a non-loopback probe must fail. The project ID, marker, network, database and Storage volume identities must be independently checked. Use synthetic adult accounts, fictional images, local Mailpit and public mobile keys only. Never use the regular project or preserved Phase41 project. The current fail-closed profile previously observed ineffective wildcard bindings, so it is not accepted for authenticated mobile traffic yet.

The current Docker daemon reports eight CPUs and a 7.748 GiB memory ceiling. Host memory pressure reported 43% free, with 40 GiB disk available after the APK build. Existing container resource usage is active, and the peak memory/disk requirement of a fresh isolated mobile stack was not measured. Owner approval is required before starting a profile, creating/replacing marker state, or running the disposable database preparation step. The approval should identify this project and port set, authorize only synthetic data, accept the resource cost, and confirm which generated project-specific state may be reset. No such action occurred in this validation.

## Phase 9D.5 Campus Ambassador mobile source checkpoint

The Flutter app now has a membership-scoped Campus Ambassador workspace for applications and status, training, campaigns, task submission/review status, growth links with locally generated QR, aggregate growth and Impact Score, achievements, certificates and appeals, leaderboard consent, approved resources, and private partnership proposals. The mobile workspace uses user-scoped RPCs, checks for account changes during requests, and does not expose administrator review controls.

The public `/g/:code` native entry can resolve while signed out through the existing anonymous RPC grant. It validates the tracking code, accepts only same-app destinations, and detects account/session changes during resolution. Signup carries referral and tracking hints to the existing Auth trigger, which remains the attribution authority. The web redirect uses internal-path validation, short-lived HTTP-only signup cookies, and no-store 404/503 responses.

Issued certificate PDFs use a new bearer-only `/api/mobile/ambassadors/certificates/[id]` endpoint. It validates the Auth token and invokes the owner-scoped PDF RPC with the public key. Responses are no-store. Missing or non-owned certificates return 404, authentication failures return 401, and service failures return 503. No service-role key is present in the mobile route.

Source-only validation for this checkpoint now passes Flutter analysis and **49/49** Flutter unit/widget tests. The additional test checks certificate content type, status and declared-size bounds. The existing growth suite passed **10/10**, recognition suite **12/12**, QA diagnostics **32/32**, and QA isolation **11/11**. The browser tracking-route regression was corrected after source checks exposed that the handler collapsed service outage and invalid-link responses. The QR test used lockfile-pinned `qrcode@1.5.4` in a temporary dependency directory because the worktree's linked `node_modules` was incomplete; no project lockfile or shared dependency tree changed.

No migration, database, Docker service, local server, hosted workflow, Android emulator, iOS Simulator or APK was used. No authenticated native flow, image picker, certificate share sheet, persisted referral, web/mobile synchronization or assistive-technology session ran. Those acceptance checks remain open. Source implementation is not evidence of device runtime acceptance.


## Privacy center source checkpoint — 2026-12-31

Flutter Settings now links to `/settings/privacy`, which calls the same authenticated privacy-request RPCs as the website. A recent signed-auth factor is enforced in PostgreSQL. The UI includes explicit acknowledgement, typed confirmation, request state/history and cancellation. The current flow is request intake only. It does not export data or erase an account. Three widget tests use an injected fake repository; they do not establish API persistence, account deletion, native runtime or cross-platform persisted-state acceptance.

## Hosted Android KVM permission correction and current boundary

Workflow #19 is the latest accepted hosted web/backend result, not a native Android result. The prior hosted Android run passed runner capacity and the `/dev/kvm` device preflight but failed the subsequent read/write permission check before SDK/AVD boot or app installation. The Android workflow now records device ownership/mode and applies mode `0600` only to the ephemeral workflow user, with post-change owner/read/write checks in both job scopes. A source regression test guards against world-writable mode. This has not yet been executed on a hosted runner. Dispatch the smallest `emulator-only` scope first on `feature/phase-9d-campus-ambassador`, and do not treat it as Zevunio app acceptance.

The latest local stateless source batch ran the Android AVD path test successfully. Native installation, authentication, picker/upload, profile completion, deep links, referrals, bookmarks, notifications, persisted web/mobile synchronization, account switching and TalkBack remain unverified in this checkpoint. No emulator, Docker, Supabase or preserved database was started.

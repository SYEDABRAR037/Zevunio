# Zevunio cloud development handover

## Source of truth

- Repository: `SYEDABRAR037/Zevunio` (GitHub currently reports public visibility; this handover does not authorize changing visibility)
- Development branch: `feature/phase-8-flutter-mobile-app`
- Base commit when this handover was prepared: `b1f63dc9c18dce4bae7201dd0790492fd6fa4157`
- Start new work from the latest verified commit on that feature branch. Do not start from an older `main` branch, merge into `main`, or rewrite history without owner approval.
- The live GitHub check found eight branches and confirmed that each remote branch matched its local branch tip before this synchronization commit. Recheck the feature branch after pushing the new commit.

The synchronization commit following the base commit is expected to include `.gitignore` hardening, the public-safe CC0 institution import default and tests, sanitized setup notes, the root README, the public data-source note, this handover, and the snapshot manifest. It does not include private credentials, local databases, recovery material, or generated artifacts. Confirm the actual commit tree after push.

## Product and architecture

Zevunio is a verified-student opportunity discovery platform. The web application uses Next.js App Router, TypeScript, Tailwind CSS, and Supabase SSR clients. PostgreSQL migrations define application tables, RLS, authorization helpers, verification workflows, opportunity discovery, moderation, notifications, and referrals. The Flutter client in `apps/mobile` uses the same backend and current database authorization. Student discovery depends on current reviewer-approved verification, mandatory profile completion, academic snapshots, and RLS.

The regular local Supabase project is the owner’s shared development environment. Its API and database use ports `54321` and `54322`. The isolated synthetic QA project uses API/database ports `56321` and `56322`, with its web application on `3300`. A loopback URL alone does not prove that a target is disposable. Stateful QA must verify the independent project marker and use the guarded `qa:isolated:*` commands.

Do not use production credentials, real student documents, real profile photographs, personal data, or paid services in cloud development. Never expose `SUPABASE_SECRET_KEY` to browser or Flutter builds. Use a local synthetic project or an explicitly authorized isolated environment.

## Repository and migration state

There are 52 tracked migration files. The migration runbook records 51 applied migrations in the regular local database through `20261220000000_referrals_and_z_points.sql`. The sole recorded pending migration is `20261225070000_institution_search_candidate_prefilter.sql`. It was validated in isolation and must not be applied during cloud setup or without separate explicit authorization. The live database ledger could not be queried in this handover because the Docker socket was unavailable to this session.

The regular database has owner-created accounts and private data. Never reset it. Known historical integrity limitations include 44 organiser-verification references without a matching organisation and 150 student-verification references without a matching Auth user. Their origin is unresolved. Do not repair, inspect private row contents, or use these records in fixtures without separate authorization.

During this handover, Docker CLI `29.8.0` could not connect to the expected daemon socket, so live containers and bind mounts were not inspected. No service was restarted. The Flutter version check could not complete because the SDK attempted a cache write denied by the environment. Treat documented Flutter/Dart versions below as the last recorded baseline rather than a fresh check.

Current public institution setup defaults to the dated Wikidata CC0 snapshot. Rows remain supplementary and unverified. The repository also retains a curated two-record CSV whose redistribution permission is unresolved. It is already present in repository history and is not cleared for redistribution. The Phase 8.1E hosted QA source copy excludes this CSV and uses the CC0 snapshot plus synthetic fixtures. Any removal or history cleanup needs a separate owner-approved licensing and data decision.

## Phase status

- Phases 1–7.1 are integrated into the regular local environment. Phase 10 Open Source Collaboration and Phase 11 Student Networking requirements remain documented in the product and roadmap files.
- Phase 8 Flutter implementation is present on this feature branch.
- Phase 8.1 is only partially validated. The last reported baseline includes 457 pgTAP assertions, 44 REST/Storage checks, 13 Flutter tests, six Android integration scenarios, and 47 Playwright tests. The isolated runner passed 14 of 15 steps.
- Android authentication callbacks have been validated. Additional native student journeys, verification/profile workflows, referrals, and complete web/mobile synchronization remain untested.
- The authenticated 50,000-opportunity keyword search still times out with PostgreSQL SQLSTATE `57014` in the last reported performance run.
- iOS compilation and simulator testing remain blocked by unavailable full Xcode. Android and iOS store publishing, signing, production push, and production deployment have not been done.
- Phase 9 has not started. Production readiness has not been established.
- A dedicated Gitleaks scan and the public-distribution dependency/asset licensing review remain outstanding. The repository currently reports public visibility. Do not change visibility in this task.

These are the last supplied validation results, not tests run by the cloud environment. Re-run only in a marker-verified synthetic environment and report actual results. A read-only check on 2026-12-26 showed about 2.8 GiB free at 99% disk usage, after an earlier report of about 2.2 GiB. Free space is volatile. No cleanup or full QA run was performed during handover.

## Local-only files and recovery

`.env.local` and `.local-test-credentials.json` are ignored, owner-only local files. Do not commit or copy them into cloud. Generate a separate cloud-local environment from `.env.example` and local service output. The private synthetic test credential file is not included in Git.

The local synthetic credential file currently exists in the project folder. Its recovery-snapshot coverage was not established, so deleting the folder could lose that exact credential set. Do not regenerate it against the shared database as part of cloud setup.

The latest recovery snapshot described in the runbook is `phase-7.1-20261224T061242Z`, stored outside the repository. It contains encrypted database, globals, Storage, and restore-configuration artifacts. Its restore rehearsal and integrity checks were documented for that snapshot date. The runbook says it predates the pending institution-search migration and a fresh snapshot is required before any shared-database change. Whether the current database, Storage, and local configuration have changed since that snapshot is unverified. Do not delete the local checkout on the basis of this runbook alone.

Recovery material and its separate key are outside Git. Do not upload them to GitHub, Codex Cloud, or a cloud development environment. Database and Storage recovery are coupled and must be handled under the existing recovery runbook.

## Toolchain and setup

The project uses `package-lock.json` with lockfile version 3 and npm scripts. The local Node/npm versions observed during handover were Node `22.23.3` and npm `10.9.9`. `package.json` does not declare an `engines` field. Use Node 22 and npm 10 as the documented working baseline unless compatibility testing justifies an update.

The mobile README documents Flutter `3.44.2` stable and Dart `3.12.2`. The current CLI version query could not complete because Flutter attempted to write its SDK cache in a location denied by the environment. Treat those as the last documented versions, not a fresh machine check. Preserve `apps/mobile/pubspec.lock`.

For a fresh cloud checkout:

1. Select the `SYEDABRAR037/Zevunio` repository and `feature/phase-8-flutter-mobile-app` branch.
2. Confirm `git status` and the branch commit before changes. Read `AGENTS.md` and this handover.
3. Install web dependencies with `npm ci` in the cloud workspace. Do not install dependencies or build artifacts on the nearly full Mac for this handover.
4. For web development, create cloud-local environment values from `.env.example`. Use only local synthetic Supabase values. Never paste production or personal credentials into the repository or chat.
5. If Flutter is supported, install the documented Flutter/Dart baseline, then run the Flutter checks below. Do not assume Android emulation or Xcode is available.
6. Do not configure a hosted database or production backend.

## Supported checks by capability

These commands are candidates for a cloud workspace and have not been executed there:

```sh
npm ci
npm run lint
npm run typecheck
npm run build
npm audit
```

The web build uses the existing webpack configuration. Some runtime paths require Supabase environment values even when static checks do not.

When Flutter is available:

```sh
cd apps/mobile
flutter pub get
flutter analyze
flutter test
```

Database lint, pgTAP, REST/Storage, retention, importer, and stateful Playwright suites require local Supabase/Docker, synthetic fixtures, and the applicable marker safeguards. `qa:isolated:prepare` resets only its separate disposable QA project. Never aim it at the shared database. The full QA runner may require substantial CPU, memory, and disk.

Android integration requires Android SDK tools and a running emulator or authorized test device. iOS builds and simulator tests require macOS and full Xcode. Browser Playwright tests require supported browser binaries. If a cloud environment lacks any of these, record them as blocked rather than passed.

## Immediate continuation point

After the owner-authorized private branch commit is pushed and its remote hash is verified, start Codex Cloud from the latest `feature/phase-8-flutter-mobile-app` commit. First verify the branch and required source/lockfiles. Run `npm ci`, then lint, strict typecheck, webpack build, and `npm audit` if the cloud environment supports them. Run Flutter analyze/unit tests if Flutter is present. Keep database tests disabled until a marker-verified disposable Supabase environment is available. Do not apply the pending migration, access the owner’s local database, begin Phase 9, or claim iOS/native workflows are complete.

## Codex Cloud validation on 2026-12-26

The current cloud task checked out commit `e8e7fb2d7e557fd2625173095a393149fda6a8a4`, which matched `origin/feature/phase-8-flutter-mobile-app`. The local branch is named `work`; do not replace this commit with `main`. The active Cloud environment configuration was revision 4 when these checks ran. Its enforced restricted network policy allowed the Flutter archive host `storage.googleapis.com`, but not the Supabase CLI’s `public.ecr.aws` image registry.

The clean checkout had no `.env.local`, local synthetic credential file, database dump, existing Docker container, Docker image, or Supabase/Postgres runtime variables. Docker was the cloud-local rootless daemon. The isolated QA runner created its independent disposable marker for project `ZevunioPhase41QA`, with API/database ports 56321/56322 and app port 3300. It did not use ports 54321/54322 or any hosted project.

Application validation completed on this checkout:

- `npx next typegen` generated the route types that define `PageProps<"/signup/student">`; `npm run typecheck` then passed. The package script now runs `next typegen && tsc --noEmit`, retaining strict TypeScript checking.
- `npm run lint` passed.
- `npm run build` passed with the existing webpack configuration.
- Flutter 3.44.2 stable / Dart 3.12.2 was downloaded from the official Flutter archive and verified against its SHA-256 from the official release metadata. `flutter pub get` passed without changing `apps/mobile/pubspec.lock`; `flutter analyze` reported no issues; `flutter test` passed all 13 tests.
- This Linux cloud image has no Android SDK, ADB, or emulator. It has no Xcode or iOS simulator. No device runtime tests were performed.

Flutter and Dart require writable workspace state paths in this managed sandbox. Use `XDG_CONFIG_HOME=/workspace/.config`, `PUB_CACHE=/workspace/.pub-cache`, and `ANALYZER_STATE_LOCATION_OVERRIDE=/workspace/.dartServer`. Supabase CLI state uses `SUPABASE_HOME=/workspace/.supabase`. npm cache can use `/workspace/.npm-cache`. Do not redirect `$HOME` or place these caches in the checkout.

The isolated Supabase startup pulled its pinned GHCR images, then failed while the daemon requested `https://public.ecr.aws/v2/` and received HTTP 403. The guarded QA start did not reach a verified running stack. `qa:isolated:prepare` was not run, so application migrations (including `20261225070000_institution_search_candidate_prefilter.sql`) were not applied and database/API/importer/notification/referral/retention/performance tests were not run. Docker reported no containers or local volumes after the failed startup. The regular project and hosted services were not contacted.

A new configuration draft adds `public.ecr.aws` while retaining the Flutter archive hostname and corrects the Flutter checksum field to the official `sha256` release property. It also saves the writable state paths above. The draft requires user review and publication before retrying the guarded QA start. At the last disk check, the Docker image cache used about 5.3 GB and only about 2.6 GB remained free; check free space before retrying the full suite on this rootless VFS daemon.

The 50,000-opportunity benchmark was not rerun in this cloud session. The prior documented authenticated keyword-search timeout remains unresolved; no RLS, eligibility, query, or timeout policy was weakened. Resume after the network draft is published, confirm storage capacity, run `npm run qa:isolated:start`, then `npm run qa:isolated:test`. The full guarded runner prepares and resets only the marked synthetic project before applying its migrations and running its supported checks.

## Verification status failure regression

The mobile verification screen now distinguishes an authenticated `not_submitted` response from a failed initial status request. Until a status read succeeds, the screen offers retry guidance and does not expose image selection or submission controls. If a later refresh fails, it preserves the last successfully loaded status and displays an error. The repository query is scoped to the current authenticated user. This change does not modify Storage policies or server-side upload authorization.

## Latest student-journey continuation — 2026-12-27

The current continuation adds fail-closed stale verification behavior and closes profile-edit data loss. Verification status reads validate the returned state, include the current academic re-verification gate, and verify the authenticated user did not change during the read. Stale status keeps its last confirmed display but disables uploads and navigation until retry succeeds. Account-switch generations prevent older responses from winning. The mandatory profile editor now preloads and preserves social URLs, portfolio, achievements, custom interests, and selection state. It clears private draft data on identity changes and reloads under the new user. No database migration was added.

Local Flutter checks completed successfully with `flutter analyze` and `flutter test --no-pub` (36/36 tests). Tests for profile photograph upload use synthetic injected callbacks and a fake repository. They do not prove actual native image selection, Storage upload, database persistence, or reviewer workflow.

The Cloud environment listing reports saved Zevunio configurations as runnable, but this session does not expose a Cloud shell or command-execution tool. Therefore no Cloud tests ran. A read-only check of the local host found about 33 GiB available, but the regular web app, isolated QA app, Supabase API and Mailpit ports were not responding. `adb` was not available in the active shell. No service was started, database was reset, migration applied, or owner account accessed.

Do not treat this as completion of the native verification/profile journey. The combined Android flow that uses the native picker and upload, obtains a decision through the actual web admin UI, completes the profile, verifies persisted website access, and checks revocation remains outstanding. Referral qualification and cross-platform persisted-state checks are also not run. The authenticated 50,000-opportunity keyword timeout is unchanged. Resume only when an execution environment can reach the marker-verified disposable QA stack; use synthetic accounts and keep approval in the web administrator workflow. Phase 9 has not started.

In the local source checkout, the focused widget suite passed 3/3 cases for initial failure, retry success, and a later refresh failure. Flutter analysis passed and the full Flutter unit/widget/contract suite passed 16/16. These results are not Cloud, backend, Android runtime, iOS, or cross-platform synchronization validation. The Cloud runtime execution service was unavailable during that continuation, and those checks remain pending.

## Final student journey integration attempt — 2026-12-28

The marker-protected `ZevunioPhase41QA` environment was used for the native journey. A fresh synthetic account registered, received confirmation through Mailpit, completed the Android callback, found and selected Army Institute of Technology, selected `1st Year`, B.Tech and Computer Engineering, and saved onboarding. Reviewer-approved academic snapshots remained unset, and the protected dashboard RPC returned SQLSTATE `42501` as intended.

The arm64-only APK built and installed from the ignored `.qa/phase-4.1-isolated/mobile-student-journey/` source copy. The journey then opened the native photo picker, where the emulator presented a “System UI isn't responding” dialog. The run stopped before selecting or uploading a document. The screenshot at `.qa/phase-4.1-isolated/native-evidence/android/journey-verification-picker-failure.png` records this state. The precise system ANR cause is unknown. No admin review, profile completion, referral qualification/reversal, cross-platform mutation sync or revocation is claimed. The isolated QA database may contain synthetic records left by the partial run.

After the latest test edits, format verification reported no changes, `flutter analyze` passed, `flutter test --no-pub` passed 36/36, and both Node runner files passed syntax checks. No migration was added. The regular database and owner account were not accessed or changed. The root APK was not overwritten. Repository lint and typecheck remain uncompleted after earlier lint stalls; no web application source changed.

Phase 8.1 remains incomplete. Do not keep retrying on this unresponsive emulator until its runtime stability is resolved. The opportunity-search 50,000-row timeout, cold-start callback validation, assistive-technology validation and iOS testing remain outstanding.

## Android picker recovery follow-up — 2026-12-28

The existing AVD was cold-booted without loading Quick Boot state and without wiping data. It booted, then the focused `mobile:qa:picker-smoke` scenario staged and MediaStore-verified three synthetic images. The actual picker opened, but the runner detected a System UI ANR before the first preview. The exact root cause is not established. Emulator startup warned that 4596 MiB was available versus 5120 MiB for hardware graphics, so it chose SwiftShader/llvmpipe. The AVD config uses 2 GiB RAM with GPU acceleration disabled. Clean shutdown emitted `glTexImage2D` and context-restore errors. These are signs of renderer/runtime instability, though they do not establish what caused the picker ANR. No emulator setting was changed.

The picker runner now uses current activity/focus information, exact MediaStore rows, accessible target selection without coordinate fallback, bounded cancellable ADB calls and explicit ANR checks. The first MediaStore filter implementation was corrected after testing Android shell quote handling. The latest smoke result is **0/3 preview cycles passed**. The emulator stopped responding before a new screenshot could be captured. It was then stopped with SIGINT and saved its normal boot snapshot without data wipe. See ignored JSON state `.qa/phase-4.1-isolated/native-evidence/android/picker-selection-failed.json` and the prior ANR screenshot at `.qa/phase-4.1-isolated/native-evidence/android/journey-verification-picker-failure.png`.

Flutter analysis passed and the 36-test unit/widget/contract suite passed. The APK was built only in the ignored isolated source-copy workspace. No upload, verification decision, profile completion, referral reward, synchronization, revocation, migration or shared-database operation occurred in the smoke. The prior partial synthetic onboarding was not reused because checkpoint credentials/state were not independently available. Stop native attempts on this AVD until runtime stability is restored. A physical Android device or a reliable emulator is the recommended next test target. Phase 8.1, iOS validation, assistive-technology testing and the prior 50,000-opportunity search issue remain open.

## Phase 8.1 backend search follow-up — 2026-12-28

The backend search task was completed in the marker-verified `ZevunioPhase41QA` project. The local QA migration ledger contains `20261228000000_opportunity_search_defer_nonrecommended_scoring.sql`. It was not applied to the regular local database. The pre-existing `20261225070000_institution_search_candidate_prefilter.sql` shared-local approval remains separate. No database reset was run.

The confirmed old bottleneck was the full-candidate `count(*) over()` pass before pagination and ranking of all candidates for a `recent` sort. The before plan showed 49,943 candidates, a 3,543,000-row estimate and temp spills. The new function computes exact totals separately and defers ranking math for non-recommended sorts. Its authenticated-only grants, `SECURITY INVOKER` mode, empty search path, live access gate, discoverable view, RLS and result shape remain intact.

The final full discovery matrix completed seven measured samples per operation and scale across 1k–50k with no PostgreSQL `57014`. Focused 50k keyword p95 was 411.42 ms. The full matrix's 50k keyword p95 was 3,981.20 ms and Radar p95 was 4,932.79 ms. Both remained below the existing 8-second API statement timeout, but the one-second keyword p95 target is not consistently demonstrated. Exact candidate count was 49,943. The post-change nested plan had no WindowAgg, while candidate estimation and temporary IO remain. Details and all comparable p50/p95 measurements are in `docs/OPPORTUNITY_SEARCH_PERFORMANCE.md`.

Validation on isolated QA passed database lint, 457 pgTAP, 44 REST/Storage, 52 opportunity search matrix, 17 institution search, four importer checks and local type generation. Benchmark rows and its bookmark were removed, the opportunity count returned to 57, and the cleanup index was absent. The root database was not checked or modified. Root-wide ESLint and typecheck did not finish and were stopped after idle behavior. `node --check` passed for modified scripts. Web application source was unchanged, so a build was not run.

The final plan was extracted from the same diagnostic run's retained local PostgreSQL logs after a bounded log tail proved too short. It was recovered without another 50k load. The diagnostic helper now reads the complete recent log window under a 60-second/128 MiB bound and verifies cleanup postconditions.

Phase 8.1 remains incomplete because native verification/profile workflows, iOS runtime and other mobile acceptance items remain outstanding. The backend keyword timeout did not recur in the final matrix, but performance variability remains open. No Phase 9 work has started.

## Phase 8.2 application validation handover — 2026-12-28, updated

The recovered implementation is being validated in a new local, non-File-Provider-backed checkout on `feature/phase-8-flutter-mobile-app`, based on `71c4e83952b68678b580b9f62e2fd96d0a7c6344`. The original Desktop workspace and its recovery archives remain untouched. The existing disposable QA project was preserved, and migrations through `20261228070000_revision_decision_notification_owner.sql` were applied only to that project. Shared database port `54322` was not migrated, reset or accessed.

The new local dependency install enabled successful `npm run lint`, `npm run typecheck`, `npm run build` (webpack) and `npm audit` (zero vulnerabilities). Direct rollback-only execution of all nine current pgTAP files passed 484/484. Isolated DB lint passed, REST/Storage passed 46/46, the communication unit suite passed 4/4, the database-backed Mailpit/WhatsApp mock integration passed, and six focused browser tests passed. `supabase test db` itself remains blocked against the old preserved QA checkout by File Provider I/O errors, and its persistent fixture count was corrected in source to use deterministic seeded IDs. Do not reset QA to address that CLI/checkout limitation.

Phase 8.2 browser validation is complete for the tested local review and communication workflows. Real email/WhatsApp providers, phone verification, hosted scheduling, retention and public launch controls remain disabled or deferred. Phase 9 has not started.

## Phase 8.1D live web/API handover — 2026-12-29

The recovered source checkout is on `feature/phase-8-flutter-mobile-app`, initially at `6947da54f24e95b0db0fdbac321866c5edddb7be`. The source branch and existing `origin` branch matched that baseline before this continuation. Tests used the existing disposable `ZevunioPhase41QA` project on ports 56321/56322/56324/3300. No shared database operation, owner-account access, database reset, migration application, emulator run, Xcode setup, production-provider call or Phase 9 work occurred.

The unique web/API journey passed through actual Mailpit signup, academic claims, private verification upload, rejection/resubmission, moderator approval, mandatory profile completion, mobile contract reads, a single idempotent referral award, an administrator fraud reversal and verification revocation. A separate bookmark and notification-preference synchronization scenario passed. Current 10-file pgTAP inventory passed 510 assertions via direct rollback-only `psql`; REST/Storage passed 46/46; importer and review-communication mock checks passed; two new browser scenarios plus the existing mobile bearer API scenario passed 3/3; lint, strict typecheck, webpack build and npm audit passed. Database lint had no errors and one unused-variable warning. See [PHASE_8_1D_QA_REPORT.md](PHASE_8_1D_QA_REPORT.md).

The database ledger reports 62 applied migrations through `20261228090000`. Five migration files already applied to the disposable DB were absent from the old QA checkout copy. Their exact current-source files were copied to that marked QA project, then a read-only list showed local/database versions aligned. No SQL ran during the copy and no migration was applied. Synthetic test data and immutable review history remain in QA. Early reversal trials touched two seeded synthetic referrer fixtures, which remain referral-restricted according to policy. The final journey creates fresh synthetic referral accounts per run.

Full Playwright/isolated-runner, native Android and iOS runtime, the 50k performance benchmark and complete platform synchronization remain outstanding. The limited live shared-backend results must not be described as native synchronization. Phase 8.1 remains incomplete and Phase 9 has not started.

## Phase 8.1E security and accessibility continuation — 2026-12-29

Source review found and fixed a missing same-origin check on cookie-authenticated student and organisation verification uploads. The session proxy now marks more authenticated account pages private and no-store, and Next.js adds `nosniff`, frame denial, a restrictive referrer policy and an unused-device-feature policy. Three focused Playwright tests were added but are not run evidence. The preserved isolated QA marker, environment and synthetic credentials are File Provider `dataless` placeholders in this environment, so the test helper could not verify a target. No stateful browser or database operation was attempted, and no reset or migration was run.

The review communication unit suite passed 14/14, the QA isolation guard suite passed 3/3, and 36 Flutter unit/widget/contract tests plus Flutter analysis passed earlier in this Phase 8.1E work. Final web lint, strict typecheck, webpack build, npm audit and diff checks are recorded in the Phase 8.1E report. Historical 510 pgTAP and 46 REST/Storage results belong to Phase 8.1D and were not rerun. Responsive browser accessibility, screen-reader testing, native runtime, full QA and 50,000-row performance remain incomplete. The current report is [PHASE_8_1E_SECURITY_ACCESSIBILITY_REPORT.md](PHASE_8_1E_SECURITY_ACCESSIBILITY_REPORT.md). Phase 9 has not started.

## Phase 8.1E permanent QA recovery continuation — 2026-12-29

The existing local QA project was inspected without starting or changing it. In the recovered `Zevunio-Development` checkout, `.qa` is absent; the original marker and owner-only QA config/credential files remain dataless File Provider placeholders in the preserved Desktop QA directory. No safe materialized copy or authorized backup was found during the bounded recovery checks. The next step requires owner-side File Provider “Download Now” or “Keep Downloaded” for only those three existing files. Do not fabricate identity or credentials. Docker container names are not enough to validate project, volume or migration identity.

Read-only Docker inspection found the QA database, Studio, Mailpit, API/Kong, Storage, Auth, REST, Realtime, analytics, vector and Postgres-meta containers present. Database and Studio, Mailpit and analytics were healthy. The Edge Runtime was exited. Docker port inspection showed API 56321, DB 56322, Studio 56323, Mailpit UI 56324, Mailpit SMTP 56325 and analytics 56327 bound on `0.0.0.0` and `::`. This is a broad host bind, not proof of external reachability. Supabase's local guide documents an isolated Docker bridge network with `com.docker.network.bridge.host_binding_ipv4=127.0.0.1`, started with `supabase start --network-id`; this was not applied because it changes the running environment and the original project marker remains unreadable. The regular `54322` database was not contacted.

The authorization-header fallback inconsistency is fixed in source. Five stateless tests passed. Repository lint, typecheck and webpack build passed, as did npm audit with zero known findings after registry access was granted. The five Phase 8.1E browser tests were discovered but not executed because Playwright discovery did not terminate cleanly. Neither app port 3000 nor 3300 had a listener. No database or Storage test ran, no CSP was enforced, and no rendered accessibility or responsive assessment was completed. See [the Phase 8.1E report](PHASE_8_1E_SECURITY_ACCESSIBILITY_REPORT.md).


## Phase 8.1E GitHub Actions follow-up

The repository API reports the feature branch as the default branch and confirms push permission for the connected account. A manual workflow at `.github/workflows/zevunio-qa.yml` is intended to run only on that feature branch using standard GitHub-hosted Ubuntu, read-only content permission, temporary synthetic fixtures and no artifacts. GitHub documents public-repository standard runner use as free. The repository-specific Actions enablement setting is not exposed by the connector.

The workflow has not yet run. After its commit is pushed, open the repository **Actions** tab, choose **Zevunio Phase 8.1E QA**, select `feature/phase-8-flutter-mobile-app` and click **Run workflow**. If Actions is disabled or GitHub presents a paid runner/billing prompt, stop and report that exact UI state. Do not use a larger runner.

Its public-data-only CI source copy excludes the curated `institutions.csv` with unresolved redistribution permission, while preserving the normal local importer and using the CC0 supplementary snapshot and synthetic institution fixture. This does not remove that CSV from public repository history. The workflow summary is sanitized but public. Raw test artifacts are not uploaded. No local service is used or changed.

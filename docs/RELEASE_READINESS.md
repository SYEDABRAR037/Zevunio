# Zevunio release readiness and growth plan

## Latest accepted hosted checkpoint — workflow #33

Workflow [#33](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53338124195) passed at `618bdfc19c2add3d4946607a90a4ba628eea1f2e`: 24/24 groups, 866/866 DB assertions including 95/95 privacy, 68/68 browser, 46/46 REST/Storage, 5/5 notifications, 78 migrations, and encrypted database/Storage backup and restoration. This is accepted synthetic hosted QA, not launch approval.

Workflow #33 covers the default-off maintenance worker and administrator AAL2/TOTP application source checks. Direct PostgREST/RPC MFA enforcement and durable relational/Auth/referral/points erasure remain incomplete. Local QA service startup stopped at the Docker default-port guard, preserving existing isolated volumes. Website and Android remain release candidates; signing and release gates remain open. Public release, production privacy execution, providers and deployments are not approved.

## Historical accepted checkpoint — workflow #24

Workflow [#24](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53277494332) passed on `feature/phase-9d-campus-ambassador` at `6e2520cd496e9f51da1d33d1b1b804d30c328a51`: 22/22 groups, 866/866 SQL assertions including 95/95 privacy lifecycle checks, 68/68 Playwright, 46/46 REST/Storage, 5/5 notifications, DB lint, migration validation, strict typecheck, production build and audit. This is accepted synthetic QA only.

The separate hosted Android workflow #18 remains accepted at 7/7 scenarios. iOS is not accepted. Public launch remains blocked by legal/privacy decisions, full erasure dispositions, tested database-plus-Storage restoration, production identity/media controls, MFA/ingress/monitoring/scheduling, provider decisions, signing/release configuration and explicit launch approval.

Source work after #24 adds synthetic-only encrypted backup and restore rehearsal commands. Artifact tests passed 9/9 and manifest tests passed 3/3. No service-backed capture or restore was run. Local startup remains blocked by the unchanged IPv4-only default-binding guard, and the owner declined global Docker changes. Keep production gates disabled and the 77/15/866 inventory unchanged.

## Historical workflow #23 checkpoint — superseded by workflow #24

GitHub Actions workflow [#23](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53236007377) completed successfully on `feature/phase-9d-campus-ambassador` at commit `5964c96526d7d079afbe0c0b548756369d59de9a`. The run is independently verified through GitHub’s run and job APIs and sanitized logs. It passed **22/22 check groups**, **821/821 pgTAP assertions**, **68/68 Playwright tests**, **46/46 REST and Storage checks**, and **5/5 notification checks**. Database lint, migration inventory validation, strict TypeScript, production build, dependency audit, catalog metadata capture, retention, search, and academic catalog checks passed. The Phase 9E.1 privacy SQL file passed 50/50 assertions. No SQL assertions were failed or unexecuted.

The separately accepted hosted Android baseline remains workflow [#18](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53169564043), 7/7 scenarios at `66a173f3fc1f09f3166478681b333ac27836c060`. Workflow #23 did not replace or expand that native scope.

Workflow #23 validates only synthetic hosted QA at its exact commit. It does not establish production key custody, scheduled workers, complete account erasure, a deployed malware scanner, backup restoration, legal approval, or public-launch readiness. All production provider and privacy execution gates remain disabled. Historical checkpoints below are retained as history and are superseded by this section where their status differs.

Current source adds `20270102040000_phase_9e1_document_quarantine.sql` and `20270102050000_phase_9e1_erasure_quarantine_storage.sql`. Planned inventory is 77 migrations, 15 SQL files and 866 assertions, pending hosted runtime execution. The new erasure inventory includes still-present student quarantine objects and keeps shared organisation evidence excluded. This increment passed 118/118 stateless Node tests, lint, strict typecheck, webpack build and npm audit; database, Storage, browser or hosted acceptance at this SHA has not occurred. The #23 821/821 result applies only to its recorded SHA. Public launch remains blocked by policy, operational, privacy fulfillment, security and native release requirements.


This document is a planning checklist. It does not authorize deployment, paid subscriptions, provider activation, production document intake, or app-store submission.

## Earlier Phase 9E.1 implementation checkpoint — superseded by workflow #23 and the source delta above

The source now has private durable export/job/checkpoint/tombstone records, service-only lifecycle RPCs, authenticated recent-auth owner export routes, AES-256-GCM encrypted private object storage, one-time download capabilities and cleanup, plus a subject-scoped erasure Storage adapter. Erasure row/ledger/Auth disposition and backup replay actions remain incomplete. Production gates remain false.

At the earlier source-only checkpoint, inventory was 72 migrations, 15 SQL files and 821 planned assertions. Workflow #23 later accepted 73 migrations and 821 assertions at its exact SHA. Current source has 77 migrations and 866 planned assertions. The current delta has no database, RLS, Storage, browser or hosted acceptance yet. The historical local Docker binding finding did not affect the hosted #23 run.

The source implementation is not production readiness. Quarantine source wiring does not establish live scanner operations or hosted Storage behavior. Exact pending decisions remain in `INITIAL_LAUNCH_OWNER_APPROVALS.md`, including legal controller/contact, age and notices, export scope, deletion and shared-record disposition, evidence processing/retention, backup and key custody, administrator/monitoring operations, and completion communication. No public launch, production activation or real-user deletion is authorized.

The consolidated [initial launch owner-approval packet](INITIAL_LAUNCH_OWNER_APPROVALS.md) now gathers proposed privacy, account deletion, scanner, retention, backup, administrator, monitoring, support, provider, and Android decisions with alternatives and required evidence. It records no legal approval or production authorization. The adult-only initial-registration approach remains provisional, and all relevant feature gates remain disabled. The owner has selected an individual-founder development structure, a free-first budget, hosted Android emulators, website/Android before iOS, and the Jade design system. The official support email remains undecided. These choices are not legal approval or production authorization.

## Historical privacy/security source checkpoint — superseded by the current checkpoint above

Additional source primitives now cover signed timestamped trusted-proxy context, a distinct database rate-limit HMAC key, a privacy/export/erasure policy gate, an export field allowlist and authenticated short-lived envelope, a planning-only erasure order, a fail-closed ClamAV `INSTREAM` adapter with synthetic mock coverage, CSP candidate centralization, and read-only backup/tombstone planning tools. The production configuration preflight now requires explicit abuse-control, administrator-MFA, direct-origin and log-redaction attestations while keeping export, erasure, scanning and real media intake disabled.

At the time this historical section was written, no route served an export and no durable export adapter existed. Current Phase 9E.1 source now adds those controls behind disabled gates, as described above. No erasure worker performs destructive actions, scanner-enabled uploads now route through the private quarantine path, but no live scanner or hosted Storage acceptance has been completed, no production proxy/monitoring/backup exists, no restore or live foreign-key catalog review was performed, and no CSP is enforced. The complete remaining owner/legal and operational choices are in [PRIVACY_SECURITY_APPROVAL_REGISTER.md](PRIVACY_SECURITY_APPROVAL_REGISTER.md). Workflow #19 is the latest accepted hosted web/backend baseline at `eaf1578e5d2bd6d69c5fde054e39fde66c0c676a`. It passed 21/21 groups, 771/771 database diagnostics, 67/67 browser tests, 46/46 REST/Storage, 5/5 notification checks, lint, migration validation, strict TypeScript, build and audit. Hosted Android runtime acceptance later passed 7/7 scenarios in workflow #18; iOS, production and public-launch readiness remain outstanding.

Focused source validation passed 37/37 Node tests, ESLint (two existing warnings), strict TypeScript, webpack production build (21 static pages) and `git diff --check`. TypeScript/build temporarily resolved exact SHA-512-verified lockfile packages from the local npm cache because the shared linked `node_modules` tree is incomplete; the overlay was removed. The build emitted a Tailwind content-glob warning under that overlay. No DB/browser/API/native suite or `npm audit` was rerun; package manifests and lockfile were unchanged. The dated results are recorded in the continuation checklist.

## Master continuation source checkpoint

The initial-launch owner packet is documented in [INITIAL_LAUNCH_OWNER_APPROVALS.md](INITIAL_LAUNCH_OWNER_APPROVALS.md). Its choices remain proposals. No legal identity or contact details have been invented, the adult-only approach remains provisional, and production/export/erasure/media/provider/ambassador gates remain disabled.

The current Jade/mobile source has Flutter analyze clean and 55/55 unit/widget tests. Focused stateless checks passed 7 production-config, 10 production-security, 3 privacy-boundary, 3 backup-manifest, 2 erasure-replay, and 7 Jade-design tests. The production-config test now verifies every provider, media, export, erasure and ambassador kill switch. These tests do not establish a live export, erasure executor, scanner/quarantine path, backup restore, production MFA, or monitoring.

The Android workflow guards now accept both the Phase 8 mobile branch and this Phase 9D branch. `npm run qa:phase81:android-avd-path-test` passed. No Android workflow was dispatched and no KVM, emulator, database, or preserved service was started. The last hosted KVM failure did not execute native application tests. A physical owner-authorized Android device is likely more efficient if available, using the approved isolated synthetic backend and a loopback-only USB reverse port-forward. Device availability and runtime validation remain open.

Because new source and Android workflow changes are being prepared after workflow #19, one full hosted regression should be dispatched only after the coherent batch is pushed and stateless validation passes. Workflow #19 is historical evidence for its exact SHA and does not cover subsequent source changes.


## Historical Phase 9A–9C source checkpoint — 2026-12-31

The current source checkpoint adds a privacy center for website and Flutter, private data-access/deletion request intake, administrator request review, a public account-deletion information page, draft public policy pages, a fail-closed production-config preflight, minimal liveness/configuration readiness routes, and production/age/data/backup/Android/iOS runbooks. The deletion request path is non-destructive and does not satisfy account deletion policy. No production deployment, live service, migration application, hosted workflow, database, Docker, or native runtime was used.

Historical source inventory at the final fixture-correction checkpoint was 70 migrations, 14 SQL files, and 767 planned assertions. The current inventory is recorded in the Phase 9E.1 checkpoint above.

The prior TypeScript OOM was not reproduced. `tsc --extendedDiagnostics` previously finished using about 0.9 GiB. The current worktree's shared `node_modules` symlink lacks the exact locked `qrcode` package despite package declarations. `npm run typecheck` and the existing webpack production build passed with a temporary resolution overlay for locked `qrcode@1.5.4` and `@types/qrcode@1.5.6`; the overlay was removed and manifests were unchanged. No source or strictness exclusions were changed. ESLint passed with one existing warning, Flutter analyze passed, Flutter tests passed 53/53, nine stateless Node groups passed 96/96, and npm audit found zero vulnerabilities. Tailwind warned while the temporary QR overlay was nested under `src`; verify the result with a clean dependency installation. These are source checks only and do not establish database, browser, store, or native runtime acceptance.

See [PHASE_9_PRODUCTION_CONTINUATION_CHECKLIST.md](PHASE_9_PRODUCTION_CONTINUATION_CHECKLIST.md), [PRODUCTION_DATA_INVENTORY_AND_ERASURE.md](PRODUCTION_DATA_INVENTORY_AND_ERASURE.md), [PRODUCTION_OPERATIONS.md](PRODUCTION_OPERATIONS.md), [ANDROID_RELEASE_CHECKLIST.md](ANDROID_RELEASE_CHECKLIST.md), and [IOS_RELEASE_CHECKLIST.md](IOS_RELEASE_CHECKLIST.md).

## Offline release preparation while native acceptance is pending

The following work can be specified and reviewed offline. It does not authorize Phase 9 feature activation, production data access, migration against owner data, external service setup, paid resources or deployment.

1. **Privacy and age eligibility decisions.** Obtain privacy/legal review first. Keep the existing provisional adult-only restriction and real identity-document intake disabled. Define notices, consent, appeal, guardian and safety requirements before building minor-account behavior.
2. **Account deletion data map.** Inventory Auth, profiles, Storage, referrals and point ledgers, notifications, submissions, moderation cases, audit obligations and backups. Record which records must be erased, retained, anonymized or excluded from immediate deletion. Implement destructive deletion only after the policy and recoverability rules are approved, with isolated synthetic end-to-end tests.
3. **Document upload safety.** Keep production upload routes disabled. Finalize a threat model and operational decision for content scanning, reviewer access, object replacement, rejection, abuse limits and breach response. Do not claim scanning until a real integrated scanner is tested.
4. **Retention and recovery.** Rehearse deletion retries and restoration with synthetic copies only. Set document and profile-media retention, backup expiry/deletion limits, recovery roles and audit expectations. Keep the seven-day reviewed and 30-day unreviewed document values provisional pending privacy review.
5. **Production environment validation.** Prepare a redacted configuration checklist for HTTPS origins, redirect allowlists, environment separation, least-privilege keys, disabled-by-default provider flags and required secret-store references. Validate configuration without printing or exporting secret values. Do not create a production project.
6. **Deployment and monitoring preparation.** Document health/readiness checks, alert thresholds, redacted logging, access review, rollback, incident ownership and support escalation. Keep all production endpoints and provider credentials absent until approved.
7. **Native dependency security.** Before a signed Android release, run an advisory scanner against the Dart lockfile and the resolved Android Gradle dependency graph. The existing package review is targeted, and `npm audit` does not cover Dart or native Android dependencies.

The Phase81 hosted Android workflow is only a synthetic acceptance tool. It does not satisfy any of these launch requirements or complete Phase 8.1 by itself.

## Historical Campus Ambassador Phase 9D.5 source checkpoint

Phase 9D.5 adds the Flutter ambassador workspace, public invitation deep-link resolution, local QR, signup attribution hints, and a bearer-only owner-scoped mobile certificate download. Authenticated workspace calls use the signed-in user client and reject responses if the account changes in flight. No administrator review surface was added to mobile. No real certificate, ranking, resource distribution, recruitment, public partnership claim, or external notification was created. Feature gates remain false.

At that historical source checkpoint the inventory was 68 migrations, 13 SQL files and 714 planned pgTAP assertions. The historical 49/49 Flutter result and earlier typecheck OOM notes below are superseded by the Phase 9A–9C source checkpoint above. Database, REST/Storage, notification, authenticated browser, hosted, Android device/emulator, iOS Simulator and persisted cross-platform acceptance remain unrun here. Public credential verification still requires trusted ingress that overwrites `x-real-ip`; certificate PDF QR embedding remains deferred because plaintext verification tokens are not retained.

## Release gate status

The latest full hosted acceptance for the current Phase 9D branch is workflow [#17](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53072730755), run against `feature/phase-9d-campus-ambassador` at commit `a4b81ed89dd675bfba33d53030953d17fc6fa7be`. GitHub reports completed/success. It passed 21/21 QA groups, 771/771 pgTAP assertions, 67/67 browser tests, 129/129 Phase 9D foundation assertions, 56/56 recognition assertions, 37/37 privacy assertions, REST/Storage 46/46, notifications 5/5, database lint, strict TypeScript, production build, and dependency audit. No SQL assertion failed or remained unexecuted. This closes the previously recorded Phase 9D hosted QA defects.

Workflow #9 on the Phase 8 branch remains historical Phase 8.1 web/backend evidence; workflow #17 is the current Phase 9D hosted acceptance. Neither workflow establishes Android/iOS native acceptance, full assistive-technology sign-off, or public-launch readiness. No local owner database was used, and no production provider or feature flag was activated.

## Phase 9 launch blockers

| Area | Required before production | Current disposition |
| --- | --- | --- |
| Phase 8.1 hosted regression | Pass the marker-isolated database, REST/Storage, worker, Playwright, and security checks. | Passed in workflow #9 at `770b6d4`, 20/20 groups and 60/60 browser tests. |
| Phase 9D hosted acceptance | Validate the current Campus Ambassador migrations, SQL, API, notifications, browser journeys, build and audit in isolated hosted QA. | Passed in workflow #17 at `a4b81ed`, 21/21 groups, 771/771 SQL, 67/67 browser, REST/Storage 46/46 and notifications 5/5. Gates remain disabled pending separate approval. |
| Web acceptance | Run synthetic student, organiser, reviewer, and administrator journeys. Verify role gates, current verification, profile completion, moderation, referrals, notifications, and external links. | Hosted browser and backend suites passed. Production deployment and real-user beta acceptance have not occurred. |
| CSP and browser security | Verify candidate CSP compatibility and determine enforcement readiness against production flows. | Candidate report-only browser test passed. No production CSP is enforced, and production-origin verification remains required. |
| Accessibility and responsive UI | Complete automated scans plus keyboard and assistive-technology review at supported viewports. Record limitations. | Hosted axe scan and browser viewport checks passed. No full WCAG conformance claim. Android TalkBack and iOS VoiceOver were not tested. |
| Android | Finish native auth callbacks, image-picker recovery, upload, profile completion, bookmarks, notifications, referral flow, account switching, and real web/mobile synchronization on synthetic accounts. | Flutter analysis and 36 unit/widget/contract tests passed. Debug APK built. No device was attached, installed or launched in this validation. Native journey and synchronization remain open. |
| iOS | Build, install, launch, and test the Simulator app, then verify native workflows and synchronization. | Full Xcode and Simulator are absent. macOS 15.8.5 meets Apple's Xcode 26.3 minimum, but installation and simulator runtime remain owner-authorized work. |
| Production hosting | Select hosting, configure trusted origins and redirects, secrets, environment separation, observability, rollback, and availability targets. | No deployment or provider activation authorized. |
| Domain and DNS | Register/approve a domain, configure DNS/TLS, trusted auth callback URLs, email sender domains, and security records. | Domain and external DNS changes require owner approval. |
| Production Supabase | Select region and plan, establish least-privilege credentials, configure RLS/storage, operational monitoring, and cost limits. | No production project or paid resource authorized. |
| Migrations and backups | Review migration ledger, rehearse forward upgrades and restore, confirm backup retention and deletion limits, and define rollback/repair procedures. | Preserve current data. No shared reset is permitted. |
| Privacy and terms | Obtain privacy/legal review for student data, Indian requirements, age eligibility, terms, notices, consent, and appeals. | Under-18 policy remains unresolved. |
| Verification documents | Decide on malware scanning, reviewer access, seven-day reviewed and 30-day unreviewed retention, deletion retries, backups, account erasure, and incident handling. | Production evidence intake remains disabled. |
| Account deletion | Define and test deletion across Auth, profile, storage, referrals, notifications, moderation/audit records, and backups. | Production erasure workflow remains outstanding. |
| Support and incidents | Publish support channels, triage ownership, incident-response runbooks, escalation, abuse handling, and breach response. | Operational launch gate. |
| Email | Approve production sender, DNS, templates, bounce/complaint handling, rate limits, suppression, and delivery monitoring. | Brevo remains inactive until approval. |
| Telegram and WhatsApp | Telegram requires explicit opt-in and production security review. WhatsApp remains a manual, user-initiated workflow unless separately approved. | No production provider activation. |
| Android store release | Complete privacy/data-safety disclosures, signing-key custody, release build validation, Play Console account requirements, and staged rollout plan. | No signing credentials or publishing authorized. |
| iOS store release | Complete signing, privacy disclosures, App Store review requirements, and release validation. Store submission requires Apple Developer Program membership. | No membership purchase or submission authorized. |
| Analytics and crash monitoring | Select privacy-minimizing, consent-aware aggregate metrics and crash diagnostics. Define retention and access controls. | No intrusive advertising tracking. |

## Free resources and possible costs

Local development, open-source test tools, synthetic QA, and GitHub-hosted checks within the account's available quota can be used without provisioning production services. Public or private beta services may have free tiers, subject to changing terms, quotas, and commercial-use rules.

A production domain, hosting, database compute/storage/egress, email at launch scale, monitoring, and app distribution may incur recurring or account fees. Apple lists [Xcode as free](https://apps.apple.com/us/app/xcode/id497799835?mt=12), while App Store submission requires Apple Developer Program membership. Apple's [Xcode system requirements](https://developer.apple.com/xcode/system-requirements/) and [26.3 release notes](https://developer.apple.com/documentation/xcode-release-notes/xcode-26_3-release-notes) should be checked before installation. Confirm current platform charges, policies, and regional availability before purchase. This checklist makes no purchase authorization.

## Native environment snapshot

A bounded preflight on 2026-12-30 measured 45 GiB free on a 228 GiB volume at 79% capacity. After the debug build, 40 GiB remained. The preferred feature checkout was clean at the accepted workflow commit. Flutter 3.44.2 and Dart 3.12.2 are installed. Flutter analysis and all 36 unit/widget/contract tests passed, and a debug APK build succeeded at `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`. The existing `ZevunioPhase81Pixel` AVD definition and Android SDK components are present. ADB listed no connected devices; no emulator was launched, installed or wiped. Full Xcode is absent, the active developer directory is Command Line Tools, and `simctl` is unavailable. macOS is 15.8.5. Apple lists Xcode 26.3 as supporting macOS 15.6 and later, so this OS version is compatible. No Xcode or simulator runtime installation was attempted. The exact installed size including simulator runtimes has not been verified.

The earlier Android picker ANR remains a test item. Do not repeatedly restart the emulator. Reproduce with a bounded native scenario only after a safe synthetic backend is available, preserve logs, and inspect platform/plugin output before changing picker code.

## Proposed initial release sequence

1. Keep workflow #17 as the current hosted web/backend acceptance for commit `a4b81ed89dd675bfba33d53030953d17fc6fa7be`. Do not rerun the unchanged accepted suite. The earlier workflow #9 remains Phase 8 branch history.
2. Run a private, invite-controlled web beta after privacy, security, support, rollback, and provider decisions are approved.
3. Complete Android native acceptance and a staged Android distribution only after signing and store requirements are approved.
4. Complete iOS Simulator and native acceptance, then consider distribution after required signing and membership approvals.
5. Expand access only after reviewing reliability, support, safety, and retention results.

The initial product should stay focused on verified student onboarding, trusted opportunity discovery, saved opportunities, student submissions and moderation, notifications, and the already implemented referral system. Open Source Collaboration and student communities remain later work and should not block a safe initial launch unless a product decision changes the scope.

## Post-acceptance launch and growth roadmap

- **Private student beta:** Recruit a small, diverse cohort across states, institution types, academic disciplines, and years. Use a clear feedback channel and a documented support response process.
- **Campus partnerships:** Approach colleges, universities, student clubs, placement cells, incubators, and event organisers. Obtain permission before using names, logos, or endorsements.
- **Campus ambassadors:** Pilot a training and conduct guide, clear disclosure of the ambassador role, and measurable referral attribution. Avoid pressure to collect classmates' private information.
- **Content:** Publish useful opportunity explainers and deadline-awareness content on Instagram and LinkedIn. Use short-form videos that show real product flows with synthetic or consented data.
- **Club partnerships:** Co-promote verified opportunities with clubs and organisers, with clear source attribution and moderation.
- **Referral campaigns:** Use the existing referral system only under its approved eligibility, anti-fraud, and reward-reversal policies. The proposed 100 Z Points remains configurable and provisional, with no cash value unless a separate policy is approved.
- **Discovery:** Improve app-store listing quality and search visibility through accurate screenshots, descriptive metadata, accessible landing-page content, and privacy-respecting SEO. Do not make unsupported claims about institution partnerships or outcomes.
- **Engagement:** Send only user-configured, relevant notifications. Provide easy preference controls, quiet hours, and unsubscribe or opt-out behavior where applicable.
- **Measurement:** Track aggregate verified signup conversion, onboarding completion, opportunity views, saves, outbound registration clicks, submissions, moderation outcomes, notification opt-outs, and retention. A click is not an event registration. Minimize data, define retention, restrict access, and do not use private student attributes for advertising.

This roadmap is documentation only. It does not add marketing instrumentation or new product features.

## Shortest safe website and Android release path

1. Treat workflow #17 as closed acceptance evidence and do not rerun the unchanged hosted suite. Keep the current fail-closed feature flags unchanged.
2. Complete the authenticated Android student journey on an authorized synthetic device/environment, including email/deep-link callbacks, onboarding, image picker and upload, reviewer approval/rejection, mandatory profile completion, discovery/bookmarks, referrals, notification mutations, account switching, and persisted web/Android synchronization. Capture synthetic evidence and run TalkBack/reflow checks. Do not use the owner's account or reset shared data.
3. In parallel, obtain privacy/legal decisions and implement/test the approved full data-access and erasure lifecycle, under-18 policy, terms/notices/consent, identity/media scanning and retention, backup deletion, and incident/appeal requirements. Keep real identity intake disabled until these controls are operational.
4. Prepare a production-like security and operations review: trusted ingress/proxy, CSP compatibility then enforcement, rate limits/abuse controls, secret management, least-privilege production Supabase, monitoring, support/on-call ownership, database plus Storage restore rehearsal, forward-migration and rollback plan, and production notification configuration. No production resource or provider is authorized by this checklist.
5. Only after gates 2–4 pass and the owner explicitly approves, prepare Android signing-key custody, accurate data-safety/privacy disclosures, and staged release acceptance. Keep iOS separate until compatible Xcode/Simulator, native workflows, VoiceOver, signing, and store requirements are satisfied.

Phase 10 collaboration, Phase 11 communities, optional marketing integrations, and advanced growth features are not initial launch blockers unless product scope changes. This checklist does not authorize production activation or deployment.

## Campus Ambassador scope separation

Campus Ambassador programme development is an optional growth module. It is not required for the initial website/Android release and must not delay release work that can proceed independently. Workflow #17 passed the hosted Phase 9D migration, SQL, API and browser scope in the marker-verified disposable QA environment. Intake remains disabled by a private flag. Phase 8.1 Android runtime acceptance and iOS native acceptance remain open; hosted emulator troubleshooting is deferred. Do not claim mobile acceptance from a web/backend suite or a debug APK build.

Phase 9D.3 and 9D.4 source are implemented, and 9D.5 has mobile source integration. The full migration/API/browser chain passed workflow #17. Application intake, campaign activation, tracking, Impact Score, recognition and public certificate flags remain disabled. No public recruitment, leaderboard, partnership or resource distribution has been authorized. Hosted Android acceptance is recorded in workflow #18; iOS native acceptance remains open. The release blocker register is [RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md).

## Latest owner decisions and workflow #19 baseline

Owner decisions and their boundaries are recorded in [INITIAL_LAUNCH_OWNER_APPROVALS.md](INITIAL_LAUNCH_OWNER_APPROVALS.md). The latest successful full hosted regression is workflow [#19](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53099311706), commit `eaf1578e5d2bd6d69c5fde054e39fde66c0c676a`, with 21/21 groups, 771/771 SQL diagnostics, 67/67 browser tests, 46/46 REST/Storage, 5/5 notifications, DB lint, migration validation, strict TypeScript, production build and dependency audit passed. It does not cover changes after that SHA.

This continuation adds synthetic-only adapter contracts and stateless regression tests for export, erasure, quarantine and recovery. They are not durable database/Storage integrations or operational services. No preserved database was accessed, no local service was restarted, and no real provider or production gate was enabled. The targeted KVM owner-only permission correction and source regression have not yet been verified on a hosted runner. One full hosted regression is needed after this source batch is pushed; Android should first run the manual `emulator-only` scope on the Phase 9D branch.

## Phase 9E.1 acceptance follow-up

The hosted Android workflow [#18](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53169564043) passed all 7/7 synthetic native scenarios at `66a173f3fc1f09f3166478681b333ac27836c060`. The run is actual hosted emulator execution and supersedes the KVM-before-boot blocker for its covered scenarios. It does not establish iOS, assistive-technology, physical-device, signed-release, production, or legal acceptance.

The Phase 9E.1 report is [PHASE_9E_1_QA_REPORT.md](PHASE_9E_1_QA_REPORT.md). Export and erasure source controls have focused stateless tests but incomplete destructive adapters. Quarantine has a durable source path with 5/5 stateless tests; hosted DB/Storage and live scanner acceptance remain outstanding. In this checkpoint 28/28 focused Node tests and 3/3 Flutter privacy widget tests passed, lint passed with two existing warnings, typecheck and webpack build passed. No local disposable QA marker/environment was available, so SQL/RLS/API/browser/retention integration was not attempted. No production gate changed. Phase 9E.1 is incomplete and Phase 9E.2 must wait for review.

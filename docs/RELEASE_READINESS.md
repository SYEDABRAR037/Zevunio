# Zevunio release readiness and growth plan

This document is a planning checklist. It does not authorize deployment, paid subscriptions, provider activation, production document intake, or app-store submission.


## Phase 9A–9C source checkpoint — 2026-12-31

The current source checkpoint adds a privacy center for website and Flutter, private data-access/deletion request intake, administrator request review, a public account-deletion information page, draft public policy pages, a fail-closed production-config preflight, minimal liveness/configuration readiness routes, and production/age/data/backup/Android/iOS runbooks. The deletion request path is non-destructive and does not satisfy account deletion policy. No production deployment, live service, migration application, hosted workflow, database, Docker, or native runtime was used.

Current source inventory is **70 migrations, 14 SQL files, and 764 planned pgTAP assertions** after the consolidated QA root-cause correction. The added tests are rollback-only source inventory and have not been executed in an isolated database during this correction cycle. Previous hosted results remain historical.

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

The latest hosted web/backend acceptance is workflow [#9](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52667396623), run against `feature/phase-8-flutter-mobile-app` at commit `770b6d44889b10867b2e11d563073bf17256458c`. It passed 20/20 groups and 60/60 Playwright tests. The ten SQL test files executed all 510/510 pgTAP assertions. The hosted diagnostic table separately shows 513/513 aggregate database records, while the TAP inventory remains 510 assertions. Institution import passed 3/3, REST/Storage 46/46, notification integration 5/5, review-communication unit tests 14/14, auth-header 5/5, and QA-isolation 11/11. Database lint, migration inventory, type generation, retention, lint, strict typecheck, webpack build, and npm audit also passed. Previous failed runs are historical and superseded by workflow #9.

Hosted web and backend regression is accepted. Phase 8.1 is still incomplete because native Android runtime workflows and iOS validation remain separate acceptance gates. This workflow did not use the owner's local database or activate production providers.

## Phase 9 launch blockers

| Area | Required before production | Current disposition |
| --- | --- | --- |
| Phase 8.1 hosted regression | Pass the marker-isolated database, REST/Storage, worker, Playwright, and security checks. | Passed in workflow #9 at `770b6d4`, 20/20 groups and 60/60 browser tests. |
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

1. Keep the hosted web/backend acceptance recorded at workflow #9. The synthetic role, security, and browser regression gate is complete for commit `770b6d4`.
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

1. Resolve the local mobile QA boundary. The preserved local Docker QA services have previously failed effective loopback-binding checks. Do not restart them. Before creating or starting another backend, approve a specific isolated project, exact ports, loopback enforcement, marker identity, storage/database isolation, resource budget, and teardown procedure.
2. Use that authorized synthetic environment to finish Android installation and runtime acceptance. Cover callbacks, onboarding, image picker/upload, reviewer decisions, profile completion, referral qualification/reversal, notification and bookmark mutations, account switching, and persisted web/Android synchronization. Capture only synthetic evidence. Reproduce the picker ANR once with logs and avoid emulator wipes or repeated restarts.
3. Complete manual keyboard and native assistive-technology review, production CSP validation, dependency advisory review for Dart/native packages, and production privacy/security decisions.
4. Complete mandatory production work before any real users: legal/privacy and under-18 policy, account deletion, secure document intake and scanning decisions, retention/backups, production secrets and hosting, forward-migration/restore rehearsal, support/incident operations, provider configuration, monitoring, and rollback.
5. After owner approval, prepare Android signing custody, privacy/data-safety disclosures, and a staged distribution plan. Keep iOS separately gated until Xcode/Simulator and native acceptance are complete.

Phase 10 collaboration, Phase 11 communities, optional marketing integrations, and advanced growth features are not initial launch blockers unless product scope changes. This checklist does not authorize production activation or deployment.

## Campus Ambassador scope separation

Campus Ambassador programme development is an optional growth module. It is not required for the initial website/Android release and must not delay release work that can proceed independently. The Phase 9D.1 implementation is source-only until migration, RLS, lifecycle, capacity and browser tests pass in the marker-verified disposable QA environment. Intake remains disabled by a private flag. Phase 8.1 Android runtime acceptance and iOS native acceptance remain open; hosted emulator troubleshooting is deferred. Do not claim mobile acceptance from a web/backend suite or a debug APK build.

Phase 9D.3 and 9D.4 source are implemented, and 9D.5 has mobile source integration. The full migration/API/browser chain has not passed the consolidated hosted QA workflow. Application intake, campaign activation, tracking, Impact Score, recognition and public certificate flags remain disabled. No public recruitment, leaderboard, partnership or resource distribution has been authorized. Android and iOS native acceptance remains open. The release blocker register is [RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md).

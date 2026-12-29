# Zevunio release readiness and growth plan

This document is a planning checklist. It does not authorize deployment, paid subscriptions, provider activation, production document intake, or app-store submission.

## Release gate status

As of the latest hosted checks on the `feature/phase-8-flutter-mobile-app` branch, Phase 8.1 remains incomplete. Runs [52572596909](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52572596909) and [52572645895](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52572645895) used commit `b4969703a8d7cf0f6552978a5e39fe93c6907f80` and failed in database regression, REST-001, NOTIFY-004, and Playwright. The logs available through the connected integration expose those group markers, while the job-summary body is unavailable there. The next hosted run must surface safe details in both job logs and the job summary.

The REST test source contains a confirmed CLI output mismatch. It parses JSON while calling `supabase status` without a machine-readable output flag. Current [Supabase status documentation](https://supabase.com/docs/reference/cli/supabase-status) says the default is `pretty` and documents JSON output. The corrected call is included with the diagnostics changes. The database, notification delivery, and browser failures remain unconfirmed until their detailed results are available. Do not mark them fixed or passed based on source inspection alone. The documented [`supabase test db [path]` command](https://supabase.com/docs/reference/cli/supabase-test-db) accepts a test path and runs each test in a transaction. The current isolated wrapper uses one rollback-only SQL file at a time; no SQL assertions were removed.

## Phase 9 launch blockers

| Area | Required before production | Current disposition |
| --- | --- | --- |
| Phase 8.1 regression | Pass the marker-isolated database, REST/Storage, worker, Playwright, and security checks. Resolve all failures and preserve assertions. | Blocked by the four groups above. |
| Web acceptance | Run synthetic student, organiser, reviewer, and administrator journeys. Verify role gates, current verification, profile completion, moderation, referrals, notifications, and external links. | Hosted regression incomplete. |
| CSP and browser security | Verify CSP against the production build and all required auth, image, upload, and callback flows. Review no-store handling and redirects. | Compatibility evidence still required. |
| Accessibility and responsive UI | Complete automated scans plus keyboard and assistive-technology review at supported viewports. Record limitations. | No full WCAG conformance claim. |
| Android | Finish native auth callbacks, image-picker recovery, upload, profile completion, bookmarks, notifications, referral flow, account switching, and real web/mobile synchronization on synthetic accounts. | Separate native acceptance gate. |
| iOS | Build, install, launch, and test the Simulator app, then verify native workflows and synchronization. | Full Xcode and Simulator are absent in the inspected environment. |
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

A bounded resource preflight reported about 44 GiB free. The recovered development checkout was clean on the feature branch and one commit behind the verified GitHub head before synchronization. Full Xcode was absent. The active developer directory was Command Line Tools, and `xcodebuild` and `simctl` were unavailable. macOS was 15.8.5. Apple's Xcode 26.3 requirements include macOS 15.6 or later, so that version is OS-compatible. The App Store listing reports a 3.2 GB Xcode download, with Simulator runtimes separate. No installation was attempted. Flutter's version command could not update its SDK cache under the current permissions, and `adb`/`emulator` were not on PATH in this shell. No emulator was started.

The earlier Android picker ANR remains a test item. Do not repeatedly restart the emulator. Reproduce with a bounded native scenario, preserve logs, and inspect platform/plugin output before changing picker code.

## Proposed initial release sequence

1. Complete hosted regression and the web acceptance checklist with synthetic accounts.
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

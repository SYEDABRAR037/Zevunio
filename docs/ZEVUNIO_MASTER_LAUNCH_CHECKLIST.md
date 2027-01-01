# Zevunio master launch checklist

Last reconciled 2027-01-01 on `feature/phase-9d-campus-ambassador`, starting from `8d04c926dd5e879a654296b35e110a4e0d8c2722`.

This checklist is a status index. Detailed policies and evidence remain in the linked supporting documents. `Runtime validated` applies only to the specifically named test environment and synthetic data. It is not production enablement.

## Current checkpoint

- Source baseline before this checkpoint: `8d04c926dd5e879a654296b35e110a4e0d8c2722`. The implementation and validation in this working checkpoint are recorded below and in the Phase 9 continuation checklist.
- Accepted hosted baseline: workflow [#17](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53072730755) at application commit `a4b81ed89dd675bfba33d53030953d17fc6fa7be`.
- Current inventory: **71 migrations, 14 SQL test files, 771 planned assertions**. Workflow #17 passed all 771 assertions in its isolated hosted QA environment.
- The carried-forward privacy/security checkpoint passed 37/37 focused Node tests. This checkpoint passed 28/28 focused Node tests, ESLint with zero errors and two existing warnings, strict TypeScript, webpack production build, and `git diff --check`. Typecheck/build used a temporary overlay verified against the exact locked QR package hashes because the shared linked dependency tree is incomplete. Neither checkpoint reran workflow #17, database/browser integration, native-device tests, a restore, or `npm audit`.
- Public indexing is explicitly off by default. When deliberately enabled at production build time for a clean HTTPS origin, the sitemap exposes only `/`; protected, account, legal, invite, and referral surfaces carry noindex/crawl controls. These controls do not replace authorization. There is no production domain or Search Console verification.
- Production privacy, media, communication and Campus Ambassador feature flags remain disabled. No production infrastructure is configured.

## Phase 9B — functional privacy and security

| Work item | Implementation status | Files / evidence | Validation | Owner approval / external dependency | Release impact and next action |
| --- | --- | --- | --- | --- | --- |
| Personal-data export | Source implemented | `src/features/privacy/server/personal-data-export.ts`, `export-envelope.ts`, `execution-gates.ts`; `docs/PRIVACY_SECURITY_APPROVAL_REGISTER.md` | Export allowlist and envelope included in 37/37 focused source tests. No endpoint or artifact lifecycle exists. | Export field scope, policy version, encryption-key custody, delivery period and cleanup obligations need approval. | Critical. Build owner-scoped collection, encrypted private artifact lifecycle, expiry, audit and retry only after policy and isolated DB design are approved. |
| Account erasure | In progress | `src/features/privacy/server/erasure-plan.ts`; privacy request migration `20261231000000_account_privacy_requests.sql` | Request intake passed workflow #17’s 37 privacy assertions. Erasure plan is unit-tested and does not execute. | Field retention/anonymization, legal holds, cancellation cutoff and completion wording require approval. Live catalog review requires an authorized isolated database. | Critical. Obtain live FK/trigger/storage dependency evidence, then implement a durable gated executor and synthetic failure/retry/replay tests. |
| Age policy and consent | Owner approval required | `docs/AGE_ELIGIBILITY_DECISION_REGISTER.md`, privacy register, existing adult-only gate | Existing adult-only acknowledgement is preserved. No age/legal conclusion was made. | Qualified Indian privacy/legal review of age eligibility, guardian safeguards, notices, purposes and consent. | Critical for real users and any under-18 access. Keep adult-only pilot restrictions and do not collect DOB by default. |
| Identity-document scanning and quarantine | In progress | `src/features/privacy/server/clamav-instream.ts`, existing upload routes, `docs/PRODUCTION_OPERATIONS.md` | Synthetic ClamAV protocol mock passed within 37/37 focused tests. No real daemon, quarantine path or upload integration was tested. | Scanner operations, signature freshness, resource budget, access audit, retention and incident policy require approval. | Critical before real document/photo intake. Integrate a private quarantine and fail-closed promotion path, then run synthetic end-to-end tests. |
| Trusted proxy and rate limits | Source implemented | `src/lib/security/trusted-proxy.ts`, `src/app/credentials/verify/[token]/page.tsx` | HMAC/timestamp and unsigned-header source regression passed. No production ingress or multi-instance behavior exists. | Trusted ingress, key custody/rotation, direct-origin denial and global budgets depend on hosting. | High. Prove proxy overwrite/signing, replay window, clock handling and distributed limit behavior in production-like infrastructure. |
| Authentication, administrator and session security | In progress | Existing server `getClaims`, RLS and role checks; `scripts/validate-production-config.mjs` | Workflow #17 web/backend security acceptance remains the latest runtime evidence. Config flags only require explicit attestations. | Production MFA, recovery policy, bot controls, session lifetime and on-call settings depend on owner/provider decisions. | Critical. Configure and verify actual controls. An attestation string alone is not evidence. |
| CSP, headers and logging | In progress | `scripts/lib/csp-candidate.mjs`, `tests/e2e/phase81e-csp-report-only.spec.ts`, `src/lib/security/operational-context.ts` | Candidate/source tests pass. No production CSP collector or enforcement exists. Existing log call sites are not all migrated. | Production origins, reporting destination/privacy and operational logging owner. | High. Observe production-like report-only traffic, review violations, migrate/redact logging and only then separately approve enforcement. |

## Phase 9A — production infrastructure and operations

| Work item | Implementation status | Files / evidence | Validation | Owner approval / external dependency | Release impact and next action |
| --- | --- | --- | --- | --- | --- |
| Hosting, domain and production region | Owner approval required | `docs/PRODUCTION_OPERATIONS.md`, `docs/PRODUCTION_CONFIGURATION.md` | No provider, region, domain, TLS, production project or commercial plan was selected. | Provider contracts, commercial-use terms, region, cost ceiling, domain and production account owner. | Critical. Research current official options, recommend one architecture and seek approval before provisioning. |
| Production configuration and secrets | Source implemented | `.env.example`, `scripts/validate-production-config.mjs`, `docs/PRODUCTION_CONFIGURATION.md` | Static config tests passed. No production secret manager or live deployment was exercised. | Approved secret manager, owners for keys and actual ingress attestations. | Critical. Configure only after provider approval. Never commit secret values. |
| Backup, restore and erasure replay | Source implemented | `scripts/verify-encrypted-backup-manifest.mjs`, `scripts/plan-erasure-replay.mjs`, `docs/PRODUCTION_OPERATIONS.md` | Synthetic integrity and planning tests passed. No backup was generated, decrypted, restored or deleted. | Encryption custody, retention, RPO/RTO and restore operator. | Critical. Implement provider-backed database plus Storage backup and perform an isolated restore/replay rehearsal. |
| Monitoring, incident and support operations | In progress | `docs/PRODUCTION_OPERATIONS.md`, `docs/RELEASE_BLOCKERS.md` | Runbooks and static requirements exist. No monitoring/alert destination or incident contact is configured. | Public support/privacy contact, incident lead, escalation owner, monitoring provider and retention terms. | Critical. Assign owners and rehearse response before beta. |
| Production notifications | Source implemented | `docs/NOTIFICATION_SYSTEM.md`, `docs/NOTIFICATION_WORKER.md`, `docs/NOTIFICATION_PREFERENCES.md` | Synthetic and hosted notification tests passed in their recorded checkpoints. Real providers and external messages remain disabled. | Sender/domain, provider terms, quotas, consent and monitoring require approval. | High. Keep providers disabled until domain authentication, suppression/bounce handling and delivery operations are accepted. |

## Phase 8 — Android and iOS

| Work item | Implementation status | Files / evidence | Validation | Owner approval / external dependency | Release impact and next action |
| --- | --- | --- | --- | --- | --- |
| Flutter source and automated tests | Runtime validated (unit/widget only) | `apps/mobile`, `docs/PHASE_8_QA_REPORT.md`, `docs/MOBILE_TESTING.md` | Latest documented baseline is Flutter analyze clean and 53/53 Flutter tests. Debug APK build exists in the prior checkpoint. | Dart/native dependency advisory tooling remains limited. | Medium. Re-run only after mobile source changes and review current advisories with appropriate tooling. |
| Android physical-device workflows | Blocked | `apps/mobile`, `docs/ANDROID_RELEASE_CHECKLIST.md` | No physical device journey is evidenced. APK build does not prove installation or runtime acceptance. | Owner-authorized Android device and isolated synthetic backend. | Critical for Android release. Run the approved synthetic student journey, media, auth callbacks, account switching, synchronization and TalkBack/reflow checks. |
| iOS Simulator and physical device | Blocked | `docs/IOS_RELEASE_CHECKLIST.md`, mobile project configuration | Xcode/Simulator native runtime acceptance is not evidenced. | Compatible full Xcode, Simulator runtime, and later owner-approved signing account for distribution. | Critical for iOS only. Keep separate from website/Android path. |
| Store release and signing | Owner approval required | `docs/ANDROID_RELEASE_CHECKLIST.md`, `docs/IOS_RELEASE_CHECKLIST.md` | No production signing, store submission or publication occurred. | Signing custody, store accounts, data-safety/privacy declarations and submission authorization. | Blocks store distribution. Do not create keys or pay fees without authorization. |

## Phase 9C — website and release preparation

| Work item | Implementation status | Files / evidence | Validation | Owner approval / external dependency | Release impact and next action |
| --- | --- | --- | --- | --- | --- |
| Website core application | Runtime validated in hosted synthetic QA | `docs/TESTING.md`, workflow #17 | Workflow #17 passed 21/21 QA groups, 771/771 SQL, 67/67 browser, 46/46 REST/Storage and 5/5 notifications. | Production deployment approval and production infrastructure remain external. | Critical. Preserve accepted evidence, then validate only source changes or a new production-like deployment. |
| SEO and public discoverability | Source implemented, not production-verified | `src/lib/seo/public-indexing.mjs`, `src/app/robots.ts`, `src/app/sitemap.ts`, page/layout metadata, `scripts/test-public-indexing.mjs` | New focused indexing tests passed 3/3. Indexing is off unless production and `ZEVUNIO_PUBLIC_INDEXING_ENABLED=true`; only the landing root enters the sitemap. The route files are build-time metadata. | Owner-approved production origin and Search Console ownership, after privacy/legal review. | Medium. Deploy only after production approval, explicitly enable at build time, then verify rendered headers/metadata and crawlers without treating robots directives as access control. |
| Website accessibility and responsive review | Runtime validated in representative hosted QA | `docs/PHASE_4_QA_REPORT.md`, `docs/TESTING.md` | Prior browser checks and automated axe scans are recorded. Full WCAG conformance and assistive technology acceptance are not established. | Screen-reader testing and production route review. | High. Complete keyboard and assistive-technology review before launch. |
| Controlled beta | Owner approval required | `docs/RELEASE_READINESS.md` | No real user beta or production deployment occurred. | Approved campus scope, adult-only policy, support channel, monitoring and explicit launch approval. | Release gate. Do not onboard real students before approval. |

## Phase 9D — Campus Ambassador

| Work item | Implementation status | Files / evidence | Validation | Owner approval / external dependency | Release impact and next action |
| --- | --- | --- | --- | --- | --- |
| Ambassador web/database scope | Runtime validated in hosted synthetic QA | Campus Ambassador source and migrations; workflow #17 | 129/129 foundation SQL, 56/56 recognition SQL, included in 771/771 total and 67/67 browser tests. | Real recruitment and activation require separate policy/owner approval. | Optional for core website/Android launch. Preserve feature flags disabled until separately approved. |
| Ambassador Android integration and pilot | Source implemented | `apps/mobile`, `docs/PHASE_8_QA_REPORT.md` | Native runtime acceptance is not evidenced. | Physical device, approved terms, capacity, resource rights and recruitment authorization. | Optional. Complete native checks only after core Android device validation. |

## Phase 9E — marketing and growth

| Work item | Implementation status | Files / evidence | Validation | Owner approval / external dependency | Release impact and next action |
| --- | --- | --- | --- | --- | --- |
| Organic launch content and 30-day calendar | Not started | `docs/ROADMAP.md` contains growth direction only | No publication or content campaign occurred. | Approved brand assets, claims, launch date and channel owner. | Not a security gate. Prepare drafts after factual product and legal copy are approved. |
| Paid campaigns and analytics activation | Owner approval required | Existing analytics design and privacy register | No campaign, ad spend or tracking activation. | Budget, consent, privacy notice, attribution policy and ad account. | Do not activate until approved and privacy-reviewed. |

## Deferred modules

Phase 10 Open Source Collaboration and Phase 11 Student Networking remain roadmap items. They are not part of initial release acceptance and should not be started before the release gates above unless separately authorized.

## Required continuation order

1. Obtain privacy/legal/owner decisions from `PRIVACY_SECURITY_APPROVAL_REGISTER.md` without enabling any runtime gates.
2. Obtain an explicitly authorized isolated database/catalog environment. Implement and exercise the real export lifecycle first, then erasure dependencies and retries, preserving workflow #17 and all 771 assertions.
3. Integrate scanner/quarantine and retention with synthetic-only uploads. Keep real intake off until scanner operations, privacy policy and monitoring are accepted.
4. In parallel, perform official hosting/provider research and a physical Android acceptance plan. Do not create resources, collect real evidence, deploy, or publish.
5. Once infrastructure is explicitly approved, execute one consolidated hosted acceptance for the changed database/API/browser scope, then complete physical Android tests before signing or beta decisions.

## Non-provisioning hosting research — 2027-01-01

- Reviewed current official Vercel and Supabase region, plan and terms documentation. A Vercel Hobby deployment is limited to personal/non-commercial use. Their Pro page lists a $20 monthly platform fee with usage credit. Supabase lists a Mumbai region and a Pro starting price of $25/month. These are current public listings, not a total cost or compliance assessment.
- Added `docs/PRODUCTION_PROVIDER_RESEARCH.md` with a candidate Mumbai-region architecture, limitations, owner decisions and source links. No vendor, plan, account, domain, project or service was selected or created. Contract, privacy/legal, data-location, backup, monitoring and budget decisions remain open.

## Jade design-system checkpoint — 2027-01-01

- Implemented the owner-approved Jade palette across shared web tokens and active web routes, including student discovery, authentication/onboarding, organiser, administrator, moderation, privacy, and Campus Ambassador screens. Shared button, input, card, and focus styling now uses named semantic tokens. Email/certificate semantic status meaning and event data behavior are unchanged.
- Added `docs/ZEVUNIO_JADE_DESIGN_SYSTEM.md` and `scripts/test-jade-design-system.mjs`. The Flutter Material 3 theme uses the matching palette in light and dark mode, keeps the existing system-theme preference, and retains four-tab navigation. The compass SVG was recolored without changing its geometry, and `npm run mobile:icons` regenerated the existing Android/iOS icon and launch-image raster assets.
- `npm run test:jade-design-system` passed **5/5** checks for web/Tailwind/Flutter token parity, representative contrast pairs, retired palette removal, and launcher source geometry. Rich Jade on white measured **6.42:1**, Deep Jade on the light canvas **15.28:1**, and Deep Jade on Fresh Mint **7.14:1**. This is not a full accessibility audit.
- `npm run lint` passed with **0 errors and 2 existing warnings** (`scripts/qa-isolated.mjs:129` and `scripts/test-supabase-rest.mjs:585`). `npm run typecheck` passed. `npm run build` passed with the existing webpack build and generated all 23 route outputs. Because the shared linked dependency tree is missing locked QR packages, validation used temporary local-cache package copies whose versions and SHA-512 matched `package-lock.json`. Tailwind emitted its existing broad-glob warning while those temporary resolver files were nested under `src`; no dependency or lockfile changed. `npm audit` was not rerun.
- Flutter `analyze --no-pub` passed with **no issues**, and Dart formatting passed for the changed files. The installed SDK itself is read-only in this environment, so the command used a temporary wrapper around its existing artifacts. `flutter test --no-pub` could not start its 7 test files because the sandbox denied the test runner's ephemeral `127.0.0.1` socket. **0 Flutter tests executed**; this is a test-environment block, not an application assertion failure.
- No route, database, migration, RLS, API, verification, privacy, indexing, or production feature-flag behavior was changed. Workflow #17 remains historical accepted hosted evidence for its exact tested commit, not validation of this visual source change. No database, Docker project, preserved service, or Android emulator was restarted.
- **Rendered screenshots and runtime visual evidence remain pending.** No screenshots were captured. Capture desktop/mobile web and native light/dark screens during the next authorized consolidated acceptance run. Do not present a source preview as rendered evidence.
- This is a visual source checkpoint only. Phase 9B export fulfillment, account-erasure execution, scan quarantine integration, launch operations, and physical Android acceptance remain open. Existing iOS, policy, privacy, infrastructure, monitoring, and signing blockers are unchanged. Continue with the earliest dependency-ready master-checklist item only after its documented policy/environment prerequisites are available.

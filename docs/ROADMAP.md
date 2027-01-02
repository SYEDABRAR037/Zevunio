# Zevunio roadmap

## Phase 9A–9C privacy/security implementation preparation

After the accepted Phase 9D hosted QA checkpoint, Phase 9 source adds gated export/erasure primitives, signed-proxy context for public credential rate limiting, ClamAV health/scan-before-Storage integration behind an explicit scanner flag, CSP candidate centralization, safe operational context filtering, deployment image configuration and Android release-signing guards. The latest tombstone-order migration is still pending hosted SQL execution. Durable erasure actions, quarantine persistence/cleanup, backup/restore, production ingress, monitoring, CSP enforcement and owner/legal decisions remain release blockers. See [PRIVACY_SECURITY_APPROVAL_REGISTER.md](PRIVACY_SECURITY_APPROVAL_REGISTER.md) and [PHASE_9_PRODUCTION_CONTINUATION_CHECKLIST.md](PHASE_9_PRODUCTION_CONTINUATION_CHECKLIST.md).

This roadmap is a proposed sequence. Each phase should have acceptance criteria and security review before release.

## Phase 1 — Foundation (complete)
- Inspect workspace and installed development tools.
- Establish project instructions, product requirements, architecture and roadmap.
- Propose a scalable repository structure.
- Initialize Git and a Next.js App Router project with TypeScript, Tailwind CSS and ESLint.
- Add safe environment examples and ignore rules.
- Run available lint, type-check and build checks.

**Exit criteria:** documented baseline, clean starter app, no committed secrets, checks pass or environment blockers are recorded.

## Phase 2 — Security and data foundation (complete)
- Decide verification policy, privacy/retention rules, institution data and moderation operations.
- Configure Supabase local development and separate non-production environments.
- Design schema, migrations, role model, audit events and Row Level Security policies.
- Add server-side Supabase clients, session handling, authorization helpers and policy tests.
- Establish pgTAP test tooling and local database lint/test commands.

**Implementation and validation:** normalized schema, local Supabase configuration, generated-type browser/server clients, migration, RLS and private storage policies, synthetic fixtures, pgTAP tests and local REST/Storage authorization tests are in place. The managed `storage.objects` RLS ownership error was fixed by removing the redundant `ALTER TABLE` while preserving Storage policies. Local reset applied migration and seed successfully. Schema lint passed. All 45 pgTAP assertions and ten direct REST/Storage security checks passed, including private binary download denial and cleanup of a synthetic PDF fixture. Application lint, typecheck and webpack build passed. `npm audit` reported zero vulnerabilities.

## Phase 3 — Identity and verification

### 3A — Authentication and design system (complete locally)
- Responsive public landing page, brand tokens and reusable accessible UI primitives.
- Student and organiser entry points, email/password signup and login, confirmation, resend, recovery, password update and logout.
- Supabase SSR session refresh, claims-based server identity, safe callback redirects and protected dashboard/settings shell.
- Local Mailpit browser coverage and a forward-only signup-profile trigger migration.

**Validation:** Fresh local reset and seed, database lint, 45 pgTAP assertions, ten REST/Storage checks, four browser tests, lint, strict typecheck, webpack build and dependency audit. See `docs/TESTING.md` for exact results.

### 3B — Student and organiser onboarding (complete locally)
- Database-driven multi-step student profile setup with active college/branch/interest options, searchable selection, expected graduation year and provisional adult-only pilot acknowledgement without DOB collection.
- Missing-college request flow; proposals stay pending and are rate-limited per account.
- Organiser application and dashboard shell; metadata is private to members/reviewers, owner membership is scoped to the application, and no global organiser role or publishing permission is granted.
- Verification status page, protected navigation, responsive shells and loading skeletons.
- Academic changes after approval preserve the prior verified snapshot and immediately gate active discovery until re-review. The discovery view enforces that gate independently of owner-row RLS.

**Validation:** Local reset and lint passed; all 64 pgTAP assertions and 10 direct REST/Storage checks passed; generated local DB types, lint, strict typecheck, webpack build, four Playwright tests and `npm audit` (zero known vulnerabilities) passed. The local-only bootstrap created synthetic student, organiser, moderator and admin test accounts with passwords kept in an ignored owner-only file. See `docs/TESTING.md`.

### 3C — Verification uploads and reviewer workflows (complete locally; production intake disabled)
- Server-mediated image decoding and re-encoding with local-only upload gates; direct identity-bucket Storage writes are denied.
- Reviewer-only queue, request-time role checks, authenticated no-store evidence retrieval, reviewer-confirmed academic attributes, approve/reject/revoke decisions and redacted audit history.
- Student and organisation submission/resubmission paths serialize through service-only upload reservations.

### 3D — Retention and security validation (complete locally; production scheduler pending)
- Private cleanup queue, configurable provisional retention defaults, object-path tracking for abandoned uploads, local approval expiry execution and a one-shot/polling maintenance worker.
- Storage API deletion is confirmed before database references are cleared. Fixed-category error handling, exponential retry backoff, leases, idempotency and two-worker claim concurrency are tested locally.
- Expanded pgTAP, REST/Storage and Playwright tests run only against disposable local services with synthetic identities/images.

**Phase 3C–3D historical validation:** 84 pgTAP assertions, 12 REST/Storage checks, retention integration, strict typecheck, lint, webpack build and five Playwright tests passed before Phase 3.1. The latest results below supersede those counts.

### 3.1 — Confirmation, onboarding UX and institution directory (implemented locally)
- Student and organiser signup show a dedicated confirmation step after a successful Auth request, with secure email display, correct-email editing, generic resend feedback, server cooldown and development-only Mailpit guidance.
- Student college and programme selection use accessible, database-backed, debounced comboboxes. Search APIs are bounded, no-store, RLS-backed and available during unverified onboarding. General programmes are labeled as such.
- Onboarding draft progress persists between steps. Missing-institution requests are contextual and reviewer-moderated, with duplicate checks and approve/reject/merge operations.
- Missing institution-specific programme options can be requested for review. Reviewer approval records an official source and typical duration; general catalogue entries remain clearly labeled.
- Migration `20261215050000_institution_directory.sql` adds source metadata and aliases, trigram search, general programme options and restricted request-review functions while preserving existing college UUIDs.
- The current source-linked import contains two institutions in Maharashtra. Nationwide coverage is not established. AISHE's current website policy requires Ministry permission for reproduction; its directory is a search interface, while the OGD downloadable college resources are dated 2011–13. The current subset remains flagged for redistribution permission review. See [INSTITUTION_DIRECTORY.md](INSTITUTION_DIRECTORY.md).

**Phase 3.1 historical status:** its 109 pgTAP assertion and 16 REST/Storage results are superseded by Phase 3.2 below. The eight-test browser suite was expanded in Phase 3.2.

### 3.2 — Simplified academic onboarding and national reference directory (implemented locally)
- Student institution selection includes `Other — Add my institution`. Custom institution and academic details remain unverified profile claims. The separate student-facing institution request form is retired without deleting historical request or audit records. Reviewers may associate a claim with an existing record or create a sourced canonical record as part of verification.
- The visible academic level choices are Class 11, Class 12 and 1st–4th Year. Higher-secondary level is represented separately in the database. Existing longer-programme academic years remain preserved, though years above four cannot currently be newly selected in the UI.
- Course and specialization are separate dependent searches backed by 75 course/qualification records, 14 higher-secondary stream records and 293 specialization options. General catalog entries do not claim institution-specific availability. Custom claims do not affect eligibility.
- Imported a local CC0 Wikidata snapshot of 26,281 entities as supplementary, unverified data. Together with two curated source-linked records and two synthetic seed records, local `colleges` contains 26,285 rows. The snapshot contains direct labels for 35 of 36 states/union territories, missing Ladakh. This is incomplete reference data and does not establish official recognition or nationwide coverage.
- AIKosh lists an AISHE university dataset as OGL-India and gives a 19 September 2025 version date, but its unauthenticated file download required login and direct object access was denied. No restrictions were bypassed. See [INSTITUTION_DIRECTORY.md](INSTITUTION_DIRECTORY.md) for source and license findings.

**Phase 3.2 exit validation:** the local database, API/Storage, retention, browser, lint, typecheck, build and audit checks passed. Exact outcomes are recorded in [TESTING.md](TESTING.md). Phase 3.2 is complete locally. Phase 4 has not started. Production document intake, an authorized official directory feed, legal/privacy review and under-18 policy remain unresolved.

Before accepting real verification documents or enabling public student access, complete privacy/legal review of retention, deletion and backup limits, under-18 eligibility/consent/safety, reviewer access, upload abuse controls/scanning, production email and supervised expiry/cleanup scheduling.

### 3.3A — Administrator student management and mandatory profile completion (implemented locally)
- Added administrator-only `/admin/students` directory and `/admin/students/[id]` profile detail routes. Database-backed statistics, bounded search/filter/pagination and the existing revocation workflow are available to administrators. The verification review queue remains unchanged.
- Approved students require current verification and complete stored profile data before dashboard and opportunity-feed access. PostgreSQL recalculates completion, and opportunity RLS blocks direct API access by incomplete, expired, revoked or academically stale accounts.
- Added a four-step profile experience, private photo handling, required biography, skills, interests and self-reported LinkedIn, Instagram and GitHub URLs, with optional portfolio and achievements.
- Migration `20261215070000_student_profile_completion.sql` adds three RLS-enabled tables, restricted profile and admin RPCs, and a private photo bucket. It preserves existing account, institution, academic and verification records.
- Mandatory social links may exclude students and should be reconsidered with accessibility and privacy review. Real profile photos and identity-document intake remain disabled outside local development.

**Phase 3.3A validation:** Local reset and lint passed, 157 pgTAP and 26 REST/Storage checks passed, retention integration and 9 Playwright tests passed, and lint/typecheck/webpack build/audit passed. Detailed results are in [TESTING.md](TESTING.md).

### 3.3B — Interest expansion and verification experience (implemented locally)
- Expanded the shared interest taxonomy to 65 active entries in grouped categories and created 20 opportunity-type preferences linked to existing opportunity categories. Custom interests are private user choices. Interests, skills, preferences and verified academic eligibility remain separate.
- Reused the interest selector in onboarding and mandatory profile completion/editing, added Explore Everything, selection counts, search, selected-state chips and clear-all behavior. Database-derived profile completion accepts a valid interest, custom interest or Explore Everything without weakening any other requirement.
- Updated the status page for pending, approved, rejected, expired and revoked states. Pending refresh uses live user-scoped no-store status data and visible-tab polling. Trusted verification decisions create redacted, deduplicated in-app notifications.
- Migration `20261215080000_interests_preferences_and_status_updates.sql` adds five RLS-enabled application tables, safe reference data grants, owner-scoped preference RPC and notification transition trigger. Existing interest IDs and student selections remain stable. No referral schema or rewards code was added.
- Phase 3.3B originally recorded referral rewards as future work. Phase 7.1 now has a locally implemented, isolated-QA-validated feature branch; see the current Phase 7.1 section below. Its shared local migration remains gated on explicit owner authorization.

**Phase 3.3B exit validation:** See [TESTING.md](TESTING.md) for actual local migration, 188 pgTAP, REST/Storage, retention, Playwright, lint/typecheck/build and audit outcomes. No hosted database, production email, real identity document, paid service or public deployment was used.

## Phase 4 — Opportunity Radar and student discovery

### 4A — Opportunity data and lifecycle (implemented locally)
- Extended the existing listing, type, eligibility and moderation model through forward-only migrations. Added subject-interest and skill-tag relations, safe URL rules, searchable content, registration-open time, host metadata and private ranking configuration.
- Current status is derived from publication state and trusted database timestamps. Expired and cancelled listings are excluded without scheduled cleanup.
- Preserved earlier opportunity identifiers and all account data. Added 50 deterministic fictional listings through a loopback-only idempotent importer.

### 4B — Student dashboard and Opportunity Radar (implemented locally)
- Replaced the student placeholder with a personalized dashboard showing ranked recommendations, deadlines, recent and upcoming listings, saved items, verification status and student submission entry.
- Current verification, approved academic snapshot and mandatory profile completion remain required before the dashboard or opportunities can be accessed.

### 4C — Search, filters and details (implemented locally)
- Added bounded database-backed search, URL-persisted filters, paginated results and a protected detail page with IST date display, eligibility explanations, status and deadline countdown.
- Direct URLs and API requests use current server/database authorization. Registration links must be HTTPS and are rechecked at the outbound route.

### 4D — Saved opportunities and external registration (implemented locally)
- Added account-scoped bookmarks with live open, opening-soon, closed, unavailable and cancelled status.
- External registration is clearly distinguished from Zevunio registration. Placeholder `.invalid` links are disabled. The app does not claim a click equals a completed registration and does not process payments.

### 4E — Student submissions and reporting (implemented locally)
- Verified students with complete profiles can submit listings. Every student submission begins in moderation and cannot be edited or self-approved after submission.
- A limited reviewer queue supports row-locked approval or rejection. Students can inspect their own submission history. Reports are accepted with bounded reason codes and duplicate-open reports are constrained. Full report triage and organiser publishing are future work.
- Optional student posters are server-decoded, re-encoded and private. Malware scanning and retryable opportunity-poster orphan cleanup remain unresolved.

### 4F — Security, accessibility and performance validation (validated locally)
- RLS, direct API denial, cross-account checks, reviewed routes, accessibility and responsive student flows were tested with synthetic fixtures.
- The default deterministic ranking weights are deployment-owned configuration in a non-exposed private table. Current weights reward subject-interest, opportunity-type and listed-skill matches, deadline urgency and recency. Eligibility is applied first and uses reviewer-approved academic snapshots.
- Detailed results and remaining checks are recorded in [TESTING.md](TESTING.md), [SECURITY.md](SECURITY.md), [OPPORTUNITY_ENGINE.md](OPPORTUNITY_ENGINE.md), [RECOMMENDATION_ENGINE.md](RECOMMENDATION_ENGINE.md) and [SEARCH_AND_FILTERS.md](SEARCH_AND_FILTERS.md).

Phase 4 is a local implementation milestone. It does not complete organiser publication, full report triage, production privacy review, malware scanning, production upload enablement, hosted scheduling, production deployment or a complete load test.

## Phase 5 — Organiser workspace and publishing (implemented; local QA passed)
- Organisation onboarding and workspace, scoped team invitations, aggregate analytics, six-step opportunity drafting, supported eligibility controls, private local poster upload/preview, reviewer publication queue, revisions, cancellation and archival are implemented.
- The marker-protected local suite passed on 2026-12-21. See [PHASE_5_QA_REPORT.md](PHASE_5_QA_REPORT.md) for commands, results and limits.
- Phase 6 now provides the local report-triage and trust workspace. Production publication still requires privacy/verification operations review, abuse controls, a media-scanning decision and poster retention/orphan cleanup.

## Phase 6 — Moderation and launch readiness
- Local moderation and trust workflows are implemented and validated in the isolated synthetic QA project; details and partials are in [PHASE_6_QA_REPORT.md](PHASE_6_QA_REPORT.md).
- Public launch readiness remains separate: privacy notices, retention/deletion, support, incident response, backups, release controls and operational security review are still required.
- Complete legal/privacy review, under-18 policy, malware scanning decision, upload and account-erasure cleanup, and operational scheduling before real identity documents or profile photos are accepted.

## Phase 8 — Mobile applications
- Flutter Android and iOS client source and the shared-backend contract are implemented. Historical Android checks include six synthetic native scenarios and 13 unit/widget/contract tests; they do not establish current native acceptance. The current hosted Phase 9D acceptance is recorded below and does not replace native device testing. Phase 8.1 remains incomplete, and iOS Simulator/runtime validation remains an open gate.

## Phase 8.2 — Organiser approval alerts and communication (local implementation validated, external delivery disabled)

- The local communication scope reuses the private review outbox, transactional review triggers, account and organisation preferences, Mailpit templates, masked delivery history and reviewer retry controls. Phase 8.2A covers organiser approval communications. Phase 8.2B restored a separate checkout and focused validation. Phase 8.2C adds guarded Brevo email, Telegram private-chat linking and a manual WhatsApp click-to-chat flow.
- Phase 8.2C validation completed against the marker-protected synthetic QA project only. The final focused results were 501/501 pgTAP assertions, 46/46 REST and Storage checks, 3 institution importer checks, 14/14 provider unit tests, 5/5 communication and retry browser tests, passing schema lint with one non-blocking unused-variable warning, passing lint, strict typecheck, webpack build and zero npm audit vulnerabilities. The Supabase CLI's File Provider read limitation is distinct from the direct psql result. See [Phase 8.2 QA report](PHASE_8_2_QA_REPORT.md).
- Migrations through `20261228090000_telegram_preference_upsert_guard.sql` are validated in isolated QA only. No Phase 8.2C migration was applied to shared local database port `54322`. No reset occurred and no owner account was accessed or modified.
- No Brevo account, provider credential, Telegram bot, real recipient delivery or hosted scheduler was configured. Production delivery flags remain off by default. Brevo quota shown by the application is an estimate that excludes other account traffic. The manual WhatsApp action records preparation, not sending or delivery.
- Phase 8.1 remains incomplete because full iOS runtime validation and remaining native student workflows are outstanding. Local Phase 8.2C completion does not imply Phase 9 or public-production readiness.

## Phase 11 — Student networking and communities
- Explore communities, networking and teammate discovery with explicit privacy and safety safeguards.

### Phase 7.1 — Referral System and Z Points (implemented and integrated locally)
- Student-to-student code/link attribution at new Auth signup, server/database-validated qualification, current-account eligibility checks, student and administrator pages, versioned policy, restricted append-oriented ledger, human fraud review, reversal, code disable/rotation and in-app notices are implemented on the Phase 7.1 branch.
- The initial 100-point policy is provisional; points have no cash, transfer or redemption value. Milestones are informational only. Reinstatement, a referral-specific rate limiter, QR codes and production abuse operations are not implemented.
- Migration `20261220000000_referrals_and_z_points.sql` passed fresh isolated QA and a forward upgrade from a separate synthetic 50-migration Phase 7 fixture; it has not been applied to the regular local database. See [PHASE_7_1_QA_REPORT.md](PHASE_7_1_QA_REPORT.md) and the referral design documents.

## Phase 10 — Open Source and Project Collaboration Hub (documented only)

See [OPEN_SOURCE_COLLABORATION.md](OPEN_SOURCE_COLLABORATION.md) for future project publishing, team formation, issue management, secure GitHub integration and verified contribution portfolios. No collaboration schema or product implementation is included in Phase 4.

## Phase 6 — Content moderation, trust and safety management

Phase 6 and Phase 6.1 provide a local reviewer workspace for opportunity moderation, report triage/search/filtering, investigation cases, eligible reviewer assignment, organisation oversight, reversible suspension/withdrawal, account and organisation restrictions, duplicate comparison, appeals and administrator audit review. Duplicate matching and risk indicators inform human review only. Phase 6.1 adds a separately assigned verification-reviewer capability without automatically granting it to moderators. Detailed test status and unclosed integration gates are in [PHASE_6_QA_REPORT.md](PHASE_6_QA_REPORT.md).

The 17-migration Phase 5/6/6.1 chain, five Phase 7 migrations and the Phase 7.1 referral migration were applied forward-only to the regular local database after explicit owner authorization. The current ledger is at `20261220000000` with 51 migrations and no pending migrations. The app is available at `http://127.0.0.1:3000` against local Supabase `http://127.0.0.1:54321`. No shared reset occurred. The earlier isolated regression run passed functional checks including 39 browser tests but timed out on 50,000-row opportunity search; subsequent Phase 4.2/Phase 7 isolated runs completed the 50,000-row benchmark. The 44 organiser-verification and 150 student-verification orphan references remain preserved for separately authorized data-quality review. Phase 7 is locally integrated, but the worker remains QA-only and this does not imply production readiness.

Community guidelines and operations rules remain draft-only in [COMMUNITY_GUIDELINES.md](COMMUNITY_GUIDELINES.md). Retention windows, staffing, appeal targets, escalation and incident response need operational approval. Keep Phase 7 notifications, Phase 7.1 referral requirements, Phase 8 mobile apps, Phase 9 production launch, Phase 10 collaboration and Phase 11 networking in their documented scope.
# Phase 7 — Notifications and reminders

Phase 7 implementation adds a database-backed inbox, preferences, deadline/event jobs, batched eligible new-opportunity alerts, review-queue signals, optional local Mailpit email and digest scheduling. The original clean isolated suite passed 15/15 runner steps, 388 pgTAP assertions, 44 REST/Storage checks, five worker integration checks and 44 Playwright tests. After adding a synthetic approved-orphan security fixture, all five pgTAP files passed 397/397 on both the Phase 6.1 legacy-upgrade fixture and freshly prepared Phase 4 QA fixture. The five Phase 7 migrations are now applied to the shared local database under owner authorization; counts in all 91 pre-existing tables were unchanged and the two new private worker tables are empty. The dedicated notification benchmark records seven samples per operation, with exact results in [PHASE_7_QA_REPORT.md](PHASE_7_QA_REPORT.md). The local worker stays QA-only; production scheduling, email, retention and privacy review remain outstanding.

## Phase 7.1 — Referral System and Z Points

The feature is implemented on `feature/phase-7.1-referrals-and-z-points`, validated in the marker-protected disposable QA project, and integrated into the shared local database with owner authorization on 2026-12-24. Migration `20261220000000_referrals_and_z_points.sql` is migration 51, with no pending migrations. The final isolated pgTAP suite passed 457 assertions, and the local regular app is available on port 3000. Referral codes, attributions and points remain empty until eligible students use the feature. See [PHASE_7_1_QA_REPORT.md](PHASE_7_1_QA_REPORT.md) and the supporting referral documents for actual test results and limitations.

The initial 100 Z Points setting is provisional and configurable. Points currently have no cash value or redemption. Referral abuse operations, an approved reward policy, account-erasure rules and production monitoring remain open requirements.

## Later phases

Preserve the established Phase 8 mobile applications, Phase 9 production readiness, Phase 10 Open Source Collaboration, and Phase 11 student communities and networking requirements. Native push remains future work.

## Phase 8 — Flutter Android and iOS

The Flutter student app in `apps/mobile` shares the existing Supabase backend. Historical native runs include six Android integration scenarios and a focused Mailpit authentication callback scenario. The latest Phase 8.1D continuation added and passed a live web plus authenticated mobile API student journey, and passed targeted shared-backend REST/Storage, notification-provider mock, database, lint, typecheck and build checks. It did not run on Android or iOS. Full iOS Simulator validation remains blocked by missing full Xcode. The existing isolated QA DB was not reset. The full browser suite and complete isolated runner were not rerun because persistent synthetic review/referral state is present. See [PHASE_8_1D_QA_REPORT.md](PHASE_8_1D_QA_REPORT.md) for current results and [PHASE_8_QA_REPORT.md](PHASE_8_QA_REPORT.md) for historical native and performance evidence. Phase 8.1 remains incomplete. Phase 9, production signing, real media intake, production notifications and store release remain out of scope.

### Phase 8.1D — Live student journey and shared backend (focused checks passed)

- A repeatable synthetic referrer and referred-student journey was exercised through the real website, local Mailpit, reviewer/admin workflows and authenticated Supabase API contracts. It covered academic claims, private verification upload/rejection/resubmission/approval, mandatory profile completion, one 100 Z Points award, duplicate reconciliation prevention, fraud reversal and revocation gates.
- Current source SQL inventory is 10 files and 510 pgTAP assertions. REST/Storage passed 46/46, four importer groups passed, review communications emitted 10 passing integration results, focused Playwright passed 2/2, lint/typecheck/webpack build passed and `npm audit` reported zero vulnerabilities. Database lint passed with one warning.
- No migration was created or applied. The disposable database ledger is aligned through `20261228090000`. The full Playwright suite, native-device workflows and iOS runtime remain incomplete. See [the Phase 8.1D report](PHASE_8_1D_QA_REPORT.md).

### Phase 8.1E — Security, accessibility and full regression (incomplete)

The 2026-12-29 source review added same-origin checks to cookie-authenticated student and organisation verification uploads, private no-store handling for additional authenticated routes, and baseline browser security headers. A later source-level correction made empty and malformed Authorization headers distinct from absent headers, preventing cookie fallback. This is a historical checkpoint: workflow #17 later passed hosted database/API/browser QA for the Phase 9D branch, while Phase 8.1 native acceptance and production security/accessibility gates remain open. The earlier notes about unreadable local QA files and unexecuted browser cases describe that source review, not the current hosted result. See the [Phase 8.1E report](PHASE_8_1E_SECURITY_ACCESSIBILITY_REPORT.md).


#### Phase 8.1E hosted QA follow-up

The manual GitHub Actions workflow `.github/workflows/zevunio-qa.yml` has been prepared for independent synthetic web/backend regression on a standard `ubuntu-24.04` runner. It is scoped to `feature/phase-8-flutter-mobile-app`, uses public-data-only mode, verifies loopback Docker binding before startup, has no production secrets or artifact uploads, and excludes the large opportunity performance benchmark.

Historical note: this workflow had not been dispatched at the time of that earlier checkpoint. Hosted migration, SQL, REST/Storage, worker, Playwright and build checks were subsequently accepted by workflow #17 for the Phase 9D commit, documented in the current checkpoint below. This does not close Phase 8.1 native Android/iOS acceptance or public-launch gates.

## Hosted QA follow-up after diagnostic corrections

Runs [52572596909](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52572596909) and [52572645895](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52572645895) were both executed against `b4969703a8d7cf0f6552978a5e39fe93c6907f80`. Both reached the isolated Supabase stack and failed the same four groups: database, REST-001, NOTIFY-004, and Playwright. Docker loopback verification, Supabase initialization, institution search, review communications, academic catalogue, search matrix, type generation, retention, lint, typecheck, build, and dependency audit passed in those runs. Their displayed `17/31, 14 failed` count included database parent and child diagnostic rows, so it was not a count of independent check groups.

A source-confirmed REST setup defect was corrected. The test parsed JSON from `supabase status` while calling the human-readable default. The corrected call requests the documented JSON output and explicitly uses the current project workdir. The application still refuses a hosted link and non-loopback API. The CLI documents the human-readable default and JSON machine output in the [status reference](https://supabase.com/docs/reference/cli/supabase-status).

Diagnostics now retain Playwright failure rows when a report is normalized more than once, keep a failed child-process exit as a failure, separate parent group totals from substage rows, and print an allowlisted summary to the hosted job log. The notification test emits a safe stage marker for worker execution, Mailpit API response, receipt matching, or persisted delivery verification. Database diagnostics distinguish the importer, per-file pgTAP execution, assertion IDs, SQLSTATE, and commands that did not run. The current per-file command is documented by Supabase and each selected test is transaction-rolled back by the CLI. These reporting changes preserve the SQL assertion files and do not alter database access controls.

A lightweight local source test set passed 51 of 51 checks, grouped as 21 diagnostics, 5 request-header, 14 review-communications/provider, and 11 QA-isolation tests. Syntax checks passed for the five changed `.mjs` modules. This did not validate a database, REST/Storage, notification delivery, or browser behavior at that earlier checkpoint. Workflow #17 later closed the recorded Phase 9D hosted defects. Phase 8.1 native acceptance and production readiness remain incomplete.

The next action is one manual run of the existing workflow against the corrected branch head. Do not launch duplicate runs. Review its safe job-log and job-summary details before changing database, notification, or browser behavior.

## Phase 8.1E final hosted acceptance — 2026-12-30

The preceding pending-run note is superseded by workflow [#9](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52667396623) on commit `770b6d44889b10867b2e11d563073bf17256458c`. Full hosted web/backend QA passed 20/20 groups and 60/60 Playwright tests. All 510/510 SQL pgTAP assertions passed; REST/Storage passed 46/46, institution import 3/3, notifications 5/5, review communication 14/14, auth-header 5/5, and QA-isolation 11/11. Hosted web/backend regression is complete for this source commit.

Phase 8.1 mobile acceptance remains open. At this checkpoint, local Flutter analysis and 36 unit/widget/contract tests passed and the Android debug APK built, while authenticated native workflows, web/mobile synchronization, and iOS Simulator/native accessibility tests remained outstanding. The owner later authorized Phase 9D work. Workflow #17 is web/backend hosted evidence and does not satisfy these native or production launch gates. Phase 10 collaboration and Phase 11 communities remain deferred.


## Current hosted acceptance checkpoint

The full isolated hosted workflow [#17](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53072730755) passed against `feature/phase-9d-campus-ambassador` at `a4b81ed89dd675bfba33d53030953d17fc6fa7be`: 21/21 groups, 771/771 pgTAP assertions, 67/67 browser tests, 129/129 Phase 9D foundation assertions, 56/56 recognition assertions, 37/37 privacy assertions, 46/46 REST/Storage checks and 5/5 notification tests. Database lint, strict TypeScript, production build and dependency audit passed. Hosted Phase 9D database/API/browser acceptance is complete for this commit. Native, privacy, production-security and operational gates remain open; no features or production providers were activated.

## Phase 9A–9C — Production readiness and launch preparation (source preparation in progress)

The 2026-12-31 source checkpoint adds a web and Flutter privacy center, authenticated data-access/deletion request intake, administrator review status, public account-deletion instructions, legal-information drafts, a fail-closed production configuration validator and operational/release checklists. A request does not erase an account. There is no data export, complete deletion executor, backup tombstone replay, completion notice, legal contact or store-compliant deletion acceptance. Adult-only policy and all production media/provider/ambassador gates remain unchanged.

The current source inventory is 71 migrations, 14 SQL test files and 771 pgTAP assertions. Workflow #17 executed and passed that full SQL inventory and the current Phase 9D browser/API chain. Phase 8.1 Android/iOS runtime, production privacy/security and launch operations remain separate open gates. See [PHASE_9_PRODUCTION_CONTINUATION_CHECKLIST.md](PHASE_9_PRODUCTION_CONTINUATION_CHECKLIST.md) and [RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md).

## Phase 9D — Campus Ambassador and campus growth foundation (hosted QA accepted; activation gated)

The Campus Ambassador programme is an optional growth module. It must not delay the initial website or Android release while Phase 8 native acceptance and production readiness remain separate gates. Hosted Android emulator troubleshooting is deferred by owner direction. Future device acceptance should use an authorized physical Android device and synthetic backend. iOS acceptance remains incomplete.

### 9D.1 — Programme foundations (hosted QA passed)

- Added a forward-only private-schema foundation for programme definitions, cohorts, versioned terms/conduct policies, canonical verified-campus capacity, applications, immutable review history and scoped memberships.
- Added public landing, verified-student application/status, administrator setup/review, lifecycle, campus-capacity and membership controls. Draft text is persisted before submission and the exact submitted text is reviewed.
- Eligibility derives from current Auth/account state, student role, current approved verification, reviewer-approved canonical institution and academic snapshots, the provisional adult-pilot acknowledgement, and account/student restrictions. Campus is never selected from a browser claim.
- Intake defaults to disabled in a private feature flag. No public or administrator-facing RPC enables it. Decision operations are row-locked, capacity-aware, audited and notification-deduplicated. Selection creates only programme-scoped training-pending membership.
- Workflow #17 applied the complete current migration chain in isolated hosted QA and passed all 129 Phase 9D foundation assertions. Applications remain disabled until separate policy and pilot authorization.

See [PHASE_9D_CONTINUATION_CHECKLIST.md](PHASE_9D_CONTINUATION_CHECKLIST.md) for evidence, native acceptance gaps and next steps. Hosted acceptance does not authorize recruitment or flag activation.

### 9D.2 — ambassador workspace source implementation

Source includes student training and knowledge checks, administrator training review, a membership-gated ambassador dashboard, campaign discovery, admin campaign/task/resource controls, task drafts/submission/review history, in-app event notifications and a notification preference. The current migration/API/browser scope passed in workflow #17. Applications, campaigns and tasks remain disabled by default. Administrator controls currently require the platform administrator role; delegated programme-staff permissions remain a pre-pilot blocker. Deadline reminder scheduling and programme announcements are also pending.

### 9D.3 — Growth, attribution and Campus Impact Score (hosted QA passed; activation gated)

Source adds private opaque ambassador/campaign tracking links, aggregate daily landing-request counts, single-level association to the existing Phase 7.1 referral row, local QR images, student and administrator growth pages, referral-status and campaign/date filters, suppression-aware aggregate export, and a separate versioned Campus Impact Score ledger with idempotent awards and compensating reversals. Workflow #17 accepted the full hosted chain, including the relevant database/API/browser tests. Tracking and score flags remain false by default. This is not a second referral system and does not award duplicate Z Points. See [CAMPUS_AMBASSADOR_ARCHITECTURE.md](CAMPUS_AMBASSADOR_ARCHITECTURE.md) and [PHASE_9D_CONTINUATION_CHECKLIST.md](PHASE_9D_CONTINUATION_CHECKLIST.md).

### 9D.4 — Recognition and partnerships (hosted QA passed; public use gated)

Source adds versioned achievement definitions and award history, reviewed completion requests, honorary certificate policy/request/review/revocation and owner-scoped PDF downloads with a private qualifying-evidence snapshot, opt-in alias leaderboards with five-member suppression, private resource provenance/rights and campaign-scoped reads, and a private partnership proposal/review/authorization lifecycle. Workflow #17 passed all 56 recognition assertions and the complete hosted browser suite. New gates remain default-off, and an ordinary application role cannot change them. No real credential, leaderboard, resource distribution, recruitment, external communication or partnership claim is authorized. Public certificate lookup still requires trusted ingress IP normalization, and PDF QR embedding is deferred because token plaintext is not retained. See [CAMPUS_AMBASSADOR_RECOGNITION.md](CAMPUS_AMBASSADOR_RECOGNITION.md) and [PHASE_9D_CONTINUATION_CHECKLIST.md](PHASE_9D_CONTINUATION_CHECKLIST.md).

### 9D.5 — Flutter ambassador integration (hosted backend passed; native acceptance pending)

Flutter source now integrates ambassador applications and membership status, training, campaigns, tasks and review state, growth tracking links and local QR, suppressed aggregate metrics, Impact Score, achievements, certificates and appeals, leaderboard consent, approved resources and partnership proposals. A public invite deep link resolves before signup through the existing anonymous RPC grant, then passes untrusted referral and tracking hints to the existing Auth trigger. A bearer-only mobile certificate route uses the owner-scoped RPC and no-store responses. No administrator review screen or database migration was added to mobile.

Workflow #17 passed the hosted database/API/browser scope, but did not run Flutter on Android or iOS. Native application installation, callbacks, image-picker/upload, account switching, persisted web/mobile synchronization, TalkBack/VoiceOver and native performance remain unverified. Existing programme and growth feature gates remain disabled until separately authorized. Do not treat hosted web results as approval to recruit ambassadors, distribute resources, publish partnerships, issue public credentials, or activate tracking. See [the Phase 9D continuation checklist](PHASE_9D_CONTINUATION_CHECKLIST.md) for exact open items.

### 9D.6 — Security, privacy and mobile acceptance (planned)

Complete consolidated database, API, browser, Android and iOS security/accessibility testing, account erasure, retention, incident response and production operations review.

### 9D.7 — Controlled pilot preparation (planned)

Prepare a limited, explicitly approved pilot only after programme-scoped staff permissions, terms, support, appeals, privacy and operational requirements pass. All feature flags stay disabled before specific owner approval.

Do not collect private classmate information, create incentivized ratings, or enable live recruitment before documented gates pass. Phase 10 and Phase 11 remain deferred.


## Master launch checkpoint — workflow #19 and synthetic privacy work

Workflow [#19](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53099311706) passed the complete hosted synthetic web/backend inventory at `eaf1578e5d2bd6d69c5fde054e39fde66c0c676a` (21/21 groups, 771/771 SQL diagnostics, 67/67 browser, 46/46 REST/Storage, 5/5 notification checks, lint, migration validation, strict TypeScript, production build and audit). Newer source changes require a later full run; the accepted result is not transferred to later commits.

The owner has selected website and Android as the first release targets, hosted Android emulators, free-first resources, Jade preservation, and synthetic-only implementation defaults. iOS is a later milestone. The support email remains undecided. No legal or public-launch approval was given.

Synthetic-only server lifecycle contracts now cover personal export, resumable erasure, quarantine scanning and recovery verification. Their persistence, routes, private Storage integration, scanner operations and restore adapters remain absent. Production gates stay disabled. See [PRODUCTION_DATA_INVENTORY_AND_ERASURE.md](PRODUCTION_DATA_INVENTORY_AND_ERASURE.md) and [RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md). Optional collaboration/community features remain deferred while launch blockers are addressed.

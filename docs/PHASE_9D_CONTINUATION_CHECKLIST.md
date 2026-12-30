# Phase 9D Campus Ambassador continuation checklist

This checklist is the resume point for the Phase 9D worktree. It is based on the verified Phase 8 checkpoint `f6b2fb1c5ee97fbee68a568cdf784215f7cbc96b`. No Phase 8 branch, Desktop checkout, database, QA project, or account was changed by this work.

## Current checkpoint

- Branch: `feature/phase-9d-campus-ambassador`
- Base: `feature/phase-8-flutter-mobile-app` at `f6b2fb1c5ee97fbee68a568cdf784215f7cbc96b`
- Current state: Phase 9D.1 foundation is implemented in source, pending isolated database and browser validation.
- Migration: `20261230000000_campus_ambassador_programme_foundation.sql`
- pgTAP file: `supabase/tests/database/phase_9d_campus_ambassador_test.sql` (54 planned assertions, not executed)
- Real application intake: disabled by the private feature flag. No public API grants direct access to that flag.
- Git commit: a local Phase 9D.1 checkpoint commit is planned after source review.
- Remote branch: not published. Do not push this unvalidated migration until its SQL and authorization tests pass in the authorized marker-verified disposable environment.

## Phase 9D.1 — Programme foundations

| Work item | Status | Relevant files | Validation and blockers |
| --- | --- | --- | --- |
| Forward-only programme, cohort, policy, campus capacity, application, history and membership schema | Implemented but untested | `supabase/migrations/20261230000000_campus_ambassador_programme_foundation.sql` | Not applied or linted. Requires the independent marker-verified QA database. No shared or regular database was contacted. |
| RLS, revoked direct table grants, private eligibility checks and narrow RPC grants | Implemented but untested | Migration above; `supabase/tests/database/phase_9d_campus_ambassador_test.sql` | 54 rollback-only assertions are authored but unrun. Verify function signatures, grants, owner bypass behavior and all migration SQL in isolated QA. |
| Global server-enforced application flag defaults off | Implemented but untested | Migration; admin configuration panel in `src/app/(protected)/admin/ambassadors/page.tsx` | No student or administrator API can enable intake. Enabling requires a separately reviewed owner operation and production readiness approval. |
| Eligibility from current student role, approved/unexpired verification, reviewer-approved campus and academic fields, adult-pilot acknowledgement and restrictions | Implemented but untested | `private.campus_ambassador_student_eligible` in migration | Requires database tests for expired/revoked verification, restrictions, stale academics, forged campus values and non-student roles. |
| Public programme landing and verified-campus application workspace | Implemented but untested | `src/app/ambassadors/page.tsx`; `src/app/(protected)/ambassadors/apply/page.tsx`; `src/features/ambassadors/server/data.ts`; `src/features/ambassadors/actions.ts` | ESLint, strict TypeScript and webpack production build pass after current changes. Browser and authenticated API validation remain blocked until isolated environment is available. |
| Draft, submit, status, feedback and withdrawal workflows | Implemented but untested | Application actions and page; migration RPCs | Draft save and submit use current form text. Database checks require three responses of at least 50 characters and acceptance of latest immutable terms/conduct versions. Test duplicate applications, stale policy IDs and resubmission. |
| Administrator programme/cohort setup, edit, policy versioning, campus capacities, queue, decisions and scoped membership management | Implemented but untested | `src/app/(protected)/admin/ambassadors/page.tsx`; `src/features/ambassadors/actions.ts`; admin RPCs in migration | Validate all role, self-review, stale decision, capacity concurrency and audit cases in isolated QA. Application and membership lists are bounded and paginated. |
| Capacity-safe selection and one scoped training-pending membership | Implemented but untested | `public.admin_review_campus_ambassador_application` in migration | Application and cohort rows are locked. Campus row is also locked before global/campus capacity counts. Verify concurrent reviewers and capacity boundaries. |
| Training, activation, suspension, withdrawal, expiry and revocation | Implemented but untested | Membership RPCs in migration; student membership display and admin controls | Activation rechecks current student eligibility, programme/cohort dates and training. Prove no global role or verification privilege is created. |
| Decision notifications and audit history | Implemented but untested | Migration notification inserts; application history and `public.audit_logs` | Notifications use unique source event keys and exclude internal notes. Verify retry behavior, applicant-visible feedback isolation and audit payloads. |
| Source-level code quality | Validated | Ambassador TypeScript/route source | `npm run lint` passed with zero errors and one pre-existing warning in `scripts/test-supabase-rest.mjs`; `npm run typecheck`, `npm run build` and `git diff --check` passed. `npm audit` could not reach `registry.npmjs.org` (`ENOTFOUND`), so no current audit result is claimed. |

## Required Phase 9D.1 isolated validation

1. Confirm a dedicated QA project and independent marker for this branch. Do not repoint this branch at regular DB port `54322` or reset any preserved QA project.
2. Apply the full migration chain to that disposable database only. Run database lint and all existing pgTAP, REST/Storage, retention, importer, and application checks without removing assertions.
3. Run the new 54-assertion pgTAP file and add adversarial cases for forged affiliation, role escalation, current eligibility, policy acceptance, self-review, stale/concurrent decisions, global and per-campus capacity, membership activation, and notification deduplication.
4. Run Playwright coverage for anonymous/public visibility, unverified and verified students, intake disabled, draft persistence, submission, duplicate prevention, applicant feedback privacy, administrator creation/edit/review, pagination, membership lifecycle, role isolation and mobile layout.
5. Review the migration and source diff for data preservation, direct grants, search paths, stable locks and no owner-account data. A local checkpoint commit may preserve the implementation, but do not publish it before isolated database/security acceptance.

## Phase 9D.2–9D.7

The earlier comprehensive Phase 9D prompt was not present in the accessible checkpoint materials. The current user request names the following later modules. Their detailed acceptance criteria must be recovered before implementation. Do not start a dependent module merely to fill screens or tables.

| Module | Status | Dependencies | Exact next work |
| --- | --- | --- | --- |
| 9D.2 Ambassador dashboard, training, campaigns, tasks and evidence review | Pending | 9D.1 schema and isolated validation; original detailed spec | Recover the original requirements, define training/campaign/task states and evidence privacy, then design restricted RPCs and RLS tests. |
| 9D.3 Referral integration, campaign links, QR codes, aggregate analytics and Campus Impact Score | Pending | 9D.2 campaigns and measurement model | Reuse the existing referral system and Z Points ledger. Do not duplicate them or use personal-level analytics. |
| 9D.4 Recognition, certificates, approved resources, leaderboards and partnership proposals | Pending | 9D.2 training and 9D.3 trusted activity evidence | Define eligibility, privacy, resource approval and anti-gaming policy before implementation. |
| 9D.5 Flutter integration and shared web/mobile state | Deferred | Stable 9D API and native test backend | Wait for physical Android testing with synthetic backend. Hosted emulator troubleshooting stays deferred. Do not claim iOS validation. |
| 9D.6 Security, privacy and full regression | Pending | 9D.1–9D.5 scope settled | Run complete isolated DB/API/browser/mobile regression, threat review, privacy and accessibility checks. |
| 9D.7 Controlled pilot preparation | Blocked | 9D.6 pass and privacy/legal/operations approval | Keep real applications disabled until the owner approves readiness and operating controls. |

## Independent release blockers

Campus Ambassador work is optional growth functionality and must not hold the initial website or Android release hostage. Keep the website/Android release gates in `docs/RELEASE_READINESS.md` separate. In particular, hosted Android emulator acceptance was explicitly deferred. Do not dispatch more hosted emulator jobs. Plan later physical-device testing using synthetic accounts and a separately authorized synthetic backend. iOS native acceptance is also incomplete.

Existing mandatory production blockers remain privacy/legal and age policy, account deletion, verification-document scanning/retention/backup handling, production hosting and secrets, migration/restore operations, monitoring/incident response, accessibility review, Android signing/store distribution and iOS build/runtime acceptance. No production provider, paid service, database reset or deployment is authorized by this checklist.

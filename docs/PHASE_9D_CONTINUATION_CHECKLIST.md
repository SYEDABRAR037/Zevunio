# Phase 9D Campus Ambassador continuation checklist

## Consolidated QA root-cause correction checkpoint

The owner-provided full hosted run [#52979485122](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52979485122) completed 18/21 check groups. It reported 690 SQL assertions passed, one failed and 60 not executed; REST/Storage 46/46; notifications 5/5; and Playwright 65/67. Those results belong to the prior hosted commit. This correction cycle did not reset or contact a database, start Docker, run browser integration, or dispatch a workflow.

Source corrections now include 71 ordered migrations and 14 SQL test files with 771 planned assertions. The effective completion request uses a qualified `RETURNING` target and explicit UUID variable. Completion and certificate-appeal resubmission preserve reviewer history and clear prior feedback. Null completion/appeal decisions are rejected explicitly. The public tracking resolver uses distinct aliases while retaining active member/campaign checks, expiry, aggregate counters and its rolling per-minute limit. The anonymous RPC assertion uses exact function signatures. Privacy and referral SQL tests reset role only for privileged fixture inspection and restore authenticated identities/claims before subsequent user-facing RPC calls. Authenticated direct access to private ambassador data and the referral ledger remains denied.

The administrator recognition timeout root cause was the exact safe-return-path allowlist omitting the recognition route. The route still calls `requireAdministrator`, and all three administrator RPC loaders retain Zod response validation. The heading assertion now matches the rendered “Collaboration proposals” title. A stateless regression verifies the allowlist while retaining those authorization boundaries. Static inspection found the current configuration, recognition-queue and completion-queue response shapes align with their Zod schemas; live server-side execution remains unverified.

Previous source-check results remain historical. In the final pre-dispatch correction cycle, `npm run test:qa-diagnostics` passed **39/39**, `npm run test:qa-isolation` passed **11/11**, `npm run test:campus-ambassador-growth` passed **10/10** with the temporary exact-lockfile `qrcode@1.5.4` resolver, `npm run test:campus-ambassador-recognition` passed **13/13**, and `npm run test:production-privacy` passed **3/3**. Total targeted stateless Node tests passed: **76/76**. ESLint passed with zero errors and two existing warnings. Strict TypeScript and the webpack production build passed using temporary source-local links to the exact lockfile-pinned QR package and type definitions. The links were removed by a cleanup trap. Build output included a Tailwind content-glob warning while that temporary link was under `src`. npm audit was not rerun in this correction cycle; no dependency files changed.

The SQL fixtures each have one plan, one `finish()`, and rollback handling. The source mapper confirms **771 planned assertions across 14 files**. The Phase 9D foundation test now plans 129. Four assertions cover the disabled leaderboard response, opt-in and enabled privacy-suppressed response, and complete referral eligibility. Its rate-limit test uses 125 sequential anonymous RPC calls in one SQL statement, expecting 120 accepted, five rejected and matching persisted counters without changing the production limit. The referral administrator action consumes a fixture-owner-selected UUID through a temporary test table, and private referral/ledger reads occur after `RESET ROLE`. These source checks do not execute SQL. No authorized disposable PostgreSQL environment was available, so database lint, pgTAP runtime, REST/Storage, notification, and browser acceptance remain unverified. No workflow was dispatched.

**Remaining acceptance gap:** the 771 SQL assertions, database lint, REST/Storage, notification, and 9D browser checks require one owner-dispatched, marker-verified full hosted run. The current local isolated QA marker and service ports are unavailable. Do not use the owner database or infer hosted success from source tests.

The owner should dispatch one manual full hosted acceptance after reviewing the pushed commit. No workflow was dispatched during this source-correction cycle. The earlier task instructions explicitly prohibit automatic workflow dispatch here.

## Latest continuation checkpoint — Phase 9D.5 mobile source integration

The product owner authorized the Flutter integration source changes before one consolidated hosted acceptance run. This update does not apply migrations, use databases or start services. All programme, growth, recognition and public-credential gates remain in their existing fail-closed state.

- Branch: `feature/phase-9d-campus-ambassador`, starting at `13bcd428112ba3ac747d4fa66a88490b01ac81cf`.
- Mobile source adds a membership-scoped Campus Ambassador workspace for applications, training, campaigns, tasks and review state, growth links and locally generated QR, suppressed aggregate metrics, recognition and certificates, appeals, leaderboard consent, approved resources and private partnership proposals. Authenticated RPCs use the signed-in user client and verify that the account did not change while a request was in flight.
- Mobile tracking links open through `/g/:code`. Public resolution supports an unchanged anonymous session, validates same-app destinations, and fails closed if auth state changes during resolution. Student signup receives validated referral and ambassador hints. The server trigger remains authoritative for attribution.
- A bearer-only mobile certificate endpoint validates the token with Supabase Auth and retrieves the owner-scoped certificate RPC using the public client. Responses are private/no-store. RPC and transport failures return service-unavailable responses, while absent or non-owned certificates return not-found. No service-role key is used.
- The browser tracking endpoint distinguishes malformed, expired, and unavailable cases with no-store 404/503 responses, honors validated internal destinations, and scopes short-lived HTTP-only attribution cookies to signup.
- No database migration was added. The source inventory remains **68 migrations, 13 SQL files and 714 planned pgTAP assertions**. These are not execution results.
- Validation actually completed: Flutter analyzer clean; Flutter unit/widget suite **49/49**; growth source suite **10/10**; recognition source suite **12/12**; QA diagnostics **32/32**; QA isolation **11/11**; ESLint passed with zero errors and one existing warning at `scripts/test-supabase-rest.mjs:585`; focused TypeScript checking of changed web routes and signup modules passed; `npm audit --audit-level=low` reported **0 vulnerabilities** for the unchanged JavaScript lockfile; final `git diff --check` passed. Full root typecheck was attempted twice and stopped from Node heap exhaustion at 4 GiB and 6 GiB without TypeScript diagnostics. The production build was not run because full typecheck did not complete. The new Dart dependency has not received a CVE database scan.
- Not run: DB lint, pgTAP, REST/Storage, notification worker, authenticated Playwright, hosted QA, Android emulator/device, iOS Simulator, or cross-platform persisted-state synchronization. No local service or QA environment was started. Native and hosted acceptance remain open.
- `qr_flutter` 4.1.0 is the only new mobile dependency, with transitive `qr` 3.0.3. Both package source licenses in the resolved local cache contain BSD 3-Clause terms; the pub lockfile includes the registry SHA-256 values. The existing web QR package remains unchanged. No APK or simulator artifact was built. A Dart/native CVE scanner was unavailable, so the license check is not a vulnerability scan.
- Focused source checks found and corrected two route issues: the public mobile invitation had used an authenticated-only repository helper, and the web tracking endpoint did not distinguish unavailable service responses from invalid links. Regression tests preserve the status distinction and anonymous account-switch guard.

| Phase 9D.5 item | Source status | Runtime status / next action |
| --- | --- | --- |
| Student application, programme and membership states | Mobile workspace uses existing scoped RPCs and presents programme/application states | Live role, verification, account-isolation and membership transitions need hosted and device validation. |
| Training and progress | Current training state and completion actions are represented | Completion persistence and eligibility effects need hosted SQL/API validation. |
| Campaigns, tasks and reviewer outcomes | Campaign/task lists, assignment state and review results are represented | Revision conflicts, reviewer transitions and assignment authorization need hosted/browser validation. |
| Tracking links, referral hints and local QR | Public invite resolver, signup handoff, local QR preview and share entry points are implemented | Persisted attribution, deep-link cold/warm behavior and native sharing need browser/Android testing. Auth-side attribution remains authoritative. |
| Impact Score and Z Points | UI reads server aggregates and suppresses unavailable values | Reconciliation, consent, revocation and ledger agreement need hosted stateful validation. |
| Achievements, certificates and appeals | Recognition views and bearer-only certificate PDF route are implemented | Ownership, revocation, appeal lifecycle, PDF bytes and native share sheet need hosted/device tests. |
| Leaderboard consent | Consent state is presented through existing database-backed operations | Opt-in/withdrawal persistence, privacy suppression and account isolation need hosted validation. |
| Campaign resources and partnership proposals | Approved-resource list and private proposal workflow are represented | Resource scope, proposal transitions and notifications need hosted/browser validation. |
| Notifications and profile entry points | Ambassador destination is allowed by notification routing and linked from profile | Safe destination navigation and cross-platform persisted state need authenticated browser/device checks. |
| Database and browser acceptance | No schema changes or new migrations | Run one consolidated marker-verified hosted workflow after source review and branch push. |
| Android and iOS acceptance | Flutter widgets and source integration exist; no native runtime was used | Android invite, sharing, account-switch and persisted-state journey remains open. iOS remains blocked by full Xcode/Simulator availability. |
| Accessibility and layout | Controls have labels and responsive Flutter layouts are authored | Rendered accessibility, text scaling, TalkBack, VoiceOver and device screenshots remain untested. |
| Full root static validation | Lint and current npm audit passed; focused web TypeScript check passed | Full TypeScript checking OOMed twice. Root production build was not run. Resolve tool memory constraints before claiming full static validation. |

### Requested Phase 9D.5 item checklist

`Source` means implemented or represented in the current source tree. It does not mean the workflow passed against a device or persisted backend state.

| Item | Status |
| --- | --- |
| Existing Flutter architecture reviewed | Source |
| Ambassador navigation from student profile without adding a bottom-navigation item | Source |
| Programme discovery, cohort/eligibility/benefit/responsibility dates, application drafts, submit/status/feedback/revision/withdrawal controls | Source; intake remains server-gated and no application was submitted in this continuation |
| Membership programme, cohort, institution, status, dates, training state, restrictions and reviewer-controlled activation | Source |
| Training modules, knowledge checks, progress, review result and requested changes | Source; persistence not runtime-tested |
| Dashboard membership, institution, training, campaign, task, referral, score and recognition summaries | Source; live values not verified here |
| Campaign scope, dates, instructions, resources and associated tasks | Source |
| Task detail, revision-bound draft and submission, public URL/text/aggregate attendance/collaboration fields and review history | Source; no evidence upload is present |
| Personal/campaign tracking links, copy/share, expiry display and owner-authorized revocation | Source |
| Local QR preview and PNG share with accessible link text | Source and widget-tested; native share sheet not run |
| Development invite scheme and public invite resolver; production App/Universal Link verification | Development source only; device test and domain association pending |
| Growth analytics, filters, referrals and conversion metrics | Source; persisted aggregate semantics not runtime-tested |
| Impact Score, award history and separate Z Points balance | Source; no client score/reward writes |
| Achievements and recognition history | Source; no client awards |
| Certificate list, request/appeal status and owner-scoped authenticated PDF retrieval | Source; no certificate request, fetch or share run against a backend |
| Leaderboard scopes, alias consent and withdrawal | Source; privacy threshold and persisted consent require hosted validation |
| Approved marketing resources and rights/expiry display | Source; no resource distribution performed |
| Private partnership proposal drafts, submit/revise/status/feedback/withdraw | Source; no public partnership claim or external outreach |
| Ambassador notification destinations | Source route allowlist; notification persistence and sync untested |
| Bearer API ownership, no-store response, bounded PDF stream and current-token validation | Source and regression covered; API authorization not run against a database |
| Web/mobile authoritative state and account-switch protection | Account-scoped request guards exist; cross-platform persisted synchronization not tested |
| Accessibility labels, text fallback and responsive source layout | Source checks; rendered device, TalkBack and VoiceOver checks pending |
| Flutter formatting and analysis | Passed; analyzer reports no issues |
| Flutter unit/widget/contract tests | Passed 49/49 |
| Growth, recognition, QA diagnostics and isolation source suites | Passed 10/10, 12/12, 32/32 and 11/11 |
| Root ESLint | Passed with zero errors and one existing warning |
| Focused TypeScript for changed web modules | Passed |
| Full root TypeScript and webpack build | Typecheck blocked by heap exhaustion; build not run. The npm audit separately passed as recorded above. |
| Android APK build, emulator and device acceptance | Not run. A temporary-output build request was rejected by automatic review for this source-only checkpoint. |
| iOS build, Simulator, device and VoiceOver acceptance | Not run; full Xcode/Simulator unavailable |
| Docs, migration inventory and source diff review | Updated; no migration added; final `git diff --check` passed |
| Commit and remote branch verification | Pending |

### Source acceptance disposition

The mobile source integration is ready for source review, not Phase 9D.5 acceptance. Source suites validate selected parsing, route, isolation, widget and contract behaviors. They do not prove training/task writes, campaign access, referral attribution, certificate download, account switching, native share behavior or persisted web/mobile synchronization. The full root typecheck did not complete due to repeatable Node heap exhaustion at both configured heap sizes. No consolidated hosted workflow was dispatched.

## Previous continuation checkpoint — Phase 9D.4 source implementation

The product owner has authorized dependency-ready Phase 9D.5 source implementation before the consolidated hosted acceptance run. Preserve all Phase 9D.4 behavior, keep stateful/native acceptance pending, and do not dispatch intermediate hosted workflows.

This checkpoint supersedes the older Phase 9D.3 resume notes below. It records source and stateless validation only. No database, Docker, hosted workflow, real account, live recruitment, or production provider was used.

- Branch: `feature/phase-9d-campus-ambassador`, based on `392e0ae45f320648087139015d018565e2f7175d`.
- Source inventory: **68 migrations, 13 SQL files, 714 planned pgTAP assertions**. The Phase 9D.4 SQL file contains 56 rollback-only assertions. Counts are authored, not executed.
- New migration: `20261230050000_campus_ambassador_recognition.sql`.
- New student routes: `/ambassadors/achievements`, `/ambassadors/certificates`, `/ambassadors/leaderboard`, `/ambassadors/resources`, and `/ambassadors/partnerships`.
- New administrator route: `/admin/ambassadors/recognition`. It includes policy definitions/version creation, certificate/completion/appeal/proposal queues, resource approval, manual reviewed awards, revocation/correction, leaderboard consent moderation, and written-authorization records. Gate status is read-only to application roles.
- New public route: `/credentials/verify/[token]`; it is default-off, server-mediated, no-index, uses hashed random tokens, and returns minimal status. Trusted ingress must overwrite `x-real-ip`; otherwise the route fails closed. PDF verification QR is deferred because reusable plaintext tokens are not retained.
- Source checks actually run: recognition tests **11/11**, QA diagnostics **32/32**, QA isolation **11/11**, and the existing growth suite **10/10**. The growth, strict typecheck and webpack build used the exact lockfile-pinned `qrcode@1.5.4` and `@types/qrcode@1.5.6` packages from isolated temporary storage through a scoped worktree-local overlay. The overlay was removed after validation; shared `node_modules` and the lockfile were unchanged.
- Lint passed with zero errors and one pre-existing warning at `scripts/test-supabase-rest.mjs:585`. Strict TypeScript and the webpack production build passed. Build output included an existing Tailwind content-pattern performance warning for `./src/**/*.ts`; compilation, type checks, and route generation succeeded. Offline lockfile audit reported zero vulnerabilities, and `git diff --check` passed.
- Not run: database lint, pgTAP, REST/Storage, notification integration, authenticated Playwright, full QA runner, or hosted workflow. The 56 new assertions and three browser scenarios remain authored only.
- All new gates default false. Ordinary API roles have no feature-gate setter execute privilege. No real certificate, public ranking, resource, recruitment, partnership, external message, or launch activity occurred.
- Exact next acceptance checkpoint: after source validation and commit/push, owner-dispatch one full marker-verified hosted QA run for all 68 migrations and 714 assertions. The product owner authorized Phase 9D.5 source implementation before consolidated hosted acceptance. Keep 9D.5 source-only, preserve all gates, and record database/browser/native acceptance as pending.

| Phase 9D.4 work item | Source status | Runtime status / next action |
| --- | --- | --- |
| Achievement definitions, evidence rules, idempotent awards and revocation history | Implemented; 8 initial synthetic definitions; no Z Points writes | 56 new pgTAP assertions are authored, not executed. Validate evidence and concurrency in hosted QA. |
| Completion request, review, policy version and completion notification | Implemented using current approved membership/training/task evidence | Hosted lifecycle and retry tests pending. |
| Certificate request, issuance/revocation/superseding, appeals and private PDF | Implemented with default-off issuance, owner-scoped RPC/PDF response and honorary disclaimer | Hosted ownership/cross-account/revocation tests pending. PDF QR is deferred. |
| Public credential validation | Implemented behind a default-off gate with random 256-bit token, digest storage, no-index response and private 20-per-5-minute rate table | Hosted disabled/invalid/revoked tests pending. Trusted proxy normalization and public activation remain blockers. |
| Leaderboard consent, alias, score/rank, badges, five-member suppression and withdrawal | Implemented with reversed awards excluded and immediate read suppression | Hosted thresholds, consent withdrawal, restricted-member and alias-privacy tests pending. |
| Marketing resources and partnership proposals | Implemented with provenance/rights, effective/expiry dates, campaign campus scope, private history, review and separate written authorization | No asset or permission was reviewed. Hosted authorization/lifecycle tests pending. |
| Student/admin recognition workspaces and deduplicated in-app notices | Implemented; administrator review is bounded and current-role checked | Three Playwright scenarios are authored only. No browser execution occurred. |
| Default-off safeguards and privilege boundaries | Implemented; feature state is read-only to app roles and setter RPC is not executable by API roles | Confirm grants and anonymous/student/admin behavior in hosted SQL/API tests. |
| Stateless validation | Recognition 11/11, QA diagnostics 32/32, QA isolation 11/11, growth 10/10, strict typecheck, production build, lint, offline lockfile audit and diff check passed | Exact locked QR packages were supplied through an isolated temporary overlay because the linked dependency tree was incomplete. Shared dependencies and lockfile were unchanged. The build emitted one existing Tailwind content-pattern warning. |
| Stateful acceptance and remote verification | Pending | Run one full owner-dispatched hosted workflow after commit/push. |

## Latest continuation checkpoint — Phase 9D.3 source implementation

This checkpoint supersedes older “Phase 9D.3 pending” notes below. It records authored source and stateless checks only. No local database, Docker service, shared environment, workflow, real student account, or live recruitment was used.

- Branch `feature/phase-9d-campus-ambassador`, baseline `ab9f8874552af9c033aa8f7c8e038a9797595473`.
- Source inventory is **67 migrations**, **12 SQL files**, and **658 planned pgTAP assertions**. `phase_9d_campus_ambassador_test.sql` plans 109 assertions. The existing 510 assertions and 39 workspace assertions remain in the inventory. These are planned source counts, not executed assertions.
- Phase 9D.3 source now includes the task-history SQL correction, private tracking/attribution and Impact Score tables, default-off tracking/scoring gates, referral trigger integration, opaque share routes, local QR rendering, student and administrator growth pages, aggregate CSV export, owner link revocation, filtered reporting, and rollback-only security/regression tests.
- Tracking and Impact Score flags remain false by default. No UI or routine API enables them. Ambassador intake, campaign activation, recruitment, referral rewards, and production tracking were not enabled.
- New files include migrations `20261230030000_campus_ambassador_task_history_fix.sql` and `20261230040000_campus_ambassador_growth.sql`, `/g/[code]`, `/ambassadors/growth`, `/ambassadors/impact`, `/admin/ambassadors/growth`, its aggregate export route, server actions/data access, QR/share/chart components, and `tests/e2e/phase9d3-growth.spec.ts`.
- Authored runtime coverage includes 109 foundation/growth pgTAP assertions and one focused malformed-link browser test. No migration, SQL assertion, API/Storage check, authenticated browser flow, or hosted workflow for this new source has run.
- Source-only checks completed in this continuation: QA diagnostics 32/32, QA isolation 11/11, growth/QR unit 10/10, ESLint 0 errors (one pre-existing unused-variable warning at `scripts/test-supabase-rest.mjs:585`), strict TypeScript passed, webpack production build passed, and `git diff --check` passed. The source inventory was independently recounted as 67 migrations, 12 SQL files, 658 planned assertions. The unchanged lockfile had a prior package-lock audit result of zero vulnerabilities. QR packages and their type definitions were linked temporarily from `/private/tmp` for typecheck/build and removed afterward; the shared `node_modules` tree was not modified. Gitleaks was not available, so a high-confidence credential-pattern scan covered 33 changed/untracked files and found no matches.
- Next required acceptance checkpoint is one owner-dispatched **full** isolated hosted workflow on this branch after commit/push. It must apply the full chain, lint, execute all 658 assertions, and run existing API, notification, browser, lint, typecheck, build, and audit checks. Do not dispatch it automatically.

### Phase 9D.3 checklist

| Work item | Current source status | Evidence | Runtime status / next action |
| --- | --- | --- | --- |
| Existing referral-system reuse and single-level attribution | Implemented in source | Existing `student_referrals` and referral Auth trigger are reused. Tracking links reference the existing referral code and referral row. | Hosted SQL/Auth runtime pending. |
| Tracking-link schema, ownership, expiry, revocation and campaign checks | Implemented in source | Private RLS tables, scoped RPCs, opaque 18-byte random codes, one-minute per-link limit, status/date/membership checks. | Hosted SQL/API authorization pending. |
| Secure `/g/[code]` and signup attachment | Implemented in source | Allowlisted internal paths, no-store redirects, bounded cookie scope, server-validated code, trigger-time attribution. | Browser/Auth callback tests pending. |
| QR download, copy and share | Implemented in source | Locally rendered PNG through locked `qrcode`, accessible description and fallback link text. | QR package runtime unit passed in temporary isolated install. Browser rendering pending. |
| Campus Impact Score policies and ledger | Implemented in source | Versioned policy, unique source key, transaction-trigger awards, idempotent reconciliation, compensating reversal and audit. Reversed awards no longer count as currently approved contributions. | pgTAP and trigger runtime pending. |
| Student growth dashboard | Implemented in source | Persisted visits, attribution stages, referral status filtering, campaign/date filters, conversion rates, contribution history and empty/error states. | Authenticated browser/API runtime pending. |
| Administrator analytics and membership status filter | Implemented in source | Bounded aggregate RPCs, small-cell suppression, administrator-only filtered membership selector, reconciliation, reversal and CSV route. | Admin authorization and privacy suppression runtime pending. |
| Privacy and anti-abuse | Implemented in source | Daily aggregate visit counts only; no IP, device, account or user-agent history. Self-referral/duplicate protection delegated to existing referral authority. CSV formula-leading cells are escaped. | Hosted security review and export runtime pending. |
| SQL and browser tests | Authored | Phase 9D SQL plan 109; malformed-code focused browser regression. | Not executed. Browser case checks an invalid route without backend calls. |
| Stateless source validation | Passed | QA diagnostics 32/32, isolation 11/11, growth/QR checks 10/10, ESLint (0 errors and one pre-existing warning), strict TypeScript, webpack build, source inventory, diff check, and high-confidence credential-pattern scan. The lockfile audit result is the prior successful zero-vulnerability check against the unchanged lockfile. | Re-run through the clean hosted chain for integrated acceptance. |
| Hosted database/browser acceptance | Pending | No workflow was triggered. | One owner-triggered full run required. |

### Historical Phase 9D.4 planning note — superseded by the source checkpoint above

This earlier note described Phase 9D.4 before its source implementation. It is retained only as historical context. Current source status, open policy decisions and acceptance evidence are recorded in the latest checkpoint above and in [CAMPUS_AMBASSADOR_RECOGNITION.md](CAMPUS_AMBASSADOR_RECOGNITION.md). Do not treat the older 67-migration/658-assertion figures or “no implementation” statement below as current.

This is the current resume point for the dedicated `feature/phase-9d-campus-ambassador` worktree. It is based on Phase 8 commit `f6b2fb1c5ee97fbee68a568cdf784215f7cbc96b`. The Phase 8 worktree and original Desktop checkout are separate and must remain untouched. No local database, Docker service, recovery archive, owner account, or production provider was used for this continuation.

## Current checkpoint

- Branch: `feature/phase-9d-campus-ambassador`.
- Latest synchronized remote commit before this correction: `d2ac5b71b32758d7280e0a1b38827e955656e0ff`. It includes the 65-migration and 608-assertion inventories. Workflow #12 ran earlier against `87ff74ed3afad57520675475dc009fa371ad718f`.
- Phase 9D.1 foundation: source and hosted-QA configuration are prepared, but database/API/browser acceptance is pending.
- Phase 9D.2: source implementation is present in this branch. Its migration has not been applied or tested. Source checks below are the only validation claimed.
- New migrations: `supabase/migrations/20261230010000_campus_ambassador_workspace.sql` and `supabase/migrations/20261230020000_campus_ambassador_locking_rpc_volatility.sql`.
- New rollback-only SQL file: `supabase/tests/database/phase_9d2_workspace_test.sql`.
- Current source inventory: 65 migrations, 12 SQL files and 608 planned assertions. The pre-existing 510 assertions are retained. Counts are source inventory, not executed results.
- Application intake and campaign/task publication remain private-feature-flag disabled by default. No UI or API function in this change enables those flags.
- The manual GitHub workflow is configured for this dedicated branch only. Do not dispatch it automatically. Database and browser acceptance need the owner’s manual workflow dispatch.

## Workflow #12 and row-lock volatility correction

Workflow #12 ([52808617501](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52808617501)) ran against `87ff74ed3afad57520675475dc009fa371ad718f`, before the latest two inventory commits. Its hosted diagnostics reported 10/11 groups passed, 604/604 pgTAP assertions, 46/46 REST/Storage checks, 5/5 notification checks, 9/9 focused Playwright tests, and a passing dependency audit. Database lint was the only failed group. The workflow did not run against the current 65-migration/608-assertion source inventory.

The forward-only migration `20261230020000_campus_ambassador_locking_rpc_volatility.sql` changes only `provolatile` for `public.my_campus_ambassador_training(uuid)`, `public.my_campus_ambassador_campaigns(uuid)`, and `public.my_campus_ambassador_tasks(uuid,integer,integer,uuid)`. Their `FOR SHARE` locks, function bodies, role checks, grants, and feature-flag logic are retained. A source scan found no other `STABLE` migration-defined function body with `FOR SHARE`, `FOR UPDATE`, `FOR KEY SHARE`, or `FOR NO KEY UPDATE`.

Current source regressions add one pgTAP assertion that all three functions are `VOLATILE`, plus rollback-only authenticated runtime reads for training, an in-scope campaign, and an assigned task. The synthetic student must complete the existing training review and membership activation guards before campaign and task access. Test plans are 59 assertions in `phase_9d_campus_ambassador_test.sql` and 39 in `phase_9d2_workspace_test.sql`, bringing the 12-file inventory to 608. These new SQL assertions and the migration have not yet run in hosted QA.

## Workflow #11 targeted corrections

Run #11 ([52800692728](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52800692728), tested commit `658f0ea0c3a97c754863cc4acd93bea7b29a0565`) produced 601/602 SQL assertions, including 53/54 for Phase 9D.1 and 38/38 for Phase 9D.2. REST/Storage passed 46/46, notifications passed 5/5, and focused Playwright passed 7/9. Lint, typecheck and production build passed. The two browser failures were the outdated administrator overview expectation and a serious `aria-prohibited-attr` violation on `/explore`. The database-lint diagnostic was unavailable, and the dependency audit identified `minimatch` 11.0.13 under `@typescript-eslint/typescript-estree` 8.76.0. The advisory fixes this range in 11.0.25.

Corrections in the current source change:

- The Phase 9D.1 rollback-only SQL test first added an invalid-transition assertion and now plans 59 after the three runtime student-RPC checks. At its earlier 56-assertion state, the source inventory was 604. Lifecycle enforcement and training/membership gates are unchanged.
- The administrator browser expectation now checks the actual overview heading and confirms the disabled intake and campaign/task states together. No feature flag or authorization behavior changed.
- The Explore loading fallback now uses `role="status"` for its accessible name and busy state. The existing axe test remains enabled.
- Isolated database lint now requests Supabase CLI JSON output. The safe diagnostic parser reads the CLI `Result` and `Issue` structure, preferring error-level findings, and emits only function, line and SQLSTATE/category metadata. Raw SQL, message, hint and context fields remain excluded. The current installed CLI help confirms `--output-format json` is supported. The two new migrations were reviewed at source level; no additional lint defect is established without executing `plpgsql_check` against the hosted disposable database.
- The dependency advisory is resolved in the lockfile. `npm explain minimatch --all` identified `@typescript-eslint/typescript-estree@8.76.0` declaring `minimatch: ^11.0.1`. The first registry lookup failed with `ENOTFOUND`, then the narrowly scoped network retry to the official npm registry succeeded. `npm update minimatch --package-lock-only --ignore-scripts --no-audit --no-fund` selected 11.0.31, updated only that nested dependency and its refreshed nested dependency ranges, and left `package.json` plus the separate root minimatch 3.1.5 unchanged. The lockfile’s 11.0.31 tarball URL and integrity were confirmed against `npm view minimatch@11.0.31`. Package-lock-based `npm audit` then reported zero vulnerabilities.

Source validation for the preceding correction set, before the row-lock volatility follow-up:

| Check | Result |
| --- | --- |
| `npm run test:qa-diagnostics` | 30/30 passed, including 604-assertion inventory, cohort lifecycle order, Explore status semantics and Supabase JSON lint parsing. |
| `npm run test:qa-isolation` | 11/11 passed. |
| `npm run test:review-communications` | 14/14 passed. |
| `npm run test:request-auth-header` | 5/5 passed. |
| `npm run test:mailpit-message` | 4/4 passed. |
| `npm run lint` | Passed with zero errors and one existing unused-variable warning at `scripts/test-supabase-rest.mjs:585`. |
| `npm run typecheck` | Passed. |
| `npm run build` | Passed with the preserved webpack build. |
| `npm audit --package-lock-only` | Passed, zero vulnerabilities. |
| Hosted database lint, pgTAP, REST/Storage, notifications and Playwright | Not rerun. These require the owner-dispatched isolated hosted workflow. |

The default sandbox initially rejected Next.js generated-file writes in this worktree. The requested typecheck/build were rerun with the narrowly scoped permission to write `.next` artifacts and both passed. This worktree’s `node_modules` is a symlink to the separate development workspace, so no install was run there and it may still contain the prior minimatch version. The lockfile-only audit validates the dependency graph that clean CI installs will use. No local database, Docker service, workflow dispatch, Phase 9D.3 implementation or shared migration was performed.

## Volatility correction source validation

These checks ran after the latest source changes. They do not substitute for the hosted SQL migration, lint, pgTAP or API run.

| Check | Actual result |
| --- | --- |
| `npm run test:qa-diagnostics` | 31/31 passed, including the exact 608-assertion inventory, the volatility migration declarations and the three authenticated training/campaign/task runtime-call assertions in rollback-only SQL. |
| `npm run test:qa-isolation` | 11/11 passed. |
| `npm run lint` | Passed with zero errors and one pre-existing unused-variable warning at `scripts/test-supabase-rest.mjs:585`. |
| `npm run typecheck` | Passed after Next.js generated route types in the worktree. |
| `npm run build` | Webpack production build passed. |
| Static migration audit | Found exactly the three expected `STABLE` plus row-lock functions in the migration chain. No other matching function was found. |
| Hosted database lint, pgTAP, REST/Storage and browser tests | Not run for this correction commit. One full hosted workflow is still required. |

## Workflow #10 targeted QA findings and corrections

Run #10 (`52795491121`, tested commit `8c59def1b6e1d6043314c8d671a51996ecb934d2`) finished with 16/20 check groups passed. The existing SQL suite reported 510/510 passed. The new Phase 9D.1 test reported 34/54, Phase 9D.2 reported 37/38, REST/Storage reported 46/46 and notification checks reported 5/5. Playwright reported 60/63 with three failures. Lint, typecheck and webpack build passed. Database lint and dependency audit failed, but the available workflow log only supplied generic failure categories and no downloadable diagnostic artifacts.

Confirmed corrections prepared in this continuation:

- The Phase 9D.2 assertion now respects the existing shared `private` schema `USAGE` grant. It checks direct table privileges and selected internal helper execution privileges instead. The established schema grant is preserved.
- The Phase 9D.1 rollback-only SQL test resets the elevated role before reading private persisted state, then restores the authenticated administrator context before the next review RPC. The notification assertion includes the training-assignment notification added by the workflow.
- The ambassador browser login helper now uses the role-appropriate post-login route and waits for the signed-in state. This addresses the two observed login-navigation timeouts without increasing timeouts.
- The axe test still fails on any WCAG-tagged violation. It now adds a bounded route/rule/impact diagnostic to failure output. The reporter permits only normalized route, axe rule identifier and impact, with student-detail UUID routes collapsed. The exact axe violation from run #10 remains unknown because that run did not upload its browser attachment or test artifacts.
- The isolated runner emits bounded database-lint and npm-audit diagnostics on failure. The current lint parser accepts CLI JSON plus the prior text format. The audit diagnostic allows package, severity, affected range and advisory identifier, or a tool/network error code. It does not print raw tool output. Focused browser coverage includes the axe test and guards an exact nine-test inventory.

The local `npm audit` attempt in the Phase 9D worktree could not reach `registry.npmjs.org` (`ENOTFOUND`). This is a registry/DNS failure and does not establish whether the hosted audit failure was network-related or whether a vulnerability exists. No dependency or lockfile was changed. The exact hosted database-lint and audit causes remain unresolved until the updated safe diagnostics run. No local database, Docker service, workflow dispatch or Phase 9D.3 work was performed.

Prior stateless validation passed QA diagnostics 28/28, isolation guards 11/11, review communication 14/14, and auth-header checks 5/5. Current targeted stateless results are recorded after the hosted corrections section when available. ESLint had previously completed with zero errors and one existing unused-variable warning at `scripts/test-supabase-rest.mjs:585`. Strict typecheck and webpack production build had passed in the prior continuation. Playwright discovery listed nine selected tests across five files. A `--list` result validates selection only; it is not browser execution. No database lint, pgTAP, API/Storage, database-backed browser tests or workflow dispatch was performed in this continuation.

The next owner-dispatched hosted run should use the manual **Zevunio isolated QA** workflow on `feature/phase-9d-campus-ambassador` with the **full** scope. The focused browser suite already passed on the preceding source commit, so a separate focused run would repeat work. Full acceptance must include database lint and all 608 SQL assertions under the existing marker and loopback guards, then stop the disposable project as before.

## Phase 9D.1 — foundation and pending acceptance

| Work item | Status | Files and evidence | Next action / blocker |
| --- | --- | --- | --- |
| Private programme, cohort, versioned policy, canonical campus capacity, application, history and membership schema | Implemented, database untested | `20261230000000_campus_ambassador_programme_foundation.sql`; 59 planned assertions in `phase_9d_campus_ambassador_test.sql`, including invalid lifecycle denial and row-locking RPC runtime reads | Validate through one manually authorized, independently marker-verified full hosted workflow. |
| Current verified-student eligibility, capacity-safe selection, admin review, scoped membership permissions and audit | Implemented, security tests unexecuted | Foundation migration and 59-assertion test | Run the full hosted workflow. Do not treat static checks as proof of RLS or transaction behavior. |
| Intake disabled by default and no student flag enablement | Implemented, database assertion unexecuted | Foundation migration; admin settings in `/admin/ambassadors` | Verify flag default and API denial in hosted QA. Live recruitment remains out of scope. |
| Manual-only hosted QA branch allowance, pinning and public-data-only fixture rules | Workflow #12 ran under the existing isolation guards | `.github/workflows/zevunio-qa.yml`, preflight and isolated runner; workflow #12 validated the earlier 604 assertion source | Run one full hosted workflow against this correction commit. |
| Source-level checks | Passed for the current correction set | QA diagnostics 31/31; QA isolation 11/11; lint zero errors with one pre-existing warning; typecheck and webpack build passed | Stateless/source checks do not establish migration, RLS, browser runtime or hosted lint behavior. |
| Database lint and all 608 SQL assertions | Pending full hosted rerun | 65 migration files, 12 SQL files, 608 planned assertions. Workflow #12 passed the older 604 assertion inventory but failed only database lint. New volatility and positive-path RPC assertions are source-only so far. | Run one full hosted workflow against the pushed correction commit. Do not use local DB/Docker. |
| REST/Storage authorization and focused recruitment/ambassador browser workflows | Workflow #12 passed REST/Storage 46/46 and focused Playwright 9/9 | Run #12 validated the earlier source commit. | Re-run as part of the full hosted workflow to validate the current commit. Retain all original security assertions. |

## Phase 9D.2 — source implementation and validation state

| Work item | Status | Files | Actual test result / next action |
| --- | --- | --- | --- |
| Training catalogue, knowledge checks, progress and selection-to-training boundary | Implemented, untested | Workspace migration; `/ambassadors/training`; `workspace-data.ts`; workspace actions | Correct answers are omitted from the student RPC. A `changes_requested` review reopens required modules. Validate attempt limits, answer handling, review and transaction behavior in hosted QA. |
| Training review and membership activation gate | Implemented, untested | Workspace migration; `/admin/ambassadors`; `phase_9d_campus_ambassador_test.sql`; new pgTAP file | Activation requires reviewed completion, current student eligibility and active programme/cohort dates. Admin review cannot mark training complete through the legacy checkbox. Run hosted assertions. |
| Student dashboard and counts | Implemented, untested | `/ambassadors/dashboard`; workspace data RPCs | The page uses current membership/task state. Referral analytics and Impact Score remain marked unavailable until 9D.3. Verify empty, restricted, expired, error and current-member states. |
| Campaign creation, state transitions and campus scope | Implemented, untested | `/admin/ambassadors/campaigns`; workspace actions and migration | Draft creation is possible for administrators. Scheduling/activation/task publication are blocked by the private default-off campaign gate. Campaigns are queried by cohort and canonical campus. Run negative and positive hosted tests. |
| Campaign discovery, resources and details | Implemented, untested | `/ambassadors/campaigns`, `/ambassadors/campaigns/[id]`, `/admin/ambassadors/campaigns/resources` | Scheduled campaigns can appear before their start date when they are in scope. Resource links are credential-free HTTPS and are not fetched. Verify selected campus and membership gates. |
| Task assignment, lifecycle, draft, submit and review history | Implemented, untested | `/admin/ambassadors/tasks`, `/admin/ambassadors/reviews`, `/ambassadors/tasks`, `/ambassadors/tasks/[id]`, `/ambassadors/contributions`, workspace migration | Assignment, revision, deadline, row-lock, current-revision and submission-limit checks exist. Evidence is text/aggregate count/public HTTPS URL only. No file upload or arbitrary URL fetching. Test race, stale submission, self-review, retry and history. |
| Administrator workspace and review filters | Implemented, untested | Training queue, campaign/task/resource pages, review page, workspace data/actions | Administrator-only UI and database RPC checks are in place. Current 9D.1 has no separate programme-staff assignment model. Access is platform-administrator scoped, not delegated per programme. Programme-scoped staff support is a pilot blocker and must be designed before enabling this for non-administrator staff. |
| Notifications and preferences | Partially implemented, untested | Workspace migration; `/settings/notifications`; notification action | Training assignment/completion/review, activation, campaign/task assignment, submission/review and cancellation events use dedupe keys and the existing in-app inbox. A self-owned in-app preference defaults on. Deadline reminders and programme announcements do not yet have a scheduler/trigger. Do not describe them as implemented. |
| Feature flags and evidence privacy | Implemented in source, untested | Private feature flag, server RPCs and workspace migration | Campaign/task publication defaults off. No evidence bucket exists. Manual enablement and real recruitment are not authorized. Validate grants, disabled-gate behavior and direct REST denial in hosted QA. |
| New database tests | Source added, hosted execution pending | `phase_9d2_workspace_test.sql` plans 39; `phase_9d_campus_ambassador_test.sql` now plans 129, including row-locking reads, restored role assertion, rate-limit, leaderboard and referral qualification coverage. | Full hosted workflow only. |
| Focused browser tests | Latest earlier hosted result passed 9/9 | `tests/e2e/phase9d-ambassadors.spec.ts` and Explore loading fallback | Current branch has not rerun browser tests since the new SQL-only correction. Re-run within the full hosted workflow. |
| Source lint, strict TypeScript and production build | Passed in this correction cycle | Modified scripts, SQL fixtures and inventory docs; no application TypeScript changes | Lint passed with zero errors and two existing warnings. `npm run typecheck` and `npm run build` passed using the exact locked QR package/type resolver overlay. Database-backed routes remain unvalidated until hosted QA. |

## Hosted QA dispatch procedure

1. Confirm the pushed branch is `feature/phase-9d-campus-ambassador` and its SHA matches the reviewed commit.
2. In GitHub Actions, open **Zevunio isolated QA**, select **Run workflow**, choose `feature/phase-9d-campus-ambassador`, and select the full acceptance scope. This is a manual action by the owner. Do not select an Android workflow.
3. The workflow must retain read-only repository permissions, pinned actions, a fresh hosted disposable project, independent marker verification, loopback-only service bindings, public-data-only institution fixtures and synthetic accounts. Stop if GitHub prompts for paid runners or any guard fails.
4. Review lint, migration inventory, all 771 SQL assertions, REST/Storage checks, notification checks, application checks and the focused 9D browser cases. Record the actual workflow URL and failures. Do not call 9D.1 or 9D.2 validated from source or static checks alone. If full hosted acceptance passes, Phase 9D.3 can be considered for separate owner-authorized development.

## Scope and unresolved gates

- No application intake, campaign publishing, task assignment or real ambassador recruitment is enabled.
- Programme access is currently restricted to platform administrators. A separate programme-staff assignment and programme-local authorization model is not present. Do not grant staff global admin roles as a workaround.
- Upcoming task-deadline notification scheduling and programme announcement delivery remain unimplemented. Existing transaction notifications are in-app only; Brevo, Telegram and WhatsApp remain disabled.
- Evidence files, photos, classmate identity details, contact lists and unredacted attendance sheets are unsupported and must not be requested.
- Referral attribution, campaign links/QR codes, conversion analytics, fraud reconciliation and Campus Impact Score are Phase 9D.3, not part of this change.
- Phase 9D.4 recognition/partnerships, 9D.5 Flutter, 9D.6 complete privacy/security/mobile acceptance and 9D.7 controlled pilot remain pending. Preserve future Open Source Collaboration and networking requirements.
- No public deployment, provider activation, paid resources, Android workflow, local Docker/Supabase action or shared-database migration is authorized by this continuation.

## Current next task

The latest source corrections are pushed to `feature/phase-9d-campus-ambassador`. After owner review, dispatch one manual full hosted acceptance against that branch. It must validate the 71-migration chain, database lint, all 771 pgTAP assertions, REST/Storage, notifications, browser tests, lint, typecheck, build and dependency audit. Do not dispatch automatically from this work session. Do not start additional Phase 9D feature implementation or treat source checks as acceptance. Keep existing feature flags disabled until all runtime checks and separate product/privacy approvals are complete.


## Phase 9A–9C production readiness continuation — 2026-12-31

Phase 9A–9C source preparation adds the web/mobile privacy request center, the private `20261231000000_account_privacy_requests.sql` intake schema, public draft policy routes, configuration preflight, health/configuration endpoints, and operations/release documentation. No deletion executor, data export, access restriction or completion notification was added. No database was reset or contacted.

The source inventory is now **69 migrations, 14 SQL files, and 751 planned assertions**. The new 37-assertion pgTAP file has not been run. Existing historical validation results do not cover it. The current TypeScript OOM report did not reproduce with extended diagnostics. Strict `tsconfig` settings and Next route validator includes remain unchanged. This worktree's shared linked dependency directory currently lacks the exact package-locked `qrcode`; validation uses a temporary local overlay and must be repeated before release.

`docs/PHASE_9_PRODUCTION_CONTINUATION_CHECKLIST.md` is the active checklist. Phase 9D feature acceptance, Phase 8.1 native acceptance, production privacy/legal approval, account erasure, media scanning/retention, hosting and launch remain outstanding.

## Final hosted QA root-cause corrections — source validated, runtime pending

The latest owner-dispatched run (#53025240881, commit `20203eaa92108394105024f609213636761c6e5f`) completed 19/21 groups. It reported 736/767 SQL assertions before the ambassador test stopped at a permission error, zero reported failed TAP assertions, and 67/67 Playwright tests. Database lint reported SQLSTATE `42P01` in `public.my_campus_ambassador_leaderboard`. REST/Storage passed 46/46, notifications 5/5, and the hosted lint, strict typecheck, webpack build, and dependency audit groups passed. These are prior-run results, not validation of the corrections below.

Forward-only migration `20261231020000_campus_ambassador_leaderboard_runtime_fix.sql` corrects the ranked CTE to `FROM scores AS s`, includes the minimum group size in the disabled JSON response, and requires current active programme/cohort membership for every scored candidate. Consent, alias-only output, suppression below five opted-in members, reversed-award exclusion, bounded deterministic ranking/pagination, `SECURITY DEFINER`, empty search path, and the existing authenticated-only grant boundary are preserved. The migration is source-reviewed but has not been applied or linted in PostgreSQL.

The Phase 9D rollback-only SQL fixture now plans 129 assertions. It stores the owner-selected synthetic referral UUID in a temporary fixture table granted only to `authenticated`, invokes `admin_review_referral` via that fixture under the administrator JWT, resets to the fixture-owner role before protected referral and Z Points inspection, and restores the student identity for growth RPCs. The referred synthetic account is completed inside the rollback transaction and checked with the real `private.referral_account_is_eligible` predicate before the authorized review. Impact reversal auditing now checks the compensating ledger entry ID, its `metadata.award_id`, and a single matching audit event. The disabled leaderboard contract and the enabled, opt-in, privacy-suppressed response are covered.

The source inventory is **71 migrations, 14 SQL files, and 771 planned assertions**. The hosted runner and local preflight inventory checks were updated. Stateless validation actually passed: QA diagnostics 42/42; privacy source checks 3/3; QA isolation guards 11/11; growth source checks 10/10; recognition source checks 13/13; production configuration checks 5/5; ESLint with zero errors and two existing warnings; strict TypeScript; and webpack production build. The build emitted the existing Tailwind broad-glob warning while a temporary resolver symlink supplied the already-present lockfile-pinned QR package; the symlink was removed afterward. No dependencies changed, so npm audit was not rerun in this source-only correction.

No disposable marker was available in this worktree. Only the regular local Supabase ports were listening; they were not contacted. No Docker or Supabase service was started or restarted, no migration was applied, and no GitHub workflow was dispatched. PostgreSQL lint and execution of the 771 TAP assertions, REST/Storage, notification, and browser acceptance remain unverified. After reviewing the pushed branch, the owner must dispatch one full hosted run. A green source test or successful build is not database acceptance.

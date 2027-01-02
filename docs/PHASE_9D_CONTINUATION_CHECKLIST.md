# Phase 9D Campus Ambassador continuation checklist

## Latest hosted acceptance — workflow #17

The manual full hosted run [#17](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53072730755) completed successfully against commit `a4b81ed89dd675bfba33d53030953d17fc6fa7be` on `feature/phase-9d-campus-ambassador`. GitHub reports `status=completed` and `conclusion=success` for that exact commit.

Verified results were **21/21 QA groups**, **771/771 pgTAP assertions**, **67/67 browser tests**, **129/129 Campus Ambassador foundation assertions**, **56/56 recognition assertions**, **37/37 privacy assertions**, **46/46 REST and Storage tests**, and **5/5 notification tests**. Database lint, strict TypeScript, production build, and dependency audit passed. There were no failed or unexecuted SQL assertions. The previously recorded hosted defects in SQL execution/fixture roles, leaderboard runtime, and the two leaderboard source-format assertions are closed by this accepted run.

This is isolated hosted synthetic database/API/browser evidence. It does not establish Android or iOS native acceptance, accessibility sign-off, production privacy/security/operations readiness, or authorization to activate any feature flag or deploy publicly. No workflow was rerun for this documentation update.

The pre-acceptance entries below are retained as history and are superseded wherever they say the hosted Phase 9D run is pending.

## Historical pre-acceptance QA correction checkpoint

The owner-provided full hosted run [#52979485122](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52979485122) completed 18/21 check groups. It reported 690 SQL assertions passed, one failed and 60 not executed; REST/Storage 46/46; notifications 5/5; and Playwright 65/67. Those results belong to the prior hosted commit. This correction cycle did not reset or contact a database, start Docker, run browser integration, or dispatch a workflow.

Source corrections now include 71 ordered migrations and 14 SQL test files with 771 planned assertions. The effective completion request uses a qualified `RETURNING` target and explicit UUID variable. Completion and certificate-appeal resubmission preserve reviewer history and clear prior feedback. Null completion/appeal decisions are rejected explicitly. The public tracking resolver uses distinct aliases while retaining active member/campaign checks, expiry, aggregate counters and its rolling per-minute limit. The anonymous RPC assertion uses exact function signatures. Privacy and referral SQL tests reset role only for privileged fixture inspection and restore authenticated identities/claims before subsequent user-facing RPC calls. Authenticated direct access to private ambassador data and the referral ledger remains denied.

The administrator recognition timeout root cause was the exact safe-return-path allowlist omitting the recognition route. The route still calls `requireAdministrator`, and all three administrator RPC loaders retain Zod response validation. The heading assertion now matches the rendered “Collaboration proposals” title. A stateless regression verifies the allowlist while retaining those authorization boundaries. At that historical source checkpoint the response shapes were only inspected statically; workflow #17 later passed the hosted database/API/browser suite for the accepted commit.

Previous source-check results remain historical. In the final pre-dispatch correction cycle, `npm run test:qa-diagnostics` passed **39/39**, `npm run test:qa-isolation` passed **11/11**, `npm run test:campus-ambassador-growth` passed **10/10** with the temporary exact-lockfile `qrcode@1.5.4` resolver, `npm run test:campus-ambassador-recognition` passed **13/13**, and `npm run test:production-privacy` passed **3/3**. Total targeted stateless Node tests passed: **76/76**. ESLint passed with zero errors and two existing warnings. Strict TypeScript and the webpack production build passed using temporary source-local links to the exact lockfile-pinned QR package and type definitions. The links were removed by a cleanup trap. Build output included a Tailwind content-glob warning while that temporary link was under `src`. npm audit was not rerun in this correction cycle; no dependency files changed.

At that historical source checkpoint the SQL fixtures each had one plan, one `finish()`, and rollback handling. The source mapper confirmed **771 planned assertions across 14 files**. The Phase 9D foundation test planned 129. Its rate-limit test used 125 sequential anonymous RPC calls, expecting 120 accepted and five rejected without changing the production limit. No authorized disposable PostgreSQL environment was available then, so runtime acceptance was pending. Workflow #17 subsequently executed and passed the complete SQL, API/Storage, notification and browser inventories.

**Historical gap, closed by workflow #17:** the 771 SQL assertions, database lint, REST/Storage, notifications, and browser checks were pending at this source checkpoint. Workflow #17 subsequently passed them all; see the latest acceptance block above.

The owner should dispatch one manual full hosted acceptance after reviewing the pushed commit. No workflow was dispatched during this source-correction cycle. The earlier task instructions explicitly prohibit automatic workflow dispatch here.

## Historical Phase 9D.5 mobile source checkpoint — before hosted workflow #17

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

Workflow #17 later passed the current full hosted database/API/browser suite. That does not cover native Flutter execution; the device, accessibility, and persisted web/mobile synchronization items below remain open.

| Phase 9D.5 item | Source status | Runtime status / next action |
| --- | --- | --- |
| Student application, programme and membership states | Mobile workspace uses existing scoped RPCs and presents programme/application states | Live role, verification, account-isolation and membership transitions need hosted and device validation. |
| Training and progress | Current training state and completion actions are represented | Hosted SQL/API/browser checks passed in workflow #17. Native-device training and persisted mobile synchronization remain open. |
| Campaigns, tasks and reviewer outcomes | Campaign/task lists, assignment state and review results are represented | Hosted SQL/API/browser checks passed in workflow #17. Native-device review and persisted mobile synchronization remain open. |
| Tracking links, referral hints and local QR | Public invite resolver, signup handoff, local QR preview and share entry points are implemented | Hosted backend/browser checks passed in workflow #17. Deep-link cold/warm behavior and native sharing remain open. Auth-side attribution remains authoritative. |
| Impact Score and Z Points | UI reads server aggregates and suppresses unavailable values | Hosted recognition, privacy, reversal and ledger assertions passed in workflow #17. Native-device presentation and cross-platform persisted-state checks remain open. |
| Achievements, certificates and appeals | Recognition views and bearer-only certificate PDF route are implemented | Hosted ownership, recognition and privacy assertions passed in workflow #17. Native PDF/share behavior remains open. |
| Leaderboard consent | Consent state is presented through existing database-backed operations | Hosted opt-in, privacy suppression and account-isolation checks passed in workflow #17. Native-device interaction remains open. |
| Campaign resources and partnership proposals | Approved-resource list and private proposal workflow are represented | Hosted SQL/API/browser checks passed in workflow #17. Native-device workflow validation remains open. |
| Notifications and profile entry points | Ambassador destination is allowed by notification routing and linked from profile | Safe destination navigation and cross-platform persisted state need authenticated browser/device checks. |
| Database and browser acceptance | Full marker-verified hosted acceptance passed in workflow #17, including the complete 71-migration chain and current SQL/API/browser inventories | No rerun is required for this unchanged accepted commit. Re-run if a later code or migration change affects this scope. |
| Android and iOS acceptance | Flutter widgets and source integration exist; no native runtime was used | Android invite, sharing, account-switch and persisted-state journey remains open. iOS remains blocked by full Xcode/Simulator availability. |
| Accessibility and layout | Controls have labels and responsive Flutter layouts are authored | Rendered accessibility, text scaling, TalkBack, VoiceOver and device screenshots remain untested. |
| Full root static validation | Workflow #17 passed strict TypeScript, production build, and dependency audit for the accepted commit | Dart/native device validation remains separate. |

### Requested Phase 9D.5 item checklist — hosted status superseded by workflow #17

`Source` means implemented or represented in the current source tree. It does not mean the workflow passed against a device or persisted backend state.

Workflow #17 closes the hosted SQL/API/browser validation gaps described in this historical source checklist. It does not close Android/iOS device execution, native deep links/sharing, native accessibility, or web/mobile persisted-state synchronization.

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
| Full root TypeScript and webpack build | Historical source-check status superseded by workflow #17, which passed strict TypeScript and production build for the accepted commit. This does not establish Flutter/native runtime acceptance. |
| Android APK build, emulator and device acceptance | Not run. A temporary-output build request was rejected by automatic review for this source-only checkpoint. |
| iOS build, Simulator, device and VoiceOver acceptance | Not run; full Xcode/Simulator unavailable |
| Docs, migration inventory and source diff review | Updated; no migration added; final `git diff --check` passed |
| Commit and remote branch verification | Pending |

### Source acceptance disposition

The hosted web/backend Phase 9D acceptance is complete, but Phase 9D.5 mobile acceptance remains open. Source suites and workflow #17 do not prove Android/iOS runtime behavior, native share, account switching on device, or persisted web/mobile synchronization. The historical heap and pre-acceptance status in this checkpoint are superseded for web TypeScript/build by workflow #17. No native run is represented as passed.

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

## Historical workflow #10 targeted QA findings — superseded by workflow #17

Run #10 (`52795491121`, tested commit `8c59def1b6e1d6043314c8d671a51996ecb934d2`) finished with 16/20 check groups passed. The existing SQL suite reported 510/510 passed. The new Phase 9D.1 test reported 34/54, Phase 9D.2 reported 37/38, REST/Storage reported 46/46 and notification checks reported 5/5. Playwright reported 60/63 with three failures. Lint, typecheck and webpack build passed. Database lint and dependency audit failed, but the available workflow log only supplied generic failure categories and no downloadable diagnostic artifacts.

Confirmed corrections prepared in this continuation:

- The Phase 9D.2 assertion now respects the existing shared `private` schema `USAGE` grant. It checks direct table privileges and selected internal helper execution privileges instead. The established schema grant is preserved.
- The Phase 9D.1 rollback-only SQL test resets the elevated role before reading private persisted state, then restores the authenticated administrator context before the next review RPC. The notification assertion includes the training-assignment notification added by the workflow.
- The ambassador browser login helper now uses the role-appropriate post-login route and waits for the signed-in state. This addresses the two observed login-navigation timeouts without increasing timeouts.
- The axe test still fails on any WCAG-tagged violation. It now adds a bounded route/rule/impact diagnostic to failure output. The reporter permits only normalized route, axe rule identifier and impact, with student-detail UUID routes collapsed. The exact axe violation from run #10 remains unknown because that run did not upload its browser attachment or test artifacts.
- The isolated runner emits bounded database-lint and npm-audit diagnostics on failure. The current lint parser accepts CLI JSON plus the prior text format. The audit diagnostic allows package, severity, affected range and advisory identifier, or a tool/network error code. It does not print raw tool output. Focused browser coverage includes the axe test and guards an exact nine-test inventory.

The local `npm audit` attempt in the Phase 9D worktree could not reach `registry.npmjs.org` (`ENOTFOUND`). This is a registry/DNS failure and does not establish whether the hosted audit failure was network-related or whether a vulnerability exists. No dependency or lockfile was changed. The exact hosted database-lint and audit causes remain unresolved until the updated safe diagnostics run. No local database, Docker service, workflow dispatch or Phase 9D.3 work was performed.

Prior stateless validation passed QA diagnostics 28/28, isolation guards 11/11, review communication 14/14, and auth-header checks 5/5. Current targeted stateless results are recorded after the hosted corrections section when available. ESLint had previously completed with zero errors and one existing unused-variable warning at `scripts/test-supabase-rest.mjs:585`. Strict typecheck and webpack production build had passed in the prior continuation. Playwright discovery listed nine selected tests across five files. A `--list` result validates selection only; it is not browser execution. No database lint, pgTAP, API/Storage, database-backed browser tests or workflow dispatch was performed in this continuation.

At this historical checkpoint, the next action was one manual full hosted run. Workflow #17 subsequently executed the current 71-migration, 14-file, 771-assertion inventory and passed all 21 QA groups. Do not rerun that unchanged accepted workflow.

## Historical Phase 9D.1 foundation checklist — hosted acceptance closed by workflow #17

| Work item | Status | Files and evidence | Next action / blocker |
| --- | --- | --- | --- |
| Private programme, cohort, versioned policy, canonical campus capacity, application, history and membership schema | Hosted accepted | Current migrations included in the 71-migration chain; workflow #17 passed the full SQL inventory | No unchanged-scope rerun required. |
| Current verified-student eligibility, capacity-safe selection, admin review, scoped membership permissions and audit | Hosted accepted | Workflow #17 passed the 129 Campus Ambassador foundation assertions and full API/browser suites | Native-device and production operations remain separate gates. |
| Intake disabled by default and no student flag enablement | Hosted accepted; feature remains gated | Workflow #17 passed the relevant SQL/API/browser inventory | Keep live recruitment and feature flags disabled until pilot authorization. |
| Manual-only hosted QA branch allowance, pinning and public-data-only fixture rules | Hosted acceptance passed under existing isolation guards | Workflow #17 used the isolated hosted runner | Preserve guards for future runs. |
| Source-level checks | Hosted acceptance passed | Workflow #17 passed database lint, strict TypeScript, production build and dependency audit | No rerun required for the unchanged accepted commit. |
| Database lint and all 771 SQL assertions | Passed in workflow #17 | 71 migrations, 14 SQL files, 771/771 assertions; no failed or unexecuted assertions | Closed for the accepted commit. |
| REST/Storage authorization and recruitment/ambassador browser workflows | Passed in workflow #17 | REST/Storage 46/46; browser tests 67/67 | Closed for hosted synthetic scope; native/device and production review remain open. |

## Phase 9D.2 — implementation with hosted validation accepted in workflow #17

| Work item | Status | Files | Actual test result / next action |
| --- | --- | --- | --- |
| Training catalogue, knowledge checks, progress and selection-to-training boundary | Hosted SQL/API/browser checks passed; native runtime remains open | Workspace migration; `/ambassadors/training`; `workspace-data.ts`; workspace actions | Correct answers are omitted from the student RPC. A `changes_requested` review reopens required modules. Device behavior remains to be validated. |
| Training review and membership activation gate | Hosted accepted | Workspace migration; `/admin/ambassadors`; Phase 9D foundation assertions | Activation requires reviewed completion, current student eligibility and active programme/cohort dates. Keep feature gates closed pending pilot authorization. |
| Student dashboard and counts | Hosted browser/backend checks passed; native runtime remains open | `/ambassadors/dashboard`; workspace data RPCs | Referral and Impact Score behavior follow current supported implementation. Validate native rendering/accessibility in Android/iOS acceptance. |
| Campaign creation, state transitions and campus scope | Hosted accepted; feature remains gated | `/admin/ambassadors/campaigns`; workspace actions and migration | Publication remains blocked by the private default-off campaign gate until separately authorized. |
| Campaign discovery, resources and details | Hosted accepted; native runtime remains open | `/ambassadors/campaigns`, `/ambassadors/campaigns/[id]`, `/admin/ambassadors/campaigns/resources` | Resource links remain credential-free HTTPS and are not fetched. |
| Task assignment, lifecycle, draft, submit and review history | Hosted SQL/API/browser checks passed; native runtime remains open | `/admin/ambassadors/tasks`, `/admin/ambassadors/reviews`, `/ambassadors/tasks`, `/ambassadors/tasks/[id]`, `/ambassadors/contributions`, workspace migration | Evidence remains limited to text, aggregate counts and public HTTPS URLs. No file upload or arbitrary URL fetching. |
| Administrator workspace and review filters | Implemented, untested | Training queue, campaign/task/resource pages, review page, workspace data/actions | Administrator-only UI and database RPC checks are in place. Current 9D.1 has no separate programme-staff assignment model. Access is platform-administrator scoped, not delegated per programme. Programme-scoped staff support is a pilot blocker and must be designed before enabling this for non-administrator staff. |
| Notifications and preferences | Partially implemented, untested | Workspace migration; `/settings/notifications`; notification action | Training assignment/completion/review, activation, campaign/task assignment, submission/review and cancellation events use dedupe keys and the existing in-app inbox. A self-owned in-app preference defaults on. Deadline reminders and programme announcements do not yet have a scheduler/trigger. Do not describe them as implemented. |
| Feature flags and evidence privacy | Implemented in source, untested | Private feature flag, server RPCs and workspace migration | Campaign/task publication defaults off. No evidence bucket exists. Manual enablement and real recruitment are not authorized. Validate grants, disabled-gate behavior and direct REST denial in hosted QA. |
| New database tests | Passed in hosted workflow #17 | Full inventory includes Phase 9D training, campaign/task, recognition and privacy coverage | 771/771 total pgTAP assertions passed. |
| Focused browser tests | Passed in hosted workflow #17 | `tests/e2e/phase9d-ambassadors.spec.ts` and current full browser inventory | 67/67 browser tests passed. |
| Source lint, strict TypeScript and production build | Passed in hosted workflow #17 | Accepted commit `a4b81ed89dd675bfba33d53030953d17fc6fa7be` | Database lint, strict TypeScript and production build passed. |

## Hosted QA acceptance record

Workflow #17 is the completed manual full hosted acceptance for commit `a4b81ed89dd675bfba33d53030953d17fc6fa7be`. It retained the marker-isolated hosted disposable project and passed the complete current migration, SQL, API, notification, browser, typecheck, build, and audit checks. Do not rerun the unchanged workflow. Future workflow dispatches require a changed code/migration scope or a specific new acceptance need.

## Scope and unresolved gates

- No application intake, campaign publishing, task assignment or real ambassador recruitment is enabled.
- Programme access is currently restricted to platform administrators. A separate programme-staff assignment and programme-local authorization model is not present. Do not grant staff global admin roles as a workaround.
- Upcoming task-deadline notification scheduling and programme announcement delivery remain unimplemented. Existing transaction notifications are in-app only; Brevo, Telegram and WhatsApp remain disabled.
- Evidence files, photos, classmate identity details, contact lists and unredacted attendance sheets are unsupported and must not be requested.
- Referral attribution, campaign links/QR codes, conversion analytics, fraud reconciliation and Campus Impact Score are Phase 9D.3, not part of this change.
- Phase 9D.4 hosted recognition/partnership runtime checks passed, while feature activation and public use remain gated. Phase 9D.5 native Flutter acceptance, 9D.6 complete privacy/security/mobile acceptance, and 9D.7 controlled pilot remain pending. Preserve future Open Source Collaboration and networking requirements.
- No public deployment, provider activation, paid resources, Android workflow, local Docker/Supabase action or shared-database migration is authorized by this continuation.

## Current next task

Hosted Phase 9D acceptance is complete at workflow #17 for commit `a4b81ed89dd675bfba33d53030953d17fc6fa7be`. The shortest safe next work is to complete the remaining release gates without repeating that workflow: (1) resolve privacy/legal policy and data-erasure requirements, (2) prepare and independently review production security/operations, (3) finish authenticated Android native acceptance and accessibility checks, and (4) authorize signing and staged release only after those gates pass. Keep existing feature flags disabled. iOS remains a separate gate requiring Xcode/Simulator and native validation. No feature development or deployment is authorized by this record.


## Historical Phase 9A–9C production readiness source checkpoint — 2026-12-31

Phase 9A–9C source preparation adds the web/mobile privacy request center, the private `20261231000000_account_privacy_requests.sql` intake schema, public draft policy routes, configuration preflight, health/configuration endpoints, and operations/release documentation. No deletion executor, data export, access restriction or completion notification was added. No database was reset or contacted.

At that historical checkpoint the source inventory was **69 migrations, 14 SQL files, and 751 planned assertions**. Workflow #17 later accepted the current 71-migration, 14-file, 771-assertion inventory. The TypeScript/dependency observations below describe that earlier source checkpoint and should not be read as the current hosted acceptance result.

`docs/PHASE_9_PRODUCTION_CONTINUATION_CHECKLIST.md` is the active checklist. Phase 9D feature acceptance, Phase 8.1 native acceptance, production privacy/legal approval, account erasure, media scanning/retention, hosting and launch remain outstanding.

## Historical final hosted QA root-cause corrections — superseded by workflow #17

The latest owner-dispatched run (#53025240881, commit `20203eaa92108394105024f609213636761c6e5f`) completed 19/21 groups. It reported 736/767 SQL assertions before the ambassador test stopped at a permission error, zero reported failed TAP assertions, and 67/67 Playwright tests. Database lint reported SQLSTATE `42P01` in `public.my_campus_ambassador_leaderboard`. REST/Storage passed 46/46, notifications 5/5, and the hosted lint, strict typecheck, webpack build, and dependency audit groups passed. These are prior-run results, not validation of the corrections below.

Forward-only migration `20261231020000_campus_ambassador_leaderboard_runtime_fix.sql` corrects the ranked CTE to `FROM scores AS s`, includes the minimum group size in the disabled JSON response, and requires current active programme/cohort membership for every scored candidate. Consent, alias-only output, suppression below five opted-in members, reversed-award exclusion, bounded deterministic ranking/pagination, `SECURITY DEFINER`, empty search path, and the existing authenticated-only grant boundary are preserved. The migration is source-reviewed but has not been applied or linted in PostgreSQL.

The Phase 9D rollback-only SQL fixture now plans 129 assertions. It stores the owner-selected synthetic referral UUID in a temporary fixture table granted only to `authenticated`, invokes `admin_review_referral` via that fixture under the administrator JWT, resets to the fixture-owner role before protected referral and Z Points inspection, and restores the student identity for growth RPCs. The referred synthetic account is completed inside the rollback transaction and checked with the real `private.referral_account_is_eligible` predicate before the authorized review. Impact reversal auditing now checks the compensating ledger entry ID, its `metadata.award_id`, and a single matching audit event. The disabled leaderboard contract and the enabled, opt-in, privacy-suppressed response are covered.

The source inventory is **71 migrations, 14 SQL files, and 771 planned assertions**. The hosted runner and local preflight inventory checks were updated. Stateless validation actually passed: QA diagnostics 42/42; privacy source checks 3/3; QA isolation guards 11/11; growth source checks 10/10; recognition source checks 13/13; production configuration checks 5/5; ESLint with zero errors and two existing warnings; strict TypeScript; and webpack production build. The build emitted the existing Tailwind broad-glob warning while a temporary resolver symlink supplied the already-present lockfile-pinned QR package; the symlink was removed afterward. No dependencies changed, so npm audit was not rerun in this source-only correction.

At this historical source checkpoint no disposable marker was available in the worktree, so the regular local Supabase ports were not contacted, no service was changed, and no workflow had yet been dispatched. Workflow #17 subsequently passed database lint, 771/771 TAP assertions, REST/Storage, notifications, browser acceptance, strict TypeScript, production build, and dependency audit for the accepted commit. That hosted evidence does not establish native-device or public-production acceptance.

## Current owner-approved launch checkpoint

Workflow [#19](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53099311706) is the latest successful full hosted regression, tested at `eaf1578e5d2bd6d69c5fde054e39fde66c0c676a`: 21/21 groups, 771/771 SQL diagnostics, 67/67 browser tests, 46/46 REST/Storage, 5/5 notifications, database lint, migration validation, strict TypeScript, production build and dependency audit passed. Later changes are not covered by that run.

Owner direction is website and Android first, GitHub-hosted emulator, free-first, synthetic-only engineering defaults, preserve Jade, iOS separately; official support email remains undecided. This does not authorize public recruitment or activation. The privacy lifecycle work is synthetic orchestration contracts only, without durable persistence or routes. Hosted Android workflow #18 now passes seven scenarios. The Phase81 local database attempt remains blocked by a pre-existing loopback-only Docker network with a mismatched independent marker; the guard stopped before container startup. No shared database or production provider was contacted.
# Phase 9E.1 continuation checkpoint

Hosted Android acceptance is now independently verified at [workflow #18](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53169564043), commit `66a173f3fc1f09f3166478681b333ac27836c060`, with all seven synthetic runtime scenarios passed. Preserve this baseline; no unchanged workflow was rerun.

The earliest privacy lifecycle dependency is durable isolated persistence. Current request RPCs do not export data or erase accounts. Server-only source contracts are covered by 16 stateless lifecycle tests, but there is no durable store/Storage adapter or connected route/worker. Do not run destructive work until an independent disposable-project marker and database target are verified, and do not touch preserved local databases or owner data. Production export, erasure, media intake, scanner, backup and communication gates stay disabled.

The privacy-specific implementation and limitations are tracked in `docs/PHASE_9E_1_QA_REPORT.md`. Legal and operational policy approvals remain open. Stop at Phase 9E.1 review; do not begin Phase 9E.2.

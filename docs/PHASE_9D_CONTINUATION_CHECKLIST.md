# Phase 9D Campus Ambassador continuation checklist

This is the current resume point for the dedicated `feature/phase-9d-campus-ambassador` worktree. It is based on Phase 8 commit `f6b2fb1c5ee97fbee68a568cdf784215f7cbc96b`. The Phase 8 worktree and original Desktop checkout are separate and must remain untouched. No local database, Docker service, recovery archive, owner account, or production provider was used for this continuation.

## Current checkpoint

- Branch: `feature/phase-9d-campus-ambassador`.
- Workflow #11 baseline commit: `658f0ea0c3a97c754863cc4acd93bea7b29a0565`. The current correction set is based on that commit and is validated locally as recorded below.
- Phase 9D.1 foundation: source and hosted-QA configuration are prepared, but database/API/browser acceptance is pending.
- Phase 9D.2: source implementation is present in this branch. Its migration has not been applied or tested. Source checks below are the only validation claimed.
- New migration: `supabase/migrations/20261230010000_campus_ambassador_workspace.sql`.
- New rollback-only SQL file: `supabase/tests/database/phase_9d2_workspace_test.sql`.
- Migration inventory: 64 files. Current SQL test inventory: 12 files, 604 planned assertions after adding two Phase 9D.1 lifecycle checks. The pre-existing 510 assertions are retained. Counts are source inventory, not executed results.
- Application intake and campaign/task publication remain private-feature-flag disabled by default. No UI or API function in this change enables those flags.
- The manual GitHub workflow is configured for this dedicated branch only. Do not dispatch it automatically. Database and browser acceptance need the owner’s manual workflow dispatch.

## Workflow #11 targeted corrections

Run #11 ([52800692728](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52800692728), tested commit `658f0ea0c3a97c754863cc4acd93bea7b29a0565`) produced 601/602 SQL assertions, including 53/54 for Phase 9D.1 and 38/38 for Phase 9D.2. REST/Storage passed 46/46, notifications passed 5/5, and focused Playwright passed 7/9. Lint, typecheck and production build passed. The two browser failures were the outdated administrator overview expectation and a serious `aria-prohibited-attr` violation on `/explore`. The database-lint diagnostic was unavailable, and the dependency audit identified `minimatch` 11.0.13 under `@typescript-eslint/typescript-estree` 8.76.0. The advisory fixes this range in 11.0.25.

Corrections in the current source change:

- The Phase 9D.1 rollback-only SQL test now asserts that an open cohort cannot activate directly, closes applications through the authorized lifecycle RPC, then activates the programme and cohort in order. Its planned count is 56, bringing the source inventory to 604. Lifecycle enforcement and training/membership gates are unchanged.
- The administrator browser expectation now checks the actual overview heading and confirms the disabled intake and campaign/task states together. No feature flag or authorization behavior changed.
- The Explore loading fallback now uses `role="status"` for its accessible name and busy state. The existing axe test remains enabled.
- Isolated database lint now requests Supabase CLI JSON output. The safe diagnostic parser reads the CLI `Result` and `Issue` structure, preferring error-level findings, and emits only function, line and SQLSTATE/category metadata. Raw SQL, message, hint and context fields remain excluded. The current installed CLI help confirms `--output-format json` is supported. The two new migrations were reviewed at source level; no additional lint defect is established without executing `plpgsql_check` against the hosted disposable database.
- The dependency advisory is resolved in the lockfile. `npm explain minimatch --all` identified `@typescript-eslint/typescript-estree@8.76.0` declaring `minimatch: ^11.0.1`. The first registry lookup failed with `ENOTFOUND`, then the narrowly scoped network retry to the official npm registry succeeded. `npm update minimatch --package-lock-only --ignore-scripts --no-audit --no-fund` selected 11.0.31, updated only that nested dependency and its refreshed nested dependency ranges, and left `package.json` plus the separate root minimatch 3.1.5 unchanged. The lockfile’s 11.0.31 tarball URL and integrity were confirmed against `npm view minimatch@11.0.31`. Package-lock-based `npm audit` then reported zero vulnerabilities.

Actual source validation for this correction set:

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

The next owner-dispatched hosted run should use the manual **Zevunio isolated QA** workflow on `feature/phase-9d-campus-ambassador` with the **focused** scope. It should report nine focused browser tests, run the retained database, REST/Storage and notification checks under the existing marker and loopback guards, and stop the disposable project as before. Focused success is not full Phase 9D.1/9D.2 acceptance. A full hosted workflow is still required after focused defects are resolved.

## Phase 9D.1 — foundation and pending acceptance

| Work item | Status | Files and evidence | Next action / blocker |
| --- | --- | --- | --- |
| Private programme, cohort, versioned policy, canonical campus capacity, application, history and membership schema | Implemented, database untested | `20261230000000_campus_ambassador_programme_foundation.sql`; 56 planned assertions in `phase_9d_campus_ambassador_test.sql`, including an invalid open-to-active transition denial | Apply the whole chain only to the manually authorized, independently marker-verified hosted synthetic QA project. |
| Current verified-student eligibility, capacity-safe selection, admin review, scoped membership permissions and audit | Implemented, security tests unexecuted | Foundation migration and 56-assertion test | Run the full database, REST/Storage and focused browser group. Do not treat static checks as proof of RLS or transaction behavior. |
| Intake disabled by default and no student flag enablement | Implemented, database assertion unexecuted | Foundation migration; admin settings in `/admin/ambassadors` | Verify flag default and API denial in hosted QA. Live recruitment remains out of scope. |
| Manual-only hosted QA branch allowance, pinning and public-data-only fixture rules | Workflow #11 ran under the existing isolation guards | `.github/workflows/zevunio-qa.yml`, preflight and isolated runner; run #11 used the tested baseline commit recorded above | Dispatch one focused workflow for these corrections, then one full acceptance workflow if focused checks pass. |
| Source-level checks | Passed for the current correction set | QA diagnostics 30/30; QA isolation 11/11; review communications 14/14; auth-header 5/5; Mailpit-message 4/4; lint zero errors with one existing warning; typecheck and webpack build passed | Stateless/source checks do not establish migration, RLS, browser runtime or hosted lint behavior. |
| Database lint and all 604 SQL assertions | Pending hosted rerun | 64 migration files, 12 SQL files, 604 planned assertions. Run #11 baseline was 601/602, with the single failure in assertion 41 of the Phase 9D.1 file. | Hosted disposable QA only. No local DB command or reset. |
| REST/Storage authorization and focused recruitment/ambassador browser workflows | Baseline passed REST/Storage 46/46; Playwright 7/9 | Run #11 had the administrator overview expectation failure and the `/explore` axe violation; their source fixes are not yet browser-validated. | Hosted QA only. Retain all existing 510 SQL assertions and security checks. |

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
| New database tests | Hosted baseline passed, correction rerun pending | `phase_9d2_workspace_test.sql` | Run #11 reported 38/38 for this file. The full current source chain contains 604 planned SQL assertions. |
| Focused browser tests | Two source corrections applied, rerun pending | `tests/e2e/phase9d-ambassadors.spec.ts` and Explore loading fallback | Run #11 reported 7/9 focused browser tests. Source discovery lists three tests in the ambassador file. No browser scenario has been rerun locally. |
| Source lint, strict TypeScript and production build | Passed in this continuation | New and modified application/test/config files | Lint passed with zero errors and one pre-existing warning; `npm run typecheck` and `npm run build` passed. Database-backed routes remain unvalidated until hosted QA. |

## Hosted QA dispatch procedure

1. Confirm the pushed branch is `feature/phase-9d-campus-ambassador` and its SHA matches the reviewed commit.
2. In GitHub Actions, open **Zevunio isolated QA**, select **Run workflow**, choose `feature/phase-9d-campus-ambassador`, and select the focused scope first. This is a manual action by the owner. Do not select an Android workflow.
3. The workflow must retain read-only repository permissions, pinned actions, a fresh hosted disposable project, independent marker verification, loopback-only service bindings, public-data-only institution fixtures and synthetic accounts. Stop if GitHub prompts for paid runners or any guard fails.
4. Review database inventory, all 604 SQL assertions, REST/Storage checks, application checks and the focused 9D browser cases. Record the actual workflow URL and failures. Do not call 9D.1 or 9D.2 validated from the existence of a workflow file. If focused QA passes, run the full acceptance workflow once.

## Scope and unresolved gates

- No application intake, campaign publishing, task assignment or real ambassador recruitment is enabled.
- Programme access is currently restricted to platform administrators. A separate programme-staff assignment and programme-local authorization model is not present. Do not grant staff global admin roles as a workaround.
- Upcoming task-deadline notification scheduling and programme announcement delivery remain unimplemented. Existing transaction notifications are in-app only; Brevo, Telegram and WhatsApp remain disabled.
- Evidence files, photos, classmate identity details, contact lists and unredacted attendance sheets are unsupported and must not be requested.
- Referral attribution, campaign links/QR codes, conversion analytics, fraud reconciliation and Campus Impact Score are Phase 9D.3, not part of this change.
- Phase 9D.4 recognition/partnerships, 9D.5 Flutter, 9D.6 complete privacy/security/mobile acceptance and 9D.7 controlled pilot remain pending. Preserve future Open Source Collaboration and networking requirements.
- No public deployment, provider activation, paid resources, Android workflow, local Docker/Supabase action or shared-database migration is authorized by this continuation.

## Next task

The dependency advisory is resolved in `package-lock.json` and the requested stateless checks passed. The owner’s next action is a manual focused hosted QA dispatch against the pushed correction commit. If that passes, run one full hosted acceptance workflow. Do not start Phase 9D.3 or call Phase 9D.1/9D.2 fully accepted before hosted database/API/browser evidence exists.

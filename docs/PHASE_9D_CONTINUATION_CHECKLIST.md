# Phase 9D Campus Ambassador continuation checklist

This is the current resume point for the dedicated `feature/phase-9d-campus-ambassador` worktree. It is based on Phase 8 commit `f6b2fb1c5ee97fbee68a568cdf784215f7cbc96b`. The Phase 8 worktree and original Desktop checkout are separate and must remain untouched. No local database, Docker service, recovery archive, owner account, or production provider was used for this continuation.

## Current checkpoint

- Branch: `feature/phase-9d-campus-ambassador`.
- Source implementation commit: `a657870f4e58a79dc28ac6194e2c55aae1c5cfee`; the dedicated remote branch matched this commit immediately after its push. A checklist-only follow-up records the owner handoff.
- Phase 9D.1 foundation: source and hosted-QA configuration are prepared, but database/API/browser acceptance is pending.
- Phase 9D.2: source implementation is present in this branch. Its migration has not been applied or tested. Source checks below are the only validation claimed.
- New migration: `supabase/migrations/20261230010000_campus_ambassador_workspace.sql`.
- New rollback-only SQL file: `supabase/tests/database/phase_9d2_workspace_test.sql`.
- Migration inventory: 64 files. SQL test inventory: 12 files, 602 planned assertions after the 9D.2 file is included. The pre-existing 510 assertions are retained. Counts are source inventory, not executed results.
- Application intake and campaign/task publication remain private-feature-flag disabled by default. No UI or API function in this change enables those flags.
- The manual GitHub workflow is configured for this dedicated branch only. Do not dispatch it automatically. Database and browser acceptance need the owner’s manual workflow dispatch.

## Workflow #10 targeted QA findings and corrections

Run #10 (`52795491121`, tested commit `8c59def1b6e1d6043314c8d671a51996ecb934d2`) finished with 16/20 check groups passed. The existing SQL suite reported 510/510 passed. The new Phase 9D.1 test reported 34/54, Phase 9D.2 reported 37/38, REST/Storage reported 46/46 and notification checks reported 5/5. Playwright reported 60/63 with three failures. Lint, typecheck and webpack build passed. Database lint and dependency audit failed, but the available workflow log only supplied generic failure categories and no downloadable diagnostic artifacts.

Confirmed corrections prepared in this continuation:

- The Phase 9D.2 assertion now respects the existing shared `private` schema `USAGE` grant. It checks direct table privileges and selected internal helper execution privileges instead. The established schema grant is preserved.
- The Phase 9D.1 rollback-only SQL test resets the elevated role before reading private persisted state, then restores the authenticated administrator context before the next review RPC. The notification assertion includes the training-assignment notification added by the workflow.
- The ambassador browser login helper now uses the role-appropriate post-login route and waits for the signed-in state. This addresses the two observed login-navigation timeouts without increasing timeouts.
- The axe test still fails on any WCAG-tagged violation. It now adds a bounded route/rule/impact diagnostic to failure output. The reporter permits only normalized route, axe rule identifier and impact, with student-detail UUID routes collapsed. The exact axe violation from run #10 remains unknown because that run did not upload its browser attachment or test artifacts.
- The isolated runner now emits bounded database-lint and npm-audit diagnostics on failure. The database diagnostic allows a migration filename, routine name, line and SQLSTATE. The audit diagnostic allows package, severity, affected range and advisory identifier, or a tool/network error code. It does not print raw tool output. Focused browser coverage now includes the failed axe test and guards an exact nine-test inventory.

The local `npm audit` attempt in the Phase 9D worktree could not reach `registry.npmjs.org` (`ENOTFOUND`). This is a registry/DNS failure and does not establish whether the hosted audit failure was network-related or whether a vulnerability exists. No dependency or lockfile was changed. The exact hosted database-lint and audit causes remain unresolved until the updated safe diagnostics run. No local database, Docker service, workflow dispatch or Phase 9D.3 work was performed.

Stateless validation after these corrections passed: QA diagnostics 28/28, isolation guards 11/11, review communication 14/14, and auth-header checks 5/5. ESLint completed with zero errors and one existing unused-variable warning at `scripts/test-supabase-rest.mjs:585`. Strict typecheck and webpack production build passed. `git diff --check` passed. Playwright discovery listed exactly nine selected tests across five files. This `--list` result validates selection only; no browser scenario was run locally. No database lint, pgTAP, API/Storage, database-backed browser tests or workflow dispatch was performed in this continuation.

The next owner-dispatched hosted run should use the manual **Zevunio isolated QA** workflow on `feature/phase-9d-campus-ambassador` with the **focused** scope. It should report nine focused browser tests, run the retained database, REST/Storage and notification checks under the existing marker and loopback guards, and stop the disposable project as before. Focused success is not full Phase 9D.1/9D.2 acceptance. A full hosted workflow is still required after focused defects are resolved.

## Phase 9D.1 — foundation and pending acceptance

| Work item | Status | Files and evidence | Next action / blocker |
| --- | --- | --- | --- |
| Private programme, cohort, versioned policy, canonical campus capacity, application, history and membership schema | Implemented, database untested | `20261230000000_campus_ambassador_programme_foundation.sql`; 54 planned assertions in `phase_9d_campus_ambassador_test.sql` | Apply the whole chain only to the manually authorized, independently marker-verified hosted synthetic QA project. |
| Current verified-student eligibility, capacity-safe selection, admin review, scoped membership permissions and audit | Implemented, security tests unexecuted | Foundation migration and original 54-assertion test | Run the full database, REST/Storage and focused browser group. Do not treat static checks as proof of RLS or transaction behavior. |
| Intake disabled by default and no student flag enablement | Implemented, database assertion unexecuted | Foundation migration; admin settings in `/admin/ambassadors` | Verify flag default and API denial in hosted QA. Live recruitment remains out of scope. |
| Manual-only dedicated hosted QA branch allowance, pinning and public-data-only fixture rules | Pushed and statically checked, workflow unexecuted | `.github/workflows/zevunio-qa.yml`, `scripts/qa-github-preflight.mjs`, `scripts/qa-isolated-database.mjs`, `scripts/qa-isolated.mjs`, `scripts/test-qa-diagnostics.mjs`; remote head matched source commit `a657870f4e58a79dc28ac6194e2c55aae1c5cfee` immediately after its push | Owner must dispatch the workflow once. No workflow was dispatched during this continuation. |
| Source-level checks | Passed in this continuation | `npm run test:qa-diagnostics` 26/26; `npm run test:qa-isolation` 11/11; `npm run test:review-communications` 14/14; `npm run test:request-auth-header` 5/5; ESLint 0 errors with one existing unused-variable warning; strict typecheck passed; webpack build passed | These results are stateless/source checks only. They do not validate migration/RLS behavior or browser workflows. |
| Database lint and all 602 SQL assertions | Not run | 64 migration files, 12 SQL files, 602 planned assertions in current source inventory | Hosted disposable QA only. No local DB command or reset. |
| REST/Storage authorization and focused recruitment/ambassador browser workflows | Not run | Existing role and isolation harness plus the added 9D.2 Playwright cases | Hosted QA only. Retain all existing 510 SQL assertions and security checks. |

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
| New database tests | Authored, unexecuted | `phase_9d2_workspace_test.sql` | 38 planned structural/security assertions. The full chain now contains 602 planned SQL assertions. None of these 38 has passed until hosted execution. |
| Focused browser test | Authored, unexecuted | `tests/e2e/phase9d-ambassadors.spec.ts` | Includes public disabled state, student gate/admin disabled state, administrator route smoke and student denial. It is added to the focused hosted test selection. No browser test result is claimed. |
| Source lint, strict TypeScript and production build | Passed in this continuation | New and modified application/test/config files | Lint passed with zero errors and one pre-existing warning; `npm run typecheck` and `npm run build` passed. Database-backed routes remain unvalidated until hosted QA. |

## Hosted QA dispatch procedure

1. Confirm the pushed branch is `feature/phase-9d-campus-ambassador` and its SHA matches the reviewed commit.
2. In GitHub Actions, open **Zevunio isolated QA**, select **Run workflow**, choose `feature/phase-9d-campus-ambassador`, and select the normal full scope. This is a manual action by the owner. Do not select an Android workflow.
3. The workflow must retain read-only repository permissions, pinned actions, a fresh hosted disposable project, independent marker verification, loopback-only service bindings, public-data-only institution fixtures and synthetic accounts. Stop if GitHub prompts for paid runners or any guard fails.
4. Review database inventory, all 602 SQL assertions, REST/Storage checks, application checks and the focused 9D browser cases. Record the actual workflow URL and failures. Do not call 9D.1 or 9D.2 validated from the existence of a workflow file.

## Scope and unresolved gates

- No application intake, campaign publishing, task assignment or real ambassador recruitment is enabled.
- Programme access is currently restricted to platform administrators. A separate programme-staff assignment and programme-local authorization model is not present. Do not grant staff global admin roles as a workaround.
- Upcoming task-deadline notification scheduling and programme announcement delivery remain unimplemented. Existing transaction notifications are in-app only; Brevo, Telegram and WhatsApp remain disabled.
- Evidence files, photos, classmate identity details, contact lists and unredacted attendance sheets are unsupported and must not be requested.
- Referral attribution, campaign links/QR codes, conversion analytics, fraud reconciliation and Campus Impact Score are Phase 9D.3, not part of this change.
- Phase 9D.4 recognition/partnerships, 9D.5 Flutter, 9D.6 complete privacy/security/mobile acceptance and 9D.7 controlled pilot remain pending. Preserve future Open Source Collaboration and networking requirements.
- No public deployment, provider activation, paid resources, Android workflow, local Docker/Supabase action or shared-database migration is authorized by this continuation.

## Next task

The stateless source checks, staged-path review, commit and push are complete. The owner’s next action is the manual hosted QA dispatch above. After hosted results arrive, fix confirmed defects and re-run the affected checks. Do not start Phase 9D.3 or call Phase 9D.1/9D.2 fully accepted before hosted database/API/browser evidence exists.

# Phase 9A–9C production continuation checklist

## Consolidated QA correction checkpoint

Owner-reported hosted workflow [#52979485122](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52979485122) completed 18/21 groups, with 690 SQL assertions passed, one failed, 60 not executed, REST/Storage 46/46, notifications 5/5 and Playwright 65/67. The source corrections now contain 70 migrations and 14 rollback-only SQL files with 764 planned assertions. This is an inventory, not a runtime pass. The exact locked QR dependency needed by the growth test is absent from the linked install, so the test was run with integrity-verified copies from the local npm cache in a temporary directory. The initial sandboxed `next typegen` write was blocked; the retry succeeded with an authorized generated-output write.

Current stateless results in this continuation are QA diagnostics 37/37, QA isolation 11/11, campus growth 10/10, recognition 13/13, production privacy 3/3, strict TypeScript passed, webpack production build passed, ESLint passed with zero errors and two warnings, and `npm audit --audit-level=low` found zero vulnerabilities. The shared linked dependency directory lacks the locked `qrcode` packages, so the growth test and type/build checks used exact lockfile-integrity-verified temporary package copies. No package manifest or lockfile changed. The webpack build emitted a Tailwind content-glob warning while its temporary resolver symlink was under `src`; the symlink was removed. No database, Docker service, browser integration suite, or hosted workflow was run. See the matching entry in [RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md) and the detailed Phase 9D checkpoint in [PHASE_9D_CONTINUATION_CHECKLIST.md](PHASE_9D_CONTINUATION_CHECKLIST.md).

Checkpoint source branch: `feature/phase-9d-campus-ambassador`. This is an implementation and source-validation record only. No database, Docker, local app, hosted workflow, production provider or deployment was touched. No claim is made that Phase 8.1 or Phase 9D runtime acceptance is complete.

## TypeScript and source validation

| Item | Status and evidence | Remaining blocker / next action |
| --- | --- | --- |
| Diagnose full TypeScript memory footprint | `tsc --extendedDiagnostics --noEmit` previously completed in about 20 seconds using about 0.9 GiB. It reported unresolved installed `qrcode` despite exact locked `qrcode` 1.5.4 and `@types/qrcode` 1.5.6 in manifests. The inspected root inventory contained 338 project files: 207 `src`, 21 tests, 106 valid `.next/types`, and 4 root config/env files. No stale alternate generated directory was included. | The prior 4/6 GiB OOM was not reproduced and its historical cause remains unconfirmed. No strictness setting or source exclusion was changed. The worktree links `node_modules` to a shared incomplete dependency tree. |
| Strict TypeScript | `npm run typecheck` passed, including `next typegen` and root `tsc --noEmit`, using a temporary resolution overlay for the exact locked `qrcode` 1.5.4 and `@types/qrcode` 1.5.6 packages. The overlay was removed after validation. | No package resolution change is committed. Full database-generated types and runtime integration remain unvalidated at this checkpoint. |
| Production build | `npm run build` passed with the existing `next build --webpack` command. Webpack compiled in 66 seconds, Next's final TypeScript pass completed in 87 seconds, and all 21 static pages generated. | The Tailwind warning was emitted while the temporary qrcode resolution overlay was nested under `src`; that overlay was removed. Recheck with the eventual clean dependency install before treating it as a deployment warning. |
| ESLint / Flutter / unit tests | `npm run lint` passed with zero errors and one existing unused-variable warning in `scripts/test-supabase-rest.mjs:585`. `flutter analyze` reported no issues. `flutter test --no-pub` passed 53/53, including 4/4 new privacy/settings widget tests. | Browser/UI and authenticated database acceptance were not run. The temporary test run used synthetic UI state only. |
| Dependency audit and stateless tests | `npm audit --audit-level=low` reported 0 vulnerabilities. Nine stateless Node test commands passed 96/96, including privacy/config, QA diagnostics/isolation, communications, auth-header, Mailpit parsing, ambassador growth and recognition. Ambassador growth needed `NODE_PATH` to the exact locked QR package because the shared installed dependency tree is incomplete. | Dart/native package vulnerability scanning and device runtime tests remain outstanding. No dependency manifest or lockfile changed. |

## Privacy and account lifecycle

| Item | Status | Evidence / next action |
| --- | --- | --- |
| Web privacy center | Source implemented, static/source tests passed | `/settings/privacy` displays signed-in account email, non-public profile stance, existing notification/leaderboard/recognition controls, restrictions/appeals link, legal draft and owner-scoped request status. `test:production-privacy` passed 3/3. Browser/API integration was not run. |
| Flutter privacy center | Source implemented, widget-tested | `/settings/privacy` is linked from Settings, displays signed-in email and private-profile status, links existing notification/ambassador consent controls, and uses authenticated Supabase RPCs. Privacy/settings widget tests passed 4/4 and full Flutter tests passed 53/53. |
| Public deletion request page | Source implemented as `/account-deletion` | It accurately says current workflow only records a request. It is not evidence of store compliance. |
| Personal-data access request | Source implemented as private request intake | Export and fulfillment are not implemented. |
| Deletion request lifecycle | Source implemented, non-destructive | `20261231000000_account_privacy_requests.sql`, 37-assertion rollback-only test, idempotent submission, recent signed-auth check, owner status/cancel, admin review/decline and append-only history. No deletion executor, access restriction, retry worker, completion notification or backup tombstone exists. |
| Full erasure policy and acceptance | Not implemented | Approve field-specific erasure/anonymization/retention, legal holds, relational/Storage cleanup, backup handling, retries, completion notification and synthetic end-to-end tests. This remains a critical public-launch blocker. |
| Data inventory | Documented as a source-informed proposal | `docs/PRODUCTION_DATA_INVENTORY_AND_ERASURE.md`. Final catalog/FK/storage/vendor verification and legal review remain. |
| Profile/notification/recognition consent | Existing controls linked | Profile remains non-public. Notification and Campus Ambassador consent stay in their current feature-specific screens. Consolidated consent matrix and legal approval remain. |
| Age/consent policy | Adult-only provisional gate preserved | `docs/AGE_ELIGIBILITY_DECISION_REGISTER.md`. No real under-18 support or default DOB collection. Counsel must review Indian legal applicability and staged DPDP Rules commencement. |
| Support/contact details | Unresolved | No address/email/organization identity invented. Owner must supply approved public contact and support operator. |

## Security and operations

| Item | Status | Evidence / next action |
| --- | --- | --- |
| Production config validator | Source implemented, 5/5 unit tests passed | `scripts/validate-production-config.mjs`; requires HTTPS, origins, non-placeholder public/server key values, operational references/attestations and disabled communication/media/erasure/ambassador flags. It does not display secret values or connect to services. |
| Health/readiness endpoints | Source implemented, deliberately minimal | `/api/health` is process liveness only. `/api/ready` verifies only public environment presence, not database or worker availability. External dependency monitoring is not configured. |
| Auth/security review | Documented | Existing `getClaims`, live role/RLS, origin, no-store, redirect, upload, private media and secret boundaries preserved. MFA, distributed rate limiting, production abuse controls, trusted proxy and independent security assessment remain. |
| CSP | Not production-enforced | Existing candidate browser test is injected report-only only. Run production-like compatibility scan and report-only collection before enforcement. |
| Media/malware | Intake stays disabled in production | Existing byte/signature/decode/private-storage checks remain. No malware scanner integrated. Decide quarantine, scanner fail-closed behavior, rate limits, audit and response. |
| Retention | Existing document worker/source reviewed | Reviewed 7-day and unreviewed 30-day windows remain provisional. Profile photo, opportunity poster, account erasure, backups and hosted scheduler need policy/operations. |
| Deployment architecture | Documented, no provider selected | `docs/PRODUCTION_OPERATIONS.md` compares paid Node host + Supabase candidate, Cloudflare compatibility work, and self-host responsibilities. No procurement/deployment. |
| Backup/DR | Proposed only | RPO ≤24h and RTO ≤8h are unapproved targets. Need database + Storage coverage, encryption custody, restore rehearsal and erasure replay. Existing recovery data unchanged. |
| Notifications | Existing providers remain disabled | Review queue/quota/consent/docs; no worker/provider activated. Ambassador reminder/announcement jobs remain gated until consent and schedule decisions. |
| Monitoring/incident response | Runbook proposed | No monitoring resource or incident contact configured. Use `docs/PRODUCTION_OPERATIONS.md`; assign owner and rehearse response before launch. |
| Public legal pages | Drafts implemented | `/legal/{privacy,terms,community-guidelines,student-verification,cookies,referral-terms,ambassador-code,certificate-terms,accessibility,support}`. All explicitly marked drafts/setup required. No compliance claim. |
| Android release | Checklist documented | See `docs/ANDROID_RELEASE_CHECKLIST.md`. Native runtime, signing, links and data-safety review pending. |
| iOS release | Checklist documented | See `docs/IOS_RELEASE_CHECKLIST.md`. Xcode/runtime, signing and account deletion acceptance pending. |

## Database and acceptance inventory

- Current source inventory: **70 migrations, 14 SQL test files, 764 planned pgTAP assertions**. The root-correction migration contributes 13 planned assertions; all 764 remain pending isolated database execution in this correction cycle.
- New privacy SQL has not been applied to any database and its 37 pgTAP assertions have not executed.
- No generated database types were changed manually. Regenerate only from an explicitly authorized disposable database after owner authorization and marker verification.
- No DB lint, pgTAP, REST/Storage, Playwright, retention integration, local Docker, Supabase, hosted Actions or native integration was run here.
- The 49/49 Flutter, 65/65 source, and prior QA results from the owner request are historical baseline only.

## Required order for next continuation

1. Source tests, Flutter tests/analyze, ESLint, exact-lock typecheck, webpack build and npm audit passed at this checkpoint. Review the current diff and run a secret scan before committing. Gitleaks is not installed in this environment.
2. Review the migration/test file statically, then obtain isolated QA authorization before applying or running it. Keep shared database untouched.
3. Run the existing complete marker-verified backend/browser acceptance only once after source checks pass and new SQL/API tests are in its inventory.
4. Implement an approved full erasure executor only after policy decisions and test plan are signed off.
5. Complete native Android and iOS workflows on authorized devices; no store claim based on widget/static checks.
6. Obtain privacy/legal, security, hosting, backup, support, budget and release owner decisions before deployment or beta.

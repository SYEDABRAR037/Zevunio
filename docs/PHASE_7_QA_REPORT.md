# Phase 7 QA report

## Scope and environment

Phase 7 notifications, deadline reminders, personalized opportunity alerts and local email delivery were validated against the marker-verified disposable `ZevunioPhase41QA` environment only (Supabase API `127.0.0.1:56321`, PostgreSQL `127.0.0.1:56322`, app `127.0.0.1:3300`, Mailpit `127.0.0.1:56324`). The clean preparation reset only that synthetic QA database. The shared local app/database on ports 3000/54321/54322 were not reset, migrated or signed into during this work.

## Final result

The clean isolated runner completed **15/15 steps** with no failed steps:

| Check | Result |
| --- | --- |
| Database lint | Passed; no lint findings |
| pgTAP | **388/388 assertions passed** across five files |
| Institution importer | **3/3 checks passed** |
| REST and Storage authorization | **44/44 passed** |
| Notification worker integration | **5/5 checks passed** |
| Academic catalogue | Passed; 89 courses, 14 higher-secondary streams, 301 specialisations |
| Search matrix | **52/52 assertions passed** |
| Generated database types | Passed; generated in the isolated database and synchronized to source |
| Retention integration | Passed; confirmed deletion/retry and orphan cleanup checks |
| ESLint | Passed |
| Strict TypeScript | Passed |
| Webpack production build | Passed |
| `npm audit` | Passed; 0 vulnerabilities |
| Playwright | **44/44 passed** in the clean final runner, one worker |
| Opportunity scale performance | Passed at 1k, 5k, 10k, 25k and 50k synthetic opportunities |

The browser suite reported no failing tests. It covered all legacy scenarios plus notification inbox, unread filtering, read persistence, mark-all, account isolation, preference persistence, default-off optional email and opportunity alerts, role-specific notices and local Mailpit access. The preference default was corrected to opt-in (`false`) and locked by database and browser assertions. Automated axe checks on representative public, student and administrator pages passed. These checks do not constitute full WCAG conformance or assistive-technology testing.

## Notification operation measurements

Measured over seven sequential authenticated/local API samples after a warm-up. Inbox operations used 120 synthetic notification rows for one synthetic account. Reminder scheduling used a currently discoverable synthetic opportunity with no prior bookmark or queued jobs. Worker runs used synthetic-only recipients and no external mail delivery.

| Operation | Median | p95 | Conditions |
| --- | ---: | ---: | --- |
| Inbox list, 20 rows | 2.91 ms | 5.44 ms | User-scoped, non-archived list |
| Unread count | 2.90 ms | 2.96 ms | User-scoped exact count |
| Mark all read | 6.04 ms | 7.17 ms | 120 rows |
| Saved-opportunity reminder enqueue | 5.48 ms | 5.88 ms | Insert bookmark; DB trigger schedules reminders |
| In-app due-job processing | 821.82 ms | 839.42 ms | Service RPC; access and eligibility rechecked |
| Email claim and digest body composition | 546.71 ms | 562.26 ms | Service RPC; synthetic digest claim, no SMTP send |
| Personalized alert fan-out | 1,372.84 ms | 1,389.52 ms | One event, candidate batch limit 100; live access/eligibility checks |
| Digest scheduler scan | 2.26 ms | 4.06 ms | Outside the configured 08:00 timezone window; no digest queued |

The worker and fan-out measurements include local loopback/API overhead and current eligibility rechecks. The p95s show that fan-out and in-app dispatch are the expensive notification operations in this small QA fixture; they are not production capacity guarantees. Actual 08:00 daily/weekly scheduling was not observed in this run. Digest claim-time composition was exercised separately. Consider a production-like benchmark and worker profiling before setting delivery SLOs.

## Opportunity discovery performance

The same local authenticated benchmark was repeated at each dataset size with seven samples per operation after warm-up. Values are loopback measurements, not production SLAs. Prior values are from the preceding isolated run against the same synthetic workload. Percentage changes are descriptive only; local load and cache state vary between runs and the differences are not attributed solely to a code change.

| Synthetic rows | Radar p95 previous → current | Keyword p95 previous → current | Combined filters | Pagination | Details | Saved list | Dashboard bundle |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 174.53 → 242.90 ms | 148.22 → 165.04 ms | 137.88 → 114.20 ms | 139.92 → 123.32 ms | 66.69 → 46.67 ms | 6.87 → 4.07 ms | 103.06 → 97.84 ms |
| 5,000 | 205.54 → 177.00 ms | 397.45 → 168.78 ms | 137.67 → 116.29 ms | 237.36 → 134.03 ms | 55.45 → 51.96 ms | 3.84 → 3.72 ms | 231.74 → 155.29 ms |
| 10,000 | 361.59 → 185.54 ms | 1,750.85 → 559.60 ms | 346.58 → 109.80 ms | 246.07 → 182.23 ms | 50.72 → 59.06 ms | 4.50 → 3.54 ms | 395.38 → 225.63 ms |
| 25,000 | 368.72 → 313.66 ms | 684.36 → 703.06 ms | 130.16 → 124.29 ms | 242.36 → 252.76 ms | 44.40 → 58.25 ms | 4.40 → 3.44 ms | 688.96 → 438.87 ms |
| 50,000 | 604.37 → **468.70 ms** | 1,206.87 → **959.44 ms** | 172.12 → 167.03 ms | 413.60 → 422.53 ms | 63.54 → 70.80 ms | 4.02 → 3.91 ms | 844.50 → 839.32 ms |

At 50,000 rows, Radar p95 was 468.70 ms across seven measured requests after warm-up, within both the 1,000 ms initial and 500 ms preferred local engineering targets for this run. It was 5.6% slower than the immediately preceding 443.66 ms run, while keyword p95 improved about 1.1%. The 25,000-row keyword and pagination p95s and some small-dataset measurements were slower in this run. This variability and seven-sample size do not establish a stable SLO. Values are sensitive to query cache, container contention and network scheduling; no production-ready performance claim is made.

The representative 50,000-row discovery query plan used 2,434 shared buffer hits and zero reads (execution 10.637 ms, planning 2.840 ms). The authenticated recommendation RPC plan reported 26,014 shared buffer hits, zero reads and 346.470 ms execution. Full Radar p95 was 468.70 ms. Local database buffers were warm; these plans do not show cold-start behavior.

## Defects and corrections during validation

1. The first notification pgTAP run attempted to create organiser verification data by directly inserting a row, bypassing the supported upload-reservation lifecycle. The fixture now creates the pending verification through the documented synthetic reservation/record path and reviewer function. Existing security assertions remain intact.
2. A worker test used the wrong Node assertion overload for checking the captured Mailpit message. It now uses a boolean assertion against the synthetic recipient address.
3. A legacy Phase 6 browser case referred to a stale report-queue fixture label. It now uses the current deterministic fixture text. The full 44-test suite passed after the correction.
4. Added a marker-gated notification benchmark script and full-runner step. It creates only namespaced synthetic inbox/job/event rows, restores synthetic preferences, and writes results under ignored `.qa/phase-4.1-isolated/`.
5. The first final browser run exposed a preference-default mismatch: optional personalized opportunity emails were initially enabled by default. The migration default, server fallback and tests now consistently make them opt-in; the clean rerun passed 388/388 pgTAP and 44/44 Playwright tests.

No RLS policies or verification, profile-completion, eligibility, moderation or ownership gates were weakened.

## Migration and integration status

The disposable environment applied the complete migration chain, including the Phase 7 migrations:

- `20261219010000_notifications_and_delivery_queue.sql`
- `20261219020000_notification_worker_rpc_and_digests.sql`
- `20261219030000_organisation_and_operations_notifications.sql`
- `20261219040000_discovery_query_optimisation.sql`

The shared local development database was not changed. The CLI showed five pending migrations. An attempt to apply them with local-only `supabase migration up` was rejected by automatic approval review because it did not consider this transcript specific owner authorization for mutating the shared database containing owner data. Aggregate row counts for every public table and counts for every Storage bucket were unchanged across the rejected attempt. The owner must explicitly approve applying those five forward migrations to the regular local database before that integration can be completed. No remote database or paid resource was used.

The shared database's existing unmatched organiser-verification integrity issue was checked with aggregate-only queries: 44 rows have no canonical organisation, 25 are currently marked approved, and none has a matching organisation member, opportunity or invitation. The pre-Phase-7 shared helper returns true for the 25 approved orphan IDs, but this predicate does not itself create membership or ownership. Synthetic pgTAP coverage confirms that a missing canonical organisation cannot acquire membership, create an invitation, manage the organisation, create a listing/draft or read organisation analytics. The validated migration `20261219000000_require_canonical_organisation_for_verification.sql` closes the helper-level orphan case in the isolated project; the 44 shared rows were neither selected by ID nor changed. They remain unresolved data-quality debt pending the required shared migration approval.

## Evidence and limitations

- Ignored full-runner summary: `.qa/phase-4.1-isolated/qa-summary.json`.
- Ignored notification benchmark: `.qa/phase-4.1-isolated/project/notification-performance.json`.
- Ignored opportunity benchmark: `.qa/phase-4.1-isolated/performance.json`.
- Playwright HTML report and screenshots: `.qa/phase-4.1-isolated/project/playwright-report/` and `.qa/phase-4.1-isolated/project/test-results/`.
- The shared application at `127.0.0.1:3000` was not accepting connections at the final smoke-check, so regular-local browser availability remains blocked pending Phase 7 schema integration and app restart.
- Screenshots, traces, local credentials, benchmark fixtures and Mailpit messages are local-only and excluded from Git.

Production still needs an approved notification retention and account-erasure policy, hosted scheduler/worker deployment, monitoring and alerting, provider configuration, delivery retry/duplicate handling review, email-template/content review, and production privacy/security review. The notification worker has no hosted schedule and local Mailpit is not production email infrastructure. The Phase 7.1 referral and Z Points feature remains roadmap-only.

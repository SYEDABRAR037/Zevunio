# Opportunity search performance investigation

Updated 2026-12-28. This report covers the isolated Phase 8.1 backend search task only. It does not represent Android, iOS or production performance validation.

## Environment and safety

- Project: marker-verified disposable `ZevunioPhase41QA`
- Supabase API: `127.0.0.1:56321`
- PostgreSQL: `127.0.0.1:56322`
- QA web app: `127.0.0.1:3300`
- Baseline and final application data count: 57 opportunity rows
- Benchmark fixtures used a unique per-run title prefix and synthetic `.invalid` URLs
- The regular database at port 54322 was not queried, reset or migrated
- No emulator, Xcode or mobile build was started

The full matrix used one discarded warm-up and seven measured authenticated requests per operation and scale. It exercised Opportunity Radar, keyword search, combined filters, pagination, opportunity details, saved opportunities and the dashboard bundle. The focused keyword-only run used the same seven-sample method at 1,000, 5,000, 10,000, 25,000 and 50,000 rows.

## Confirmed query cause

Before the change, the exact authenticated recent-sort search at 50,000 rows intermittently returned PostgreSQL `57014` under the existing 8-second API statement timeout. A seven-sample focused baseline completed at 1k through 25k and reproduced the timeout at 50k.

The retained pre-change nested `auto_explain` plan showed 49,943 matches. The synthetic search phrase appears in nearly every benchmark description, so this workload requires processing a very broad candidate set. PostgreSQL estimated 3,543,000 rows at the `WindowAgg` and observed 49,943. The `count(*) over()` pass fed a top-N sort and spilled temporary data. The pre-change plan reported 831 temporary blocks read and 1,865 written. It did not use the opportunity search-document GIN index. The broad match and text alternatives under `OR` make index use unlikely to reduce work for this deliberately near-universal query.

The timeout was not caused by stale opportunity statistics. The benchmark runs `ANALYZE public.opportunities` after each scale. Planner underestimation of the materialized filtered CTE remains visible in the post-change plan.

## Change

Forward-only migration `20261228000000_opportunity_search_defer_nonrecommended_scoring.sql` updates `public.search_opportunities` in the isolated project only.

- Exact candidate totals are calculated separately from page sorting, removing the full-result count window.
- Recommendation scoring remains part of ordering for `recommended` searches.
- `recent`, `closing` and `upcoming` sorts skip full-candidate score arithmetic and calculate the returned score for the bounded page.
- Search filters, exact total counts, result payloads, score values, stable tie-breakers, pagination and result explanations remain intact.
- The function remains `SECURITY INVOKER`, uses an empty `search_path`, requires the current `private.can_discover_opportunities()` gate and reads through `public.discoverable_opportunities` with existing RLS.
- No timeout, grant, policy, eligibility predicate or opportunity visibility rule changed.

The migration is present in the feature branch and was applied to the marker-verified QA database. It was not applied to the shared local database. Any shared-local integration requires a separate owner authorization and recovery procedure. A rollback must be a new forward migration restoring the prior function definition. Do not delete migration history or reset an existing database.

## Nested plan comparison

| Evidence | Before | After |
| --- | ---: | ---: |
| Query and dataset | Authenticated keyword search, 50,000 opportunities | Same |
| Matching candidates | 49,943 | 49,943 |
| Nested plan duration | 811.394 ms | 426.418 ms |
| WindowAgg | Present, 49,943 actual rows | Absent |
| Large candidate estimate | 3,543,000 estimated, 49,943 actual | 1,256 estimated, 49,943 actual |
| Temporary blocks read | 831 | 683 |
| Temporary blocks written | 1,865 | 1,189 |
| Shared buffer reads | 0 | 0 |
| Opportunity search-document GIN index | Not used | Not used |

The post-change plan still materializes and scans the candidate CTE for exact count and ranking. It still spills temporary blocks. The fixed result limit keeps the final output bounded, while exact count semantics still require examining the full match set. The plan comparison is from single diagnostic executions and is directional rather than a repeated latency distribution.

The captured post-change plan contains 7 `Sort` nodes, 4 `Hash Join` nodes, 14 `Nested Loop` nodes, 24 `Bitmap Heap Scan` nodes, and 8 sequential scans over small lookup relations. It uses `opportunities_category_deadline_idx` plus the opportunity-interest, skill and eligibility relationship indexes. No GIN search-document index appears in this plan. The materialized `candidates` CTE is scanned for both the exact count and page ranking, and its estimate is 1,256 versus 49,943 actual rows. The query still performs exact-count and ordering work across the broad match set, which is consistent with the remaining temporary I/O and variable API tail latency.

Authorization was checked at the definition and catalog level as well as in the query path. `search_opportunities` is `SECURITY INVOKER`, checks `private.can_discover_opportunities()`, and selects through the `security_invoker` `public.discoverable_opportunities` view. The view retains current verification, complete-profile, restriction, publication, moderation, deadline and event-state predicates. The base opportunity table retains RLS and its eligibility policy. The nested plan does not provide a trustworthy standalone count or latency attribution for each SQL helper evaluated through RLS, so this investigation does not claim that eligibility or RLS helper evaluation was proven to be a dominant cost. Those gates were not bypassed or altered.

Redacted local evidence is retained under the ignored `.qa/phase-4.1-isolated/` directory. The saved plan summary includes query-shape flags and plan statistics only. It does not contain account credentials, private student data or raw identity evidence.

## Focused keyword-only measurements

Each cell shows median / p95 in milliseconds from seven measured requests. The final 50k run completed all seven requests.

| Opportunities | Before median / p95 | After median / p95 |
| ---: | ---: | ---: |
| 1,000 | 183.71 / 223.26 | 154.66 / 339.67 |
| 5,000 | 148.99 / 154.39 | 224.19 / 292.59 |
| 10,000 | 167.79 / 176.42 | 633.24 / 784.14 |
| 25,000 | 289.81 / 581.38 | 335.20 / 756.20 |
| 50,000 | `57014` timeout in the seven-sample baseline | 365.12 / 411.42 |

At 50k, a separate single authenticated diagnostic request returned 12 rows and `total_count=49,943` in 867.45 ms. Its nested SQL plan took 426.418 ms. A single request is not a p95 measurement.

## Full discovery matrix

Each cell shows median / p95 in milliseconds from seven measured requests. Historical baseline values through 25k are copied from the prior full matrix. The earlier 50k matrix stopped at the keyword timeout, so no baseline values are available for 50k. These runs use the same fixture characteristics and measurement harness, but they were not captured under identical machine load. Small-scale differences should not be attributed solely to the migration.

| Opportunities | Operation | Historical median / p95 | Final median / p95 |
| ---: | --- | ---: | ---: |
| 1,000 | Radar | 194.40 / 212.29 | 146.23 / 194.37 |
| 1,000 | Keyword | 155.62 / 163.68 | 147.59 / 255.78 |
| 1,000 | Combined filters | 109.18 / 120.99 | 165.56 / 223.72 |
| 1,000 | Pagination | 110.32 / 122.40 | 196.78 / 509.07 |
| 1,000 | Detail | 51.73 / 53.85 | 85.05 / 228.65 |
| 1,000 | Saved opportunities | 4.65 / 5.62 | 8.41 / 9.32 |
| 1,000 | Dashboard bundle | 108.01 / 120.44 | 224.18 / 510.84 |
| 5,000 | Radar | 210.37 / 375.16 | 305.95 / 601.39 |
| 5,000 | Keyword | 164.55 / 203.73 | 211.72 / 332.75 |
| 5,000 | Combined filters | 126.38 / 142.44 | 148.50 / 299.76 |
| 5,000 | Pagination | 142.26 / 195.36 | 223.16 / 573.95 |
| 5,000 | Detail | 51.93 / 59.30 | 127.06 / 416.31 |
| 5,000 | Saved opportunities | 6.87 / 9.51 | 12.26 / 31.08 |
| 5,000 | Dashboard bundle | 153.57 / 164.09 | 269.05 / 707.67 |
| 10,000 | Radar | 220.69 / 340.55 | 240.66 / 422.86 |
| 10,000 | Keyword | 645.20 / 691.60 | 304.86 / 671.27 |
| 10,000 | Combined filters | 115.19 / 134.54 | 164.40 / 203.89 |
| 10,000 | Pagination | 163.33 / 189.79 | 325.01 / 740.98 |
| 10,000 | Detail | 69.23 / 96.89 | 72.39 / 104.31 |
| 10,000 | Saved opportunities | 4.23 / 5.94 | 5.19 / 5.94 |
| 10,000 | Dashboard bundle | 236.28 / 278.22 | 307.38 / 414.37 |
| 25,000 | Radar | 317.75 / 428.02 | 327.47 / 405.66 |
| 25,000 | Keyword | 717.07 / 812.26 | 328.61 / 451.80 |
| 25,000 | Combined filters | 156.80 / 190.25 | 210.84 / 423.99 |
| 25,000 | Pagination | 264.68 / 304.25 | 233.22 / 246.73 |
| 25,000 | Detail | 57.91 / 107.31 | 83.06 / 91.59 |
| 25,000 | Saved opportunities | 4.24 / 6.43 | 4.11 / 5.37 |
| 25,000 | Dashboard bundle | 471.92 / 611.56 | 500.47 / 570.79 |
| 50,000 | Radar | Not recorded, baseline run timed out | 2,574.17 / 4,932.79 |
| 50,000 | Keyword | `57014`, no timing | 2,279.67 / 3,981.20 |
| 50,000 | Combined filters | Not recorded | 358.31 / 1,981.75 |
| 50,000 | Pagination | Not recorded | 612.32 / 2,473.15 |
| 50,000 | Detail | Not recorded | 251.43 / 370.99 |
| 50,000 | Saved opportunities | Not recorded | 22.41 / 52.01 |
| 50,000 | Dashboard bundle | Not recorded | 1,239.68 / 1,536.02 |

The complete final matrix had no API failures at any scale and no SQLSTATE `57014`. At 50k, all operations stayed below the existing 8-second statement timeout. However, the 50k full-matrix keyword p95 was 3.981 seconds, well above the preferred one-second target. The separate focused 50k keyword p95 was 411 ms. The gap between these two runs is substantial and its cause is not proven. Performance is therefore not accepted as stable at the preferred target.

## Validation performed

- Isolated migration application: passed, migration ledger contains `20261228000000`
- Database lint: passed, no schema errors
- pgTAP: 457/457 passed across six SQL test files
- Institution importer regression: four checks passed after correcting two stale assertions about the current curated CSV aliases and the temporary Wikidata fixture filename
- REST and Storage authorization suite: 44/44 passed
- Opportunity search/filter matrix: 52/52 passed
- Institution search: 17/17 passed, p50 323.4 ms and p95 499.3 ms
- Local database TypeScript type generation: passed in the isolated source copy. The RPC signature did not change
- Node syntax checks for modified JavaScript: passed
- Full repository ESLint did not finish. The root command remained at zero CPU for nearly two minutes and was stopped. The isolated-copy ESLint attempt also did not finish within the bounded check window
- Strict typecheck reached Next route-type generation but `tsc --noEmit` remained idle for over a minute and was stopped. No application TypeScript was changed
- Production build was not run because application source and TypeScript types were unchanged

The benchmark runner was syntax-checked after its bounded plan-log parser and cleanup verification changes. The exact post-change plan was recovered from the already-emitted isolated logs without repeating the 50k load.

## Remaining performance work

- The timeout did not recur in the final full matrix, but the full-matrix 50k keyword p95 remains above one second and varied sharply from the focused run
- The candidate estimate remains far below the observed match count and temporary IO remains
- Full-text GIN index use is still absent for this near-universal query under its broad text `OR` predicates
- No further tuning is justified from a single unstable local full-matrix run. Repeat one controlled workload only after confirming host load and database maintenance conditions
- The provisional performance result is local loopback evidence and is not a production capacity guarantee

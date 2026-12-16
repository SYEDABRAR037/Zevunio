# Opportunity Radar recommendations

Opportunity Radar is deterministic, database-backed and explainable. No AI model or paid recommendation API is used. The dashboard's recommended, closing, recent and upcoming cards come from one bounded `public.get_opportunity_dashboard()` RPC so the eligible candidate set and per-request preference signals are evaluated once. Search and sort on `/explore` continue through `public.search_opportunities`.

## Access and eligibility order

The database first requires a current student role, approved non-expired verification, current approved academic data, adult-pilot acknowledgement and complete mandatory profile. The discovery view removes non-published, cancelled, registration-expired, event-ended and unapproved-host listings. Structured eligibility is then evaluated from reviewer-approved academic snapshots. Students cannot change those snapshots through profile or interest editing.

Unrestricted listings have no criterion groups. Restricted groups are AND conditions and values inside each group are OR alternatives. Exclusions remove matches. Custom eligibility text is not machine-verifiable, is retained for a student self-check, and causes a disclosure on the listing. An interest, skill tag or preference affects ranking only. It is never proof of eligibility or competence.

## Ranking weights

The authenticated `search_opportunities` function reads private deployment-owned weights from `private.opportunity_recommendation_weights`. API roles cannot write or directly select that table. Its bounded defaults are:

| Signal | Default points |
| --- | ---: |
| Selected or custom subject-interest match | 30 |
| Selected opportunity-type match | 20 |
| Match with a listed skill | 10 |
| Deadline within 48 hours | 10 |
| Deadline within 7 days | 6 |
| Deadline within 14 days | 3 |
| Published within 7 days | 4 |
| Published within 30 days | 2 |

Only the nearest deadline and recency bands apply. Values are constrained from 0 to 100, and the deadline and recency bands must remain monotonic. Configuration changes require a reviewed database migration or another restricted operator workflow. There is no public settings API. Weights are product tuning inputs, not eligibility controls.

No location or participation-mode preference is stored yet, so those are filters rather than recommendation score signals. If no opportunity type is selected, all types remain eligible for discovery and no type-match bonus is applied. `Explore Everything` keeps all eligible listings in the candidate set while preserving verification and academic restrictions.

## Explanations and stability

Cards explain only signals actually matched, such as selected interests, opportunity type, listed skills or a closing deadline. Skills are described as listed by the student. Custom organizer criteria are identified as requiring a student check. The database sorts by score, then publication recency and stable UUID. Alternative sort modes use recent publication, closing deadline or event date.

Scores are calculated against the current database clock and preferences. They are not a promise of suitability or selection outcome. The weights and explanation labels must be reviewed as catalogs and user research evolve.

## Performance and isolation

The dashboard RPC remains an invoker and consumes the same live RLS-backed discovery view; it does not use shared personalized caching or bypass academic eligibility. Current 1k–50k synthetic loopback timings, operation counts, and query-plan samples are recorded in `docs/PHASE_4_QA_REPORT.md`. Those timings are local engineering observations, not a production SLA.

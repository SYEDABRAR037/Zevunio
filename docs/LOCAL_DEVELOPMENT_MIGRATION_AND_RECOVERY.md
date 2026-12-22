# Local migration and recovery runbook

## Environments

| Environment | Supabase API | Database | App | Data |
| --- | ---: | ---: | ---: | --- |
| Shared development | `127.0.0.1:54321` | `127.0.0.1:54322` | `127.0.0.1:3000` | Contains owner-created accounts and private local data. Never reset or use as a synthetic test target. |
| Disposable Phase 4.1 QA | `127.0.0.1:56321` | `127.0.0.1:56322` | `127.0.0.1:3300` | Synthetic only; protected by `.qa/phase-4.1-isolated/.zevunio-disposable.json`. |

The project identifier, database container name, API/database/app ports, marker ID and local environment must all agree before destructive QA preparation. A loopback URL by itself is not sufficient. Use `npm run qa:isolated:prepare` only after checking the marker and target; it resets only the disposable QA project, then applies the complete migration chain and synthetic seed/import fixtures. Use `npm run qa:isolated:test` for regression validation. Never pass the shared project to the QA prepare command.

## Migration status observed for shared development

Read-only status inspection found the shared DB applied through `20261216170000`; **16 repository migrations are missing**:

- `20261217000000_organiser_workspace.sql`
- `20261217010000_organiser_opportunity_authoring.sql`
- `20261217020000_opportunity_revision_moderation.sql`
- `20261217030000_organisation_analytics.sql`
- `20261217040000_organiser_publication_review.sql`
- `20261217050000_organiser_dashboard_summary.sql`
- `20261217060000_optional_organisation_affiliation.sql`
- `20261217070000_privacy_aware_analytics_deduplication.sql`
- `20261217080000_organiser_read_scope_and_student_submission_review.sql`
- `20261217090000_organiser_opportunity_media.sql`
- `20261217100000_organiser_draft_eligibility_transition.sql`
- `20261217110000_organiser_submission_notifications.sql`
- `20261218000000_content_moderation_trust_safety.sql`
- `20261218010000_opportunity_search_page_sort_optimization.sql`
- `20261218020000_report_management_and_duplicate_reviews.sql`
- `20261218030000_verification_reviewer_capability_and_appeal_context.sql`

Phase 6.1 adds `20261218020000_report_management_and_duplicate_reviews.sql` and `20261218030000_verification_reviewer_capability_and_appeal_context.sql` after those dependencies. The full ordered migration chain was applied to the disposable QA environment. This validates a fresh chain; the shared Phase 4-to-6 upgrade path still needs an isolated legacy-schema fixture test before shared integration.

## Shared database change gate

The regular development application was unavailable because nothing was listening on port 3000; the Supabase services on 54321/54322 were running. The owner subsequently authorized a local encrypted recovery snapshot, recovery validation, the original 16 missing forward migrations and restoration of the app. The snapshot and a separate recovery rehearsal are complete; details are recorded below.

The shared database remains unchanged. Its migration ledger was confirmed at `20261216170000`, with the 16 migrations listed above pending. After the recovery and test work, aggregate row counts for all 22 tracked tables exactly match the pre-operation snapshot, and the Storage volume tree SHA-256 matches as well. No profile contents were read for this comparison. A further migration, `20261218040000_admin_subject_restriction_guard.sql`, was added after isolated pgTAP testing uncovered a restriction-authorization defect. Automatic review blocked applying the 17-migration set because the owner's authorization names 16 migrations. Do not work around that block by moving the migration, changing the target directory or invoking an indirect migration path. Ask the owner to explicitly approve the additional migration before applying the complete ordered set. Until then, keep the shared ledger at 28 applied migrations and do not start the app against the mismatched schema.

The regular Supabase API and database remain local-only at ports 54321 and 54322. The regular Next.js app has not been restored on port 3000 yet because its database is behind the current application schema. No reset, migration, profile read, data update, credential change or media deletion has been performed against the shared DB.

## Recovery limits

Database recovery and Storage recovery are separate. Restoring SQL rows without the corresponding Storage volume can leave missing private files; restoring an old Storage volume without matching SQL may leave orphans. Supabase-managed volumes and backup retention must be considered in the approved recovery plan.

## Owner-authorized recovery snapshot and rehearsal — 2026-12-22

The owner-authorized snapshot is stored outside the repository in the owner-only directory `~/Library/Application Support/Zevunio/Recovery/phase-6.1-20261222`. The directory is mode `0700`; each snapshot component and the separate key file are mode `0600`. PostgreSQL, Auth/database globals, the Storage volume and local restore configuration are encrypted with Node's built-in AES-256-GCM using a separately stored local key. The key, plaintext and backup contents are not part of this repository or report. A manifest records artifact integrity metadata.

Authenticated decryption, ciphertext tamper rejection, PostgreSQL archive TOC reading, SQL globals integrity and Storage/config archive integrity were checked. A full restore rehearsal used separate temporary recovery containers and volumes with network access disabled. Aggregate counts matched for 12 representative database/Storage metadata tables, and the restored Storage tree SHA-256 matched the snapshot. The temporary recovery clone was removed after verification; the encrypted snapshot remains.

The rehearsal exposed a pre-existing shared-data integrity issue: 44 `organiser_verifications` rows have no matching `organisations` row. To preserve all captured rows during the recovery rehearsal, 103 foreign keys in the temporary clone were recreated as `NOT VALID`; this did not alter or validate the shared database. The recovery exercise therefore proves snapshot readability and row/object preservation, but not that every pre-existing referential-integrity constraint validates. Resolve this data-quality issue through a separately reviewed, non-destructive plan before claiming full relational consistency. Do not delete or rewrite those rows as part of migration work.

The complete 16-migration legacy upgrade chain was applied in a separate synthetic legacy fixture. It retained synthetic legacy account, profile, verification, opportunity, bookmark and Storage evidence state. The 16-migration upgrade and all 336 pgTAP assertions passed after correcting one newly discovered admin restriction guard in the additional migration described above. That additional migration passed in the isolated upgrade database. The regular database has not received either the original 16 migrations or the additional fix; shared integration is blocked pending owner approval of the seventeenth migration.

The QA database is separate at API/database/app ports `56321/56322/3300`. Before a repeatable full run, use `npm run qa:isolated:prepare` only after confirming the marker, project ID and ports. This resets only synthetic QA data and applies the current migration chain; it never targets port `54322`.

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

The regular development application was unavailable because nothing was listening on port 3000; the Supabase services on 54321/54322 were running. The shared database is behind the repository and contains private student/account data. No migrations, data updates or resets have been performed against it.

Before applying the missing migrations, prepare an owner-approved, local-only, access-restricted and encrypted recovery snapshot of PostgreSQL/Auth and the Storage volume. A database dump does not include Storage object bytes. Confirm sufficient free disk, tooling and backup integrity without displaying contents. Do not copy a backup to cloud, GitHub or this repository. Restore tests must use a separate disposable target; never restore over the shared database automatically.

**Approval required before shared integration:** the snapshot/export contains private account and Storage data, and applying the forward migrations is a potentially irreversible change. Do not proceed until the owner explicitly approves the concrete backup and migration operation. If backup safety cannot be established, leave the shared DB unchanged.

After approval, re-check that Supabase CLI targets the local project (database port 54322), record migration history, verify the snapshot, apply only chronological forward migrations (never `db reset`, never remote push), and stop on the first error. Validate migration history and schema before starting the regular Next.js server on port 3000. Smoke-test public/login and protected redirects without signing in as or changing the owner account.

## Recovery limits

Database recovery and Storage recovery are separate. Restoring SQL rows without the corresponding Storage volume can leave missing private files; restoring an old Storage volume without matching SQL may leave orphans. Supabase-managed volumes and backup retention must be considered in the approved recovery plan. Do not claim a recovery point exists until it has been created and integrity checked.

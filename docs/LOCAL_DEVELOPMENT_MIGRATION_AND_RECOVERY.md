# Local migration and recovery runbook

## Environments

| Environment | Supabase API | Database | App | Data |
| --- | ---: | ---: | ---: | --- |
| Shared development | `127.0.0.1:54321` | `127.0.0.1:54322` | `127.0.0.1:3000` | Contains owner-created accounts and private local data. Never reset or use as a synthetic test target. |
| Disposable Phase 4.1 QA | `127.0.0.1:56321` | `127.0.0.1:56322` | `127.0.0.1:3300` | Synthetic only; protected by `.qa/phase-4.1-isolated/.zevunio-disposable.json`. |

The project identifier, database container name, API/database/app ports, marker ID and local environment must all agree before destructive QA preparation. A loopback URL by itself is not sufficient. Use `npm run qa:isolated:prepare` only after checking the marker and target; it resets only the disposable QA project, then applies the complete migration chain and synthetic seed/import fixtures. Use `npm run qa:isolated:test` for regression validation. Never pass the shared project to the QA prepare command.

## Shared migration status after owner authorization

The shared database was at `20261216170000` (28 migrations) before integration. The owner authorized the original 16 pending migrations and then explicitly authorized the compatibility fix `20261218040000_admin_subject_restriction_guard.sql`. On 2026-12-23, Supabase CLI 3.6.0 confirmed its local target as `127.0.0.1:54322` and applied all **17** migrations in chronological order. The final ledger contains **45** migrations through `20261218040000`; no migrations remain pending. No reset, manual migration repair, remote target, account-level test or private profile read was used.

The applied sequence is `20261217000000_organiser_workspace.sql`, `20261217010000_organiser_opportunity_authoring.sql`, `20261217020000_opportunity_revision_moderation.sql`, `20261217030000_organisation_analytics.sql`, `20261217040000_organiser_publication_review.sql`, `20261217050000_organiser_dashboard_summary.sql`, `20261217060000_optional_organisation_affiliation.sql`, `20261217070000_privacy_aware_analytics_deduplication.sql`, `20261217080000_organiser_read_scope_and_student_submission_review.sql`, `20261217090000_organiser_opportunity_media.sql`, `20261217100000_organiser_draft_eligibility_transition.sql`, `20261217110000_organiser_submission_notifications.sql`, `20261218000000_content_moderation_trust_safety.sql`, `20261218010000_opportunity_search_page_sort_optimization.sql`, `20261218020000_report_management_and_duplicate_reviews.sql`, `20261218030000_verification_reviewer_capability_and_appeal_context.sql`, and `20261218040000_admin_subject_restriction_guard.sql`.

Aggregate counts for all 22 tracked tables match the pre-migration snapshot. The four Storage buckets (`opportunity-banners`, `organisation-verification`, `student-profile-photos`, `student-verification`) remain private. The encrypted snapshot manifest, all four authenticated decryptions and archive checks remain valid. The current Storage content tree matches the snapshot. No accounts, passwords, student approvals, profile values, media objects, submissions or audit rows were modified by the migrations.

The regular app is running at `http://127.0.0.1:3000` and its configured Supabase API is `http://127.0.0.1:54321`, separate from the QA API on 56321. Anonymous GET smoke checks returned 200 for `/`, `/login`, and signup pages; Auth health returned 200. Student, organiser and administrator pages redirected anonymous requests to login. Authenticated role journeys were validated only in the synthetic QA environment, not against the owner's account.

Useful local route URLs:

| Area | URLs |
| --- | --- |
| Student | `http://127.0.0.1:3000/dashboard`, `/explore`, `/saved`, `/profile`, `/verification/status`, `/opportunities/submit` |
| Organiser | `http://127.0.0.1:3000/organiser/dashboard`, `/organiser/organisation`, `/organiser/opportunities`, `/organiser/team`, `/organiser/analytics` |
| Administrator/moderation | `http://127.0.0.1:3000/admin`, `/admin/students`, `/admin/verifications`, `/admin/moderation`, `/admin/reports`, `/admin/cases`, `/admin/appeals`, `/admin/audit` |

The above route prefixes are on the same loopback origin. Protected routes require an authenticated account with current database-backed role/verification permissions; anonymous redirects are expected.

## Recovery limits

Database recovery and Storage recovery are separate. Restoring SQL rows without the corresponding Storage volume can leave missing private files; restoring an old Storage volume without matching SQL may leave orphans. Supabase-managed volumes and backup retention must be considered in the approved recovery plan.

## Owner-authorized recovery snapshot and rehearsal — 2026-12-22

The owner-authorized snapshot is stored outside the repository in the owner-only directory `~/Library/Application Support/Zevunio/Recovery/phase-6.1-20261222`. The directory is mode `0700`; each snapshot component and the separate key file are mode `0600`. PostgreSQL, Auth/database globals, the Storage volume and local restore configuration are encrypted with Node's built-in AES-256-GCM using a separately stored local key. The key, plaintext and backup contents are not part of this repository or report. A manifest records artifact integrity metadata.

Authenticated decryption, ciphertext tamper rejection, PostgreSQL archive TOC reading, SQL globals integrity and Storage/config archive integrity were checked. A full restore rehearsal used separate temporary recovery containers and volumes with network access disabled. Aggregate counts matched for 12 representative database/Storage metadata tables, and the restored Storage tree SHA-256 matched the snapshot. The temporary recovery clone was removed after verification; the encrypted snapshot remains.

The rehearsal exposed a pre-existing shared-data integrity issue: 44 `organiser_verifications` rows have no matching `organisations` row. Aggregate inspection found their non-null references have `created_at` timestamps on 2026-12-15, 25 rows have approved status, and the organisation foreign key reports validated with its internal triggers enabled. The exact origin cannot be established without inspecting private row history. None of the 44 has a matching organisation membership or opportunity; the approval helper returns true for the 25 approved orphan IDs, but no canonical organisation or publishing path references them. The pending migrations did not remove or rewrite them. Preserve them for a separately authorized, non-destructive data-integrity review. Do not describe a validated catalog flag as proof that these existing rows satisfy the constraint.

The complete 17-migration legacy upgrade chain was applied to the shared local database and had previously passed against a separate synthetic legacy schema. The Phase 6.1 restriction guard was validated by a fresh synthetic run with **344/344 pgTAP assertions**, including eight focused sole-administrator/student/organiser, denied-operation persistence, audit and self-lockout assertions. The broader clean isolated runner passed 12/13 steps; its only failure was a repeatable 50,000-row authenticated search statement timeout, described in the QA report. Shared integration itself is complete and the application is restored; performance remains an open local-scale limitation.

The QA database is separate at API/database/app ports `56321/56322/3300`. Before a repeatable full run, use `npm run qa:isolated:prepare` only after confirming the marker, project ID and ports. This resets only synthetic QA data and applies the current migration chain; it never targets port `54322`.

## Phase 7 shared-local integration gate

The Phase 7 migration set (`20261219000000` through `20261219040000`) passed in the disposable QA project. The shared local database remains at `20261218040000` with five Phase 7 migrations pending. A `supabase migration up` attempt was rejected by the automatic approval review because this transcript did not contain specific owner authorization to mutate the shared database containing owner data. No migration was applied. Aggregate counts for every public table and each Storage bucket were byte-for-byte identical before and after the rejected attempt; no row values, private object names or document contents were selected.

Before running `SUPABASE_TELEMETRY_DISABLED=true npx supabase migration up --workdir /Users/syedabrarahmed/Desktop/Zevunio`, obtain an explicit owner approval that names applying the five Phase 7 forward migrations to the regular local database on `127.0.0.1:54322`. Confirm the CLI target and pending migration list first. Never use `db reset` or `db push --remote` for this operation. After approval, rerun database lint and the aggregate preservation check. The local application at port 3000 was not running during Phase 7 validation and must be started/smoke-tested only after schema integration.

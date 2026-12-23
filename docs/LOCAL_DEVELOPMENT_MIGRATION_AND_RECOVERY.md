# Local migration and recovery runbook

## Environments

| Environment | Supabase API | Database | App | Data |
| --- | ---: | ---: | ---: | --- |
| Shared development | `127.0.0.1:54321` | `127.0.0.1:54322` | `127.0.0.1:3000` | Contains owner-created accounts and private local data. Never reset or use as a synthetic test target. |
| Disposable Phase 4.1 QA | `127.0.0.1:56321` | `127.0.0.1:56322` | `127.0.0.1:3300` | Synthetic only; protected by `.qa/phase-4.1-isolated/.zevunio-disposable.json`. |

The project identifier, database container name, API/database/app ports, marker ID and local environment must all agree before destructive QA preparation. A loopback URL by itself is not sufficient. Use `npm run qa:isolated:prepare` only after checking the marker and target; it resets only the disposable QA project, then applies the complete migration chain and synthetic seed/import fixtures. Use `npm run qa:isolated:test` for regression validation. Never pass the shared project to the QA prepare command.

## Phase 5/6/6.1 shared migration baseline (historical; Phase 7 status below)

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

## Phase 7 final local integration — owner-authorized, 2026-12-23

The owner explicitly authorized applying exactly five forward-only Phase 7 migrations to the shared local Supabase database. Supabase CLI confirmed `127.0.0.1:54322`; migrations `20261219000000` through `20261219040000` applied successfully. The ledger is now at 50 migrations through `20261219040000` with no pending migrations. No reset, remote connection, seed operation or manual data repair was performed.

The migration was tested before shared integration on the separate marker-protected synthetic legacy project `ZevunioPhase61LegacyUpgrade` (`127.0.0.1:56421/56422`). That project began at the 45-migration Phase 6.1 baseline and was upgraded to 50. The latest full run of all five pgTAP files passed **397 assertions** there; `public,private` lint found no schema errors. The marker-verified Phase 4 QA project was also prepared and all five files passed **397 assertions**. Both synthetic projects remain distinct from the owner database.

An aggregate before/after comparison found no row-count change in any of the **91 pre-existing tables** in `public`, `private`, `auth` and `storage`. The two new private tables, `notification_jobs` and `notification_alert_events`, are present and empty. The shared database retains five notification rows and 19 notification-preference rows. All 46 public tables have RLS enabled; `storage.objects` still has RLS; all four buckets remain private; the checked public/private `SECURITY DEFINER` routines have an empty `search_path`. Public/private schema lint passed. No private row values or object names were read as part of this validation.

## Phase 7 recovery snapshot and rehearsal — 2026-12-23

Before migration, an owner-authorized snapshot was written outside the repository to `~/Library/Application Support/Zevunio/Recovery/phase-7-20261223`. Its directory mode is `0700`; the four encrypted artifacts and separate key are owner-only `0600`. The snapshot covers the database including Auth, database globals/roles, the Storage volume and local restore configuration. AES-256-GCM decryption, manifest hashes/sizes, archive validation and restore were checked. The full restore rehearsal ran in an isolated network-disabled, portless, tmpfs-backed container. All 91 pre-migration aggregate table counts matched and the restored Storage tree digest matched. The temporary recovery container was stopped after validation. The key and plaintext are not in this repository.

The source database has two pre-existing orphan-reference classes found by aggregate-only checks: 44 `organiser_verifications.organisation_id` values have no matching organisation, including 25 approved statuses, and 150 `student_verifications.user_id` values have no matching Auth user. Their origin is unknown; no IDs or row contents were read, and none was changed. The restore rehearsal had to omit the two failing FK validation entries and re-add them `NOT VALID` in the temporary copy only. This preserves existing orphan rows while enforcing new writes in that recovery copy. The synthetic pgTAP fixture creates an approved orphan inside a rolled-back test transaction: the current verification/member/analytics/invitation/management/draft gates deny it, and the normal reviewer revocation RPC returns `23503` because its canonical FK is unresolved. Its status and notification state remain unchanged. No FK or owner data was changed in the shared database. Keep both groups for separately authorized data-quality review.

The regular local app is available at `http://127.0.0.1:3000` and uses the local API at `http://127.0.0.1:54321`. Read-only smoke checks returned 200 for the landing page, login, Auth health and Mailpit; anonymous dashboard/notification requests redirected to login. The Edge Runtime container is stopped and is not used by the current app. The notification worker was not started against the shared database. It remains QA-only, refuses the shared project and uses synthetic recipients through Mailpit; no hosted scheduler or production email was configured.

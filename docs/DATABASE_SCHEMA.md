# Zevunio database schema

**Status:** Phases 2–3D plus Phases 3.1–3.3B onboarding, profile and verification changes are local. Ordered migrations are the source of truth; production identity-document collection remains disabled. Current schema has 34 exposed application tables with RLS.

**Foundation migration:** `supabase/migrations/20261215000000_security_foundation.sql`

## Entity relationship diagram

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : has
  AUTH_USERS ||--o{ USER_ROLES : assigned
  AUTH_USERS ||--o{ COLLEGE_REQUESTS : requests
  AUTH_USERS ||--o{ ACADEMIC_PROGRAMME_REQUESTS : requests
  PROFILES ||--o| STUDENT_PROFILES : extends
  ACADEMIC_COURSES ||--o{ ACADEMIC_BRANCHES : specialises
  ACADEMIC_COURSES ||--o{ STUDENT_PROFILES : studies
  COLLEGES ||--o{ ACADEMIC_BRANCHES : offers
  COLLEGES ||--o{ COLLEGE_ALIASES : known_as
  COLLEGES ||--o{ ACADEMIC_PROGRAMME_REQUESTS : has_requests
  ACADEMIC_BRANCHES o|--o{ ACADEMIC_PROGRAMME_REQUESTS : resulting_option
  COLLEGES o|--o{ COLLEGES : affiliated_university
  COLLEGES ||--o{ STUDENT_PROFILES : attends
  ACADEMIC_BRANCHES ||--o{ STUDENT_PROFILES : studies
  PROFILES ||--o| STUDENT_VERIFICATIONS : verifies
  ORGANISATIONS ||--o{ ORGANISATION_MEMBERS : includes
  AUTH_USERS ||--o{ ORGANISATION_MEMBERS : joins
  ORGANISATIONS ||--o| ORGANISER_VERIFICATIONS : verifies
  COLLEGES o|--o{ ORGANISER_VERIFICATIONS : affiliation
  CATEGORIES ||--o{ OPPORTUNITIES : classifies
  ORGANISATIONS ||--o{ OPPORTUNITIES : publishes
  AUTH_USERS ||--o{ OPPORTUNITIES : creates
  OPPORTUNITIES ||--o{ OPPORTUNITY_ELIGIBILITY_GROUPS : constrains
  OPPORTUNITY_ELIGIBILITY_GROUPS ||--o{ OPPORTUNITY_ELIGIBILITY : alternatives
  OPPORTUNITIES ||--o| OPPORTUNITY_SUBMISSIONS : submitted_for_review
  PROFILES ||--o{ STUDENT_INTERESTS : chooses
  INTERESTS ||--o{ STUDENT_INTERESTS : selected
  INTEREST_CATEGORIES ||--o{ INTERESTS : groups
  STUDENT_PROFILES ||--o{ STUDENT_CUSTOM_INTERESTS : owns
  STUDENT_PROFILES ||--o| STUDENT_DISCOVERY_PREFERENCES : configures
  CATEGORIES ||--o{ OPPORTUNITY_TYPES : maps
  STUDENT_PROFILES ||--o{ STUDENT_OPPORTUNITY_PREFERENCES : selects
  OPPORTUNITY_TYPES ||--o{ STUDENT_OPPORTUNITY_PREFERENCES : chosen
  STUDENT_PROFILES ||--o{ SAVED_OPPORTUNITIES : saves
  OPPORTUNITIES ||--o{ SAVED_OPPORTUNITIES : saved
  PROFILES ||--o{ NOTIFICATIONS : receives
  PROFILES ||--o| NOTIFICATION_PREFERENCES : configures
  PROFILES ||--o{ REPORTS : files
  OPPORTUNITIES ||--o{ REPORTS : concerns
  ORGANISATIONS ||--o{ REPORTS : concerns
  AUTH_USERS ||--o{ AUDIT_LOGS : acts
```

Auth identities are owned by Supabase Auth in `auth.users`. Zevunio rows reference those UUIDs and do not duplicate credentials or raw identity numbers.

## Tables

| Table | Purpose and access notes |
| --- | --- |
| `profiles` | Minimal public-facing profile attributes. A user can read and edit only their own profile. |
| `user_roles` | Global role assignments. A signup trigger creates only `student`. No client insert, update or delete grants. |
| `colleges` | Canonical reference records with type, ownership, AISHE/source identifiers, location, official URL, source references, update/check dates, license state and affiliation. RLS-visible to authenticated students, including unverified students. Wikidata candidates keep source labels and candidate websites separate from verified city/district and official URL fields. |
| `college_aliases` | Source-attributed alternate names and abbreviations. Alias provenance distinguishes official/reviewer-verified values from supplementary unverified labels. Students and reviewers may search; only restricted import/reviewer workflows may write. |
| `academic_courses` | Database-managed course, degree, vocational, integrated, professional and higher-secondary stream catalog. `education_level` separates higher secondary from undergraduate, postgraduate and professional levels. The course kind and general duration are reference metadata, not institution availability claims. |
| `academic_branches` | Course-linked general specialisations use `course_id` and a null college FK. Institution-specific legacy branches keep their existing IDs and college FK. Exact legacy name mappings use `is_course_legacy_alias` so existing student and eligibility references remain intact. |
| `student_profiles` | Student-claimed institution, course, specialisation, academic level/year and completion year, plus reviewer-approved `verified_*` snapshots. Custom institution claims are stored here and never enter `colleges` automatically. Claims are writable only through the restricted onboarding RPCs. Year storage remains 1–8 for long and legacy programmes. It stores a versioned adult-pilot acknowledgement timestamp, no birth date, and an internal academic reverification gate. Eligibility reads approved snapshots only. |
| `indian_states` | Reference list of 28 Indian states and eight union territories, used to validate custom institution claims and populate a searchable state selector. |
| `student_verifications` | Current verification state, reviewer decision metadata, expiry and an opaque object key. Upload reservation token/start/path fields are trusted-server-only. No ID number is stored and the object key is not granted to client SELECT. |
| `organisations` | Organiser identity and website. Creation assigns the creator the `owner` permission in a trigger. |
| `organisation_members` | Organisation-scoped owner, admin, publisher, editor and viewer permissions. Membership changes have no client write grant. |
| `organiser_verifications` | Current organisation verification decision, reviewer metadata, expiry, private object key, server-only upload reservation fields and member/reviewer-only onboarding metadata (type, official email, optional college affiliation and representative). |
| `college_requests` | Historical student-proposed college records retained for audit and authorised reviewer history. The new onboarding UI does not create requests or rely on request approval. Existing decisions remain non-destructive. |
| `academic_programme_requests` | Student request for an institution-specific option missing from both institution and general programme search. Students read their own requests; reviewers read and decide them. Approval requires an HTTPS source and stores a reviewer-selected duration. |
| `categories` | Opportunity taxonomy such as hackathon, fest, internship, workshop, scholarship, fellowship, conference, competition and other. |
| `interest_categories` | Grouped student interest taxonomy, with stable slugs and display order. |
| `interests` | Expanded active subject and activity interest taxonomy, grouped through `category_id`. Existing interest UUIDs are retained. |
| `student_interests` | Many-to-many student interest relation, editable only by its verified owner. |
| `student_custom_interests` | Private student-authored interest labels. They are never automatically published to the shared catalog. |
| `student_discovery_preferences` | Owner-scoped Explore Everything flag and all-opportunity-types default. This preference does not affect eligibility. |
| `opportunity_types` | Student-facing opportunity preferences mapped to the existing `categories` taxonomy to avoid duplicating category records. |
| `student_opportunity_preferences` | Owner-scoped selected opportunity types. Empty selection means all types. |
| `opportunities` | Opportunity content, location, format, schedule, HTTPS registration/source URLs, fee/currency, prizes, team bounds, state and owner. Draft and review transitions are guarded by a trigger and restricted RPCs. |
| `opportunity_eligibility_groups` | One group per criterion and include/exclude operator. Groups are combined with AND. |
| `opportunity_eligibility` | Alternative values inside a group. Values in one group are combined with OR and validated against that group's typed criterion. |
| `opportunity_submissions` | One moderation record for each student-submitted opportunity. Students can create only their own pending record. Reviewer decisions are protected. |
| `saved_opportunities` | Student bookmarks. Requires a currently approved, unexpired student verification. |
| `notifications` | User-specific reminder or status messages. Delivery writes are reserved for trusted server processes. |
| `notification_preferences` | Per-user channel, deadline reminder and lead-time settings. |
| `reports` | User-submitted reports for exactly one opportunity or organisation. Submission is RPC-only for students; reviewer triage fields are restricted to trusted moderation operations. |
| `audit_logs` | Restricted append-only security and moderation event record. Users cannot insert, update or delete rows. Metadata is intentionally small and excludes documents/secrets. |

A supporting `private` schema contains authorization helpers and security-sensitive triggers. It is omitted from the PostgREST exposed schema list.

## Opportunity state, eligibility and discovery

- States are `draft`, `pending_review`, `published`, `rejected`, `cancelled` and `archived`.
- An organisation member with editor permission may create a draft. Publication requires an approved, unexpired organisation and owner/admin/publisher permission.
- A verified student may submit a pending opportunity with a source URL. It cannot be published without reviewer moderation through `moderate_opportunity_submission`.
- Direct deletion is denied. Published entries can be cancelled or archived by authorised publishers. Rejected and cancelled records are retained for audit/history.
- `eligibility_mode = unrestricted` explicitly means no restrictions and no criterion groups. `restricted` means at least one complete group is required before publication. Each group is an ANDed condition. Rows inside one group are OR alternatives. Exclude groups remove matching candidates. A custom group is descriptive and requires human review because it is not machine-evaluable.
- `active_opportunities` is a `security_invoker` view. It requires current student verification (including the provisional adult-pilot acknowledgement and no pending academic reverification), then evaluates publication status, registration deadline, event end time and organiser verification. This explicit student gate prevents an RLS owner-management exception from exposing the submitter's own published row in the feed. Eligibility authorization uses reviewer-approved college, branch and academic-year snapshots, not claimed profile columns. Structured groups are ANDed, alternatives inside one group are ORed, and matching exclusions reject a candidate. Custom descriptions require human self-assessment. Expired and cancelled opportunities are excluded directly by query predicates, without waiting for a cleanup job.
- `timestamptz` stores absolute instants. Store and compare in UTC. Convert to `Asia/Kolkata` for Indian display using the client locale/time-zone layer. Deadlines are exclusive at `now()`.

## Keys, indexes and deletion behavior

Every application table uses UUID primary keys, with composite keys for pure relation tables. Foreign keys are explicit. Important list, lookup, status, deadline and owner paths have indexes. Email addresses and document numbers are not copied from Auth or ID images.

- Deleting an Auth user cascades their profile, student profile, student verification row, preferences, interests, bookmarks, notifications and role rows. Historical reports and submissions restrict deletion where attribution is needed. Organisation opportunities restrict deletion of an organisation, preventing silent loss of published records.
- College deletion nulls student affiliation and cascades branches only where permitted. Referenced opportunity categories and eligibility targets use `RESTRICT` to avoid changing published criteria invisibly.
- Opportunity deletion cascades eligibility and moderation records, but application roles cannot delete opportunities. Privileged maintenance should prefer archive/cancel transitions.
- Storage object deletion is separate from relational deletion. The Phase 3D worker removes the blob through the Storage API, confirms it is absent, retries failures, and only then clears the matching reference. Queue rows do not foreign-key Auth accounts so account deletion cannot erase pending object cleanup. Backups and provider retention may outlive online deletion and require separate production policy.
- Audit actor foreign keys become null on account deletion while the event remains. Audit rows are not user-editable.

Supabase owns the `storage` schema and enables RLS on `storage.objects`. The application migration creates private buckets and operation-specific policies but does not attempt to alter the managed table or its ownership. Local validation confirmed `storage.objects.relrowsecurity = true` and all three configured buckets have `public = false`.

## Migrations

Create ordered files in `supabase/migrations/` with `npx supabase migration new <name>`. Do not edit an already-applied migration. Apply forward changes to an existing local database with `npx supabase migration up`; reserve `npm run db:reset` for a verified disposable database that may be rebuilt. Review with `npm run db:lint`, run pgTAP with `npm run db:test`, exercise REST and Storage authorization with `npm run db:test:api`, and regenerate `src/types/database.types.ts` with `npm run db:types` after schema changes. Type generation targets the local `public` schema. Historical Phase 2 counts are retained below for context.

The counts in this paragraph describe the Phase 2 historical baseline. Phase 3.1 adds `college_aliases` and `academic_programme_requests`, bringing the current public application-table count to 24. The latest local reset applied all six migrations, schema lint found no errors, and the 109-assertion pgTAP suite passed. REST/Storage, retention and browser outcomes are recorded in [TESTING.md](TESTING.md).

## Phase 3A migration

`20261215010000_auth_profile_display_name.sql` replaces the Auth user-created trigger body so signup copies the bounded `display_name` value into `profiles`. The value remains user-controlled presentation text and does not assign roles or verification. This migration adds no tables, columns, grants or public RPCs, so the generated `public` TypeScript database types remain unchanged. A fresh local reset applied both migrations and the synthetic seed successfully.

## Phase 3B migration

`20261215020000_onboarding_foundation.sql` adds `college_requests`; adds private organisation onboarding fields to `organiser_verifications`; and adds the adult-pilot acknowledgement and academic reverification gate to `student_profiles`. Student academic and interest writes now go through `save_student_onboarding`; missing-college requests use `submit_college_request`; and organisation applications use `create_organisation_application`. These functions derive the actor from `auth.uid()`, validate active catalog IDs and inputs, set restricted grants, serialize per-account 24-hour request limits with transaction advisory locks and write minimal audit events. Direct client writes to student academic fields, interests, organisation creation and organiser verification request metadata are revoked. The student review function approves the current claims into verified snapshots and clears the internal reverification gate.

The active view also explicitly calls `private.is_verified_student()`. During testing, a verified user's own published submission remained visible through the view after academic details changed, because base-table RLS intentionally permits owner management. The view-level gate fixed that discovery bypass without removing owner access to the underlying management row.

The migration adds one RLS-enabled application table, bringing the count to 22. Regenerate `src/types/database.types.ts` from the local database after applying schema changes. The adult-only pilot acknowledgement is provisional and stores no DOB.

## Phase 3C migration

`20261215030000_secure_verification_review.sql` adds `submission_token` and `submission_started_at` to `student_verifications` and `organiser_verifications`. These internal reservation fields serialize server uploads and are not selectable or writable by normal API roles. The migration removes authenticated insert/update grants on the verification rows and removes all direct Storage policies for `student-verification` and `organisation-verification`; their private bucket settings now allow only JPEG, PNG and WebP with a 5 MiB cap. It adds an RLS policy allowing current moderators/admins to read the display name needed for review.

The six `reserve_*`, `record_*` and `release_*_verification_upload` functions can execute only as `service_role`; each pins an empty search path and checks upload tokens, actor/membership, row state, validated opaque object key shape and current role where applicable. The functions do not accept image bytes or issue storage URLs. Application code performs image validation and Storage API calls in a server-only route. `review_student_verification` and `review_organisation_verification` remain current-role checked, row-locking functions; the student decision records reviewer-confirmed academic fields from the current claim row.

The migration adds no tables. It retains 22 application tables; regenerate `src/types/database.types.ts` from the local Supabase schema after applying it. See [SECURITY.md](SECURITY.md) for client grants and direct API denial tests.

## Phase 3D retention migration

`20261215040000_verification_retention_worker.sql` adds the private `verification_document_cleanup` queue and `verification_retention_policy` singleton. They are in the non-exposed `private` schema, with all grants revoked from API roles, and hold only UUIDs, generated object keys, deadlines, lease/retry metadata and fixed error categories. The queue intentionally has no FK to Auth/profile rows so storage cleanup survives user deletion. This does not add an exposed application table; the public application table count remains 22.

The migration adds `submission_object_path` to both verification rows and tightens reservation-field consistency. The service-only reserve RPCs now persist the intended path before writing to Storage; stale reservations are safely enqueued after ten minutes. A `BEFORE UPDATE` trigger applies the private configurable reviewed/unreviewed retention day settings. `AFTER INSERT/UPDATE/DELETE` triggers enqueue current or replaced object keys. The provisional defaults are seven days after review and 30 days for unreviewed evidence.

`claim_verification_document_cleanup` uses row locks, `SKIP LOCKED` and ten-minute leases. The service-role-only worker calls Storage `remove()`, verifies absence with Storage `list()`, then invokes the completion RPC to clear only a matching metadata reference; otherwise it records a redacted orphan-deletion audit event. Pending applications are moved to `expired` after document deletion. Failures store a fixed error category and retry with capped exponential backoff. Review RPCs block while a current cleanup lease owns the document row, preventing concurrent review/deletion. The local worker invokes expiry and orphan-reservation scheduling; no hosted scheduler is configured.

## Phase 3.1 institution directory migration

`20261215050000_institution_directory.sql` extends existing `colleges` rows without replacing UUIDs or student affiliations. It adds institutional classification, source provenance, AISHE/source identifiers, a self-referencing affiliating-university FK, location metadata and local source-check dates. `college_aliases` is a separate RLS-protected table so alternate names retain attribution and do not overwrite official names. Unique indexes prevent duplicate AISHE/source IDs and aliases. `pg_trgm` indexes support approximate name and alias matching.

The migration adds broad, nullable-college programme options to `academic_branches`. A null `college_id` means general reference taxonomy only. It does not assert institution-specific availability. `search_colleges` and `search_academic_branches` are stable invoker functions with authenticated execution grants and RLS-backed source rows. API routes query bounded pages and do not send the directory wholesale to browsers. Search ranking prioritizes exact/prefix institution names, then aliases and location, with trigram fallback.

`save_student_onboarding_draft` persists steps through an auth-derived restricted RPC. The approved `verified_*` academic snapshot remains reviewer-controlled. `submit_college_request` checks existing catalog matches, duplicate pending requests and per-user rate limits under transaction locks. `review_college_request` is reviewer-only and supports rejection, authoritative-source approval and merging into an existing institution. No request automatically creates a directory record.

When institution-specific and general programme search both have no match, `submit_academic_programme_request` creates a pending request after checking active institution, existing programmes, duplicate pending requests and the per-user request limit. Students can read only their own rows. `review_academic_programme_request` is reviewer-only, row-locks a pending request, rejects repeat decisions, and requires an HTTPS source plus a 1–8 year duration before creating an institution-specific programme. The approval source and local source-check date are retained on the branch. Requests never change student verification or approved academic snapshots.

The CSV importer is `scripts/import-institution-directory.mjs`; it validates state/territory, HTTPS provenance, source dates, codes and duplicates, supports `--dry-run`, and writes only to the named local Supabase Docker database. It upserts idempotently and never deletes missing entries. Current source/reuse limitations and actual coverage are documented in [INSTITUTION_DIRECTORY.md](INSTITUTION_DIRECTORY.md). Directory presence never grants identity or organisation verification.

After this migration, regenerate types from local Supabase with `npm run db:types`. Use `npm run db:test:retention` for local synthetic object deletion, retry, idempotency and concurrent-claim coverage. See [VERIFICATION_POLICY.md](VERIFICATION_POLICY.md) for operational details and production privacy gaps.

## Phase 3.2 academic levels, institution claims and national reference snapshot

`20261215060000_academic_levels_and_student_claims.sql` adds `academic_education_level`, `academic_courses`, `indian_states`, course-linked general specialisations, student-entered institution fields and separate reviewer-approved course/level snapshots. It preserves existing college, branch and student profile UUIDs. Legacy course names are mapped only where an exact match is available; unmatched branch IDs remain usable and are not deleted. Existing academic year constraints through year 8 remain in place.

The migration replaces `search_colleges` with bounded relevance-ranked search and adds `search_academic_courses`, `search_course_specialisations`, `save_student_onboarding_draft_v2`, `save_student_onboarding_v2` and `review_student_verification_v2`. The reviewer function can bind a claim to an active canonical institution or add a sourced record at the review decision. Public students cannot directly update custom institution or reviewer-approved academic columns. Higher-secondary course rows have `education_level = higher_secondary`; Class 11 and Class 12 use academic years 1 and 2 at that level. Academic eligibility values carry `education_level` so higher-secondary years cannot be confused with undergraduate year numbers.

The active course catalog contains 89 choices in total, made up of 75 course/qualification records and 14 higher-secondary stream records. Course-linked general specialisations number 293. The national reference snapshot adds 26,281 Wikidata-QID rows and 14 supplementary aliases locally. The full exposed application schema has 26 RLS-enabled tables after this migration. Snapshot provenance, coverage, limitations and reuse conditions are recorded in [INSTITUTION_DIRECTORY.md](INSTITUTION_DIRECTORY.md).

The current local validation applied this migration and synthetic seed, imported the two curated records and CC0 snapshot, passed 127 pgTAP assertions, passed 16 REST/Storage checks and passed database lint. Playwright and application checks are recorded in [TESTING.md](TESTING.md).

## Phase 3.3A private profiles and administrator management

`20261215070000_student_profile_completion.sql` adds three RLS-enabled application tables: `skills`, `student_profile_skills` and `student_social_profiles`. Together with the existing application tables, the local `public` schema contains 29 application tables, all with RLS enabled. `profiles.bio` and the existing `profiles.avatar_path` are reused. Ordinary API roles cannot select the avatar object key or directly write profile details, skills or social links.

`skills` is a 49-entry curated shared catalogue. `student_profile_skills` stores either a catalogue foreign key or a private custom skill name, enforced by an exactly-one check and per-user unique indexes. `student_social_profiles` stores private validated social URLs, optional portfolio and bounded achievements. Existing interests remain in `student_interests`; completion requires at least one active interest and does not duplicate interest data.

`private.is_student_profile_complete(uuid)` computes completion from current Auth email confirmation, the reviewer-approved academic snapshot, active verification prerequisites, an actual photo object in the dedicated bucket, biography, at least one active or valid custom skill, a catalog/custom interest or explicit Explore Everything preference, and all three valid social URLs. `public.student_profile_completion()` returns the current student's completion percentage and missing field identifiers. No completion boolean is persisted or client-writable. `private.can_discover_opportunities()` combines this check with current student verification and is applied to the feed view and protected opportunity, eligibility and bookmark access policies.

`public.save_student_profile_details` is the user-scoped write boundary for biography, self-reported URLs, custom skills, catalogue skills, interests and optional achievements. It derives ownership from `auth.uid()`, validates values and preserves omitted required values during draft saves. `public.save_student_profile_photo_path` confirms the user's opaque key against a JPEG Storage object before recording it. `public.complete_student_profile_photo_deletion` is executable only by `service_role` and clears a matching reference only after the Storage API has confirmed absence. A separate private `student-profile-photos` bucket permits server-mediated image delivery only. It is not the student verification-document bucket and has no direct Storage policy.

`public.admin_student_stats`, `public.admin_student_directory` and `public.admin_student_profile` recheck the current administrator role in each function. Directory search has bounded paging and filtering. The profile RPC returns an explicit allowlist, omits authentication secrets and verification-document paths, and writes a minimal audit event. The verified academic snapshot is presented separately from student-provided claims.

The final local validation and test counts are listed in [TESTING.md](TESTING.md). Regenerate database types from the local database with `npm run db:types` after schema changes.

## Phase 3.3B interest and verification update migration

`20261215080000_interests_preferences_and_status_updates.sql` adds six grouped interest categories, maps the existing interest UUIDs without deleting prior selections, and expands the shared catalog to 65 active interests. It adds 20 active `opportunity_types` mapped to existing opportunity categories, plus `student_custom_interests`, `student_discovery_preferences` and `student_opportunity_preferences`. The preference tables reference a `student_profiles` row and cascade with account/profile deletion. Custom values are owner-scoped and stay separate from the shared taxonomy. A user-owned `public.save_student_discovery_preferences` RPC validates selection counts, duplicates, active catalog IDs and explicit `Explore Everything`; it cannot write trusted academic snapshots.

The migration broadens student read access to safe taxonomy rows so unverified students can complete onboarding, while protected opportunities remain gated by live verification and profile completion. It extends database-derived profile completion to accept a valid custom interest or Explore Everything without changing other required fields. A unique notification event key and trusted status-transition trigger create redacted, retry-safe in-app notifications for approval, rejection, expiry and revocation. Ordinary users cannot insert notifications.

Five new exposed application tables have RLS and owner/reviewer-aware policies. The status refresh route reads only the current user's live verification rows and responds with `private, no-store` headers. Apply with the local forward migration command, then regenerate types using `npm run db:types`. Do not reset a local database containing manual work merely to apply this migration.

## Phase 4 opportunity discovery migrations

The Phase 4 forward-only migration set runs from `20261216000000_phase4_eligibility_criteria.sql` through `20261216100000_cache_discovery_access_predicates.sql`. It extends existing UUID-based listing and eligibility records rather than replacing them. It adds additional supported academic restrictions, searchable title/description/location data, registration opening, district, host institution, official source and type fields, plus indexed opportunity-interest and opportunity-skill relations. Existing categories, opportunity types, interests, skills and institution records are reused.

`opportunity_submissions` remains the moderation relation for student-authored listings. `saved_opportunity_details` is a `security_invoker` view that computes the current status using PostgreSQL time. `search_opportunities` is a bounded, security-invoker RPC. It requires the current student access predicate, filters through the existing active/discoverable eligibility rules, returns pages of at most 50 rows and limits offsets to 5,000.

The non-exposed `private.opportunity_recommendation_weights` table stores bounded ranking policy defaults. No API role can read or write it directly. `private.get_opportunity_recommendation_weights()` provides the read needed by authenticated discovery, and its execute grant is restricted to `authenticated`. Configuration changes require database operator access and validation of the bounded and monotonic constraints.

The migration set also tightens listing and report writes, adds idempotent moderation notifications, prevents duplicate open reports per account/listing/reason, and defines private poster read conditions. `attach_student_submission_banner` accepts only the current student's generated WebP path after server processing and only while the student's own listing remains pending. The search RPC adds separately validated paid-only and registration-deadline range parameters. It removes the previous function signature before creating the new one, preserving named RPC callers through defaults. The final migration wraps statement-wide stable role and profile predicates in scalar subqueries. It preserves per-row verified academic eligibility and reduced repeated policy work in the local query plan.

The current local schema has 36 RLS-enabled application tables. The new public relation tables are `opportunity_interests` and `opportunity_skills`. The saved-status view is security-invoker. The private ranking configuration is outside the exposed public table count. There are 50 local synthetic demo listings. They are not part of a production catalog.

### Eligibility migration correction

Migration `20261216070000_education_level_eligibility.sql` preserves the requirement that an academic-year criterion includes an education level, while allowing an education-level-only condition. This supports higher-secondary or undergraduate-level restrictions without confusing Class 11/12 with university years. The migration changes only the constraint and preserves existing values.

### Applying Phase 4 locally

With the existing local Supabase stack running, apply new changes using `npx supabase migration up` and never reset a database containing owner data. Then run `npm run db:lint`, `npm run db:test`, `npm run db:test:api` and `npm run db:types`. The Phase 4 suite and current limitations are recorded in [TESTING.md](TESTING.md).

## Administrator profile response safety

`20261216110000_admin_student_profile_null_safety.sql` makes `admin_student_profile` return `[]` for empty achievements and adds the administrator-only list of missing mandatory profile fields. Its private helper uses the same current academic, account, photo, biography, skill, interest and social-link checks used by the student completion gate. The helper has an empty search path and no direct API execution grant.

`20261216120000_admin_profile_orphaned_students.sql` lets administrators inspect a valid student Auth account when its `profiles` or `student_profiles` row is absent. It retains the existing null result for IDs without a student role. The TypeScript response parser validates required object shapes, normalizes nullable arrays, and throws on malformed values. RPC authorization errors remain errors. None of these changes relax profile completion or discovery authorization.

## Phase 5 organisation workspace and publication

Forward-only migrations `20261217000000_organiser_workspace.sql` through `20261217110000_organiser_submission_notifications.sql` extend the existing organisation and opportunity model. They add organisation invitations, opportunity revisions, daily organisation opportunity aggregates, moderation history and private poster metadata; exposed tables have RLS and organisation-scoped policies. Existing organisation membership, verification, opportunity and eligibility identifiers are reused.

Restricted RPCs implement organisation profile updates, draft persistence, submission for review, reviewer decisions, revision proposals/decisions, cancellation, archival, invitations and aggregate summaries. Review operations check current reviewer roles, exclude organisation members from reviewing their own content, and lock the target row before a state transition. Legacy authenticated direct-publication execution is revoked. Revision proposals do not overwrite the published row until approved.

Private analytics receipts keep an event UUID for idempotency and short-lived actor/listing/metric/bucket values for deduplication. A unique index permits one count per account, listing and metric per ten-minute bucket. `organisation_opportunity_analytics_daily` stores aggregate counts without personal identifiers. Receipt cleanup is implemented through the existing maintenance boundary but no hosted cleanup schedule is configured. Migration `20261217100000` removes existing eligibility group/condition rows before a draft changes to unrestricted, satisfying the opportunity guard trigger without altering published state. Migration `20261217110000` upserts a single account/opportunity decision notification on approved, rejected and resubmitted transitions. The full chain passed in the marker-protected disposable local QA project on 2026-12-21; see [PHASE_5_QA_REPORT.md](PHASE_5_QA_REPORT.md). No reset was run against the shared development database.

## Phase 6 content moderation and trust

Migration `20261218000000_content_moderation_trust_safety.sql` adds `opportunities.moderation_state` (separate from event lifecycle), report triage/assignment fields, and the restricted tables `platform_restrictions`, `moderation_cases`, `moderation_case_reports`, `moderation_case_notes`, `moderation_decisions`, and `moderation_appeals`. All six tables enable RLS and revoke direct API-role access. `notifications.dedupe_key` is uniquely indexed for idempotent system events. Submission/revision decision triggers append restricted decisions and update one current submission-update notification per account/opportunity.

The report write path is a rate-limited, duplicate-aware RPC. Direct inserts and updates are revoked. Column-level grants permit only safe reporter-visible fields; assignment, triage actor and reviewer feedback remain unavailable to ordinary API reads. The admin report queue omits reporter identity. `discoverable_opportunities` remains `security_invoker`, and base opportunity, eligibility and banner policies also exclude suspended/withdrawn rows from student reads. See [MODERATION_AND_TRUST.md](MODERATION_AND_TRUST.md) and [MODERATION_PERMISSIONS.md](MODERATION_PERMISSIONS.md) for operations and access rules.

Restriction records preserve identity, verification and organisation history. Expiry is checked at request time. Appeals are separate records and do not automatically lift restrictions. Decision and audit history has no direct user-table mutation path, though privileged database owners remain a trust boundary and the audit stream is not cryptographically immutable.

Migration `20261218010000_opportunity_search_page_sort_optimization.sql` changes only the search RPC's page-order strategy: it applies stable ordering and bounded pagination before the final response instead of assigning row numbers across the full matching result. Filters, returned totals, access gates and per-record eligibility remain unchanged. The migration was validated in the disposable QA project; see [PHASE_6_QA_REPORT.md](PHASE_6_QA_REPORT.md) for measurements and the shared-database migration blocker.

Phase 6.1 adds `20261218020000_report_management_and_duplicate_reviews.sql` and `20261218030000_verification_reviewer_capability_and_appeal_context.sql`. The former adds report queue indexes, bounded filter/count/sort options, reviewer directory/options RPCs, conflict-checked case/report assignment histories and private `opportunity_duplicate_reviews` records. Duplicate review decisions are append-only and do not merge or delete opportunities. The latter adds private `verification_reviewer_assignments` with administrator-only grant/revoke operations and updates verification RLS/RPC checks to read current capability state. Appeal queue data now includes the original user-visible decision context and permitted public decision history while excluding internal rationale and identity-document paths. No direct Storage access to verification evidence was added. All changes are forward-only; ordinary API roles cannot read or mutate the private capability or duplicate-review tables.

## Phase 7.1 referrals and points

Forward-only migration `20261220000000_referrals_and_z_points.sql` adds four RLS-enabled, direct-grant-revoked tables: `referral_reward_policies`, `student_referral_codes`, `student_referrals` and `z_points_ledger`. UUID foreign keys preserve referral history; unique constraints enforce code uniqueness, one active code per student, one referrer per referred account, one award per referral, one reversal per original award and unique idempotency keys. Checks constrain states, signed integer amounts and review metadata. Account deletion currently uses restrictive FKs for codes, referrals and ledger references, so account-erasure and retention policy review is required.

Auth insertion triggers treat signup metadata only as a hint and store a referral association only when a current active code resolves and the new student account meets attribution-time checks. Qualification uses `private.referral_account_is_eligible`, current verification/profile/account state, row locking, a versioned effective policy and an atomic ledger insert. Triggers cover Auth confirmation/bans, verification, profile/academic fields, skills, interests, social profiles, user roles and restriction rows. `public.reconcile_my_referrals` is a bounded authenticated RPC for an eligible user; the student page calls it to handle time-based restriction expiry without a row update. Milestone notifications use unique event keys and are progress-only.

Student RPCs expose only the current student's code, coarse referral progress and own ledger history. Administrator RPCs require a current administrator role and provide a bounded queue, fraud decision/reversal, code disable/rotation, future policy creation and reasoned adjustment. A reinstatement transaction is not currently supported. The initial policy is a provisional 100 points and does not enable redemption. Migration `20261220000000_referrals_and_z_points.sql` is applied locally as migration 51. The four tables have RLS and no direct `anon` or `authenticated` table privileges. See [REFERRAL_SYSTEM.md](REFERRAL_SYSTEM.md), [Z_POINTS_LEDGER.md](Z_POINTS_LEDGER.md) and [PHASE_7_1_QA_REPORT.md](PHASE_7_1_QA_REPORT.md).
# Phase 7 notification additions

Existing tables remain authoritative: `notifications` is the user inbox and `notification_preferences` is the per-account configuration. Forward-only migrations `20261219010000_notifications_and_delivery_queue.sql`, `20261219020000_notification_worker_rpc_and_digests.sql`, and `20261219030000_organisation_and_operations_notifications.sql` add optional channel settings, digest timezone/frequency, quiet hours, safe internal target paths, an archive timestamp, and trusted organisation/operator notification triggers. `20261219040000_discovery_query_optimisation.sql` applies measured statement-level search/index tuning without changing eligibility or visibility rules.

Two non-exposed private tables hold operational state: `private.notification_jobs` provides unique per-channel deduplication, due indexing, leases and bounded retries; `private.notification_alert_events` stores a publication event and UUID cursor for batched personalized fan-out. They have RLS enabled and no direct API grants. Service-only RPCs own claim, dispatch, completion, failure, digest scheduling and status operations. The public notification table continues to enforce recipient RLS and narrow read/archive updates.

All timestamps are `timestamptz`; configured timezone affects digest hour and quiet-hour delivery only. Opportunity open/closed and access predicates use database time.

The complete migration chain and notification policies passed in the isolated QA environment; 387 pgTAP and 44 REST/Storage assertions/checks passed. Phase 7 migration integration was not run against the shared local database; see [PHASE_7_QA_REPORT.md](PHASE_7_QA_REPORT.md).

## Mobile client

Phase 8 added no migrations, tables, views, policies or database functions. The Flutter client calls existing user-scoped Supabase RPCs and RLS-protected tables. Native image uploads use existing Next.js server routes. See [MOBILE_API_CONTRACT.md](MOBILE_API_CONTRACT.md).

## Phase 9D.1 Campus Ambassador foundation — pending isolated validation

Forward-only migration `20261230000000_campus_ambassador_programme_foundation.sql` adds private-schema records for the singleton disabled-by-default intake flag, programmes, cohorts, immutable versioned terms/conduct policies, canonical college capacity per cohort, student applications, review history and programme memberships. All new tables have RLS enabled and direct grants revoked from API roles and `service_role`. Public and authenticated workflows use narrowly granted RPCs that recheck current role and account state. Do not call this migration validated or apply it to a shared database until the independent marked QA project has passed database lint and the full migration/test chain.

Application affiliation is copied from the student's reviewer-approved `student_profiles.verified_college_id`. The eligibility predicate also checks confirmed, non-deleted, unbanned Auth state; the current student role; unexpired approved verification; active canonical college; approved academic year and graduation snapshot; the existing adult-pilot attestation; no pending academic reverification; and current account/student restrictions. Student text is stored only in the private application and never creates a directory record.

Selection serializes on the application and cohort and locks the configured campus row before checking global and campus capacity. It creates one unique `training_pending` membership. Activation requires completed training, current approved student eligibility and active programme/cohort dates. Membership permissions are limited to programme-scoped capabilities and do not alter `public.user_roles`. Application decisions, lifecycle changes and withdrawals write redacted audit events; trusted notifications use unique source event keys.

The foundation migration has 54 rollback-only pgTAP assertions in `supabase/tests/database/phase_9d_campus_ambassador_test.sql`. Migration `20261230010000_campus_ambassador_workspace.sql` adds private versioned training and review history, campus-scoped campaign and approved resource records, task assignments, privacy-safe text/URL evidence and review history. These new relations have RLS enabled and direct API grants revoked. Knowledge-check answer keys are omitted from the student RPC. Campaign/task enablement is a private default-off gate. Membership activation is guarded by reviewed required training and current student eligibility.

The workspace migration adds transactional RPCs for training, campaign lifecycle, assignment, bounded task/review queues, revision-safe submission and task decisions. Notifications use the existing inbox, per-user preference, and unique source event keys. Evidence files and arbitrary URL fetching are not supported. Current administration remains platform-administrator-only; there is no delegated programme-staff assignment table, so programme-local staff permissions remain a pilot blocker.

Current source inventory is 67 migrations, 12 SQL test files and 658 planned pgTAP assertions. The 9D.1 foundation/growth SQL file plans 109 assertions, while the existing workspace SQL file plans 39. Migrations `20261230030000_campus_ambassador_task_history_fix.sql` and `20261230040000_campus_ambassador_growth.sql` add the lateral submission-ID correction, private referral/link/visit/Impact Score tables, gated RPCs, aggregate reporting, and current-status membership filtering. All new private tables have RLS enabled and direct grants revoked. Growth and award flags default to false. Existing referral and Z Points records remain authoritative. This is an authored source inventory only. The new migration has not been applied, linted, or exercised against a database. No new pgTAP assertion is claimed as passed until the full manual marker-verified hosted QA workflow runs. See [CAMPUS_AMBASSADOR_ARCHITECTURE.md](CAMPUS_AMBASSADOR_ARCHITECTURE.md) and [PHASE_9D_CONTINUATION_CHECKLIST.md](PHASE_9D_CONTINUATION_CHECKLIST.md).


## Account privacy request source migration

Migration `20261231000000_account_privacy_requests.sql` adds `private.account_privacy_requests` and `private.account_privacy_request_events`, their RLS/index/constraints, and authenticated request/status/cancel plus administrator review RPCs. User and reviewer identifiers are stored without Auth foreign keys to allow future, policy-approved account cleanup. The record stores fixed state and reason codes only. Request history is append-only to API roles. `completed` is reserved for a future executor and no current RPC accepts it. There is no export, deletion, media cleanup or session restriction. The 37-assertion rollback-only test is authored but not executed.

# Zevunio architecture

**Status:** Phases 3A–3D, 4A–4F and the local Phase 5 organiser workspace are implemented. Phase 5 migrations and automated QA were validated in the disposable local project on 2026-12-21. Production identity-document and profile-photo collection remains disabled; local Phase 5 validation does not establish production readiness.

## System outline

```text
Next.js web client (App Router, TypeScript)
        │ HTTPS, authenticated server actions or route handlers
        ▼
Next.js server boundary ─── Supabase Auth
        │                     PostgreSQL + Row Level Security
        │                     Private Storage for verification documents
        └── Versioned API contract for future Flutter clients
```

The web application is the first client. Flutter apps should use the same documented backend API and authorization rules. Keep business rules independent of React components so that they can be reused by route handlers and tested directly.

## Implemented web boundary

- Public routes render the landing page and account entry points. Protected routes use a server layout that validates the Supabase identity with `auth.getClaims()` before rendering.
- `src/proxy.ts` refreshes the cookie-backed Supabase SSR session for incoming requests. Proxy refresh is a convenience and is not the final route authorization check.
- Server actions use the publishable key with the current user's cookie context and return generic authentication feedback. A server-only admin client is restricted to local verification upload reservations/Storage calls, reviewer image retrieval after live user/role/row checks, and the local retention worker.
- The `/auth/callback` Route Handler exchanges a one-time PKCE code, validates claims, copies Supabase cookie changes to its redirect response, and redirects only to an allowlisted path on `NEXT_PUBLIC_APP_URL`.
- Public signup stores a user-controlled display name in Auth metadata. A database trigger copies the bounded text into `profiles`; it does not read that metadata for roles, permissions or verification.
- `src/components/ui` contains reusable button, input, field, card, dialog and status primitives. Tailwind tokens define the brand palette. The small-screen header uses semantic disclosure navigation.
- Authenticated responses are marked `private, no-store`. Opportunity reads require current student verification, complete mandatory profile data and reviewer-approved academic attributes in both server authorization and RLS.

The protected `/dashboard` route is the student Opportunity Radar home. It uses the bounded `SECURITY INVOKER` `get_opportunity_dashboard()` RPC for recommended, closing, recent and upcoming sections. `/explore`, `/opportunities/[id]`, `/saved`, `/opportunities/submit` and `/submissions` provide search, details, bookmarks and student-submitted listings. Submissions require reviewer approval before publication. Phase 5 adds organisation-scoped publishing through `/organiser/*` and an independent queue at `/admin/organiser-opportunities`. Phase 6 adds restricted trust and safety routes under `/admin`, including moderation, reports, cases, organisation oversight, appeals and audit. Phase 3B adds `/onboarding/student`, `/onboarding/organiser` and `/verification/status`. Phase 3C adds `/admin/verifications`, student and organisation upload endpoints, and a no-store reviewer image endpoint. Identity and profile-photo routes remain disabled for deployed production. The only production-mode test exception is the independent, marker-verified disposable QA project on fixed loopback ports; it never accepts real documents. Phase 3D adds a one-shot or polling local maintenance worker; no hosted scheduler is configured.

Server actions validate form shape and call narrowly granted database RPCs. Versioned onboarding functions derive the student from `auth.uid()`, validate institution/course/state/interest inputs, store only a versioned adult-pilot acknowledgement (no date of birth), and cannot modify reviewer-approved snapshots. A claim change on an approved profile sets `academic_reverification_required_at`; the authorization helper and `active_opportunities` independently block feed access until a reviewer approves updated evidence. `create_organisation_application` creates one organisation-scoped owner membership and a `not_submitted` verification row without assigning the global `organiser` role or enabling publishing.

## Proposed repository structure

```text
.
├── AGENTS.md
├── docs/
│   ├── PRODUCT_REQUIREMENTS.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   ├── SECURITY.md
│   ├── VERIFICATION_POLICY.md
│   ├── SUPABASE_SETUP.md
│   ├── AUTHENTICATION.md
│   ├── TESTING.md
│   └── ROADMAP.md
├── public/
├── src/
│   ├── app/                  # Routes, layouts, loading/error states, API routes
│   ├── components/           # Shared accessible UI and design-system components
│   ├── features/
│   │   ├── auth/
│   │   ├── verification/
│   │   ├── opportunities/
│   │   ├── discovery/
│   │   ├── bookmarks/
│   │   ├── reminders/
│   │   ├── organiser/
│   │   └── moderation/
│   ├── lib/                   # Supabase clients, validation, shared utilities
│   │   └── supabase/           # Browser and cookie-backed server clients
│   ├── server/                # Server-only authorization and application services
│   └── types/                 # Generated database and shared API types
├── supabase/
│   ├── migrations/
│   ├── tests/database/
│   ├── seed.sql
│   └── config.jsonc
├── tests/
│   ├── unit/
│   └── integration/
├── .env.example
├── .gitignore
└── package.json
```

This is the current foundation structure. Add feature folders as workflows are implemented rather than filling the tree with empty files. `src/types/database.types.ts` is generated from the local `public` schema and is consumed by both Supabase clients.

## Trust boundaries and security
- Resolve the authenticated user on the server for every protected operation.
- Derive role and verification state from trusted database records. Do not accept role claims or verification flags from browser input.
- Enforce permissions in both server application logic and PostgreSQL Row Level Security. The database policy is the final data-access boundary.
- Keep Supabase service-role keys server-only and use them only for narrowly scoped administrative operations. Prefer user-scoped clients for normal requests.
- Store verification files in private buckets. Supabase Storage owns `storage.objects` and enables its RLS. Migrations leave no direct user Storage policies for the two verification buckets. A server route validates and decodes JPEG, PNG or WebP input, re-encodes it as JPEG, then stores it with a server-only client after checking the current user and database workflow. Reviewers receive authenticated no-store image responses after their live moderator/admin role and document row are checked. No signed URL is issued.
- Separate verification metadata from ordinary profile fields. Track verification decisions and administrative access with an audit trail that avoids copying document contents.
- Validate and normalize all input on the server. Validate external registration URLs and avoid open redirects.
- Add rate limiting and abuse controls to authentication, uploads, submissions and reminders before public launch.

## Data domains for future phases
- Organiser opportunity publishing and organisation-member workflows.
- Full report triage and moderation operations.
- Push notifications, deadline reminders and scheduled delivery.
- Android and iOS clients using the same authorization model.
- Referral System and Z Points (Phase 7.1), implemented on its feature branch; see the phase QA report for shared-local integration status.
- Open Source Collaboration and Project Ideas (Phase 10), documented only.
- Student networking, communities and teammate discovery (Phase 11), subject to separate privacy and safety design.
- Retention operations, backup deletion guarantees and production reviewer controls still require launch engineering.

Use UUID identifiers, UTC timestamps and explicit status enums or constrained values. Add indexes based on real query patterns. Prefer soft-deletion only where there is a clear audit or recovery need, with a corresponding retention policy.

### Phase 3B data decisions

- `college_requests` is separate from the approved college catalog. Students can submit and read their own request; only reviewers can see other requests. A request never inserts a college or becomes accepted automatically.
- Organisation type, official email, college affiliation and representative name live on `organiser_verifications`, which has member/reviewer RLS. They are not placed on organisation rows visible to verified students.
- Student academic claims and interests are writable through a validation RPC only. If an active approved student's claims change, the function sets an internal reverification gate and records a minimal audit event without academic values.
- The versioned adult-only pilot acknowledgement is a provisional product decision. It stores no birth date and requires legal/privacy review before public launch.
- The discovery view checks current student verification itself. This prevents a user's own previously published submission from appearing through the feed when row-level policies allow the user to manage that submission.

### Phase 3C verification data decisions

- `20261215030000_secure_verification_review.sql` adds private upload reservation tokens to the two verification rows. Server-only RPCs serialize concurrent submissions and accept only valid lifecycle transitions; a pending document cannot be replaced by a browser call.
- Authenticated table writes to verification rows and all direct Storage read/write/delete policies for identity buckets are revoked. `storage.objects` remains owned by Supabase with its existing RLS enabled. The two private buckets accept only JPEG, PNG and WebP up to 5 MiB.
- `sharp` fully decodes inputs within a 20-million-pixel ceiling and 10,000-pixel per-axis limit, rejects animation, auto-orients and re-encodes to JPEG to remove original metadata. No antivirus or malware scanning service is integrated.
- A local development upload route verifies the current Auth user, rechecks student role/profile state or organisation membership in the database, reserves the state and generated object key, writes the object, removes replaced objects through Storage, and then commits the new pending row. On a failed request it compensates when it can; reservations left by a crashed request are queued by Phase 3D.
- Reviewer pages load data through the user-scoped client and RLS. Image retrieval checks the current moderator/admin database role on every request, checks reviewer visibility and retention deadline, then returns a private no-store response using the server-only client. The endpoint is local-only; production returns 404 and the public UI cannot collect documents.
- Student review requires explicit reviewer confirmation of the college, programme and year against the image. Decisions lock the verification row, set one-year expiry on approval, record coarse rejection codes and write redacted audit history. Organiser evidence uses the same lifecycle and organisation-specific membership boundary.

### Phase 3D retention and cleanup decisions

- `20261215040000_verification_retention_worker.sql` adds a non-exposed `private.verification_document_cleanup` lease queue and `private.verification_retention_policy` defaults. The queue has no foreign keys to Auth accounts: account deletion must not discard work needed to delete its Storage object. It stores object keys and UUIDs only, has no Data API grants, and stores neither content nor error text.
- Retention defaults (7 days after final review; 30 days for unreviewed documents) are kept in one private policy row, adjustable only through a service-role RPC with a redacted audit record. They remain provisional pending privacy review.
- Verification triggers enqueue document paths at their deadline and replaced paths immediately. Upload reservations carry the intended generated object path; the scheduler moves reservations older than ten minutes into the queue so a crashed request cannot orphan an untracked object.
- The local worker expires stale approvals, schedules abandoned uploads, claims jobs with `FOR UPDATE SKIP LOCKED` and a ten-minute lease, calls Storage `remove()`, verifies absence with Storage `list()`, then clears only a matching SQL reference. A pending request becomes `expired` after its document is confirmed absent. Interrupted work is safe to retry; failures use fixed categories and exponential backoff capped at 24 hours.
- Review and cleanup coordinate through verification-row locks and the current unexpired cleanup lease. The worker accepts only canonical generated object keys in the two private verification buckets. `npm run db:maintenance` and `npm run db:maintenance:watch` reject non-loopback API URLs.
- No malware scanner, hosted schedule, cleanup alerting or provider backup/version deletion guarantee is implemented. An already-absent object is treated as idempotently cleaned after Storage confirms absence.

## API and mobile compatibility
Define API schemas independently of UI components. Version externally consumed routes, return stable error shapes, paginate list endpoints and document authentication and rate limits. Avoid coupling Flutter clients to Next.js server action formats. Shared validation schemas may be reused where platform-neutral.

## Environments and operations
Use separate Supabase projects for local/development, preview and production. Keep credentials in environment configuration and CI secret stores. Apply database changes as reviewed migrations. Add structured, redacted logs, error monitoring, backups and restore exercises before production. No production service is provisioned in Phase 1.

## Testing strategy
- Unit tests for eligibility evaluation, URL validation and role/ownership decisions.
- Database policy tests proving allowed and denied access for student, organiser and administrator roles.
- Integration tests for verification gates, submission moderation and external-link workflows.
- Accessibility and responsive checks for key routes.
- CI checks for linting, strict type checking, tests and production build.

## Phase 3A validation

The local auth browser suite exercises mobile navigation, student signup and email confirmation, password login and recovery, protected-route redirection, safe return paths, generic resend feedback, and verifies that organiser signup does not assign an organiser role. Supabase confirmation messages are consumed from local Mailpit. Phase-specific command results are recorded in [TESTING.md](TESTING.md).

## Phase 3B–D implementation

The local database adds `college_requests`, onboarding metadata on `organiser_verifications`, student adult-pilot and academic-reverification fields, server-only upload/review/retention RPCs and narrow profile review access. Its `active_opportunities` view checks current student access. Phase 3C adds decoded image validation, private reviewer retrieval and approve/reject/revoke screens. Phase 3D adds the private cleanup queue, stale-reservation scheduling, object deletion confirmation, retry leases and local expiry execution. Current assertions and browser-test results are recorded in [TESTING.md](TESTING.md).

## Phase 3.1 confirmation and directory implementation

Signup actions return an error unless the Auth request succeeds. Successful requests set short-lived HttpOnly cookies for the submitted email and allowlisted post-confirmation role intent, then redirect to `/signup/check-email`. The callback performs PKCE exchange and continues to student or organiser onboarding. Resend uses generic responses and a server-enforced cooldown. Local Mailpit guidance is only rendered for a loopback development origin.

Student onboarding uses `/api/onboarding/colleges`, `/api/onboarding/courses` and `/api/onboarding/specialisations`. The routes verify claims, read current roles and call bounded invoker search functions through the cookie-backed user client. RLS applies to each lookup and responses are `private, no-store`. The browser only holds the selected result and current query. The database uses trigram indexes for names and aliases plus location matching. General course options are clearly distinguished from institution-specific availability. Historical request endpoints remain for compatibility and review history, while current student onboarding does not submit an institution or programme request.

Institution reference data is imported separately from student/opportunity fixtures through the local-only CSV importer. Existing `colleges` UUIDs are preserved. Upstream update dates, local source-check dates, license state and provenance confidence are tracked separately. The local database has two curated Maharashtra records and 26,281 CC0 Wikidata-QID records, plus two synthetic seed rows. Wikidata records remain supplementary and unverified, with direct state/UT labels for 35 of 36 regions. See [INSTITUTION_DIRECTORY.md](INSTITUTION_DIRECTORY.md).

Historical missing-college requests remain separate from the catalog and require moderator/admin review. Current onboarding instead saves an `Other — Add my institution` claim directly to the student's unverified profile. The reviewer may associate it with an existing institution or create a sourced record as part of the locked student verification decision. No student-entered claim is automatically published to the shared directory.

The historical institution-specific programme-request endpoint and reviewer queue remain available for existing request history. The current onboarding form no longer sends those requests. Any future course-directory addition remains reviewer-controlled and requires reliable source attribution.

## Phase 3.2 academic and directory implementation

Migration `20261215060000_academic_levels_and_student_claims.sql` adds a database-managed course catalog and Indian state/territory list, student-entered institution claims, course and education-level claims, reviewer-approved snapshots, dynamic course specialisations, new search functions and new onboarding/review RPCs. It preserves college, branch and student IDs. Exact legacy course mapping is used where available, while academic year storage remains bounded through year 8. Only the six visible Class 11, Class 12 and Year 1–4 choices are available to new onboarding. A matching existing long-programme year is preserved without presenting an incorrect dropdown option.

Higher-secondary streams have a separate `higher_secondary` education level. Opportunity academic-year criteria include education level and match only reviewer-approved level/year snapshots. Custom institution details remain in the student profile and require a current reviewer to associate or source an institution as part of approval.

The searchable directory is bounded at the database, API and UI layers. A local CC0 Wikidata snapshot is supplemental only. It does not establish institution recognition, and missing city/district/state facts are not inferred. The importer is repeatable, dry-runnable, idempotent and local-container-only. Details and source limitations are in [INSTITUTION_DIRECTORY.md](INSTITUTION_DIRECTORY.md).


## Phase 2 implementation decisions

- The migration is the canonical schema, with ordered SQL files under `supabase/migrations/`. Postgres 17 is configured for the local CLI stack, with pgTAP enabled for database authorization tests.
- Application tables are in `public` with RLS enabled and explicit grants. Authorization helpers live in a non-exposed `private` schema. Sensitive verification object keys are excluded from client column-level SELECT grants.
- Verification status/expiry and organisation-scoped membership are checked from current database records, rather than user-editable Auth metadata. Security-definer helpers use an empty `search_path`. Restricted public RPCs perform reviewer and publish actions.
- At the Phase 2 baseline, student and organisation documents and opportunity banners used private buckets with Storage policies. Phase 3C removed direct identity-bucket user policies; only a current reviewer can read evidence through the local authenticated route. Phase 3D implements local Storage API cleanup and retry. Production collection still requires privacy review, abuse controls and a malware-scanning decision.
- `opportunity_eligibility_groups` is a supporting relation. A restricted opportunity needs at least one completed group before publication. Groups are AND conditions, values in each group are OR alternatives, exclusions reject matching values, and custom descriptions are human-reviewed.
- `active_opportunities` is a `security_invoker` view. The view and base-table RLS check publication state, registration deadline, event end time and current organiser/student verification. College, branch and academic-year eligibility uses trusted snapshots updated only by the reviewer verification function, not student-editable claims. Country/state restrictions use the verified college catalog. This keeps expired/cancelled items out without a background status job.
- Timestamps use `timestamptz` as UTC instants. Web/mobile clients convert to `Asia/Kolkata` for display.
- The browser and cookie-backed user-scoped server helpers use the publishable key. The separate server-only admin client uses a local secret only for the verification routes and maintenance operations. It is never used as a user-facing query client.
- The first migration explicitly leaves RLS ownership of `storage.objects` to Supabase. Its managed-table RLS is enabled in the local stack, confirmed after reset. The migration creates storage buckets and policies only.

## Phase 2.1 validation

Validated against the disposable local stack at `127.0.0.1:54322`. `npm run db:reset` applied the migration and synthetic seed. `npm run db:lint` passed for the application `public` and `private` schemas. `npm run db:test` passed all 45 pgTAP assertions. The local API test passed ten checks for anonymous access, verified and unverified feed results, self-approval denial, cross-account update denial, and private Storage upload/download authorization. Its synthetic PDF was removed after testing. The schema contains 21 application tables, 38 public foreign keys and 62 public indexes. RLS is enabled on all 21 application tables and Supabase-managed `storage.objects`; all three configured buckets are private. These results do not represent hosted or production validation.

Application `npm run lint`, `npm run typecheck`, and `npm run build` passed with the existing webpack build configuration. `npm audit` found zero vulnerabilities.

The private GitHub repository is configured as `origin` on `main`. Local credentials and Supabase generated state remain ignored. Verify the remote branch commit after the validated local commit is pushed.

## Unresolved privacy and operations

The local worker is implemented, but no hosted schedule or cleanup alerting is configured. The retention intervals in `VERIFICATION_POLICY.md` are provisional. Production needs privacy/legal review of retention and backup limits, under-18 eligibility, age-appropriate notices, consent/guardian requirements where applicable, safety controls and whether minors may use the service. The current schema does not collect birth dates or establish a minors policy.

See [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md), [SECURITY.md](SECURITY.md), [VERIFICATION_POLICY.md](VERIFICATION_POLICY.md) and [SUPABASE_SETUP.md](SUPABASE_SETUP.md) for schema, policy and operations details.

## Phase 3.3A profile completion and student management

Student profile routes use the cookie-backed SSR client and current database state. `/dashboard` requires a current student role, current approved verification and a positive database completion result. Incomplete approved students are sent to `/profile/complete`. Final completion is recalculated by PostgreSQL before the server action redirects. The `active_opportunities` view and underlying RLS policies independently require the same conditions, including live expiry and reverification checks.

`/profile` and `/profile/complete` read student-owned rows under RLS. `public.my_student_profile_details()` exposes only the current student's biography and a photo-available flag, while `avatar_path` remains inaccessible to normal API clients. Profile writes flow through `save_student_profile_details`; academic data remains read-only from reviewer-approved snapshots. The completion formula is computed from current stored data and does not use a mutable completeness flag.

`/admin/students` and `/admin/students/[id]` use current server identity and role checks and call role-checked RPCs. Database functions bound search and pagination and return only explicitly approved profile fields. `admin_student_profile` generates a redacted audit event. Profile image retrieval uses a separate no-store server route that rechecks current owner or administrator access before reading the private Storage bucket.

Profile-photo intake is a development-only server route. It validates decoded image bytes, dimensions and size, re-encodes as JPEG and writes with the server-only client. Verification evidence remains in a different private bucket and follows the separate reviewer/retention workflow. No profile image or verification file is public.

## Phase 3.3B interest and verification experience

The shared interest directory is database-managed and grouped. The reusable `InterestPreferenceSelector` is used by onboarding and mandatory profile completion/editing. It keeps subject interests, private custom labels, the Explore Everything choice and opportunity-type preferences distinct. Database writes go through `save_student_discovery_preferences`, while existing `student_interests` UUIDs remain compatible. `/profile` and the administrator profile response display self-reported selections separately from reviewer-approved academic snapshots.

Verification status is rendered from live, user-scoped database rows. `/api/verification/status` is a private no-store endpoint used by the pending-state refresh component. Polling is limited to 30 seconds while visible and stops after the decision changes. Database status-transition triggers generate deduplicated and redacted in-app notifications. The organizer section is displayed only when the current account has an organization membership/application record. Student-specific status is shown for active student context, not just the baseline student role on an organizer-only account.

Phase 3.3B adds five exposed RLS-enabled tables and updates generated Supabase types from the local schema. Referral and points functionality was out of scope for Phase 3.3B and was implemented later in Phase 7.1.

## Phase 4 student opportunity discovery

Protected dashboard, explore, detail, saved and submission routes live under `src/app/(protected)`. `src/features/opportunities` groups current-user gates, bounded query access, server actions, safe external URL helpers, form validation, private signed banner retrieval and reusable cards. The search route passes URL parameters to a typed `search_opportunities` RPC and never fetches the national opportunity directory to the browser. Protected responses remain dynamic and non-cacheable.

The database remains the authorization authority. A student route verifies the current Auth identity, current student role, current verification, profile completion and approved academic state. The invoker search function repeats the `private.can_discover_opportunities()` guard, while the view and RLS policies exclude unpublished, cancelled, expired, ended, unapproved or ineligible listings. Eligibility reads reviewer-approved snapshots. Bookmark, report and submission writes derive the user from `auth.uid()` and apply owner policies.

The deterministic score is read from a private deployment-owned weight table. Interest, opportunity-type and listed-skill signals, deadline proximity and publication recency affect order only after eligibility. The private table has no API grants. A restricted safe-search-path helper returns the weights to the authenticated search function. It does not grant row write access. Stable request-wide role and profile predicates are scalar subqueries in the search view and policy, allowing one evaluation per statement while per-listing academic eligibility remains live. Details are in [RECOMMENDATION_ENGINE.md](RECOMMENDATION_ENGINE.md).

Student opportunity submissions always enter review. `moderate_opportunity_submission` is a role-checked, row-locked decision boundary. A database trigger sends a deduplicated, redacted status notification. Full organiser publication and report triage are intentionally not part of the Phase 4 reviewer surface.

External registration uses an HTTPS-only, no-credential destination and a same-origin route that rechecks current listing and student access before redirecting. Synthetic `.invalid` links are not opened. Listing posters use the private Storage bucket. Student poster bytes pass through server decoding/re-encoding before the generated path is attached to the pending row. Signed URLs are brief and issued only after current access checks. There is no public student profile, public listing feed, AI service, payment flow or internal event registration.

Migration `20261216130000_discovery_unrestricted_fast_path.sql` avoids calling the per-opportunity eligibility helper for rows explicitly marked unrestricted. That is equivalent to the helper's unrestricted branch; restricted opportunities still use the live reviewer-approved academic checks through the invoker view, base-table RLS and private media policies. It does not relax the verified-and-complete student gate or expose the view to anonymous users. Isolated load measurements and the query-plan sample are recorded in `docs/PHASE_4_QA_REPORT.md`.

The protected dashboard reads only the student's permitted display name from `profiles`. It obtains the student's private photo path through the authorized self-photo RPC and streams the image through the existing no-store server route; it must not read `profiles.avatar_path` directly under the ordinary authenticated role.

Migration `20261216140000_admin_directory_photo_presence.sql` adds a boolean photo-presence field to the administrator-only directory RPC. It never returns Storage paths. Administrator avatars use initials when no photo is recorded and fall back to initials if a private image is missing or unavailable. The fixed fictional seeded student has matching synthetic image bytes only in the isolated QA Storage fixture.

The local fixture importer uses deterministic IDs and refuses non-loopback targets. It can update only its explicitly labeled synthetic opportunity records. It never resets or deletes Auth, profile, academic, verification or photo data. Use `npm run db:seed:opportunities` only for local development.

## Phase 5 organiser workspace

Phase 5 adds organisation-owned workspace routes under `/organiser`, an independent reviewer queue at `/admin/organiser-opportunities`, invitation acceptance, and organisation-scoped summary/analytics RPCs. Server actions resolve the current Auth identity and query current membership and verification. The user-scoped Supabase client is used for ordinary actions; service credentials are not sent to the browser. Database routines row-lock review decisions and reject self-review. Draft and revision writes use separate RPC paths, and only reviewers publish reviewed state. The authoring UI has six steps, supported multi-value eligibility criteria and local-only server-validated private poster upload/preview. Synthetic browser coverage verified draft persistence, invalid URL recovery, eligibility mode switching, reviewer approval and student visibility.

Migrations `20261217000000` through `20261217110000` are forward-only. Private analytics receipts are inaccessible to API roles and aggregate outputs are bounded. The final two migrations make restricted-to-unrestricted draft edits valid under the existing guard trigger and deduplicate verification/submission decision notifications. The isolated runner passed all 13 steps, including database, API/Storage, retention, browser and performance checks; results and limitations are in [PHASE_5_QA_REPORT.md](PHASE_5_QA_REPORT.md).

## Phase 6 trust and safety

Migration `20261218000000_content_moderation_trust_safety.sql` adds a human-operated trust and safety layer without replacing organiser publication review or student eligibility. Moderators/admins access bounded queue and case RPCs; ordinary users cannot directly write report triage, restriction, case, appeal or decision state. Reports are submitted through a validated database function and reporter-facing reads are limited to safe columns. Reviewer actions are row-locked and reject conflicts of interest. The reviewer report queue excludes reporter identity.

`moderation_state` is independent from event lifecycle. `discoverable_opportunities`, base opportunity RLS, eligibility RLS and private banner policies all consult it, so a suspended listing cannot leak through an alternate table or media path. `platform_restrictions` are checked synchronously by current authorization helpers; no scheduled job is required for expiry to take effect. Appeals are separate records and do not restore access automatically.

Phase 6.1 adds bounded report search/filter/pagination and reviewer options through server-side RPCs. Assignment and reassignment are current-role checked, conflict checked and audited with an append-only history. Duplicate comparisons are side-by-side and record a human decision without auto-merging or deleting listings. Appeal context displays only public reasons and outcome history; internal notes and reporter identities stay private.

Verification-review access is a separately assigned capability in the non-exposed `private.verification_reviewer_assignments` table. Current capability and account restriction are checked on each protected request. Administrators retain verification access; existing moderators are not automatically granted the new capability. The application does not infer wrongdoing from reports or risk signals, and it does not automatically remove content. Audit history is restricted but is not tamper-proof against privileged infrastructure owners. The regular local database is integrated through migration `20261218040000`; Phase 7 notification migrations remain isolated until the separate shared-local migration authorization is completed. See [LOCAL_DEVELOPMENT_MIGRATION_AND_RECOVERY.md](LOCAL_DEVELOPMENT_MIGRATION_AND_RECOVERY.md), [PHASE_6_QA_REPORT.md](PHASE_6_QA_REPORT.md) and [PHASE_7_QA_REPORT.md](PHASE_7_QA_REPORT.md).
# Notification delivery architecture

Phase 7 reuses `public.notifications` and `public.notification_preferences`. Server pages use user-scoped Supabase SSR and the existing self policies. A separate `private.notification_jobs` outbox and `private.notification_alert_events` cursor queue are inaccessible to API users. Only narrowly granted public worker RPCs accept the service-role claim; each RPC uses SECURITY DEFINER with an empty search path. Alerts are expanded in batches and do not run a full synchronous student fan-out during publication. Additional trusted triggers notify current organisation members and platform operators without placing evidence, invitation tokens or moderation notes in payloads.

Reminder delivery rechecks bookmark ownership, active publication/moderation state, registration deadline, organisation verification, current student verification, account restrictions, mandatory profile completion and verified academic eligibility. Local email is sent only by `scripts/notification-worker.mjs` through the QA Mailpit SMTP endpoint. It fails closed without the independent disposable marker, fixed ports and synthetic recipient domain. No hosted scheduler or production email service exists.

## Phase 7.1 referral architecture

Referral UI and sharing actions live in `src/features/referrals`; pages are `/referrals` and `/admin/referrals`. Student calls use the user-scoped Supabase SSR client and current access helpers. Administrator actions call narrow administrator-checked RPCs; referral feature code does not use the service key.

The signup action accepts an optional, well-formed code as untrusted Auth metadata. A database Auth insert trigger resolves that hint and records single-level attribution atomically. Qualification uses live Auth, roles, verification, reviewer-approved academic snapshots, mandatory profile completion and account restrictions. Trusted lifecycle triggers attempt qualification; the bounded `reconcile_my_referrals` RPC retries the current eligible student's pending referrals when an expiry timestamp changes eligibility without causing a row update. Award, referral transition and deduplicated in-app notices are transactional. The configured trusted origin is used for signup links.

Migration `20261220000000_referrals_and_z_points.sql` passed fresh isolated QA and a forward upgrade from a separate synthetic 50-migration Phase 7 baseline. It has not been applied to the shared local database. No referral worker or production delivery channel is configured. See [REFERRAL_SYSTEM.md](REFERRAL_SYSTEM.md) and [PHASE_7_1_QA_REPORT.md](PHASE_7_1_QA_REPORT.md).

## Phase 8 mobile client

The Flutter app lives in `apps/mobile` and uses the same Supabase project, Auth identities, PostgreSQL tables, RLS and restricted RPCs as web. Current access is read from backend state; Dart does not implement a second eligibility or referral-calculation authority. Existing private photo and identity upload routes now accept a Supabase-verified bearer token for native clients while retaining same-origin cookie checks for web requests. No migration or new database surface was required. See [MOBILE_ARCHITECTURE.md](MOBILE_ARCHITECTURE.md) and [MOBILE_API_CONTRACT.md](MOBILE_API_CONTRACT.md).

## Phase 8.2 organiser review communication architecture

Submission and revision transitions plus reviewer decisions write in-app notices and optional external delivery jobs in the same database transaction. The existing private outbox is extended with review audience scope, template key, provider acknowledgement/status fields and a service-only worker claim path. Review messages cannot enter the student eligibility-gated opportunity-alert lane. Reviewer and organisation contact rows are selected from current role/membership records and individual preferences. No client-supplied role or destination is trusted. A separately gated webhook accepts raw-body HMAC-SHA256 signatures and stores only deduplicated provider status identifiers. The WhatsApp provider remains mock-only in isolated QA and disabled otherwise. The migration is not approved for shared-local application yet; see ORGANISER_REVIEW_COMMUNICATIONS.md.


## Privacy request boundary

The privacy center uses user-scoped, authenticated RPCs and shares status across web and Flutter. An administrator-only RPC presents a minimal review queue. Recent authentication is read from the signed Supabase JWT `amr` timestamp. Request transitions do not invoke Auth Admin, Storage deletion, notification delivery, or data anonymization. This is a safe intake boundary while an approved retention/erasure workflow is absent, not a completed account lifecycle.

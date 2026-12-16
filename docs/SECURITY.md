# Zevunio security architecture

**Status:** Phases 2–3D, Phase 3.1–3.2 onboarding/directory changes and Phase 3.3A private profile/admin workflows are implemented locally. Verification and profile-image intake/retrieval remain local-only. Production identity-document and profile-photo collection remain disabled.

## Identity and trust

- Supabase Auth owns credentials. The application uses `auth.uid()` plus live database state for authorization.
- Role/verification claims in user-editable metadata are never used. Signup creates only the baseline student role. Elevated roles and organisation memberships have no public client write grants.
- RLS is enabled on every public application base table. Data API grants are revoked first and narrowly re-granted. Anonymous users cannot query the opportunity view. For student and organisation identity buckets, all direct end-user Storage policies are removed; only trusted server routes use a server-only key after live authorization checks. Tests exercise direct table and REST/Storage access under anonymous and authenticated identities.
- The `private` Postgres schema is not in the Supabase API exposed-schema list. Its authorization helpers are `SECURITY DEFINER` with `search_path = ''`, schema-qualified objects and execution grants limited to authenticated callers where required.
- Public-schema security-definer routines cover constrained onboarding, verification review, server-only upload reservation and retention jobs, and opportunity publishing/moderation. Each pins an empty search path, qualifies object names and has narrow grants. Maintenance/upload RPCs require the service role and are not executable by anonymous or authenticated clients.
- Verification status and expiry are checked against live rows on every protected query. Approved student access also requires the versioned adult-pilot acknowledgement and no academic reverification gate. Revocation immediately blocks discovery even if the status-cleanup job has not run.
- Claimed institution and academic details are separated from `verified_*` snapshots. The versioned student onboarding RPCs derive the caller, validate active catalog/state/course/interest rows and cannot change approved snapshots. Custom institution values stay in the student's `student_profiles` claim and do not insert into `colleges`. A change to an actively approved academic profile sets an internal gate, records a redacted audit event and removes protected feed access until a reviewer approves updated evidence.
- `create_organisation_application` derives the applicant from the current session, creates a scoped owner membership and a `not_submitted` verification row. It does not assign the global `organiser` role. Organisation evidence is required before the existing verified-publisher rules can permit publication.
- Historical `college_requests` remain for review and audit. The current student onboarding flow does not submit a separate institution request. Custom institution claims are reviewed together with the student's identity evidence.

## Authorization matrix

| Capability | Anonymous | Signed-in, unverified student | Verified student | Unverified organisation member | Approved org owner/admin/publisher | Moderator/admin |
| --- | --- | --- | --- | --- | --- | --- |
| Read active opportunity feed | Denied | Denied | Published, active and approved-org opportunities | Denied | Own organisation records plus active published feed when student-verified | Review access; discovery still relies on active view for user-facing feed |
| Read own profile / verification status | Denied | Own profile/status metadata | Own profile/status metadata | Own profile/status metadata | Own profile/status metadata | Reviewer metadata access |
| Read verification document | Denied | Denied through direct Storage; own status only | Denied through direct Storage; own status only | Denied through direct Storage | Denied through direct Storage | Current moderator/admin may use authenticated local-only reviewer route |
| Submit verification evidence | Denied | Local-only server route after onboarding check | Local-only server route when re-verification is allowed | Local-only server route for own organisation as owner/admin | Local-only server route for own organisation as owner/admin | No general user upload privilege |
| Submit a student opportunity | Denied | Denied | Pending review only | Denied | Only if also a verified student | Can review submissions |
| Publish an opportunity | Denied | Denied | Denied | Denied | Own approved organisation, with publisher-level permission | Can approve moderated student submissions |
| Change another user's or organisation's records | Denied | Denied | Denied | Denied | Denied | Only reviewed operations permitted by RPCs/RLS |
| Assign roles / change verification expiry | Denied | Denied | Denied | Denied | Denied | Through restricted reviewer RPC / trusted operations only |
| Read or write audit rows | Denied | Denied | Denied | Denied | Denied | Read only. Inserts are generated by trusted triggers; no client mutation |
| Complete student onboarding / search institutions | Denied | Own academic claims through validated RPC; bounded authenticated directory search | Own academic claims; edits trigger re-verification | Denied | Only if the member also has the student role | Review custom claims and legacy institution requests |
| Create organisation application | Denied | Own application; no publish permission | Own application; no publish permission | Own organisation only | Own organisation within current membership permissions | Review through restricted operations |
| Read own private student profile | Denied | Own details and status only | Own details and photo through authenticated no-store route | Denied unless also a student | Denied unless also a student | Administrator profile RPC and authenticated photo route only; moderators denied |
| Read another student's profile/social details | Denied | Denied | Denied | Denied | Denied | Administrator-only allowlisted profile RPC, audited |
| Direct Storage read/write of student profile photos | Denied | Denied | Denied | Denied | Denied | Denied directly. Local-only server routes mediate owner/admin reads and approved-student photo writes |
| Complete required profile / access dashboard | Denied | Cannot complete the verification-gated profile | Current approval and complete stored profile required | Denied | Only if also a currently verified, complete student | Not through the student dashboard |

A role may overlap (for example, a student who is also an organisation member). Each capability still requires the relevant current verification and scoped membership.

## Storage

- `student-verification` and `organisation-verification` are private buckets, limited to JPEG, PNG and WebP up to 5 MiB. No direct user policies exist for these buckets; application routes validate current user, onboarding state and organisation-specific membership before using the service-only Storage client.
- Verification objects have no public URLs. Reviewers use an authenticated, no-store image response with a live role/row check on every request. No signed URLs are issued. Students and organisation members can see their status but not retrieve raw documents.
- `opportunity-banners` is also private, limited to JPEG, PNG and WebP up to 5 MiB. Verified students can read objects only when their linked opportunity is active and its organisation remains approved.
- Storage policies on `storage.objects` govern object operations. Do not create a public bucket or enable public listing. Bucket configuration alone is not authorization.
- Supabase owns `storage.objects` and manages its RLS setting. The Zevunio migration intentionally does not `ALTER TABLE storage.objects`, while applying the narrow policies to its already-enabled RLS boundary. Local validation confirmed RLS remains enabled after reset.
- The local upload route checks byte limits and asks `sharp` to decode actual image data, validates dimensions/frames, orients and re-encodes to JPEG. Source metadata is removed. No antivirus or malware scanner is integrated, and the route returns 404 outside local non-production environments.
- Upload reservations persist an opaque destination key and expire after ten minutes. Stale reservation cleanup preserves crashed-upload paths for the worker. Resubmission deletes the previous Storage object and verifies its absence.

## Privilege and function review

Every `SECURITY DEFINER` routine sets an empty search path and fully qualifies object names. The private helpers read from database tables as their owner so RLS checks do not recurse. Public RPCs repeat explicit authorization before using elevated table access. Expiration maintenance is executable only by `service_role`. Do not add owner/bypass-RLS functions to the exposed schema without review. Avoid views that bypass RLS. `active_opportunities` is declared `security_invoker = true`, confirmed from catalog metadata and pgTAP.

The service secret bypasses RLS and remains server-only. Ordinary UI reads use the cookie-backed user-scoped client and RLS. The secret client is limited to local upload reservation and Storage, reviewer file streaming after live checks, and maintenance operations. It is never passed to a Client Component.

## Retention worker

`private.verification_document_cleanup` and `private.verification_retention_policy` are in a non-exposed schema with no Data API grants. Metadata triggers schedule document paths. The local worker validates each opaque path, uses Storage `remove()` and a follow-up `list()` check, then calls a service-only completion RPC to clear matching SQL metadata. Failures use fixed error categories and capped exponential retry; queue leases recover interrupted workers. The scheduler expires approvals and queues reservations older than ten minutes. The worker never stores or logs document bytes, error messages, or document paths. See [VERIFICATION_POLICY.md](VERIFICATION_POLICY.md) for local commands and provisional periods.

## Audit, monitoring and incident readiness

Audit records capture role assignment, organisation membership changes, verification state changes, opportunity lifecycle changes and student-submission moderation without document paths, ID data, secrets or free-form reviewer notes. Before launch, add central redacted application logs, alerting, rate limits, backup restoration tests and incident procedures.

## Remaining production security decisions

Production email delivery, distributed abuse rate limiting, CAPTCHA policy, MFA, malware scanning, a supervised hosted scheduler, backup/version cleanup, privacy approval and deployment remain incomplete. Local Auth limits and the maintenance watcher are development tools only. Before launch, threat-model account recovery, document upload/deletion, reviewer privilege and key compromise. Review privacy notice/consent, lawful basis, retention by region, data residency, breach response and applicable India privacy obligations with qualified counsel. Under-18 access is unresolved. The schema stores no date of birth and does not determine age; decide eligibility, age-appropriate notices, consent/guardian requirements and child-safety controls before enabling access for minors.

## Phase 2.1 validation and corrections

The migration initially failed because it attempted `ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY` on a Supabase-managed relation. That redundant statement was removed while keeping all bucket settings and nine Storage policies. The local stack confirmed Supabase's RLS remains enabled. A malformed synthetic seed tuple was corrected. Additional tests exposed and fixed reviewer-managed verification status/expiry enforcement, stale JWT context in the expiry test, and student-editable academic values influencing eligibility. Reviewer-approved snapshots now drive college/branch/year checks.

The Phase 2.1 baseline passed 45 pgTAP assertions. Phase 3B and 3C added onboarding, ownership, upload bypass and reviewer checks; Phase 3D adds retention grants, policy, queue scheduling and private-queue access checks. The REST suite uses a synthetic in-memory PNG and verifies direct user write/read/sign/delete denial and cross-account/anonymous denial. Exact current results and assertion totals are in [TESTING.md](TESTING.md).

## Phase 3A authentication controls

- Email and password actions validate input on the server. Signup and recovery feedback is intentionally generic, and signup never derives privileged roles from the submitted account type or Auth metadata.
- Server access checks use `auth.getClaims()` and the live Auth session. Role and verification checks remain database/RLS responsibilities. Protected layouts are not treated as a replacement for RLS.
- The PKCE callback accepts a constrained internal destination, uses `NEXT_PUBLIC_APP_URL` as its trusted origin, checks the exchanged claims, and carries cookie mutations onto the redirect response. Authenticated routes are not cacheable.
- A browser test caught a redirect-origin/cookie mismatch that discarded the new session after email confirmation. Callback redirects now target the configured origin, and signup/confirmation/login/password-recovery browser flows pass locally.
- The local `SUPABASE_SECRET_KEY` is not used by browser or application clients. The synthetic E2E Node helper uses it only for cleanup of fictional test identities, after refusing non-loopback API URLs. No key values are written to logs or test reports.
- Production rate limiting, CAPTCHA policy, email delivery configuration, MFA, account lifecycle controls and identity upload protections require separate security and operational review. Local Auth limits are for development only.

## Phase 3B onboarding controls

- Student onboarding values are revalidated by PostgreSQL. The RPC validates identity, name length, active college/branch pairing, year bounds, active interests, selection limits and an explicit provisional pilot acknowledgement.
- College requests are self-readable and reviewer-readable. Students cannot insert status/reviewer fields, modify or accept requests. Requests are rate-limited per account and never create a college automatically.
- Organisation type, official contact, affiliation and representative fields are stored on the member/reviewer-protected verification row. Organisation creation records only actor and organisation ID in the audit log; it never stores official email or documents in audit metadata.
- A Phase 3B test exposed that base-table owner access could otherwise make a user's own published submission visible through `active_opportunities` while academic reverification was pending. The view now requires current student verification directly, with a pgTAP regression assertion.
- The adult-only local pilot stores an acknowledgement timestamp and policy version, never a birth date. It is provisional and requires legal/privacy review; it is not a finalized minor eligibility or consent policy.

## Phase 3.1 confirmation and directory controls

- Signup redirects to a private, no-index confirmation route only after Supabase accepts the signup request. Failed requests remain on the form with an error. The address and student/organiser post-confirmation choice are carried in short-lived HttpOnly, SameSite cookies scoped to `/signup`, not URL parameters. The selected route is only a navigation preference. Public signup still grants only the baseline student role.
- Resend replies are enumeration-safe for pending, confirmed and unknown addresses. A 60-second server-side HttpOnly cookie enforces the resend cooldown, and the client disables duplicate submissions while a request is pending. A successful resend uses the same allowlisted student/organiser onboarding callback. Mailpit is shown only for loopback app configuration outside production.
- The original onboarding page requested all college and branch rows and filtered them in the browser. The local pre-import catalog had only two seed rows. The signed-in student `SELECT` policy already allowed unverified onboarding reads, so RLS was not hiding the requested institution. Search now uses bounded, no-store server routes and invoker RPCs under the signed-in RLS context.
- Unverified students can search institution names, source-attributed aliases and locations. Anonymous directory queries remain denied. Search APIs enforce current database role and use a user-scoped client. They do not use the privileged secret key.
- General programme results are labelled as general and can be combined with available institution-specific options. Student-claimed values remain separate from reviewer-approved eligibility snapshots.
- A missing-programme request is private to its requester and authorised reviewers. No client table writes are granted. Submission checks the current student role, active college, known programme and duplicates under transaction locks. Reviewer approval requires an HTTPS source and duration and records provenance; approval never affects student verification.
- Historical institution request status remains reviewer-controlled. Current onboarding no longer creates request rows. New catalog presence never approves a student's identity.
- Institution and programme search are authenticated, bounded and no-store. A same-origin check and current server identity protect the programme request route. The database RPC independently checks the student role, active institution, known programmes, duplicates and per-user request limits before writing.
- The importer permits writes only to the local named Docker database, validates provenance and duplicates, supports dry-run and upserts without deleting absent institutions. See [INSTITUTION_DIRECTORY.md](INSTITUTION_DIRECTORY.md) for current coverage and license status.

## Phase 3.2 institution and academic claim controls

- A directory choice or student-entered institution is never an identity or recognition assertion. The `Other — Add my institution` path writes only unverified student profile claim fields through `save_student_onboarding_draft_v2` or `save_student_onboarding_v2`. Authenticated clients have no direct update grant on those fields.
- New institution claims are reviewed with the student ID evidence. `review_student_verification_v2` requires a current reviewer role and a locked verification row. Approval requires associating an active canonical institution or providing a sourced institution record. Student names, city, state and website do not create shared directory rows on their own.
- `academic_education_level` separates higher-secondary, undergraduate, postgraduate, integrated, doctoral and professional study categories. Class 11/12 use higher-secondary years 1/2. Opportunity eligibility uses reviewer-approved level and year together, so a claimed Class 12 value cannot match an undergraduate year-2 restriction.
- The database retains year values through 8 for accurate legacy and long-programme data. The UI exposes exactly six standard choices through 4th Year and preserves an unchanged existing value beyond that limit. New callers cannot write a new year 5–8 value through onboarding without a compatible existing record.
- The national source snapshot is CC0 Wikidata data and is labeled `supplementary_unverified`. Aliases, source labels and website candidates retain their provenance and do not populate trusted city/district/official-website fields without review. AIKosh's OGL dataset download required login and its direct resource denied access, so it was not imported or accessed by bypassing controls.
- The Phase 3.2 local suite passed 127 pgTAP assertions and 16 REST/Storage checks. Phase 3.3A adds coverage and supersedes those counts. See the current results in [TESTING.md](TESTING.md).

No actual student or organiser identity document was used. Phase 3C removes direct client Storage paths, validates decoded image bytes, and checks current reviewer permission at retrieval time. Phase 3D deletes Storage objects through the Storage API, confirms absence, retries failures and clears metadata only after confirmation. These flows remain local-only; no malware scanner or hosted scheduler is integrated.

## Phase 3.3A profile and administrator controls

- A student route requires a validated Auth identity and current database role. Dashboard access additionally requires current approved verification and database-derived profile completion. Opportunity discovery is gated at both the RLS and active-view layers, with current verification and approved academic fields checked on every request.
- Ordinary authenticated roles do not have SELECT permission on `profiles.avatar_path`, nor direct write permission on profile bio, profile skills, or private social URLs. Profile writes use an owner-scoped server action and a validated database RPC. Omitted SQL-null parameters preserve fields in partial saves. An explicitly cleared required field is saved as incomplete and immediately removes protected feed access. Direct table writes cannot bypass the completion calculation.
- Student profile photos use the separate private `student-profile-photos` bucket. Direct client Storage reads and writes are unavailable. The local-only Node route checks the current Auth identity, student role, verification expiry, academic reverification state and adult-pilot acknowledgement. It validates file size, decoded format and dimensions using Sharp, re-encodes a bounded JPEG, strips metadata, uses a random user-scoped path and returns images with `private, no-store` headers. The secret Storage credential remains server-side. Removal calls Storage `remove()`, verifies absence through Storage `list()`, then uses a service-role-only database function to clear the matching key and write a redacted audit event. Failed removal does not clear the reference. The required-photo check immediately blocks dashboard and opportunity access after deletion.
- Admin directory and profile RPCs each check the current `administrator` database role. The route check is defense in depth. Directory queries are bounded and database-backed. Profile reads return an allowlist and record `admin.student_profile_viewed` without logging profile content or image keys. Image retrieval repeats the administrator check. Moderators do not receive the directory or full profile RPCs.
- Current social URL validation requires HTTPS, exact platform hosts, valid profile paths and no credentials, query or fragment. URLs are private self-reported details. The app never authenticates to, scrapes or fetches the linked accounts.
- The required LinkedIn, Instagram and GitHub URLs are a product policy, not a security proof. It can create access and accessibility barriers. Reassess proportionality and alternatives before broad launch.
- The `student-profile-photos` upload and delete routes are deliberately disabled outside local development. Profile photos do not yet have scheduled retention or full account-erasure cleanup. Real profile photos or identity-document intake remain prohibited until privacy/legal review and production retention, deletion, abuse controls, scanning decisions, backup handling, access monitoring and incident response are ready.

The database enforces current completion when access is requested, so a revoked, expired or re-verification-required student loses protected feed access even if an existing browser session remains active. Profile editing does not change reviewer-approved academic fields. Admin revocation uses the existing row-locked review function and confirmation UI.

## Phase 3.3B interest and verification controls

- Public interest categories, active interests and opportunity types are readable to authenticated student-role accounts, including unverified students so they can complete onboarding. These catalog rows are reference data only. Opportunity views, table RLS and eligibility checks continue to require current verification and a complete profile.
- `public.save_student_discovery_preferences` is the only ordinary-client write boundary for expanded interests and opportunity preferences. It derives the owner from `auth.uid()`, validates active IDs, uniqueness and bounded counts, and writes both normalized relation tables atomically. Direct insert/update/delete grants on private custom and preference rows remain revoked.
- Custom interest strings remain private to the student and authorized administrator profile function. They are not inserted into `interests`. Explore Everything satisfies only the interest-completion field. It cannot bypass student verification, academic eligibility or any other required profile field.
- Existing interest UUIDs and `student_interests` relations remain unchanged by the taxonomy migration. Additional catalog rows do not invalidate a previously valid selection.
- A database trigger creates redacted verification notifications only from trusted status transitions. `source_event_key` is unique and makes retries idempotent. Ordinary API users cannot insert notifications and can only read their own rows. Notification payloads do not contain document paths, image content, identity numbers or internal reviewer notes.
- `GET /api/verification/status` validates current Auth claims, checks the current student role and queries only current user-scoped rows through the SSR client. Responses use `private, no-store` and include no document metadata. The client refresh component polls only while status is pending and the tab is visible, then stops after a server-rendered decision. Manual refresh uses the same protected endpoint.
- The administrator student profile remains role-checked and audited. It now distinguishes student-reported interests/preferences from approved academic snapshots. Revocation still removes protected access from live DB checks without a new login.

## Phase 4 opportunity discovery controls

- `/dashboard`, `/explore`, `/opportunities/[id]`, `/saved`, `/opportunities/submit` and `/submissions` require a current verified student with complete mandatory profile data. The reviewer queue separately checks the current moderator or administrator role. Route checks are defense in depth, and the database invoker RPCs and RLS policies recheck current access.
- Opportunity visibility uses current lifecycle times and approved organiser state. Published does not mean independently verified. Student-submitted listings remain pending until a reviewer action. Listing creators cannot update their submitted content, self-approve or bypass moderation through direct REST calls.
- Structured academic filters use reviewer-approved student snapshots. Interests and skills are preferences only. Custom eligibility wording is clearly self-assessed and never represented as machine-verified.
- Bookmark and report records are account-scoped. Duplicate bookmarks are constrained by their existing unique key. One open report per account/listing/reason is constrained by a partial unique index. A report does not automatically remove a listing.
- `search_opportunities` is `SECURITY INVOKER`, requires the student-discovery predicate, clamps pagination and exposes only active eligible rows. The saved details view is `security_invoker = true`. Private ranking weights are stored in a non-exposed schema with no API table grants. Its safe-path getter is read-only and callable only by authenticated discovery; anonymous execution is denied.
- Stable current-user verification/profile and reviewer predicates are evaluated through scalar subqueries once per statement in the discovery view and opportunity/saved RLS policies. This is a planner optimization only. Per-listing eligibility and current verification requirements remain enforced.
- The unrestricted-only fast path in `20261216130000_discovery_unrestricted_fast_path.sql` is semantically equivalent to the unrestricted case of the existing eligibility function. Every restricted listing still passes the live reviewer-approved snapshot check. The view stays `security_invoker`, anonymous grants stay revoked, and no service credential is used by discovery.
- The admin directory's `photo_available` output from `20261216140000_admin_directory_photo_presence.sql` is a boolean only. It avoids unnecessary private-photo requests for records without an image; private object paths and image bytes remain available only through the authorized no-store image route.
- External URLs must use HTTPS, contain no credentials and cannot target local/private hosts. The outbound registration route repeats the current authorization/status check. It does not claim the destination is trustworthy or that clicking registers a student.
- `opportunity-banners` stays private. Students have no direct Storage write policy. The server decodes and re-encodes a bounded image before storing it. Reads are limited to current reviewers, eligible discoverers of a live published listing, or the owner of their own pending submission. Signed URLs expire quickly. No scanner is integrated, and crash-orphan poster cleanup remains a production requirement.
- Synthetic fixtures are clearly labeled, use reserved `.invalid` URLs and are inserted by a loopback-only idempotent script. The script does not reset or delete account data.

The latest Phase 4.1 isolated local validation passed 225 pgTAP assertions and 34 loopback REST and Storage checks; see [the QA report](PHASE_4_QA_REPORT.md) for exact commands, the separate synthetic environment and remaining coverage limits. These local results do not substitute for external security review, production abuse controls, malware scanning, full moderator operations or a privacy/legal review.

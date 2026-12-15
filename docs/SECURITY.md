# Zevunio security architecture

**Status:** Phases 2 and 3A–3D are implemented locally. Verification image intake and reviewer decisions, plus the retryable Storage cleanup worker, are local-only. Production identity-document collection remains disabled.

## Identity and trust

- Supabase Auth owns credentials. The application uses `auth.uid()` plus live database state for authorization.
- Role/verification claims in user-editable metadata are never used. Signup creates only the baseline student role. Elevated roles and organisation memberships have no public client write grants.
- RLS is enabled on every public application base table. Data API grants are revoked first and narrowly re-granted. Anonymous users cannot query the opportunity view. For student and organisation identity buckets, all direct end-user Storage policies are removed; only trusted server routes use a server-only key after live authorization checks. Tests exercise direct table and REST/Storage access under anonymous and authenticated identities.
- The `private` Postgres schema is not in the Supabase API exposed-schema list. Its authorization helpers are `SECURITY DEFINER` with `search_path = ''`, schema-qualified objects and execution grants limited to authenticated callers where required.
- Public-schema security-definer routines cover constrained onboarding, verification review, server-only upload reservation and retention jobs, and opportunity publishing/moderation. Each pins an empty search path, qualifies object names and has narrow grants. Maintenance/upload RPCs require the service role and are not executable by anonymous or authenticated clients.
- Verification status and expiry are checked against live rows on every protected query. Approved student access also requires the versioned adult-pilot acknowledgement and no academic reverification gate. Revocation immediately blocks discovery even if the status-cleanup job has not run.
- Claimed college and academic details are separated from `verified_*` snapshots. `save_student_onboarding` is the only authenticated write path for academic claims and interests; it derives the caller, validates active college/branch/interest rows and cannot change approved snapshots. A change to an actively approved academic profile sets an internal gate, records a redacted audit event and removes protected feed access until a reviewer approves updated evidence.
- `create_organisation_application` derives the applicant from the current session, creates a scoped owner membership and a `not_submitted` verification row. It does not assign the global `organiser` role. Organisation evidence is required before the existing verified-publisher rules can permit publication.
- `submit_college_request` stores a proposal for moderation. Students can read only their own request, cannot accept it, and the function never inserts into the college catalog. One request per student per 24 hours is enforced under a per-user transaction advisory lock. Organisation applications use a separate per-user 24-hour lock and limit.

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
| Complete student onboarding / request a college | Denied | Own profile and request through validated RPCs | Own profile and request; academic edits trigger re-verification | Denied | Only if the member also has the student role | Reviewers can read all college requests |
| Create organisation application | Denied | Own application; no publish permission | Own application; no publish permission | Own organisation only | Own organisation within current membership permissions | Review through restricted operations |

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
- The original onboarding page requested all college and branch rows and filtered them in the browser. The local catalog had only two synthetic colleges and no Army Institute of Technology record. The signed-in student `SELECT` policy already allowed unverified onboarding reads, so RLS was not hiding the requested institution. Search now uses bounded, no-store server routes and invoker RPCs under the signed-in RLS context.
- Unverified students can search institution names, source-attributed aliases and locations. Anonymous directory queries remain denied. Search APIs enforce current database role and use a user-scoped client. They do not use the privileged secret key.
- General programme results are labelled as general and can be combined with available institution-specific options. Student-claimed values remain separate from reviewer-approved eligibility snapshots.
- A missing-programme request is private to its requester and authorised reviewers. No client table writes are granted. Submission checks the current student role, active college, known programme and duplicates under transaction locks. Reviewer approval requires an HTTPS source and duration and records provenance; approval never affects student verification.
- Institution request status remains pending until an authorised reviewer decides it. The reviewer workflow can reject, approve against an HTTPS source or merge. New catalog presence never approves a student's identity.
- Institution and programme search are authenticated, bounded and no-store. A same-origin check and current server identity protect the programme request route. The database RPC independently checks the student role, active institution, known programmes, duplicates and per-user request limits before writing.
- Browser testing exposed layout movement when a no-results combobox closed during a click on the contextual request control. The combobox now defers dismissal briefly, allowing the click to complete before its result panel closes. The regression test exercises the request toggle and submission.
- The importer permits writes only to the local named Docker database, validates provenance and duplicates, supports dry-run and upserts without deleting absent institutions. The current two-record dataset has a permission-review-required status. See [INSTITUTION_DIRECTORY.md](INSTITUTION_DIRECTORY.md).

No actual student or organiser identity document was used. Phase 3C removes direct client Storage paths, validates decoded image bytes, and checks current reviewer permission at retrieval time. Phase 3D deletes Storage objects through the Storage API, confirms absence, retries failures and clears metadata only after confirmation. These flows remain local-only; no malware scanner or hosted scheduler is integrated.

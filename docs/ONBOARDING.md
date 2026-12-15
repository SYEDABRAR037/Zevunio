# Student and organiser onboarding

**Status:** Phase 3B onboarding plus Phase 3C local-only evidence review. Production document intake is disabled and publishing is not implemented.

## Student profile

1. A confirmed student account opens `/onboarding/student`.
2. The form searches the institutional directory through a debounced, paginated server route. Matching supports official names, verified aliases, city, district and state; the entire directory is never sent to the browser. Search remains available to unverified students under the existing authenticated RLS policy. The present reference import contains only two Maharashtra records and is not nationwide.
3. The student adds a name, college, branch, current academic year, expected graduation year and at least one interest.
4. For the provisional local adult-only pilot, the student confirms they are 18 or older. Zevunio stores the policy version and acknowledgement timestamp, not a date of birth.
5. The server action calls `public.save_student_onboarding`. The function derives the user from `auth.uid()`, requires the baseline student role, validates the college/branch pair, year bounds and active interest IDs, and saves profile and interests atomically.
6. The student sees `/verification/status` and may submit a generated/test image only when the local upload route is enabled. Upload endpoints are 404 in production.

The single institution combobox displays the selected institution and location. Missing institutions can be requested through a contextual disclosure that prefills the current query. Requests collect name, state/territory, city and optional HTTPS website, check the catalog and pending duplicates, and remain pending until reviewer approval, rejection or merge. A request never bypasses identity verification. Onboarding drafts are saved between steps so the student may leave and continue later.

The programme combobox searches both reliable institution-specific programmes and the general reference catalogue. General results are labeled and do not imply the selected institution offers them. A missing programme can be submitted through the same-origin authenticated request route. Reviewer approval requires an official HTTPS source and typical duration. Academic-year choices respect the selected programme duration where it is known. Student-claimed values remain separate from reviewer-approved snapshots.

The browser cannot write academic columns directly. The database RPC never changes `verified_college_id`, `verified_branch_id`, `verified_academic_year` or `verified_graduation_year`. If a currently approved student changes claimed academic details, the RPC sets `academic_reverification_required_at` and writes a minimal audit event with no academic values. `private.is_verified_student()` and the `active_opportunities` view immediately deny protected discovery until a reviewer approves the updated profile.

### Missing college

The form on `/onboarding/student` can submit a college request with proposed name, state, city and an optional HTTPS website. `public.submit_college_request` allows one request per account per 24 hours, serialized with a transaction advisory lock so simultaneous requests cannot race the limit. The requester can read their own request; reviewers can read the moderation queue. The request has no public insert/update grants and never creates or accepts a college automatically.

## Organiser application

1. Organiser-intent signup remains a baseline student account. After email confirmation it routes to `/onboarding/organiser`; the route preference is not an authorization claim.
2. The applicant submits organisation name/type, official email, optional HTTPS website, optional college affiliation and representative name.
3. `public.create_organisation_application` validates those fields and derives the creator from `auth.uid()`.
4. A database trigger assigns the creator `owner` permission only within that organisation. The RPC creates an associated `not_submitted` verification row with private contact/affiliation metadata and records a redacted audit event.
5. `/organiser/dashboard` and `/verification/status` show the applicant's own application state. They do not expose another organisation's contacts or documents. Organisation applications are limited to one per account per 24 hours, with a transaction advisory lock protecting concurrent requests.

No global `organiser` role is created through registration, and an application does not enable opportunity creation or publication. Local-only evidence can be submitted by the application owner/admin through the validated server route. Current moderators/admins review through `/admin/verifications`; decisions do not enable event publishing in this phase.

## Route permissions

All routes below use the protected layout, which validates the current Supabase identity with `auth.getClaims()`. The database additionally derives identity from `auth.uid()` and enforces RLS and function grants.

| Route | Purpose | Access |
| --- | --- | --- |
| `/onboarding/student` | Student-claimed academic profile and interests; college request | Authenticated baseline student |
| `/onboarding/organiser` | Organisation application | Authenticated baseline student |
| `/verification/status` | Own student and organisation status metadata | Authenticated user; RLS scopes records |
| `/organiser/dashboard` | Own organisation workspace and application shell | Authenticated user; membership RLS scopes rows |
| `/dashboard` | Student account overview | Authenticated user |
| `/admin/verifications` | Pending evidence queue, current approvals, revoke actions and redacted review history | Current moderator or administrator |
| `/api/verification/student` | Validated student image intake | Current student with complete local onboarding; local Supabase only |
| `/api/verification/organisations/{id}` | Validated organisation evidence intake | Current organisation owner/admin; local Supabase only |
| `/api/admin/verifications/{kind}/{id}/document` | Reviewer evidence stream | Current moderator or administrator; local Supabase only |

The status page receives no object path, signed URL, reviewer private note or raw ID data. A rejection code is translated to safe user-facing guidance.

## Provisional age acknowledgement

The adult-only pilot gate is explicitly temporary. It is not a final decision about minors, consent or eligibility. Before production, qualified privacy/legal review must determine whether minors may register, what age assurance and notices are appropriate, and whether guardian consent, safety escalation or other safeguards are needed. Do not add date-of-birth collection as a shortcut.

## Local testing

Use only local Supabase and fictional `.example.invalid` seed records.

```sh
npm run db:reset
npm run db:lint
npm run db:test
npm run db:test:api
npm run db:types
npm run lint
npm run typecheck
npm run test:e2e
```

`db:reset` destroys only the disposable local database; verify Supabase reports `127.0.0.1:54322` first. E2E signup uses local Mailpit. Database tests cover denied direct student academic updates, onboarding RPCs, college-request privacy, organisation ownership, no role escalation, reverification feed blocking, direct Storage denial, retention scheduling and private cleanup-job access. The retention integration test uses generated images and exercises confirmed deletion, retry backoff, missing objects and concurrent claims. No actual identity documents are used.

For local seeded role accounts, see [SUPABASE_SETUP.md](SUPABASE_SETUP.md#synthetic-test-accounts). The bootstrap utility writes fresh random passwords to an ignored owner-only file and refuses non-loopback Supabase URLs.

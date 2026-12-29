# Opportunity lifecycle and student submissions

Phase 4 adds protected student discovery and a limited student-submission review workflow. It does not provide organiser opportunity publishing or a full moderation console.

## Data model

The existing `opportunities` table remains the listing record. New discovery metadata reuses categories, opportunity types, interests, skills, institutions, organisations and eligibility relations. Two normalized tag relations connect listings to relevant subjects and skills.

- `opportunity_interests` stores subject matching signals.
- `opportunity_skills` stores self-reported-skill matching signals. These tags do not prove skill or create eligibility requirements.
- `opportunity_submissions` tracks the student submitter and pending, published or rejected moderation state.
- `saved_opportunities` retains account-owned bookmarks.
- `reports` records student concerns without automatically unpublishing a listing.
- `saved_opportunity_details` is a `security_invoker` view with live status derived from database time.

Student submissions are created by a restricted, auth-derived database operation and always begin in `pending_review`. Their creator cannot edit the listing or approve it after submission. A moderator or administrator can approve or reject a pending submission through a row-locked operation. Approval publishes the listing but does not verify its host or event. Organisation-authored records remain subject to the existing organisation approval and permission model. Full organiser publishing is deferred to Phase 5.

The student dashboard calls `public.get_opportunity_dashboard()` once for its four bounded sections (recommended, closing, recent and upcoming). This is a `SECURITY INVOKER` function and reads candidates only from the live eligible discovery view. The explore/search route continues to use `public.search_opportunities` with bounded pagination.

## Lifecycle and current status

Publication states are `draft`, `pending_review`, `published`, `rejected`, `cancelled` and `archived`. Invalid transitions are rejected by database guards. Published rows cannot silently change their creator or organisation. A rejected or cancelled listing remains retained for historical review.

Registration and event status are calculated from UTC `timestamptz` values whenever read. A registration window is open when its opening instant has arrived and its deadline has not passed. It may be labeled opening soon when the opening is within 14 days. A listing is unavailable when registration is closed or its event has ended. Cancellation and publication status are also checked in the query, so delayed background jobs cannot keep a listing in active discovery.

Dates are rendered in `Asia/Kolkata` on the web. Database comparisons use absolute instants and the server clock.

## Eligibility

Unrestricted means the listing has no eligibility groups. Restricted listings use groups combined with AND. Alternative values within a group are combined with OR. Exclusion groups remove matching students. Machine-evaluable criteria use reviewer-approved academic snapshots. They never use editable academic claims. Custom eligibility text requires student self-assessment and is shown as an additional condition. The interface does not claim that those conditions have been verified.

## External registration

Zevunio never registers a student on an event site. Registration destinations must be valid HTTPS URLs without embedded credentials or local/private hosts. The button displays the destination hostname and is unavailable before opening, after deadline, or for cancelled/unavailable listings. Outbound navigation uses a server route that reloads current eligibility and lifecycle state before redirecting. A click does not prove that an external registration succeeded. No payments are handled by Zevunio.

Fictional demo records use the reserved `.invalid` domain and cannot be opened through the registration route. A verified organiser is labeled as a verified organiser. That label does not mean the event itself was independently verified.

## Private posters

The `opportunity-banners` bucket is private. Organisation-managed banner policy remains in force. A student poster is accepted only through a trusted server action, decoded and re-encoded as WebP, limited to 5 MiB, bounded by dimensions and pixel count, and stored at a generated account-scoped path. Students have no direct Storage write policy. Only a reviewer, a student with valid discovery access to a published eligible opportunity, or the submitter of that pending record can read a matching object. The application issues short-lived signed URLs after current authorization checks.

No malware or antivirus scanner is integrated. A process crash can leave an unattached upload. A retryable orphan cleanup worker for opportunity posters is still required before production uploads.

## Reports and moderation boundaries

Students can report an accessible opportunity with a fixed reason and optional bounded detail. One open report for the same student, opportunity and reason is prevented by a unique partial index. RLS scopes ordinary reads to the reporter and permits current reviewers to inspect report rows; reviewer updates remain database-authorized. One report does not remove a listing. The current Phase 4 reviewer surface handles pending student submissions only, and does not provide a report-review queue or full triage interface. Report triage and bulk moderation are deferred to Phase 6; organiser publishing remains Phase 5.

## Local synthetic fixtures

Run `npm run db:seed:opportunities` only with the local Supabase stack. The importer refuses non-loopback configuration, uses deterministic synthetic listing identifiers, labels fictional events visibly and upserts only those identifiers. It does not delete user accounts or alter student profiles, verification, photos, interests or bookmarks. The current local dataset contains 50 synthetic demo listings across 33 state/territory labels, including open, future-opening, expired, cancelled, draft and rejected examples. The set is not a real opportunity directory or a complete geographic sample.

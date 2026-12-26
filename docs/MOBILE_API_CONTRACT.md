# Mobile API contract

## Common rules

- Supabase data calls use the signed-in user's JWT and existing RLS.
- Mobile requests to Next.js upload routes use `Authorization: Bearer <Supabase access token>` over HTTPS in production. The server verifies the token with Supabase Auth and derives the actor ID from that verified user. Client-supplied user IDs, roles and verification claims do not grant access.
- Bearer requests are user-scoped. The server-only Supabase secret is never included in the Flutter app.
- JSON errors are safe, concise and non-cacheable where returned by private endpoints. Identity images, access tokens and signed URLs must not be written to logs.
- Dates use ISO-8601 timestamps with UTC storage. UI deadline labels display India Standard Time.
- RPC response collections may be null. Dart parsers normalize known nullable collections at the response boundary and reject neither authorization errors nor network errors as successful empty results.

## Authentication and discovery

Auth registration, confirmation, resend, sign-in, recovery and session refresh use Supabase Auth. Current student access uses the existing `student_current_verification`, `student_profile_completion`, restriction, onboarding, discovery, bookmark, submission, report, notification and referral RPC/table policies. Opportunity eligibility and reward calculations are not reproduced in Dart.

Search uses `search_opportunities` with bounded page sizes and offsets. The app displays returned recommendation explanations and self-assessment warnings without claiming that self-reported skills are verified.

## Existing multipart routes used by mobile

### `POST /api/verification/student`

- Auth: verified Supabase Bearer token.
- Multipart field: `document`.
- Content: server-decoded and re-encoded image under the existing backend size/dimension policy.
- Success: HTTP 201 and a short status message.
- Failure: 400 invalid content, 401 invalid/absent identity, 409 concurrent lifecycle lock, 413 size limit, 422 lifecycle not allowed, 503 temporary storage/recording failure.
- Production: disabled until the existing privacy, malware scanning, operational and retention requirements are approved.

### `POST /api/profile-photo`

- Auth: verified Supabase Bearer token.
- Multipart field: `file`.
- The server checks current student role and approval, validates decoded bytes, and uses server-only Storage access.
- Success: HTTP 201 with `{ "saved": true }`.
- Production: disabled until production photo intake is approved.

### `GET /api/profile-photo`

- Auth: verified Supabase identity and the existing authorized-photo-path RPC.
- The route derives the current user from the verified bearer token and accepts no client-supplied user ID.
- Returns the caller's private JPEG with `Cache-Control: private, no-store` or a not-found response.
- Cross-account profile photos remain unavailable.

### `DELETE /api/profile-photo`

- Auth: verified user and current student approval.
- The server confirms Storage deletion before clearing the database reference.
- Profile completion is re-evaluated after deletion.

These are existing endpoints with narrowly added verified bearer-token transport support. No database migration or endpoint that accepts client authority was added.

The Android native QA has six passing independent targets. They cover selected bearer-authenticated profile/media reads, protected opportunity access, account switching, bookmark mutation, notification preference/read changes, moderation-gated student submission, duplicate report idempotency, signup validation and confirmation receipt through isolated Mailpit, and a custom-institution/Class 11 onboarding write verified from persisted backend state. Onboarding keeps claims unverified. The native suite does not complete an email callback or password reset, exercise verification uploads, cover every synchronization path or validate iOS. The database and REST/Storage suites remain the broader authorization coverage.

For outbound event registration, the mobile client permits only parsed HTTPS URLs with a non-empty host, no user-info credentials and no `.invalid` host (including a trailing-dot variant). It presents the destination hostname before handing the URL to the system browser. This client guard supplements the server/database URL validation; it does not establish that the host is verified.

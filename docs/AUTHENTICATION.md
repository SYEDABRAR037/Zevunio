# Authentication and route access

**Status:** Phase 3A/3B local implementation. Production email, account lifecycle and abuse controls still need review.

## Implemented flows

- Student and organiser signup entry points collect a display name, email and password. Both create the same baseline `student` role through the database Auth trigger. The selected account type only chooses the safe internal first-onboarding route after confirmation; it is not a role assignment. Organiser signup does not create an organisation until the authenticated organiser application is submitted.
- Email/password login, email confirmation, confirmation resend, forgot password, recovery link handling, password update and logout use Supabase Auth.
- Signup requires a 12-character password with lowercase, uppercase and numeric characters. Inputs are validated in server actions; account errors use generic user-facing responses.
- The callback exchanges a one-time PKCE code, checks the resulting claims, and redirects to an allowlisted internal path on the configured application origin.
- Student accounts enter `/onboarding/student` after confirmation; organiser-intent accounts enter `/onboarding/organiser`. Both remain baseline student accounts until an authorised organisation review process grants scoped capabilities.
- Authenticated pages use a cookie-backed Supabase SSR client. `getClaims()` verifies the current session on the server; `getSession()` and browser state are not used as server authorization.

## Routes and current access

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Product introduction. The opportunity preview is explicitly illustrative. |
| `/login` | Public | Email/password login. |
| `/signup` | Public | Choose student or organiser entry point. |
| `/signup/student` | Public | Student account registration. |
| `/signup/organiser` | Public | Organiser-intent account registration. |
| `/signup/check-email` | Public | Confirmation instructions. |
| `/signup/resend` | Public | Generic confirmation resend. |
| `/forgot-password` | Public | Generic recovery email request. |
| `/reset-password` | Recovery session | Set a new password. |
| `/auth/callback` | Supabase PKCE code required | Exchange and validate a one-time callback code. |
| `/dashboard`, `/settings` | Authenticated | Protected student shell and settings. |
| `/onboarding/student` | Authenticated | Student profile, college, branch, year and interest setup. |
| `/onboarding/organiser` | Authenticated | Organisation application details; no document upload or publishing. |
| `/verification/status` | Authenticated | Own student and organisation verification metadata, without document paths. |
| `/organiser/dashboard` | Authenticated | Own organisation membership and application status shell. |

New accounts are unverified. Phase 3B implements claimed student onboarding and organiser applications but not an opportunity feed, verification uploads, reviewer routes or admin bootstrap workflow. The database validates onboarding writes and the RLS-protected opportunity tables remain the final data boundary.

## Session and redirect architecture

- `src/lib/supabase/browser.ts` creates the browser client with the public publishable key.
- `src/lib/supabase/server.ts` creates a cookie-backed server client with the same publishable key.
- `src/lib/supabase/proxy.ts` refreshes the session with `getClaims()` and carries changed cookies and response headers forward. `src/app/(protected)/layout.tsx` independently checks the claims before rendering protected pages.
- `/auth/callback` uses an explicit Route Handler cookie adapter so PKCE session cookies are attached to its redirect response. It derives its origin from validated `NEXT_PUBLIC_APP_URL` and limits `next` to known internal routes.
- Protected responses and callback redirects use private no-store cache headers.

The signup trigger copies the bounded `display_name` Auth metadata into `profiles`. That field is user-controlled text only. Neither user metadata nor the submitted account-type selector can assign a role, verification state or organisation membership.

Student profile changes call `save_student_onboarding`, which derives the caller from `auth.uid()` and validates the college/branch relationship, year bounds and interest taxonomy. A missing institution goes through `submit_college_request`; it never becomes an accepted college without moderation. Organisation details go through `create_organisation_application`; the database creates an owner membership only for that organisation and a `not_submitted` verification row, while preserving the baseline global role. Academic claim changes after approval immediately set a reverification gate and remove protected discovery access until reviewer approval.

The student onboarding form includes a versioned adult-only local-pilot acknowledgement. It records only a timestamp and policy version, not date of birth. This is provisional and needs privacy/legal review before launch.

## Environment and email

Local development uses the publishable key for app clients and sends confirmation/recovery mail to local Mailpit. Keep `.env.local` ignored. Never name a secret key with `NEXT_PUBLIC_` or import a privileged key into a client component. No production SMTP, CAPTCHA provider, hosted callback URL or production credentials are configured.

Supabase Auth local limits are configured for development. The application has no additional distributed rate limiter yet. Before production, set suitable Auth rate limits, email delivery controls, abuse detection and CAPTCHA policy; configure HTTPS callback origins; review password and recovery requirements; and threat-model session revocation and account deletion.

## Local workflow

1. Start Docker Desktop and run `npm run db:start`.
2. Copy `.env.example` to `.env.local`, then use only credentials from `npx supabase status` for the local stack.
3. Run `npm run dev` and open `http://127.0.0.1:3000`.
4. Use `npm run test:e2e` to exercise signup, Mailpit confirmation, login, recovery, route gating and organiser-role non-escalation with fictional addresses.

See [TESTING.md](TESTING.md) for the verified local results and [SECURITY.md](SECURITY.md) for the trust boundaries.

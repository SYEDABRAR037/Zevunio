# Testing and validation

## Commands

```sh
npm run db:start
npm run db:reset       # destructive to the disposable local database only
npm run db:lint
npm run db:test
npm run db:test:api
npm run db:types
npm run lint
npm run typecheck
npm run build
npm run test:e2e
npm audit
```

Before `db:reset`, confirm `npx supabase status` reports the local target at `127.0.0.1:54322`. The project has no linked hosted Supabase project. Browser tests require Docker, local Supabase, local Mailpit and Playwright Chromium (`npx playwright install chromium`).

## Phase 3A results

Validated locally on 2026-12-15:

| Check | Result |
| --- | --- |
| Fresh `npm run db:reset` | Passed. Applied the foundation and auth display-name migrations and fictional seed to local Postgres. |
| `npm run db:lint` | Passed. No `public` or `private` schema errors. |
| `npm run db:test` | Passed. 45 pgTAP assertions. |
| `npm run db:test:api` | Passed. 10 REST and Storage access checks. |
| `npm run db:types` | Passed against local `public`; no generated type diff because Phase 3A added no public table, column or RPC. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed using the preserved `next build --webpack` command. |
| `npm run test:e2e` | Passed. Four Playwright browser tests, including confirmation/recovery through local Mailpit. |
| `npm audit` | Passed. Zero known vulnerabilities at audit time. |

The browser tests verify the responsive public navigation, illustrative-only public preview, signup and confirmation, user profile display name, baseline role assignment, login, protected-route redirect, open-redirect rejection, password recovery, generic resend feedback, and the absence of organiser-role escalation. Synthetic user rows are cleaned from the local Auth API. The landing capture is an ignored artifact under `test-results/phase3a-*.png`.

## Phase 3B results

Validated locally on 2026-12-15 after a fresh reset of the disposable database at `127.0.0.1:54322`:

| Check | Result |
| --- | --- |
| `npm run db:reset` | Passed. Applied the foundation, Auth display-name and onboarding migrations; loaded fictional seed data on the local stack. |
| `npm run db:lint` | Passed. No schema errors in `public` or `private`. |
| `npm run db:test` | Passed. 64 pgTAP assertions, including all original Phase 2.1 checks plus onboarding, request privacy/rate limits, organiser ownership, no role escalation, audit redaction and re-verification feed gating. |
| `npm run db:test:api` | Passed. 10 local REST/Storage authorization checks; synthetic PDF is deleted after the test. |
| `npm run db:types` | Passed. Types generated from the local `public` schema and used by both typed Supabase clients and onboarding routes/actions. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed with the existing `next build --webpack` configuration. |
| `npm run test:e2e` | Passed. Four Playwright tests: responsive public navigation; signup, email confirmation, student onboarding, college request, status, login and recovery; organiser onboarding without role escalation; generic resend response. |
| `npm audit` | Passed. Zero known vulnerabilities in the audited lockfile. |
| `npm run db:bootstrap:test-users` | Passed locally. Verified synthetic account sign-in and wrote generated credentials to the ignored mode-0600 file. |

The E2E suite writes ignored screenshots to `test-results/phase3b-student-onboarding.png`, `test-results/phase3b-student-dashboard.png` and `test-results/phase3b-organiser-dashboard.png`. No identity documents or non-synthetic personal data were used.

## Local Auth test note

The current local GoTrue version returns a database scan error from `auth.admin.listUsers` after confirmed test accounts have null `confirmation_token`. The E2E helper avoids list-users and reads the exact generated `example.invalid` test identity from the local `auth.users` table, then deletes it through the local Auth Admin API. It refuses non-loopback Supabase API URLs, runs only in the Node test process and never prints keys, auth tokens or email links. This local CLI/Auth interaction should be rechecked when the Supabase CLI is upgraded.

## Coverage not yet implemented

Phase 3B does not yet include document validation/upload, reviewer queue/actions, short-lived reviewer document access, admin UI, retention deletion workers/retries, orphan cleanup or expiry scheduling. Production email, rate limiting beyond local Auth and onboarding-function limits, adult/minor policy and actual student documents are also out of scope. These remain Phase 3C/3D and launch-readiness work. No real student information or identity document was used.

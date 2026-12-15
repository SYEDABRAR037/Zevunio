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

The browser tests verify the responsive public navigation, illustrative-only public preview, signup and confirmation, user profile display name, baseline role assignment, login, protected-route redirect, open-redirect rejection, password recovery, generic resend feedback, and the absence of organiser-role escalation. Synthetic user rows are cleaned from the local Auth API. The UI captures are ignored artifacts under `test-results/phase3a-*.png`.

## Local Auth test note

The current local GoTrue version returns a database scan error from `auth.admin.listUsers` after confirmed test accounts have null `confirmation_token`. The E2E helper avoids list-users and reads the exact generated `example.invalid` test identity from the local `auth.users` table, then deletes it through the local Auth Admin API. It refuses non-loopback Supabase API URLs, runs only in the Node test process and never prints keys, auth tokens or email links. This local CLI/Auth interaction should be rechecked when the Supabase CLI is upgraded.

## Coverage not yet implemented

Phase 3A does not test onboarding forms, uploads, reviewer authorization, deletion workers, expiry scheduling, admin account provisioning or production email. These belong to later sub-phases. No real student information or identity document was used.

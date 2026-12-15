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

## Phase 3C–3D results

Validated against the disposable local Supabase stack on 2026-12-15. The current outcomes below supersede the historical Phase 3A/3B assertion totals above.

| Check | Result |
| --- | --- |
| `npm run db:reset` | Passed. Ordered migrations and fictional fixtures applied to local Postgres only. |
| `npm run db:lint` | Passed. No errors in the application `public` or restricted `private` schema. |
| `npm run db:test` | Passed. 84 pgTAP assertions, including verification lifecycle, server-only upload reservations, reviewer authorization, private cleanup queue, cleanup leases and lifecycle coordination. |
| `npm run db:test:api` | Passed. 12 direct local REST and Storage checks, including direct identity-document write/read/sign/delete denial, cross-account denial, anonymous denial and synthetic object cleanup. |
| `npm run db:test:retention` | Passed. Synthetic Storage removal, post-delete absence confirmation, stale reservation cleanup, retry/backoff, idempotency and concurrent worker claims were exercised. The test now drains due work from earlier local runs before creating its isolated synthetic jobs, so repeat runs do not accidentally claim stale jobs. |
| `npm run db:types` | Passed against the local database; generated types include Phase 3C/3D columns and restricted maintenance RPC signatures. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed with the existing `next build --webpack` configuration. |
| `npm run test:e2e` | Passed. Five Playwright tests covering responsive public navigation, student auth/onboarding/upload/review/access gating, organiser onboarding/evidence/review, unauthorized reviewer-queue access and resend confirmation. |
| `npm audit` | Passed. Zero known vulnerabilities in the audited dependency tree at run time. |

The screenshot `test-results/phase3c-review-queue.png` is a local ignored artifact from the synthetic reviewer workflow. The local worker and evidence endpoints are disabled outside local development. No real identity documents or personal student data were used.

## Phase 3.1 results

Validated locally on 2026-12-15. The reset target was the disposable Supabase database at `127.0.0.1:54322`. All reference data and account fixtures were synthetic or source-linked public institution metadata. No hosted project or production credentials were used.

| Check | Result |
| --- | --- |
| `npm run db:reset` | Passed. Applied all six ordered migrations and loaded synthetic seed data on the local database. |
| `npm run db:lint` | Passed. No public/private schema lint errors. |
| `npm run db:test` | Passed. 109/109 pgTAP assertions, plus importer tests for duplicate rejection and repeat-import idempotency. |
| `npm run db:test:api` | Passed. 16 REST/Storage authorization checks, including unverified name, alias and location search and direct private-document access denials. |
| `npm run db:test:retention` | Passed. Expiry scheduling, stale-reservation handling, three concurrent claims, confirmed Storage deletion, retry backoff and orphan cleanup. |
| `npm run db:types` | Passed against local `127.0.0.1:54322`. The Supabase CLI printed a generated-format notice; the repository normalization script completed and types compile. |
| `npm run test:e2e` | Passed. Eight Playwright tests, including student and organiser confirmation links through Mailpit, onboarding progress, Army Institute of Technology search by name/alias/location, programme request moderation and anonymous/cross-origin API denial. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed with strict TypeScript. |
| `npm run build` | Passed with the preserved `next build --webpack` configuration. |
| `npm audit` | Passed. Zero known vulnerabilities at audit time. |

The first pgTAP attempt after browser runs found a duplicate fixed synthetic Storage object from prior local test state and ran no assertions. No policy or test was removed. A reset of only `127.0.0.1:54322` cleared that local fixture, after which the complete database suite passed. The eight-test browser run passed after that reset.

Ignored screenshot artifacts are available under `test-results/phase3.1-student-check-email.png`, `phase3.1-organiser-check-email.png`, `phase3.1-college-search-army-institute.png` and `phase3.1-programme-request.png`. The institution importer reported two source records in Maharashtra, not nationwide coverage. Redistribution is still flagged for permission review.

## Local Auth test note

The current local GoTrue version returns a database scan error from `auth.admin.listUsers` after confirmed test accounts have null `confirmation_token`. The E2E helper avoids list-users and reads the exact generated `example.invalid` test identity from the local `auth.users` table, then deletes it through the local Auth Admin API. It refuses non-loopback Supabase API URLs, runs only in the Node test process and never prints keys, auth tokens or email links. This local CLI/Auth interaction should be rechecked when the Supabase CLI is upgraded.

## Remaining production coverage

Phase 3C/3D local flows are implemented and tested with synthetic accounts and images. Production still needs approved privacy/legal policy (including under-18 access), production email, distributed abuse controls, a malware-scanning decision, supervised expiry/cleanup scheduling and alerting, backup/versioning deletion procedures, reviewer operations and an external security review. The local-only evidence upload and retrieval routes intentionally return not found outside local development. No real student information or identity document was used.

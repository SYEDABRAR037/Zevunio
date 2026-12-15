# Zevunio architecture

**Status:** Phase 3A authentication and Phase 3B onboarding are implemented locally. Document upload/review and retention automation remain pending in Phase 3C/3D.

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
- Server actions use the publishable key with the current user's cookie context and return generic authentication feedback. The app does not use a service key for user-facing reads.
- The `/auth/callback` Route Handler exchanges a one-time PKCE code, validates claims, copies Supabase cookie changes to its redirect response, and redirects only to an allowlisted path on `NEXT_PUBLIC_APP_URL`.
- Public signup stores a user-controlled display name in Auth metadata. A database trigger copies the bounded text into `profiles`; it does not read that metadata for roles, permissions or verification.
- `src/components/ui` contains reusable button, input, field, card, dialog and status primitives. Tailwind tokens define the brand palette. The small-screen header uses semantic disclosure navigation.
- Authenticated responses are marked `private, no-store`. Opportunity reads remain unavailable until the RLS-protected discovery flow is implemented.

The protected `/dashboard` route is a student shell, not an opportunity feed. Phase 3B adds `/onboarding/student`, `/onboarding/organiser`, `/verification/status` and `/organiser/dashboard`. Admin routes and document uploads are not yet implemented.

Server actions validate form shape and call narrowly granted database RPCs. `save_student_onboarding` derives the account from `auth.uid()`, checks active college/branch and interest rows, stores only a versioned adult-pilot acknowledgement (no date of birth), and cannot modify reviewer-approved snapshots. An academic change to an approved profile sets `academic_reverification_required_at`; the authorization helper and `active_opportunities` independently block feed access until a reviewer approves updated evidence. `create_organisation_application` creates one organisation-scoped owner membership and a `not_submitted` verification row without assigning the global `organiser` role or enabling publishing.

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
- Store verification files in private buckets. Supabase Storage owns `storage.objects` and enables its RLS. Migrations define narrow per-user, per-organisation and reviewer policies without altering that managed table's ownership or RLS setting. Issue short-lived signed links only after an authorized server check. Restrict accepted formats and size, scan uploads where feasible, prevent public listing, redact logs and define deletion/retention jobs.
- Separate verification metadata from ordinary profile fields. Track verification decisions and administrative access with an audit trail that avoids copying document contents.
- Validate and normalize all input on the server. Validate external registration URLs and avoid open redirects.
- Add rate limiting and abuse controls to authentication, uploads, submissions and reminders before public launch.

## Data domains to establish in later phases
- Institutions and institution domains or verification rules.
- Private verification-document metadata and review audit events.
- Organiser reviewer workflows.
- Opportunities, eligibility rules, categories, status and external registration URL.
- Student opportunity submissions and moderation decisions.
- Bookmarks, reminder preferences and scheduled reminder deliveries.
- Future communities, networking and teammate discovery, subject to separate privacy and safety design.

Use UUID identifiers, UTC timestamps and explicit status enums or constrained values. Add indexes based on real query patterns. Prefer soft-deletion only where there is a clear audit or recovery need, with a corresponding retention policy.

### Phase 3B data decisions

- `college_requests` is separate from the approved college catalog. Students can submit and read their own request; only reviewers can see other requests. A request never inserts a college or becomes accepted automatically.
- Organisation type, official email, college affiliation and representative name live on `organiser_verifications`, which has member/reviewer RLS. They are not placed on organisation rows visible to verified students.
- Student academic claims and interests are writable through a validation RPC only. If an active approved student's claims change, the function sets an internal reverification gate and records a minimal audit event without academic values.
- The versioned adult-only pilot acknowledgement is a provisional product decision. It stores no birth date and requires legal/privacy review before public launch.
- The discovery view checks current student verification itself. This prevents a user's own previously published submission from appearing through the feed when row-level policies allow the user to manage that submission.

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

## Phase 3B validation

The local database adds `college_requests`, onboarding metadata on `organiser_verifications`, student adult-pilot and academic-reverification fields, and three authenticated onboarding RPCs. Its `active_opportunities` view now checks student access explicitly. The 64-assertion pgTAP suite, 10 REST/Storage checks and four Playwright tests cover these flows; exact current results and any remaining failures are recorded in [TESTING.md](TESTING.md).


## Phase 2 implementation decisions

- The migration is the canonical schema, with ordered SQL files under `supabase/migrations/`. Postgres 17 is configured for the local CLI stack, with pgTAP enabled for database authorization tests.
- Application tables are in `public` with RLS enabled and explicit grants. Authorization helpers live in a non-exposed `private` schema. Sensitive verification object keys are excluded from client column-level SELECT grants.
- Verification status/expiry and organisation-scoped membership are checked from current database records, rather than user-editable Auth metadata. Security-definer helpers use an empty `search_path`. Restricted public RPCs perform reviewer and publish actions.
- Student and organisation verification documents and opportunity banners use private buckets. Verification object reads require the owning account or an authorised reviewer and an unexpired retention window. Short-lived signed-link issuance, upload byte validation/scanning and the retention cleanup worker are required before accepting real documents. They are not implemented.
- `opportunity_eligibility_groups` is a supporting relation. A restricted opportunity needs at least one completed group before publication. Groups are AND conditions, values in each group are OR alternatives, exclusions reject matching values, and custom descriptions are human-reviewed.
- `active_opportunities` is a `security_invoker` view. The view and base-table RLS check publication state, registration deadline, event end time and current organiser/student verification. College, branch and academic-year eligibility uses trusted snapshots updated only by the reviewer verification function, not student-editable claims. Country/state restrictions use the verified college catalog. This keeps expired/cancelled items out without a background status job.
- Timestamps use `timestamptz` as UTC instants. Web/mobile clients convert to `Asia/Kolkata` for display.
- The browser and Next.js server helpers both use the publishable key. The server helper uses cookie-based SSR. No elevated server client is introduced. A future trusted worker may use a secret key for narrowly scoped maintenance, never as a user-facing query client.
- The first migration explicitly leaves RLS ownership of `storage.objects` to Supabase. Its managed-table RLS is enabled in the local stack, confirmed after reset. The migration creates storage buckets and policies only.

## Phase 2.1 validation

Validated against the disposable local stack at `127.0.0.1:54322`. `npm run db:reset` applied the migration and synthetic seed. `npm run db:lint` passed for the application `public` and `private` schemas. `npm run db:test` passed all 45 pgTAP assertions. The local API test passed ten checks for anonymous access, verified and unverified feed results, self-approval denial, cross-account update denial, and private Storage upload/download authorization. Its synthetic PDF was removed after testing. The schema contains 21 application tables, 38 public foreign keys and 62 public indexes. RLS is enabled on all 21 application tables and Supabase-managed `storage.objects`; all three configured buckets are private. These results do not represent hosted or production validation.

Application `npm run lint`, `npm run typecheck`, and `npm run build` passed with the existing webpack build configuration. `npm audit` found zero vulnerabilities.

The private GitHub repository is configured as `origin` on `main`. Local credentials and Supabase generated state remain ignored. Verify the remote branch commit after the validated local commit is pushed.

## Unresolved privacy and operations

The retention intervals in `VERIFICATION_POLICY.md` are provisional. A worker must delete objects using the Storage API, retry failed deletion, clear database references after successful deletion, and document provider/backup retention limitations. A scheduled job must invoke the service-role-only verification expiry function. Production needs privacy/legal review, including under-18 eligibility, age-appropriate notices, consent/guardian requirements where applicable, safety controls, and whether minors may use the service. The current schema does not collect birth dates or establish a minors policy.

See [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md), [SECURITY.md](SECURITY.md), [VERIFICATION_POLICY.md](VERIFICATION_POLICY.md) and [SUPABASE_SETUP.md](SUPABASE_SETUP.md) for schema, policy and operations details.

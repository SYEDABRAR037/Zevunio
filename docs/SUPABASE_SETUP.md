# Local Supabase setup

This repository uses the official project-local Supabase CLI. `supabase/config.jsonc` is local-only configuration and does not connect to a hosted project. Docker Desktop must be running.

## Requirements

- Node.js and npm compatible with the package versions in `package-lock.json`.
- Docker Desktop with its Linux engine running. The CLI recommends at least 7 GB RAM for the full stack.
- No Supabase account, remote project, paid resources or production credentials are needed for local work.

## Start and reset local data

```sh
npm install
cp .env.example .env.local
npm run db:start
npx supabase status
npm run db:reset
npx supabase config validate
```

`db:reset` destroys and recreates the **local** database, applies ordered migrations, then loads fictional `supabase/seed.sql` data. Confirm that the CLI reports the local target. Do not add `--linked` or `--remote` to these development commands.

Validate and import the dated Wikidata reference snapshot locally with `npm run db:import:institutions -- --dry-run` and `npm run db:import:institutions`. `db:import:institutions:national` is an alias for the same CC0-backed import. The importer checks the running Docker container name and refuses remote targets. Read [PUBLIC_DATA_SOURCES.md](PUBLIC_DATA_SOURCES.md) for provenance and reuse notes. Wikidata records remain supplementary and unverified. The private development checkout retains a separate manually curated CSV whose redistribution permission is unresolved. That CSV is excluded from the proposed public snapshot.

Phase 3D local validation is recorded in [TESTING.md](TESTING.md): reset, schema lint, 84 pgTAP assertions, 12 direct REST/Storage checks, the synthetic retention worker integration, and generated TypeScript types all target only this local stack. The worker commands are `npm run db:maintenance` (one cycle) and `npm run db:maintenance:watch` (local polling); both reject non-loopback API URLs. No hosted schedule is configured.

The config validation command above is an optional no-remote config check. `supabase status` prints locally generated credentials. Keep them in your local environment and never paste them into chat, documentation or commits. The publishable key is for browser and user-scoped server clients. `SUPABASE_SECRET_KEY` is server-only and is used only by local-only verification routes, reviewer evidence retrieval, maintenance and synthetic account setup. Do not use hosted credentials here. `.env.local` is ignored by Git.

## Validation

```sh
npm run db:lint
npm run db:test
npm run db:test:api
npm run db:test:directory
npm run db:test:retention
npm run db:types
npm run lint
npm run typecheck
npm run build
npm run test:e2e
npm audit
```

Database tests use pgTAP and the local Supabase CLI. `db:lint`, `db:test`, `db:test:api`, `db:test:retention` and `db:types` require the local stack. Lint targets the `public,private` app schemas and excludes third-party internals. pgTAP uses fictional identities and metadata-only Storage rows, then rolls back. The REST suite refuses non-loopback URLs, uses short-lived synthetic JWTs, checks persisted state after denied requests and tests direct Storage upload/read/download/sign/delete denial. The retention integration test bootstraps only synthetic local accounts, creates in-memory JPEGs, confirms Storage deletion before metadata cleanup, tests a missing-object retry, exercises backoff and races two claims. Type generation reads the local `public` schema only.

## Migration workflow

```sh
npx supabase migration new descriptive_change
# edit the new supabase/migrations/<timestamp>_descriptive_change.sql
npm run db:reset
npm run db:lint
npm run db:test
npm run db:types
```

Treat committed migrations as immutable once applied in shared environments. Make a new forward migration for later changes. `supabase/config.jsonc`, migrations, tests and seed data are safe to version-control because they contain no credentials or personal documents.

## GitHub source control

The project uses the existing private repository `SYEDABRAR037/Zevunio` and remote `origin`. Phase 3 work stays on `feature/phase-3-auth-onboarding-verification`; `main` is preserved. Check `git status`, `git remote -v` and `git branch --show-current` before staging. Keep `.env.local`, `.local-test-credentials.json`, Docker/Supabase temporary state, database dumps, student documents, dependency folders and build output out of Git. Preserve remote history and do not force-push. Push the feature branch only after local database and application checks succeed.

## Phase 2.1 local result

Docker Desktop ARM64 engine 29.8.0 and the local Supabase CLI stack were reachable. Reset targeted `127.0.0.1:54322`, applied `20261215000000_security_foundation.sql`, and loaded fictional seed fixtures. Database lint passed with no errors in `public` or `private`; all 45 pgTAP assertions passed. Catalog checks confirmed 21 application tables with RLS, 38 public foreign keys, 62 public indexes, 15 non-internal public triggers, one `security_invoker` view, RLS on `storage.objects`, and three private buckets. No remote project or production database was connected.

Application lint, strict TypeScript checking and the webpack production build passed. `npm audit` reported zero vulnerabilities. The project continues to use `next build --webpack`.

## Stop local services

```sh
npx supabase stop
```

The current project has no remote link. Before adding staging or production environments, define credential ownership, separate projects, migration review, secret management, backup/restore and release approval. Never run remote reset commands against production.

## Phase 3A local authentication

Copy `.env.example` to ignored `.env.local`, then fill it only with values generated by the local Supabase stack. Browser and cookie-backed application clients use `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; redirects use `NEXT_PUBLIC_APP_URL`. `SUPABASE_SECRET_KEY` remains server-only and is used only by local-only verification routes, reviewer image retrieval, local maintenance and synthetic test setup. Never pass it to browser code or give it a `NEXT_PUBLIC_` prefix.

Local Auth email confirmations are enabled. The configured callback allowlist covers `http://127.0.0.1:3000` and `http://localhost:3000`; the app uses its configured `NEXT_PUBLIC_APP_URL` as the callback origin. Local test email is available in Mailpit at `http://127.0.0.1:54324`. No production SMTP or hosted project is configured.

```sh
npm run db:start
npm run dev
npm run test:e2e
```

The web app runs at `http://127.0.0.1:3000`. Supabase Studio is at `http://127.0.0.1:54323`. Test accounts use fictional `example.invalid` addresses. The helper checks that the Supabase API is loopback and queries only matching synthetic identities; it never prints keys, tokens, message links or identity content.

## Synthetic test accounts

The SQL seed creates fictional accounts with no usable password. To sign in as a verified student, pending student, verified-organisation owner, unverified-organisation owner, moderator or administrator, run:

```sh
npm run db:bootstrap:test-users
```

The script refuses non-loopback API URLs and requires the local secret key from ignored `.env.local`. It provisions reserved `zevunio.local.*@example.invalid` identities through local Supabase Auth, then adds synthetic profile and verification fixtures. Student and organiser accounts receive only the baseline student role; moderator and administrator roles are assigned through a local-only Postgres bootstrap, never public signup. A verified student and verified organisation are synthetic and have no ID documents. Bootstrap fails closed if its reserved accounts or organisation fixtures already exist; it does not delete accounts, rotate passwords or overwrite an existing identity. On successful provisioning it writes credentials only to `.local-test-credentials.json` with owner-only permissions (`0600`). The file is gitignored. Use a fresh independently marker-verified disposable database for repeatable test runs rather than modifying existing synthetic identities. `npm run db:reset` recreates whichever local project is currently configured, so confirm project and port first.

For destructive Phase 4/5 regression work, use only `npm run qa:isolated:prepare` and `npm run qa:isolated:test`. The harness requires an independent marker and pins project `ZevunioPhase41QA` to API/database/app ports 56321/56322/3300. Preparation resets only that disposable QA project. Do not run it against shared development port 54322. `npm run db:test:retention` expects synthetic accounts already provisioned in the isolated project and must not be pointed at the shared development project.

Student and organiser onboarding are available at `/onboarding/student` and `/onboarding/organiser`; status appears at `/verification/status` and `/organiser/dashboard`. A local-only evidence UI accepts synthetic JPEG, PNG or WebP images through server validation. Do not select real identity documents. Reviewer routes stream images only after a current moderator/admin check. Production builds return 404 for upload and reviewer-image routes.

## Local verification maintenance

```sh
npm run db:maintenance
npm run db:maintenance:watch
```

Both commands require the local API URL on `127.0.0.1` or `localhost` port `54321` and a local secret key. The watcher defaults to a 60-second interval and accepts `ZEVUNIO_MAINTENANCE_INTERVAL_SECONDS` between 15 and 3600. The worker expires approvals, schedules reservations older than ten minutes, deletes due objects through Supabase Storage, verifies absence, retries failures, and only then clears matching metadata. No hosted scheduler is configured.

## Phase 3 local validation

On 2026-12-15, a fresh local reset applied the foundation, authentication, onboarding, secure review and retention migrations and loaded fictional seed data on the local stack at `127.0.0.1:54322`. Actual results are listed in [TESTING.md](TESTING.md). Local services only; no hosted project was connected or modified.

Phase 3.2 adds migration `20261215060000_academic_levels_and_student_claims.sql` on top of the existing migrations. It preserves institution UUIDs, legacy academic-year values and historical institution requests. It adds higher-secondary levels, database-managed course options, student-entered institution claims and restricted reviewer decisions. All migration, import and reset commands documented here target the disposable local stack only. Current counts and tests are recorded in [TESTING.md](TESTING.md) and directory provenance in [INSTITUTION_DIRECTORY.md](INSTITUTION_DIRECTORY.md). Mailpit remains at `http://127.0.0.1:54324`; no production mail provider is configured.

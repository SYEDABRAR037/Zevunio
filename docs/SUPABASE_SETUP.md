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

The config validation command above is an optional no-remote config check. `supabase status` prints locally generated credentials. Keep them in your local environment and never paste them into chat, documentation or commits. The publishable key is for browser and user-scoped server clients. A secret key is restricted to trusted server-side maintenance and is not currently used by the application. Do not use hosted credentials here. `.env.local` is ignored by Git.

## Validation

```sh
npm run db:lint
npm run db:test
npm run db:test:api
npm run db:types
npm run lint
npm run typecheck
npm run build
```

Database tests use pgTAP and the local Supabase CLI. `db:lint`, `db:test` and `db:test:api` require the local database stack. Lint targets `public,private` application schemas, leaving third-party extension internals out of the app-schema lint. pgTAP uses deterministic synthetic identities and metadata-only storage fixtures and rolls back its changes. The REST check signs short-lived tokens for synthetic local identities, refuses non-local URLs and checks persisted state after denied updates. It uploads an in-memory synthetic PDF, verifies owner access and anonymous/cross-account denial, then deletes the object. The current local validation passed reset, lint, 45/45 pgTAP assertions and all ten REST/Storage checks. Type generation targets the current local `public` schema using Supabase CLI v3 defaults. It does not connect to a hosted project.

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

The project uses the existing private repository `SYEDABRAR037/Zevunio`, remote `origin`, branch `main`. Check `git status`, `git remote -v` and `git branch --show-current` before staging. Keep `.env.local`, Docker/Supabase temporary state, database dumps, student documents, dependency folders and build output out of Git. Preserve remote history and do not force-push. The initial validated commit is pushed only after local database and application checks succeed.

## Phase 2.1 local result

Docker Desktop ARM64 engine 29.8.0 and the local Supabase CLI stack were reachable. Reset targeted `127.0.0.1:54322`, applied `20261215000000_security_foundation.sql`, and loaded fictional seed fixtures. Database lint passed with no errors in `public` or `private`; all 45 pgTAP assertions passed. Catalog checks confirmed 21 application tables with RLS, 38 public foreign keys, 62 public indexes, 15 non-internal public triggers, one `security_invoker` view, RLS on `storage.objects`, and three private buckets. No remote project or production database was connected.

Application lint, strict TypeScript checking and the webpack production build passed. `npm audit` reported zero vulnerabilities. The project continues to use `next build --webpack`.

## Stop local services

```sh
npx supabase stop
```

The current project has no remote link. Before adding staging or production environments, define credential ownership, separate projects, migration review, secret management, backup/restore and release approval. Never run remote reset commands against production.

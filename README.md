# Zevunio

Discover beyond your campus.

Zevunio is a student opportunity discovery platform with a Next.js web application, a Flutter mobile client, and a Supabase/PostgreSQL backend. Public source preparation does not make the application, student records, storage, or hosted services public.

## Local development

Prerequisites are Node.js/npm, Flutter/Dart for mobile work, and Docker Desktop for the local Supabase stack.

```sh
npm install
cp .env.example .env.local
npm run db:start
npm run dev
```

Fill `.env.local` only with values printed by the local Supabase CLI. Do not commit it. The example file contains placeholders. `SUPABASE_SECRET_KEY` is server-only and must never be included in browser or mobile configuration.

The application is intended to use local Supabase during development. Review [mobile development notes](apps/mobile/README.md) and [public data sources](docs/PUBLIC_DATA_SOURCES.md). Database, test, and mobile commands are documented in `package.json` and the respective source test directories.

The default institution import uses the dated Wikidata CC0 snapshot and retains supplementary, unverified provenance. Synthetic fixtures are clearly marked. No real student identity documents or private profile media are included.

## Source release status

This file is part of a proposed sanitized source snapshot. The product owner has not selected a software license. Until a license is approved and added, public availability would not grant a general license to copy, modify, or redistribute the source. The Zevunio name and marks are also separate from any future code license.

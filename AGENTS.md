# Zevunio project instructions

## Product context
Zevunio helps verified college students in India discover events, competitions, internships, scholarships, workshops and other opportunities. Its tagline is “Discover beyond your campus.” Students require college ID verification before platform access. Verified organisers publish opportunities, while verified students may submit opportunities for moderation. Registration is completed through official external links.

## Engineering principles
- Use Next.js App Router, TypeScript with strict mode, Tailwind CSS and accessible shadcn/ui-compatible primitives.
- Keep domain logic modular. Prefer feature-oriented modules and small, explicit server-side boundaries.
- Enforce authentication, role authorization and ownership on the server. Never treat client-side checks as authorization.
- Use Supabase Auth and PostgreSQL with Row Level Security as defense in depth. Keep privileged service credentials server-only.
- Store student ID documents in a private bucket with narrow access, short retention and documented deletion. Do not log or expose document contents.
- Collect the minimum personal information needed. Do not use real student ID documents in development or tests.
- Validate external URLs and user-submitted data at trust boundaries. Escape/render user content safely.
- Keep secrets out of source control. Use `.env.example` for variable names and safe placeholders only.
- Write automated tests for authorization, validation and important domain behavior. Prefer deterministic test data.
- Preserve responsive behavior, semantic HTML, keyboard access and adequate color contrast.

## Repository conventions
- `src/app` contains route segments, layouts and route handlers.
- `src/features` contains domain-specific UI and application logic.
- `src/components` contains shared UI components.
- `src/lib` contains cross-cutting integrations and utilities.
- `supabase` contains ordered SQL migrations, Row Level Security policies, pgTAP tests, local configuration and synthetic seed data.
- Keep exposed API schemas deliberate. Authorization helpers belong in a non-exposed schema with restricted execution. Keep client grants narrower than RLS where protected columns exist.
- `docs` contains product, architecture and delivery documentation.
- Use strict TypeScript, descriptive names and focused modules. Avoid `any` and hidden authorization assumptions.
- Before completing a change, run the relevant lint, type-check, test and build scripts when dependencies are available. Document checks that could not run.

## Database and Supabase rules
- `supabase/migrations` is the source of truth. Keep changes forward-only after a migration is shared.
- Supabase owns its `storage` schema, including `storage.objects` RLS. Add storage policies without changing ownership or toggling managed-table RLS.
- Keep authorization helpers in the non-exposed `private` schema. Every `SECURITY DEFINER` function must set an empty safe search path, qualify object names, and have the narrowest necessary execute grant.
- Treat claimed student academic attributes as untrusted. Opportunity eligibility must use the reviewer-approved snapshot fields in `student_profiles`.
- Generate `src/types/database.types.ts` from the local database with `npm run db:types` after schema changes. Do not generate from or connect to a hosted project during local validation.
- `npm run db:reset` is destructive to the disposable local database only. Check the CLI target before any reset and never run a remote/production reset.
- Run both `npm run db:test` (pgTAP) and `npm run db:test:api` (local REST authorization) when changing database security. The REST test must refuse non-local API URLs and use synthetic identities only.
- Keep local Docker/Supabase state under ignored paths. Seed data and database tests must remain synthetic.

## Git and privacy
- The private GitHub remote is `origin` on branch `main`. Preserve existing remote history and never force-push.
- Inspect the staged diff for credentials, `.env.local`, identity documents, personal student data, database dumps, dependency folders and build output before committing.
- `.env.example` may contain placeholders only. Never expose `SUPABASE_SECRET_KEY` to browser code or variables prefixed with `NEXT_PUBLIC_`.
- Do not collect real student documents until privacy review, upload validation, short-lived reviewer access, retention cleanup and deletion retry handling are ready.

## Scope guardrails
The current foundation does not implement production authentication screens, real ID-document collection, opportunity dashboards, messaging, paid services or deployment. Never deploy or provision paid infrastructure without an explicit task. Keep mobile clients in mind by designing a versioned, documented shared backend contract. Under-18 eligibility, consent and safety policy require privacy/legal review before launch.

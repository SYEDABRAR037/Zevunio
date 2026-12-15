# Zevunio roadmap

This roadmap is a proposed sequence. Each phase should have acceptance criteria and security review before release.

## Phase 1 — Foundation (complete)
- Inspect workspace and installed development tools.
- Establish project instructions, product requirements, architecture and roadmap.
- Propose a scalable repository structure.
- Initialize Git and a Next.js App Router project with TypeScript, Tailwind CSS and ESLint.
- Add safe environment examples and ignore rules.
- Run available lint, type-check and build checks.

**Exit criteria:** documented baseline, clean starter app, no committed secrets, checks pass or environment blockers are recorded.

## Phase 2 — Security and data foundation (complete)
- Decide verification policy, privacy/retention rules, institution data and moderation operations.
- Configure Supabase local development and separate non-production environments.
- Design schema, migrations, role model, audit events and Row Level Security policies.
- Add server-side Supabase clients, session handling, authorization helpers and policy tests.
- Establish pgTAP test tooling and local database lint/test commands.

**Implementation and validation:** normalized schema, local Supabase configuration, generated-type browser/server clients, migration, RLS and private storage policies, synthetic fixtures, pgTAP tests and local REST/Storage authorization tests are in place. The managed `storage.objects` RLS ownership error was fixed by removing the redundant `ALTER TABLE` while preserving Storage policies. Local reset applied migration and seed successfully. Schema lint passed. All 45 pgTAP assertions and ten direct REST/Storage security checks passed, including private binary download denial and cleanup of a synthetic PDF fixture. Application lint, typecheck and webpack build passed. `npm audit` reported zero vulnerabilities.

## Phase 3 — Identity and verification
- Implement student onboarding and college ID submission using synthetic test fixtures.
- Add private storage controls, size/type validation, access audit, review flow and deletion behavior.
- Implement organiser verification and administrator review tools.
- Gate platform access on verified student status.

Before enabling real verification or public access, complete privacy/legal review of retention, deletion and backup limits, under-18 eligibility/consent/safety, reviewer access, upload validation/scanning and scheduled expiry/cleanup workers. Phase 3 has not started.

## Phase 4 — Opportunity lifecycle
- Implement organiser opportunity creation, editing and publication.
- Implement verified-student submissions and moderation queues.
- Model and validate eligibility criteria, categories, dates and official registration links.
- Add audit history and administrative controls.

## Phase 5 — Discovery and engagement
- Build search, filters, profile interests, eligibility-aware discovery and bookmarks.
- Add deadline reminder preferences and delivery infrastructure with opt-in controls.
- Build student, organiser and administrator dashboards.
- Measure discovery quality with privacy-conscious analytics.

## Phase 6 — Launch readiness
- Conduct threat modeling, authorization and RLS review, accessibility audit and load testing.
- Finalize privacy notices, support, incident response, backups and operational runbooks.
- Validate production environment and release controls before deployment.

## Phase 7 — Mobile and community capabilities
- Publish a stable, versioned API contract and Flutter clients for Android and iOS.
- Explore communities, networking and teammate discovery with explicit privacy and safety safeguards.

# Zevunio project instructions

## Product context

Zevunio helps verified college students in India discover events, competitions, internships, scholarships, workshops and other opportunities. Students must complete college affiliation verification before protected platform access. Verified organisations and authorised members may publish opportunities. Verified students can submit opportunities for moderation.

## Engineering principles

- Use Next.js App Router, strict TypeScript, Tailwind CSS and accessible shadcn-compatible primitives.
- Keep domain logic in feature modules and server services. Keep route components focused.
- Validate authentication with `supabase.auth.getClaims()` on the server. Never use `getSession()` or client state as server authorization.
- Query current database rows for roles, organisation membership and verification. Never trust user metadata for privileges.
- Enforce ownership and role permissions in server actions/routes and PostgreSQL RLS.
- Keep `SUPABASE_SECRET_KEY` in server-only modules. Use the user-scoped SSR client for ordinary account operations.
- Keep the `storage` schema and `storage.objects` ownership/RLS under Supabase control. Migrations may add reviewed policies and scoped grants.
- Keep local student ID files private. Validate decoded file bytes, dimensions and size before storage. Never log document bytes, signed URLs or unnecessary identity data.
- Collect only fields needed for onboarding. Do not collect real student documents in local development or tests.
- Use local Mailpit for auth email tests. Do not add production SMTP credentials.
- Use semantic labels, keyboard access, contrast, clear errors and reduced-motion support.
- Keep `.env.local`, Docker/Supabase state, build output, student documents and database dumps out of Git.

## Repository conventions

- `src/app` contains route segments, layouts, server actions and route handlers.
- `src/features` contains domain UI, validation and application logic.
- `src/components` contains shared UI and design primitives.
- `src/lib` contains server/browser integrations and cross-cutting utilities.
- `src/proxy.ts` refreshes Supabase SSR cookies. Protected layouts and handlers must still verify identity themselves.
- `supabase/migrations` is the forward-only source of database changes. `supabase/tests` contains pgTAP security tests.
- `scripts` contains local-only maintenance and test utilities. Any script using local service credentials must reject non-loopback URLs.
- `docs` contains product, architecture, security, operations and test instructions.
- Generate `src/types/database.types.ts` only from the local database using `npm run db:types`.

## Database and verification rules

- Keep authorization helpers in the non-exposed `private` schema. `SECURITY DEFINER` routines require an empty `search_path`, qualified names, explicit role checks and narrow grants.
- Student-entered college data is untrusted. Eligibility uses reviewer-approved `verified_*` snapshots.
- Verification decisions and expiry are reviewer-controlled. Students cannot approve themselves, change roles or alter trusted academic snapshots.
- Student and organisation verification uploads must pass server-side byte and decode validation before private storage. Direct Storage calls must not bypass the validation route. The route is local-only until privacy review and operational controls approve production intake.
- Reviewer document access must be rechecked at request time and use a short-lived signed link or authenticated download.
- Retention cleanup must use the private lease queue, delete the Storage object through the Storage API, confirm it is absent, retry failures with backoff, clear database references only after confirmed deletion, and emit redacted audit events. The local worker must reject non-loopback Supabase URLs.
- Keep the provisional seven-day reviewed-document and 30-day unreviewed-document periods documented as awaiting privacy review.
- Do not settle under-18 eligibility, consent or safety requirements without privacy/legal review. Do not collect date of birth by default.

## Local development and validation

- `npm run db:reset` destroys only the disposable local database. Check the CLI target before running it and never use a remote reset.
- Run `npm run db:lint`, `npm run db:test` and `npm run db:test:api` for database security changes.
- Run `npm run db:test:retention` for synthetic Storage deletion, retry, concurrency and metadata cleanup integration coverage. `npm run db:maintenance` runs one local expiry/cleanup cycle; `npm run db:maintenance:watch` runs the local scheduler loop.
- Run lint, typecheck, build, focused unit tests and browser tests after application changes.
- Use synthetic accounts, synthetic documents and local Mailpit. Do not use production credentials or paid infrastructure.
- Preserve the webpack build command unless an actual technical issue requires a change.

## Git and delivery

- The existing private GitHub repository uses `origin` and `main`. Phase work uses a dedicated branch.
- Inspect staged files for secrets, private environment files, identity documents, personal student data, database dumps, dependencies and build output.
- Preserve remote history. Never force-push or merge unvalidated Phase work into `main`.
- Document unexecuted tests and unresolved privacy or production requirements accurately.

## Phase 3 delivery status

- Phase 3A is implemented locally: public landing page, shared visual primitives, Supabase email/password auth, confirmation and recovery callbacks, server session refresh and a protected student dashboard shell.
- Phase 3B adds database-backed student and organiser onboarding, missing-college requests, status routes and an organiser workspace. It keeps the baseline student role and gates active discovery on current approval, the provisional adult-pilot acknowledgement and no pending academic reverification.
- Phase 3C local-only document review and Phase 3D local retention worker are implemented. Upload routes are disabled in deployed production and allowed in development only for local Supabase, with one production-mode test exception bound to the marker-verified disposable QA project and fixed loopback ports. Never set the QA marker in a deployed environment. Do not enable real-document intake until privacy/legal review, malware scanning decision, abuse controls, backup/deletion operations and production scheduling are complete.
- Auth callback redirects must use the configured trusted app origin and copy Supabase cookie mutations onto the returned `NextResponse`.
- Public registration creates only the baseline student role. Organiser intent, profile metadata and browser form values never grant elevated roles.
- Local reviewer/admin test identities are provisioned only by `npm run db:bootstrap:test-users`, which refuses non-loopback Supabase URLs, uses the local Auth API and assigns roles through local Postgres. Passwords are written only to ignored, owner-only `.local-test-credentials.json`; never commit or share it.
- Student profile claims are saved through the restricted onboarding RPCs; they derive the user from `auth.uid()`, validate live taxonomy, and cannot write reviewer snapshots. Expanded interests and opportunity preferences are saved through `public.save_student_discovery_preferences`. Changes to an approved student's academic claims set an internal reverification gate and are audited without recording the values.
- `public.create_organisation_application` creates an organisation, assigns the caller owner membership for that organisation, and creates a `not_submitted` verification row. It does not add the global `organiser` role or enable publishing.
- The adult-only pilot checkbox stores a versioned timestamp but no date of birth. This is a provisional local-pilot policy only and must receive privacy/legal review before launch.
- `npm run test:e2e` uses local Mailpit and fictional `example.invalid` accounts only. The test helper refuses non-local Supabase URLs; keep its local Auth cleanup key out of browser bundles and logs.
- Verification image tests generate tiny images in memory with `sharp`; no real student/organisation evidence is allowed in development, fixtures or test reports. The cleanup queue stores only UUIDs and generated object keys in the non-exposed `private` schema.
- Local UI screenshots are written under ignored `test-results/`. Never commit test screenshots or browser artifacts unless documentation specifically needs a reviewed asset.

## Phase 3.1 directory and confirmation work

- Signup confirmation uses a dedicated page and short-lived HttpOnly signup cookies. Keep the email out of URLs, return an error on failed signup requests, use generic resend responses, and enforce server and visible resend cooldowns. Mailpit shortcuts must remain development-only.
- The institution directory is reference data, not proof of student identity or organiser authority. Preserve RLS for unverified student search. Do not infer institution coverage from the importer's accepted state list.
- `supabase/reference-data/institutions.csv` records provenance, official source links, optional upstream update dates, local source-check dates and license-review status. Keep public source data separate from synthetic fixtures. Never invent codes, aliases or affiliation facts.
- The original curated CSV is a two-institution Maharashtra subset. Its records remain flagged for redistribution permission review. Phase 3.2 additionally imports a dated CC0 Wikidata snapshot as supplementary, unverified reference data. Neither source establishes nationwide official coverage.
- Run `npm run db:import:institutions -- --dry-run` to validate the CSV. The importer accepts writes only through the named Zevunio local Supabase Docker container. It is idempotent, reports counts and never removes institutions missing from a later source file.
- Directory API routes use the signed-in user-scoped Supabase client, live role checks, no-store responses, paginated RPC queries and RLS. Never load the national institution directory into client memory or use the service key for student search.
- Programme-request HTTP submissions require a same-origin request and live authenticated role check, then call the restricted student-role RPC. Keep server and database checks even when the UI hides the request form.
- General academic programmes are explicitly labelled as general options. Do not imply that a specific institution offers a programme unless it has institution-specific verified catalog data.
- Missing institution-specific programmes can be requested through the pending academic-programme request workflow. Only reviewers can decide a request, and approval needs an HTTPS source plus typical duration. Preserve RLS and do not insert options from student claims.
- Historical college request records remain intact. The student-facing request form is retired. A student may enter an institution claim in the private unverified profile; only a reviewer may associate it with an existing record or create a sourced directory record during verification. Directory presence does not satisfy identity verification.

## Phase 3.2 education claims and directory

- Student onboarding offers exactly six standard visible academic choices: Class 11, Class 12, 1st Year, 2nd Year, 3rd Year and 4th Year. Preserve existing year-five-to-eight records without coercing them into a lower year. Class 11/12 map to `higher_secondary`, separate from undergraduate/postgraduate academic years.
- Custom institution, stream, course and specialization values are claims only. Save them on the unverified student profile. Never insert them into shared reference tables or use them for eligibility. Reviewer-approved `verified_*` snapshots remain authoritative.
- The general academic course directory and dependent specialization options are database managed. They describe common programme choices and do not assert that a specific institution offers them. Professional qualifications are separately classified.
- `supabase/reference-data/wikidata-institutions-2026-12-15.csv` is a dated CC0 snapshot. Rows stay `supplementary_unverified`, and source location/website candidate labels are not promoted into trusted campus facts. Current import size and known coverage are recorded in `docs/INSTITUTION_DIRECTORY.md`.
- Run `npm run db:import:institutions:national -- --dry-run` to validate and report the national snapshot, then `npm run db:import:institutions:national` to import through the local-only importer. Import is idempotent, retains UUIDs, reports possible duplicates without merging, and never deletes records.
- The AIKosh AISHE dataset was not importable without login during the Phase 3.2 source review. Do not bypass that restriction. Seek an authorized machine-readable government export and verify its license before claiming official national coverage.
- The provisional adult-only pilot acknowledgement remains required for protected student access. Supporting Class 11/12 academic categories does not enable real minor accounts and is not evidence of age.

## Phase 3.3A mandatory profiles and administration

- Student dashboard and opportunity access require both current reviewer-approved verification and `public.student_profile_completion()` reporting complete from stored values. Do not add a client-owned completion flag or rely on a route-only check. Opportunity RLS and the active opportunity view use the same live gate.
- The student profile completion route is available only after current approval. It collects a photo, name, biography, skill, interest and the three currently required self-reported social URLs. The social-link requirement is a product decision with potential access and accessibility impacts. Keep it private and document that it is not identity or ownership proof.
- `20261215070000_student_profile_completion.sql` adds the private skills and social-profile tables, completion RPCs, profile-save RPC, admin directory/profile RPCs, and a dedicated private `student-profile-photos` bucket. Ordinary API roles cannot select avatar object keys or directly write profile fields. SQL-null draft parameters preserve omitted fields. Explicitly clearing a required field is allowed but makes the stored profile incomplete and immediately blocks protected dashboard/feed access. Keep verification evidence in its own bucket.
- Photo replacement and deletion must remain server-mediated. Deletion is confirmed through the Storage API before the service-only database RPC clears the path. It causes profile completion to fail until a replacement is uploaded. Profile-photo retention scheduling and account-erasure cleanup remain production requirements.
- Profile-photo intake is local-development-only. The server route validates decoded image bytes, enforces limits, strips metadata through re-encoding, writes a random per-user key with the server-only secret, and streams authorized images with no-store headers. Do not enable real photo or identity-document collection without privacy review and operational controls.
- `/admin/students` and `/admin/students/[id]` are administrator-only. Their RPCs recheck current roles and log redacted profile-access events. Never include Auth credentials, raw identity numbers, document paths or identity images in the profile details response.
- Generated types come from the disposable local database with `npm run db:types`. Validate schema changes with `npm run db:lint`, `npm run db:test`, and `npm run db:test:api`, then run retention and browser checks. Current Phase 3.3A validation outcomes are kept in `docs/TESTING.md`.
- Preserve historical college requests and audit rows. Do not promote student-provided academic claims, custom skills or social profile links to trusted shared reference data.

## Phase 3.3B interests and verification status

- The expanded `interests` catalog is grouped by `interest_categories`. Student-authored custom interests stay in `student_custom_interests`; preferred opportunity types are a separate preference model tied to the existing `categories` taxonomy. Neither interest nor opportunity preferences change academic eligibility.
- Use `public.save_student_discovery_preferences` for writes. It derives ownership from `auth.uid()`, validates active catalog IDs, enforces selection bounds, and requires a catalog/custom interest or explicit `Explore Everything` when completing a profile. `Explore Everything` never bypasses verification, eligibility or profile completion.
- Unverified students may read the safe interest and opportunity preference catalogs to complete onboarding. They remain blocked from protected opportunities. Keep preference rows owner-scoped and custom labels out of shared taxonomies.
- Verification decision notifications are created by trusted database status transitions with a unique event key. Ordinary users cannot insert them. Notification content excludes document details. The status API checks the current signed-in student, uses live RLS-backed records and returns private no-store data only.
- Pending verification polling runs every 30 seconds only while the status page is visible. It stops when the server-rendered status is no longer pending. Manual refresh remains available. Do not move status or role authority into browser metadata.
- Referral and Z Points implementation is Phase 7.1 and lives only on its feature branch until the owner authorizes shared-local migration integration. Treat referral codes in signup metadata as untrusted hints; let the Auth trigger validate account age, student role, code state, self-referral, cycles and current eligibility. Never grant roles through referral data.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Phase 4 opportunity discovery implementation

- Student opportunity access requires current verification, complete mandatory profile data and the reviewer-approved academic snapshot. Preserve those gates in route checks, invoker RPCs, views and RLS.
- Keep eligibility separate from ranking. Student interests, custom interests, opportunity-type preferences and self-reported skills are ranking signals only. Never present them as proof of eligibility or verified skill.
- Current publication and deadline state must be derived from trusted database time. Do not rely on cleanup jobs to exclude expired or cancelled rows.
- Apply opportunity schema changes through forward-only migrations. Never reset a database with owner data. `npm run db:seed:opportunities` is local-only and may upsert only deterministic `[SYNTHETIC DEMO]` opportunity fixtures.
- Keep ranking weights in the private deployment configuration table. API users have no write or direct table-read grant. Any change must retain bounds, stable tie-breaking and eligibility-first evaluation.
- Student-created listings always enter moderation. Never trust an official URL as host verification. Keep student review decisions current-role checked and row-locked.
- Keep poster objects private, server-validated and owner/reviewer/eligible-reader scoped. Do not log signed URLs or introduce direct student Storage writes. No malware scanner or poster orphan-cleanup worker is integrated yet.
- Keep external registration HTTPS-only, credential-free and gated by current status. Synthetic `.invalid` links must remain disabled.
- Keep Phase 7.1 referral tables inaccessible to ordinary direct API operations; use narrowly granted RPCs with current role and eligibility checks. Awards and reversals must be idempotent and transactional, and corrections must use compensating ledger entries. Do not promise cash value, redemption or provisional milestone prizes. Keep referral abuse operations, retention and erasure policy review documented.
- Validate Phase 7.1 only in the marker-protected synthetic QA project using `npm run qa:isolated:prepare` and `npm run qa:isolated:test`. Never run `db:reset`, generate types from, or apply the referral migration to the shared local database without explicit owner authorization. Keep referral fixtures, credentials and screenshots ignored.
- Keep Open Source Collaboration and Project Ideas documented for Phase 10 only. Do not add their tables or application routes during Phase 4.
- Run state-changing database, retention and browser checks only against synthetic data in the marked disposable QA project. `npm run qa:isolated:start` creates/starts project `ZevunioPhase41QA` on API/database ports 56321/56322 and app port 3300; `npm run qa:isolated:prepare` is destructive only to that separately marked project and applies the full migration chain; `npm run qa:isolated:test` runs DB lint, pgTAP, REST/Storage, type generation, retention, app checks, browser tests and performance; `npm run qa:isolated:stop` stops only that project. Never run `qa:isolated:prepare` against the shared app project, and never reset the shared database at 54322.
- Browser fixtures and synthetic credentials are isolated under ignored `.qa/phase-4.1-isolated/`; credentials use owner-only file permissions. `npm run qa:isolated:browser` re-prepares (resets and seeds) only the marked disposable QA database before a standalone run, because review history intentionally prevents account deletion. Do not stage `.qa`, `test-results`, `playwright-report`, traces, videos or local environment files. The test harness requires the independent project marker, service ports and database container before it can query or mutate fixtures.
- The root `npm run test:e2e` and `npm run db:test:retention` bootstrap reserved local accounts and are unsafe against the owner's shared development data. Use the isolated QA commands above for those suites. Focused read-only public smoke checks against port 3000 are permitted; do not sign into or modify the owner's account.

## Phase 4.2 QA closure and dashboard performance

- `public.get_opportunity_dashboard()` is the single bounded dashboard data RPC for recommended, closing, recent and upcoming cards. Keep it `SECURITY INVOKER`, authenticated-only, and sourced from `public.discoverable_opportunities`; that view plus RLS remains the live source for verification, profile completion, eligibility, publication and deadline checks. Do not replace those gates with cached claims or a privileged query.
- The dashboard RPC loads the current student's preference signals once, ranks one eligible candidate set, and returns only bounded rows. The UI still uses the user-scoped client and signs private banners after authorization. Do not add cross-user caching of personalized results.
- The server Supabase SSR client applies a 10-second abort deadline while preserving any caller abort signal. Keep server access/discovery queries bounded and return explicit retry/error states on upstream failures; do not turn authorization errors into empty successful results.
- `npm run qa:isolated:academic-catalog` checks all active required course codes, durations, higher-secondary streams and specialisation coverage. `npm run qa:isolated:search-matrix` compares returned opportunity IDs against deterministic expected filters and covers sorts, pagination, malformed parameters and hidden lifecycle states.
- Run complete stateful QA only in the marker-protected `ZevunioPhase41QA` project on API/database/app ports `56321/56322/3300`. `npm run qa:isolated:prepare` is explicitly destructive to that QA database only; verify its marker before running. Never use it against shared development port `54322`. The full QA runner builds the isolated app and runs Playwright with `next start`; only this fixed marker-verified local QA environment may exercise local-only image uploads under production-mode runtime.
- The Phase 4.2 browser suite checks role-aware routes, responsive reflow, links, auth enumeration safety, academic catalog selection, cross-account bookmarks, moderation decisions, outages, keyboard focus and axe scans. Axe scans are automated checks on representative pages, not a claim of full WCAG conformance or substitute for screen-reader testing.
- The opportunity report table permits account-scoped submission and reviewer access under RLS, but Phase 4 has no report-triage dashboard. Treat the queue and advanced report decisions as Phase 6 scope; do not imply that a report automatically removes a listing.
- Keep generated performance data, Playwright HTML, screenshots, traces, recordings, credentials and benchmark rows under ignored `.qa/phase-4.1-isolated/`; never stage these artifacts. Use measured QA results in `docs/PHASE_4_QA_REPORT.md` and retain documented limits instead of presenting synthetic loopback figures as production capacity.
## Phase 5 organiser workspace — locally validated

- Keep organisation permissions scoped to current `organisation_members` rows. Organisation membership never grants a global moderator/administrator role. Re-check current membership and organiser verification for every protected server action and restricted RPC.
- Only a currently approved organisation member with owner/admin/publisher permission may submit a listing to independent review. Drafts stay private. Reviewers must be current platform moderators/administrators, must not belong to the submitting organisation, and decisions must be row-locked. Published revisions stay pending until approved; never bypass the queue.
- Keep invitation tokens hashed, single-use, expiry-bound and tied to a confirmed exact email. Inviting or accepting a member may only alter organisation-scoped permissions.
- Keep analytics receipts in `private`; return only bounded aggregate counts. Do not expose actor IDs or student-level activity to organisers. Counts are not registrations or conversion.
- Forward-only Phase 5 migrations run through `20261217110000_organiser_submission_notifications.sql`. The disposable `ZevunioPhase41QA` project (API/database/app ports 56321/56322/3300) completed the migration chain and validation on 2026-12-21. Never reset or run stateful checks against the shared database at 54322.
- The isolated runner completed 13/13 steps: DB lint, 257 pgTAP assertions, 44 REST/Storage checks, catalog/search matrices, local type generation, retention integration, lint, typecheck, webpack build, dependency audit, 33 browser tests and performance measurements. Re-run against the marked disposable project for later changes; keep screenshots, traces, reports, credentials and database state ignored.
- The organiser authoring experience has six progressive steps, structured multi-value eligibility selection for supported criteria, local-only validated private poster upload/preview, and a reviewer-facing publication queue. It is not the complete Phase 6 moderation console. Production malware scanning, poster orphan cleanup, production media intake and operational privacy controls remain outstanding.
- Draft eligibility transitions remove stale eligibility rows before switching between restricted and unrestricted modes. Keep the legacy boolean publish RPC revoked from API roles; only the current reviewer-mediated path may publish. Submission decision notifications are idempotently upserted.

## Phase 6 moderation and trust safety

- Use forward-only migration `20261218000000_content_moderation_trust_safety.sql`; validate it only in the marked disposable `ZevunioPhase41QA` project before applying it to any shared local database. Never reset a database with owner data or use real account data in fixtures.
- Current platform authority uses current `moderator` and `administrator` rows. Organisation membership never implies platform moderation authority. Enforce route checks, RPC checks and RLS; privileged moderation functions retain `SECURITY DEFINER`, empty search paths, qualified objects and narrow execute grants.
- Keep `public.submit_opportunity_report` as the only ordinary report-write route. Preserve its current student access gate, reason validation, duplicate serialization and rate limit. Direct report inserts/updates stay revoked. Reporter identity and private reviewer fields must not appear in the reviewer queue or ordinary report column grants.
- Keep decisions row-locked and conflict-safe: reviewers cannot review their own submission/report/appeal or listings/revisions from organisations where they are members. Do not let reports, fuzzy matches or risk indicators automatically suspend or remove content.
- `moderation_state` is separate from event status. Preserve suspension exclusion in invoker discovery, base opportunity, eligibility and private media policies. Restriction expiry is evaluated synchronously from database time. Appeals do not restore access automatically.
- Restriction, case, note, decision and appeal tables remain inaccessible to ordinary API roles. Keep user-visible restriction reasons separate from internal rationale. Never put identity evidence, secrets or unnecessary personal data in case notes, moderation metadata or audit payloads.
- `audit_logs` and `moderation_decisions` are application-protected but not cryptographically immutable against privileged database owners. Document that trust boundary; do not claim tamper-proof audit.
- Phase 6.1 migrations `20261218020000_report_management_and_duplicate_reviews.sql` and `20261218030000_verification_reviewer_capability_and_appeal_context.sql` add indexed server-side report queue controls, conflict-checked reviewer assignment history, human-only duplicate decisions, appeal decision context and the private verification-reviewer capability. Keep report action redirects same-origin and preserve queue filters. Never merge/delete records based on duplicate matching.
- Verification-reviewer capability grants are administrator-only, explicit, and checked against current database state on every request. Do not auto-grant the capability to existing moderators or permit direct Storage access to verification evidence.
- Community guidelines in `docs/COMMUNITY_GUIDELINES.md` are draft-only. Production still needs approved reporting/appeal policy, retention/deletion rules, reviewer operations, incident response, legal/privacy review (including under-18 safeguards), monitoring and independent security review.
- Final owner-authorized local integration on 2026-12-23: all 17 pending forward migrations, including `20261218040000_admin_subject_restriction_guard.sql`, were applied to the regular local DB at 54322 without reset. The final ledger is 45 through `20261218040000`; no migrations remain pending. All 22 tracked table counts match the protected pre-migration aggregate snapshot, all four Storage buckets remain private, and the Storage tree matches the encrypted owner-only recovery snapshot. The regular app is running at `127.0.0.1:3000` against API `127.0.0.1:54321`. Authenticated QA uses only the marker-protected synthetic project on 56321/56322/3300. A clean full isolated runner passed 12/13 steps: 336 pgTAP, 3 importer checks, 44 REST/Storage checks, 52 search assertions, retention, 39 Playwright, lint/typecheck/build and npm audit; the performance step timed out at 50k. A later focused database run passed 344 pgTAP after adding sole-administrator, student/organiser restriction, denial-persistence, audit and self-lockout regression assertions. Preserve the 44 orphan organiser-verification references: 25 are approved and pass the verification helper, but none has an organisation/member/opportunity linkage; their exact origin is unknown and the validated-FK catalog conflicts with the observed orphan rows. Do not repair them without separate authorization. Public launch, under-18 policy, malware scanning, media retention/account erasure, hosted retention, backup deletion, production email, screen-reader testing and independent security review remain outstanding. See `docs/LOCAL_DEVELOPMENT_MIGRATION_AND_RECOVERY.md`, `docs/PHASE_6_QA_REPORT.md` and `docs/TESTING.md`.
# Phase 7 notification implementation

- Reuse `public.notifications`; never allow client inserts. Keep user-scoped RLS and only grant read/archive updates.
- Keep delivery queue and publication fan-out cursor in the non-exposed `private` schema. Only narrow service-role RPCs can lease/process jobs. SECURITY DEFINER routines must set `search_path = ''`, qualify objects and check the worker role.
- Reminder and personalized alert dispatch rechecks current verification, account restrictions, mandatory profile completion, canonical host and reviewer-approved academic eligibility. Interests, skills and opportunity types are preferences only.
- Optional email defaults off. The local worker is QA-only, marker-verified and limited to synthetic `example.invalid` recipients through Mailpit. Never point it at the shared owner's database. No production SMTP, push, scheduler or queue retention purge is enabled.
- Digest schedules are at 08:00 in the configured timezone (weekly Monday), bounded to five currently eligible opportunities and skipped when empty. Mailpit delivery may duplicate after an ambiguous worker failure.
- Migration `20261219030000_organisation_and_operations_notifications.sql` sends redacted notices to current organisation owners/admins or the affected member, plus generic escalation/delivery-failure alerts to current platform reviewers/admins. Do not add organisation IDs, invite tokens, verification evidence, reporter identities or internal case notes to notification bodies.
- New Phase 7 QA evidence belongs in `docs/PHASE_7_QA_REPORT.md`; generated screenshots, Mailpit content, credentials and traces stay ignored.
- The clean Phase 7 isolated runner passed 15/15 steps on the disposable project: 388 pgTAP, 3 importer checks, 44 REST/Storage, five notification integration checks, 52 search assertions, retention, 44 Playwright, lint/typecheck/webpack build, zero-vulnerability npm audit, and opportunity performance through 50k rows. `npm run qa:isolated:notification-performance` separately measures eight notification operations with seven samples each. Fan-out and in-app dispatch were the slowest local synthetic paths; see `docs/PHASE_7_QA_REPORT.md` for values and caveats.
- On 2026-12-23 the owner authorized and the local CLI applied all five Phase 7 migrations to shared local DB `127.0.0.1:54322`; the ledger is 50 through `20261219040000`. A read-only before/after aggregate comparison found unchanged counts across all 91 pre-existing public/private/Auth/Storage tables; the two new private worker tables are empty. `public,private` lint passed, all 46 public tables retain RLS, `storage.objects` retains RLS and all four buckets remain private. Do not reset this database. All five pgTAP files passed 397/397 assertions on both the separate synthetic Phase 6.1 legacy project and freshly prepared Phase 4 QA project at ports 56421/56422 and 56321/56322. The rollback-only approved-orphan fixture fails all current access gates; reviewer revocation is blocked by the unresolved FK (`23503`) and no notification is emitted.
- The owner-authorized encrypted recovery snapshot is outside the repository at `~/Library/Application Support/Zevunio/Recovery/phase-7-20261223`. Its integrity manifest and isolated full restore were validated; no key or plaintext may be copied into the repository. Recovery required `NOT VALID` versions of two pre-existing orphan FKs in the disposable restore copy only. Aggregate checks found 44 orphan organisation-verification references and 150 orphan student-verification references; preserve them and do not inspect or repair their rows without separate authorization.
- The local app is running on `127.0.0.1:3000`; landing/login, Auth health and Mailpit returned HTTP 200, while anonymous dashboard/notification requests redirected to login. The Edge Runtime container remains stopped and is not used by the current app. The notification worker was not started against the shared database. Keep worker execution QA-only with the marker-verified synthetic environment; no production SMTP or hosted scheduler is configured. See `docs/PHASE_7_QA_REPORT.md` and `docs/LOCAL_DEVELOPMENT_MIGRATION_AND_RECOVERY.md`.

## Phase 7.1 referral validation

- Migration `20261220000000_referrals_and_z_points.sql` is validated in the fresh `ZevunioPhase41QA` project and separate synthetic 50-migration legacy upgrade fixture. The owner-authorized shared-local integration applied only this migration to `127.0.0.1:54322` on 2026-12-24; migration ledger is 51 with no pending files. Do not reset the shared database or run state-changing shared tests.
- Final isolated QA runner before the orphan regression fixture: 15/15 steps, 454 pgTAP, 3 importer checks, 44 REST/Storage checks, 5 notification integration checks, 52 search assertions, 2 retention checks, 46 Playwright tests, strict typecheck/lint/webpack build, zero audit vulnerabilities, and opportunity performance measured through 50k synthetic rows. After adding the three orphan-security assertions, isolated database tests passed 457/457. The full runner was not repeated after that targeted fix. Full timings/statuses are in `docs/PHASE_7_1_QA_REPORT.md`.
- Keep student referral metadata untrusted, current eligibility checks authoritative, tables direct-grant-revoked, admin decisions current-role checked, and Z Points append-oriented. The provisional reward has no cash/redemption value; milestone counts do not promise prizes. Preserve no-reset and no-production-intake rules.
- The encrypted owner-only recovery snapshot is outside the repository at `~/Library/Application Support/Zevunio/Recovery/phase-7.1-20261224T061242Z`. All 93 pre-existing table aggregate counts and the 44/25/150 orphan aggregates were unchanged through migration. No private row was inspected. The referral policy row is version 1 at 100 points; no codes, referrals or ledger entries were created.
- Recovery was rehearsed in a network-disabled, no-port, tmpfs-only container. The restored database had matching 93 table aggregates and its 32-entry Storage tree matched. Preserve the existing orphan rows. Only the isolated recovery copy used `NOT VALID` for the two orphan-sensitive foreign keys.
- `npm run db:types` now invokes `scripts/generate-database-types.mjs`, which explicitly targets the local database and atomically replaces generated types only after successful CLI output. It avoids truncating the tracked file on a failed command.
- Final integration details, validation and known limitations are in `docs/PHASE_7_1_QA_REPORT.md` and `docs/LOCAL_DEVELOPMENT_MIGRATION_AND_RECOVERY.md`. The notification worker remains stopped; no authenticated shared-account session was used.

## Phase 8 Flutter mobile

- `apps/mobile` is the shared-backend Flutter student client. Use Supabase Auth PKCE, platform-protected session storage, current database/RLS state and user-scoped RPCs. Do not add a second database or duplicate academic eligibility/reward authority.
- Native API uploads may use a verified Supabase bearer token through `src/lib/supabase/request-auth.ts`. Verify with Supabase Auth, derive the subject from the verified identity and preserve RLS. Never put `SUPABASE_SECRET_KEY` in Flutter or client configuration.
- Mobile verification/profile image routes stay local-only. Do not enable production intake or add direct client Storage writes.
- Use `npm run mobile:run -- local android|ios` for loopback development. For QA, use `npm run mobile:run -- qa android|ios`; the helper validates the `ZevunioPhase41QA` marker and only reads public Supabase settings. Android Emulator reaches the host through `10.0.2.2`.
- Run `cd apps/mobile && flutter analyze && flutter test` for Dart checks. The latest result was clean analysis and 13/13 unit/widget/contract tests. `npm run mobile:qa:integration` runs six independent synthetic Android scenarios only after the marker-verified QA backend and app at port 3300 are available. Its preflight requires an online Android emulator, never prints synthetic passwords and always restores placeholder-only `qa_credentials.dart` source. The onboarding scenario can clear only its named synthetic account's unsubmitted profile and `not_submitted` placeholder, and fails closed when review history exists. Do not run native QA against the owner's account.
- Mobile docs and actual validation are in `docs/MOBILE_ARCHITECTURE.md`, `docs/MOBILE_API_CONTRACT.md`, `docs/MOBILE_DEVELOPMENT_SETUP.md`, `docs/MOBILE_SECURITY.md`, `docs/MOBILE_TESTING.md`, `docs/MOBILE_BUILD_AND_RELEASE.md` and `docs/PHASE_8_QA_REPORT.md`.
- Historical Phase 8 baseline: Flutter tests passed 6/6 and Android only compiled. Phase 8.1 superseded that Android status: AVD `ZevunioPhase81Pixel` (Pixel 7 profile, Google APIs ARM64, Android 16/API 36, ADB `emulator-5554`) booted, the APK installed/launched, and all six native synthetic integration targets passed in a final sequential run. They cover protected reads/account switching, rejected-student gates, bookmark/notification mutations, pending submission/report protection, signup validation/Mailpit receipt, and custom institution/Class 11 onboarding with persisted unverified claims. Flutter has 13 passing unit/widget/contract tests and no analyzer issues. Screenshots remain ignored under `.qa/phase-4.1-isolated/native-evidence/android/`.
- Phase 8.1 retains the secure session-recovery and safe outbound URL fixes. The native QA wrapper checks the QA app at port 3300 and always restores placeholder-only Dart credentials. The forward-only migration `20261225070000_institution_search_candidate_prefilter.sql` was tested through the isolated migration chain only. Do not apply it to regular port 54322 without the specific owner authorization required for shared migrations.
- Latest clean isolated runner passed 14/15: database lint, 457 pgTAP, 3 importer checks, 44 REST/Storage checks, 5 notification integrations, 8 notification benchmark operations, 52 search assertions, 2 retention checks, catalog validation, type generation, lint/typecheck/build, npm audit and all 47 Playwright tests passed. The only failed step was the 50,000-opportunity authenticated keyword performance request (`57014`, statement timeout). The separate institution directory test passed 17/17 at p50 281.9 ms and p95 435.0 ms. Do not describe the full runner invocation as green or the large opportunity-search risk as resolved. Details are in `docs/PHASE_8_QA_REPORT.md`.
- State-changing QA prepared only the independent marker-verified database at port 56322. The regular database at 54322 and owner data were not accessed or modified during this continuation. The regular Next.js landing page returned HTTP 200. Do not use that smoke test as account validation. Phase 8.1 remains incomplete due to untested native flows, iOS tooling and unresolved performance. Phase 9 has not started.
- `flutter pub outdated --no-transitive` found direct packages at their newest resolvable versions. The installed SDK pins `intl` to 0.20.2, so do not force a newer version without a compatible SDK/dependency change. The Dart SDK has no `pub audit` command and no OSV scanner was installed, so do not describe this check as a vulnerability database audit.
- Six Android integration targets have now passed. The onboarding target saves a custom institution and Class 11/Science academic claim, asserts the six standard year/class choices, and checks that stored claims remain unverified. Native coverage still does not complete a device email-link/deep-link callback, native image upload or account reset through a Mailpit link.
- Fresh environment check on 2026-12-26 found macOS 15.8.3, Flutter 3.44.2, Dart 3.12.2, Android SDK 37.0.0, emulator 36.6.11, Java 25.0.1, Android 16/API 36 AVD online, active Apple directory `/Library/Developer/CommandLineTools`, no full Xcode or Simulator, no CocoaPods and about 4 GiB available disk. Do not attempt Xcode installation or delete caches/data without an explicit safe storage plan. A host-level ADB retry confirmed the app's main activity in foreground and captured an ignored synthetic screenshot. Regular site smoke check returned HTTP 200.
- The mobile confirmation resend flow starts its visible 60-second cooldown after every completed attempt, even if Supabase returns an auth or transport error. Keep the generic user-facing response and cooldown together to prevent repeated resend traffic without exposing account state.

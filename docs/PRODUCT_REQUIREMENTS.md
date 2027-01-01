# Zevunio product requirements

**Product:** Zevunio
**Tagline:** Discover beyond your campus.
**Status:** Phases 3A–3D, onboarding and directory refinements, Phase 3.3A mandatory profile completion, Phase 3.3B interest and verification improvements, and Phase 4 student discovery are implemented locally. Identity and profile-image upload/review endpoints remain local-only. Opportunity posters are local synthetic-only. No real documents, personal images, production services or production credentials are used.

## Vision
Build a scalable, secure, pan-India student opportunity discovery and networking platform. Help college students find relevant opportunities and act before registration deadlines pass.

## Audiences and roles
- **Student:** A higher-secondary, undergraduate, postgraduate or other eligible student who must complete college or school affiliation verification before protected platform access. Students can build a profile, discover eligible opportunities, save opportunities, receive deadline reminders, register using official links, and submit opportunities for moderation.
- **Organiser:** A verified individual or organisation allowed to create and manage opportunities. Organisers define eligibility criteria and provide an official registration link.
- **Administrator/moderator:** Reviews student submissions and handles verification, moderation, abuse reports and platform operations with least-privilege access.

## Current implementation status

Phase 3A provides the public introduction, student and organiser account entry points, email/password authentication, confirmation and recovery. Phases 3B–3D add onboarding, local-only identity verification, review and document cleanup. Phases 3.1–3.3B add a supplementary institution directory, academic claims, mandatory profile completion, interests, opportunity preferences and verification notifications. Phase 4 adds protected student discovery, deterministic recommendations, search, filters, detail pages, bookmarks, safe external registration, student submissions, reports and a limited reviewer queue. Opportunity listings and student submissions in local test data are synthetic. Organiser signup remains a route preference only and does not grant publishing access. Real identity documents, production profile photos and production poster uploads remain disabled.

Class 11 and Class 12 selections are supported for synthetic local testing under the same provisional adult-only pilot gate. Academic year is not used as age proof. Zevunio does not currently support real under-18 accounts or collect minors' identity documents. These policies require legal and privacy review before launch.

Phase 3.3A adds administrator-only student search and profile detail routes, plus mandatory post-verification student profile completion. Required details include a profile photograph, 20–500 character biography, at least one skill and interest, and self-reported LinkedIn, Instagram and GitHub profile URLs. Academic data comes from reviewer-approved snapshots. Profile and social details remain private to the student and authorised administrators. Requiring three social links may exclude students who lack or avoid those accounts. This is an explicit, reviewable product decision and must be evaluated for accessibility and proportionality before launch.

Phase 3.3B expands the database-managed interest catalog and adds separate opportunity-type preferences. Students may select grouped interests, add private custom interests, or explicitly choose Explore Everything. Opportunity preferences default to all types when none are selected. These are discovery preferences only and never affect identity verification or academic eligibility. Interest selections are part of mandatory profile completion and can be edited later. Verification status now communicates pending, approved, rejected, expired and revoked states, refreshes pending applications from current server records, and displays redacted in-app decision notifications.

## Student interests and discovery preferences

Interests represent subjects and activities a student wants to explore. Skills represent self-reported abilities and remain a separate profile field. Custom interest labels are private to the student and do not automatically enter Zevunio's shared catalog. `Explore Everything` is an explicit discovery preference that still applies current verification, profile-completion and opportunity eligibility checks. Opportunity-type preferences are independently selected from the opportunity category taxonomy and an empty selection means all opportunity types.

## Campus Ambassador programme (Phase 9D foundation)

Campus Ambassadors are programme-scoped student members who help classmates discover opportunities. The programme reuses the student account, current student verification and reviewer-approved institution affiliation. It does not require another student ID upload. Eligibility is checked from live server/database state, including the current student role, confirmed account, current approved verification, reviewer-approved academic attributes, the provisional adult-pilot attestation and active account/student restrictions. Academic-year selection is not treated as age evidence.

Programme intake is disabled by a private server-enforced flag by default. Public programme listings and applications remain unavailable while disabled. Administrators may configure draft programmes, cohorts, dates, eligibility copy, immutable versioned terms/conduct policies and global/per-campus capacities, but no administrator UI or ordinary API can enable intake. Applications collect motivation, leadership experience and campus outreach proposals, preserve drafts, require acceptance of current policy versions before submission, prevent duplicate cohort applications and provide status, feedback and withdrawal controls.

Review decisions are administrator-only, row-locked and audited. Selection requires current eligibility and capacity, creates one `training_pending` membership, and does not grant a platform role. Activation additionally requires training completion, active programme/cohort dates and current eligibility. Membership capabilities are scoped to the ambassador programme. A member never receives administrator, moderator, organiser or verification-reviewer privileges from this programme.

Phase 9D.1 is implemented in source but awaits migration, authorization and browser validation in the independent marker-verified test environment. Later dashboard/training/campaign, referral integration, recognition, mobile integration and pilot modules remain gated in [PHASE_9D_CONTINUATION_CHECKLIST.md](PHASE_9D_CONTINUATION_CHECKLIST.md). No live programme is enabled and Campus Ambassador work is not an initial website/Android launch prerequisite.

## Opportunity types
The database-managed taxonomy includes hackathons, ideathons, coding and robotics competitions, technical and cultural fests, internships, workshops, bootcamps, scholarships, fellowships, research, conferences, seminars, entrepreneurship and case competitions, sports, gaming and esports, networking, volunteering, career development and other student opportunities.

## Phase 4 student discovery requirements

- Protected opportunity access requires current approved student verification, complete mandatory profile data, current reviewer-approved academic snapshots and database eligibility checks.
- Opportunity Radar uses deterministic, explainable scoring after eligibility. Subject interests, opportunity-type preferences and listed skills are ranking preferences only. Configurable weights are stored outside the exposed API schema.
- Students can search and filter bounded result pages, open protected details, bookmark listings, report concerns and follow official HTTPS registration links hosted outside Zevunio.
- Current publication and deadline state is evaluated from database timestamps. Expired registration, ended events, cancelled and unpublished listings are excluded from active discovery without relying on scheduled cleanup.
- Student-submitted opportunities remain pending until a reviewer decision. Student authors cannot self-approve, and approval does not verify event hosts.
- Student listing approval/rejection remains in the restricted submission workflow. Phase 5 adds verified-organiser publication review; Phase 6 adds report triage, cases, restrictions, appeals and audit surfaces with explicitly documented UI and operational gaps.
- Recommendations and demo opportunities do not guarantee event quality, eligibility for self-assessed conditions, or external registration success.

## Confirmed functional requirements
1. Require college ID verification before enabling student platform access.
2. Allow verified organisers to publish and manage opportunities.
3. Allow verified students to submit opportunities for moderation before publication.
4. Let organisers specify eligibility criteria, including applicable institution, course, year, location and other relevant conditions.
5. Personalise discovery using student profile data, interests and opportunity eligibility.
6. Direct students to official external registration links. Zevunio does not collect registration credentials for third-party sites.
7. Support search, filters, bookmarks and deadline reminders.
8. Provide distinct student, organiser and administrator dashboards with role-appropriate capabilities.
9. Plan for future communities, student networking and teammate discovery.
10. Support web, Android and iOS clients through a shared backend. Flutter is the intended mobile client technology.

## Non-functional and engineering requirements
- Responsive, accessible experience for mobile and desktop.
- TypeScript strict mode and modular architecture.
- Server-side authentication and role-based authorization, backed by Supabase Row Level Security.
- Secure private storage for student ID images, narrowly restricted access and minimal retention. Define review, deletion and audit procedures before launch.
- No hardcoded secrets. Separate development, preview and production configuration.
- Automated checks for authorization, validation and critical user journeys.
- Clear product, architecture, operations and API documentation.
- Use the current jade palette from `docs/ZEVUNIO_JADE_DESIGN_SYSTEM.md`, with Rich Jade `#0C6B5B`, Deep Jade `#05261F`, and Pale Mint `#DDF4ED` as the core light-theme anchors.

## Initial success signals
Instrument these only after privacy review and consent requirements are defined.
- Verified students who complete onboarding.
- Relevant opportunity views, saves and official-link clicks.
- Reminder opt-in and on-time engagement.
- Student-submitted opportunities approved and published.
- Organiser publication and repeat usage.
- Discovery quality across institution, location and opportunity categories.

## Out of scope for Phase 1 setup
Production authentication and verification, actual ID-document collection, opportunity CRUD, notification delivery, messaging, communities, mobile clients, paid integrations and public deployment. Phase 1 establishes documentation and a runnable application foundation only.

## Open product decisions
- Which college ID verification methods and institution data sources are acceptable?
- What is the verification review and appeal process, and what is the maximum document retention period?
- Which reminder channels and user controls should be supported?
- Which eligibility fields are required versus optional, and how are exceptions expressed?
- What organiser verification evidence and review cadence are required?
- What moderation service levels and escalation paths are expected?
- What privacy, consent and data residency requirements apply to launch regions?

## Phase 7.1 referral system and Z Points (implemented and integrated locally)

Eligible students can share a random referral code or link to the existing student signup route. New student accounts may be attributed at Auth account creation; later metadata changes cannot claim a referral. Qualification checks current email confirmation, student verification, reviewer-approved academic information, mandatory profile completion, adult-pilot acknowledgement, account restrictions and fraud state for both parties. The `/referrals` dashboard shows coarse progress and a database-derived balance; `/admin/referrals` provides restricted administrator search, review, reversal, code controls, policy versioning and reasoned adjustments. See [REFERRAL_SYSTEM.md](REFERRAL_SYSTEM.md).

The versioned initial award is 100 Z Points per qualifying referral, provisional and without cash, transfer or redemption value. Awards and compensating fraud reversals use an append-oriented integer ledger. Milestones are progress only and do not promise prizes. Reinstatement is not currently supported. The implementation passed fresh isolated and synthetic legacy-upgrade QA; migration `20261220000000_referrals_and_z_points.sql` has not been applied to the regular development database. Privacy review, account erasure/retention policy, referral-specific abuse limits, reviewer operations and a future rewards policy remain open before production. See [PHASE_7_1_QA_REPORT.md](PHASE_7_1_QA_REPORT.md).

## Future Phase 10 open-source collaboration

Open Source Project Hub, Project Ideas and Team Formation, issue and contributor management, secure least-privilege GitHub integration, verified contribution portfolios and possible contribution rewards are documented in [OPEN_SOURCE_COLLABORATION.md](OPEN_SOURCE_COLLABORATION.md). This is a roadmap requirement only. Phase 4 adds no collaboration database, screens, OAuth integration or credentials.

## Phase 5 organiser capability (locally validated)

The Phase 5 branch adds organisation-scoped workspaces, team invitations, private opportunity drafts, reviewer-mediated publication and revisions, cancellation/archival, local-only private poster upload/preview, and aggregate listing analytics. Publication requires a currently approved organisation and an authorised owner/admin/publisher. Organisation membership does not confer a platform role. Published revisions keep current public content live until an independent reviewer approves the new version. Local migration and regression validation passed; see [PHASE_5_QA_REPORT.md](PHASE_5_QA_REPORT.md).

The six-step authoring journey, supported multi-value eligibility controls, draft persistence, private poster preview, failed-URL recovery, review queue, and publish-to-student visibility were exercised in the isolated browser suite. Remaining product scope includes richer student-facing preview, category-specific fields and FAQs/rules, the Phase 6 moderation/report-triage gaps documented in [PHASE_6_QA_REPORT.md](PHASE_6_QA_REPORT.md), and production media operations. Automated local validation is not a privacy or production launch approval.

## Phase 6 trust and safety requirements

The local Phase 6 implementation adds a role-gated trust and safety overview, unified opportunity review queue, private report triage, investigation cases and notes, organisation oversight, reversible opportunity suspension/withdrawal, administrator-managed platform restrictions, appeals and restricted audit history. Reports and duplicate/risk signals are review inputs only; a report or similarity signal does not automatically establish misconduct or remove a listing. Restricted access is checked from current database state, separate from student/organisation verification, and does not erase verification or academic history. Reporter identity is not included in the moderation queue, and private reviewer fields are omitted from ordinary report table grants. See [MODERATION_AND_TRUST.md](MODERATION_AND_TRUST.md), [REPORT_MANAGEMENT.md](REPORT_MANAGEMENT.md), [MODERATION_PERMISSIONS.md](MODERATION_PERMISSIONS.md), [ACCOUNT_RESTRICTIONS.md](ACCOUNT_RESTRICTIONS.md) and [APPEALS.md](APPEALS.md).

Community guidelines remain a draft and require legal, privacy, student-safety, accessibility and operations review before publication. Platform reviewer roles remain `moderator` and `administrator`; a distinct verification-reviewer role, production enforcement operations, appeal timelines and report-retention policy are unresolved.
# Phase 7 — Notifications and reminders

Zevunio provides an in-app notification centre for trusted verification, moderation, saved-opportunity and personalized opportunity updates. Students may choose optional matching alerts, saved registration/event reminders, approved material listing updates, digest cadence/timezone, quiet hours and separately opted-in email categories. Essential security and account messages cannot be disabled. Bookmarks are not registrations, and eligibility is rechecked at dispatch.

Local email is development-only through Mailpit with synthetic recipient safeguards. The disposable QA suite validates worker lifecycle and measures eight notification operations. Mobile/web push, production delivery, hosted scheduling, monitoring, notification retention and account-erasure behavior remain production launch requirements. See [PHASE_7_QA_REPORT.md](PHASE_7_QA_REPORT.md) for measured results and limits.

# Phase 8 — Flutter student mobile client

The native Flutter student client reuses existing Supabase Auth and the shared PostgreSQL/RLS backend. It provides student authentication, onboarding, verification status and locally gated image submission, mandatory profile completion, dashboard and opportunity discovery, opportunity details, bookmarks, moderated submissions, reports, notification preferences, referral and points views, profile and settings. It does not add a mobile database, organiser publishing console, administrator moderation console, real identity collection or production push channel. Current verification, profile and academic eligibility remain backend-authoritative. Android development build is validated; iOS and device runtime validation remain blocked on simulator/tool availability. See [MOBILE_ARCHITECTURE.md](MOBILE_ARCHITECTURE.md) and [PHASE_8_QA_REPORT.md](PHASE_8_QA_REPORT.md).

# Phase 9D — Campus Ambassador and Campus Growth Program

Phase 9D.1 defines private programmes, versioned policies, cohorts, canonical-campus capacity, eligible student applications, administrator decisions and training-pending memberships. Intake remains closed until owner-approved operations.

Phase 9D.2 source adds required versioned training/knowledge checks and administrator review before activation, a responsive student workspace, scoped campaign discovery, administrator campaign drafts and lifecycle controls, approved HTTPS resources, task assignments, privacy-safe evidence drafts/submissions, transactional review decisions and history, and in-app notifications. The default-off campaign/task gate is not exposed to application clients. Training/campaign/task source is pending hosted SQL/API/browser validation. Current management is platform-administrator-only; a delegated programme-staff permission model is not implemented. Deadline notification scheduling and programme-wide announcements remain pending. No evidence files, classmates’ private data, public recruitment, referral analytics, Impact Score or Flutter ambassador screens are in this phase. See [PHASE_9D_CONTINUATION_CHECKLIST.md](PHASE_9D_CONTINUATION_CHECKLIST.md).

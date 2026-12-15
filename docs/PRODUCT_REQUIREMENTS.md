# Zevunio product requirements

**Product:** Zevunio
**Tagline:** Discover beyond your campus.
**Status:** Phases 3A–3D, onboarding/directory refinements through Phase 3.2, Phase 3.3A student management/profile completion, and Phase 3.3B interests and verification status improvements are implemented locally. Identity and profile-image upload/review endpoints remain local-only; no real documents, personal images, production services or production credentials are used.

## Vision
Build a scalable, secure, pan-India student opportunity discovery and networking platform. Help college students find relevant opportunities and act before registration deadlines pass.

## Audiences and roles
- **Student:** A higher-secondary, undergraduate, postgraduate or other eligible student who must complete college or school affiliation verification before protected platform access. Students can build a profile, discover eligible opportunities, save opportunities, receive deadline reminders, register using official links, and submit opportunities for moderation.
- **Organiser:** A verified individual or organisation allowed to create and manage opportunities. Organisers define eligibility criteria and provide an official registration link.
- **Administrator/moderator:** Reviews student submissions and handles verification, moderation, abuse reports and platform operations with least-privilege access.

## Current implementation status

Phase 3A provides the public Zevunio introduction, student and organiser account entry points, email/password authentication, email confirmation and recovery, and a protected account shell. Phase 3B adds database-driven student and organiser setup, verification status and a protected organiser workspace. Phase 3C adds validated local synthetic image intake and moderator review. Phase 3D adds a service-only retention queue, expiry scheduler and retryable Storage deletion worker. Phases 3.1 and 3.2 refine email confirmation and onboarding, add a broad supplementary institution directory, support Class 11 and Class 12 claims, and provide general course and specialisation search. Organiser signup remains a route preference only: it does not grant an organiser role or publishing access. Production identity-document intake remains disabled, and opportunity discovery is not implemented.

Class 11 and Class 12 selections are supported for synthetic local testing under the same provisional adult-only pilot gate. Academic year is not used as age proof. Zevunio does not currently support real under-18 accounts or collect minors' identity documents. These policies require legal and privacy review before launch.

Phase 3.3A adds administrator-only student search and profile detail routes, plus mandatory post-verification student profile completion. Required details include a profile photograph, 20–500 character biography, at least one skill and interest, and self-reported LinkedIn, Instagram and GitHub profile URLs. Academic data comes from reviewer-approved snapshots. Profile and social details remain private to the student and authorised administrators. Requiring three social links may exclude students who lack or avoid those accounts. This is an explicit, reviewable product decision and must be evaluated for accessibility and proportionality before launch.

Phase 3.3B expands the database-managed interest catalog and adds separate opportunity-type preferences. Students may select grouped interests, add private custom interests, or explicitly choose Explore Everything. Opportunity preferences default to all types when none are selected. These are discovery preferences only and never affect identity verification or academic eligibility. Interest selections are part of mandatory profile completion and can be edited later. Verification status now communicates pending, approved, rejected, expired and revoked states, refreshes pending applications from current server records, and displays redacted in-app decision notifications.

## Student interests and discovery preferences

Interests represent subjects and activities a student wants to explore. Skills represent self-reported abilities and remain a separate profile field. Custom interest labels are private to the student and do not automatically enter Zevunio's shared catalog. `Explore Everything` is an explicit discovery preference that still applies current verification, profile-completion and opportunity eligibility checks. Opportunity-type preferences are independently selected from the opportunity category taxonomy and an empty selection means all opportunity types.

## Opportunity types
Hackathons, college fests, internships, scholarships, workshops, competitions, seminars and other student-relevant opportunities.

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
- Use the brand palette with primary `#7165E8` and secondary `#111322`.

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

## Future Phase 7.1 referral system and Z Points

The referral system is approved for future planning only. It is not implemented in Phase 3.3B. Proposed requirements include unique student codes and shareable links, referral history and pending/successful counts, reward transaction history, duplicate and self-referral prevention, fraud review and reward reversal. A referred student would become reward-eligible only after email confirmation, student ID approval and mandatory profile completion. Possible milestone rewards may be considered later. The proposed initial reward is 100 Z Points per successful referral, kept configurable and provisional. Points have no cash value unless a separately approved future rewards policy says otherwise.

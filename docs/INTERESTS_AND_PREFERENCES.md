# Student interests and opportunity preferences

## Purpose and distinction

Interests express what a student wants to learn about or explore. Skills remain a separate list of self-reported abilities. Preferred opportunity types express the formats a student wants surfaced in a future discovery experience. Academic programme, institution, education level, year and reviewer-approved eligibility remain separate trusted data.

The interest and opportunity preference catalogues are reference data, not verification evidence. Explore Everything broadens discovery preference only. It never bypasses current verification, profile completion, academic eligibility, opportunity status or any other access control.

## Shared interest catalogue

The current local database contains 65 active interests in five populated groups. Six `interest_categories` rows are available for grouping and display. The original three interest UUIDs remain stable, and existing `student_interests` rows are preserved.

### Technology and engineering

Software Development, Web Development, Mobile app development, Artificial intelligence and machine learning, Data science, Cybersecurity, Cloud computing, Blockchain, Robotics and IoT, Electronics, Mechanical engineering, Civil engineering, Aerospace engineering, Game development.

### Business and commerce

Entrepreneurship, Startups, Finance and investing, Accounting, Economics, Marketing, Management, Business analytics, Product management, E-commerce.

### Creative and cultural

Design and visual creativity, Graphic design, UI/UX design, Fashion design, Music, Dance, Photography, Filmmaking, Video editing, Content creation, Creative writing, Literature, Theatre, Fine arts.

### Science, education and research

Science and research, Mathematics, Physics, Chemistry, Biology, Biotechnology, Healthcare and medicine, Pharmacy, Psychology, Law, Agriculture, Environmental science, Space and astronomy, Teaching and education.

### Sports and personal development

Sports and fitness, Cricket, Football, Badminton, Athletics, Gaming and esports, Public speaking, Leadership, Debates, Quizzes, Volunteering, Social impact, Community development.

## Opportunity-type preferences

The database currently offers 20 preferences mapped to the existing `categories` catalog. Hackathons, Ideathons, Coding competitions, Technical college fests, Cultural college fests, Internships, Workshops, Bootcamps, Scholarships, Fellowships, Seminars, Conferences, Research opportunities, Entrepreneurship events, Case competitions, Sports events, Gaming and esports tournaments, Networking events, Volunteering opportunities, and Career development.

When a student selects no opportunity types, `all_opportunity_types` is true and means all types. When one or more are selected, only those preference IDs are stored. This is a preference model only. The Phase 4 opportunity engine is not implemented here.

## Private student choices

- `student_interests` links a student profile to stable catalogue UUIDs.
- `student_custom_interests` stores private, owner-scoped labels. Custom labels are not inserted into `interests` or exposed to other students.
- `student_discovery_preferences` stores the `explore_everything` selection and the all-types default.
- `student_opportunity_preferences` links a student profile to `opportunity_types`.
- Each relation is protected by RLS. Direct client mutation is revoked. `public.save_student_discovery_preferences` derives the owner from `auth.uid()`, validates active catalog IDs, duplicate and length constraints, and the maximum of 20 total interests, 10 custom interests and 20 opportunity types.

The six database interest-category rows, 65 active catalog entries and 20 opportunity-type records are safe reference data available to signed-in student-role users, including unverified students who are completing onboarding. Preference values remain private to their owner and authorised administrators. Admin student details clearly mark interests and opportunity types as self-reported.

## Selection and profile completion

The reusable `InterestPreferenceSelector` presents searchable grouped categories, accessible selected-state chips, counts, clear-all behavior, a custom-interest input and an Explore Everything checkbox. Opportunity types are grouped using existing opportunity categories. No directory-wide preload beyond the bounded catalog query is required because these taxonomies are small.

At least one active catalogue interest, one valid custom interest, or Explore Everything is required for complete profile status. Opportunity type preferences may remain empty. Profile completion is recalculated from persisted values by PostgreSQL. Expanding the catalogue does not invalidate old IDs or make complete profiles incomplete.

The selector is available in student onboarding and mandatory profile completion/editing. The student profile and administrator detail views show saved selections. Interest changes cannot update `student_profiles.verified_*`, change verification state or alter academic eligibility.

## Verification status and notifications

The verification page uses live database status. Pending review shows submission and onboarding checkpoints, manual refresh, and a visible-tab-only 30-second refresh. The API response is private and no-store, and the poll ends after a server-rendered decision. Approved students with incomplete profile details are sent to `/profile/complete`. Dashboard routing remains gated by current verification and the database completion check. Rejected status shows only a safe reason code and resubmission guidance. Expired and revoked status do not provide opportunity access.

Trusted approval, rejection, expiry and revocation transitions create in-app notifications. A unique source event key prevents duplicate notices on retries. Notification payloads contain no identity document paths, content, raw identifiers or confidential reviewer notes. Students can read and mark only their own notices.

## Validation and privacy

The migration and local validation details are listed in [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) and [TESTING.md](TESTING.md). Use synthetic accounts only. Custom interests are user-generated text and should be rendered as text, length-bounded, rate-limited if abuse emerges, and excluded from public search unless a separately reviewed feature is approved.

## Referral roadmap only

Phase 7.1 may add student referral codes and links, eligibility after email confirmation, student verification and complete profile, referral history and counts, configurable Z Points, transaction history, duplicate/self-referral prevention, fraud review and reward reversals. The proposed starting reward is 100 Z Points per successful referral and remains provisional/configurable. Points have no cash value unless a future rewards policy explicitly changes that. No referral schema, UI or reward implementation belongs to Phase 3.3B.

# Student profile and completion

## Student journey

After email confirmation, academic onboarding and manual student verification, an approved student is routed to `/profile/complete`. The route checks the current verification row and profile completion on the server. Student dashboard access requires both current approved verification and a complete profile. The `active_opportunities` view and underlying opportunity RLS policies enforce the same conditions, so a direct API request cannot bypass the route.

The four profile steps are personal information, verified academics and skills, social links, and review. Draft saves are allowed. There is no skip action. A successful final action asks the database to recalculate completion from persisted values and redirects only if every required field is valid. The `/profile` route is private to its owner and authorised administrators. Student profiles are not publicly searchable.

## Required and optional information

| Area | Requirement |
| --- | --- |
| Account | Full name and Auth-confirmed email |
| Academics | Current reviewer-approved institution, course where applicable, specialisation where required, academic year/class, and expected completion year |
| Personal | Private profile photograph, 20–500 character biography, at least one skill, and a valid interest choice or explicit Explore Everything preference |
| Social | HTTPS LinkedIn personal profile, Instagram profile and GitHub profile URLs |
| Optional | HTTPS portfolio URL and up to ten short achievement entries |

Academic fields are read-only in profile completion. Academic changes continue through the existing onboarding and reviewer re-verification workflow. Student claims do not become trusted eligibility attributes until review. Completion is derived by `private.is_student_profile_complete`, with missing-field reporting through `public.student_profile_completion`. There is no client-controlled completion flag.

The requirement for three social links is an explicit product decision. It can exclude students who do not have or do not wish to use LinkedIn, Instagram or GitHub, and may create pressure to disclose accounts. The URLs are self-reported and are not evidence of ownership, identity or account activity. Zevunio does not fetch social pages or request social credentials. Social details are private to the student and administrators in this phase. Revisit the requirement with product, accessibility and privacy review before broad launch.

Interests are separate from skills. Students may select from the grouped searchable interest catalog, add private custom interest labels, or select Explore Everything. At least one catalog/custom interest or Explore Everything is required to complete the profile. Preferred opportunity types are an independent preference. Leaving that section empty means all types. Neither preference model is used as proof of academic eligibility or verification.

## Profile photographs

Profile images are independent from student ID evidence. The local-only `/api/profile-photo` route accepts JPEG, PNG and WebP input up to 5 MiB, decodes and re-encodes a bounded image as JPEG, strips source metadata, and writes to the separate private `student-profile-photos` bucket using a random per-user object key. Only the server-side route uses the secret storage credential. The bucket has no ordinary Storage API read or write policies. The owner can retrieve their own image through an authenticated no-store response. An administrator can retrieve a student's image only after a current administrator check. Replacements safely overwrite the existing validated object key. Removal requires an explicit confirmation, deletes through the Storage API, verifies absence, then clears the matching database reference through a service-only function. A failed deletion does not clear the database reference. Removing the required image makes the database-derived profile incomplete and blocks dashboard/feed access until another image is saved.

The current upload and deletion endpoints return 404 outside local development. Profile photos do not yet have a scheduled age-based retention worker or complete Auth-account erasure orchestration. Define those policies and operations before production. Do not enable real profile-photo intake until privacy, abuse prevention, retention, deletion and operational review are complete. No facial recognition or identity verification is performed. Test images are fictional and generated in memory.

## Data model

- `profiles.bio` stores the student's short presentation text. `profiles.avatar_path` stores only the private object key and cannot be selected by ordinary authenticated API users.
- `skills` is the curated active skill catalogue.
- `student_profile_skills` links catalogue entries or a user-owned custom skill to a student. Custom names are not promoted into the shared catalogue.
- `student_social_profiles` stores the validated social and optional portfolio URLs plus achievements. RLS permits owner and administrator reads. Writes go through `public.save_student_profile_details`.
- `interest_categories` groups the active interest catalog, and `interests.category_id` keeps existing interest UUIDs while assigning groups and display ordering.
- `student_custom_interests` stores private, owner-scoped labels. They are not written into the shared `interests` taxonomy.
- `student_discovery_preferences` stores the explicit Explore Everything choice and whether opportunity types default to all.
- `opportunity_types` maps student-facing opportunity preferences to the existing `categories` taxonomy. `student_opportunity_preferences` stores the selected per-student types.
- `public.save_student_discovery_preferences` derives the owner from `auth.uid()`, validates active catalog records and enforces selection limits. It cannot modify reviewer-approved academic snapshots.
- `public.save_student_profile_photo_path` records the server-validated storage key only after a matching JPEG object exists.

`public.my_student_profile_details` returns only the current student's biography and a photo-available boolean. Administrative profile data is exposed only by `public.admin_student_profile`, which checks the current role, returns an explicit allowlist, and records a redacted audit event. The history shown to administrators excludes document paths and identity numbers.

## Editing and access

Students may edit their name, biography, skills, interests, custom interests, Explore Everything preference, preferred opportunity types, social links, portfolio and achievements through server actions. Explicitly clearing a required value is allowed, but the database immediately recalculates completion and removes protected dashboard and opportunity access until the value is restored. Existing active interest IDs remain valid, so taxonomy growth does not make a previously complete profile incomplete. Partial database saves that omit a nullable field preserve its saved value. A student whose verification expires, is revoked or requires academic re-verification loses protected opportunity access even if the profile is complete. Email changes remain within Supabase Auth confirmation flows.

## Local test instructions

Start local Supabase, seed the database and bootstrap synthetic accounts using the instructions in [SUPABASE_SETUP.md](SUPABASE_SETUP.md). Run `npm run db:test`, `npm run db:test:api`, `npm run db:test:retention`, and `npm run test:e2e`. Browser tests use fictional `example.invalid` identities and generated test images only. The local test-account password file is ignored and owner-readable only.

## Outstanding requirements

- Complete privacy/legal review of profile fields, social-link necessity, purpose and retention.
- Decide whether required social accounts are a proportionate participation condition and define an accessible alternative if needed.
- Finalise privacy notice, deletion, backup and account-erasure behavior.
- Review the provisional adult-only pilot policy and under-18 consent and safety requirements.
- Complete upload abuse controls, scanning decision, retention and deletion operations before production image intake.
- Add accessibility testing with disabled users and low-bandwidth/mobile devices.

# Student and organiser onboarding

**Status:** Student and organiser setup is implemented locally. Student-entered institution claims stay unverified. Real identity-document collection remains disabled outside the local synthetic test environment.

## Student setup

`/onboarding/student` uses a three-step form. Study details are saved as a draft before the student moves to interests or pilot terms, so the student can leave and resume later.

The institution picker is one searchable combobox. It searches the bounded server-side directory by name, source-attributed alias, location label, city, district or state. An unverified student can use this search through a signed-in user-scoped client under the existing RLS policies. The directory is never loaded into the browser. Search failure and an empty result are distinct states.

The combobox always offers **Other — Add my institution**. Choosing it collects the institution name, type, Indian state or union territory, city or town and optional HTTPS website in the same onboarding form. These values are stored only in the student's unverified `student_profiles` claim fields. They do not create a `colleges` record and cannot qualify the student for the opportunity feed. An authorised student-verification reviewer sees the claim and may associate it with an existing institution or create a sourced reference record during approval. Historical `college_requests` and audit rows are retained, but the separate student request form is retired.

The state list is database-managed and contains 28 states and eight union territories. City and website values supplied by a student remain unverified claims until review.

### Education level and study choices

The current class or academic year selector presents exactly six standard choices: Class 11, Class 12, 1st Year, 2nd Year, 3rd Year and 4th Year. Higher-secondary streams are stored with `education_level = higher_secondary`; Class 11 and Class 12 are stored as years 1 and 2 at that level. They are not undergraduate years 11 and 12. Selecting an academic class is not age evidence.

The database keeps academic-year storage through year 8 for legacy and longer-programme records. The current selector does not offer fifth through eighth year. An existing value beyond fourth year is carried in the hidden draft value when left unchanged, and the database accepts it only when it matches the existing academic level and a compatible long or legacy course record. A student changing to a shorter course is asked to select a current value from the visible choices. This UI limitation should be revisited before expanding the pilot.

Expected completion year is suggested from the selected course's general duration and current class/year. It remains editable and is bounded to the current year through eight years ahead. Duration is a general reference and does not imply that the selected institution offers the course.

Course and specialisation are separate searchable controls. Course selection filters the second control to course-linked general specialisations. The local catalog has 75 course and qualification records plus 14 higher-secondary stream records, for 89 selectable catalog choices, and 293 general specialisations. It includes professional qualifications such as CA, CMA and CS in a separate category. Custom course, stream and specialisation names are saved as student claims under the selected `Other` option. Institution-specific availability must be confirmed by the student and reviewer.

### Verification and eligibility

The final step requires the provisional adult-only pilot acknowledgement. It records a policy version and time, not a date of birth. The policy remains subject to legal and privacy review. Class selection does not enable minors to use the product.

Student-claimed institution, course, specialisation and year fields are separate from reviewer-approved `verified_*` snapshots. Eligibility checks use only approved snapshots. A changed claim on an actively verified profile sets the reverification gate and immediately removes protected discovery access until a reviewer approves the new details.

`public.save_student_onboarding_draft_v2` and `public.save_student_onboarding_v2` derive the user from `auth.uid()`, validate the selected course and institution state, and write claims only through restricted functions. Authenticated clients have no direct update grant on custom institution or approved snapshot columns.

## Organiser application

Organiser-intent signup remains a baseline student account. `/onboarding/organiser` collects organisation details and creates a pending application with an organisation-scoped owner membership. Signup intent does not assign a global organiser role or enable opportunity publishing. Only an approved organisation and authorised members may use publishing capabilities when that workflow is implemented.

## Reviewer workflow

`/admin/verifications` is available to current moderators and administrators. For a custom institution claim, the reviewer can choose an active canonical institution or create a sourced reference record from the reviewed details. The creation action requires a source URL and runs through `public.review_student_verification_v2`. Directory inclusion never proves the student's identity or organiser authority.

The former institution request queue remains available for historical requests and authorised review. New student onboarding no longer submits a separate request. The old college and academic-programme request tables are not deleted so past audit and moderation records remain intact.

## Route permissions

| Route | Purpose | Access |
| --- | --- | --- |
| `/` | Public product introduction | Anonymous |
| `/signup/student`, `/signup/organiser`, `/login` | Account access | Anonymous or signed out |
| `/onboarding/student` | Student claims, interests and pilot terms | Authenticated student |
| `/onboarding/organiser` | Organisation application | Authenticated student |
| `/verification/status` | Own verification status | Authenticated user, row-scoped by RLS |
| `/organiser/dashboard` | Organisation application shell | Authenticated member, scoped by membership RLS |
| `/dashboard` | Student account shell | Authenticated user |
| `/admin/verifications` | Evidence review and decisions | Current moderator or administrator |
| `/api/onboarding/colleges`, `/api/onboarding/courses`, `/api/onboarding/specialisations` | Bounded searchable reference data | Authenticated current student |
| `/api/admin/institutions` | Bounded institution search for review | Current moderator or administrator |

The protected layout validates the current Supabase identity with `auth.getClaims()`. Each server action and API route rechecks current identity or reviewer role, and PostgreSQL RLS remains the final data boundary. Private responses use `no-store`.

## Provisional age policy and document collection

The local pilot remains adult-only by explicit acknowledgement. It does not collect birth dates. No real student documents or under-18 accounts may be used in development or tests. Before launch, privacy/legal review must decide minor eligibility, age assurance, notices, guardian consent, safety escalation and retention requirements.

Use only generated synthetic images in local tests. Production evidence upload and reviewer retrieval remain disabled. No antivirus or malware scanner is integrated.

## Local testing

```sh
npm run db:reset
npm run db:import:institutions -- --dry-run
npm run db:import:institutions
npm run db:import:institutions:national -- --dry-run
npm run db:import:institutions:national
npm run db:lint
npm run db:test
npm run db:test:api
npm run db:test:retention
npm run db:types
npm run lint
npm run typecheck
npm run test:e2e
```

`db:reset` targets only the disposable local database. Check that Supabase reports `127.0.0.1:54322` first. Import scripts reject remote targets and never delete directory entries absent from a later file. E2E auth email uses local Mailpit. Synthetic role credentials are written only to ignored `.local-test-credentials.json` with owner-only permissions.

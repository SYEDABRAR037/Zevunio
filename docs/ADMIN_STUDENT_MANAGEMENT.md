# Administrator student management

## Routes and authorization

- `/admin/students` is the administrator-only student directory.
- `/admin/students/[id]` is an administrator-only profile detail.
- `/admin/verifications` remains the review queue for pending student and organiser evidence.

The server route checks the current user identity and reads current database roles. The directory and profile RPCs perform their own administrator role check. Students, organisers and moderators cannot invoke the administrator RPCs. The navigation item is shown only to accounts with the administrator role. These UI checks supplement server and database checks.

## Directory

`public.admin_student_stats()` calculates current counts from account, verification and stored profile data. It reports registered, currently verified, pending, rejected, expired, revoked, complete, incomplete and approved-but-incomplete students. `public.admin_student_directory()` provides bounded server-side search across name, email, institution, location, course, branch and academic year, plus verification and completion filters. Pages are capped at 50 records and a bounded offset. Approved students remain in the directory after their applications are accepted.

The list displays a private photograph through an authenticated server route, or initials if no image is available. Profile details are linked through a UUID route. Directory responses include no raw identity document metadata.

## Profile details and decisions

`public.admin_student_profile(p_user_id)` checks the current administrator role, returns an explicit profile allowlist, and creates an `admin.student_profile_viewed` audit event. The page separates student-entered academic claims from the reviewer-approved snapshot and displays account status, confirmation status, biography, skills, interests, private self-reported links, optional achievements and verification history. Passwords, Auth secrets, raw identity numbers, identity-document paths and deleted identity documents are excluded.

The detail page exposes the existing verification revocation action for an approved student. The action requires confirmation and uses the existing restricted review function, which revokes access immediately and writes a redacted audit event. The existing pending-review workflow is preserved.

Profile-image access checks the administrator role again at request time and returns an authenticated, no-store image response. The image is not made public and no signed URL is issued.

## Privacy and operations

Administrator access is sensitive and must remain limited, auditable and reviewed. Before production, define reviewer training, access monitoring, incident response, privacy notice, support and appeal processes, and an appropriate retention schedule for profile photographs, biographies, social URLs and audit events. Profile details do not extend the seven-day provisional retention period for student ID evidence. Under-18 policy and adult-only pilot requirements remain unresolved pending legal and privacy review.

Local testing uses synthetic accounts only. See [TESTING.md](TESTING.md) and [STUDENT_PROFILE.md](STUDENT_PROFILE.md).

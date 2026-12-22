# Moderation permissions

## Capability boundaries

| Capability | Anonymous | Student / organiser | Content moderator | Verification reviewer | Administrator |
| --- | --- | --- | --- | --- | --- |
| Discover protected opportunities | Denied | Only current verified, complete students | Only when also eligible as a student | Only when also eligible as a student | Only when also eligible as a student |
| Review reports, cases, submissions and duplicate candidates | Denied | Denied | Allowed when current and unrestricted | Denied unless also a content moderator | Allowed |
| Read or decide student/organisation verification | Denied | Own safe status only | Denied by default | Allowed through live authorization | Allowed |
| Read verification evidence | Denied | Denied | Denied by default | Authenticated server route after current permission check | Authenticated server route after current permission check |
| Assign reviewer capabilities | Denied | Denied | Denied | Denied | Administrator-only capability RPC and route |
| Apply platform restrictions | Denied | Denied | Existing restricted moderation actions | Denied unless also a content moderator | Allowed |
| Read administrator student profiles or global audit | Denied | Denied | Denied | Denied unless also an administrator | Allowed through audited, restricted RPCs |

The verification-reviewer capability is implemented by `private.verification_reviewer_assignments`. It is not a public role and is never sourced from Auth metadata. Only an existing moderator can be granted this additional capability; an administrator retains verification authority. Existing moderators receive no new capability automatically. This intentionally means verification reviewers retain their existing content-moderation role, while ordinary content moderators do not gain identity-evidence access.

`/admin/verifications/reviewers` and `public.set_verification_reviewer_capability` are administrator-only. Grants and revocations are recorded in `audit_logs`. Current capability and account restrictions are checked on each protected request; revoked access is not held in a long-lived client claim. The private assignment table is inaccessible to API roles.

## Enforcement layers

- Server routes use claims-validated identity and current database authorization.
- Verification queue routes, evidence endpoints and decision RPCs use `private.can_review_verifications()`.
- Verification-row RLS allows owners to read safe own status and explicit verification reviewers/admins to review; writes are reviewer-only.
- Verification Storage has no direct browser Storage policies. Server-mediated upload and image response routes perform request-time authorization; the service secret remains server-only.
- Content moderation RPCs continue to use current moderator/administrator checks, conflict rules and row locks.
- Organisation membership never grants a platform moderation role.

See [SECURITY.md](SECURITY.md) and [APPEALS.md](APPEALS.md) for evidence and appeal boundaries.

# Moderation permissions

All authority comes from current `user_roles`, `organisation_members`, verification and restriction records. User metadata and client-submitted role values are not trusted. Server route checks complement PostgreSQL RLS and restricted RPC checks.

| Capability | Anonymous | Student / organiser | Moderator | Administrator |
| --- | --- | --- | --- | --- |
| Read active protected opportunity discovery | No | Only a currently verified, complete student who passes academic eligibility | Only if also an eligible student | Only if also an eligible student |
| Submit an opportunity report | No | Verified complete student only | Same student gate | Same student gate |
| Read and triage report queue | No | No | Yes, excluding own report | Yes, excluding own report |
| Review submission/revision queue | No | No | Yes, excluding own work and organisation | Yes, same conflict rule |
| Create/manage investigation cases and private notes | No | No | Yes | Yes |
| Suspend/restore/withdraw an opportunity | No | No | Yes, excluding own work and organisation | Yes, same conflict rule |
| Apply/lift user or organisation restrictions | No | No | No | Yes; self-account restriction is rejected |
| Review appeals | No | No | No | Yes; applicant and original decision-maker cannot decide |
| Read restricted audit history | No | No | No | Yes |

Organisation membership grants only organisation-scoped capabilities. It never grants a platform moderation role. `organisation_access` blocks membership-gated workspace operations; `organisation_publish` blocks approval/publishing while preserving access to private drafts. `student_access` blocks discovery. `account_access` blocks platform role checks and protected operations immediately. Expiry is evaluated from database time on each request.

The project currently uses the `moderator` and `administrator` roles; it does not yet have a separate `verification_reviewer` role. Role provisioning remains an administrative/local bootstrap operation and is not available through public registration.

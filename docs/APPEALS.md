# Appeals

## Current workflow

Affected students and authorised organisation owners can submit an appeal for an eligible active restriction using a written explanation. `/admin/appeals` is administrator-only. The queue now shows the original moderation action, its student/organisation-visible reason and resulting state, the applicant's statement, submission and review timestamps, current appeal status, public outcome and permitted decision history.

Internal reviewer rationale, reporter identity and identity-document paths are not part of the appeal response. A changed appeal outcome does not independently lift a separate active restriction. Review decisions use the restricted, current-role-checked workflow and preserve prior decisions.

## Supporting evidence boundary

Phase 6.1 accepts written explanation only. It does not accept appeal file uploads or arbitrary identity evidence, and it does not expose verification-document retrieval to appeal reviewers. If evidence upload is approved later, it needs a scoped private bucket/object policy, byte and content validation, malware-scanning decision, short-lived reviewer access, retention cleanup and a privacy-approved evidence policy before production use.

## Unresolved policy

Appeal response targets, reviewer independence, escalation, repeat appeals, evidence standards, retention/deletion periods, user notices and legal review remain draft operational decisions. Draft community guidance is in [COMMUNITY_GUIDELINES.md](COMMUNITY_GUIDELINES.md); it is not legal approval.

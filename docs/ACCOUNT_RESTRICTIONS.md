# Account and organisation restrictions

Restrictions are enforcement records, not verification decisions. They preserve student verification history, academic claims, organisation membership, opportunities and audit evidence.

Supported user scopes are `student_access` and `account_access`. Supported organisation scopes are `organisation_access` and `organisation_publish`. Each record stores a bounded reason code, public reason, optional confidential internal rationale, actor, creation time, optional expiry, and a separate lift actor/time/reason. The database prevents ambiguous subjects, mismatched subject/scope, self-account restriction, invalid expiry, and duplicate concurrent indefinite restrictions for the same scope.

Only administrators can apply or lift restrictions, through row-locked database functions. Current role and membership helpers check restrictions against database time; expiry does not depend on a scheduled job. Account restrictions remove platform role authorization. Student-access restrictions block protected opportunity discovery. Organisation publish restrictions block publication approval. Organisation access restrictions block member workspace operations.

Affected users see only the public reason on `/account/restricted`; confidential rationale remains in administrator-only records. They may submit an appeal, but an appeal decision does not automatically lift a restriction. Another administrator must perform the separate lift operation. Organisation owners/admins can appeal restrictions that apply to their organisation.

Restrictions do not yet have automated expiry notifications, scheduled cleanup or a policy-based retention window. Production decisions need proportionate enforcement guidance, appeal service levels, privacy/legal review, reviewer training and account-erasure rules.

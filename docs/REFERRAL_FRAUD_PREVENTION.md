# Referral fraud prevention

## Implemented controls

- Random opaque codes with database uniqueness; no personal or academic data is encoded.
- Referral codes are validated only by the Auth insertion trigger; there is no public lookup route that can be used to enumerate accounts.
- Only new student-role Auth accounts created after policy start can be attributed; metadata edits on existing accounts do not create attribution.
- Unique referred-account constraint, self-referral check, cycle check, active-code check and signup-time check.
- Current email, verification, academic snapshot, profile completion, restriction and fraud state are checked at award time.
- Referral row locking, a unique award-per-referral index and idempotency keys prevent repeated award creation.
- Only platform administrators can review, disable/rotate codes, reverse confirmed-fraud awards, change future policy versions or adjust points. Content moderators and verification reviewers receive no referral controls by default.
- A reviewer cannot decide on an involved referral, and an administrator cannot adjust their own account.
- Review/reversal/adjustment operations require reasons and create restricted audit events. Ordinary expiry does not reverse an otherwise legitimate award.
- No visitor tracking, contact access, IP-based automatic bans or device fingerprinting is implemented.

## Limitations and operational requirements

Existing Supabase Auth signup protections apply, but no separate referral-specific rate limiter or abuse analytics service is configured. Do not treat an approved student verification as proof that every account represents a unique physical person. Code possession provides no access to the referrer's account. Codes and referral histories need a privacy-reviewed retention and account-erasure policy. Production needs monitoring, reviewer staffing, a defined appeal path, abuse-rate limits, incident response and an independent security/privacy review. Fraud decisions are human decisions; the application does not automatically suspend an account because of a shared campus network or referral count.

The referral/points tables and existing audit logs are protected by database grants and RLS but are not cryptographically immutable against privileged database owners.

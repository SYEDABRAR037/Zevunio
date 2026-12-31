# Referral system

## Status and routes

Phase 7.1 adds a local implementation of student-to-student referral attribution. The student route is `/referrals`; administration is available only at `/admin/referrals`. Both use the existing server-side identity and current database role checks. `/referrals` also uses the existing verified-student and completed-profile gate.

An eligible student receives a stable random `ZEV-` code containing 16 uppercase hexadecimal characters. This is a 64-bit random identifier, not an authentication credential. A code contains no account UUID, email, phone number, college or other profile data. The student can copy the code, copy the configured-origin link, or use the browser share sheet when available.

The link targets the existing `/signup/student?ref=...` route. The form pre-fills an editable referral-code field. It does not reveal the referrer's identity. A syntactically invalid, unknown or inactive code does not prevent ordinary account registration. There is no public code lookup endpoint.

The owner-authorized local integration applied migration `20261220000000_referrals_and_z_points.sql` to the regular database at `127.0.0.1:54322`. The migration ledger is at version 51 with no pending migrations. The referral dashboard is `/referrals`, administrator management is `/admin/referrals`, and local signup links follow `http://127.0.0.1:3000/signup/student?ref=ZEV-<16 uppercase hexadecimal characters>`. The version-1 100-point policy is present; no existing account has received a code, referral attribution or points. Anonymous requests to both protected referral routes redirect to login. No shared account was authenticated for this integration.

## Attribution

The signup action sends a well-formed code only as untrusted Auth user metadata. A database trigger resolves the code against an active row at Auth user insertion and records the association transactionally. The trigger grants no roles. Referral attribution is accepted only for a newly created student-role account created after the first policy became effective and within the narrow signup-time check; existing accounts cannot claim codes later. Unique constraints allow one referrer per new account. Self-referrals and recursive cycles are rejected. Changing Auth metadata after signup cannot change attribution.

The client cannot insert or modify code, attribution, policy or ledger rows. Those tables have RLS enabled and direct grants removed. Authenticated RPCs return only the current student's code, coarse progress and own points history. Administrator RPCs check the current database administrator role; organisation membership, content moderation and verification-reviewer capability do not grant referral administration.

## Qualification and progress

The referral stays pending until the referred student and referrer both satisfy live conditions: confirmed Auth email, current approved and unexpired student verification, current reviewer-approved academic snapshots, no pending academic reverification, current adult-pilot acknowledgement, completed mandatory profile, student role, no active account or student restriction, and no confirmed referral-fraud decision. Student profile claims, social URLs, interests and skills do not replace these checks.

Database triggers retry qualification after trusted Auth, verification, profile, academic, skills, interest, social-profile, role and restriction changes. Qualification locks the referral row and inserts the award and notifications in the same transaction. The student page also calls the bounded, idempotent `reconcile_my_referrals` RPC for the current eligible student. It handles a restriction whose expiry is time-based and therefore did not cause a row-update trigger. The reconciliation limit is 50 on the page and 100 at the RPC boundary.

Stored states are `pending`, `qualified`, `rejected` and `reversed`. Review state is stored separately as `not_required`, `under_review`, `cleared` or `confirmed_fraud`. Student progress labels such as awaiting confirmation, verification or profile completion are derived from current records. They do not expose confidential review notes or evidence. Link visits are not recorded or counted.

## Notifications and milestones

Trusted database operations create deduplicated notifications for attribution, qualification/reward credit, confirmed reversal, and the first, 10th, 25th, 50th and 100th successful-referral milestones. Milestone notices explicitly say that milestones are progress only and do not grant points or promise prizes. They do not contain referred-student profile details. Notification delivery uses the existing in-app notification table; the regular notification worker is not started by this phase.

## Administration

Administrators can search/filter/page through referral records, inspect the referral-level data and ledger, mark a referral under review, clear a review or confirm fraud, reverse a confirmed invalid award, disable or rotate a code, create a future reward-policy version and record a bounded integer adjustment. Review decisions lock the referral row. An administrator cannot review a referral where they are either participant or adjust their own account. Reasons are required and audited. No automatic fraud scoring or IP-based decision is implemented.

## Retention and open requirements

Referral and ledger records use restrictive foreign keys to preserve attribution and financial-like history. This can prevent Auth-account deletion; a privacy-reviewed account-erasure and referral-history retention policy must be designed before production. Existing audit records are application-protected, not cryptographically immutable. Referral-specific rate limits beyond existing Supabase Auth controls, a QR code, reinstatement transactions, and a background referral worker are not implemented. The bounded page reconciliation and trusted event triggers cover the local workflow, but production scheduling, abuse monitoring, manual-review procedures and appeal policy need operational review.

The 100-point award is provisional, has no cash or redemption value and must not be described as a guaranteed prize. See [Z_POINTS_LEDGER.md](Z_POINTS_LEDGER.md), [REFERRAL_REWARD_POLICY.md](REFERRAL_REWARD_POLICY.md), [REFERRAL_FRAUD_PREVENTION.md](REFERRAL_FRAUD_PREVENTION.md) and [PHASE_7_1_QA_REPORT.md](PHASE_7_1_QA_REPORT.md).

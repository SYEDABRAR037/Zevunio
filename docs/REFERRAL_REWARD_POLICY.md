# Referral reward policy

## Provisional local policy

Migration `20261220000000_referrals_and_z_points.sql` seeds version 1 with **100 Z Points per qualifying referral**. The amount and policy version are stored with each award. Policy rows are append-oriented; administrators can schedule a later version with a future UTC effective timestamp. New qualifications select the most recent effective policy. Existing awards are never rewritten by a policy change.

This amount is provisional. It is not a cash value, promised prize, withdrawal balance, gift card or redemption entitlement. There is currently no transfer or redemption mechanism. Milestone counts are informational only.

## Qualification

Award issuance requires a new student account attributed at signup, confirmed email, current approved student verification, complete mandatory profile, reviewer-approved academic information, adult-pilot acknowledgement, no relevant active restriction or confirmed referral fraud, and an eligible referrer. The database rechecks these conditions when it awards. Registration, email confirmation, document submission or verification approval by itself earns no points.

## Policy changes and unresolved decisions

Policy versions and effective times are database-backed and administrator-controlled. A policy must be effective in the future when created. There is no policy endpoint for students and no production rewards policy. Before launch, approve terms, tax/accounting treatment if applicable, geographic restrictions, abuse/appeal handling, reversal and reinstatement rules, user notice requirements, retention, account-erasure behavior and whether any future reward has value. Do not activate redemption in a later phase without a separate approved policy.

## Local initialization status

The owner-authorized local migration created the version-1 policy row at 100 points. The policy amount is configurable by future append-only versions. The code, referral and ledger tables remained empty after integration, so no existing account received a retroactive reward.

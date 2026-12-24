# Z Points ledger

## Ledger model

`public.z_points_ledger` stores signed integer transactions. Its current transaction types are:

| Type | Meaning | Sign |
| --- | --- | --- |
| `referral_reward` | One policy-versioned award for a qualified referral | Positive |
| `reward_reversal` | Compensating entry after a confirmed-fraud decision | Negative |
| `admin_adjustment` | Reasoned administrator correction, keyed idempotently | Positive or negative |

The current balance is the sum of `points_delta`; no mutable balance column is authoritative. Referral awards have a unique partial index by referral, reversals have a unique index by original award, and every transaction has an idempotency key. Award creation, referral state transition, audit event and notification occur transactionally. Reversals append a negative row and never rewrite the award.

The ledger stores the student account, source/referral, policy, actor where applicable, reason and timestamp. Direct API table access is revoked and RLS is enabled. Students receive their own bounded history through `my_z_points_history`; administrators receive a bounded ledger through an administrator-checked RPC. Pending referrals do not contribute to balance.

## Administrative corrections and limits

Administrators may create bounded integer adjustments through a restricted RPC. It checks the current administrator role, requires a reason and idempotency key, caps the amount, and blocks self-benefiting adjustments. Reinstatement transactions are intentionally not supported in this version. Repeated reversal/reinstatement cycles therefore cannot inflate an award; an authorized future reinstatement policy would need a new transaction type and invariant tests before use.

The ledger is append-oriented and protected from ordinary API writes. PostgreSQL owners and privileged operators can still alter data; this is not cryptographically immutable and is not blockchain-backed. Audit logging is similarly application-protected, not tamper-proof against database owners.

Z Points have no established monetary value, transfer, withdrawal, cryptocurrency or redemption feature. A balance is a provisional application loyalty count only. Account deletion, backup deletion, records-retention and treatment of an adjustment after account erasure require privacy and legal review.

## Local database initialization

Migration `20261220000000_referrals_and_z_points.sql` is applied to the regular local database. Its version-1 reward policy is 100 points. Immediately after migration, the referral-code, referral-attribution and points-ledger tables contained no rows. No historical account was attributed or rewarded. Aggregate preservation checks found no changes to the 93 pre-existing tables.

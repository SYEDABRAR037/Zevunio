# Campus Ambassador architecture

## Scope and current status

The programme is an optional, private growth module. Phase 9D.1–9D.3 source is present on `feature/phase-9d-campus-ambassador`; the Phase 9D.3 migration chain and browser workflows still require an owner-dispatched isolated hosted acceptance run. No feature is approved for live recruitment or production tracking.

## Trust boundaries

- Current Auth claims, current role rows, reviewer-approved student verification, academic snapshots, restrictions, programme dates, cohort and membership state are checked server-side and in PostgreSQL. Browser metadata never creates a role or an active membership.
- Tracking links use random opaque public codes. Public routes accept only a strictly validated code and database-resolved internal destination. The resolver checks current feature gates, link expiry/revocation, active reviewed membership, campaign status/dates, and referral code state.
- Signup metadata is an untrusted attribution hint. The existing Auth trigger first applies Phase 7.1 referral rules, then associates the resulting single referral row with at most one ambassador link. Self-referrals, duplicate referrers, expired links, restricted accounts and repeated attribution are rejected by the existing referral workflow and constraints.
- Tracking visits are one aggregate counter per link and UTC day plus bounded per-link request-rate state. No IP address, user agent, account, device or visitor identifier is stored. A visit is a landing request, not a unique person or verified signup.
- `private.campus_ambassador_impact_ledger` is a non-monetary append-oriented ledger. Awards are sourced from approved training, approved task submissions, and qualified referrals. Unique source/idempotency constraints prevent repeated awards. Corrections use compensating entries and redacted audit events. It is separate from the existing Z Points ledger.
- Private relations have RLS enabled and direct API-role grants revoked. User actions use narrow authenticated RPCs. Administrator exports return aggregate campaign/programme/cohort/campus rows only and apply a five-attributed-signup suppression threshold.

## Feature gates

`applications_enabled`, `campaigns_enabled`, `growth_enabled`, and `impact_awards_enabled` are separate private flags. They default to false. This branch contains no public or admin UI that turns them on. Enabling a flag, opening applications, activating campaigns, or starting real tracking requires a separate owner authorization and production privacy/security review.

## Phase 9D.3 data flow

1. An eligible active ambassador asks the database for a personal or campaign link. The server derives the caller from `auth.uid()`, checks current membership and campaign scope, and uses their existing referral code.
2. `/g/[code]` calls the anonymous-safe resolver. A valid response sets short-purpose HttpOnly cookies and redirects to one database-allowlisted Zevunio path. Invalid/expired codes return 404, backend errors return 503, and all responses are non-cacheable.
3. A student signup action copies the opaque tracking hint into Auth metadata only for student account creation. The Auth trigger validates the link and attaches it only after the existing referral row was created. Unverified signups earn no Z Points or Impact Score.
4. Existing verification/profile eligibility and referral moderation/qualification determine later funnel counts and the existing provisional reward. No conversion value is accepted from the browser.
5. Student growth reports are owner-scoped. Administrator reports are role-gated, bounded, suppression-aware, and avoid referred-student identities. A CSV route uses the same aggregate RPC and escapes spreadsheet formula-leading values.
6. Impact reconciliation is idempotent and sourced from reviewed records. A reversal writes a negative compensating ledger entry and audit event instead of deleting history.

## Operations and boundaries

Phase 9D.3 introduces no scheduled jobs and no external tracking provider. App-store installation, impression, reach and unique-visitor statistics are not measured. No Meta Pixel, advertising SDK, device fingerprinting or clipboard surveillance is present. Visit retention, account erasure, referral deletion semantics and independent privacy review remain production gates.

Phase 9D.3 currently contains 67 migrations, 12 SQL test files, and 658 planned pgTAP assertions. The counts describe source, not runtime acceptance. See [PHASE_9D_CONTINUATION_CHECKLIST.md](PHASE_9D_CONTINUATION_CHECKLIST.md).

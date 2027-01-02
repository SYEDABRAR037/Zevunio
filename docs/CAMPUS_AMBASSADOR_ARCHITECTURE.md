# Campus Ambassador architecture

## Scope and current status

The programme is an optional, private growth module. Phase 9D.1–9D.4 source is present on `feature/phase-9d-campus-ambassador`; the complete migration chain and database/browser workflows still require an owner-dispatched isolated hosted acceptance run. Recognition and all growth/recognition gates remain off. No feature is approved for live recruitment or production tracking.

## Trust boundaries

- Current Auth claims, current role rows, reviewer-approved student verification, academic snapshots, restrictions, programme dates, cohort and membership state are checked server-side and in PostgreSQL. Browser metadata never creates a role or an active membership.
- Tracking links use random opaque public codes. Public routes accept only a strictly validated code and database-resolved internal destination. The resolver checks current feature gates, link expiry/revocation, active reviewed membership, campaign status/dates, and referral code state.
- Signup metadata is an untrusted attribution hint. The existing Auth trigger first applies Phase 7.1 referral rules, then associates the resulting single referral row with at most one ambassador link. Self-referrals, duplicate referrers, expired links, restricted accounts and repeated attribution are rejected by the existing referral workflow and constraints.
- Tracking visits are one aggregate counter per link and UTC day plus bounded per-link request-rate state. No IP address, user agent, account, device or visitor identifier is stored. A visit is a landing request, not a unique person or verified signup.
- `private.campus_ambassador_impact_ledger` is a non-monetary append-oriented ledger. Awards are sourced from approved training, approved task submissions, and qualified referrals. Unique source/idempotency constraints prevent repeated awards. Corrections use compensating entries and redacted audit events. It is separate from the existing Z Points ledger.
- Private relations have RLS enabled and direct API-role grants revoked. User actions use narrow authenticated RPCs. Administrator exports return aggregate campaign/programme/cohort/campus rows only and apply a five-attributed-signup suppression threshold.

## Feature gates

`applications_enabled`, `campaigns_enabled`, `growth_enabled`, `impact_awards_enabled`, `achievements_enabled`, `certificate_issuance_enabled`, `certificate_public_verification_enabled`, `leaderboard_enabled`, `partnership_proposals_enabled`, `resource_centre_enabled`, and `programme_completion_enabled` are separate private flags. They default to false. The recognition workspace displays gate state but the feature-gate setter has no application-role execute grant. Enabling a gate, opening applications, activating campaigns, issuing credentials, publishing rankings, or using resources requires separately approved operational configuration and privacy/security review.

## Phase 9D.3 data flow

1. An eligible active ambassador asks the database for a personal or campaign link. The server derives the caller from `auth.uid()`, checks current membership and campaign scope, and uses their existing referral code.
2. `/g/[code]` calls the anonymous-safe resolver. A valid response sets short-purpose HttpOnly cookies and redirects to one database-allowlisted Zevunio path. Invalid/expired codes return 404, backend errors return 503, and all responses are non-cacheable.
3. A student signup action copies the opaque tracking hint into Auth metadata only for student account creation. The Auth trigger validates the link and attaches it only after the existing referral row was created. Unverified signups earn no Z Points or Impact Score.
4. Existing verification/profile eligibility and referral moderation/qualification determine later funnel counts and the existing provisional reward. No conversion value is accepted from the browser.
5. Student growth reports are owner-scoped. Administrator reports are role-gated, bounded, suppression-aware, and avoid referred-student identities. A CSV route uses the same aggregate RPC and escapes spreadsheet formula-leading values.
6. Impact reconciliation is idempotent and sourced from reviewed records. A reversal writes a negative compensating ledger entry and audit event instead of deleting history.

## Operations and boundaries

Phase 9D.3 introduces no scheduled jobs and no external tracking provider. App-store installation, impression, reach and unique-visitor statistics are not measured. No Meta Pixel, advertising SDK, device fingerprinting or clipboard surveillance is present. Visit retention, account erasure, referral deletion semantics and independent privacy review remain production gates.

Phase 9D.4 adds private recognition state and scoped RPCs in `20261230050000_campus_ambassador_recognition.sql`. Server actions recheck current administrator or eligible-student identity. Achievement awards reference reviewed training, qualified referrals, approved task sources or reviewed completion and do not modify Z Points. Certificate PDF responses are owner-scoped and `no-store`. Public verification is server-mediated using a random token digest and a bounded private request table, but requires trusted ingress IP normalization and currently returns only minimal status fields. The PDF does not embed a verification QR because plaintext tokens are intentionally not retained.

Leaderboard output uses consented aliases, current eligible memberships, approved non-reversed Impact Score awards, deterministic ordering and a five-member suppression threshold. Admin moderation removes consent through a history-preserving RPC. Resource reads require approved provenance/rights, an active membership, canonical campus scope, campaign scope and effective dates. Partnership proposals contain no third-party contact fields; internal approval and recorded written authorization do not publish partnership claims. Administrator workspaces are bounded, but queue search and interactive pagination remain limited.

The Phase 9D.4 source inventory is 68 migrations, 13 SQL files, and 714 planned pgTAP assertions. Those counts describe authored source, not runtime acceptance. Issued certificates store a private qualifying-evidence reference snapshot. See [PHASE_9D_CONTINUATION_CHECKLIST.md](PHASE_9D_CONTINUATION_CHECKLIST.md).

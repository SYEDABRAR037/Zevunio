# Campus Ambassador recognition and partnerships

## Phase 9D.4 implementation checkpoint

Source implementation is present in forward-only migration `20261230050000_campus_ambassador_recognition.sql`. The source inventory is 68 migrations, 13 SQL files, and 714 planned pgTAP assertions. The new 56-assertion rollback-only test and three focused Playwright scenarios are authored. Stateless validation passed recognition 11/11, QA diagnostics 32/32, QA isolation 11/11, growth 10/10, strict typecheck, webpack build, lint, offline lockfile audit, and diff check. The existing lint warning and Tailwind content-pattern build warning are documented in the continuation checklist. Database, REST/Storage, notification, browser, and hosted migration acceptance remain unexecuted.

The source includes versioned achievement definitions and award history, reviewed programme completion, honorary certificate requests with a private snapshot of qualifying source references and authenticated PDFs, opt-in aliases with minimum-five suppression, private resource provenance/rights review, proposal lifecycle and separate written-authorization records, administrator queues, and deduplicated in-app notices. Every new feature gate defaults to false. No real recruitment, issuance, public validation, ranking, resource use, partnership claim, external communication, or deployment was activated.

The feature-gate mutation RPC is not executable by application roles in this delivery. Public certificate verification also requires production ingress to overwrite `x-real-ip` with a trusted client address; absent a trusted address the route fails closed. QR embedding in downloadable certificates is not implemented because the one-time plaintext verification token is not retained. These are explicit acceptance/production limitations.

## Existing foundations to reuse

- Current eligible-student and active, training-approved ambassador membership checks from the Phase 9D.1/9D.2 RPCs.
- The Phase 9D.3 versioned contribution policy and append-oriented `private.campus_ambassador_impact_ledger` for internally approved contribution evidence.
- The existing campaign-resource approval and deactivation lifecycle for administrator-approved marketing material. Do not create another public resource catalog without a demonstrated gap.
- Current platform-administrator authority and audit logs for programme operations. Ambassador membership must never imply global staff or administrator privileges.
- Existing notifications only after trusted state transitions, with account preferences and deduplication.

Do not derive an achievement from browser claims, referral clicks, raw visit totals, self-reported content, or a student-entered score. Existing Z Points and Campus Impact Score remain separate, non-monetary ledgers.

## Proposed feature boundaries

### Certificates and achievement badges

- An achievement definition should have a stable key, public-safe label, accessible description, policy version, active state, and administrator audit history.
- A certificate or badge award must reference a qualifying, reviewed source record and record the issuer, issuance time, policy version, and any later revocation as a compensating history event. Retry-safe uniqueness is required per member, achievement, and source.
- No automatic certificate is justified by the current Phase 9D.3 data. Training approval and task review can become evidence only after award criteria and required reviewer capability are approved.
- Private award history is the initial safe presentation. Any downloadable certificate must use an approved Zevunio identity asset and must avoid implying a college, employer, or partner endorsement.
- Public certificate validation must be separately designed. It must be off by default, use an unguessable revocable token, expose only an explicitly approved minimal record, and require distinct member opt-in. Do not publish legal names or student-verification details by default.

### Opt-in leaderboards

- Participation must be separately and affirmatively opt-in. Withdrawal must take effect on the next read and remove the member from subsequent ranks.
- Require a member-selected public alias. Never use a legal/profile name as the leaderboard label without separate explicit consent.
- Keep the leaderboard feature gate off by default. Return no leaderboard while disabled.
- Use only approved, non-reversed Campus Impact Score entries from the selected period and programme. Do not include referral destinations, private student status, exact conversion funnel rows, contact information, or reviewer notes.
- Apply a minimum cohort display threshold of five opted-in eligible members. Assess differencing risk before launch.
- State what is shown, who can see it, when it refreshes, and how to opt out. Rank is recognition context, not a qualification, employment, scholarship, or reward promise.

### Approved marketing resources

- Reuse `private.campus_ambassador_campaign_resources`, which already stores an approving administrator and active state.
- Before publication, add source/asset provenance, an approved-use description, effective and expiry dates, accessibility text, and a revocation reason if needed by the reviewed workflow.
- Only administrators may approve or deactivate material. An ambassador may view an active resource only within an active in-scope campaign or programme authorization.
- Keep the repository free of third-party logos, copyrighted campaign material, and unapproved institution marks. Store approved assets in private storage unless public distribution is specifically approved.
- Do not imply that a college or organization partners with Zevunio based only on a proposed contact or campus visit.

### Campus partnership proposals

- Proposals should be private, bounded submissions from currently eligible ambassadors, with a reviewed lifecycle such as draft, submitted, under review, changes requested, approved, declined, and withdrawn.
- Collect the minimum information needed to assess a proposed collaboration. Do not collect third-party student lists, personal phone numbers, or identity documents. Organisation contact data requires an approved lawful basis and documented consent/source.
- Only authorized platform administrators should review and decide proposals. Keep reviewer-only rationale separate from member-facing feedback, log decisions, prevent self-review where applicable, and make transitions concurrency-safe.
- Approval is not proof of a formal partnership. Public recognition or use of an institution name/logo requires separate written authorization and a recorded source.
- No automatic email, Telegram, WhatsApp, or external outreach should follow submission or approval until the communication policy and consent are approved.

### Programme recognition

- Criteria must be versioned, transparent, and reviewable. Use existing contribution evidence where possible. Do not silently change past award criteria.
- Provide a correction and appeal path before an award can be publicly represented as final.
- Recognition is honorary and non-monetary. No cash value, redemption, payout, employment, admission, academic credit, or guaranteed opportunity may be claimed.
- An administrator may revoke a recognition record only with a reason and audit event. Preserve the historical award and reversal.

## Remaining acceptance and operations

1. Run one owner-dispatched, marker-verified full hosted workflow after the source commit is pushed. Include migration application/lint, all 714 pgTAP assertions, API/Storage authorization, notification integration, browser tests, and source checks. Do not use the regular development database.
2. Review the hosted report and correct confirmed migration, authorization, lifecycle, notification, accessibility, or rendering defects before any later phase.
3. Before public credential verification, configure and verify a trusted ingress that overwrites `x-real-ip`, prevents direct-origin bypass, and records no token or recipient data in logs.
4. Before QR-bearing PDFs, design a safe short-lived token/download flow that does not retain reusable plaintext tokens.
5. Separately review certificate wording/issuer, each achievement criterion, leaderboard audience and retention, each resource license, proposal retention, partnership permission evidence, account erasure, and notification operations. Keep all feature gates off until these production approvals and explicit activation authorization exist.

## Decisions needed before public or live use

| Decision | Safe implementation default until approved |
| --- | --- |
| Certificate title, issuer, signing/validation method, and whether names appear | No issuance or public validation |
| Achievement criteria, eligibility window, issuer roles, appeal and revocation rules | No awards |
| Leaderboard audience, alias policy, refresh cadence, retention, and minimum group size | Feature off; no rankings |
| Partnership proposal fields, retention, consent, reviewer staffing, and response expectations | No real contact data or outreach |
| Institution/organization name and logo permissions | No partner claim or third-party marks |
| Marketing resource rights, accessibility review, expiry and incident response | Existing resources stay inactive unless individually approved |
| Notifications and retention for recognition events | No external messages; preserve current in-app preference gates |

These decisions are live-use prerequisites. They do not prevent synthetic, default-off source work after the owner approves the specific policy and QA scope.

## Required release evidence

Do not call Phase 9D.4 accepted until every implemented path has migrated and passed marker-verified full hosted testing, including SQL and REST authorization, reviewer concurrency, opt-in withdrawal, privacy suppression, accessible browser interaction, and safe artifact review. Document actual executed counts and remaining production/legal review separately.

# Production environment checklist

No production environment is currently authorized or provisioned. Use this checklist only after owner and legal decisions are recorded.

## Identity and policy

- [ ] Actual operating/controller identity and jurisdiction verified.
- [ ] Official support and privacy contact supplied and tested.
- [ ] Approved privacy notice, terms, purposes, consent and withdrawal flows published.
- [ ] Age eligibility and any assurance/safeguarding requirements reviewed by qualified counsel.
- [ ] Export scope and exclusions approved.
- [ ] Per-data-class erasure, anonymization, hold, shared-record, referral and ledger dispositions approved.
- [ ] Document scanning, access, retention, appeals and incident policy approved.
- [ ] Subprocessors and international transfer terms reviewed.

## Hosting and environments

- [ ] Provider plan permits intended commercial use.
- [ ] Region, data flow and cost ceiling approved.
- [ ] Development, isolated QA, staging and production use separate projects and credentials.
- [ ] Domain and TLS are owner-controlled.
- [ ] Supabase Auth redirect and site URL allowlists are exact.
- [ ] Direct-origin bypass is blocked at the network/host layer.
- [ ] Trusted proxy overwrites client-supplied IP headers and signs the expected contract.
- [ ] Production database is not reachable from local QA scripts.

## Security controls

- [ ] Individual administrator accounts and MFA are enforced, including recovery tests.
- [ ] Least-privilege server and worker identities are reviewed.
- [ ] Secret manager, access review and key rotation are tested.
- [ ] Service-role key is absent from browser bundles and mobile assets.
- [ ] Rate limiting and abuse controls are verified under the production proxy.
- [ ] CSP report-only is exercised, then separately approved for enforcement.
- [ ] Structured logging is allowlisted and redacted.
- [ ] Security review covers Auth, RLS, APIs, Storage, moderation, referrals, privacy routes and media.
- [ ] Dependency scans include npm, Dart, Gradle and native platform dependencies.

## Privacy jobs and communications

- [ ] Export key custody, encryption, re-authentication, one-time access and automatic expiry are monitored.
- [ ] Erasure action handlers, retry/recovery, Auth revocation, Storage deletion and backup tombstone replay have passed synthetic end-to-end tests.
- [ ] Quarantine and real scanner health/freshness are accepted before media intake.
- [ ] Workers use bounded leases and non-overlapping schedules.
- [ ] Brevo/Telegram external delivery remains off until sender, consent, provider terms and alert handling are approved.
- [ ] WhatsApp stays manual and user initiated unless a later official integration is approved.

## Data resilience and operations

- [ ] Database and Storage backup coverage is verified.
- [ ] Encryption key custody and recovery are tested separately.
- [ ] Isolated restore and deletion-tombstone replay are proven.
- [ ] RPO/RTO and retention are approved and measured.
- [ ] Backup age, worker heartbeat, queue age, scanner, database, Storage and notification alerts have an owner.
- [ ] Incident response and escalation exercise is complete.
- [ ] Forward migration, forward repair, health check and rollback-stop procedures are rehearsed.

## Release approval

- [ ] Latest full hosted regression passes on the exact release commit.
- [ ] Android release build, signing custody, Play declarations and store account are approved.
- [ ] iOS remains a separate release milestone until native acceptance and signing are complete.
- [ ] Support and privacy contact are published.
- [ ] Product owner gives explicit deployment and public-launch authorization.

Current status for all unchecked items is pending. The current successful synthetic regression does not close production gates.

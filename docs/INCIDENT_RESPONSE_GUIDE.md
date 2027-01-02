# Incident response guide

Status: operational draft. No incident owner, support contact, on-call schedule, monitoring provider or legal notification decision is assigned. Do not publish this draft as a staffed service promise.

## Initial response

1. The first responder records the report time and assigns an incident lead. Do not include identity documents, tokens, signed URLs, student profile records or message bodies in broad-access notes.
2. Classify suspected credential/evidence exposure, unauthorized privileged access, destructive data error or broad outage as urgent. Queue failures, prolonged scanner outage and stale backups require priority triage.
3. Stop the affected feature gate or intake path if safety may be impacted. Preserve the rest of the service unless the incident lead determines broader isolation is needed.
4. Revoke exposed credentials and affected sessions through approved procedures. Never paste secrets into chat, tickets or public issue trackers.
5. Preserve narrowly scoped, redacted evidence and audit events with access controls. Do not delete or rewrite forensic evidence during response.
6. Assess affected data classes and systems with privacy/legal counsel before making notification decisions. No notification timeline is established by this draft.
7. Restore only from a verified isolated procedure. Confirm database and Storage integrity, RLS, private buckets, migration ledger and replay of approved erasure tombstones.
8. Communicate through an approved contact and only with confirmed facts. The official support/privacy contact is unresolved.
9. Record a redacted timeline, root cause, corrective actions and follow-up owner. Review the response after containment.

## Preparedness checks

- Establish an incident lead, backup lead and contact method.
- Assign owners for application, database, Storage, Auth, scanner, email, Telegram, backup and mobile signing incidents.
- Agree on severities, escalation times, evidence preservation, regulator/user notification review and public communications authority.
- Exercise a synthetic credential leak, stuck erasure queue, scanner outage, object deletion retry and restore-with-tombstone scenario.
- Verify alert messages contain queue identifiers and safe error categories only.

## Current limitations

No external monitoring or alerting service has been activated. The in-repository `/api/health` is process liveness and `/api/ready` checks public configuration presence only. Neither is a dependency-health monitor. Production feature gates remain disabled, and no real student evidence is approved for intake.

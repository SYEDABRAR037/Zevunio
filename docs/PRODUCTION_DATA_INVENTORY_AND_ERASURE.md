# Production data inventory and erasure design

Status: source review and proposal only. No production inventory was queried and no account was deleted. This map covers known Zevunio feature areas from the repository schema and documentation. A final catalog export, field-by-field retention owner, vendor/subprocessor register and legal review remain required before launch.

## Known data classes and proposed treatment

| Data class | Examples and purpose | Proposed disposition on a verified deletion request | Dependencies and current limitation |
| --- | --- | --- | --- |
| Supabase Auth | Email, password hash, confirmation/recovery state, session identity | Delete after account authorization and service workflow are established | Auth foreign keys and provider identities need ordered cleanup. The new request RPC does not call Auth Admin. |
| Student profile | Name, onboarding claims, class/year, course, stream, institution claim, adult-pilot acknowledgement | Erase or irreversibly anonymize after policy approval | Reviewer-approved academic snapshots and verification decision history may have security/appeal retention requirements. |
| Student verification | Status, reviewer, expiry, rejection codes and review history | Erase personal fields where permissible, retain minimal decision/audit evidence only under approved policy | Reviewer-controlled history must not be silently removed. Identity evidence has a separate bucket and retention queue. |
| Student ID evidence | Private source image, opaque object key, upload/decision metadata | Delete through Storage API, confirm absence, then clear reference | Never use SQL-only object deletion. Existing provisional seven-day reviewed and 30-day unreviewed periods remain unapproved. |
| Profile photos | Private re-encoded photo object and profile reference | Delete through Storage API, verify absence, then clear reference | Profile-photo scheduling and backup deletion are not fully operational. |
| Organiser accounts and memberships | Organisation profile, representative verification, scoped membership and invitations | Remove personal membership data; retain necessary organisation and publication records after anonymization/legal review | Organisation records are shared. Do not erase a shared organisation because one member leaves. Token hashes and invitations need expiry handling. |
| Opportunity submissions and revisions | Student/organiser-authored text, review outcomes, event records | Remove direct identifiers and private draft data where permissible. Preserve public listing or moderation evidence only under an approved basis | Published content may be shared and reports may refer to it. Use content-specific review, not blind cascading. |
| Bookmarks | User-to-opportunity saved rows | Erase | User-owned rows can be removed without deleting shared opportunities. |
| Notifications and preferences | In-app records, consent, provider delivery receipts | Erase recipient details and delivery content where permissible. Keep only minimal operational evidence if approved | External provider copies and provider logs may outlive application deletion. No live provider is activated here. |
| Reports, moderation cases and appeals | Allegations, decisions, appeals, internal rationale and audit relations | Restrict, redact or anonymize reporter/subject identifiers according to approved safety/legal retention | Premature deletion can break safety review, appeal and evidence provenance. Internal reviewer notes remain private. |
| Referral codes and attribution | Codes, referrer/referred relationships and qualification state | Revoke codes and erase/anonymize personal links; retain minimum fraud/ledger evidence only if approved | Referral history and restrictive foreign keys can block Auth deletion. Never rewrite ledger history. |
| Z Points ledger | Awards, reversals, reason codes and referral references | Keep append-only financial-like transaction integrity, anonymize subject identifiers only under approved policy | Do not delete or alter transactions to simulate erasure. No cash/redemption value is implemented. |
| Campus Ambassador applications and membership | Application claims, reviewer feedback, training and membership | Erase private application data where permitted; retain minimal decision/appeal evidence under policy | Review history can have restrictive relationships. Programme is gated and runtime acceptance remains pending. |
| Campaign contributions and tasks | Counts, task submissions, public URLs, revisions, reviewer outcomes | Erase or aggregate only after checking whether a contribution remains in shared campaign reporting | Evidence is text/aggregate and may still identify a student. No files should be accepted through task evidence. |
| Tracking links | Public code hash, referral association, aggregate counters and revocation history | Revoke links, erase personal association, retain non-identifying campaign aggregates only if validated | Do not treat aggregate rows as anonymous without a re-identification review. |
| Impact Score and recognition | Eligibility aggregates, awards, achievements and review history | Remove public presentation and identifiers, preserve dispute/reversal integrity if approved | Impact Score is separate from Z Points. Recognition features remain gated. |
| Certificates | Holder/issuer, policy version, status, evidence snapshot and verification token hash | Revoke public token and remove personal certificate data unless retention is justified | Never retain plaintext public tokens. Public credential verification is disabled pending trusted ingress and policy. |
| Leaderboards and consent | Opt-in alias, campus-disclosure flag, consent version/history | Withdraw current consent immediately; delete or anonymize historical identifiers per policy | Existing opt-out RPC clears the alias. Consent history is private and may need limited proof of consent/withdrawal. |
| Partnership proposals and authorizations | Private organization contact/claim, proposal, decision and authorization | Erase personal contact data and drafts; retain organization authorization evidence only as approved | Do not expose or infer partner endorsement. |
| Audit and security records | Actor UUIDs, event codes, access/reviewer changes, abuse controls | Minimize and pseudonymize after a defined retention window; preserve approved incident/legal evidence | Audit history is application-protected, not cryptographically immutable. Privileged database owners remain a trust boundary. |
| Storage objects | Verification evidence, profile photos, banners/posters and future media | Per-bucket owner/reviewer authorization, API deletion, absent-object confirmation, retry and reference clearing | Private objects and database rows need coordinated erasure. No production malware scanner is integrated. |
| Backups and snapshots | Database and Storage backups, provider snapshots and recovery archives | Expire from documented backup generations. Reapply deletion tombstones after restore before serving users | Current local recovery archives are protected. Production backup provider/policy and restore rehearsal are not selected. |

## Request workflow implemented in source

Migration `20261231000000_account_privacy_requests.sql` adds a private request ledger and append-only status events. Authenticated users can submit `data_access` or `account_deletion` requests after a signed Supabase JWT shows a supported authentication factor within 15 minutes. The owner can view only their own request rows and cancel requests before any destructive executor exists. Administrators can see a minimal review queue and decline with a fixed reason code. A request is idempotent while active.

The request service does not delete Auth identities, profile rows, Storage objects, referrals, ledger entries, notifications or audit records. No account-access restriction is applied. This is deliberate because no approved destructive process exists. There is no data export, deletion completion worker, retry executor, tombstone, completion notification, legal hold workflow or backup purge. The interface states these limitations. The migration and its 34-assertion rollback-only test are authored but have not been applied or executed.

## Required erasure design before public launch

1. Approve controller/operator identity, request verification, response timing and legal basis/exception policy with qualified counsel.
2. Export a fresh schema catalog and map every FK, `ON DELETE` action, trigger, Storage path, provider copy and generated artifact. Do not rely on this source inventory alone.
3. Define cancellation cutoff, re-authentication, authorized reviewer separation, appeal/fraud/legal holds and per-request evidence.
4. Create a non-destructive dry-run planner that shows dependency counts by category without values, then a separately authorized executor with durable idempotency keys and step checkpoints.
5. Delete private Storage through the Storage API, verify object absence, and only then clear matching references. Use bounded retries and alert on stuck records.
6. Preserve shared organisation/opportunity/report records only after a reviewer-approved anonymization design. Maintain referral and points integrity with compensating records rather than history mutation.
7. Revoke active sessions and credentials only at the approved processing boundary. Avoid locking an account while its request is merely under review.
8. Apply backup tombstones and provider-retention policy. Restore drills must reapply erasure records before restored service is reachable.
9. Test account erasure with synthetic linked accounts, shared organisations, reports, referrals, ledger history, certificates, profile photos, evidence, notification rows, retries, worker crashes and replay.
10. Verify the user receives status updates and completion confirmation only after every required deletion/retention step is verified.

## Official requirements review

Google Play currently requires an in-app path and a web resource for account and associated-data deletion requests when accounts can be created. Apple requires in-app initiation, deletion of the account and associated data unless legally required to retain it, a direct website link if the web completes the workflow, and clear timing/status communication. The current UI is a request-intake queue only, so it is not store-compliant completion and must not be declared compliant.

- [Google Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)
- [Apple account deletion guidance, App Review 5.1.1(v)](https://developer.apple.com/go/?id=ar-ad-support)

# Zevunio verification policy

**Status:** Provisional local-development policy. The web upload routes are explicitly local-only. Do not collect real student or organisation evidence until privacy/legal review and operational controls approve collection.

## States and platform access

| State | Meaning | Student opportunity access |
| --- | --- | --- |
| `not_submitted` | No active application. | Denied; onboarding and own status remain available. |
| `pending_review` | A synthetic local image was submitted for manual review. | Denied. |
| `approved` | A current reviewer approved affiliation and set an expiry. | Allowed only while approval is unexpired, adult-pilot acknowledgement is current and no academic reverification is pending. |
| `rejected` | A reviewer declined the application with a coarse reason code. | Denied; a corrected request may be resubmitted. |
| `expired` | Approval or an unreviewed application expired. | Denied until re-review. A pending request whose evidence reaches its 30-day limit becomes `expired` when cleanup confirms deletion. |
| `revoked` | A reviewer withdrew approval. | Denied immediately from live database state. |

Review is manual. The database stores status, timestamps, reviewer ID, expiry, an opaque object key and a fixed reason code. It does not store raw college ID numbers. Ordinary browser reads cannot select document paths.

The institution directory is a reference source only. A canonical record, AISHE code, alias or Wikidata listing does not confirm that the student attends the institution or that an authority recognises it. Students may instead enter a custom institution claim during onboarding. That claim stays on the unverified student profile and is reviewed with the submitted evidence. An authorised reviewer must associate the student with an existing active record or create a sourced reference record as part of the approval decision. Real evidence intake remains disabled outside local development.

## Submission and review

- In local development only, students may submit a generated/test JPEG, PNG or WebP image up to 5 MiB. The server decodes it with `sharp`, enforces a 20-million-pixel and 10,000-pixel-per-axis ceiling, rejects multi-frame files, applies orientation, and re-encodes to JPEG without source metadata.
- Organisation evidence follows the same local-only boundary and file checks. Only current organisation owners/admins may submit evidence for their own application.
- The UI previews the selected image locally. Server routes recheck the live Auth identity and current profile, role or organisation membership before accepting a file. The private Storage buckets have no end-user read/write policies; direct Storage REST calls cannot bypass validation.
- A current moderator or administrator views evidence through an authenticated, no-store application response. Reviewer permission and current database visibility are checked on every request. No public or signed URL is issued. Student decisions lock the application row, require reviewer confirmation of institution and academic details, and require canonical association or an official source before creating a record from a custom institution claim. Decisions record a fixed reason code and create redacted audit events.
- Students may see their own status and safe rejection guidance. They cannot assign a reviewer, approve themselves, change expiry, or write reviewer-approved academic snapshots. Changes to approved academic claims immediately gate protected discovery until re-verification.
- The student verification status page shows the current review state and safe student-facing reason codes. Pending applications expose submission, email, onboarding and evidence state, a manual refresh action and a 30-second refresh only while the browser tab is visible. Polling stops after a decision. The endpoint uses the signed-in user's current database rows and `private, no-store` responses.
- Approval, rejection, expiry and revocation create redacted in-app notifications through trusted database status transitions. A unique event key prevents duplicate notices on retries. Internal reviewer notes and identity-document details are not included.
- No Aadhaar cards or raw identity numbers are requested. Use only generated fixtures in local work and tests.
- Institution claims may describe a school or junior college for higher-secondary students. The provisional adult-only pilot acknowledgement remains required. Class 11/12 selection is not proof of age and does not enable real under-18 accounts.

## Retention defaults and worker

The provisional defaults are configurable in the private `verification_retention_policy` table through a service-role-only RPC:

- Delete a document within **7 days** after final review.
- Expire and delete unreviewed evidence after **30 days**.
- Re-verify annually or when affiliation expires, whichever comes first.

The new `private.verification_document_cleanup` queue contains only the verification kind, subject UUID, bucket, opaque object key, due time, retry state and short lease metadata. It is not exposed through the Data API and ordinary API roles have no table privileges. Triggers enqueue current documents at their deadline and old document paths immediately when replaced or removed. Upload reservations record the intended object path; the maintenance scheduler queues abandoned reservations after ten minutes.

The local maintenance worker calls `public.expire_verifications()`, schedules stale upload reservations, claims due work with `FOR UPDATE SKIP LOCKED` and a ten-minute lease, calls the Supabase Storage `remove()` API, lists the object again, and only then completes the queue job and clears matching metadata. A confirmed deleted pending application is moved to `expired`. Failures store a fixed error category and use exponential retry backoff capped at 24 hours. Expired leases are reclaimable, making a crash after Storage deletion idempotent. Review/cleanup use the same row-lock ordering and a live queue check to avoid deleting evidence during a decision.

Run `npm run db:maintenance` for one local cycle or `npm run db:maintenance:watch` for a local polling loop. These commands reject non-loopback Supabase URLs. No hosted schedule is configured. Production needs a supervised scheduler, alerting, deletion retries, operational access controls and a backup/versioning deletion plan.

## Privacy, age and retention review

These retention periods are provisional operational defaults, not legal conclusions. Before collecting real evidence, qualified India-specific counsel/privacy reviewers must approve necessity, notice and consent, lawful basis, appeals, alternative evidence, reviewer training, access audits, region/residency, data-subject rights, deletion deadlines, backups, incident response and vendor retention. Decide whether any backup or Storage versioning behavior preserves deleted content. Document deletion retries and support escalation.

The schema stores no date of birth. The local adult-only pilot checkbox stores only a version and timestamp and gates protected student access. Class 11 and Class 12 are supported as academic categories using synthetic local fixtures, but do not indicate whether a person is a minor. Under-18 eligibility, age assurance, age-appropriate notices, consent or guardian requirements, safety controls and escalation remain unresolved; the checkbox is not production policy.

## Validation status

Local migration, pgTAP, REST/Storage and synthetic retention integration results are maintained in [TESTING.md](TESTING.md). Production intake, scanning, production email, rate limiting, hosted scheduling, backup deletion behavior and legal/privacy approval remain open.

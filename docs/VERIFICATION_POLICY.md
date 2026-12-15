# Zevunio verification policy

**Status:** Provisional development policy. Requires privacy/legal and operational review before production.

## Student states and process

| State | Meaning | Platform access |
| --- | --- | --- |
| `not_submitted` | No current request. | Onboarding and own profile/status only. No opportunity feed. |
| `pending_review` | Document uploaded and awaiting manual review. | Onboarding and own status only. No opportunity feed. |
| `approved` | A reviewer approved affiliation and set an expiry. | Opportunity discovery while `expires_at` is in the future. |
| `rejected` | Reviewer declined the request with a coarse reason code. | No protected opportunity access. A corrected resubmission may be made. |
| `expired` | Approval period ended. | No protected opportunity access until re-verification is approved. |
| `revoked` | Approval was withdrawn by a reviewer. | Access stops immediately. |

Initial review is manual. The database stores status, timestamps, reviewer ID, expiry, an object key and a short reason code. It does not store raw ID numbers. Browser-visible SELECT grants deliberately exclude document paths.

## Provisional retention defaults

- Delete an ID document within seven days after final review.
- Delete unreviewed documents after 30 days.
- Require annual re-verification or re-verification when the reported college affiliation expires, whichever comes first.
- An approval must have an explicit future expiry. The database calculates access from that timestamp immediately. A periodic job may update the displayed state to `expired`, but access does not depend on that job.
- Approval copies claimed college, branch, academic year and graduation year into protected `verified_*` student-profile fields. Changes to claimed fields after review do not change opportunity eligibility until re-verification is reviewed.
- After final review, the row holds `retention_delete_at` for the proposed seven-day deletion window. Pending rows use 30 days. An unimplemented worker must delete the object through the Storage API, retry failed deletions, then clear `document_path` and record completion without copying the document into logs.

These are provisional operational defaults, not legal conclusions. Confirm necessity, notice/consent, appeals, evidence alternatives, reviewer training, access audits, lawful basis, data-subject rights, retention by jurisdiction and deletion from backups before real student documents are collected.

## Under-18 users

The current foundation does not store date of birth and cannot reliably determine whether an account belongs to a minor. Under-18 eligibility is a production privacy and safety decision. Before launch, decide whether minors may register, obtain qualified India-specific privacy/legal review of age-appropriate notice and consent or guardian requirements, and define moderation, contact, safety and escalation safeguards. Do not infer that college enrolment alone resolves age or consent requirements.

## Review safeguards

- Students can submit a request and read their own status metadata. They cannot set approval, reviewer, expiry or role fields.
- Only a current `moderator` or `administrator` database role can call the review/revocation functions. Roles are never assigned from browser metadata or public signup.
- The review functions lock the pending row, validate its state and record reviewer and decision timestamps. Decisions are logged without document contents.
- Organisation verification follows the same manual-review and expiry model. Organiser permissions are scoped to an organisation and approval of one organisation does not approve another.
- Use fictional fixtures only. No real student or organisation evidence belongs in development, tests or seed data.

## Validation status

Manual-review state transitions and trusted academic snapshots are enforced in the local migration. The disposable local database reset passed and the pgTAP suite passed 45/45 assertions. The document cleanup worker, deletion retries, scheduled expiry invocation and reviewer signed-link service remain unimplemented. The proposed seven-day and 30-day retention defaults need privacy review before production.

## Phase 3 status

Phase 3A implements account registration, email confirmation, login, recovery, logout and a protected status shell. It does not collect ID documents, submit onboarding records, expose a review queue or issue reviewer links. Real document intake remains disabled until the upload gate, reviewer process, retention worker, deletion retries, privacy review and under-18 policy are ready.

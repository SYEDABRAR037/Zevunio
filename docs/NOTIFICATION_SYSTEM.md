# Notification system

## Source of truth and event flow

The existing `public.notifications` table remains the in-app inbox. Its user-scoped RLS policies and narrow update grants control reading and archiving. Security, verification and moderation decision notifications continue to be written by trusted database operations.

Phase 7 adds a private delivery outbox and private publication-alert cursor events. Trusted triggers schedule saved opportunity reminders, record approved material updates, create bounded fan-out events after publication, and add generic reviewer queue notifications. The operations migration adds current-member organisation verification and permission notices, invitation-acceptance notices, generic escalated-case alerts, and administrator notices when a delivery job exhausts retries. Browser code cannot insert notification rows, read queue rows, or invoke worker RPCs.

New alerts are preference signals. They are generated only after the publication state is current, and each candidate is checked against the current profile, verification, account restriction and reviewer-approved academic snapshot. Interests, skills and type preferences affect matching only. Custom eligibility remains something the student must assess when the listing says so.

## Inbox

- Route: `/notifications`.
- The protected header renders an unread count and a keyboard-operable native disclosure preview.
- The full page supports all/unread and kind filters, 20-row server-side pagination, individual read, mark-all-read and archive.
- Notification destinations are constrained to safe absolute internal paths. Current route authorization still applies when a link is opened.
- The inbox renders stored content only; it never claims a bookmark is event registration.
- A database/API failure is surfaced as an error state, not as an empty inbox.

## Event and recipient coverage

Student verification decisions, existing submission/moderation outcomes, approved saved-listing material changes, deadline/event reminders and newly approved opportunity alerts use the shared inbox. Review-queue signals are generic and only go to administrators, assigned verification reviewers for the verification queue, or platform moderators/administrators for content review queues. Organisation verification decisions go only to current organisation owners/admins; membership changes go only to the affected member; invitation acceptance goes to the current inviter. Escalated/high-priority cases go to current administrators and the assigned moderator. Permanent delivery failure notices go to current administrators. Notification targets re-enter existing route authorization checks.

The local email worker supports opted-in student reminders, opportunity alerts and non-empty digests; existing organisation invitations use local Mailpit. Other organiser and administrator event notices are in-app only in this phase. There is no production SMTP provider, web/native push delivery or notification analytics.

## Privacy and retention

Queue rows reference account and opportunity IDs and contain the minimum title/body/path needed for delivery. They do not contain verification images, raw identity information, reporter identities or internal notes. Notification and delivery-log retention is not automatically purged until an approved retention schedule and account-erasure workflow are defined. Backups may retain old records until their independent lifecycle ends.

## Local integration status

The five Phase 7 migrations are applied to the regular local database at `127.0.0.1:54322`; the migration ledger is at 50 with no pending migrations. Existing notification and preference rows were preserved by row-count comparison. Optional email and opportunity alerts remain off by default. The application and local Mailpit are available, but no delivery worker or scheduler was started against the shared database. Worker tests use the isolated synthetic QA project only. Local operation is not production email or reminder delivery.

## Phase 8.2 — Organiser review communications

Migrations `20261228010000` through `20261228070000` extend the existing private outbox and inbox. Trusted opportunity/revision transitions create reviewer alerts and organiser receipts, while committed moderation-history decisions create organiser approval, requested-change, rejection, revision and reviewer-confirmation notices. Draft saves do not alert reviewers. Email and WhatsApp enqueue only for individually opted-in, currently authorized contacts. Notification state remains independent of external delivery. The migrations are validated only in marker-protected disposable QA and remain unapplied to the shared local database. The 2807 migration prevents a legacy revision audit trigger from overwriting the detailed approval/rejection receipt and retains a distinct stale-revision notice. Synthetic Mailpit and no-network WhatsApp mock integration passed. Implementation and event details are in `ORGANISER_REVIEW_COMMUNICATIONS.md`; complete evidence and limitations are in `PHASE_8_2_QA_REPORT.md`.

# Moderation and trust operations

Phase 6 adds a restricted trust and safety workspace for current platform moderators and administrators. It is an operator tool, not an automated fraud or event-quality decision system.

## Implemented work surfaces

- `/admin` shows bounded operational counts and a short redacted activity list.
- `/admin/moderation` combines student submissions, organiser submissions and pending revisions. `/admin/moderation/[id]` shows listing details, duplicate candidates, risk indicators and available review actions.
- `/admin/reports` supports report search, status and priority filtering, assignment, triage, and creating a linked investigation case.
- `/admin/cases/[id]` supports assignment/reassignment/release with eligible reviewer options and assignment history.
- `/admin/moderation/[id]` supports a side-by-side duplicate-candidate comparison and an explicit human decision history. Confirming a duplicate does not merge or delete either listing.
- `/admin/cases` and `/admin/cases/[id]` support case status, priority, reviewer assignment, resolution notes and private case notes.
- `/admin/organisations` and `/admin/organisations/[id]` show organisation verification, listing totals, reports and administrator-only restrictions.
- `/admin/appeals` and `/admin/audit` are administrator-only.
- `/account/restricted` shows active public reasons and lets affected students or authorised organisation owners submit an appeal.

Review decisions use current database role checks and row locks. The submission and revision RPCs reject self-review and review by a member of the submitting organisation. Queue results omit work assigned to the current reviewer when that reviewer is the author/member. Risk and duplicate signals are review aids only; no score automatically removes an opportunity or restricts an account.

## Opportunity status

The `opportunities.moderation_state` field is separate from the event lifecycle. `normal` is the default. `suspended` temporarily removes a published listing from discovery and eligible banner reads. `withdrawn` removes it from discovery and is terminal through this control. Restoration to `normal` requires the listing to remain published and its organisation approval to be current. Registration and event dates continue to be checked using database time.

Only a platform reviewer can change moderation state. A reviewer cannot act on a listing they authored or an organisation where they hold membership. Reports alone never suspend or withdraw a listing.

## Audit and limitations

Sensitive decisions are recorded in `moderation_decisions` and redacted `audit_logs` events. Direct application-role table writes are revoked. Reviewer controls use server-filtered reviewer options, and database functions recheck current permissions, restrictions and conflicts. The audit stream is not cryptographically immutable: database owners and infrastructure administrators remain a trust boundary. Duplicate outcomes remain human judgements and never merge or delete listings. Moderation outcomes and report decisions do not constitute legal findings.

Phase 6.1 migrations `20261218020000_report_management_and_duplicate_reviews.sql` and `20261218030000_verification_reviewer_capability_and_appeal_context.sql` add report filtering/assignment history, private duplicate-review decisions, and an explicit verification-reviewer capability. Only an administrator may grant or revoke this capability to a current moderator; it does not grant verification access to all moderators. Verification reviewers do not receive extra account-restriction authority.

The guidelines and operating rules in this document remain drafts, not legal or policy approval. Review retention, reviewer training, escalation coverage, incident response, appeal service levels and production monitoring remain launch requirements. Automated checks and screenshots are recorded in `PHASE_6_QA_REPORT.md`.

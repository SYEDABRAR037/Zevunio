# Report management

## Reviewer workspace

`/admin/reports` is available to current platform content moderators and administrators. It supports URL-persisted search, reason/category, triage status, priority, assignee or unassigned, India-local date bounds, stable priority/newest/oldest sorting and bounded pagination. The page shows the total matching count and explicit loading, empty and error states.

The `public.admin_report_queue` RPC performs filtering and pagination in PostgreSQL and returns only the reviewer projection. Search is bounded to 120 characters and page size to 100 (the UI requests 25). Date filters are interpreted in `Asia/Kolkata`. Reporter IDs, emails and private reviewer notes are omitted from queue responses. Reviewers see report details through current role-checked operations; organisation users do not get access to the reporting identity.

Reviewer options come from `public.admin_content_reviewers` and report-specific `public.admin_report_reviewer_options`. They include active platform role, display name and bounded open workload. Report-specific options exclude a reviewer who belongs to the reported organisation. The UI filter is convenience only: `triage_report` rechecks current role, restriction and conflict state under a row lock.

## Decisions and history

`public.triage_report` updates status, priority, assignment and student-visible response in one transaction. It writes a redacted `audit_logs` event and an append-only `moderation_decisions` row, including assignment changes but no private identity evidence. A reviewer can clear an assignment by selecting **Unassigned**. Reporter notifications for resolved/dismissed outcomes use a stable deduplication key. The server action validates its same-origin `/admin/reports` return path and preserves the currently selected filters, sort and page after a triage update; it cannot redirect to an external destination.

Reports are never deleted or hidden merely because they were submitted. Report outcomes are human decisions and do not automatically suspend a listing. The underlying report row remains protected by RLS and column grants; direct writes remain revoked.

## Validation and limitations

Filter and assignment behavior is covered by rollback-only pgTAP tests, REST authorization tests, and isolated Playwright flows. Test results and evidence are recorded in [PHASE_6_QA_REPORT.md](PHASE_6_QA_REPORT.md). Report retention periods, reviewer coverage, escalation service levels, incident response and approved public reporting policy remain production decisions.

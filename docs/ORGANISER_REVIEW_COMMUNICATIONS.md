# Organiser review communications

Phase 8.2 extends the existing private `notification_jobs` outbox and `public.notifications` inbox. It does not create a second public notification system. The implementation is local and synthetic only. Production email and WhatsApp delivery are disabled.

## Event matrix

| Committed event | Platform reviewer inbox | Organisation inbox | Optional email / WhatsApp |
| --- | --- | --- | --- |
| Organisation opportunity moves from draft to pending review | Current unrestricted moderators and administrators receive an event-specific queue alert | Current submitter receives a submission receipt | Current reviewer and organisation contacts who opted in, with verified destinations |
| Resubmission after moderation history | Reviewers receive a resubmission alert | Current submitter receives a new receipt | Same opt-in and verification checks |
| Published event revision is inserted as pending | Reviewers receive a revision alert | Current proposer receives a receipt. The currently published version stays active | Same opt-in and verification checks |
| Reviewer approves a submission | Reviewer receives an in-app decision confirmation | Submitter receives approval and publication status | Organisation contacts who opted in |
| Reviewer requests changes | Reviewer receives an in-app decision confirmation | Submitter receives correction instructions and can submit a new listing version using existing draft/resubmission rules | Organisation contacts who opted in |
| Reviewer rejects a submission or revision | Reviewer receives an in-app decision confirmation | Submitter receives the organiser-visible reason. A rejected revision does not replace the published version | Organisation contacts who opted in |
| Published event changes to cancelled | Reviewers receive an informational cancellation alert. Cancellation is not a moderation request in the current product model | Current submitting publisher receives confirmation | Current contacts who opted in |

Draft saves do not enqueue review alerts. Event and moderation changes are authorized by the existing database workflow. Notifications are inserted in the same transaction as the state transition. A failed external delivery cannot roll back a valid decision.

## Decisions and history

The new reviewer RPCs accept `approve`, `request_changes` and `reject`. Requested changes and rejection require at least eight characters of organiser-visible feedback and are limited to 2,000 characters. No internal-note field is accepted by these functions. That prevents confidential reviewer notes from entering organiser messages.

An initial-listing approval publishes through the existing publication guard. Request changes and rejection keep the listing unpublished and leave it in the existing rejected/editable path. A published revision is applied only after the exact revision and base update timestamp pass the existing row-lock and stale-version checks. Requesting changes or rejecting a revision preserves the last published event content.

`opportunity_moderation_history.decision` records `changes_requested` distinctly. `opportunity_revisions.decision_kind` preserves the distinction while the existing `status` remains compatible with the editing workflow. The older boolean RPC signatures delegate to the stricter text-decision procedures.

## Destinations and settings

The account settings RPC only operates on the caller's own row. The table is in the non-exposed `private` schema, has RLS enabled, and grants no direct table access to API roles.

- Email delivery uses the current Auth email only while `email_confirmed_at` is present. The UI and history expose only a masked address.
- Reviewers can enable their own administrator alerts. Organisation owners, admins, publishers and editors can enable their own organisation updates. Other members are not automatically contacted.
- The user may enter or remove their own phone destination in E.164 format. Enabling WhatsApp requires independent verification and explicit transactional consent. The current UI cannot self-verify a number. No phone directory is exposed.
- Changing a destination or withdrawing consent cancels pending/leased WhatsApp jobs. The worker rechecks current role, membership, restrictions, destination verification and consent when it claims each job.
- Essential in-app review notices are generated independently of email/WhatsApp settings.
- Optional daily pending-review summaries use India time and only queue a non-empty summary. They are not sent through WhatsApp.

The QA worker refuses review email recipients outside the synthetic `@example.invalid` domain. The new WhatsApp mock is selected per QA worker command and never performs a network request. The production adapter shape always reports configuration required. It does not send.

## Email templates

Every email has a plain-text and accessible HTML alternative, escaped untrusted content, a bounded subject, and a same-origin internal destination. Links do not include credentials, session state or signed storage links.

| Template | Subject |
| --- | --- |
| New event to reviewers | `New event awaiting approval — [Event title]` |
| Submission receipt | `We received your event submission — [Event title]` |
| Approval | `Your Zevunio event has been approved — [Event title]` |
| Changes requested | `Action required: update your event submission — [Event title]` |
| Rejection | `Update on your Zevunio event submission — [Event title]` |
| Resubmission to reviewers | `Updated event awaiting review — [Event title]` |

Decision titles are generated from the committed moderation event. Truncation is applied at the outbox boundary to fit the existing title/body checks. Private evidence, review documents, internal notes, full provider payloads and direct contact values are never included.

## WhatsApp architecture and templates

The worker uses a provider interface with three modes. `disabled` is the default. `mock` is accepted only after the isolated QA marker has been validated and only makes an in-memory fake delivery result. `meta_cloud` currently returns configuration required without making an API request.

The proposed template identifiers and default language are:

- `admin_new_submission` / `en`
- `organiser_submission_received` / `en`
- `organiser_approved` / `en`
- `organiser_changes_requested` / `en`
- `organiser_rejected` / `en`
- `admin_resubmission` / `en`
- `admin_revision` / `en`
- `organiser_cancellation` and `admin_cancellation` / `en`

These are application identifiers only. No template has been submitted to or approved by Meta. A future production integration must separately validate the current WhatsApp Business Platform terms, template category/content, consent, rate limits, recipient opt-out and data-processing obligations. Meta's Cloud API overview describes the official platform and template-message interface at [WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview). Template definitions are managed through the official [WhatsApp Business Account message templates API](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/).

The disabled webhook route supports GET verification only when explicitly enabled and configured, and validates POST signatures against the raw body using `X-Hub-Signature-256` and HMAC-SHA-256. It caps request size, stores only a hashed event key/provider message ID/status/time, and handles duplicate status events idempotently. Meta recommends validating webhook signatures in its [webhook setup documentation](https://developers.facebook.com/docs/graph-api/webhooks/getting-started). Webhook activation, HTTPS domain ownership, Meta app credentials and production monitoring remain unconfigured.

## Queue states, retries and history

Review jobs use the existing private outbox with an internal `review_email` lane so the student-discovery email claim function cannot mistake an administrator/organiser message for a student-eligible opportunity alert. The administrator UI displays this lane as `email`.

- `pending` jobs are due for a service-only claim.
- `processing` jobs have a short lease and recover after lease expiry.
- `accepted` means the provider acknowledged a WhatsApp request, not that it reached a device. Only a later signed provider status changes it to delivered/read/failed.
- `delivered` means the local Mailpit sink accepted the SMTP message or an authorized provider webhook confirmed delivery. It is not evidence of a human opening the email.
- Transient failures retry with bounded exponential backoff and at most six attempts. Permanent failure is visible to administrators with a safe error code.
- Manual retry is administrator-only, row-locked and audited. Current recipient authorization and preferences are rechecked when the worker claims the retried job.
- Resolved pending reviewer alerts are suppressed after a later moderation decision. Already accepted messages cannot be recalled.
- Stable event/user/channel keys prevent repeated requests from creating duplicate outbox jobs. External providers can still deliver ambiguously after a connection failure, so exactly-once external delivery is not claimed.

Delivery history is administrator-only, limited to the latest 100 rows, and masks recipient addresses. It does not show full payloads or secrets.

## Local QA

1. Verify the independent marker with `scripts/qa-isolated-env.mjs` through `npm run qa:isolated:start`. This starts/synchronizes only `ZevunioPhase41QA` on API/database/app/Mailpit ports 56321/56322/3300/56324. It does not reset the database.
2. The feature uses `20261228010000_organiser_review_communications.sql` plus `20261228020000_review_summary_uuid_aggregate_fix.sql`. Apply pending migrations to that QA project only after its marker and migration status confirm port 56322. Never run this against 54322.
3. Start the isolated web app from `.qa/phase-4.1-isolated/project` on port 3300. Use only synthetic test users.
4. For Mailpit and mock delivery, run the worker from the isolated project with `ZEVUNIO_QA_WHATSAPP_PROVIDER=mock npm run notification:worker:once`. The worker still refuses a non-marker project and only accepts synthetic email addresses.
5. Check local Mailpit at `http://127.0.0.1:56324` and the administrator delivery history. Do not include account credentials, email links, addresses or provider tokens in QA reports.

The current implementation adds two forward-only migrations: `20261228010000_organiser_review_communications.sql` and `20261228020000_review_summary_uuid_aggregate_fix.sql`. The latter corrects the unsupported PostgreSQL `min(uuid)` aggregate found during QA lint. Neither migration is authorized for the shared local database at API/database ports 54321/54322. Before any separate integration, capture a new encrypted recovery snapshot, review the migration target/ledger, and validate the backup/restore path.

## Phase 8.2 validation snapshot

On 2026-12-28, the independent QA stack applied both migrations without reset. Database lint passed, and the complete SQL suite passed 475/475 assertions across seven files. Existing REST/Storage security checks passed 46/46. Four source-level tests passed for email rendering/security, the isolated mock, and webhook signature validation. A focused synthetic workflow passed five checks covering an administrator in-app record, a single Mailpit delivery and persisted outbox state, student denial for private communication preferences, and full-email masking. It used the review-only worker so unrelated student notification jobs were not processed.

Application route smoke testing and the webpack production build remain incomplete. The QA port-3300 process serving the old build was stopped after it returned stale 404s for the new routes. Updated `next dev` and `next build --webpack` attempts entered startup/compile but remained idle without completion or actionable errors. The focused ESLint invocations also did not finish within the bounded window. Do not treat these as passes. No full Playwright suite was run. Real WhatsApp delivery, phone-number verification, production email, and Meta webhook activation remain disabled.

## Production activation requirements

- Separate owner authorization for SMTP and WhatsApp activation.
- Approved privacy notice, data processing/retention and account-erasure policy for contact details and notification records.
- Independent email and phone verification flows, destination ownership controls, consent records, revocation handling and suppression lists.
- Approved Meta Business/WhatsApp Business accounts, provider credentials in server-only secret management, approved transactional templates and provider callback configuration.
- HTTPS webhook endpoint, signature secret rotation, replay/duplicate monitoring, rate limits and operational alerts.
- Production-grade mail transport, domain authentication, bounce/complaint handling, worker scheduling, secret rotation, support procedures and delivery monitoring.
- Security review of worker retry/ambiguous-delivery behavior and operational backup/deletion requirements.

# Local notification worker

## Safety boundary

The worker is local QA-only for Phase 7. It loads service credentials from the ignored `.qa/phase-4.1-isolated/project/.env.local`, verifies the independent `ZevunioPhase41QA` marker and fixed API/app/database ports, and rejects all other targets. It refuses any email recipient that is not under `example.invalid`. It never reads or processes the shared queue on port 54322. The service secret stays in the Node process and is not logged.

## Commands

From the repository root, after the isolated project is prepared and its Mailpit SMTP port 56325 is running:

```sh
npm run notification:worker:status
npm run notification:worker:once
npm run notification:worker:watch
```

Stop watch mode with Ctrl+C. A single cycle runs due in-app delivery, bounded publication fan-out, due digest scheduling, and up to 25 leased email jobs. The default watch interval is 60 seconds (configurable from 15 to 3600 seconds). After six failed email attempts, a redacted in-app operational alert is created for current administrators. Use `npm run qa:isolated:prepare` only for the disposable marked QA project when a clean synthetic environment is required.

The regular shared development project is not an automatic target. Manual running against it is deliberately refused. Do not enable a worker there without explicit environment-specific approval and recipient safeguards.

After the 2026-12-23 local schema integration, this restriction still applies: the local app and Supabase API can run while the shared notification queue remains unprocessed. No worker was started against the owner's database. Run worker tests only through the marker-verified isolated QA scripts and synthetic `.invalid` mail recipients. There is no hosted scheduler or production SMTP configuration.

## Queue behavior

Email claims use row locks with `SKIP LOCKED`, an opaque lease token and a two-minute lease. Expired leases are returned to pending. Failures retry at 30 seconds with exponential backoff capped at one hour; the sixth failed attempt becomes visible as permanently failed in worker status. In-app notifications are inserted idempotently with unique deduplication keys.

Local QA email transport uses plain SMTP to Mailpit and refuses recipients outside `example.invalid`. The Brevo adapter is server-only and disabled unless both the Brevo flag and a separate external-delivery approval flag are true. Provider acceptance is recorded as `accepted`, never as recipient delivery. A later authenticated callback may mark a message delivered or failed. Acceptance followed by process failure before database completion is ambiguous; a retry can create a duplicate. This is at-least-once best effort, not exactly-once delivery. Message bodies, provider payloads and secrets are not printed to worker logs.

Personalized publication alerts use a cursor and process at most 100 matching candidate accounts per event per call; the worker processes at most ten events each cycle. The candidate operation rechecks current profile/verification/restriction and reviewer-approved academic eligibility. Digests are non-empty, bounded to five current eligible listings, scheduled at 8:00 in the selected timezone (weekly on Monday), and deduplicated by recipient/date. There is no backfill after the user's local 8:00 hour is missed. Organisation, reviewer and administrator lifecycle notices are trusted in-app events; they do not disclose verification evidence, reporter identity, invitation tokens or confidential case text.

## Production work still required

A hosted scheduler, monitoring/alerting, dead-letter review, production SMTP, deliverability and unsubscribe compliance, push delivery, service-key rotation, rate controls and an operational incident runbook require separate production design. No hosted jobs or paid services are configured.

## Phase 8.2 review outbox lanes

The worker now has separate service-only claim paths for the private review_email, WhatsApp mock and Telegram lanes. The Telegram Bot API adapter is plain-text only, rate-limit aware and disabled by default. Linking hashes a random one-time token, restricts updates to private chats and requires the account holder to confirm the connection in Zevunio. The webhook uses a configured secret-token header and deduplicates update IDs. It does not claim read receipts. The WhatsApp mock requires the QA marker and performs no network calls. Manual WhatsApp review actions only prepare an official click-to-chat link for a currently authorised, independently verified and consented organisation owner/admin contact. Zevunio does not send or mark that message delivered. See `NOTIFICATION_PROVIDER_CONFIGURATION.md`, `ORGANISER_REVIEW_COMMUNICATIONS.md` and `PHASE_8_2_QA_REPORT.md`.

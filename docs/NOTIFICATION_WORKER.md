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

Email transport uses plain SMTP to local Mailpit only. Mailpit acceptance followed by process failure before the database completion call has an ambiguous result; a retry may produce a duplicate message. This is at-least-once best effort, not exactly-once delivery. SMTP message bodies are not printed to worker logs.

Personalized publication alerts use a cursor and process at most 100 matching candidate accounts per event per call; the worker processes at most ten events each cycle. The candidate operation rechecks current profile/verification/restriction and reviewer-approved academic eligibility. Digests are non-empty, bounded to five current eligible listings, scheduled at 8:00 in the selected timezone (weekly on Monday), and deduplicated by recipient/date. There is no backfill after the user's local 8:00 hour is missed. Organisation, reviewer and administrator lifecycle notices are trusted in-app events; they do not disclose verification evidence, reporter identity, invitation tokens or confidential case text.

## Production work still required

A hosted scheduler, monitoring/alerting, dead-letter review, production SMTP, deliverability and unsubscribe compliance, push delivery, service-key rotation, rate controls and an operational incident runbook require separate production design. No hosted jobs or paid services are configured.

## Phase 8.2 review outbox lanes

The worker now has separate service-only claim paths for the private review_email and whatsapp lanes. The review email path is restricted to confirmed synthetic example.invalid recipients in the marker-verified QA environment and writes multipart plain-text/HTML messages to local Mailpit. Review email configuration errors fail permanently, while transport failures receive bounded backoff. The WhatsApp mock requires the QA marker and performs no network calls. The Meta-compatible provider mode remains disabled and returns configuration-required. Provider acceptance is distinct from confirmed delivery. See `ORGANISER_REVIEW_COMMUNICATIONS.md` for local setup and `PHASE_8_2_QA_REPORT.md` for executed checks and blocked application validation.

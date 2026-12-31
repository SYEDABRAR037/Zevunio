# Notification provider configuration

This guide describes future operational configuration for the Phase 8.2C adapters. No Brevo account, Telegram bot, production webhook, scheduled worker or external delivery credential is configured by this repository change. All external-provider flags in `.env.example` default to `false`.

## Current safety boundary

- The notification worker currently accepts only the independently marker-verified synthetic `ZevunioPhase41QA` project. It rejects the shared local database and every non-loopback target.
- Mailpit is the only email endpoint used in isolated QA. The worker and provider adapter restrict recipients to confirmed `example.invalid` accounts.
- The deterministic Telegram mock performs no network request. The real Telegram Bot API adapter is present but disabled.
- WhatsApp is manual-only. Zevunio prepares a `https://wa.me/` link for an eligible verified and consented organisation owner/admin contact. An administrator must review it and press Send in WhatsApp. Zevunio records preparation only.
- Do not add provider secrets to source control, `.env.example`, client bundles, Flutter configuration, screenshots or logs. Do not enable the QA marker in a deployed environment.

## Brevo transactional email

1. An authorised operator would create/configure a Brevo account outside this repository and verify the sender domain and sender identity. Sender-domain DNS authentication and any account-level compliance requirements must be completed before use.
2. Create a narrowly scoped server-side API credential for transactional email. Store it in an approved secret manager or server-only environment variable named `BREVO_API_KEY`. Never expose it to a browser, mobile client or public build variable.
3. Configure `BREVO_SENDER_EMAIL` and an optional safe `BREVO_SENDER_NAME`. The worker accepts only server-rendered Zevunio templates and current verified recipients from the existing queue.
4. Set `ZEVUNIO_BREVO_ENABLED=true` only after a separate owner activation decision. `ZEVUNIO_EXTERNAL_DELIVERY_APPROVED=true` is an additional independent guard. Both remain `false` by default. This guide does not authorize either flag.
5. The transactional send endpoint is `POST https://api.brevo.com/v3/smtp/email`. The adapter uses bounded server-side fetch, disables redirects, classifies transient failures, honours bounded `Retry-After` on HTTP 429, and records a provider message ID as `accepted`. Acceptance does not mean delivery.
6. Configure a Brevo transactional event webhook only after HTTPS deployment and callback operations are approved. In Brevo's webhook authentication setting, configure a bearer token. Store the same high-entropy token in `BREVO_WEBHOOK_BEARER_TOKEN`, with `ZEVUNIO_BREVO_WEBHOOK_ENABLED=true`. The callback route is `/api/webhooks/brevo`. It accepts only a bounded payload, bearer-authenticates before parsing, normalizes supported request/delivery/bounce states, and deduplicates events. Do not put callback URLs containing credentials into logs or tickets.
7. Review the actual account's current plan and API limits before choosing `ZEVUNIO_EMAIL_DAILY_LIMIT`. Defaults are a configurable 300 sends/day with 30 held as safety headroom. The application ledger is an estimate. It cannot reconcile Auth messages, other applications or provider-side sends, and therefore cannot guarantee remaining account quota. No automatic plan upgrade or credit purchase is implemented.
8. The worker prioritizes review messages, defers jobs after configured budget exhaustion until the next India-local day, and retries transient failures with bounded backoff. Provider acceptance followed by process failure before database persistence is ambiguous and can produce a duplicate on retry. Treat delivery as at-least-once, not exactly-once.

Official references: [Brevo transactional email](https://developers.brevo.com/docs/send-a-transactional-email), [API limits](https://developers.brevo.com/docs/api-limits), [secured webhooks](https://developers.brevo.com/docs/secured-webhooks) and [transactional webhooks](https://developers.brevo.com/docs/transactional-webhooks).

## Telegram Bot API

1. If separately approved, an operator would create a bot through BotFather and configure `TELEGRAM_BOT_USERNAME` and the server-only `TELEGRAM_BOT_TOKEN`. Do not commit a token or print it in deployment output.
2. Use the HTTPS webhook route `/api/webhooks/telegram`. Configure Telegram's webhook with a high-entropy secret token and store it server-side as `TELEGRAM_WEBHOOK_SECRET_TOKEN`. The route remains unavailable unless `ZEVUNIO_TELEGRAM_WEBHOOK_ENABLED=true`; linking UI also requires `ZEVUNIO_TELEGRAM_LINKING_ENABLED=true`.
3. Delivery separately requires `ZEVUNIO_TELEGRAM_SEND_ENABLED=true` and `ZEVUNIO_EXTERNAL_DELIVERY_APPROVED=true`. Those flags remain off by default. The worker sends plain text with previews disabled and keeps the bot token server-side.
4. A user starts linking from authenticated Zevunio settings. Zevunio generates a random short-lived one-time token, stores only its hash, and opens the bot using a Telegram deep link. The user must start the bot in a private chat and then confirm the pending chat in the same authenticated Zevunio account. The browser cannot submit a trusted chat ID.
5. Each update ID is deduplicated. Expired, replayed, malformed, group-chat and unauthenticated webhook requests do not connect an account. Current role/account restrictions, organisation membership, preference and opt-in are checked again when a message is claimed. A blocked/unavailable chat is disconnected and suppressed. The API acceptance is not a read receipt.
6. For local QA, use the no-network mock only after the isolated-environment guard verifies its marker. Never point the worker at the regular database and never contact a real Telegram user in tests.

Official references: [Telegram Bot API](https://core.telegram.org/bots/api), [deep linking](https://core.telegram.org/bots/features#deep-linking) and [Telegram FAQ](https://core.telegram.org/bots/faq).

## Manual WhatsApp

Only the existing administrator review flow may prepare a direct link. The server rechecks that the account is an administrator, the notification is organisation-scoped, and the destination belongs to a current organisation owner/admin who has an independently verified phone and explicitly consented to transactional WhatsApp updates. The UI masks the phone number and previews the fixed review message. The action opens an official `https://wa.me/` link. A human must inspect it and press Send in WhatsApp.

No WhatsApp message is automatically sent, and no click-to-chat preparation is represented as sent or delivered. Automatic WhatsApp Business API integration requires a later approved phase, verified consent/number collection, approved templates, provider credentials, webhook/status integration and privacy review. Unofficial personal-account automation is prohibited.

## Worker scheduling, monitoring and privacy

- The worker is local QA-only today. There is no production schedule or hosted worker.
- Any later scheduler must invoke bounded one-shot work, use server-only credentials, verify the deployment target, prevent overlapping leases, monitor dead-letter/retry counts and alert an operator without including message bodies, phone numbers, chat IDs or secrets.
- Provider webhooks require HTTPS, current secret management/rotation and monitoring for rejected or repeated callbacks. Callback bodies, auth headers, signed link tokens and generated Telegram deep links must not be logged.
- Transactional preferences are separate from marketing consent. Obtain privacy/legal review for notice, consent, retention, access requests, deletion, vendor processing, cross-border transfer and minors before live communications.
- Email and Telegram delivery remain best effort. Notification state should distinguish queued, accepted, provider-confirmed delivery, failure, retry and suppression. Manual WhatsApp has no provider delivery state.
- Rotate credentials after suspected exposure. Never copy local `.env.local`, QA credentials, database files, provider payloads or private notification history into a support ticket or repository.

## Local validation

Provider unit tests are run with:

```sh
npm run test:review-communications
```

Database-backed provider checks are allowed only in the marker-verified disposable QA environment. They must use synthetic accounts, Mailpit and no-network mocks. Do not use `npm run db:reset`, `npm run qa:isolated:prepare`, root `db:*` commands or a real provider for this validation. Read `AGENTS.md` and `PHASE_8_2_QA_REPORT.md` for the currently verified project marker and the most recent actual results.

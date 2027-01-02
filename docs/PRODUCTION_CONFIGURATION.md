# Production configuration preflight

`npm run production:config:check` is a stateless, fail-closed preflight for a future production environment. It prints variable names and safe validation messages only. It does not connect to Supabase, verify credentials, deploy, or enable a provider. A pass is necessary but not sufficient for production readiness.

The checker currently requires:

- `NODE_ENV=production`.
- HTTPS public application and Supabase origins with no loopback host or embedded credentials.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and server-only `SUPABASE_SECRET_KEY` references.
- Non-placeholder public and server key values. It does not attempt to authenticate with either key.
- `ZEVUNIO_AUTH_REDIRECT_ORIGINS` as a comma-separated HTTPS-origin allowlist that includes the app origin.
- Explicit operational attestations for private Storage policy, trusted proxy, authentication abuse controls, administrator MFA, direct-origin bypass prevention, log-redaction operation, monitoring and backup approval, and non-secret references to proxy, rate-limit and backup-encryption keys.
- The following flags explicitly set to `false`: Brevo, external delivery approval, Brevo webhook, Telegram linking/send/webhook, WhatsApp webhook, production media intake, malware scanning, media-policy approval, account-erasure execution/policy approval, personal-data export/scope approval, maintenance worker/policy, document-retention worker/policy, and Campus Ambassador applications/growth/recognition.

Example secret-manager references are placeholders only. Do not copy synthetic test values into production. The checker cannot verify Supabase Auth's dashboard redirect list, active storage policies, key scopes, TLS certificates, reverse-proxy header behavior, backup schedule, restore evidence, notification quota, or monitoring alert delivery. Those are human/automated deployment acceptance tasks and must fail the release gate until evidenced.

The initial configuration deliberately keeps external communication, identity media, malware scanning, export, erasure execution and Campus Ambassador gates disabled. The checker does not prove an ingress signature, MFA, policy approval, backup or monitoring service. There is no production provider or Supabase project configured by this change.

The production-shaped compose file includes an opt-in `maintenance-worker` profile. It is not started by default. To activate it later, the operator must use an approved protected runtime env file, receive explicit maintenance and document-retention policy approvals, configure the dedicated export-cleanup worker token only if export cleanup is approved, and validate the worker health path and alert delivery in staging. The worker intentionally does not execute account-erasure jobs. Enabling the profile while its paired gates are false fails closed.

## Run

```sh
npm run test:production-config
npm run production:config:check
```

The second command is expected to fail in development because no production configuration is supplied. It must not read or print `.env.local` automatically. Provide an explicitly managed environment in an authorized deployment system when approved.

# Production configuration preflight

`npm run production:config:check` is a stateless, fail-closed preflight for a future production environment. It prints variable names and safe validation messages only. It does not connect to Supabase, verify credentials, deploy, or enable a provider. A pass is necessary but not sufficient for production readiness.

The checker currently requires:

- `NODE_ENV=production`.
- HTTPS public application and Supabase origins with no loopback host or embedded credentials.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and server-only `SUPABASE_SECRET_KEY` references.
- Non-placeholder public and server key values. It does not attempt to authenticate with either key.
- `ZEVUNIO_AUTH_REDIRECT_ORIGINS` as a comma-separated HTTPS-origin allowlist that includes the app origin.
- Explicit operational attestations for private Storage policy, trusted proxy, monitoring, backup approval, and references to the proxy fingerprint and backup-encryption secrets.
- The following flags explicitly set to `false`: Brevo, external delivery approval, Brevo webhook, Telegram linking/send/webhook, WhatsApp webhook, production media intake, account-erasure execution, and Campus Ambassador applications/growth/recognition.

Example secret-manager references are placeholders only. Do not copy synthetic test values into production. The checker cannot verify Supabase Auth's dashboard redirect list, active storage policies, key scopes, TLS certificates, reverse-proxy header behavior, backup schedule, restore evidence, notification quota, or monitoring alert delivery. Those are human/automated deployment acceptance tasks and must fail the release gate until evidenced.

The initial configuration deliberately keeps external communication, identity media, erasure execution and Campus Ambassador gates disabled. There is no production provider or Supabase project configured by this change.

## Run

```sh
npm run test:production-config
npm run production:config:check
```

The second command is expected to fail in development because no production configuration is supplied. It must not read or print `.env.local` automatically. Provide an explicitly managed environment in an authorized deployment system when approved.

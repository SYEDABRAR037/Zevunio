# Production infrastructure and operations proposal

## Latest accepted hosted checkpoint — workflow #33

Workflow [#33](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53338124195) passed at `618bdfc19c2add3d4946607a90a4ba628eea1f2e`: 24/24 groups, 866/866 SQL assertions, 95/95 privacy assertions, 68/68 browser, 46/46 REST/Storage, 5/5 notifications, 78 migrations, and encrypted database plus Storage restore. This remains synthetic hosted acceptance, not production operations proof.

The source now includes `scripts/production-maintenance-worker.mjs` and an opt-in `maintenance-worker` compose profile. The worker requires explicit paired worker/policy gates and valid production-only HTTPS origins, refuses QA markers and loopback Supabase, performs bounded verification/quarantine cleanup through leased RPCs, and invokes export cleanup only when the existing privacy gate and worker token are present. It logs only cycle state and aggregate counts. The local health listener is bound to container loopback and is not published. `ZEVUNIO_MAINTENANCE_WORKER_ENABLED`, `ZEVUNIO_MAINTENANCE_POLICY_APPROVED`, document-retention gates, and privacy gates remain false. No worker was deployed or started. There is no external alert destination or accountable on-call operator; container health and redacted logs are the only implemented observation mechanisms in this source batch.

`requireAdministrator` and administrator server actions require a verified `aal2` claim when the administrator MFA enforcement variable is true. An administrator TOTP enrollment/step-up page is present. No hosted Auth factor setup, production AAL2 acceptance, database direct-RPC MFA enforcement, recovery process, or independent admin-access review was executed. A static attestation is not enough to enable this setting.

The existing verification upload path still checks ClamAV `VERSION` health and signature timestamp and fails closed, with synthetic protocol tests. The new maintenance process cleans expired quarantine objects but does not install, update, or operate ClamAV. No scanner daemon was contacted. Production scanner/media gates remain false.

The durable erasure runner remains unavailable. The new in-memory synthetic test demonstrates ordering and idempotent compensating ledger behavior only. It does not establish database/Auth/Storage end-to-end deletion or restoration replay. Do not represent it as account-erasure acceptance.

## Historical accepted hosted checkpoint — workflow #24

Workflow [#24](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53277494332) passed at `6e2520cd496e9f51da1d33d1b1b804d30c328a51`: 22/22 groups, 866/866 SQL assertions, 95/95 privacy lifecycle assertions, 68/68 browser, 46/46 REST/Storage, 5/5 notifications, DB lint, validation, strict typecheck, build and audit. This is synthetic hosted QA, not production operations acceptance.

After that run, guarded synthetic backup and restore commands were added. Artifact tests passed 9/9 and manifest tests 3/3. The code is designed to encrypt database, private Storage and tombstone artifacts, restore them in temporary QA resources, verify migration and private-bucket state, check Storage access, replay synthetic tombstones, then clean temporary resources. No live database/Storage rehearsal ran because local startup stopped at the IPv4-only default-binding guard. Production scheduler, alert destination, MFA enforcement and monitoring service remain unexercised. Keep operational and privacy gates disabled.

## Historical workflow #23 checkpoint — superseded by workflow #24

GitHub Actions workflow [#23](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53236007377) completed successfully on `feature/phase-9d-campus-ambassador` at commit `5964c96526d7d079afbe0c0b548756369d59de9a`. The run is independently verified through GitHub’s run and job APIs and sanitized logs. It passed **22/22 check groups**, **821/821 pgTAP assertions**, **68/68 Playwright tests**, **46/46 REST and Storage checks**, and **5/5 notification checks**. Database lint, migration inventory validation, strict TypeScript, production build, dependency audit, catalog metadata capture, retention, search, and academic catalog checks passed. The Phase 9E.1 privacy SQL file passed 50/50 assertions. No SQL assertions were failed or unexecuted.

The separately accepted hosted Android baseline remains workflow [#18](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53169564043), 7/7 scenarios at `66a173f3fc1f09f3166478681b333ac27836c060`. Workflow #23 did not replace or expand that native scope.

Workflow #23 validates only synthetic hosted QA at its exact commit. It does not establish production key custody, scheduled workers, complete account erasure, a deployed malware scanner, backup restoration, legal approval, or public-launch readiness. All production provider and privacy execution gates remain disabled. Historical checkpoints below are retained as history and are superseded by this section where their status differs.

Current source adds `20270102040000_phase_9e1_document_quarantine.sql` and `20270102050000_phase_9e1_erasure_quarantine_storage.sql` in addition to the erasure checkpoint corrections. Planned inventory is now 77 migrations, 15 SQL files and 866 assertions. The new migrations and Storage paths have not passed hosted database/Storage acceptance. The manual isolated Phase 9 workflow is the required validation path. Do not run it against preserved local/shared data.


Status: architecture preparation only. No provider, domain, production database, paid plan, worker or monitoring service was provisioned. Recheck all provider terms and prices at procurement time.

## Candidate architecture

- Next.js App Router website with server routes/actions in a managed Node-compatible environment, HTTPS custom domain, separated preview/staging/production environments, and server-only secret injection.
- Managed Supabase Postgres/Auth/Storage in an explicitly chosen region, private buckets, backups, point-in-time recovery decision, RLS and connection/compute monitoring.
- Separate supervised worker process for notification outbox and maintenance/retention jobs. Each worker uses narrow credentials, lease/idempotency support and a production scheduler. Do not run jobs as a web-request side effect.
- Schema deployment as reviewed forward migrations with checksums and an expand/contract plan. Backup before migrations, synthetic staging rehearsal, post-deployment health checks and a forward repair plan. Destructive down-migrations are not a rollback strategy.
- Health endpoint `/api/health` returns only process liveness. `/api/ready` checks only that three public app configuration values exist. Neither checks Postgres, Auth, Storage, queues or providers. Until dependency-safe readiness is implemented, external monitoring must separately check synthetic availability without probing private data.
- HTTPS-only site and Supabase origins, explicit Auth redirect allowlist, trusted proxy which overwrites IP headers, private/no-store user data, error redaction and a restricted operator access path.
- Android App Links and iOS Universal Links require owned-domain association files, exact bundle/package identifiers, production signing, redirect validation and cold/warm device tests. None are production-verified here.

## Provider comparison and cost boundary

| Option | Current official evidence checked 2026-12-31 | Fit and unresolved work |
| --- | --- | --- |
| Vercel | Hobby is expressly for personal/non-commercial use in the current terms. Vercel's pricing page currently describes Pro as the professional/business offering. | Lowest-change Next.js candidate is a paid commercial plan, not Hobby. Verify server runtime, function duration, request limits, log retention, region and data-processing terms before choice. |
| Supabase | Current public pricing shows Free at $0, 500 MB database, 1 GB file storage, shared 500 MB RAM, two active projects and pause after a week of inactivity. Pro currently starts at $25/month and lists daily backups retained seven days. | Free is suitable for synthetic development, not a reliable production student-data baseline. Pro figures are current advertised amounts and may change. Backup retention does not satisfy a complete restore/erasure policy by itself. |
| Cloudflare Workers | Current Workers Free page lists 100,000 requests/day and 10 ms CPU per invocation. Paid plan has a $5/month minimum and metered usage. | Potential low-cost path needs a full compatibility spike. Cloudflare's current Next guidance says App Router, Route Handlers, SSR and Server Actions are supported by OpenNext, but recommends vinext for new projects and reports Node.js in Middleware as unsupported. Zevunio's `proxy.ts`, image processing, Supabase integrations, server-only modules and build behavior are not validated on Workers. |
| Self-managed VPS | Provider-specific prices, regions, backups and commercial terms vary. | May reduce direct platform line items but transfers patching, uptime, hardening, database operations, backup, restore and incident work to Zevunio. No evidence supports calling it cheaper overall. |

**Recommendation for a first commercial website candidate:** evaluate a paid Node-compatible Next host plus a production Supabase plan in a region selected after data-residency and cost review. Vercel Pro is the least-change host candidate, not a final selection. A Workers migration could reduce compute cost but is a separate compatibility project. No plan here is an authorization to spend. Obtain a monthly cost ceiling, data-processing terms, ownership/security review and rollback approval first.

Sources: [Supabase pricing](https://supabase.com/pricing), [Vercel plans](https://vercel.com/pricing), [Vercel terms](https://vercel.com/legal/terms), [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Cloudflare OpenNext support](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/).

## Backup and disaster recovery proposal

1. Select a production backup capability that covers database and private Storage independently. A database backup alone does not restore object bytes.
2. Use encrypted backups, key separation, least-privilege service accounts, MFA for operators, access logs and a documented off-site/second-region decision.
3. Proposed initial objectives for owner review: database RPO at most 24 hours and RTO at most 8 hours. These are proposals, not measured guarantees. Profile/evidence media and deletion propagation may have different targets.
4. Verify backup integrity via checksums/manifests and periodic restore into an isolated environment. Do not restore private production records to development. Confirm RLS, Storage bucket privacy and migration ledger after restore.
5. Maintain a separate erasure tombstone/ledger with access protection. Before restoring service, replay approved erasure operations that occurred after the restored snapshot. Never claim online deletion removed copies from immutable backup until expiry/cryptographic erasure is demonstrated.
6. Keep recovery archives encrypted and owner-only. No archive, database dump, private media or credential may enter GitHub.
7. Migration recovery is forward repair: stop traffic if unsafe, restore to isolated recovery, inspect migration state, prepare reviewed corrective migration and validate before serving. Do not assume a down migration can safely reverse data transformations.
8. Assign an accountable backup owner and a second-person restore approver. Record restore date, snapshot age, integrity evidence and recovery duration without exposing user data.

No restore was rehearsed during this checkpoint. RPO/RTO, backup provider, encryption custody and retention remain owner decisions.

## Notification operations

Use the existing private outbox, idempotency, consent/preference and provider budget structures. Keep Brevo, Telegram, WhatsApp webhooks and external delivery disabled. Any future scheduler must use lease claims, bounded retries, provider accepted/delivered distinctions, suppression/bounce handling, quota safety headroom, token redaction and replay tests. Admin dashboards should show queue age/count and failure categories, never message bodies or provider tokens. A delivery provider is not a substitute for in-app notification records. No deadline reminder or programme-announcement job is newly enabled here because eligibility, consent, quiet-hour, duplication and scheduling ownership require review.

## Monitoring and incidents

Recommended alert signals: user-facing 5xx rate, auth callback failure rate, RLS/permission denials above baseline, database availability/connection saturation, storage deletion backlog and oldest lease, notification queue age/dead letters, scheduled worker heartbeat, backup freshness, restore test age, secret/config validation failure and certificate expiry. Keep logs structured and redacted. Do not log identity numbers, evidence bytes, signed URLs, email bodies, session tokens, Telegram IDs or full profile records.

Severity proposal: SEV-1 suspected credential/evidence exposure, unauthorized privileged access, broad outage or confirmed deletion corruption. SEV-2 material partial outage, stuck retention/deletion queue or notification failure affecting a critical workflow. SEV-3 isolated degraded functionality. SEV-4 routine defect. Owner must approve definitions and on-call contacts.

Response sequence: declare incident and assign incident lead; preserve narrowly scoped evidence; stop affected intake/provider/feature gates; revoke exposed credentials and sessions where necessary; preserve audit/backup evidence; assess affected data and legal notification requirements with counsel; restore only from a verified plan; communicate through an approved contact; record timeline/root cause/corrective actions; review after resolution. No public contact address or on-call schedule has been supplied.

## CSP and security headers

Existing production headers include content-type sniffing denial, frame denial, strict-origin referrer policy and a permissions policy. No enforced Content-Security-Policy is configured. `tests/e2e/phase81e-csp-report-only.spec.ts` injects a candidate report-only policy in tests. That does not prove an actual production policy or all flows are compatible. Add report collection to an isolated environment, exercise Auth PKCE/email links, Supabase REST/Storage, images, forms, deep links, dashboard, uploads (still off in production), notification/webhooks and public credential verification, then review violation reports with sensitive values redacted. Roll out report-only, then enforce after a release-specific review. Do not use `unsafe-eval` or broad wildcards to hide violations.

## Environment and trust boundaries

Review every environment separately. Public `NEXT_PUBLIC_*` values are client-visible. Server secrets are injected from a secret manager and never included in mobile app build defines. Ingress must remove client-supplied Zevunio proxy headers, derive a canonical client address, add the signed timestamp/address contract expected by `trusted-proxy.ts`, prevent direct-origin bypass, validate host/forwarding headers and preserve same-origin action protections. Do not treat `x-real-ip` or `x-forwarded-for` as trusted application inputs. Required environment readiness and feature flag checks are in [PRODUCTION_CONFIGURATION.md](PRODUCTION_CONFIGURATION.md). No readiness endpoint should reveal database host, errors, version, key presence or provider state.

## Privacy, media scanning and source tooling checkpoint

The public certificate verifier no longer uses unsigned `x-real-ip` or `x-forwarded-for` values. It accepts only a canonical address accompanied by an HMAC and a signed timestamp within 60 seconds, using `ZEVUNIO_TRUSTED_PROXY_HMAC_KEY`; a separate `ZEVUNIO_RATE_LIMIT_HMAC_KEY` derives the database rate-limit fingerprint. The existing database RPC remains the distributed fixed-window limit. The application has not been deployed behind a proxy that generates these exact headers, clock synchronization, key rotation, or a network-level direct-origin deny rule. The route fails closed until proxy proof and both server secrets exist. The trusted-proxy HMAC is not an ingress authentication replacement: the origin must be private/restricted so clients cannot bypass the proxy path.

`safeOperationalContext` is an allowlist helper for low-risk operational fields. It is not a replacement for a structured logger, and existing call sites have not all been migrated. Do not pass whole Supabase errors, user records, request headers, signed URLs or provider responses to logs. The static production config checker now requires explicit attestations for authentication abuse controls, administrator MFA, direct-origin denial and log-redaction operation. Those flags are not evidence by themselves.

The candidate CSP builder is used only by the report-only browser test. It allows `'unsafe-inline'` for current compatibility and does not use `'unsafe-eval'` or broad wildcards. No production `Content-Security-Policy-Report-Only` header or report collector was enabled. Production-compatible CSP collection/enforcement remains a release gate.

`scanWithClamAvInstream` is a server-only adapter for the documented ClamD `INSTREAM` protocol. It sends bounded chunks to a configured local/private scanner address, applies a network timeout, and permits promotion only on a valid clean reply. Disabled, invalid, infected, unreachable, oversized and protocol-error cases all deny promotion. A synthetic TCP mock validates framing, clean/infected/error behavior. Verification routes now create a durable metadata row, upload sanitized JPEG bytes to the private quarantine bucket, check scanner health/signature freshness, and move clean content into the existing private reviewer bucket. Rejected/promoted and abandoned objects are reclaimed through the lease-based quarantine cleanup added to the existing local verification maintenance cycle. Eight focused stateless quarantine tests pass. A 24-hour deadline for abandoned quarantine objects is an engineering default, not approved retention policy. No real ClamAV daemon or hosted Storage operation was run. Production media intake and scanning flags remain false. ClamAV's TCP protocol is unauthenticated and unencrypted, so the daemon must not be exposed to untrusted networks. Official references: [ClamD Protocol](https://docs.clamav.net/manual/Usage/ClamdProtocol.html) and [ClamAV Docker](https://docs.clamav.net/manual/Installing/Docker.html). The Docker page notes significant memory requirements, which need capacity validation before choosing a self-hosted scanner.

`verify-encrypted-backup-manifest.mjs` checks a local manifest and streams SHA-256 over `.age`-named database and Storage artifacts. It refuses symlinks and path traversal, verifies size/hash, and reports expiry without deleting or restoring. The extension and manifest do not prove that an artifact is encrypted; backup creation, key custody, decryption, PostgreSQL/Storage restore and RLS/migration validation remain provider-specific. `plan-erasure-replay.mjs` performs a read-only plan counting completed tombstones newer than a snapshot. Neither tool deletes, decrypts, restores or replays data. Never point them at private backup material in this repository or commit actual artifacts.

The repository migration source review did not query the live catalog. No database or Storage backup, restore, erasure replay, worker schedule, monitoring service or incident delivery was exercised in this checkpoint. See [PRIVACY_SECURITY_APPROVAL_REGISTER.md](PRIVACY_SECURITY_APPROVAL_REGISTER.md) for the decisions and acceptance evidence still required.

## Historical synthetic implementation checkpoint — superseded by current Phase 9E.1 sections

The source includes synthetic-only orchestration contracts for personal exports, account erasure, quarantine and restore verification, with disabled-by-default production gates. No durable database adapter, private artifact/quarantine bucket integration, scanner deployment, backup provider, monitoring destination or scheduled worker is configured. These modules are not an operational substitute for the controls above. A marker-verified disposable database and Storage environment is still required to validate the real dependency graph and persistence behavior before any production decision.

## Phase 9E.1 current source controls and operational boundary

The Phase 9E.1 source now contains private durable export/job tables, narrowly granted service-only state RPCs, an encrypted private export bucket, authenticated export endpoints, one-time capability consumption, a bounded cleanup endpoint, and a subject-scoped erasure Storage inventory/removal adapter. These changes are covered by the new migration and a manual-only isolated workflow. They have not been applied to or executed against a database in this checkpoint.

The cleanup endpoint is `POST /api/privacy/export-cleanup`. It fails closed unless the personal-export runtime/policy/version gate is allowed and a server-side worker token is configured. A future scheduler must use a dedicated secret, never forward browser credentials, call only over the private/trusted app origin, alert on repeated 503/retry states, and rotate the worker token. Current synthetic CI generates a per-run token and tests unauthorized requests only. No production worker or scheduler exists.

The service key-custody abstraction reads version-labelled server-only environment values for synthetic acceptance. It is not a production KMS/HSM integration. Production export remains disabled until an owner-approved field scope and a separately reviewed key-custody/rotation and operational recovery procedure exist.

The erasure store persists cancellation, access restrictions, worker leases, per-step checkpoints and tombstones. It does not currently have policy-approved database row disposition, Auth deletion, shared-record reconciliation, backup provider replay or completion actions. Keep `ZEVUNIO_ACCOUNT_ERASURE_EXECUTION_ENABLED=false`; no route or worker invokes destructive steps. Quarantine has a forward migration, private bucket/job integration, scanner-gated upload path and lease-based cleanup source, but it still lacks hosted migration/Storage acceptance and a live scanner. Keep production media intake and scanner activation false. Existing backup tools remain integrity/replay planning only, not backup creation or restore evidence.

At this earlier source-only checkpoint, the planned inventory was 72 migrations and 821 assertions. Workflow #23 later accepted 73 migrations and 821 assertions at its exact SHA. Current source has 77 migrations and 866 planned assertions after the document-quarantine and erasure-inventory migrations. This inventory awaits the dedicated isolated workflow. Keep all service output redacted and do not retain raw catalog/identity data in public workflow artifacts.

## Phase 9E.1 environment evidence — 2027-01-02

Source-only tests, lint, typecheck, build and dependency audit pass. The local Phase9E1 marker/network was distinct, but Docker Desktop applied wildcard bindings to Supabase CLI ports with omitted HostIp. The guard stopped only newly created Phase9E1 services; the explicit reset/seed/bootstrap stage never ran. A new default-binding probe now fails before Supabase startup on this host. Do not change global Docker settings or bypass IPv4-only checks as an unreviewed workaround. Use the standard hosted Linux QA workflow for the next actual database, Storage and browser evidence. No provider or production gate was activated.

# Production deployment guide

## Application image definition

`Dockerfile` builds the Next.js application with standalone output and runs it as an unprivileged user. `deploy/compose.production.yaml` is an executable single-web-container template. It requires a protected runtime env file and public build-time configuration, binds port 3000 to IPv4 loopback for a separately configured TLS reverse proxy, drops Linux capabilities, and uses a read-only root filesystem with bounded temporary caches. `.dockerignore` excludes local environment files, QA state, private upload/recovery paths, credentials and generated artifacts. This is build configuration only. No image has been built or deployed in this Phase 9 source cycle, and the file does not provision Supabase or external services.

Before a real deployment, supply separate reviewed development, staging and production variables through a secret manager, keep privacy/media/provider gates off until their operational approvals are complete, and run the configured production checks.


Status: preparation only. No production provider, project, domain, DNS record, certificate, paid plan, secret, migration, deployment or external provider is configured or authorized by this guide.

## Candidate architecture

Use a commercial-use-compatible Node.js host for the existing Next.js App Router application and a separately managed Supabase Postgres/Auth/Storage project. Keep preview, staging and production projects isolated. Route private operations through the server-side Supabase client and narrow worker identities. Use private Storage buckets and an independently operated worker for notification, cleanup and approved lifecycle jobs. No candidate is selected.

Cloudflare Workers is a possible lower-cost evaluation path. Its current documentation lists a Free allowance of 100,000 requests per day and 10 ms CPU per invocation. The paid Workers plan has a $5/month minimum before usage. The current OpenNext guide supports App Router, Route Handlers, SSR and Server Actions, while noting Node.js in Middleware is unsupported and recommending vinext for new projects. Zevunio has not passed a Workers compatibility spike, so this is not a deployment recommendation.

## Provider and cost review

Current public official pricing pages were reviewed on 2027-01-02. Prices, quotas and terms can change.

| Candidate | Current published facts | Zevunio disposition |
| --- | --- | --- |
| Vercel Hobby | $0, for personal non-commercial use. | Not suitable for a commercial Zevunio service under the published plan terms. |
| Vercel Pro | Pricing page lists $20/month before tax. | Lowest-change commercial host candidate for evaluation, not approved or provisioned. Confirm runtime, region, limits, data-processing terms and spend controls. |
| Supabase Free | $0. Current page lists 500 MB database per project, 1 GB file storage, 50,000 MAU allowance, no automatic backups, and pause after one week inactivity. | Synthetic development and evaluation only. Not an accepted production data or recovery configuration. |
| Supabase Pro | Pricing page currently starts at $25/month and includes seven-day daily backups. | Commercial candidate requiring region, contract, backup, restore, object-storage and cost review. Database backups do not prove Storage restoration or erasure replay. |
| Render Free | Official docs say not to use free services for production. Free web services idle-spin down and Free Postgres expires after 30 days. | Not suitable for production student data. |
| Cloudflare Workers Free/Paid | Free limits and paid minimum are listed in its official pricing guide. | Possible compatibility experiment only. Do not add an adapter or deploy without runtime and security validation. |
| Google Play distribution | Current Play Console onboarding lists a US$25 one-time registration fee for full distribution. | No account or fee is authorized. A limited distribution route may have distinct constraints and needs current review. |

GitHub Actions usage follows the active account and repository plan. GitHub’s Free plan page currently lists 2,000 CI/CD minutes per month. Workflow #23 passed on the standard hosted runner. No paid runner was provisioned. Domain, email, taxes, storage/egress, monitoring and store distribution may add costs. A free plan is not assumed to permit every commercial use or satisfy service reliability requirements.

Official sources: [Vercel pricing](https://vercel.com/pricing), [Vercel terms](https://vercel.com/legal/terms), [Supabase pricing](https://supabase.com/pricing), [Supabase billing](https://supabase.com/docs/guides/platform/billing-on-supabase), [Render free services](https://render.com/docs/free), [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Cloudflare OpenNext support](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/), [GitHub pricing](https://github.com/pricing), [Google Play Console registration](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en).

## Environment separation

Development uses synthetic/local identities. QA uses marker-verified isolated projects and separate service credentials. Staging, when approved, must use synthetic accounts and a separate project, Storage, auth secret and domain. Production must never share credentials or data with development or QA. No production environment currently exists.

Use `.env.example` placeholders only. Store production values in an approved secret manager. Never provide service-role keys to a browser or Flutter build. Verify `NEXT_PUBLIC_*` values are safe for clients. Generate strong independent keys and rotate them using a reviewed procedure. Do not place keys in GitHub workflow output or artifacts.

## Deployment procedure after approval

1. Confirm legal operator, public support/privacy contact, approved notices and provider processing terms.
2. Obtain written owner approval for provider, region, cost ceiling, domain, production project, worker schedule and launch scope.
3. Create separate production resources with private network and direct-origin restrictions. This guide does not authorize creation.
4. Configure HTTPS, trusted origins, auth redirects, security headers, trusted proxy, rate limiting, secret manager and monitoring.
5. Apply forward-only migrations after a complete isolated rehearsal and verified backup. Never use `db:reset` against production.
6. Confirm all release gates in `PRODUCTION_ENVIRONMENT_CHECKLIST.md`. Keep document intake, export/erasure execution, external communications, ambassador activation and public indexing disabled until separately approved.
7. Run synthetic smoke checks with a production-safe test account that contains no real identity evidence. Verify logs, cache headers, RLS and rollback/forward-repair response.
8. Obtain explicit public-release authorization. No deployment or rollout is permitted before this step.

## Health checks and rollback

`/api/health` is process liveness. `/api/ready` currently confirms public configuration presence and does not prove database, Storage, queue or provider health. Do not use either endpoint as proof of service-wide readiness. Add dependency checks only with bounded timeouts and responses that disclose no internal detail.

Rollback means stopping rollout and using the previous compatible build or a reviewed forward repair. Database down-migrations are not the rollback mechanism for data-changing releases. Restore only into an isolated recovery environment first and replay approved erasure tombstones before serving restored data.

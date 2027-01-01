# Production hosting provider research

Checked on 2027-01-01 against the vendors’ official public documentation. This is a non-provisioning comparison. No account, subscription, project, domain, DNS record, deployment, or service was created. This note is not a provider selection, privacy/legal approval, or production-readiness sign-off.

## Findings

| Area | Current documented option | Practical implication for Zevunio |
| --- | --- | --- |
| Next.js hosting | Vercel documents a Mumbai compute region (`bom1`). Its Hobby plan is restricted to personal, non-commercial use in the Terms of Service. The Pro documentation currently lists a $20 monthly platform fee with $20 of monthly usage credit. | A commercial or operated Zevunio service must not assume Hobby is eligible. Pro pricing, credit behavior, taxes, usage and contract terms need an owner-approved review before use. Configure server compute near the database if Vercel is selected. |
| Supabase region | Supabase lists South Asia (Mumbai), AWS `ap-south-1`, and states a project’s primary database, Auth and Storage data are placed in its selected region. | Mumbai is a possible latency and data-location candidate for Indian users. Region choice is not legal compliance evidence. Supabase notes that project region cannot be changed in place, so selection needs an approved data map and migration plan. |
| Supabase plan | The public pricing page currently lists Free at $0 with a 500 MB database and 1 GB file storage. It says inactive free projects may pause after one week. Pro starts at $25/month and includes daily backups kept for seven days, subject to usage and plan terms. | Free can support a prototype but does not establish dependable production operations. Pro’s listed base cost is not a full cost estimate. Compute, storage, egress, tax, recovery needs and other products can change the bill. |
| Geographic boundaries | Vercel documents a global CDN and Mumbai compute. Supabase documents selected-region primary project data. | A Mumbai database and function region do not prove every request, log, backup, support path or subprocessor stays in India. Review vendor DPAs, subprocessors, support access, backup location, transfer rules and contractual terms before placing personal data. |
| Cloudflare Workers | The current Workers Free documentation lists 100,000 requests per day and a 10 ms CPU limit per request. Cloudflare's current Next.js guide recommends `vinext`, which is in beta. | This is a no-cost technical candidate for a static or carefully compatible subset, not an accepted Zevunio host. The current Next.js app has not passed an adapter compatibility audit or deployed runtime tests. Cloudflare's general Free website plan is described for personal or hobby projects that are not business-critical. Get product-specific commercial-use and contractual confirmation before using any free tier for the founder's operated platform. |
| Email | Brevo's published Free plan currently includes 300 email sends per day. | This is a changing provider allowance shared with other messages on that provider account. Keep the application quota conservative, include auth mail if it shares the account, preserve retries, and never promise delivery or remaining quota based only on local counts. |
| CI and hosted Android | GitHub says standard hosted runners are free for public repositories. Private-repository usage depends on plan allowance; GitHub-hosted larger runners are chargeable. | Use only standard Linux runners and an explicit budget guard. Free hosted CI does not yet establish Android emulator or app acceptance. Do not make the repository public solely to obtain runner capacity. |
| Android distribution | Google Play currently lists a US$25 one-time developer registration fee and personal-account testing/device-verification requirements. | A managed public Play release is not zero-cost. Direct APK delivery may avoid that registration charge but creates integrity, update, trust and distribution burdens. Do not publish an APK as a launch shortcut. |
| iOS distribution | Apple lists a US$99 annual Apple Developer Program membership for distribution; a free Apple account permits development/testing on the developer's own devices but not App Store distribution. | Keep iOS as a separately approved later milestone. No purchase or enrollment is authorized. |
| Custom domain and HTTPS | Provider subdomains can be available without a domain purchase; a Zevunio-owned custom domain normally requires registration and renewal. Hosting providers advertise TLS/HTTPS for supported domain configurations. | A branded domain is a likely ongoing expense. Confirm registrar renewal, ownership, DNS, TLS, recovery access and official support contact before production. Do not register one in this task. |
| Monitoring and support | Free provider tiers expose limited operational visibility and support; plan entitlements differ. | No free-tier claim establishes the required alert ownership, incident response, log retention, support response or recovery service level. A staffed support email and operational owner remain unresolved. |

## Candidate architecture for later review

If the owner selects these vendors after legal and operational review, a candidate is a Vercel deployment with server functions explicitly configured for `bom1` and a Supabase project in Mumbai (`ap-south-1`). The Next.js server and database should be colocated where supported. Public and protected data must retain the current authorization, private Storage, no-store and secret-management controls. This is only a candidate for evaluation. It is not authorization to create resources or move data.

This is a paid-first candidate for an operated production service. Vercel Hobby is limited by its terms to personal or non-commercial use. Supabase Free is suitable for prototyping only under its current small storage quotas and inactivity pause behavior. A free Cloudflare Workers route may be explored in a separate disposable compatibility branch, but do not migrate this app to `vinext` or OpenNext during launch preparation: the current app has not been validated on either adapter, and the recommended `vinext` path is beta. Preserve the existing Next.js/webpack build until a measured compatibility review authorizes a separate migration.

## Environment and cost controls

| Environment | Required separation | Cost and activation status |
| --- | --- | --- |
| Development | Local synthetic data, local-only upload gates, Mailpit, ignored credentials and no production secrets. | Existing local setup only. Do not connect to production resources. |
| Staging / acceptance | Separate project, database, Auth, Storage, provider test destinations and secrets. Use synthetic fixtures and independent project markers. | No staging service is provisioned or approved. Hosted synthetic QA remains separate from release production. |
| Production | New isolated project, validated region, trusted HTTPS origin, production auth redirect allowlist, private media, secret manager, MFA/least privilege, backups, recovery, monitoring, budgets and approved legal/support contacts. | Disabled. No provider, domain, sender, bot, store account, paid resource, key or deployment was created here. |

For a no-purchase planning estimate, GitHub standard hosted runner usage may be free for this currently public repository, while keeping larger runners off. This does not make the app host or data platform free. A branded domain, Google Play registration, Apple distribution membership, dependable database/storage and production support/monitoring can introduce fees. Any budget ceiling, billing owner and overage policy requires explicit approval before service activation.

Do not put credentials in build-time public variables or source. Keep Supabase server secrets, Brevo keys, Telegram tokens, storage-encryption keys and backup keys in separate server-side secret custody. Client bundles may contain only public Supabase URL/anon key and similarly designated public values. Separate development, staging and production identities, callback URLs, allowed origins, quotas, keys and access groups. Avoid production data in preview deployments.

## Decisions still required

- Confirm the operating entity, commercial-use status, data controller/processor roles, India privacy requirements and acceptable cross-border processing with qualified counsel.
- Select a provider, region, service plan, cost ceiling, billing owner and abuse/overage response.
- Confirm contract, DPA, subprocessors, security controls, incident notice, backup location, data export, account closure, support access and deletion terms.
- Define availability, recovery objectives, backup key custody and restore evidence. A listed backup feature is not a tested restore.
- Approve production authentication, MFA, trusted ingress, rate limits, monitoring, support ownership and notification providers.
- Obtain a public domain and separately validate production metadata and security headers after an authorized deployment.

No free-tier plan should be used as a workaround for commercial eligibility or operational safeguards. No provider is selected in this document.

## Official sources

- [Vercel Terms of Service](https://vercel.com/legal/terms), including the Hobby plan’s personal or non-commercial use restriction.
- [Vercel account plans](https://vercel.com/docs/plans) and [Pro plan](https://vercel.com/docs/plans/pro-plan), for current plan terms and listed pricing.
- [Vercel regions](https://vercel.com/docs/regions), for current compute-region availability and `bom1` in Mumbai.
- [Supabase pricing](https://supabase.com/pricing), for current plan quotas and prices.
- [Supabase available regions](https://supabase.com/docs/guides/platform/regions), for region selection and data-location notes.
- [Supabase billing](https://supabase.com/docs/guides/platform/billing-on-supabase), for plan and usage billing behavior.
- [Cloudflare Workers pricing and limits](https://developers.cloudflare.com/workers/platform/pricing/) and [Cloudflare Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/), for the current Free limits and adapter maturity.
- [Cloudflare plan overview](https://www.cloudflare.com/plans/), for general Free-plan positioning. Product-specific Developer Platform terms still require review.
- [Brevo Free plan limits](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan), for the advertised daily email allowance.
- [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), for standard public-repository runner use and private-plan allowances.
- [Google Play Console registration](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en), for the current developer account registration fee and personal-account requirements.
- [Apple Developer Program](https://developer.apple.com/programs) and [enrollment help](https://developer.apple.com/help/account/membership/program-enrollment/), for the current distribution membership fee.

Vendor offerings, prices, regional availability and contractual terms can change. Recheck all sources immediately before any owner-authorized selection.

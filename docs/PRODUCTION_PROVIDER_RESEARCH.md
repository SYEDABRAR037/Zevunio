# Production hosting provider research

Checked on 2027-01-01 against the vendors’ official public documentation. This is a non-provisioning comparison. No account, subscription, project, domain, DNS record, deployment, or service was created. This note is not a provider selection, privacy/legal approval, or production-readiness sign-off.

## Findings

| Area | Current documented option | Practical implication for Zevunio |
| --- | --- | --- |
| Next.js hosting | Vercel documents a Mumbai compute region (`bom1`). Its Hobby plan is restricted to personal, non-commercial use in the Terms of Service. The Pro documentation currently lists a $20 monthly platform fee with $20 of monthly usage credit. | A commercial or operated Zevunio service must not assume Hobby is eligible. Pro pricing, credit behavior, taxes, usage and contract terms need an owner-approved review before use. Configure server compute near the database if Vercel is selected. |
| Supabase region | Supabase lists South Asia (Mumbai), AWS `ap-south-1`, and states a project’s primary database, Auth and Storage data are placed in its selected region. | Mumbai is a possible latency and data-location candidate for Indian users. Region choice is not legal compliance evidence. Supabase notes that project region cannot be changed in place, so selection needs an approved data map and migration plan. |
| Supabase plan | The public pricing page currently lists Free at $0 with a 500 MB database and 1 GB file storage. It says inactive free projects may pause after one week. Pro starts at $25/month and includes daily backups kept for seven days, subject to usage and plan terms. | Free can support a prototype but does not establish dependable production operations. Pro’s listed base cost is not a full cost estimate. Compute, storage, egress, tax, recovery needs and other products can change the bill. |
| Geographic boundaries | Vercel documents a global CDN and Mumbai compute. Supabase documents selected-region primary project data. | A Mumbai database and function region do not prove every request, log, backup, support path or subprocessor stays in India. Review vendor DPAs, subprocessors, support access, backup location, transfer rules and contractual terms before placing personal data. |

## Candidate architecture for later review

If the owner selects these vendors after legal and operational review, a candidate is a Vercel deployment with server functions explicitly configured for `bom1` and a Supabase project in Mumbai (`ap-south-1`). The Next.js server and database should be colocated where supported. Public and protected data must retain the current authorization, private Storage, no-store and secret-management controls. This is only a candidate for evaluation. It is not authorization to create resources or move data.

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

Vendor offerings, prices, regional availability and contractual terms can change. Recheck all sources immediately before any owner-authorized selection.

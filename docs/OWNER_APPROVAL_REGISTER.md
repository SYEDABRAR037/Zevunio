# Owner approval register

This register consolidates product-owner choices and unresolved launch decisions. It records no legal approval, signature, entity registration or production authorization. The detailed decision packet is [INITIAL_LAUNCH_OWNER_APPROVALS.md](INITIAL_LAUNCH_OWNER_APPROVALS.md), with the technical privacy items in [PRIVACY_SECURITY_APPROVAL_REGISTER.md](PRIVACY_SECURITY_APPROVAL_REGISTER.md).

Latest hosted synthetic acceptance is workflow [#32](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53333141190) at `3aebc3d47dfd2795e2a4893499632727104eb6a2`. The post-acceptance source batch has 52/52 focused tests, successful typecheck/build/Compose parsing, zero-error lint with two existing warnings, and an npm audit reporting zero vulnerabilities. It remains pending hosted validation. This register has not been changed into production approval. Account erasure row disposition, shared-record treatment, append-only ledger handling, notification/contact after deletion, MFA recovery, worker/alert ownership, scanner operations, backup key custody/retention, legal operator identity, support email, hosting region/cost, signing, and launch date remain unresolved.

## Decisions already supplied for engineering planning

| Item | Recorded choice | Remaining boundary |
| --- | --- | --- |
| Operating structure | Individual founder | Legal identity, jurisdiction, registration status and controller role are not supplied. |
| Support email | Unresolved | Do not invent or publish a contact. |
| Android acceptance | GitHub-hosted standard emulator | Workflow #18 passed 7/7 scenarios at its exact commit. Store signing and production release remain outstanding. |
| Budget | Free resources where possible | No purchase authorization. Commercial terms and adequacy still require review. |
| Initial platform order | Website and Android first, iOS separately later | No deployment, store publication or public launch authorization. |
| Product design | Preserve Jade | No redesign authorization. |
| Privacy engineering | Recommended defaults for synthetic implementation/testing | This is not legal approval or authority to process real evidence or erase a real account. |

## Decisions still required

| Area | Owner/counsel decision |
| --- | --- |
| Legal identity | Actual controller/operator, jurisdiction, public privacy contact, support contact and incident owner. |
| User terms | Privacy notice, terms, processing purposes, data subject rights, appeal route, consent/withdrawal and age policy. |
| Export | Approved data classes, shared/third-party record handling, reviewer snapshots, delivery timing, expiry and exceptions. |
| Erasure | Per-table delete/anonymize/retain disposition, cancellation timing, legal hold, fraud evidence, shared records, referral effects, append-only points, Auth and backup handling. |
| Evidence | Scanner operations, reviewer access, retention, appeals, incident response and deletion confirmation. |
| Recovery | Provider, key custody, backup retention, RPO/RTO, restore roles, cross-region decision and tombstone replay. |
| Operations | MFA/recovery, least-privilege roles, trusted proxy, monitoring/alert owner, log retention, worker schedule and support coverage. |
| Procurement | Hosting and data region, domain, budget ceiling, email and monitoring providers, Android store account and signing custody. |
| Growth | Campus Ambassador activation, partnership claims, public ranking, analytics and advertising approval. |

All recommended values in engineering documents remain proposals. Production gates and real providers remain disabled.

The latest source delta also adds ordered erasure checkpoint guards and six SQL assertions. Its runtime acceptance is pending. Product-owner engineering choices above do not change any pending legal or production decision.

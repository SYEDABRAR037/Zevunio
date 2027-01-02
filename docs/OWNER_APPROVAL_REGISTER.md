# Owner approval register

This register consolidates product-owner choices and unresolved launch decisions. It records no legal approval, signature, entity registration or production authorization. The detailed decision packet is [INITIAL_LAUNCH_OWNER_APPROVALS.md](INITIAL_LAUNCH_OWNER_APPROVALS.md), with the technical privacy items in [PRIVACY_SECURITY_APPROVAL_REGISTER.md](PRIVACY_SECURITY_APPROVAL_REGISTER.md).

Latest hosted synthetic acceptance is workflow [#33](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53338124195) at `618bdfc19c2add3d4946607a90a4ba628eea1f2e`. It passed 24/24 QA groups, 866/866 database assertions, 95/95 privacy assertions, 68/68 browser tests, 46/46 REST/Storage checks, 5/5 notification tests, 78 migrations, and encrypted synthetic backup/restore. This is not production approval. Account erasure row disposition, shared-record treatment, append-only ledger handling, notification/contact after deletion, direct-database MFA and recovery, worker/alert ownership, scanner operations, backup key custody/retention, legal operator identity, support email, hosting region/cost, signing, and launch date remain unresolved.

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
| Age and consent | Confirm 18+ launch eligibility, the limits of an acknowledgement as age assurance, consent and withdrawal handling, and the final minor-account policy. |
| Export | Approved data classes, shared/third-party record handling, reviewer snapshots, delivery timing, artifact expiry, download method and exceptions. |
| Erasure | Per-table delete/anonymize/retain disposition, cancellation period, legal holds, fraud evidence, shared records, referral effects, append-only points, Auth deletion, completion contact and backup replay. |
| Identity evidence | Whether real document intake is permitted, permitted evidence and reviewer roles, scanner deployment and signature freshness, retention, appeal access, breach response and deletion confirmation. |
| Administrator security | Required MFA assurance, recovery and break-glass procedure, number of privileged accounts, reviewer separation, session revocation, trusted-proxy configuration and access review cadence. |
| Monitoring and workers | Production scheduler and frequency, alert destination, accountable on-call/incident owner, escalation path, safe log fields, log retention and worker failure response. |
| Recovery | Backup provider and region, database/Storage coverage, encryption-key custody and rotation, retention, RPO/RTO, restore roles, recovery testing and tombstone replay. |
| Hosting and domain | Commercial-use and capacity review, hosting/data region, database and Storage plan, domain/DNS, TLS, Auth redirects, trusted proxy and acceptable monthly budget. |
| Communications | Brevo sender/domain authentication and quota, whether authentication emails share that quota, Telegram bot ownership and opt-in, manual WhatsApp contact policy, provider activation and incident handling. |
| Android release | Google Play account and applicable fees, signing-key custody, privacy declarations, store listing and release approval. |
| iOS release | Separate milestone, Xcode and supported-device acceptance, Apple account/membership decision, signing-key custody and release approval. |
| Growth and analytics | Campus Ambassador recruitment and eligibility, partnership claims, certificates/public rankings, analytics purposes and retention, advertising consent, attribution and launch campaign approval. |
| Final release | Private beta size and invitation process, support coverage, incident readiness, go/no-go authority and launch date. |
| Growth | Campus Ambassador activation, partnership claims, public ranking, analytics and advertising approval. |

All recommended values in engineering documents remain proposals. Production gates and real providers remain disabled.

Workflow #33 accepted the ordered erasure checkpoint guards and the full 78-migration/866-assertion synthetic database suite. The suite does not execute a complete durable account-erasure handler or enforce MFA at direct PostgREST/RPC boundaries. A guarded local follow-up could not start services because Docker's default port-binding check failed. Product-owner engineering choices above do not change any pending legal or production decision.

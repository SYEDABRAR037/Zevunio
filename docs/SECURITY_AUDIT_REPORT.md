# Security audit report

Assessment date: 2027-01-02. This is an engineering review of the repository and recorded synthetic test evidence. It is not an independent penetration test, legal opinion, certification or production sign-off.

## Evidence reviewed

Workflow [#23](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53236007377) on `5964c96526d7d079afbe0c0b548756369d59de9a` passed 821/821 SQL assertions across 15 SQL files, 46/46 REST/Storage checks, 68/68 Playwright tests, 5/5 notification checks, database lint, migration validation, strict TypeScript, build and dependency audit. The Phase 9E.1 lifecycle SQL test passed 50/50. The hosted Android Workflow #18 separately passed 7/7 scenarios at its exact earlier commit.

Source review covered current role and RLS boundaries, security-definer RPC grants, current verification/profile access gates, private verification/profile/export Storage, export route authentication, export capability binding, production gates, server-only secret use, trusted-origin upload behavior, CSP candidate and operational configuration checks. Review depth does not equal a full threat-model review of every deployed flow.

Post-workflow source review found that durable erasure checkpoint RPCs allowed a service worker to skip earlier steps or regress completed state. Migration `20270102020000_phase_9e1_erasure_checkpoint_guards.sql` corrects ordering and monotonicity and requires a tombstone before successful job completion. Nine rollback-only SQL assertions and focused static regression coverage were added. The change passed 82/82 focused Node tests, lint, strict TypeScript, webpack build and `npm audit --audit-level=moderate` with zero vulnerabilities. PostgreSQL execution and hosted acceptance are pending, so this finding is corrected in source but not yet runtime-closed.

## Controls present and tested in the stated scope

- Server-side claims and database-state authorization remain the privilege source.
- API roles do not receive direct access to privacy lifecycle tables. Service-only RPCs are used for export and erasure worker state.
- Export source collection is owner-bound and uses an explicit versioned field allowlist. Export artifacts are encrypted with AES-256-GCM and stored in a private bucket. Downloads use a one-use subject/request-bound capability and no-store response headers.
- Verification upload requests retain trusted-Origin and server-side decoded-image validation. Existing verification evidence remains private.
- Erasure request review, cancellation, delay, leases, checkpoints, account restrictions and tombstone persistence are covered by synthetic SQL/runtime tests.
- NPM dependency audit reported no vulnerabilities in Workflow #23. This does not scan Dart or all native Android/iOS dependency advisories.

## Release-blocking findings

| Finding | Severity for release | Current evidence | Required correction |
| --- | --- | --- | --- |
| Complete account-erasure disposition is not implemented | Critical | Request/control-plane tests pass. No end-to-end account deletion, relational row disposition, Auth deletion, referral/ledger reconciliation or restoration replay was performed. | Approve a per-data-class disposition. Implement an idempotent worker and synthetic destructive integration test. Keep production gate closed until accepted. |
| Durable quarantine is incomplete | Critical before real evidence intake | When the explicit scanner flag is enabled, verification upload routes now check clamd health/signature freshness and scan decoded images before any evidence Storage write. Mock clean/infected/outage/version tests pass. There is no durable quarantine bucket/queue or persistent cleanup worker. | Add and runtime-test private quarantine persistence, reviewer-only promotion, confirmed cleanup and retry leases. Keep real intake disabled. |
| Backup and restore have not been exercised | Critical | Manifest and tombstone planning checks exist. No encrypted database plus Storage backup or isolated restore was executed. | Establish reviewed key custody, test backup/restore and replay tombstones in isolation. |
| No production ingress, secret manager or monitored operations | Critical | Static configuration validation is not runtime evidence. No proxy, production MFA enforcement, monitoring destination, alert owner or production key rotation was exercised. | Choose approved providers, enforce real MFA and trusted ingress, configure monitoring and run operational acceptance. |
| Legal identity and user-facing terms are unresolved | Critical | No legal identity or support/privacy email supplied, and no counsel approval recorded. | Obtain correct controller/operator details, privacy notice, terms, age, rights and retention decisions. |
| CSP is not enforced | High | Candidate report-only tests passed. No production report-only collection or enforcement run exists. | Exercise a production-like deployment, review violations and enforce in a later approved step. |
| Full accessibility acceptance is incomplete | High | Automated browser accessibility checks and responsive checks are evidence for sampled routes. No TalkBack, VoiceOver or full WCAG audit is claimed. | Perform keyboard and assistive-technology review and document remediation. |
| Mobile dependency advisory coverage is incomplete | Medium | NPM audit covers npm packages only. | Run Dart and resolved native dependency advisory tooling before signed distribution. |

## Assessment

The branch has substantial synthetic security regression evidence. It is not ready for public production or real document intake. The hosted test result must not be represented as a full security audit or as proof of real-world operation. No credentials, private user records, evidence, production media or owner accounts were accessed in this audit.

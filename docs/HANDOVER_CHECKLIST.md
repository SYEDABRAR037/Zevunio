# Handover checklist

## Source and acceptance checkpoint

- [x] Branch `feature/phase-9d-campus-ambassador` is synchronized to commit `5964c96526d7d079afbe0c0b548756369d59de9a`.
- [x] Workflow [#23](https://github.com/SYEDABRAR037/Zevunio/actions/runs/53236007377) passed on the exact current commit.
- [x] Hosted synthetic results are recorded as 22/22 groups, 821/821 SQL, 68/68 browser, 46/46 REST/Storage and 5/5 notifications.
- [x] The separate Android workflow #18 baseline is retained at 7/7 for commit `66a173f3fc1f09f3166478681b333ac27836c060`.
- [x] No merge into `main`, force push, deployment or production activation occurred.

The worktree now contains an additional source-only erasure hardening migration and nine assertions. Its planned inventory is 74/15/830. Focused stateless tests, lint, strict typecheck, webpack build and npm audit passed, but the additional migration and 830-assertion inventory have not received hosted database acceptance. Do not mark the hosted check as complete until one dedicated Phase 9E.1 workflow passes on the final commit.

## Engineering still required

- [ ] Complete and test the synthetic destructive account-erasure worker across database, Auth, Storage, shared records, referral/points and restoration replay.
- [ ] Resolve and document policy disposition with owner and qualified counsel before any production erasure.
- [ ] Integrate durable quarantine into upload and review lifecycle and exercise a scanner service with synthetic clean/infected/failure fixtures.
- [ ] Create encrypted database plus Storage backups and execute an isolated restore and deletion replay.
- [ ] Establish production secret custody, trusted ingress, administrator MFA, monitored worker scheduling and real dependency health checks.
- [ ] Run the dedicated hosted Phase 9E.1 workflow on the final source commit and reconcile the actual SQL, DB lint, REST/Storage, browser and migration results.
- [ ] Validate CSP, accessibility and Dart/native dependency advisories.
- [ ] Select a commercial-use-compatible provider and data region after approval. Do not provision until approved.

## Human approvals and launch

- [ ] Supply legal operator/controller details and verified public support/privacy contact.
- [ ] Obtain qualified approval for privacy notices, terms, age eligibility, export, erasure, retention, evidence, appeals and vendor processing.
- [ ] Approve provider and cost ceiling.
- [ ] Approve release signing and store distribution costs where applicable.
- [ ] Authorize deployment and public launch explicitly.

## Preservation

No shared or production database, user account, credential, recovery archive, private media, verification evidence or provider was accessed or modified for workflow #23 or the current source-validation batch. Do not use shared data for destructive acceptance. Phase 10 remains deferred.

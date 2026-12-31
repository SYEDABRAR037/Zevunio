# Mobile security

- The Flutter client uses only a Supabase publishable/anonymous credential. No secret key, database password or signing credential is embedded.
- Supabase Auth PKCE and `flutter_secure_storage` protect persisted session and PKCE state.
- `SecureSessionStorage.accessToken()` returns the validated serialized Supabase session expected by Flutter's recovery path. Malformed records and raw JWT-only values are cleared; unit coverage verifies both paths. Do not log or expose the serialized value.
- Database authorization remains in RLS, restricted RPCs and current server-side role/verification/profile checks. The mobile UI is not trusted for access control.
- Existing Next.js upload routes accept a bearer token only after Supabase Auth verifies it. They derive the actor identity from the returned user and keep database reads user-scoped. A malformed bearer fails closed.
- Document and profile image bytes still pass through existing server validation and private Storage. No direct mobile Storage write is introduced.
- Verification and profile-image routes remain development/local QA only. Production intake must stay disabled until privacy review, malware-scanning decision, abuse limits, retention operations, backup deletion and account-erasure handling are complete.
- Android debug permits cleartext only for loopback development. Release uses platform defaults and configuration checks require HTTPS for production.
- Native registration actions are enabled only for HTTPS destinations with a non-empty host, no embedded username/password and no normalised `.invalid` test host. The confirmation dialog shows the parsed hostname before opening the external application.
- Logs, crash reports and test evidence must not contain tokens, passwords, private images, identity evidence, signed URLs or unnecessary personal information.
- Theme preference and the protected Supabase session are persisted locally. Profile and discovery data are not cached across accounts; the image cache is cleared on sign-out. Android integration checked that switching from one synthetic student to another no longer displayed the first student's name or photo state.

Remaining launch requirements include independent security review, under-18 consent/safety policy, production push/email, image scanning, photo/document deletion and backup policy, account erasure, hosted workers, store signing and accessibility testing with assistive technology.

## Phase 8.1 continuation checks

The six Android integration scenarios used synthetic accounts from the owner-only `.qa/phase-4.1-isolated/project/.local-test-credentials.json` file and actual isolated backend state. The test wrapper temporarily writes credentials to `integration_test/qa_credentials.dart`, redacts them from captured process output and restores a known placeholder-only file in `finally`. Tracked Dart source must contain placeholders only. The onboarding scenario's database cleanup is scoped to one named synthetic account and refuses to proceed if a verification was submitted or reviewed. The current bearer, RLS, profile-photo and verification storage boundaries remain unchanged.

The fifth Android target checks enumeration-safe duplicate signup, creates a unique synthetic `example.invalid` account, verifies confirmation UI and isolated Mailpit delivery through the host alias, and checks generic resend and password-recovery feedback. The resend cooldown now begins after any completed attempt, including auth and transport failures, so repeated requests are locally throttled even when the provider rejects a request. The user is not signed in by email confirmation, and no reset link is followed. Mailpit is available only to the isolated local QA project. The integration wrapper redacts the configured QA publishable key and synthetic passwords and restores placeholder source after each run.

The development Supabase redirect allow-list now includes the exact native callback `zevunio-dev://auth/callback`. It is a local configuration change only. No RLS, bearer-token, role, verification, profile-completion or Storage policy was changed. The initial native URI exposed an unmatched GoRouter path that logged the one-time synthetic callback code in a framework error. An explicit `/callback` route and session/recovery redirect were added so the URI is consumed by the app flow rather than rendered as a routing error. The code was not copied to tracked files or documentation. The callback integration has not yet passed end-to-end, so callback handling still requires revalidation.

Only the disposable QA Auth configuration raises the Mailpit hourly send limit to 30 to support synthetic signup, resend and recovery scenarios. Tracked local config and production limits are unchanged. Restart the isolated Auth service to apply the copied QA setting. Do not use this QA limit for real email or production.

### Callback regression closure — 2026-12-26

The focused native Android auth scenario passed against the marker-verified QA project. It followed the Mailpit confirmation and recovery links through the registered development callback while the app was already running. A real cold-start callback was not exercised. The router now clears its recovery-only route guard on the Supabase `userUpdated` event after a successful password change, and also on `signedOut`. The test confirmed the account was signed out and could log in using the updated synthetic password. No password, token, callback code or service secret is recorded in the tracked test output.

The initial unmatched callback route produced a framework error line containing a one-time synthetic code. That code was consumed and was not copied into tracked files or docs. The explicit callback route fixes the unmatched route path. Do not treat this local test as proof of production Android App Links or iOS Universal Links, which require domain association and platform-specific validation.

The Supabase CLI safety preflight now sets the documented `SUPABASE_TELEMETRY_DISABLED=1` value for its child process. The literal `true` was rejected by the CLI and had attempted a telemetry-state write outside the sandbox. The correction is limited to CLI invocation behavior and changes no database, RLS, Auth, verification, media or role policy. See the [official Supabase CLI telemetry instructions](https://supabase.com/docs/guides/local-development/cli/getting-started#telemetry).

The password recovery test subsequently showed that the client could remain on the reset form with its in-memory session already cleared while awaiting the Supabase sign-out future. Status-only logs from the isolated Auth container showed the password-update request returned 200 and the logout request returned 204. The screen now starts sign-out, navigates immediately after local session clearing begins, and bounds the asynchronous wait to eight seconds. The focused native test passed after this correction. The complete Android suite is still incomplete because a separate bookmark/notification target stalled.

The native QA wrapper now supplies synthetic Dart compile-time values through a mode-0600 ignored file in `.qa/phase-4.1-isolated/`. It no longer overwrites tracked test source. Normal completion removes the file. A force-stop can leave this one ignored file until the next marker-verified invocation removes that exact path. The final focused run completed normally and left no temporary define file.

The latest continuation also confirmed the ignored define file was absent after the successful focused auth run. Tracked Dart test source contains placeholder defaults only. Never stage `.qa` credentials, callback links, screenshots, traces or logs.

The sandboxed JavaScript audit attempt was blocked by DNS resolution failure for `registry.npmjs.org`. A read-only retry with approved network access completed and reported zero vulnerabilities in the npm dependency tree. This does not cover Dart/native dependencies. The Dart dependency review remains limited to the separately documented advisory/source review and is not a comprehensive scanner result.

No native identity document upload, profile-photo upload, email delivery to a real address, production push, signed release, or iOS runtime was tested. The isolated QA database is disposable. Never point the mobile integration wrapper at the regular local account database.

## Focused continuation — 2026-12-26

No authorization, Storage policy, client credential, or database behavior was changed during the storage/performance investigation. Read-only migration inspection found `20261225070000_institution_search_candidate_prefilter.sql` pending on the regular local database; it remains unapplied and does not change mobile authorization. The only stateful QA evidence remains the prior marker-protected synthetic runs. The current pass did not run a mobile security regression because disk capacity was 98% and cleanup approval is pending. Do not infer that the untested native callback, image upload, profile completion, referral or synchronization flows passed.

### Verification status read failure behavior

The mobile verification screen now fails closed at the UI boundary when the initial status request fails. It displays retry guidance and offers no document-upload control until the current database-backed status has loaded. A later refresh failure preserves the previously loaded status. This UI behavior does not replace server-side upload lifecycle checks, Auth verification, or Storage policies. Three widget regressions cover initial failure, retry, and later-refresh failure. Flutter analysis and the full 16-test Flutter suite passed in the local source checkout.

## Independent Phase 8.1 QA network gate — 2026-12-29

The `phase81` QA profile is separate from the preserved Phase41 project. It creates a marked Docker bridge with `com.docker.network.bridge.host_binding_ipv4=127.0.0.1` and requires runtime inspection to show every published service bound to IPv4 loopback. A start attempt on this machine produced service containers whose configured Docker `HostIp` values were empty. The profile rejected the result and stopped only its own containers. No service was accepted as safely local, and no database reset or migration was run.

Keep the check fail-closed. An empty or wildcard host address does not establish loopback-only exposure. Do not bypass the guard, alter Docker's global binding configuration, or run the application/API against this project until effective service bindings explicitly satisfy the guard. Keep `.qa/phase-8.1-isolated` ignored, with owner-only marker and `.env.local` permissions. The project is not currently usable for authenticated QA.

### Effective binding probe

On 2026-12-29 a temporary cached-image probe on the marked network showed default Docker publishing exposed both IPv4 `0.0.0.0` and IPv6 `::`. The service answered on the active non-loopback IPv4 address. Explicit `127.0.0.1` publishing produced only an IPv4 loopback listener and refused the same non-loopback connection. The two temporary containers were removed. This demonstrates a real exposure risk for empty host IPs in this Docker Desktop environment, so both profile guards continue to reject them. See [the probe report](PHASE_8_QA_REPORT.md#docker-desktop-binding-probe--2026-12-29).

## Hosted regression and current native-security scope — 2026-12-30

Hosted workflow [#9](https://github.com/SYEDABRAR037/Zevunio/actions/runs/52667396623) at commit `770b6d44889b10867b2e11d563073bf17256458c` passed the marker-isolated database, REST/Storage, notification/review-communication, and 60-test browser regression. Its SQL files passed 510/510 pgTAP assertions and REST/Storage passed 46/46. The report-only candidate CSP check and representative automated axe scan passed within the browser inventory. No CSP was enforced in production, and these results are not a complete accessibility certification.

Flutter analysis, 36 unit/widget/contract tests, and an Android debug APK build passed locally. No Android device was attached and no app or verification document was installed, selected, uploaded, or reviewed in this validation. Native bearer-token, private-media, picker permission, account-switching, offline, and TalkBack scenarios remain separate tests. The AVD was not started. The previous fail-closed Docker binding issue remains; do not connect native QA to either preserved local project until effective loopback bindings and marker identity are verified. npm audit's zero-vulnerability result covers the JavaScript dependency tree and is not a Dart/native vulnerability scan.

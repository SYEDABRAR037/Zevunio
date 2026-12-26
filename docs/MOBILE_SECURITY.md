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

No native identity document upload, profile-photo upload, email delivery to a real address, production push, signed release, or iOS runtime was tested. The isolated QA database is disposable. Never point the mobile integration wrapper at the regular local account database.

## Focused continuation — 2026-12-26

No authorization, Storage policy, client credential, or database behavior was changed during the storage/performance investigation. Read-only migration inspection found `20261225070000_institution_search_candidate_prefilter.sql` pending on the regular local database; it remains unapplied and does not change mobile authorization. The only stateful QA evidence remains the prior marker-protected synthetic runs. The current pass did not run a mobile security regression because disk capacity was 98% and cleanup approval is pending. Do not infer that the untested native callback, image upload, profile completion, referral or synchronization flows passed.

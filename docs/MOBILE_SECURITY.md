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

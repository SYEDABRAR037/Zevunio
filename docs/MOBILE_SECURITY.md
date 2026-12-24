# Mobile security

- The Flutter client uses only a Supabase publishable/anonymous credential. No secret key, database password or signing credential is embedded.
- Supabase Auth PKCE and `flutter_secure_storage` protect persisted session and PKCE state.
- Database authorization remains in RLS, restricted RPCs and current server-side role/verification/profile checks. The mobile UI is not trusted for access control.
- Existing Next.js upload routes accept a bearer token only after Supabase Auth verifies it. They derive the actor identity from the returned user and keep database reads user-scoped. A malformed bearer fails closed.
- Document and profile image bytes still pass through existing server validation and private Storage. No direct mobile Storage write is introduced.
- Verification and profile-image routes remain development/local QA only. Production intake must stay disabled until privacy review, malware-scanning decision, abuse limits, retention operations, backup deletion and account-erasure handling are complete.
- Android debug permits cleartext only for loopback development. Release uses platform defaults and configuration checks require HTTPS for production.
- Logs, crash reports and test evidence must not contain tokens, passwords, private images, identity evidence, signed URLs or unnecessary personal information.
- Theme preference is the only application preference persisted locally. Profile and discovery data are not cached across accounts.

Remaining launch requirements include independent security review, under-18 consent/safety policy, production push/email, image scanning, photo/document deletion and backup policy, account erasure, hosted workers, store signing and accessibility testing with assistive technology.

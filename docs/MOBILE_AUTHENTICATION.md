# Mobile authentication

The Flutter app uses Supabase Auth PKCE, the development callback `zevunio-dev://auth/callback`, and platform-protected session storage. Email confirmation, resend and recovery keep enumeration-safe copy. Password reset events route to a dedicated reset screen. A password update signs out the recovery session and returns to sign-in.

The router waits at the access gate after session restoration. It does not treat browser-like local state, user metadata, a cached role or a submitted academic claim as authorization. Current student role, restriction, approved verification, academic reverification and mandatory profile completion are re-read from the backend.

Sign-out clears in-memory image cache. No access token or recovery URL is logged. Email addresses are not placed in callback URLs by this client. Redirect callback detection is limited to the configured scheme, host and path, with Supabase PKCE state validation.

Supabase email links must be configured to allow the development callback in the local project only. Do not add production redirect configuration until the production domain and security policy are approved.

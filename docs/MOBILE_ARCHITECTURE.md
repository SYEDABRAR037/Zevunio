# Mobile architecture

`apps/mobile` is the Flutter student client. It shares Supabase Auth, PostgreSQL, Storage and the existing policy layer with the Next.js web application. There is no mobile-specific database or client-side copy of eligibility rules.

## Layers

- `lib/app` owns startup, routing, shell, brand components and theme.
- `lib/config` validates explicit local, isolated QA or future production configuration.
- `lib/core` contains platform-protected Supabase session storage.
- `lib/data` holds tolerant response models, the user-scoped Supabase repository and the narrow multipart client for existing server upload routes.
- `lib/features` groups authentication, access gates, onboarding, verification, profile, dashboard, opportunity discovery, bookmarks, submissions, notifications, referrals and settings.
- `test` contains deterministic Flutter contract and widget checks. `integration_test` is reserved for device-level flows that require an installed simulator/emulator.

Student authorization is re-read from current database rows through existing RPCs and RLS. The app routes are a usability layer, not the authorization boundary. Organiser and administrator roles are directed to the existing web workspace.

## Authentication and data

Supabase Auth uses PKCE and `flutter_secure_storage` for session and PKCE state. The mobile client contains only the public publishable key. Table reads and writes remain user-scoped. The API contract and upload transport are described in [MOBILE_API_CONTRACT.md](MOBILE_API_CONTRACT.md).

The client clears Flutter image cache on sign-out. It does not persist personal profile or opportunity data in a cross-account local cache. Only the selected theme is persisted as a non-sensitive preference.

## Platform boundaries

Development identifiers are `com.zevunio.mobile.dev`; production identifiers require later brand, legal and store-account approval. Android cleartext HTTP is enabled only by the debug manifest for loopback development. Release manifests do not add a cleartext exception. iOS uses the development custom URL scheme and Photos picker usage text. iOS native integration remains unvalidated until full Xcode setup is available.

Profile-photo and identity-image intake remains subject to the backend's local-only upload gate. This mobile client does not enable production collection.

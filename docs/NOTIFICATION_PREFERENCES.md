# Notification preferences

Users manage optional settings at `/settings/notifications`. Values are stored on the current user's existing `notification_preferences` row and are read/written through the user-scoped Supabase client under RLS.

## Defaults

- Optional email remains off for existing and new users.
- Email category opt-ins remain false until explicitly selected.
- In-app matching alerts default off because they are optional discovery/promotional alerts. Event reminders are on for saved opportunities unless the student changes the preference.
- Existing reminder lead selections are preserved. The new-row default offers 7 days, 24 hours and 1 hour; existing users can choose the one-hour option in settings.
- Digest frequency defaults to off.
- Timezone defaults to `Asia/Kolkata`.
- Quiet hours default unset.
- Mobile and web push are schema-ready only. No push token or provider is collected.

Preferences never disable account restrictions, verification status, moderation decisions or other essential security notices. Email is a separate explicit opt-in gate and category settings must also be enabled. Turning email off prevents future dispatch; claimed work is rechecked before it is sent.

Optional discovery/reminder toggles do not control organisation membership/verification notices or reviewer/administrator operational notices. Those events remain in-app because they carry account or operational information. Organiser invitation email delivery remains an existing local-only Mailpit workflow and does not subscribe the recipient to opportunity email.

## Phase 8.2 reviewer and organiser preferences

Review communication settings are stored in private.review_communication_preferences, with no direct API table grants. Authenticated RPCs derive the user from auth.uid(), permit administrator/moderator alert settings only to platform reviewers, and permit organisation delivery settings only to active owner/admin/publisher/editor members. Email uses only the current confirmed Auth email and the UI/history mask it. WhatsApp requires an E.164 destination, consent and independent verification before a job can be claimed. This implementation has no phone-verification flow, so WhatsApp delivery remains unavailable to ordinary settings users and is not production operational. Changing the destination or withdrawing consent cancels pending WhatsApp jobs, and the service worker repeats role/membership/consent checks at claim time.

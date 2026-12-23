# Saved opportunity reminders

The bookmark trigger creates durable jobs only for currently published, normal-moderation opportunities and dates still in the future. Configured lead hours are applied to registration deadlines; the event reminder is scheduled 24 hours before `starts_at`. Past lead times are skipped, so creating a bookmark near a deadline does not send every missed reminder.

Removing a bookmark cancels its pending deadline and event jobs. A published date change cancels old reminder rows and recreates only future reminders for current bookmarks. Cancellation or suspension cancels pending reminder rows. Immediately before in-app or email delivery, the worker rechecks the bookmark, opportunity status, moderation state, deadline, host verification, current student verification/profile access and academic eligibility. A stale or closed opportunity is cancelled without a misleading message.

The current catch-up policy is skip missed jobs: queue records with past schedules are processed only if the opportunity is still open and the user remains eligible; due reminders do not represent registration. Optional email quiet hours defer until the next local quiet-hours end. In-app items are not push alerts and are placed in the inbox on the next worker cycle.

All instants are stored as `timestamptz`; display uses the configured timezone (Asia/Kolkata by default). No browser clock is an authorization source. A delayed worker can miss a reminder and is not treated as an event registration.

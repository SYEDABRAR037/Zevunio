# Opportunity analytics

The organiser analytics page reads daily aggregate rows for the member's own organisation and a bounded set of opportunity titles. `get_organisation_opportunity_summary` checks current membership and returns only organisation-scoped status counts.

Metrics:

- `detail_view`: one account can contribute at most one view to the same listing per ten-minute UTC bucket.
- `bookmark`: counted only when a bookmark is newly inserted; existing bookmarks do not create another event.
- `registration_click`: counted at the protected outbound redirect after current eligibility/status checks. It does not indicate registration completion.

Event receipts are private and inaccessible to client roles. They retain actor and listing UUIDs only for deduplication and rate control, and the cleanup function removes them after the configured short retention period (default two days). Daily aggregates contain no user identifier, email, IP address, device fingerprint or social link. Organiser pages mask aggregate values below five.

The current view is a total count, not a unique user metric. Analytics history is available for 7, 30 or 90 days. Custom date ranges, click-through ratios, charts, top listings and automated receipt cleanup scheduling are not implemented. Do not infer revenue, completed signups or conversion rates from these counts.

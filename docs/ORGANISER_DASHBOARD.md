# Organiser dashboard

The organiser workspace is a protected, server-rendered area for members of an organisation. It reads current memberships and verification rows on each request; browser metadata does not grant access.

## Routes

- `/organiser/dashboard` — organisation status and database-derived opportunity summary.
- `/organiser/organisation?organisation=<id>` — public profile fields and private verification contact for owners/admins.
- `/organiser/opportunities?organisation=<id>` — bounded status/search list with lifecycle actions.
- `/organiser/opportunities/new?organisation=<id>` — create a private draft or submit it for independent review.
- `/organiser/opportunities/<id>/edit?organisation=<id>` — restore and edit a draft or propose a revision.
- `/organiser/team?organisation=<id>` — owner/admin team and invitation management.
- `/organiser/analytics?organisation=<id>` — aggregate views, bookmarks and outbound registration clicks.

The overview summary RPC returns counts for published, draft, pending-review, rejected, cancelled and archived listings, plus deadlines closing within seven days. It does not return student identities or event-level histories.

## Current boundaries

The dashboard displays the present organisation and status, and links to implemented workspace routes. A full activity feed, organisation notification centre, multi-organisation overview trends and richer upcoming-event widgets remain unimplemented. Analytics is aggregate-only and counts are not unique students, completed registrations, leads or revenue.

Organisation logo and cover-image upload, a full student-facing preview and rich media metadata editing are not available. The six-step authoring flow includes optional local-only server-validated private opportunity poster upload and preview, plus a compact author review summary. Production poster intake remains disabled.

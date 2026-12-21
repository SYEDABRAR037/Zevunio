# Organisation permissions

Organisation permissions are scoped to a single `organisation_id`; they never assign platform moderator/administrator roles.

| Permission | Profile | Drafts | Submit for review | Team management | Analytics |
| --- | --- | --- | --- | --- | --- |
| Owner | Manage | Full | Yes, if verified | Yes | Read |
| Admin | Manage permitted public fields | Full | Yes, if verified | Limited to existing RPC rules | Read |
| Publisher | Read | Create/edit | Yes, if verified | No | Read |
| Editor | Read | Create/edit | No | No | Read |
| Viewer | Read | No | No | No | Read |

Current application and database checks are stricter than hiding UI controls. Membership changes go through restricted RPCs. Invitation creation is owner/admin-only; tokens are stored hashed, one-use and bound to the exact confirmed email. Acceptance does not elevate platform roles. Local synthetic invitations may be sent to Mailpit only on loopback ports; no production email provider is configured.

The current role set maps event managers to `publisher` and analysts to `viewer`. Explicit owner transfer and granular opportunity-level assignments are not implemented. Existing database safeguards protect the final owner from ordinary member removal.

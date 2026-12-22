# Appeals and reconsideration

Students may appeal a restriction or a moderation decision attached to their account. An organisation owner/admin may appeal a restriction or decision attached to that organisation. Appeal creation derives the authenticated applicant and checks that the selected subject belongs to that applicant at request time. One active appeal is allowed per applicant and subject decision/restriction.

Administrators review pending appeals through `/admin/appeals`. The RPC locks the appeal row, validates a public response, records a restricted internal note where supplied, appends decision and audit records, and emits an idempotent in-app notification. The applicant or original decision-maker cannot review an appeal. An overturned appeal does not itself restore access: verification and all active restrictions remain authoritative until separately changed by an authorised operation.

The current restricted-account screen confirms submission but does not yet provide a complete appeal-history timeline or appeal evidence attachments. Appeal retention, service levels, independent review requirements, accessibility accommodations and production communications need policy and privacy review.

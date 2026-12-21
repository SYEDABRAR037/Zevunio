# Organisation management

Organisation applications reuse `organisations`, `organisation_members` and `organiser_verifications`. The applicant becomes the owner of the new organisation only; organisation creation does not add a global organiser role or approve the organisation.

The application form supports schools/junior colleges, colleges, universities, student clubs, technical and cultural societies, entrepreneurship cells, festival committees, developer communities, startups, companies, nonprofits, research and training organisations, independent organisers and other legitimate organisation types. A supplied institution affiliation is an optional canonical directory UUID; directory presence does not establish authority.

The public profile includes name, website, description and location. Owner/admin changes to a verified organisation's name or website are rejected by the database until re-verification. Confidential representative email, name and role are shown only to authorised organisation members/reviewers. Verification evidence remains in its private bucket and uses the existing local-only upload/reviewer controls.

The reviewer queue remains `/admin/verifications`. The separate `/admin/organiser-opportunities` queue handles new organisation listings and published revisions. Both check current moderator/administrator roles. No organisation member may review their own listing.

No real organisation evidence is collected in production. Review automation, representative-authority reassessment, organisation branding media, ownership transfer and production notification delivery remain future operational requirements.

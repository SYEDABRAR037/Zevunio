# Organiser opportunity publishing

## Write path

1. An authorised organisation member creates or updates a private draft using `save_organiser_opportunity_draft_v2`.
2. A currently approved owner, admin or publisher may submit a complete draft for review through `submit_organiser_opportunity_for_review`.
3. A current moderator/administrator who is not a member of the organisation reviews the pending row under a database row lock.
4. Approval publishes the persisted reviewed content. Rejection retains the listing and reviewer feedback; the organisation may edit and resubmit.
5. Published edits use a separate revision record. The existing public version stays live until the revised content is independently approved.

The legacy boolean `save_organiser_opportunity_draft(..., p_publish)` is not executable by authenticated API roles. Database triggers reject unapproved status transitions and stale or unauthorized revisions. Student-submitted listings continue to use their separate moderation path.

## Lifecycle

`draft → pending_review → published | rejected`; a rejected listing may return to draft for correction. A pending review may be withdrawn to draft by an authorised organisation editor. Published listings may be cancelled or archived by an authorised publisher. Direct deletion is not a user operation. Current deadline and event times determine discovery/registration state, so background work is not required to hide expired listings.

Revoked or expired organisation verification archives its currently published listings. A later approval does not automatically restore those listings. A reviewer must make a new decision before a listing returns to discovery.

## Present authoring scope

The current interface supports listing title/description, category/type, host name and optional directory link, HTTPS source/official/registration URLs, dates in IST, online/offline/hybrid mode, location, fee, benefit text, individual/team bounds, supported structured academic/location criteria, custom self-assessment text, interests and skill suggestions. Where the criterion supports a set, the form permits multiple values. New draft saves redirect to the persisted editor so the form state is not lost.

The form uses six progressive steps: opportunity basics, registration and benefits, dates and location, eligibility, discovery signals, and preview/submit. Values stay mounted while navigating, required fields are checked before advancing, and the review step shows the destination hostname and a compact summary. The isolated synthetic browser suite exercised draft persistence, private poster selection/preview, rejected destination recovery, restricted-to-unrestricted draft transition, reviewer approval and student visibility. Poster uploads are local-only and server-mediated; production intake remains disabled. Rich media alt-text workflows, FAQs/rules, co-hosting, category-specific stipend/scholarship fields, every possible multi-value criterion, and an exact student-facing preview remain out of scope. This is not the complete Phase 6 moderation interface. See the Phase 5 QA report.

External registration remains on the organiser destination. URLs must be HTTPS and credential-free. `.invalid` fixtures cannot be submitted for publication or opened by students. A click is only an outbound click, never proof of registration.

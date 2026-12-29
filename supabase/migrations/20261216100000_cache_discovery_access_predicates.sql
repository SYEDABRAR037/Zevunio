-- Stable current-user gates are statement-wide values. Scalar subqueries let
-- PostgreSQL evaluate them once while preserving every live authorization
-- predicate and the per-listing academic eligibility check.
create or replace view public.discoverable_opportunities with (security_invoker=true) as
select o.*,
  case when o.registration_opens_at is not null and o.registration_opens_at>statement_timestamp() then 'opening_soon' else 'open' end as registration_state,
  case when o.starts_at is null or o.starts_at>statement_timestamp() then 'upcoming'
       when o.ends_at is null or o.ends_at>statement_timestamp() then 'ongoing' else 'completed' end as event_state,
  exists(select 1 from public.opportunity_eligibility_groups g where g.opportunity_id=o.id and g.criterion='custom') as has_self_assessed_eligibility
from public.opportunities o
where (select private.can_discover_opportunities()) and o.status='published'
  and o.registration_deadline>statement_timestamp()
  and (o.registration_opens_at is null or o.registration_opens_at<=statement_timestamp()+interval '14 days')
  and (o.ends_at is null or o.ends_at>statement_timestamp())
  and private.is_student_eligible_for_opportunity(o.id)
  and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id))
       or (o.organisation_id is null and o.source_url is not null));
revoke all on public.discoverable_opportunities from public,anon;
grant select on public.discoverable_opportunities to authenticated;

-- Saved historic listings remain owner-only and do not bypass current profile
-- or verification gates.
drop policy opportunity_read on public.opportunities;
create policy opportunity_read on public.opportunities for select to authenticated using (
  (select private.can_review())
  or (status='published' and registration_deadline>statement_timestamp() and (ends_at is null or ends_at>statement_timestamp())
    and (select private.can_discover_opportunities()) and private.is_student_eligible_for_opportunity(id)
    and ((organisation_id is not null and private.is_verified_organisation(organisation_id)) or (organisation_id is null and source_url is not null)))
  or ((select private.can_discover_opportunities()) and status in ('published','cancelled','archived')
    and exists(select 1 from public.saved_opportunities so where so.user_id=(select auth.uid()) and so.opportunity_id=id))
  or (organisation_id is not null and private.is_organisation_member(organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]))
  or (created_by=(select auth.uid()) and organisation_id is null)
);

 drop policy saved_opportunity_self on public.saved_opportunities;
create policy saved_opportunity_self on public.saved_opportunities for all to authenticated
  using(user_id=(select auth.uid()) and (select private.can_discover_opportunities()))
  with check(user_id=(select auth.uid()) and (select private.can_discover_opportunities()));

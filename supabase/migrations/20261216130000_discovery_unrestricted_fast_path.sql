-- Unrestricted listings are already eligible by the eligibility function's
-- definition. Let the query planner short-circuit that per-row function call
-- while preserving the live reviewer-approved checks for restricted listings.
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
  and (o.eligibility_mode='unrestricted' or private.is_student_eligible_for_opportunity(o.id))
  and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id))
       or (o.organisation_id is null and o.source_url is not null));
revoke all on public.discoverable_opportunities from public,anon;
grant select on public.discoverable_opportunities to authenticated;

-- Match the RLS predicate to the view. Restricted listings still call the
-- same SECURITY DEFINER eligibility check using approved academic snapshots.
drop policy opportunity_read on public.opportunities;
create policy opportunity_read on public.opportunities for select to authenticated using (
  (select private.can_review())
  or (status='published' and registration_deadline>statement_timestamp() and (ends_at is null or ends_at>statement_timestamp())
    and (select private.can_discover_opportunities())
    and (eligibility_mode='unrestricted' or private.is_student_eligible_for_opportunity(id))
    and ((organisation_id is not null and private.is_verified_organisation(organisation_id)) or (organisation_id is null and source_url is not null)))
  or ((select private.can_discover_opportunities()) and status in ('published','cancelled','archived')
    and exists(select 1 from public.saved_opportunities so where so.user_id=(select auth.uid()) and so.opportunity_id=id))
  or (organisation_id is not null and private.is_organisation_member(organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]))
  or (created_by=(select auth.uid()) and organisation_id is null)
);

-- Private banner access uses the identical eligibility fast path.
drop policy opportunity_banner_read_verified_student on storage.objects;
create policy opportunity_banner_read_verified_student on storage.objects for select to authenticated using(
  bucket_id='opportunity-banners' and (
    private.can_review()
    or (private.can_discover_opportunities() and exists(
      select 1 from public.opportunities o where o.banner_path=name and o.status='published'
        and o.registration_deadline>statement_timestamp() and (o.ends_at is null or o.ends_at>statement_timestamp())
        and (o.eligibility_mode='unrestricted' or private.is_student_eligible_for_opportunity(o.id))
        and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id))
          or (o.organisation_id is null and o.source_url is not null))
    ))
    or exists(
      select 1 from public.opportunities o join public.opportunity_submissions s on s.opportunity_id=o.id
      where o.banner_path=name and o.created_by=(select auth.uid()) and s.submitter_id=(select auth.uid())
        and o.status='pending_review' and s.status='pending_review'
    )
  )
);

comment on view public.discoverable_opportunities is
  'Live, RLS-backed discovery feed. Unrestricted listings take an equivalent fast path; restricted listings retain reviewer-approved eligibility checks.';

-- Student-submitted listings can name their host without asserting that the
-- host is a Zevunio-verified organisation. A directory selection can be stored
-- separately in host_institution_id.
drop view public.active_opportunities;
drop view public.discoverable_opportunities;
alter table public.opportunities add column host_name text;
alter table public.opportunities add constraint opportunities_host_name_length
  check(host_name is null or char_length(btrim(host_name)) between 2 and 200);
create index opportunities_host_name_fts_idx on public.opportunities using gin(to_tsvector('simple',coalesce(host_name,'')));
alter table public.opportunities drop column search_document;
alter table public.opportunities add column search_document tsvector generated always as (
  to_tsvector('simple'::regconfig, coalesce(title,'') || ' ' || coalesce(description,'') || ' ' ||
    coalesce(country_code,'') || ' ' || coalesce(state,'') || ' ' || coalesce(district,'') || ' ' ||
    coalesce(city,'') || ' ' || coalesce(venue,'') || ' ' || coalesce(host_name,''))
) stored;
create index opportunities_search_document_idx on public.opportunities using gin(search_document);

create view public.discoverable_opportunities with (security_invoker=true) as
select o.*,
  case when o.registration_opens_at is not null and o.registration_opens_at>statement_timestamp() then 'opening_soon' else 'open' end as registration_state,
  case when o.starts_at is null or o.starts_at>statement_timestamp() then 'upcoming'
       when o.ends_at is null or o.ends_at>statement_timestamp() then 'ongoing' else 'completed' end as event_state,
  exists(select 1 from public.opportunity_eligibility_groups g where g.opportunity_id=o.id and g.criterion='custom') as has_self_assessed_eligibility
from public.opportunities o
where private.can_discover_opportunities() and o.status='published'
  and o.registration_deadline>statement_timestamp()
  and (o.registration_opens_at is null or o.registration_opens_at<=statement_timestamp()+interval '14 days')
  and (o.ends_at is null or o.ends_at>statement_timestamp())
  and private.is_student_eligible_for_opportunity(o.id)
  and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id))
       or (o.organisation_id is null and o.source_url is not null));
revoke all on public.discoverable_opportunities from public,anon;
grant select on public.discoverable_opportunities to authenticated;
create view public.active_opportunities with (security_invoker=true) as
select o.* from public.discoverable_opportunities o where o.registration_state='open';
revoke all on public.active_opportunities from anon,authenticated;
grant select on public.active_opportunities to authenticated;

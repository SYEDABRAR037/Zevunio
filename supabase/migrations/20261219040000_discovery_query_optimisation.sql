-- Keep the invoker view and base-table RLS as the authorization boundary,
-- but avoid running the same eligibility and organisation-verification
-- predicates twice for every candidate row. The base opportunities RLS policy
-- remains authoritative for both checks.
create or replace view public.discoverable_opportunities with (security_invoker=true) as
select o.*,
  case when o.registration_opens_at is not null and o.registration_opens_at>statement_timestamp() then 'opening_soon' else 'open' end as registration_state,
  case when o.starts_at is null or o.starts_at>statement_timestamp() then 'upcoming'
       when o.ends_at is null or o.ends_at>statement_timestamp() then 'ongoing' else 'completed' end as event_state,
  exists(select 1 from public.opportunity_eligibility_groups g where g.opportunity_id=o.id and g.criterion='custom') as has_self_assessed_eligibility
from public.opportunities o
where private.can_discover_opportunities()
  and o.status='published'
  and o.moderation_state='normal'
  and o.registration_deadline>statement_timestamp()
  and (o.registration_opens_at is null or o.registration_opens_at<=statement_timestamp()+interval '14 days')
  and (o.ends_at is null or o.ends_at>statement_timestamp());

-- Match the common server-side sorts while keeping the indexes partial to
-- currently published, unsuspended listings. Deadline and eligibility checks
-- still run at request time through the invoker view and RLS.
create index opportunities_discovery_recent_idx
  on public.opportunities(published_at desc,id asc)
  where status='published' and moderation_state='normal';
create index opportunities_discovery_closing_idx
  on public.opportunities(registration_deadline asc,published_at desc,id asc)
  where status='published' and moderation_state='normal';
create index opportunities_discovery_upcoming_idx
  on public.opportunities(starts_at asc nulls last,published_at desc,id asc)
  where status='published' and moderation_state='normal' and starts_at is not null;

comment on view public.discoverable_opportunities is
  'Authenticated student discovery projection. SECURITY INVOKER and base opportunities RLS enforce current verification, profile completion, academic eligibility and host approval; time and publication predicates are evaluated from database time.';

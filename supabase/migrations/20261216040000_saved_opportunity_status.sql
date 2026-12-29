-- Saved records have a live status derived from database time, not from a
-- delayed cleanup job or the browser clock.
create view public.saved_opportunity_details with (security_invoker=true) as
select o.id,o.title,o.description,o.status,o.category_id,o.opportunity_type_id,o.organisation_id,o.host_institution_id,o.host_name,
  o.registration_deadline,o.registration_opens_at,o.starts_at,o.ends_at,o.state,o.city,o.venue,o.participation_format,
  o.registration_fee,o.currency_code,o.prize_information,o.participation_mode,o.minimum_team_size,o.maximum_team_size,
  so.created_at as saved_at,
  case when o.status in ('cancelled','archived') then 'cancelled'
       when o.status<>'published' then 'unavailable'
       when o.registration_deadline<=statement_timestamp() or (o.ends_at is not null and o.ends_at<=statement_timestamp()) then 'closed'
       when o.registration_opens_at is not null and o.registration_opens_at>statement_timestamp() then 'opening_soon'
       else 'open' end as saved_status
from public.saved_opportunities so
join public.opportunities o on o.id=so.opportunity_id
where so.user_id=(select auth.uid()) and private.can_discover_opportunities();
revoke all on public.saved_opportunity_details from public,anon;
grant select on public.saved_opportunity_details to authenticated;
comment on view public.saved_opportunity_details is 'A current-user-only saved listing view with live registration status derived from PostgreSQL time.';

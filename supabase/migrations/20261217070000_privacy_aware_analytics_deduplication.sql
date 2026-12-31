-- Limit per-account synthetic and real-world-capable engagement inflation while
-- retaining only the minimum short-lived actor key needed for deduplication.
alter table private.organisation_analytics_event_receipts
  add column actor_id uuid references auth.users(id) on delete cascade,
  add column opportunity_id uuid references public.opportunities(id) on delete cascade,
  add column metric text,
  add column bucket_start timestamptz;

alter table private.organisation_analytics_event_receipts
  add constraint organisation_analytics_receipt_details_complete check (
    (actor_id is null and opportunity_id is null and metric is null and bucket_start is null)
    or (actor_id is not null and opportunity_id is not null and metric is not null
      and metric in ('detail_view','bookmark','registration_click') and bucket_start is not null)
  );
create unique index organisation_analytics_actor_bucket_unique
  on private.organisation_analytics_event_receipts(actor_id,opportunity_id,metric,bucket_start);
create index organisation_analytics_receipts_created_idx
  on private.organisation_analytics_event_receipts(created_at);
revoke all on private.organisation_analytics_event_receipts from public,anon,authenticated,service_role;

create or replace function public.record_opportunity_analytics(p_opportunity_id uuid,p_metric text,p_event_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_op public.opportunities%rowtype;
  v_now timestamptz := statement_timestamp();
  v_bucket timestamptz;
begin
  if auth.uid() is null or p_metric is null or p_metric not in ('detail_view','bookmark','registration_click') or p_event_id is null
    or not private.can_discover_opportunities() then
    raise exception 'eligible student access required' using errcode = '42501';
  end if;
  select * into v_op from public.opportunities
    where id=p_opportunity_id and status='published'
      and registration_deadline>v_now and (ends_at is null or ends_at>v_now)
    for share;
  if not found or not private.is_student_eligible_for_opportunity(v_op.id)
    or not private.is_verified_organisation(v_op.organisation_id) then
    raise exception 'active eligible opportunity required' using errcode = '42501';
  end if;

  v_bucket := pg_catalog.date_bin(interval '10 minutes',v_now,timestamptz '2000-01-01 00:00:00+00');
  insert into private.organisation_analytics_event_receipts(event_id,actor_id,opportunity_id,metric,bucket_start)
    values(p_event_id,auth.uid(),v_op.id,p_metric,v_bucket)
    on conflict do nothing;
  if not found then return false; end if;
  insert into public.organisation_opportunity_analytics_daily(organisation_id,opportunity_id,event_date,metric,event_count)
    values(v_op.organisation_id,v_op.id,(v_now at time zone 'Asia/Kolkata')::date,p_metric,1)
    on conflict(organisation_id,opportunity_id,event_date,metric) do update
      set event_count=least(public.organisation_opportunity_analytics_daily.event_count+1,1000000),updated_at=v_now;
  return true;
end;
$$;
revoke all on function public.record_opportunity_analytics(uuid,text,uuid) from public,anon;
grant execute on function public.record_opportunity_analytics(uuid,text,uuid) to authenticated;
comment on table private.organisation_analytics_event_receipts is
  'Private 48-hour idempotency and per-account 10-minute event deduplication receipts. Actor and opportunity IDs are deleted by the short retention cleanup and never exposed to organisers.';

-- Aggregate-only organisation analytics. Per-viewer identifiers, IPs, devices,
-- social links, bookmarks and external registration outcomes are not retained.
create table public.organisation_opportunity_analytics_daily (
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  event_date date not null,
  metric text not null check (metric in ('detail_view','bookmark','registration_click')),
  event_count bigint not null default 0 check (event_count>=0),
  updated_at timestamptz not null default statement_timestamp(),
  primary key(organisation_id,opportunity_id,event_date,metric)
);
alter table public.organisation_opportunity_analytics_daily enable row level security;
revoke all on public.organisation_opportunity_analytics_daily from public,anon,authenticated;
grant select on public.organisation_opportunity_analytics_daily to authenticated;
create policy organisation_analytics_member_read on public.organisation_opportunity_analytics_daily
  for select to authenticated using (private.is_organisation_member(organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]));

create table private.organisation_analytics_event_receipts (
  event_id uuid primary key,
  created_at timestamptz not null default statement_timestamp()
);
revoke all on private.organisation_analytics_event_receipts from public,anon,authenticated,service_role;

create or replace function public.record_opportunity_analytics(p_opportunity_id uuid,p_metric text,p_event_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_op public.opportunities%rowtype;
begin
  if auth.uid() is null or p_metric not in ('detail_view','bookmark','registration_click') or p_event_id is null
    or not private.can_discover_opportunities() then
    raise exception 'eligible student access required' using errcode = '42501';
  end if;
  select * into v_op from public.opportunities where id=p_opportunity_id and status='published'
    and registration_deadline>statement_timestamp() and (ends_at is null or ends_at>statement_timestamp()) for share;
  if not found or not private.is_student_eligible_for_opportunity(v_op.id)
    or not private.is_verified_organisation(v_op.organisation_id) then
    raise exception 'active eligible opportunity required' using errcode = '42501';
  end if;
  insert into private.organisation_analytics_event_receipts(event_id) values(p_event_id) on conflict do nothing;
  if not found then return false; end if;
  insert into public.organisation_opportunity_analytics_daily(organisation_id,opportunity_id,event_date,metric,event_count)
    values(v_op.organisation_id,v_op.id,(statement_timestamp() at time zone 'Asia/Kolkata')::date,p_metric,1)
    on conflict(organisation_id,opportunity_id,event_date,metric) do update
      set event_count=least(public.organisation_opportunity_analytics_daily.event_count+1,1000000),updated_at=statement_timestamp();
  return true;
end; $$;
revoke all on function public.record_opportunity_analytics(uuid,text,uuid) from public,anon;
grant execute on function public.record_opportunity_analytics(uuid,text,uuid) to authenticated;

create or replace function public.cleanup_organisation_analytics_receipts(p_retention interval default interval '2 days')
returns bigint language plpgsql security definer set search_path = ''
as $$
declare v_deleted bigint;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'trusted maintenance service required' using errcode = '42501'; end if;
  if p_retention<interval '1 hour' or p_retention>interval '30 days' then raise exception 'receipt retention is outside its safe bounds'; end if;
  delete from private.organisation_analytics_event_receipts where created_at<statement_timestamp()-p_retention;
  get diagnostics v_deleted=row_count;
  return v_deleted;
end; $$;
revoke all on function public.cleanup_organisation_analytics_receipts(interval) from public,anon,authenticated;
grant execute on function public.cleanup_organisation_analytics_receipts(interval) to service_role;

comment on table public.organisation_opportunity_analytics_daily is
  'Daily aggregate engagement counts only. Values are not unique students, actual registrations, leads, or revenue.';

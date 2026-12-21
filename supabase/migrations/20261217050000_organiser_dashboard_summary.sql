-- Phase 5 follow-up: optional draft IDs for new listings and a single scoped
-- summary query for the organiser overview. This migration is forward-only.

create or replace function public.save_organiser_opportunity_draft_v2(
  p_organisation_id uuid,
  p_opportunity_id uuid default null,
  p_payload jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.opportunity_status;
begin
  if jsonb_typeof(p_payload) is distinct from 'object' or p_payload = '{}'::jsonb then
    raise exception 'opportunity payload is required';
  end if;
  if p_opportunity_id is not null then
    select status into v_status
      from public.opportunities
      where id = p_opportunity_id and organisation_id = p_organisation_id
      for update;
    if v_status = 'rejected' then
      update public.opportunities set status = 'draft' where id = p_opportunity_id;
    end if;
  end if;
  return public.save_organiser_opportunity_draft(p_organisation_id, p_opportunity_id, p_payload, false);
end;
$$;
revoke all on function public.save_organiser_opportunity_draft_v2(uuid,uuid,jsonb) from public, anon;
grant execute on function public.save_organiser_opportunity_draft_v2(uuid,uuid,jsonb) to authenticated;

create or replace function public.submit_organiser_opportunity_for_review(
  p_organisation_id uuid,
  p_opportunity_id uuid default null,
  p_payload jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_status public.opportunity_status;
begin
  if jsonb_typeof(p_payload) is distinct from 'object' or p_payload = '{}'::jsonb then
    raise exception 'opportunity payload is required';
  end if;
  if auth.uid() is null
    or not private.is_verified_organisation(p_organisation_id)
    or not private.is_organisation_member(p_organisation_id, array['owner','admin','publisher']::public.organisation_permission[]) then
    raise exception 'current approved organisation publisher permission required' using errcode = '42501';
  end if;
  if p_opportunity_id is not null then
    select status into v_status
      from public.opportunities
      where id = p_opportunity_id and organisation_id = p_organisation_id
      for update;
    if not found or v_status not in ('draft','rejected') then
      raise exception 'only a private draft or rejected listing can be submitted for review';
    end if;
    if v_status = 'rejected' then
      update public.opportunities set status = 'draft' where id = p_opportunity_id;
    end if;
  end if;
  v_id := public.save_organiser_opportunity_draft(p_organisation_id, p_opportunity_id, p_payload, false);
  update public.opportunities
    set status = 'pending_review'
    where id = v_id and organisation_id = p_organisation_id and status = 'draft';
  if not found then raise exception 'opportunity could not enter review'; end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values(auth.uid(), 'opportunity.organiser_submitted', 'opportunity', v_id,
      jsonb_build_object('organisation_id', p_organisation_id));
  return v_id;
end;
$$;
revoke all on function public.submit_organiser_opportunity_for_review(uuid,uuid,jsonb) from public, anon;
grant execute on function public.submit_organiser_opportunity_for_review(uuid,uuid,jsonb) to authenticated;

create or replace function public.get_organisation_opportunity_summary(p_organisation_id uuid)
returns table(
  total_count bigint,
  published_count bigint,
  draft_count bigint,
  pending_review_count bigint,
  rejected_count bigint,
  cancelled_count bigint,
  archived_count bigint,
  closing_soon_count bigint,
  upcoming_count bigint
)
language plpgsql
security definer
set search_path = ''
stable
as $$
begin
  if auth.uid() is null
    or not private.is_organisation_member(p_organisation_id, array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]) then
    raise exception 'organisation membership required' using errcode = '42501';
  end if;
  return query
    select
      count(*)::bigint,
      count(*) filter (where o.status = 'published')::bigint,
      count(*) filter (where o.status = 'draft')::bigint,
      count(*) filter (where o.status = 'pending_review')::bigint,
      count(*) filter (where o.status = 'rejected')::bigint,
      count(*) filter (where o.status = 'cancelled')::bigint,
      count(*) filter (where o.status = 'archived')::bigint,
      count(*) filter (where o.status = 'published'
        and o.registration_deadline > statement_timestamp()
        and o.registration_deadline <= statement_timestamp() + interval '7 days')::bigint,
      count(*) filter (where o.status = 'published'
        and o.registration_opens_at > statement_timestamp()
        and o.registration_opens_at <= statement_timestamp() + interval '14 days')::bigint
    from public.opportunities o
    where o.organisation_id = p_organisation_id;
end;
$$;
revoke all on function public.get_organisation_opportunity_summary(uuid) from public, anon;
grant execute on function public.get_organisation_opportunity_summary(uuid) to authenticated;
comment on function public.get_organisation_opportunity_summary(uuid)
  is 'Returns status counts for an organisation only after checking current membership; contains no student-level analytics.';

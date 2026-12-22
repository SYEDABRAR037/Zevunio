-- Phase 6.1: bounded report filtering, reviewer directory, and human duplicate adjudication.
-- All review history is append-only through narrow RPCs. No report or listing is deleted.

create index if not exists reports_description_trgm_idx
  on public.reports using gin (lower(description) extensions.gin_trgm_ops);
create index if not exists reports_reason_created_idx
  on public.reports(reason_code, created_at desc, id desc);

create function private.is_active_content_reviewer(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = p_user_id and ur.role in ('moderator', 'administrator')
  ) and not private.user_has_active_restriction(p_user_id, 'account_access');
$$;
revoke all on function private.is_active_content_reviewer(uuid) from public, anon, authenticated;

create function public.admin_content_reviewers()
returns table(reviewer_id uuid, display_name text, roles text[], open_assigned_reports bigint, open_assigned_cases bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_moderate_content() then
    raise exception 'moderator permission required' using errcode = '42501';
  end if;
  return query
  select ur.user_id,
    coalesce(nullif(btrim(p.display_name), ''), 'Reviewer ' || left(ur.user_id::text, 8)),
    array_agg(distinct ur.role::text order by ur.role::text),
    (select count(*) from public.reports r where r.assigned_to = ur.user_id and r.triage_status not in ('resolved','dismissed')),
    (select count(*) from public.moderation_cases c where c.assigned_to = ur.user_id and c.status not in ('resolved','dismissed'))
  from public.user_roles ur
  left join public.profiles p on p.user_id = ur.user_id
  where ur.role in ('moderator','administrator') and private.is_active_content_reviewer(ur.user_id)
  group by ur.user_id, p.display_name
  order by lower(coalesce(nullif(btrim(p.display_name), ''), 'Reviewer ' || left(ur.user_id::text, 8))), ur.user_id;
end;
$$;
revoke all on function public.admin_content_reviewers() from public, anon;
grant execute on function public.admin_content_reviewers() to authenticated;

create function public.admin_report_reviewer_options(p_report_ids uuid[])
returns table(report_id uuid,reviewer_id uuid,display_name text,roles text[],open_assigned_reports bigint,open_assigned_cases bigint)
language plpgsql stable security definer set search_path = ''
as $$ begin
  if not private.can_moderate_content() then raise exception 'moderator permission required' using errcode='42501'; end if;
  if coalesce(cardinality(p_report_ids),0)>100 then raise exception 'report option request is too large' using errcode='22023'; end if;
  return query
  select r.id,reviewer.reviewer_id,reviewer.display_name,reviewer.roles,reviewer.open_assigned_reports,reviewer.open_assigned_cases
  from public.reports r
  left join public.opportunities o on o.id=r.opportunity_id
  cross join lateral public.admin_content_reviewers() reviewer
  where r.id=any(coalesce(p_report_ids,'{}'::uuid[]))
    and not exists(select 1 from public.organisation_members m
      where m.user_id=reviewer.reviewer_id and m.organisation_id=coalesce(r.reported_organisation_id,o.organisation_id));
end; $$;
revoke all on function public.admin_report_reviewer_options(uuid[]) from public,anon;
grant execute on function public.admin_report_reviewer_options(uuid[]) to authenticated;

create function public.admin_case_reviewer_options(p_case_id uuid)
returns table(reviewer_id uuid,display_name text,roles text[],open_assigned_reports bigint,open_assigned_cases bigint)
language plpgsql stable security definer set search_path = ''
as $$ declare v_organisation_id uuid;
begin
  if not private.can_moderate_content() then raise exception 'moderator permission required' using errcode='42501'; end if;
  select coalesce(c.subject_organisation_id,o.organisation_id) into v_organisation_id
  from public.moderation_cases c left join public.opportunities o on o.id=c.subject_opportunity_id where c.id=p_case_id;
  if not found then raise exception 'case is unavailable'; end if;
  return query select reviewer.reviewer_id,reviewer.display_name,reviewer.roles,reviewer.open_assigned_reports,reviewer.open_assigned_cases
    from public.admin_content_reviewers() reviewer
    where v_organisation_id is null or not exists(select 1 from public.organisation_members m
      where m.user_id=reviewer.reviewer_id and m.organisation_id=v_organisation_id);
end; $$;
revoke all on function public.admin_case_reviewer_options(uuid) from public,anon;
grant execute on function public.admin_case_reviewer_options(uuid) to authenticated;

drop function public.admin_report_queue(text,text,text,integer,integer);
create function public.admin_report_queue(
  p_search text default '', p_status text default 'all', p_priority text default 'all',
  p_reason text default 'all', p_assigned_to uuid default null, p_unassigned boolean default false,
  p_from date default null, p_until date default null, p_sort text default 'priority',
  p_limit integer default 25, p_offset integer default 0
)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_payload jsonb;
begin
  if not private.can_moderate_content() then
    raise exception 'moderator permission required' using errcode = '42501';
  end if;
  if p_status not in ('all','new','under_investigation','awaiting_information','escalated','resolved','dismissed')
    or p_priority not in ('all','low','medium','high','critical')
    or p_reason not in ('all','fake_opportunity','fraudulent_event','suspicious_payment_request','misleading_registration_fees','incorrect_information','broken_registration_link','incorrect_eligibility','expired_opportunity','duplicate_listing','impersonation','inappropriate_content','other')
    or p_sort not in ('priority','newest','oldest')
    or (p_from is not null and p_until is not null and p_from > p_until) then
    raise exception 'invalid report queue filters' using errcode = '22023';
  end if;
  with matched as (
    select r.id, r.reason_code, r.description, r.reporter_update, r.opportunity_id, o.title as opportunity_title,
      coalesce(r.reported_organisation_id,o.organisation_id) as organisation_id, r.triage_status as status,
      r.priority, r.assigned_to, r.created_at, cr.case_id,
      coalesce(nullif(btrim(p.display_name),''),'Reviewer '||left(p.user_id::text,8)) as assigned_name
    from public.reports r
    left join public.opportunities o on o.id=r.opportunity_id
    left join public.moderation_case_reports cr on cr.report_id=r.id
    left join public.profiles p on p.user_id=r.assigned_to
    where (p_status='all' or r.triage_status=p_status)
      and (p_priority='all' or r.priority=p_priority)
      and (p_reason='all' or r.reason_code=p_reason)
      and (p_assigned_to is null or r.assigned_to=p_assigned_to)
      and (not p_unassigned or r.assigned_to is null)
      and (p_from is null or r.created_at >= (p_from::timestamp at time zone 'Asia/Kolkata'))
      and (p_until is null or r.created_at < ((p_until + 1)::timestamp at time zone 'Asia/Kolkata'))
      and (coalesce(btrim(p_search),'')='' or r.reason_code ilike '%'||left(btrim(p_search),120)||'%'
        or r.description ilike '%'||left(btrim(p_search),120)||'%' or o.title ilike '%'||left(btrim(p_search),120)||'%'
        or o.host_name ilike '%'||left(btrim(p_search),120)||'%')
  ), page as (
    select * from matched
    order by
      case when p_sort='priority' then case priority when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end end asc nulls last,
      case when p_sort='newest' then created_at end desc nulls last,
      case when p_sort='oldest' then created_at end asc nulls last,
      created_at desc, id desc
    limit greatest(1,least(p_limit,100)) offset greatest(0,least(p_offset,10000))
  )
  select jsonb_build_object(
    'total_count',(select count(*) from matched),
    'items',coalesce((select jsonb_agg(jsonb_build_object(
      'report_id',id,'reason_code',reason_code,'description',description,'reporter_update',reporter_update,
      'opportunity_id',opportunity_id,'opportunity_title',opportunity_title,'organisation_id',organisation_id,
      'status',status,'priority',priority,'assigned_to',assigned_to,'assigned_name',assigned_name,
      'created_at',created_at,'case_id',case_id
    ) order by case when p_sort='priority' then case priority when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end end asc nulls last,
      case when p_sort='newest' then created_at end desc nulls last,case when p_sort='oldest' then created_at end asc nulls last,created_at desc,id desc) from page),'[]'::jsonb)
  ) into v_payload;
  return v_payload;
end;
$$;
revoke all on function public.admin_report_queue(text,text,text,text,uuid,boolean,date,date,text,integer,integer) from public, anon;
grant execute on function public.admin_report_queue(text,text,text,text,uuid,boolean,date,date,text,integer,integer) to authenticated;

drop function public.triage_report(uuid,text,text,uuid,text,text);
create function public.triage_report(p_report_id uuid,p_status text,p_priority text,p_assigned_to uuid default null,p_public_response text default null,p_internal_note text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_report public.reports%rowtype; v_organisation_id uuid;
begin
  if not private.can_moderate_content() or p_status not in ('new','under_investigation','awaiting_information','escalated','resolved','dismissed')
    or p_priority not in ('low','medium','high','critical') or char_length(coalesce(p_public_response,''))>2000
    or char_length(coalesce(p_internal_note,''))>2000 then
    raise exception 'moderator permission and valid triage details required' using errcode='42501';
  end if;
  if p_assigned_to is not null and not private.is_active_content_reviewer(p_assigned_to) then
    raise exception 'assignment must target an active authorised platform reviewer' using errcode='42501';
  end if;
  select * into v_report from public.reports where id=p_report_id for update;
  if not found then raise exception 'report is unavailable'; end if;
  if v_report.reporter_id=auth.uid() then raise exception 'reviewers cannot triage their own report' using errcode='42501'; end if;
  v_organisation_id:=v_report.reported_organisation_id;
  if v_report.opportunity_id is not null then
    select coalesce(v_organisation_id,o.organisation_id) into v_organisation_id
      from public.opportunities o where o.id=v_report.opportunity_id;
  end if;
  if p_assigned_to is not null and v_organisation_id is not null and exists(
    select 1 from public.organisation_members m where m.user_id=p_assigned_to and m.organisation_id=v_organisation_id
  ) then raise exception 'assignment conflicts with organisation membership' using errcode='42501'; end if;
  update public.reports set triage_status=p_status, priority=p_priority, assigned_to=p_assigned_to,
    reporter_update=nullif(btrim(p_public_response),''), reviewer_feedback=nullif(btrim(p_internal_note),''),
    triaged_at=statement_timestamp(), triaged_by=auth.uid(),
    status=case when p_status='resolved' then 'resolved'::public.report_status when p_status='dismissed' then 'dismissed'::public.report_status
      when p_status='new' then 'open'::public.report_status else 'reviewing'::public.report_status end,
    reviewed_by=auth.uid(), reviewed_at=statement_timestamp()
  where id=p_report_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'report.triaged','report',p_report_id,jsonb_build_object(
      'from_status',v_report.triage_status,'to_status',p_status,'from_priority',v_report.priority,'to_priority',p_priority,
      'assignment_changed',v_report.assigned_to is distinct from p_assigned_to,
      'assigned_to',p_assigned_to,'previous_assigned_to',v_report.assigned_to
    ));
  insert into public.moderation_decisions(actor_id,opportunity_id,target_type,target_id,action,public_reason,previous_state,resulting_state)
    values(auth.uid(),v_report.opportunity_id,'report',p_report_id,'report_'||p_status,nullif(btrim(p_public_response),''),
      jsonb_build_object('status',v_report.triage_status,'priority',v_report.priority,'assigned_to',v_report.assigned_to),
      jsonb_build_object('status',p_status,'priority',p_priority,'assigned_to',p_assigned_to,'has_internal_note',nullif(btrim(p_internal_note),'') is not null));
  if p_status in ('resolved','dismissed') then
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key)
      values(v_report.reporter_id,v_report.opportunity_id,'system','Report reviewed',
        coalesce(nullif(btrim(p_public_response),''),'Our review team has completed its initial review of your report.'),
        'report-review:'||p_report_id::text||':'||p_status)
      on conflict (dedupe_key) where dedupe_key is not null do nothing;
  end if;
end;
$$;
revoke all on function public.triage_report(uuid,text,text,uuid,text,text) from public, anon;
grant execute on function public.triage_report(uuid,text,text,uuid,text,text) to authenticated;

drop function public.update_moderation_case(uuid,text,text,uuid,text);
create function public.update_moderation_case(p_case_id uuid,p_status text,p_priority text,p_assigned_to uuid default null,p_resolution text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_case public.moderation_cases%rowtype; v_organisation_id uuid;
begin
  if not private.can_moderate_content() or p_status not in ('open','under_investigation','awaiting_information','escalated','resolved','dismissed')
    or p_priority not in ('low','medium','high','critical') or char_length(coalesce(p_resolution,''))>2000 then
    raise exception 'valid moderator case update required' using errcode='42501';
  end if;
  if p_assigned_to is not null and not private.is_active_content_reviewer(p_assigned_to) then
    raise exception 'assignment must target an active authorised platform reviewer' using errcode='42501';
  end if;
  select * into v_case from public.moderation_cases where id=p_case_id for update;
  if not found then raise exception 'case is unavailable'; end if;
  select coalesce(v_case.subject_organisation_id,o.organisation_id) into v_organisation_id
    from public.opportunities o where o.id=v_case.subject_opportunity_id;
  if v_case.subject_organisation_id is not null then v_organisation_id:=v_case.subject_organisation_id; end if;
  if p_assigned_to is not null and v_organisation_id is not null and exists(
    select 1 from public.organisation_members m where m.user_id=p_assigned_to and m.organisation_id=v_organisation_id
  ) then raise exception 'assignment conflicts with organisation membership' using errcode='42501'; end if;
  update public.moderation_cases set status=p_status,priority=p_priority,assigned_to=p_assigned_to,
    resolution_reason=case when p_status in ('resolved','dismissed') then nullif(btrim(p_resolution),'') else null end,
    resolved_at=case when p_status in ('resolved','dismissed') then statement_timestamp() else null end,updated_at=statement_timestamp()
    where id=p_case_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'moderation.case_updated','moderation_case',p_case_id,jsonb_build_object(
      'from_status',v_case.status,'to_status',p_status,'priority',p_priority,
      'assignment_changed',v_case.assigned_to is distinct from p_assigned_to,
      'assigned_to',p_assigned_to,'previous_assigned_to',v_case.assigned_to
    ));
end;
$$;
revoke all on function public.update_moderation_case(uuid,text,text,uuid,text) from public, anon;
grant execute on function public.update_moderation_case(uuid,text,text,uuid,text) to authenticated;

create table private.opportunity_duplicate_reviews (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete restrict,
  candidate_id uuid not null references public.opportunities(id) on delete restrict,
  action text not null check (action in ('dismissed','confirmed_duplicate','related_listing','corrections_requested')),
  canonical_opportunity_id uuid references public.opportunities(id) on delete restrict,
  reviewer_id uuid not null references auth.users(id) on delete restrict,
  note text check (note is null or char_length(note) <= 2000),
  created_at timestamptz not null default statement_timestamp(),
  check (opportunity_id <> candidate_id),
  check (canonical_opportunity_id is null or canonical_opportunity_id in (opportunity_id,candidate_id))
);
create index opportunity_duplicate_reviews_pair_idx on private.opportunity_duplicate_reviews(opportunity_id,candidate_id,created_at desc);
alter table private.opportunity_duplicate_reviews enable row level security;
revoke all on private.opportunity_duplicate_reviews from public, anon, authenticated;

create function public.review_opportunity_duplicate(p_opportunity_id uuid,p_candidate_id uuid,p_action text,p_canonical_opportunity_id uuid default null,p_note text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_orgs uuid[];
begin
  if not private.can_moderate_content() then
    raise exception 'moderator permission required' using errcode='42501';
  end if;
  if p_opportunity_id=p_candidate_id
    or p_action not in ('dismissed','confirmed_duplicate','related_listing','corrections_requested')
    or char_length(coalesce(p_note,''))>2000
    or (p_canonical_opportunity_id is not null and p_canonical_opportunity_id not in (p_opportunity_id,p_candidate_id))
    or (p_action='confirmed_duplicate' and p_canonical_opportunity_id is null)
    or (p_action in ('dismissed','corrections_requested') and p_canonical_opportunity_id is not null) then
    raise exception 'valid duplicate review decision required' using errcode='22023';
  end if;
  perform o.id from public.opportunities o where o.id in (p_opportunity_id,p_candidate_id) order by o.id for update;
  if (select count(*) from public.opportunities o where o.id in (p_opportunity_id,p_candidate_id))<>2 then
    raise exception 'one or both listings are unavailable';
  end if;
  select array_agg(distinct o.organisation_id) filter (where o.organisation_id is not null) into v_orgs
    from public.opportunities o where o.id in (p_opportunity_id,p_candidate_id);
  if exists(select 1 from public.organisation_members m where m.user_id=auth.uid() and m.organisation_id=any(coalesce(v_orgs,'{}'::uuid[]))) then
    raise exception 'reviewers cannot adjudicate listings from an organisation they belong to' using errcode='42501';
  end if;
  insert into private.opportunity_duplicate_reviews(opportunity_id,candidate_id,action,canonical_opportunity_id,reviewer_id,note)
    values(p_opportunity_id,p_candidate_id,p_action,p_canonical_opportunity_id,auth.uid(),nullif(btrim(p_note),'')) returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'opportunity.duplicate_reviewed','opportunity',p_opportunity_id,
      jsonb_build_object('candidate_id',p_candidate_id,'decision',p_action,'canonical_opportunity_id',p_canonical_opportunity_id));
  insert into public.moderation_decisions(actor_id,opportunity_id,target_type,target_id,action,internal_reason,resulting_state)
    values(auth.uid(),p_opportunity_id,'opportunity',p_candidate_id,'duplicate_'||p_action,
      nullif(btrim(p_note),''),jsonb_build_object('canonical_opportunity_id',p_canonical_opportunity_id,'review_id',v_id));
  return v_id;
end;
$$;
revoke all on function public.review_opportunity_duplicate(uuid,uuid,text,uuid,text) from public, anon;
grant execute on function public.review_opportunity_duplicate(uuid,uuid,text,uuid,text) to authenticated;

create function public.admin_opportunity_duplicate_reviews(p_opportunity_id uuid)
returns table(opportunity_id uuid,candidate_id uuid,action text,canonical_opportunity_id uuid,note text,reviewer_name text,created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$ begin
  if not private.can_moderate_content() then raise exception 'moderator permission required' using errcode='42501'; end if;
  return query select r.opportunity_id,r.candidate_id,r.action,r.canonical_opportunity_id,r.note,
    coalesce(nullif(btrim(p.display_name),''),'Reviewer '||left(r.reviewer_id::text,8)),r.created_at
    from private.opportunity_duplicate_reviews r left join public.profiles p on p.user_id=r.reviewer_id
    where r.opportunity_id=p_opportunity_id or r.candidate_id=p_opportunity_id
    order by r.created_at desc,r.id desc limit 100;
end; $$;
revoke all on function public.admin_opportunity_duplicate_reviews(uuid) from public, anon;
grant execute on function public.admin_opportunity_duplicate_reviews(uuid) to authenticated;

-- Privacy request intake only. No account, Storage, notification, or ledger deletion is performed here.
create table private.account_privacy_requests (
  id uuid primary key default gen_random_uuid(),
  subject_user_id uuid not null,
  request_type text not null check (request_type in ('data_access','account_deletion')),
  state text not null default 'requested' check (state in ('requested','under_review','declined','cancelled','completed')),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  reviewed_at timestamptz,
  reviewer_user_id uuid,
  decision_code text check (decision_code is null or decision_code in ('needs_identity_confirmation','duplicate_request','not_actionable','policy_review_required')),
  completed_at timestamptz,
  constraint account_privacy_requests_completion_consistent check ((state = 'completed') = (completed_at is not null))
);

create unique index account_privacy_requests_one_active_per_kind
  on private.account_privacy_requests(subject_user_id, request_type)
  where state in ('requested','under_review');
create index account_privacy_requests_review_queue_idx
  on private.account_privacy_requests(state, created_at, id)
  where state in ('requested','under_review');

create table private.account_privacy_request_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references private.account_privacy_requests(id) on delete restrict,
  actor_user_id uuid,
  event_type text not null check (event_type in ('requested','review_started','declined','cancelled','completed')),
  event_code text check (event_code is null or event_code in ('needs_identity_confirmation','duplicate_request','not_actionable','policy_review_required')),
  created_at timestamptz not null default statement_timestamp()
);
create index account_privacy_request_events_request_idx
  on private.account_privacy_request_events(request_id, created_at, id);

alter table private.account_privacy_requests enable row level security;
alter table private.account_privacy_request_events enable row level security;
revoke all on private.account_privacy_requests, private.account_privacy_request_events from public, anon, authenticated, service_role;

create or replace function private.require_recent_privacy_authentication()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  authentication_epoch bigint;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Authentication required.';
  end if;

  select max((method.value ->> 'timestamp')::bigint)
    into authentication_epoch
  from jsonb_array_elements(case
    when jsonb_typeof((select auth.jwt() -> 'amr')) = 'array' then (select auth.jwt() -> 'amr')
    else '[]'::jsonb end) as method(value)
  where method.value ->> 'method' in ('password','otp','magiclink','oauth','sso','totp')
    and coalesce(method.value ->> 'timestamp','') ~ '^[0-9]{1,12}$'
    and (method.value ->> 'timestamp')::bigint <= floor(extract(epoch from statement_timestamp()))::bigint;

  if authentication_epoch is null
     or authentication_epoch < floor(extract(epoch from statement_timestamp()) - 900)::bigint then
    raise exception using errcode = '42501', message = 'Sign in again to confirm this privacy request.';
  end if;
end;
$$;
revoke all on function private.require_recent_privacy_authentication() from public, anon, authenticated, service_role;

create or replace function public.create_account_privacy_request(
  p_request_type text,
  p_confirmation_text text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  subject_id uuid := (select auth.uid());
  request_id uuid;
  expected_confirmation text;
begin
  if subject_id is null then
    raise exception using errcode = '42501', message = 'Authentication required.';
  end if;
  if p_request_type is null or p_request_type not in ('data_access','account_deletion') then
    raise exception using errcode = '22023', message = 'Unsupported privacy request type.';
  end if;
  perform private.require_recent_privacy_authentication();
  expected_confirmation := case p_request_type
    when 'data_access' then 'REQUEST MY DATA'
    else 'DELETE MY ACCOUNT'
  end;
  if p_confirmation_text is distinct from expected_confirmation then
    raise exception using errcode = '22023', message = 'The confirmation phrase did not match.';
  end if;

  insert into private.account_privacy_requests(subject_user_id, request_type)
  values (subject_id, p_request_type)
  on conflict (subject_user_id, request_type)
    where state in ('requested','under_review')
  do nothing
  returning id into request_id;

  if request_id is null then
    select r.id into request_id
    from private.account_privacy_requests r
    where r.subject_user_id = subject_id
      and r.request_type = p_request_type
      and r.state in ('requested','under_review')
    order by r.created_at desc
    limit 1;
  else
    insert into private.account_privacy_request_events(request_id, actor_user_id, event_type)
    values (request_id, subject_id, 'requested');
  end if;
  return request_id;
end;
$$;

create or replace function public.my_account_privacy_requests()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare subject_id uuid := (select auth.uid());
begin
  if subject_id is null then
    raise exception using errcode = '42501', message = 'Authentication required.';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',r.id,'request_type',r.request_type,'state',r.state,
      'created_at',r.created_at,'updated_at',r.updated_at,
      'reviewed_at',r.reviewed_at,'decision_code',r.decision_code,
      'history',coalesce((select jsonb_agg(jsonb_build_object('event_type',e.event_type,'event_code',e.event_code,'created_at',e.created_at) order by e.created_at,e.id)
        from private.account_privacy_request_events e where e.request_id=r.id),'[]'::jsonb)
    ) order by r.created_at desc, r.id desc)
    from private.account_privacy_requests r
    where r.subject_user_id = subject_id
  ), '[]'::jsonb);
end;
$$;

create or replace function public.cancel_account_privacy_request(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare subject_id uuid := (select auth.uid());
begin
  if subject_id is null then
    raise exception using errcode = '42501', message = 'Authentication required.';
  end if;
  perform private.require_recent_privacy_authentication();
  update private.account_privacy_requests
  set state = 'cancelled', updated_at = statement_timestamp()
  where id = p_request_id
    and subject_user_id = subject_id
    and state in ('requested','under_review');
  if not found then return false; end if;
  insert into private.account_privacy_request_events(request_id, actor_user_id, event_type)
  values (p_request_id, subject_id, 'cancelled');
  return true;
end;
$$;

create or replace function public.admin_list_account_privacy_requests()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role = 'administrator'
  ) then
    raise exception using errcode = '42501', message = 'Administrator access required.';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',r.id,'subject_user_id',r.subject_user_id,'request_type',r.request_type,
      'state',r.state,'created_at',r.created_at,'updated_at',r.updated_at,
      'reviewed_at',r.reviewed_at,'decision_code',r.decision_code
    ) order by r.created_at, r.id)
    from private.account_privacy_requests r
    where r.state in ('requested','under_review')
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_review_account_privacy_request(
  p_request_id uuid,
  p_decision text,
  p_decision_code text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare reviewer_id uuid := (select auth.uid());
        request_row private.account_privacy_requests%rowtype;
begin
  if reviewer_id is null or not exists (
    select 1 from public.user_roles r where r.user_id = reviewer_id and r.role = 'administrator'
  ) then
    raise exception using errcode = '42501', message = 'Administrator access required.';
  end if;
  if p_decision is null or p_decision not in ('under_review','declined') then
    raise exception using errcode = '22023', message = 'Unsupported privacy request decision.';
  end if;
  if p_decision = 'declined' and (p_decision_code is null or p_decision_code not in ('needs_identity_confirmation','duplicate_request','not_actionable','policy_review_required')) then
    raise exception using errcode = '22023', message = 'A permitted decision code is required.';
  end if;
  if p_decision = 'under_review' and p_decision_code is not null then
    raise exception using errcode = '22023', message = 'Review status does not accept a decision code.';
  end if;

  select r.* into request_row
  from private.account_privacy_requests r
  where r.id = p_request_id and r.state in ('requested','under_review')
  for update;
  if not found then return false; end if;
  if p_decision = 'under_review' and request_row.state <> 'requested' then return false; end if;
  if request_row.subject_user_id = reviewer_id then
    raise exception using errcode = '42501', message = 'A requester cannot review their own privacy request.';
  end if;

  update private.account_privacy_requests
  set state = p_decision,
      updated_at = statement_timestamp(),
      reviewed_at = statement_timestamp(),
      reviewer_user_id = reviewer_id,
      decision_code = p_decision_code
  where id = p_request_id;
  insert into private.account_privacy_request_events(request_id, actor_user_id, event_type, event_code)
  values (p_request_id, reviewer_id,
    case p_decision when 'under_review' then 'review_started' else 'declined' end,
    p_decision_code);
  return true;
end;
$$;

revoke all on function public.create_account_privacy_request(text,text) from public, anon, service_role;
revoke all on function public.my_account_privacy_requests() from public, anon, service_role;
revoke all on function public.cancel_account_privacy_request(uuid) from public, anon, service_role;
revoke all on function public.admin_list_account_privacy_requests() from public, anon, service_role;
revoke all on function public.admin_review_account_privacy_request(uuid,text,text) from public, anon, service_role;
grant execute on function public.create_account_privacy_request(text,text) to authenticated;
grant execute on function public.my_account_privacy_requests() to authenticated;
grant execute on function public.cancel_account_privacy_request(uuid) to authenticated;
grant execute on function public.admin_list_account_privacy_requests() to authenticated;
grant execute on function public.admin_review_account_privacy_request(uuid,text,text) to authenticated;

comment on table private.account_privacy_requests is 'Minimal owner-scoped intake and review status for data access and account deletion requests. This table does not execute erasure.';
comment on table private.account_privacy_request_events is 'Append-only privacy-request status history. It contains no free text, contact data, or identity documents.';
comment on function public.create_account_privacy_request(text,text) is 'Creates an idempotent request after a recent signed Supabase authentication factor. Does not delete or restrict the account.';

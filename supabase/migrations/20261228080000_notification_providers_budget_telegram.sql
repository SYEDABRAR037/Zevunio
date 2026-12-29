-- Phase 8.2C. Extend the existing private review outbox without enabling any
-- external provider. Apply only to marker-verified disposable QA.

alter table private.notification_jobs
  drop constraint notification_jobs_channel_check,
  add constraint notification_jobs_channel_check check (channel in ('in_app','email','review_email','whatsapp','telegram')),
  add column priority smallint not null default 50 check (priority between 0 and 100);
alter table private.notification_jobs
  drop constraint notification_jobs_provider_status_check,
  add constraint notification_jobs_provider_status_check check (provider_status in (
    'queued','accepted','delivered','read','failed','suppressed','request','deferred','soft_bounce','hard_bounce','blocked','spam','invalid'
  ));
create index notification_jobs_review_priority_due_idx
  on private.notification_jobs(channel,priority desc,scheduled_for,id)
  where audience_scope in ('platform','organisation') and state='pending';

alter table private.review_communication_preferences
  add column telegram_admin_alerts boolean not null default false,
  add column telegram_organiser_updates boolean not null default false,
  add column telegram_chat_id text,
  add column telegram_linked_at timestamptz,
  add column telegram_opt_in_at timestamptz,
  add constraint review_communication_telegram_chat_check check (telegram_chat_id is null or telegram_chat_id ~ '^-?[0-9]{1,20}$'),
  add constraint review_communication_telegram_link_check check ((telegram_chat_id is null)=(telegram_linked_at is null)),
  add constraint review_communication_telegram_opt_in_check check (telegram_opt_in_at is null or telegram_chat_id is not null),
  add constraint review_communication_telegram_admin_enabled_check check (not telegram_admin_alerts or telegram_chat_id is not null),
  add constraint review_communication_telegram_org_enabled_check check (not telegram_organiser_updates or telegram_chat_id is not null);
create unique index review_communication_telegram_chat_unique
  on private.review_communication_preferences(telegram_chat_id) where telegram_chat_id is not null;

create table private.telegram_link_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash bytea not null unique check (octet_length(token_hash)=32),
  status text not null default 'pending' check (status in ('pending','awaiting_confirmation','connected','expired','cancelled')),
  private_chat_id text check (private_chat_id is null or private_chat_id ~ '^-?[0-9]{1,20}$'),
  created_at timestamptz not null default statement_timestamp(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  confirmed_at timestamptz,
  check (expires_at>created_at),
  check ((status='connected')=(confirmed_at is not null))
);
create unique index telegram_link_one_open_request_per_user_idx
  on private.telegram_link_requests(user_id) where status in ('pending','awaiting_confirmation');
create index telegram_link_requests_expiry_idx on private.telegram_link_requests(expires_at) where status in ('pending','awaiting_confirmation');
alter table private.telegram_link_requests enable row level security;
revoke all on private.telegram_link_requests from public,anon,authenticated,service_role;

create table private.telegram_webhook_updates (
  update_id bigint primary key check (update_id>=0),
  outcome text not null check (outcome in ('linked_waiting_for_confirmation','invalid_or_expired','already_linked','unsupported_update')),
  received_at timestamptz not null default statement_timestamp()
);
alter table private.telegram_webhook_updates enable row level security;
revoke all on private.telegram_webhook_updates from public,anon,authenticated,service_role;

create table private.brevo_status_events (
  event_key text primary key check (char_length(event_key) between 1 and 128),
  provider_message_id text not null check (char_length(provider_message_id) between 1 and 200),
  status text not null check (status in ('request','delivered','hard_bounce','soft_bounce','blocked','spam','invalid','deferred')),
  received_at timestamptz not null default statement_timestamp()
);
alter table private.brevo_status_events enable row level security;
revoke all on private.brevo_status_events from public,anon,authenticated,service_role;

create table private.notification_email_budget_settings (
  singleton boolean primary key default true check (singleton),
  daily_limit integer not null default 300 check (daily_limit between 1 and 10000),
  safety_headroom integer not null default 30 check (safety_headroom>=0 and safety_headroom<daily_limit),
  updated_at timestamptz not null default statement_timestamp()
);
insert into private.notification_email_budget_settings(singleton,daily_limit,safety_headroom) values (true,300,30);
alter table private.notification_email_budget_settings enable row level security;
revoke all on private.notification_email_budget_settings from public,anon,authenticated,service_role;

create table private.notification_email_budget_days (
  budget_day date primary key,
  daily_limit integer not null check (daily_limit between 1 and 10000),
  safety_headroom integer not null check (safety_headroom>=0 and safety_headroom<daily_limit),
  submission_attempts integer not null default 0 check (submission_attempts>=0),
  provider_accepted integer not null default 0 check (provider_accepted>=0 and provider_accepted<=submission_attempts),
  updated_at timestamptz not null default statement_timestamp()
);
alter table private.notification_email_budget_days enable row level security;
revoke all on private.notification_email_budget_days from public,anon,authenticated,service_role;

create table private.notification_email_budget_attempts (
  job_id uuid not null references private.notification_jobs(id) on delete cascade,
  claim_token uuid not null,
  budget_day date not null references private.notification_email_budget_days(budget_day) on delete cascade,
  outcome text not null default 'reserved' check (outcome in ('reserved','accepted','failed_or_ambiguous')),
  created_at timestamptz not null default statement_timestamp(),
  primary key(job_id,claim_token)
);
alter table private.notification_email_budget_attempts enable row level security;
revoke all on private.notification_email_budget_attempts from public,anon,authenticated,service_role;

create or replace function public.notification_worker_set_email_budget_config(p_daily_limit integer,p_safety_headroom integer)
returns void language plpgsql security definer set search_path=''
as $$ begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  if p_daily_limit not between 1 and 10000 or p_safety_headroom<0 or p_safety_headroom>=p_daily_limit then raise exception 'invalid email budget configuration'; end if;
  update private.notification_email_budget_settings set daily_limit=p_daily_limit,safety_headroom=p_safety_headroom,updated_at=statement_timestamp() where singleton;
end; $$;
revoke all on function public.notification_worker_set_email_budget_config(integer,integer) from public,anon,authenticated;
grant execute on function public.notification_worker_set_email_budget_config(integer,integer) to service_role;

create or replace function public.notification_worker_reserve_email_budget(p_job_id uuid,p_claim_token uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_day date:=(statement_timestamp() at time zone 'Asia/Kolkata')::date; v_job private.notification_jobs%rowtype;
  v_limit integer; v_headroom integer; v_attempts integer;
begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  select * into v_job from private.notification_jobs where id=p_job_id for update;
  if not found or v_job.channel not in ('email','review_email') or v_job.state<>'processing' or v_job.lease_token is distinct from p_claim_token
    or v_job.lease_expires_at<statement_timestamp() then raise exception 'review email lease is stale' using errcode='40001'; end if;
  if exists(select 1 from private.notification_email_budget_attempts a where a.job_id=p_job_id and a.claim_token=p_claim_token) then return true; end if;
  select daily_limit,safety_headroom into v_limit,v_headroom from private.notification_email_budget_settings where singleton;
  insert into private.notification_email_budget_days(budget_day,daily_limit,safety_headroom)
    values(v_day,v_limit,v_headroom) on conflict(budget_day) do nothing;
  update private.notification_email_budget_days set daily_limit=v_limit,safety_headroom=v_headroom,updated_at=statement_timestamp()
    where budget_day=v_day;
  select d.daily_limit,d.safety_headroom,d.submission_attempts into v_limit,v_headroom,v_attempts
    from private.notification_email_budget_days d where d.budget_day=v_day for update;
  if v_attempts>=greatest(0,v_limit-v_headroom) then return false; end if;
  update private.notification_email_budget_days set submission_attempts=submission_attempts+1,updated_at=statement_timestamp() where budget_day=v_day;
  insert into private.notification_email_budget_attempts(job_id,claim_token,budget_day) values(p_job_id,p_claim_token,v_day);
  return true;
end; $$;
revoke all on function public.notification_worker_reserve_email_budget(uuid,uuid) from public,anon,authenticated;
grant execute on function public.notification_worker_reserve_email_budget(uuid,uuid) to service_role;

create or replace function public.notification_worker_record_email_budget_attempt(p_job_id uuid,p_claim_token uuid,p_accepted boolean)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_day date;
begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  update private.notification_email_budget_attempts set outcome=case when p_accepted then 'accepted' else 'failed_or_ambiguous' end
    where job_id=p_job_id and claim_token=p_claim_token and outcome='reserved' returning budget_day into v_day;
  if v_day is null then return false; end if;
  if p_accepted then update private.notification_email_budget_days set provider_accepted=provider_accepted+1,updated_at=statement_timestamp() where budget_day=v_day; end if;
  return true;
end; $$;
revoke all on function public.notification_worker_record_email_budget_attempt(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.notification_worker_record_email_budget_attempt(uuid,uuid,boolean) to service_role;

create or replace function public.notification_worker_defer_review_communication(p_job_id uuid,p_claim_token uuid,p_reason text,p_delay_seconds integer default null)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_job private.notification_jobs%rowtype; v_next timestamptz;
begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  if p_reason not in ('email_budget_exhausted','email_rate_limited','telegram_rate_limited') then raise exception 'invalid delivery deferral reason'; end if;
  if p_delay_seconds is not null and p_delay_seconds not between 1 and 3600 then raise exception 'invalid delivery deferral interval'; end if;
  select * into v_job from private.notification_jobs where id=p_job_id for update;
  if not found or v_job.state<>'processing' or v_job.lease_token is distinct from p_claim_token or v_job.lease_expires_at<statement_timestamp() then
    raise exception 'review delivery lease is stale' using errcode='40001'; end if;
  v_next:=case when p_reason='email_budget_exhausted'
    then (((statement_timestamp() at time zone 'Asia/Kolkata')::date+1)::timestamp at time zone 'Asia/Kolkata')
    else statement_timestamp()+make_interval(secs=>coalesce(p_delay_seconds,60)) end;
  update private.notification_jobs set state='pending',provider_status='queued',scheduled_for=v_next,
    attempts=greatest(0,attempts-1),lease_token=null,lease_expires_at=null,last_error_code=p_reason,updated_at=statement_timestamp()
    where id=p_job_id;
  return true;
end; $$;
revoke all on function public.notification_worker_defer_review_communication(uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.notification_worker_defer_review_communication(uuid,uuid,text,integer) to service_role;

create or replace function public.notification_worker_finish_email_provider(p_job_id uuid,p_claim_token uuid,p_result text,p_provider_message_id text default null,p_error_code text default null)
returns text language plpgsql security definer set search_path=''
as $$
declare v_job private.notification_jobs%rowtype; v_next timestamptz;
begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  if p_result not in ('accepted','retryable_failure','permanent_failure')
    or (p_error_code is not null and p_error_code !~ '^[a-z0-9_]{2,60}$') then raise exception 'invalid email provider outcome'; end if;
  if p_result='accepted' and (p_provider_message_id is null or char_length(p_provider_message_id) not between 1 and 200) then raise exception 'provider message identifier required'; end if;
  select * into v_job from private.notification_jobs where id=p_job_id for update;
  if not found or v_job.channel not in ('email','review_email') or v_job.state<>'processing' or v_job.lease_token is distinct from p_claim_token
    or v_job.lease_expires_at<statement_timestamp() then raise exception 'email delivery lease is stale' using errcode='40001'; end if;
  if p_result='accepted' then
    update private.notification_jobs set state='accepted',provider_status='accepted',provider_message_id=p_provider_message_id,
      provider_accepted_at=statement_timestamp(),lease_token=null,lease_expires_at=null,last_error_code=null,updated_at=statement_timestamp() where id=p_job_id;
    return 'accepted';
  elsif p_result='permanent_failure' or v_job.attempts>=6 then
    update private.notification_jobs set state='failed',provider_status='failed',lease_token=null,lease_expires_at=null,
      last_error_code=coalesce(p_error_code,'email_provider_permanent_failure'),updated_at=statement_timestamp() where id=p_job_id;
    return 'failed';
  else
    v_next:=statement_timestamp()+least(interval '1 hour',interval '30 seconds'*power(2,greatest(v_job.attempts-1,0)));
    update private.notification_jobs set state='pending',provider_status='queued',scheduled_for=v_next,lease_token=null,lease_expires_at=null,
      last_error_code=coalesce(p_error_code,'email_provider_temporary_failure'),updated_at=statement_timestamp() where id=p_job_id;
    return 'retrying';
  end if;
end; $$;
revoke all on function public.notification_worker_finish_email_provider(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.notification_worker_finish_email_provider(uuid,uuid,text,text,text) to service_role;

create or replace function public.get_notification_email_budget_status()
returns table(budget_day date,daily_limit integer,safety_headroom integer,submission_attempts integer,provider_accepted integer,
  estimated_remaining integer,is_estimate boolean,queued integer,failed_or_retrying integer)
language plpgsql stable security definer set search_path=''
as $$
declare v_day date:=(statement_timestamp() at time zone 'Asia/Kolkata')::date;
begin
  if auth.uid() is null or not private.has_role('administrator') or private.user_has_active_restriction(auth.uid(),'account_access') then
    raise exception 'administrator access required' using errcode='42501'; end if;
  return query select v_day,coalesce(d.daily_limit,s.daily_limit),coalesce(d.safety_headroom,s.safety_headroom),coalesce(d.submission_attempts,0),coalesce(d.provider_accepted,0),
    greatest(0,coalesce(d.daily_limit,s.daily_limit)-coalesce(d.safety_headroom,s.safety_headroom)-coalesce(d.submission_attempts,0)),true,
    (select count(*)::integer from private.notification_jobs j where j.channel in ('email','review_email') and j.state in ('pending','processing')),
    (select count(*)::integer from private.notification_jobs j where j.channel in ('email','review_email') and j.state in ('failed','pending') and j.last_error_code is not null)
    from private.notification_email_budget_settings s left join private.notification_email_budget_days d on d.budget_day=v_day where s.singleton;
end; $$;
revoke all on function public.get_notification_email_budget_status() from public,anon;
grant execute on function public.get_notification_email_budget_status() to authenticated;

create or replace function public.start_telegram_link()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_token text; v_request private.telegram_link_requests%rowtype;
begin
  if v_uid is null or private.user_has_active_restriction(v_uid,'account_access')
    or (not exists(select 1 from public.user_roles r where r.user_id=v_uid and r.role in ('administrator','moderator','organiser'))
      and not exists(select 1 from public.organisation_members m where m.user_id=v_uid)) then raise exception 'authorised account required' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,0));
  if exists(select 1 from private.review_communication_preferences p where p.user_id=v_uid and p.telegram_chat_id is not null) then
    raise exception 'disconnect the current Telegram account before starting another link'; end if;
  update private.telegram_link_requests set status='expired' where user_id=v_uid and status in ('pending','awaiting_confirmation') and expires_at<=statement_timestamp();
  update private.telegram_link_requests set status='cancelled' where user_id=v_uid and status in ('pending','awaiting_confirmation');
  v_token:=encode(extensions.gen_random_bytes(32),'hex');
  insert into private.telegram_link_requests(user_id,token_hash,expires_at)
    values(v_uid,extensions.digest(convert_to(v_token,'UTF8'),'sha256'),statement_timestamp()+interval '10 minutes') returning * into v_request;
  return jsonb_build_object('token',v_token,'expires_at',v_request.expires_at);
end; $$;
revoke all on function public.start_telegram_link() from public,anon;
grant execute on function public.start_telegram_link() to authenticated;

create or replace function public.capture_telegram_link_start(p_update_id bigint,p_token text,p_private_chat_id text,p_is_private boolean)
returns text language plpgsql security definer set search_path=''
as $$
declare v_req private.telegram_link_requests%rowtype; v_inserted boolean;
begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  if p_update_id is null or p_update_id<0 or p_is_private is distinct from true or p_private_chat_id is null
    or p_private_chat_id !~ '^-?[0-9]{1,20}$' or p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'invalid Telegram link update'; end if;
  insert into private.telegram_webhook_updates(update_id,outcome) values(p_update_id,'unsupported_update') on conflict do nothing;
  if not found then return 'duplicate'; end if;
  select * into v_req from private.telegram_link_requests where token_hash=extensions.digest(convert_to(p_token,'UTF8'),'sha256') for update;
  if not found or v_req.status<>'pending' or v_req.expires_at<=statement_timestamp() then
    if found and v_req.status='pending' then update private.telegram_link_requests set status='expired' where id=v_req.id; end if;
    update private.telegram_webhook_updates set outcome='invalid_or_expired' where update_id=p_update_id; return 'invalid_or_expired';
  end if;
  if exists(select 1 from private.review_communication_preferences p where p.user_id=v_req.user_id and p.telegram_chat_id is not null) then
    update private.telegram_link_requests set status='cancelled' where id=v_req.id;
    update private.telegram_webhook_updates set outcome='already_linked' where update_id=p_update_id; return 'already_linked';
  end if;
  update private.telegram_link_requests set status='awaiting_confirmation',private_chat_id=p_private_chat_id where id=v_req.id;
  update private.telegram_webhook_updates set outcome='linked_waiting_for_confirmation' where update_id=p_update_id;
  return 'linked_waiting_for_confirmation';
end; $$;
revoke all on function public.capture_telegram_link_start(bigint,text,text,boolean) from public,anon,authenticated;
grant execute on function public.capture_telegram_link_start(bigint,text,text,boolean) to service_role;

create or replace function public.notification_telegram_record_ignored_update(p_update_id bigint)
returns boolean language plpgsql security definer set search_path=''
as $$ begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  if p_update_id is null or p_update_id<0 then raise exception 'invalid Telegram update identifier'; end if;
  insert into private.telegram_webhook_updates(update_id,outcome) values(p_update_id,'unsupported_update') on conflict do nothing;
  return found;
end; $$;
revoke all on function public.notification_telegram_record_ignored_update(bigint) from public,anon,authenticated;
grant execute on function public.notification_telegram_record_ignored_update(bigint) to service_role;

create or replace function public.get_telegram_link_status()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_p private.review_communication_preferences%rowtype; v_r private.telegram_link_requests%rowtype;
begin
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  select * into v_p from private.review_communication_preferences where user_id=v_uid;
  select * into v_r from private.telegram_link_requests where user_id=v_uid order by created_at desc,id desc limit 1;
  return jsonb_build_object('connected',v_p.telegram_chat_id is not null,'linked_at',v_p.telegram_linked_at,
    'admin_alerts',coalesce(v_p.telegram_admin_alerts,false),'organiser_updates',coalesce(v_p.telegram_organiser_updates,false),
    'link_status',case when v_r.id is null then 'not_started' when v_r.expires_at<=statement_timestamp() and v_r.status in ('pending','awaiting_confirmation') then 'expired' else v_r.status end,
    'expires_at',case when v_r.status in ('pending','awaiting_confirmation') then v_r.expires_at else null end);
end; $$;
revoke all on function public.get_telegram_link_status() from public,anon;
grant execute on function public.get_telegram_link_status() to authenticated;

create or replace function public.confirm_telegram_link(p_opt_in boolean)
returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_req private.telegram_link_requests%rowtype;
begin
  if v_uid is null or p_opt_in is distinct from true or private.user_has_active_restriction(v_uid,'account_access') then raise exception 'authenticated opt-in is required' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,0));
  select * into v_req from private.telegram_link_requests where user_id=v_uid and status='awaiting_confirmation' and expires_at>statement_timestamp()
    order by created_at desc,id desc limit 1 for update;
  if not found then raise exception 'Telegram link request expired or unavailable'; end if;
  if exists(select 1 from private.review_communication_preferences p where p.user_id=v_uid and p.telegram_chat_id is not null) then raise exception 'Telegram is already connected'; end if;
  insert into private.review_communication_preferences(user_id,telegram_chat_id,telegram_linked_at,telegram_opt_in_at)
    values(v_uid,v_req.private_chat_id,statement_timestamp(),statement_timestamp())
    on conflict(user_id) do update set telegram_chat_id=excluded.telegram_chat_id,telegram_linked_at=excluded.telegram_linked_at,telegram_opt_in_at=excluded.telegram_opt_in_at;
  update private.telegram_link_requests set status='connected',confirmed_at=statement_timestamp(),consumed_at=statement_timestamp() where id=v_req.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_uid,'notification.telegram_connected','telegram_link',v_req.id,'{}'::jsonb);
end; $$;
revoke all on function public.confirm_telegram_link(boolean) from public,anon;
grant execute on function public.confirm_telegram_link(boolean) to authenticated;

create or replace function public.disconnect_telegram()
returns void language plpgsql security definer set search_path=''
as $$ declare v_uid uuid:=auth.uid();
begin
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  update private.review_communication_preferences set telegram_chat_id=null,telegram_linked_at=null,telegram_opt_in_at=null,
    telegram_admin_alerts=false,telegram_organiser_updates=false where user_id=v_uid;
  update private.telegram_link_requests set status='cancelled' where user_id=v_uid and status in ('pending','awaiting_confirmation');
  update private.notification_jobs set state='cancelled',provider_status='suppressed',lease_token=null,lease_expires_at=null,
    last_error_code='telegram_disconnected',updated_at=statement_timestamp()
    where recipient_user_id=v_uid and channel='telegram' and audience_scope in ('platform','organisation') and state in ('pending','processing');
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_uid,'notification.telegram_disconnected','user',v_uid,'{}'::jsonb);
end; $$;
revoke all on function public.disconnect_telegram() from public,anon;
grant execute on function public.disconnect_telegram() to authenticated;

create or replace function public.create_telegram_test_notification()
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_scope text; v_opportunity uuid; v_admin_enabled boolean:=false; v_organiser_enabled boolean:=false; v_path text;
begin
  if v_uid is null or private.user_has_active_restriction(v_uid,'account_access') then
    raise exception 'active authenticated account required' using errcode='42501';
  end if;
  if private.has_role('administrator') or private.has_role('moderator') then
    select coalesce(p.telegram_admin_alerts,false) and p.telegram_chat_id is not null and p.telegram_opt_in_at is not null,
      coalesce(p.telegram_organiser_updates,false) and p.telegram_chat_id is not null and p.telegram_opt_in_at is not null
      into v_admin_enabled,v_organiser_enabled from private.review_communication_preferences p where p.user_id=v_uid;
    if v_admin_enabled then
      v_scope:='platform';
      select o.id into v_opportunity from public.opportunities o where o.organisation_id is not null order by o.id limit 1;
      v_path:='/admin/organiser-opportunities';
    elsif v_organiser_enabled then
      v_scope:='organisation';
      select o.id into v_opportunity from public.opportunities o join public.organisation_members m on m.organisation_id=o.organisation_id
        where m.user_id=v_uid and m.permission in ('owner','admin','publisher','editor') order by o.id limit 1;
      v_path:='/organiser/dashboard';
    end if;
  else
    v_scope:='organisation';
    select coalesce(p.telegram_organiser_updates,false) and p.telegram_chat_id is not null and p.telegram_opt_in_at is not null into v_organiser_enabled
      from private.review_communication_preferences p where p.user_id=v_uid;
    select o.id into v_opportunity from public.opportunities o join public.organisation_members m on m.organisation_id=o.organisation_id
      where m.user_id=v_uid and m.permission in ('owner','admin','publisher','editor') order by o.id limit 1;
    v_path:='/organiser/dashboard';
  end if;
  if coalesce(v_admin_enabled,false) is not true and coalesce(v_organiser_enabled,false) is not true then raise exception 'Telegram must be connected and enabled for this account'; end if;
  if v_opportunity is null then raise exception 'an authorised organisation opportunity is required'; end if;
  insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,
    scheduled_for,audience_scope,template_key,priority)
  values(v_uid,v_opportunity,'review_submission','telegram','Synthetic Zevunio Telegram test',
    'This is a private synthetic test message requested from your Zevunio account. No event decision was performed.',v_path,
    'telegram-test:'||v_uid::text||':'||extensions.gen_random_uuid()::text,statement_timestamp(),v_scope,
    case when v_scope='platform' then 'admin_new_submission' else 'organiser_submission_received' end,90);
  return true;
end; $$;
revoke all on function public.create_telegram_test_notification() from public,anon;
grant execute on function public.create_telegram_test_notification() to authenticated;

create or replace function public.save_telegram_notification_preferences(p_admin_alerts boolean,p_organiser_updates boolean)
returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null or private.user_has_active_restriction(v_uid,'account_access') then raise exception 'authenticated account required' using errcode='42501'; end if;
  if p_admin_alerts and not exists(select 1 from public.user_roles r where r.user_id=v_uid and r.role in ('administrator','moderator')) then
    raise exception 'platform reviewer role required' using errcode='42501'; end if;
  if p_organiser_updates and not exists(select 1 from public.organisation_members m where m.user_id=v_uid and m.permission in ('owner','admin','publisher','editor')) then
    raise exception 'active organisation publisher membership required' using errcode='42501'; end if;
  if (p_admin_alerts or p_organiser_updates) and not exists(select 1 from private.review_communication_preferences p
    where p.user_id=v_uid and p.telegram_chat_id is not null and p.telegram_opt_in_at is not null) then raise exception 'Telegram must be connected with explicit opt-in'; end if;
  insert into private.review_communication_preferences(user_id,telegram_admin_alerts,telegram_organiser_updates)
    values(v_uid,p_admin_alerts,p_organiser_updates) on conflict(user_id) do update set telegram_admin_alerts=excluded.telegram_admin_alerts,
      telegram_organiser_updates=excluded.telegram_organiser_updates;
  if not p_admin_alerts and not p_organiser_updates then
    update private.notification_jobs set state='cancelled',provider_status='suppressed',lease_token=null,lease_expires_at=null,
      last_error_code='telegram_preference_disabled',updated_at=statement_timestamp()
      where recipient_user_id=v_uid and channel='telegram' and state in ('pending','processing');
  end if;
end; $$;
revoke all on function public.save_telegram_notification_preferences(boolean,boolean) from public,anon;
grant execute on function public.save_telegram_notification_preferences(boolean,boolean) to authenticated;

create or replace function public.notification_worker_apply_brevo_status(p_event_key text,p_provider_message_id text,p_status text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_job_id uuid; v_next_status text;
begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  if p_event_key is null or char_length(p_event_key) not between 1 and 128 or p_provider_message_id is null
    or char_length(p_provider_message_id) not between 1 and 200 or p_status not in ('request','delivered','hard_bounce','soft_bounce','blocked','spam','invalid','deferred') then raise exception 'invalid Brevo status'; end if;
  insert into private.brevo_status_events(event_key,provider_message_id,status) values(p_event_key,p_provider_message_id,p_status) on conflict do nothing;
  if not found then return false; end if;
  v_next_status:=case when p_status='delivered' then 'delivered' when p_status in ('hard_bounce','soft_bounce','blocked','spam','invalid') then 'failed' else p_status end;
  select id into v_job_id from private.notification_jobs where channel in ('email','review_email')
    and provider_message_id=p_provider_message_id and state in ('accepted','delivered','failed') for update;
  if v_job_id is not null then
    update private.notification_jobs set state=case when state='delivered' then 'delivered' when v_next_status='failed' then 'failed' when v_next_status='delivered' then 'delivered' else state end,
      provider_status=case when state='delivered' then 'delivered' else v_next_status end,
      provider_delivered_at=case when v_next_status='delivered' then coalesce(provider_delivered_at,statement_timestamp()) else provider_delivered_at end,
      last_error_code=case when state='delivered' then null when v_next_status='failed' then 'email_delivery_failed' else last_error_code end,
      updated_at=statement_timestamp() where id=v_job_id;
  end if;
  return true;
end; $$;
revoke all on function public.notification_worker_apply_brevo_status(text,text,text) from public,anon,authenticated;
grant execute on function public.notification_worker_apply_brevo_status(text,text,text) to service_role;

create or replace function public.get_manual_whatsapp_review_preview(p_job_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_job private.notification_jobs%rowtype; v_org uuid; v_contact record;
begin
  if v_uid is null or not private.has_role('administrator') or private.user_has_active_restriction(v_uid,'account_access') then
    raise exception 'administrator access required' using errcode='42501'; end if;
  select * into v_job from private.notification_jobs where id=p_job_id and audience_scope='organisation'
    and channel in ('review_email','whatsapp','telegram') order by created_at desc limit 1;
  if not found then return jsonb_build_object('available',false,'reason','not_an_organisation_review_message'); end if;
  select o.organisation_id into v_org from public.opportunities o where o.id=v_job.opportunity_id;
  if v_org is null then return jsonb_build_object('available',false,'reason','organisation_not_available'); end if;
  select p.whatsapp_e164,p.whatsapp_verified_at,p.whatsapp_consent_at into v_contact
    from private.review_communication_preferences p join public.organisation_members m on m.user_id=p.user_id
    where p.user_id=v_job.recipient_user_id and m.organisation_id=v_org and m.permission in ('owner','admin')
      and p.whatsapp_verified_at is not null and p.whatsapp_consent_at is not null and p.whatsapp_organiser_updates
    limit 1;
  if v_contact.whatsapp_e164 is null then return jsonb_build_object('available',false,'reason','no_verified_consented_owner_contact'); end if;
  return jsonb_build_object('available',true,'recipient_masked',left(v_contact.whatsapp_e164,3)||'****'||right(v_contact.whatsapp_e164,2),
    'contact_status','verified_with_transactional_consent','message','Hello, there is an event review update in Zevunio. Please open your organisation workspace to review it.');
end; $$;
revoke all on function public.get_manual_whatsapp_review_preview(uuid) from public,anon;
grant execute on function public.get_manual_whatsapp_review_preview(uuid) to authenticated;

create or replace function public.prepare_manual_whatsapp_review(p_job_id uuid)
returns table(phone_e164 text,message text) language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_job private.notification_jobs%rowtype; v_org uuid; v_phone text;
begin
  if v_uid is null or not private.has_role('administrator') or private.user_has_active_restriction(v_uid,'account_access') then
    raise exception 'administrator access required' using errcode='42501'; end if;
  select * into v_job from private.notification_jobs where id=p_job_id and audience_scope='organisation' and channel in ('review_email','whatsapp','telegram');
  if not found then raise exception 'organisation review message unavailable'; end if;
  select o.organisation_id into v_org from public.opportunities o where o.id=v_job.opportunity_id;
  select p.whatsapp_e164 into v_phone from private.review_communication_preferences p
    join public.organisation_members m on m.user_id=p.user_id
    where p.user_id=v_job.recipient_user_id and m.organisation_id=v_org and m.permission in ('owner','admin')
      and p.whatsapp_verified_at is not null and p.whatsapp_consent_at is not null and p.whatsapp_organiser_updates limit 1;
  if v_phone is null then raise exception 'no verified consented organisation owner contact'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_uid,'notification.manual_whatsapp_prepared','notification_job',v_job.id,jsonb_build_object('channel','manual_whatsapp'));
  return query select v_phone,'Hello, there is an event review update in Zevunio. Please open your organisation workspace to review it.'::text;
end; $$;
revoke all on function public.prepare_manual_whatsapp_review(uuid) from public,anon;
grant execute on function public.prepare_manual_whatsapp_review(uuid) to authenticated;

create or replace function public.get_review_communication_preferences()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_p private.review_communication_preferences%rowtype; v_email_verified boolean; v_email text;
begin
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  if not exists(select 1 from public.user_roles r where r.user_id=v_uid and r.role in ('administrator','moderator','organiser'))
    and not exists(select 1 from public.organisation_members m where m.user_id=v_uid) then raise exception 'review or organiser account required' using errcode='42501'; end if;
  select * into v_p from private.review_communication_preferences where user_id=v_uid;
  select u.email_confirmed_at is not null,u.email into v_email_verified,v_email from auth.users u where u.id=v_uid;
  return jsonb_build_object(
    'email_admin_alerts',coalesce(v_p.email_admin_alerts,false),'email_organiser_updates',coalesce(v_p.email_organiser_updates,false),
    'whatsapp_admin_alerts',coalesce(v_p.whatsapp_admin_alerts,false),'whatsapp_organiser_updates',coalesce(v_p.whatsapp_organiser_updates,false),
    'telegram_admin_alerts',coalesce(v_p.telegram_admin_alerts,false),'telegram_organiser_updates',coalesce(v_p.telegram_organiser_updates,false),
    'telegram_connected',v_p.telegram_chat_id is not null,'telegram_linked_at',v_p.telegram_linked_at,
    'telegram_opted_in',v_p.telegram_opt_in_at is not null,
    'receive_resubmissions',coalesce(v_p.receive_resubmissions,true),'receive_revisions',coalesce(v_p.receive_revisions,true),
    'receive_cancellations',coalesce(v_p.receive_cancellations,true),'daily_pending_summary',coalesce(v_p.daily_pending_summary,false),
    'email_verified',coalesce(v_email_verified,false),
    'email_masked',case when coalesce(v_email_verified,false) and v_email is not null then left(v_email,1)||'***@'||split_part(v_email,'@',2) else null end,
    'whatsapp_masked',case when v_p.whatsapp_e164 is not null then left(v_p.whatsapp_e164,3)||'****'||right(v_p.whatsapp_e164,2) else null end,
    'whatsapp_verified',v_p.whatsapp_verified_at is not null,'whatsapp_consented',v_p.whatsapp_consent_at is not null,
    'whatsapp_provider_state','mock_only_unavailable_for_live_delivery');
end; $$;
revoke all on function public.get_review_communication_preferences() from public,anon;
grant execute on function public.get_review_communication_preferences() to authenticated;

create or replace function private.enqueue_review_communication(
  p_user_id uuid,p_opportunity_id uuid,p_kind text,p_scope text,p_title text,p_body text,p_target_path text,p_dedupe text,p_template text
)
returns integer language plpgsql security definer set search_path=''
as $$
declare v_p private.review_communication_preferences%rowtype; v_email text; v_confirmed boolean; v_count integer:=0; v_priority smallint;
begin
  if p_kind not in ('review_submission','review_resubmission','review_revision','review_decision','review_cancellation','review_summary')
    or p_scope not in ('platform','organisation') or p_title is null or char_length(p_title) not between 1 and 160
    or p_body is null or char_length(p_body) not between 1 and 1000 or p_target_path not like '/%' or p_target_path like '//%'
    or p_dedupe is null or char_length(p_dedupe) not between 1 and 200 then raise exception 'invalid review communication'; end if;
  select * into v_p from private.review_communication_preferences where user_id=p_user_id;
  if (p_kind='review_resubmission' and not coalesce(v_p.receive_resubmissions,true))
    or (p_kind='review_revision' and not coalesce(v_p.receive_revisions,true))
    or (p_kind='review_cancellation' and not coalesce(v_p.receive_cancellations,true)) then return 0; end if;
  select u.email,u.email_confirmed_at is not null into v_email,v_confirmed from auth.users u
    where u.id=p_user_id and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp());
  v_priority:=case when p_kind='review_summary' then 15 when p_scope='platform' then 90 else 70 end;
  if p_scope='platform' then
    if not exists(select 1 from public.user_roles r where r.user_id=p_user_id and r.role in ('administrator','moderator'))
      or private.user_has_active_restriction(p_user_id,'account_access') then return 0; end if;
    if coalesce(v_p.email_admin_alerts,false) and coalesce(v_confirmed,false) and v_email is not null then
      insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for,audience_scope,template_key,priority)
      values(p_user_id,p_opportunity_id,p_kind,'review_email',p_title,p_body,p_target_path,p_dedupe,statement_timestamp(),'platform',p_template,v_priority)
      on conflict(dedupe_key,channel) do nothing; v_count:=v_count+1;
    end if;
    if p_kind<>'review_summary' and coalesce(v_p.whatsapp_admin_alerts,false) and v_p.whatsapp_verified_at is not null and v_p.whatsapp_consent_at is not null and v_p.whatsapp_e164 is not null then
      insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for,audience_scope,template_key,priority)
      values(p_user_id,p_opportunity_id,p_kind,'whatsapp',p_title,p_body,p_target_path,p_dedupe,statement_timestamp(),'platform',p_template,v_priority)
      on conflict(dedupe_key,channel) do nothing; v_count:=v_count+1;
    end if;
    if coalesce(v_p.telegram_admin_alerts,false) and v_p.telegram_chat_id is not null and v_p.telegram_opt_in_at is not null then
      insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for,audience_scope,template_key,priority)
      values(p_user_id,p_opportunity_id,p_kind,'telegram',p_title,p_body,p_target_path,p_dedupe,statement_timestamp(),'platform',p_template,v_priority)
      on conflict(dedupe_key,channel) do nothing; v_count:=v_count+1;
    end if;
  else
    if private.user_has_active_restriction(p_user_id,'account_access')
      or not exists(select 1 from public.organisation_members m where m.organisation_id=(select o.organisation_id from public.opportunities o where o.id=p_opportunity_id)
      and m.user_id=p_user_id and m.permission in ('owner','admin','publisher','editor')) then return 0; end if;
    if coalesce(v_p.email_organiser_updates,false) and coalesce(v_confirmed,false) and v_email is not null then
      insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for,audience_scope,template_key,priority)
      values(p_user_id,p_opportunity_id,p_kind,'review_email',p_title,p_body,p_target_path,p_dedupe,statement_timestamp(),'organisation',p_template,v_priority)
      on conflict(dedupe_key,channel) do nothing; v_count:=v_count+1;
    end if;
    if coalesce(v_p.whatsapp_organiser_updates,false) and v_p.whatsapp_verified_at is not null and v_p.whatsapp_consent_at is not null and v_p.whatsapp_e164 is not null then
      insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for,audience_scope,template_key,priority)
      values(p_user_id,p_opportunity_id,p_kind,'whatsapp',p_title,p_body,p_target_path,p_dedupe,statement_timestamp(),'organisation',p_template,v_priority)
      on conflict(dedupe_key,channel) do nothing; v_count:=v_count+1;
    end if;
    if coalesce(v_p.telegram_organiser_updates,false) and v_p.telegram_chat_id is not null and v_p.telegram_opt_in_at is not null then
      insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for,audience_scope,template_key,priority)
      values(p_user_id,p_opportunity_id,p_kind,'telegram',p_title,p_body,p_target_path,p_dedupe,statement_timestamp(),'organisation',p_template,v_priority)
      on conflict(dedupe_key,channel) do nothing; v_count:=v_count+1;
    end if;
  end if;
  return v_count;
end; $$;
revoke all on function private.enqueue_review_communication(uuid,uuid,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;

-- Preserve the already-validated event-transition bodies and widen only their
-- member preference predicate so Telegram-only members are not skipped.
do $migration$
declare v_name text; v_definition text; v_updated text;
begin
  foreach v_name in array array[
    'private.notify_organiser_submission_transition()',
    'private.notify_organiser_moderation_decision()',
    'private.notify_organiser_revision_submission()'
  ] loop
    v_definition:=pg_get_functiondef(v_name::regprocedure);
    v_updated:=regexp_replace(v_definition,
      '(p\.email_organiser_updates[[:space:]]+or[[:space:]]+p\.whatsapp_organiser_updates)',
      'p.email_organiser_updates OR p.whatsapp_organiser_updates OR p.telegram_organiser_updates','gi');
    if v_updated=v_definition then raise exception 'Expected organisation preference selector was not found in %',v_name; end if;
    execute v_updated;
  end loop;
end;
$migration$;

drop function public.notification_worker_claim_review_communications(text,integer);
create function public.notification_worker_claim_review_communications(p_channel text,p_limit integer default 25)
returns table(job_id uuid,claim_token uuid,recipient_user_id uuid,recipient_email text,recipient_phone text,recipient_chat_id text,title text,body text,target_path text,kind text,template_key text)
language plpgsql security definer set search_path=''
as $$
declare v_job private.notification_jobs%rowtype; v_email text; v_confirmed boolean; v_phone text; v_chat text; v_valid boolean; v_error text;
begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  if p_channel is null or p_channel not in ('review_email','whatsapp','telegram') or p_limit is null or p_limit not between 1 and 100 then raise exception 'review delivery batch is out of range'; end if;
  update private.notification_jobs set state='pending',lease_token=null,lease_expires_at=null,updated_at=statement_timestamp()
    where audience_scope in ('platform','organisation') and channel=p_channel and state='processing' and lease_expires_at<statement_timestamp();
  for v_job in select j.* from private.notification_jobs j where j.audience_scope in ('platform','organisation') and j.channel=p_channel
      and j.state='pending' and j.scheduled_for<=statement_timestamp() order by j.priority desc,j.scheduled_for,j.id for update skip locked limit p_limit loop
    v_email:=null; v_confirmed:=false; v_phone:=null; v_chat:=null; v_valid:=false; v_error:='recipient_no_longer_authorized';
    if p_channel='review_email' then
      select u.email,u.email_confirmed_at is not null into v_email,v_confirmed from auth.users u where u.id=v_job.recipient_user_id
        and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp());
      v_valid:=v_confirmed and v_email is not null and lower(v_email) like '%@example.invalid';
      if v_valid and v_job.audience_scope='platform' then
        v_valid:=exists(select 1 from public.user_roles r where r.user_id=v_job.recipient_user_id and r.role in ('administrator','moderator'))
          and not private.user_has_active_restriction(v_job.recipient_user_id,'account_access')
          and exists(select 1 from private.review_communication_preferences p where p.user_id=v_job.recipient_user_id and p.email_admin_alerts);
      elsif v_valid then
        v_valid:=exists(select 1 from public.organisation_members m where m.user_id=v_job.recipient_user_id
          and m.organisation_id=(select o.organisation_id from public.opportunities o where o.id=v_job.opportunity_id)
          and m.permission in ('owner','admin','publisher','editor')) and not private.user_has_active_restriction(v_job.recipient_user_id,'account_access')
          and exists(select 1 from private.review_communication_preferences p where p.user_id=v_job.recipient_user_id and p.email_organiser_updates);
      end if;
      if v_confirmed and v_email is not null and lower(v_email) not like '%@example.invalid' then v_error:='recipient_not_synthetic'; end if;
    elsif p_channel='whatsapp' then
      select p.whatsapp_e164 into v_phone from private.review_communication_preferences p where p.user_id=v_job.recipient_user_id
        and p.whatsapp_verified_at is not null and p.whatsapp_consent_at is not null
        and case when v_job.audience_scope='platform' then p.whatsapp_admin_alerts else p.whatsapp_organiser_updates end;
      v_valid:=v_phone is not null;
      if v_valid and v_job.audience_scope='platform' then
        v_valid:=exists(select 1 from public.user_roles r where r.user_id=v_job.recipient_user_id and r.role in ('administrator','moderator'))
          and not private.user_has_active_restriction(v_job.recipient_user_id,'account_access');
      elsif v_valid then
        v_valid:=exists(select 1 from public.organisation_members m where m.user_id=v_job.recipient_user_id
          and m.organisation_id=(select o.organisation_id from public.opportunities o where o.id=v_job.opportunity_id)
          and m.permission in ('owner','admin','publisher','editor')) and not private.user_has_active_restriction(v_job.recipient_user_id,'account_access');
      end if;
      if not v_valid then v_error:='consent_or_destination_changed'; end if;
    else
      select p.telegram_chat_id into v_chat from private.review_communication_preferences p where p.user_id=v_job.recipient_user_id
        and p.telegram_chat_id is not null and p.telegram_opt_in_at is not null
        and case when v_job.audience_scope='platform' then p.telegram_admin_alerts else p.telegram_organiser_updates end;
      v_valid:=v_chat is not null;
      if v_valid and v_job.audience_scope='platform' then
        v_valid:=exists(select 1 from public.user_roles r where r.user_id=v_job.recipient_user_id and r.role in ('administrator','moderator'))
          and not private.user_has_active_restriction(v_job.recipient_user_id,'account_access');
      elsif v_valid then
        v_valid:=exists(select 1 from public.organisation_members m where m.user_id=v_job.recipient_user_id
          and m.organisation_id=(select o.organisation_id from public.opportunities o where o.id=v_job.opportunity_id)
          and m.permission in ('owner','admin','publisher','editor')) and not private.user_has_active_restriction(v_job.recipient_user_id,'account_access');
      end if;
      if not v_valid then v_error:='telegram_consent_or_destination_changed'; end if;
    end if;
    if v_valid and v_job.kind='review_summary'
      and not exists(select 1 from public.opportunities o where o.organisation_id is not null and o.status='pending_review') then v_valid:=false; v_error:='no_pending_reviews'; end if;
    if v_valid then
      update private.notification_jobs set state='processing',attempts=attempts+1,lease_token=gen_random_uuid(),
        lease_expires_at=statement_timestamp()+interval '2 minutes',updated_at=statement_timestamp() where id=v_job.id returning * into v_job;
      job_id:=v_job.id; claim_token:=v_job.lease_token; recipient_user_id:=v_job.recipient_user_id;
      recipient_email:=case when p_channel='review_email' then v_email else null end;
      recipient_phone:=case when p_channel='whatsapp' then v_phone else null end;
      recipient_chat_id:=case when p_channel='telegram' then v_chat else null end;
      title:=v_job.title; body:=v_job.body; target_path:=v_job.target_path; kind:=v_job.kind; template_key:=v_job.template_key; return next;
    else
      update private.notification_jobs set state='cancelled',provider_status='suppressed',last_error_code=v_error,updated_at=statement_timestamp() where id=v_job.id;
    end if;
  end loop;
end; $$;
revoke all on function public.notification_worker_claim_review_communications(text,integer) from public,anon,authenticated;
grant execute on function public.notification_worker_claim_review_communications(text,integer) to service_role;

create or replace function public.notification_worker_suppress_telegram(p_job_id uuid,p_claim_token uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_job private.notification_jobs%rowtype;
begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  select * into v_job from private.notification_jobs where id=p_job_id for update;
  if not found or v_job.channel<>'telegram' or v_job.state<>'processing' or v_job.lease_token is distinct from p_claim_token then raise exception 'Telegram delivery lease is stale' using errcode='40001'; end if;
  update private.review_communication_preferences set telegram_chat_id=null,telegram_linked_at=null,telegram_opt_in_at=null,
    telegram_admin_alerts=false,telegram_organiser_updates=false where user_id=v_job.recipient_user_id;
  update private.notification_jobs set state='failed',provider_status='failed',lease_token=null,lease_expires_at=null,
    last_error_code='telegram_chat_unavailable',updated_at=statement_timestamp() where id=v_job.id;
  return true;
end; $$;
revoke all on function public.notification_worker_suppress_telegram(uuid,uuid) from public,anon,authenticated;
grant execute on function public.notification_worker_suppress_telegram(uuid,uuid) to service_role;

create or replace function private.queue_daily_review_summaries()
returns integer language plpgsql security definer set search_path=''
as $$
declare v_user record; v_pending integer; v_opp uuid; v_count integer:=0; v_date date:=(statement_timestamp() at time zone 'Asia/Kolkata')::date;
begin
  for v_user in select p.user_id from private.review_communication_preferences p
    join public.user_roles r on r.user_id=p.user_id and r.role='administrator'
    where p.daily_pending_summary and (p.email_admin_alerts or (p.telegram_admin_alerts and p.telegram_opt_in_at is not null))
      and p.daily_summary_last_date is distinct from v_date
      and not private.user_has_active_restriction(p.user_id,'account_access') for update of p skip locked limit 100 loop
    select count(*)::integer into v_pending from public.opportunities o
      where o.organisation_id is not null and o.status='pending_review';
    select o.id into v_opp from public.opportunities o
      where o.organisation_id is not null and o.status='pending_review' order by o.id limit 1;
    if v_pending>0 and v_opp is not null then
      perform private.enqueue_review_communication(v_user.user_id,v_opp,'review_summary','platform','Daily pending review summary',
        v_pending::text||' organisation opportunity submission(s) are awaiting review. Open the restricted review queue for current details.',
        '/admin/organiser-opportunities','review-summary:'||v_user.user_id::text||':'||v_date::text,'admin_daily_summary');
      v_count:=v_count+1;
    end if;
    update private.review_communication_preferences set daily_summary_last_date=v_date where user_id=v_user.user_id;
  end loop;
  return v_count;
end; $$;
revoke all on function private.queue_daily_review_summaries() from public,anon,authenticated,service_role;

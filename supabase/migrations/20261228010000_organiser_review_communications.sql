-- Phase 8.2: reliable, private organiser/reviewer communications.
-- The existing private notification_jobs outbox is extended. Student discovery
-- jobs keep their existing email lane; review_email and whatsapp have a
-- separate service-only claim path that does not require student eligibility.

alter table private.notification_jobs
  drop constraint notification_jobs_kind_check,
  drop constraint notification_jobs_channel_check,
  drop constraint notification_jobs_state_check;
alter table private.notification_jobs
  add constraint notification_jobs_kind_check check (kind in (
    'deadline_reminder','event_reminder','opportunity_alert','opportunity_update','opportunity_digest',
    'review_submission','review_resubmission','review_revision','review_decision','review_cancellation','review_summary'
  )),
  add constraint notification_jobs_channel_check check (channel in ('in_app','email','review_email','whatsapp')),
  add constraint notification_jobs_state_check check (state in ('pending','processing','accepted','delivered','cancelled','failed'));

alter table private.notification_jobs
  add column audience_scope text not null default 'student'
    check (audience_scope in ('student','platform','organisation')),
  add column template_key text
    check (template_key is null or template_key ~ '^[a-z][a-z0-9_]{1,79}$'),
  add column provider_status text not null default 'queued'
    check (provider_status in ('queued','accepted','delivered','read','failed','suppressed')),
  add column provider_message_id text
    check (provider_message_id is null or char_length(provider_message_id) between 1 and 200),
  add column provider_accepted_at timestamptz,
  add column provider_delivered_at timestamptz,
  add constraint notification_jobs_review_scope_check check (
    (kind in ('review_submission','review_resubmission','review_revision','review_decision','review_cancellation','review_summary'))
      = (audience_scope in ('platform','organisation'))
  );
create index notification_jobs_review_due_idx on private.notification_jobs(channel,scheduled_for,id)
  where audience_scope in ('platform','organisation') and state='pending';
create index notification_jobs_review_history_idx on private.notification_jobs(created_at desc,id desc)
  where audience_scope in ('platform','organisation');
create unique index notification_jobs_whatsapp_provider_message_idx on private.notification_jobs(provider_message_id)
  where channel='whatsapp' and provider_message_id is not null;

create table private.review_communication_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_admin_alerts boolean not null default false,
  whatsapp_admin_alerts boolean not null default false,
  email_organiser_updates boolean not null default false,
  whatsapp_organiser_updates boolean not null default false,
  receive_resubmissions boolean not null default true,
  receive_revisions boolean not null default true,
  receive_cancellations boolean not null default true,
  daily_pending_summary boolean not null default false,
  whatsapp_e164 text check (whatsapp_e164 is null or whatsapp_e164 ~ '^[+][1-9][0-9]{7,14}$'),
  whatsapp_consent_at timestamptz,
  whatsapp_verified_at timestamptz,
  daily_summary_last_date date,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  check (whatsapp_consent_at is null or whatsapp_e164 is not null),
  check (whatsapp_verified_at is null or (whatsapp_e164 is not null and whatsapp_consent_at is not null)),
  check (not whatsapp_admin_alerts or (whatsapp_e164 is not null and whatsapp_consent_at is not null and whatsapp_verified_at is not null)),
  check (not whatsapp_organiser_updates or (whatsapp_e164 is not null and whatsapp_consent_at is not null and whatsapp_verified_at is not null))
);
alter table private.review_communication_preferences enable row level security;
revoke all on private.review_communication_preferences from public,anon,authenticated,service_role;

create table private.whatsapp_status_events (
  event_key text primary key check (char_length(event_key) between 1 and 200),
  provider_message_id text not null check (char_length(provider_message_id) between 1 and 200),
  status text not null check (status in ('delivered','read','failed')),
  received_at timestamptz not null default statement_timestamp()
);
alter table private.whatsapp_status_events enable row level security;
revoke all on private.whatsapp_status_events from public,anon,authenticated,service_role;

create or replace function private.touch_review_communication_preferences()
returns trigger language plpgsql set search_path=''
as $$ begin new.updated_at:=statement_timestamp(); return new; end; $$;
revoke all on function private.touch_review_communication_preferences() from public,anon,authenticated,service_role;
create trigger review_communication_preferences_touch before update on private.review_communication_preferences
for each row execute function private.touch_review_communication_preferences();

create or replace function public.get_review_communication_preferences()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_p private.review_communication_preferences%rowtype; v_email_verified boolean; v_email text;
begin
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  if not exists(select 1 from public.user_roles r where r.user_id=v_uid and r.role in ('administrator','moderator','organiser'))
    and not exists(select 1 from public.organisation_members m where m.user_id=v_uid) then
    raise exception 'review or organiser account required' using errcode='42501';
  end if;
  select * into v_p from private.review_communication_preferences where user_id=v_uid;
  select u.email_confirmed_at is not null,u.email into v_email_verified,v_email from auth.users u where u.id=v_uid;
  return jsonb_build_object(
    'email_admin_alerts',coalesce(v_p.email_admin_alerts,false),
    'email_organiser_updates',coalesce(v_p.email_organiser_updates,false),
    'whatsapp_admin_alerts',coalesce(v_p.whatsapp_admin_alerts,false),
    'whatsapp_organiser_updates',coalesce(v_p.whatsapp_organiser_updates,false),
    'receive_resubmissions',coalesce(v_p.receive_resubmissions,true),
    'receive_revisions',coalesce(v_p.receive_revisions,true),
    'receive_cancellations',coalesce(v_p.receive_cancellations,true),
    'daily_pending_summary',coalesce(v_p.daily_pending_summary,false),
    'email_verified',coalesce(v_email_verified,false),
    'email_masked',case when coalesce(v_email_verified,false) and v_email is not null
      then left(v_email,1)||'***@'||split_part(v_email,'@',2) else null end,
    'whatsapp_masked',case when v_p.whatsapp_e164 is not null
      then left(v_p.whatsapp_e164,3)||'****'||right(v_p.whatsapp_e164,2) else null end,
    'whatsapp_verified',v_p.whatsapp_verified_at is not null,
    'whatsapp_consented',v_p.whatsapp_consent_at is not null,
    'whatsapp_provider_state','mock_only_unavailable_for_live_delivery'
  );
end; $$;
revoke all on function public.get_review_communication_preferences() from public,anon;
grant execute on function public.get_review_communication_preferences() to authenticated;

create or replace function public.save_review_communication_preferences(
  p_email_admin_alerts boolean,p_email_organiser_updates boolean,
  p_whatsapp_admin_alerts boolean,p_whatsapp_organiser_updates boolean,
  p_whatsapp_e164 text,p_whatsapp_consent boolean,
  p_receive_resubmissions boolean,p_receive_revisions boolean,p_receive_cancellations boolean,p_daily_pending_summary boolean
)
returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_old private.review_communication_preferences%rowtype; v_phone text;
begin
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  if not exists(select 1 from public.user_roles r where r.user_id=v_uid and r.role in ('administrator','moderator','organiser'))
    and not exists(select 1 from public.organisation_members m where m.user_id=v_uid) then
    raise exception 'review or organiser account required' using errcode='42501';
  end if;
  if (p_email_admin_alerts or p_whatsapp_admin_alerts) and not exists(select 1 from public.user_roles r where r.user_id=v_uid and r.role in ('administrator','moderator')) then
    raise exception 'platform reviewer role required' using errcode='42501';
  end if;
  if (p_email_organiser_updates or p_whatsapp_organiser_updates) and not exists(select 1 from public.organisation_members m where m.user_id=v_uid and m.permission in ('owner','admin','publisher','editor')) then
    raise exception 'active organisation publisher membership required' using errcode='42501';
  end if;
  select * into v_old from private.review_communication_preferences where user_id=v_uid for update;
  v_phone:=case when p_whatsapp_e164 is null then v_old.whatsapp_e164 else nullif(btrim(p_whatsapp_e164),'') end;
  if v_phone is not null and v_phone !~ '^[+][1-9][0-9]{7,14}$' then raise exception 'phone must use E.164 format'; end if;
  if (p_whatsapp_admin_alerts or p_whatsapp_organiser_updates)
    and (v_old.whatsapp_verified_at is null or not p_whatsapp_consent or v_phone is distinct from v_old.whatsapp_e164) then
    raise exception 'WhatsApp requires an independently verified destination and explicit consent';
  end if;
  insert into private.review_communication_preferences(
    user_id,email_admin_alerts,email_organiser_updates,whatsapp_admin_alerts,whatsapp_organiser_updates,
    whatsapp_e164,whatsapp_consent_at,whatsapp_verified_at,receive_resubmissions,receive_revisions,receive_cancellations,daily_pending_summary
  ) values (
    v_uid,p_email_admin_alerts,p_email_organiser_updates,p_whatsapp_admin_alerts,p_whatsapp_organiser_updates,
    v_phone,case when p_whatsapp_consent and v_phone is not null then coalesce(v_old.whatsapp_consent_at,statement_timestamp()) else null end,
    case when p_whatsapp_consent and v_phone is not distinct from v_old.whatsapp_e164 then v_old.whatsapp_verified_at else null end,
    p_receive_resubmissions,p_receive_revisions,p_receive_cancellations,p_daily_pending_summary
  ) on conflict(user_id) do update set
    email_admin_alerts=excluded.email_admin_alerts,email_organiser_updates=excluded.email_organiser_updates,
    whatsapp_admin_alerts=excluded.whatsapp_admin_alerts,whatsapp_organiser_updates=excluded.whatsapp_organiser_updates,
    whatsapp_e164=excluded.whatsapp_e164,whatsapp_consent_at=excluded.whatsapp_consent_at,
    whatsapp_verified_at=excluded.whatsapp_verified_at,receive_resubmissions=excluded.receive_resubmissions,
    receive_revisions=excluded.receive_revisions,receive_cancellations=excluded.receive_cancellations,
    daily_pending_summary=excluded.daily_pending_summary;
  if v_phone is distinct from v_old.whatsapp_e164 or not p_whatsapp_consent then
    update private.notification_jobs set state='cancelled',provider_status='suppressed',lease_token=null,lease_expires_at=null,
      updated_at=statement_timestamp(),last_error_code='consent_or_destination_changed'
    where recipient_user_id=v_uid and channel='whatsapp' and audience_scope in ('platform','organisation') and state in ('pending','processing');
  end if;
end; $$;
revoke all on function public.save_review_communication_preferences(boolean,boolean,boolean,boolean,text,boolean,boolean,boolean,boolean,boolean) from public,anon;
grant execute on function public.save_review_communication_preferences(boolean,boolean,boolean,boolean,text,boolean,boolean,boolean,boolean,boolean) to authenticated;

create or replace function private.enqueue_review_communication(
  p_user_id uuid,p_opportunity_id uuid,p_kind text,p_scope text,p_title text,p_body text,p_target_path text,p_dedupe text,p_template text
)
returns integer language plpgsql security definer set search_path=''
as $$
declare v_p private.review_communication_preferences%rowtype; v_email text; v_confirmed boolean; v_count integer:=0;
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
  if p_scope='platform' then
    if not exists(select 1 from public.user_roles r where r.user_id=p_user_id and r.role in ('administrator','moderator'))
      or private.user_has_active_restriction(p_user_id,'account_access') then return 0; end if;
    if coalesce(v_p.email_admin_alerts,false) and coalesce(v_confirmed,false) and v_email is not null then
      insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for,audience_scope,template_key)
      values(p_user_id,p_opportunity_id,p_kind,'review_email',p_title,p_body,p_target_path,p_dedupe,statement_timestamp(),'platform',p_template)
      on conflict(dedupe_key,channel) do nothing;
      v_count:=v_count+1;
    end if;
    if p_kind<>'review_summary' and coalesce(v_p.whatsapp_admin_alerts,false) and v_p.whatsapp_verified_at is not null and v_p.whatsapp_consent_at is not null and v_p.whatsapp_e164 is not null then
      insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for,audience_scope,template_key)
      values(p_user_id,p_opportunity_id,p_kind,'whatsapp',p_title,p_body,p_target_path,p_dedupe,statement_timestamp(),'platform',p_template)
      on conflict(dedupe_key,channel) do nothing;
      v_count:=v_count+1;
    end if;
  else
    if private.user_has_active_restriction(p_user_id,'account_access')
      or not exists(select 1 from public.organisation_members m where m.organisation_id=(select o.organisation_id from public.opportunities o where o.id=p_opportunity_id)
      and m.user_id=p_user_id and m.permission in ('owner','admin','publisher','editor')) then return 0; end if;
    if coalesce(v_p.email_organiser_updates,false) and coalesce(v_confirmed,false) and v_email is not null then
      insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for,audience_scope,template_key)
      values(p_user_id,p_opportunity_id,p_kind,'review_email',p_title,p_body,p_target_path,p_dedupe,statement_timestamp(),'organisation',p_template)
      on conflict(dedupe_key,channel) do nothing;
      v_count:=v_count+1;
    end if;
    if coalesce(v_p.whatsapp_organiser_updates,false) and v_p.whatsapp_verified_at is not null and v_p.whatsapp_consent_at is not null and v_p.whatsapp_e164 is not null then
      insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for,audience_scope,template_key)
      values(p_user_id,p_opportunity_id,p_kind,'whatsapp',p_title,p_body,p_target_path,p_dedupe,statement_timestamp(),'organisation',p_template)
      on conflict(dedupe_key,channel) do nothing;
      v_count:=v_count+1;
    end if;
  end if;
  return v_count;
end; $$;
revoke all on function private.enqueue_review_communication(uuid,uuid,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;

create or replace function private.notify_organiser_submission_transition()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_org text; v_category text; v_kind text; v_base text; v_title text; v_body text; v_path text; v_rec record;
begin
  if new.organisation_id is null then return new; end if;
  select o.name,c.name into v_org,v_category from public.organisations o join public.categories c on c.id=new.category_id where o.id=new.organisation_id;
  if old.status is distinct from new.status and new.status='pending_review' then
    v_kind:=case when exists(select 1 from public.opportunity_moderation_history h where h.opportunity_id=new.id) then 'review_resubmission' else 'review_submission' end;
    v_title:=case when v_kind='review_resubmission' then 'Updated event awaiting review — ' else 'New event awaiting approval — ' end||new.title;
    v_body:=coalesce(v_org,'Organisation')||' · '||coalesce(v_category,'Opportunity')||' · submitted '||to_char(statement_timestamp() at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST';
    v_path:='/admin/organiser-opportunities';
    for v_rec in select distinct r.user_id from public.user_roles r
      where r.role in ('moderator','administrator') and not private.user_has_active_restriction(r.user_id,'account_access')
        and r.user_id is distinct from new.created_by
        and not exists(select 1 from public.organisation_members m where m.user_id=r.user_id and m.organisation_id=new.organisation_id) loop
      insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(v_rec.user_id,new.id,'system',left(v_title,160),left(v_body||' · review submission '||new.id::text,1000),
        'organiser-review:'||new.id::text||':'||v_kind||':'||v_rec.user_id::text,'/admin/organiser-opportunities',
        'review-submission:'||new.id::text||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text)
      on conflict(source_event_key) where source_event_key is not null do nothing;
      perform private.enqueue_review_communication(v_rec.user_id,new.id,v_kind,'platform',left(v_title,160),left(v_body||' · Submission ID: '||new.id::text||' · Review in Zevunio.',1000),v_path,
        'submission:'||new.id::text||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text,
        case when v_kind='review_resubmission' then 'admin_resubmission' else 'admin_new_submission' end);
    end loop;
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(new.created_by,new.id,'submission_update','We received your event submission',
        'Your event is awaiting a Zevunio review. You can follow its status in your organisation workspace.',
        'organiser-receipt:'||new.id::text||':'||replace(new.updated_at::text,' ','T'),'/organiser/opportunities',
        'organiser-receipt:'||new.id::text||':'||replace(new.updated_at::text,' ','T'))
      on conflict(source_event_key) where source_event_key is not null do nothing;
    for v_rec in select distinct m.user_id from public.organisation_members m
      join private.review_communication_preferences p on p.user_id=m.user_id
      where m.organisation_id=new.organisation_id and m.user_id<>new.created_by
        and m.permission in ('owner','admin','publisher','editor')
        and (p.email_organiser_updates or p.whatsapp_organiser_updates)
        and not private.user_has_active_restriction(m.user_id,'account_access') loop
      perform private.enqueue_review_communication(v_rec.user_id,new.id,v_kind,'organisation',
        'We received your event submission — '||new.title,
        'Your event “'||new.title||'” was submitted to Zevunio for review. Check your organisation workspace for the current status.',
        '/organiser/opportunities','organiser-submission:'||new.id::text||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text,
        'organiser_submission_received');
    end loop;
    perform private.enqueue_review_communication(new.created_by,new.id,v_kind,'organisation',
      'We received your event submission — '||new.title,
      'Your event “'||new.title||'” was submitted to Zevunio for review. Check your organisation workspace for the current status.',
      '/organiser/opportunities','organiser-submission:'||new.id::text||':'||replace(new.updated_at::text,' ','T'),'organiser_submission_received');
  elsif old.status='published' and new.status='cancelled' then
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values(auth.uid(),'opportunity.organiser_cancelled','opportunity',new.id,jsonb_build_object('organisation_id',new.organisation_id));
    v_title:='Published event cancelled — '||new.title;
    v_body:=coalesce(v_org,'Organisation')||' cancelled a published event at '||to_char(statement_timestamp() at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST.';
    for v_rec in select distinct r.user_id from public.user_roles r where r.role in ('moderator','administrator')
      and not private.user_has_active_restriction(r.user_id,'account_access') loop
      insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(v_rec.user_id,new.id,'system',left(v_title,160),left(v_body,1000),'organiser-cancel:'||new.id::text||':'||v_rec.user_id::text,
        '/admin/moderation/'||new.id::text,'organiser-cancel:'||new.id::text||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text)
      on conflict(source_event_key) where source_event_key is not null do nothing;
      perform private.enqueue_review_communication(v_rec.user_id,new.id,'review_cancellation','platform',left(v_title,160),v_body,
        '/admin/moderation/'||new.id::text,'cancel-admin:'||new.id::text||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text,'admin_cancellation');
    end loop;
    for v_rec in select distinct m.user_id from public.organisation_members m
      join private.review_communication_preferences p on p.user_id=m.user_id
      where m.organisation_id=new.organisation_id and m.user_id<>new.created_by
        and m.permission in ('owner','admin','publisher','editor')
        and (p.email_organiser_updates or p.whatsapp_organiser_updates)
        and not private.user_has_active_restriction(m.user_id,'account_access') loop
      perform private.enqueue_review_communication(v_rec.user_id,new.id,'review_cancellation','organisation',
        'Event cancellation confirmed — '||new.title,
        'The cancellation for “'||new.title||'” was recorded. The listing is no longer available to students.',
        '/organiser/opportunities','cancel-org:'||new.id::text||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text,
        'organiser_cancellation');
    end loop;
    if exists(select 1 from public.organisation_members m where m.user_id=new.created_by and m.organisation_id=new.organisation_id
      and m.permission in ('owner','admin','publisher','editor')) then
      insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
        values(new.created_by,new.id,'submission_update','Event cancellation confirmed','Your event cancellation is recorded. The listing is no longer available to students.',
          'organiser-cancel-confirm:'||new.id::text||':'||replace(new.updated_at::text,' ','T'),'/organiser/opportunities',
          'organiser-cancel-confirm:'||new.id::text||':'||replace(new.updated_at::text,' ','T'))
        on conflict(source_event_key) where source_event_key is not null do nothing;
      perform private.enqueue_review_communication(new.created_by,new.id,'review_cancellation','organisation','Event cancellation confirmed — '||new.title,
        'The cancellation for “'||new.title||'” was recorded. The listing is no longer available to students.',
        '/organiser/opportunities','cancel-org:'||new.id::text||':'||replace(new.updated_at::text,' ','T'),'organiser_cancellation');
    end if;
  end if;
  return new;
end; $$;
revoke all on function private.notify_organiser_submission_transition() from public,anon,authenticated,service_role;
create trigger notify_organiser_submission_transition after update of status on public.opportunities
for each row when (old.status is distinct from new.status and new.organisation_id is not null)
execute function private.notify_organiser_submission_transition();

-- Replace the old generic organiser status notice. The event-specific receipt
-- and decision trigger below is now the single authoritative organiser notice.
create or replace function private.record_organiser_opportunity_decision()
returns trigger language plpgsql security definer set search_path=''
as $$ begin return new; end; $$;

alter table public.opportunity_moderation_history drop constraint opportunity_moderation_history_decision_check;
alter table public.opportunity_moderation_history add constraint opportunity_moderation_history_decision_check
  check (decision in ('approved','changes_requested','rejected','stale'));
alter table public.opportunity_moderation_history add column related_revision_id uuid
  references public.opportunity_revisions(id) on delete set null;
alter table public.opportunity_revisions add column decision_kind text
  check (decision_kind is null or decision_kind in ('approved','changes_requested','rejected','stale'));

create or replace function private.notify_organiser_moderation_decision()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_op public.opportunities%rowtype; v_org text; v_title text; v_kind text; v_template text; v_path text; v_body text; v_rec record;
        v_event_title text;
begin
  if new.decision='stale' then return new; end if;
  update private.notification_jobs set state='cancelled',provider_status='suppressed',lease_token=null,lease_expires_at=null,
    last_error_code='review_resolved',updated_at=statement_timestamp()
  where opportunity_id=new.opportunity_id and audience_scope='platform' and state in ('pending','processing')
    and kind in ('review_submission','review_resubmission','review_revision');
  select * into v_op from public.opportunities where id=new.opportunity_id;
  select name into v_org from public.organisations where id=new.organisation_id;
  v_event_title:=coalesce((select r.proposed_content->>'title' from public.opportunity_revisions r where r.id=new.related_revision_id),v_op.title);
  if new.decision='approved' then
    v_title:=case when new.related_revision_id is not null
      then 'Your published event revision was approved — '||v_event_title else 'Your event has been approved and published — '||v_event_title end;
    v_kind:='review_decision'; v_template:='organiser_approved';
    v_body:='The reviewer approved “'||v_event_title||'”. The listing status is '||case when new.related_revision_id is not null then 'published' else v_op.status::text end||'. Decision recorded '||to_char(new.created_at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST.';
  elsif new.decision='changes_requested' then
    v_title:='Action required: update your event submission — '||v_event_title;
    v_kind:='review_decision'; v_template:='organiser_changes_requested';
    v_body:='A reviewer requested changes to “'||v_event_title||'”. Instructions: '||coalesce(new.feedback,'Open your workspace for details.')||' Decision recorded '||to_char(new.created_at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST.';
  else
    v_title:='Update on your Zevunio event submission — '||v_event_title;
    v_kind:='review_decision'; v_template:='organiser_rejected';
    v_body:='A reviewer rejected “'||v_event_title||'”. Reason: '||coalesce(new.feedback,'Open your workspace for details.')||' Decision recorded '||to_char(new.created_at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST.';
  end if;
  v_path:='/organiser/opportunities';
  if exists(select 1 from public.organisation_members m where m.user_id=v_op.created_by and m.organisation_id=new.organisation_id
      and m.permission in ('owner','admin','publisher','editor')) then
  insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
    values(v_op.created_by,new.opportunity_id,'submission_update',left(v_title,160),left(coalesce(new.feedback,'A reviewer decision is available in your organisation workspace.'),1000),
      'organiser-decision:'||new.id::text,'/organiser/opportunities','organiser-decision:'||new.id::text)
    on conflict(source_event_key) where source_event_key is not null do nothing;
  perform private.enqueue_review_communication(v_op.created_by,new.opportunity_id,v_kind,'organisation',left(v_title,160),left(v_body,1000),v_path,
    'decision:'||new.id::text||':'||v_op.created_by::text,v_template);
  end if;
  for v_rec in select distinct m.user_id from public.organisation_members m
      join private.review_communication_preferences p on p.user_id=m.user_id
      where m.organisation_id=new.organisation_id and m.permission in ('owner','admin','publisher','editor')
        and m.user_id<>v_op.created_by and (p.email_organiser_updates or p.whatsapp_organiser_updates) loop
    perform private.enqueue_review_communication(v_rec.user_id,new.opportunity_id,v_kind,'organisation',left(v_title,160),left(v_body,1000),v_path,
      'decision:'||new.id::text||':'||v_rec.user_id::text,v_template);
  end loop;
  if new.reviewer_id is not null then
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(new.reviewer_id,new.opportunity_id,'system','Review decision recorded',left('Your '||new.decision||' decision for “'||v_event_title||'” was recorded.',1000),
        'review-decision-confirm:'||new.id::text,'/admin/organiser-opportunities','review-decision-confirm:'||new.id::text)
      on conflict(source_event_key) where source_event_key is not null do nothing;
  end if;
  return new;
end; $$;
revoke all on function private.notify_organiser_moderation_decision() from public,anon,authenticated,service_role;
create trigger notify_organiser_moderation_decision after insert on public.opportunity_moderation_history
for each row execute function private.notify_organiser_moderation_decision();

create or replace function private.notify_organiser_revision_submission()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_op public.opportunities%rowtype; v_org text; v_body text; v_title text; v_rec record;
begin
  if new.status<>'pending_review' then return new; end if;
  select * into v_op from public.opportunities where id=new.opportunity_id;
  select name into v_org from public.organisations where id=new.organisation_id;
  v_title:='Published event revision awaiting review — '||coalesce(new.proposed_content->>'title',v_op.title);
  v_body:=coalesce(v_org,'Organisation')||' submitted a revision at '||to_char(new.created_at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST.';
  for v_rec in select distinct r.user_id from public.user_roles r
      where r.role in ('moderator','administrator') and not private.user_has_active_restriction(r.user_id,'account_access')
        and r.user_id is distinct from new.proposed_by
        and not exists(select 1 from public.organisation_members m where m.user_id=r.user_id and m.organisation_id=new.organisation_id) loop
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(v_rec.user_id,new.opportunity_id,'system',left(v_title,160),left(v_body||' · revision '||new.id::text,1000),
        'organiser-revision-review:'||new.id::text||':'||v_rec.user_id::text,'/admin/organiser-opportunities',
        'revision-review:'||new.id::text||':'||v_rec.user_id::text)
      on conflict(source_event_key) where source_event_key is not null do nothing;
    perform private.enqueue_review_communication(v_rec.user_id,new.opportunity_id,'review_revision','platform',left(v_title,160),
      left(v_body||' Revision ID: '||new.id::text||' · Review the pending revision in Zevunio.',1000),'/admin/organiser-opportunities',
      'revision:'||new.id::text||':'||v_rec.user_id::text,'admin_revision');
  end loop;
  if exists(select 1 from public.organisation_members m where m.user_id=new.proposed_by and m.organisation_id=new.organisation_id
    and m.permission in ('owner','admin','publisher','editor')) then
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(new.proposed_by,new.opportunity_id,'submission_update','Event revision submitted',
        'Your proposed change is awaiting review. The currently published listing remains available while the revision is reviewed.',
        'organiser-revision-receipt:'||new.id::text,'/organiser/opportunities','revision-receipt:'||new.id::text)
      on conflict(source_event_key) where source_event_key is not null do nothing;
    perform private.enqueue_review_communication(new.proposed_by,new.opportunity_id,'review_revision','organisation',
      'We received your event revision — '||coalesce(new.proposed_content->>'title',v_op.title),
      'Your proposed revision for “'||coalesce(new.proposed_content->>'title',v_op.title)||'” is awaiting review. The existing published version remains active.',
      '/organiser/opportunities','revision-receipt-email:'||new.id::text,'organiser_submission_received');
  end if;
  for v_rec in select distinct m.user_id from public.organisation_members m
      join private.review_communication_preferences p on p.user_id=m.user_id
      where m.organisation_id=new.organisation_id and m.user_id<>new.proposed_by
        and m.permission in ('owner','admin','publisher','editor')
        and (p.email_organiser_updates or p.whatsapp_organiser_updates)
        and not private.user_has_active_restriction(m.user_id,'account_access') loop
    perform private.enqueue_review_communication(v_rec.user_id,new.opportunity_id,'review_revision','organisation',
      'We received your event revision — '||coalesce(new.proposed_content->>'title',v_op.title),
      'Your proposed revision for “'||coalesce(new.proposed_content->>'title',v_op.title)||'” is awaiting review. The existing published version remains active.',
      '/organiser/opportunities','revision-receipt-email:'||new.id::text||':'||v_rec.user_id::text,'organiser_submission_received');
  end loop;
  return new;
end; $$;
revoke all on function private.notify_organiser_revision_submission() from public,anon,authenticated,service_role;
drop trigger if exists notify_revision_review_queue on public.opportunity_revisions;
create trigger notify_organiser_revision_submission after insert on public.opportunity_revisions
for each row execute function private.notify_organiser_revision_submission();

create or replace function private.record_opportunity_revision_history()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_decision text;
begin
  if old.status='pending_review' and new.status in ('approved','rejected','stale') then
    v_decision:=coalesce(new.decision_kind,case when new.status='approved' then 'approved' when new.status='rejected' then 'rejected' else 'stale' end);
    insert into public.opportunity_moderation_history(opportunity_id,organisation_id,reviewer_id,decision,feedback,related_revision_id)
      values(new.opportunity_id,new.organisation_id,new.reviewed_by,v_decision,new.reviewer_feedback,new.id);
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values(new.reviewed_by,'opportunity.revision_'||v_decision,'opportunity_revision',new.id,jsonb_build_object('opportunity_id',new.opportunity_id));
  end if;
  return new;
end; $$;

create or replace function public.review_organiser_opportunity_decision(p_opportunity_id uuid,p_decision text,p_feedback text default null)
returns text language plpgsql security definer set search_path=''
as $$
declare v_op public.opportunities%rowtype; v_feedback text:=nullif(btrim(p_feedback),'');
begin
  if auth.uid() is null or not private.can_review() or private.user_has_active_restriction(auth.uid(),'account_access') then
    raise exception 'current platform reviewer role required' using errcode='42501';
  end if;
  if p_decision is null or p_decision not in ('approve','request_changes','reject') or char_length(coalesce(v_feedback,''))>2000
    or (p_decision in ('request_changes','reject') and char_length(coalesce(v_feedback,''))<8) then raise exception 'decision and organiser-visible feedback are required'; end if;
  select * into v_op from public.opportunities where id=p_opportunity_id for update;
  if not found or v_op.organisation_id is null or v_op.status<>'pending_review' then raise exception 'organiser opportunity is no longer pending'; end if;
  if v_op.created_by=auth.uid() or private.is_organisation_member(v_op.organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]) then
    raise exception 'organisation members cannot review their own listing' using errcode='42501';
  end if;
  if p_decision='approve' and not private.is_verified_organisation(v_op.organisation_id) then raise exception 'organisation verification is not current' using errcode='42501'; end if;
  update public.opportunities set status=case when p_decision='approve' then 'published'::public.opportunity_status else 'rejected'::public.opportunity_status end
    where id=v_op.id and status='pending_review';
  if not found then raise exception 'opportunity is no longer pending'; end if;
  insert into public.opportunity_moderation_history(opportunity_id,organisation_id,reviewer_id,decision,feedback)
    values(v_op.id,v_op.organisation_id,auth.uid(),case p_decision when 'approve' then 'approved' when 'request_changes' then 'changes_requested' else 'rejected' end,v_feedback);
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'opportunity.organiser_reviewed','opportunity',v_op.id,jsonb_build_object('decision',p_decision,'organisation_id',v_op.organisation_id));
  return p_decision;
end; $$;
revoke all on function public.review_organiser_opportunity_decision(uuid,text,text) from public,anon;
grant execute on function public.review_organiser_opportunity_decision(uuid,text,text) to authenticated;

create or replace function public.review_opportunity_revision_decision(p_revision_id uuid,p_decision text,p_feedback text default null)
returns text language plpgsql security definer set search_path=''
as $$
declare v_revision public.opportunity_revisions%rowtype; v_op public.opportunities%rowtype; v_feedback text:=nullif(btrim(p_feedback),'');
begin
  if auth.uid() is null or not private.can_review() or private.user_has_active_restriction(auth.uid(),'account_access') then
    raise exception 'current platform reviewer role required' using errcode='42501';
  end if;
  if p_decision is null or p_decision not in ('approve','request_changes','reject') or char_length(coalesce(v_feedback,''))>2000
    or (p_decision in ('request_changes','reject') and char_length(coalesce(v_feedback,''))<8) then raise exception 'decision and organiser-visible feedback are required'; end if;
  select * into v_revision from public.opportunity_revisions where id=p_revision_id for update;
  if not found or v_revision.status<>'pending_review' then raise exception 'revision is no longer pending'; end if;
  select * into v_op from public.opportunities where id=v_revision.opportunity_id for update;
  if not found or v_op.status<>'published' or v_op.updated_at<>v_revision.base_updated_at then
    update public.opportunity_revisions set status='stale',decision_kind='stale',reviewed_by=auth.uid(),reviewed_at=statement_timestamp(),
      reviewer_feedback='The listing changed while this revision was under review.' where id=v_revision.id;
    return 'stale';
  end if;
  if v_revision.proposed_by=auth.uid() or private.is_organisation_member(v_revision.organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]) then
    raise exception 'organisation members cannot review their own revision' using errcode='42501';
  end if;
  update public.opportunity_revisions set status=case when p_decision='approve' then 'approved' else 'rejected' end,
    decision_kind=case p_decision when 'approve' then 'approved' when 'request_changes' then 'changes_requested' else 'rejected' end,
    reviewed_by=auth.uid(),reviewed_at=statement_timestamp(),reviewer_feedback=v_feedback where id=v_revision.id;
  if p_decision='approve' then
    update public.opportunities set
      title=v_revision.proposed_content->>'title',description=v_revision.proposed_content->>'description',
      category_id=(v_revision.proposed_content->>'category_id')::uuid,opportunity_type_id=(v_revision.proposed_content->>'opportunity_type_id')::uuid,
      registration_url=v_revision.proposed_content->>'registration_url',official_url=v_revision.proposed_content->>'official_url',source_url=v_revision.proposed_content->>'source_url',
      registration_deadline=(v_revision.proposed_content->>'registration_deadline')::timestamptz,
      registration_opens_at=nullif(v_revision.proposed_content->>'registration_opens_at','')::timestamptz,
      starts_at=nullif(v_revision.proposed_content->>'starts_at','')::timestamptz,ends_at=nullif(v_revision.proposed_content->>'ends_at','')::timestamptz,
      participation_format=(v_revision.proposed_content->>'participation_format')::public.participation_format,
      state=v_revision.proposed_content->>'state',district=v_revision.proposed_content->>'district',city=v_revision.proposed_content->>'city',venue=v_revision.proposed_content->>'venue',
      registration_fee=(v_revision.proposed_content->>'registration_fee')::numeric,currency_code=v_revision.proposed_content->>'currency_code',
      prize_information=v_revision.proposed_content->>'prize_information',participation_mode=(v_revision.proposed_content->>'participation_mode')::public.participation_mode,
      minimum_team_size=nullif(v_revision.proposed_content->>'minimum_team_size','')::smallint,maximum_team_size=nullif(v_revision.proposed_content->>'maximum_team_size','')::smallint,
      host_name=v_revision.proposed_content->>'host_name',host_institution_id=nullif(v_revision.proposed_content->>'host_institution_id','')::uuid
    where id=v_op.id and status='published';
  end if;
  return p_decision;
end; $$;
revoke all on function public.review_opportunity_revision_decision(uuid,text,text) from public,anon;
grant execute on function public.review_opportunity_revision_decision(uuid,text,text) to authenticated;

-- Preserve older typed clients while making their RPCs enforce the same
-- current reviewer checks and organiser-visible feedback requirements.
create or replace function public.review_organiser_opportunity(p_opportunity_id uuid,p_approve boolean,p_feedback text default null)
returns text language plpgsql security definer set search_path=''
as $$ begin
  return public.review_organiser_opportunity_decision(p_opportunity_id,case when p_approve then 'approve' else 'reject' end,p_feedback);
end; $$;
create or replace function public.review_opportunity_revision(p_revision_id uuid,p_approve boolean,p_feedback text default null)
returns text language plpgsql security definer set search_path=''
as $$ begin
  return public.review_opportunity_revision_decision(p_revision_id,case when p_approve then 'approve' else 'reject' end,p_feedback);
end; $$;
revoke all on function public.review_organiser_opportunity(uuid,boolean,text) from public,anon;
grant execute on function public.review_organiser_opportunity(uuid,boolean,text) to authenticated;
revoke all on function public.review_opportunity_revision(uuid,boolean,text) from public,anon;
grant execute on function public.review_opportunity_revision(uuid,boolean,text) to authenticated;

create or replace function public.notification_worker_claim_review_communications(p_channel text,p_limit integer default 25)
returns table(job_id uuid,claim_token uuid,recipient_user_id uuid,recipient_email text,recipient_phone text,title text,body text,target_path text,kind text,template_key text)
language plpgsql security definer set search_path=''
as $$
declare v_job private.notification_jobs%rowtype; v_email text; v_confirmed boolean; v_phone text; v_valid boolean; v_error text;
begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  if p_channel is null or p_channel not in ('review_email','whatsapp') or p_limit is null or p_limit not between 1 and 100 then raise exception 'review delivery batch is out of range'; end if;
  update private.notification_jobs set state='pending',lease_token=null,lease_expires_at=null,updated_at=statement_timestamp()
    where audience_scope in ('platform','organisation') and channel=p_channel and state='processing' and lease_expires_at<statement_timestamp();
  for v_job in select j.* from private.notification_jobs j where j.audience_scope in ('platform','organisation') and j.channel=p_channel
      and j.state='pending' and j.scheduled_for<=statement_timestamp() order by j.scheduled_for,j.id for update skip locked limit p_limit loop
    v_email:=null; v_confirmed:=false; v_phone:=null; v_valid:=false; v_error:='recipient_no_longer_authorized';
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
          and m.permission in ('owner','admin','publisher','editor'))
          and not private.user_has_active_restriction(v_job.recipient_user_id,'account_access')
          and exists(select 1 from private.review_communication_preferences p where p.user_id=v_job.recipient_user_id and p.email_organiser_updates);
      end if;
      if v_confirmed and v_email is not null and lower(v_email) not like '%@example.invalid' then v_error:='recipient_not_synthetic'; end if;
    else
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
          and m.permission in ('owner','admin','publisher','editor'))
          and not private.user_has_active_restriction(v_job.recipient_user_id,'account_access');
      end if;
      if not v_valid then v_error:='consent_or_destination_changed'; end if;
    end if;
    if v_valid and v_job.kind='review_summary'
      and not exists(select 1 from public.opportunities o where o.organisation_id is not null and o.status='pending_review') then
      v_valid:=false; v_error:='no_pending_reviews';
    end if;
    if v_valid then
      update private.notification_jobs set state='processing',attempts=attempts+1,lease_token=gen_random_uuid(),
        lease_expires_at=statement_timestamp()+interval '2 minutes',updated_at=statement_timestamp()
        where id=v_job.id returning * into v_job;
      job_id:=v_job.id; claim_token:=v_job.lease_token; recipient_user_id:=v_job.recipient_user_id;
      recipient_email:=case when p_channel='review_email' then v_email else null end;
      recipient_phone:=case when p_channel='whatsapp' then v_phone else null end;
      title:=v_job.title; body:=v_job.body; target_path:=v_job.target_path; kind:=v_job.kind; template_key:=v_job.template_key; return next;
    else
      update private.notification_jobs set state='cancelled',provider_status='suppressed',last_error_code=v_error,updated_at=statement_timestamp()
        where id=v_job.id;
    end if;
  end loop;
end; $$;
revoke all on function public.notification_worker_claim_review_communications(text,integer) from public,anon,authenticated;
grant execute on function public.notification_worker_claim_review_communications(text,integer) to service_role;

create or replace function public.notification_worker_finish_review_communication(
  p_job_id uuid,p_claim_token uuid,p_result text,p_provider_message_id text default null,p_error_code text default null
)
returns text language plpgsql security definer set search_path=''
as $$
declare v_job private.notification_jobs%rowtype; v_next timestamptz; v_status text;
begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  if p_result is null or p_result not in ('delivered','accepted','retryable_failure','permanent_failure','configuration_required')
    or (p_error_code is not null and p_error_code !~ '^[a-z0-9_]{2,60}$') then raise exception 'invalid provider outcome'; end if;
  if p_result in ('delivered','accepted') and (p_provider_message_id is null or char_length(p_provider_message_id) not between 1 and 200) then
    raise exception 'provider message identifier is required for acknowledged delivery';
  end if;
  select * into v_job from private.notification_jobs where id=p_job_id for update;
  if not found or v_job.audience_scope not in ('platform','organisation') or v_job.state<>'processing'
    or v_job.lease_token<>p_claim_token or v_job.lease_expires_at<statement_timestamp() then raise exception 'review delivery lease is stale' using errcode='40001'; end if;
  if p_result='delivered' then
    update private.notification_jobs set state='delivered',provider_status='delivered',provider_message_id=p_provider_message_id,
      provider_delivered_at=statement_timestamp(),lease_token=null,lease_expires_at=null,last_error_code=null,updated_at=statement_timestamp() where id=p_job_id;
    return 'delivered';
  elsif p_result='accepted' then
    select e.status into v_status from private.whatsapp_status_events e where e.provider_message_id=p_provider_message_id
      order by e.received_at desc limit 1;
    update private.notification_jobs set state=case when v_status in ('delivered','read') then 'delivered' when v_status='failed' then 'failed' else 'accepted' end,
      provider_status=coalesce(v_status,'accepted'),provider_message_id=p_provider_message_id,
      provider_accepted_at=statement_timestamp(),provider_delivered_at=case when v_status in ('delivered','read') then statement_timestamp() else null end,
      lease_token=null,lease_expires_at=null,last_error_code=case when v_status='failed' then 'provider_delivery_failed' else null end,
      updated_at=statement_timestamp() where id=p_job_id;
    return 'accepted';
  elsif p_result='configuration_required' then
    update private.notification_jobs set state='cancelled',provider_status='suppressed',lease_token=null,lease_expires_at=null,
      last_error_code='provider_configuration_required',updated_at=statement_timestamp() where id=p_job_id;
    return 'suppressed';
  elsif p_result='permanent_failure' or v_job.attempts>=6 then
    update private.notification_jobs set state='failed',provider_status='failed',lease_token=null,lease_expires_at=null,
      last_error_code=coalesce(p_error_code,'provider_permanent_failure'),updated_at=statement_timestamp() where id=p_job_id;
    return 'failed';
  else
    v_next:=statement_timestamp()+least(interval '1 hour',interval '30 seconds'*power(2,greatest(v_job.attempts-1,0)));
    update private.notification_jobs set state='pending',provider_status='queued',scheduled_for=v_next,lease_token=null,lease_expires_at=null,
      last_error_code=coalesce(p_error_code,'provider_temporary_failure'),updated_at=statement_timestamp() where id=p_job_id;
    return 'retrying';
  end if;
end; $$;
revoke all on function public.notification_worker_finish_review_communication(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.notification_worker_finish_review_communication(uuid,uuid,text,text,text) to service_role;

create or replace function public.notification_worker_apply_whatsapp_status(p_event_key text,p_provider_message_id text,p_status text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_job_id uuid;
begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  if p_event_key is null or char_length(p_event_key) not between 1 and 200 or p_provider_message_id is null
    or char_length(p_provider_message_id) not between 1 and 200 or p_status not in ('delivered','read','failed') then raise exception 'invalid WhatsApp status'; end if;
  insert into private.whatsapp_status_events(event_key,provider_message_id,status) values(p_event_key,p_provider_message_id,p_status) on conflict do nothing;
  if not found then return false; end if;
  select id into v_job_id from private.notification_jobs where channel='whatsapp' and provider_message_id=p_provider_message_id and state in ('accepted','delivered') for update;
  if v_job_id is not null then
    update private.notification_jobs set state=case when p_status='failed' then 'failed' else 'delivered' end,
      provider_status=p_status,provider_delivered_at=case when p_status in ('delivered','read') then statement_timestamp() else provider_delivered_at end,
      last_error_code=case when p_status='failed' then 'provider_delivery_failed' else null end,updated_at=statement_timestamp() where id=v_job_id;
  end if;
  return true;
end; $$;
revoke all on function public.notification_worker_apply_whatsapp_status(text,text,text) from public,anon,authenticated;
grant execute on function public.notification_worker_apply_whatsapp_status(text,text,text) to service_role;

create or replace function public.review_communication_delivery_history(p_limit integer default 50)
returns table(id uuid,opportunity_id uuid,event_kind text,channel text,state text,provider_status text,attempts smallint,last_error_code text,created_at timestamptz,recipient_masked text,title text)
language plpgsql stable security definer set search_path=''
as $$
begin
  if auth.uid() is null or not private.has_role('administrator') or private.user_has_active_restriction(auth.uid(),'account_access') then
    raise exception 'administrator access required' using errcode='42501'; end if;
  if p_limit not between 1 and 100 then raise exception 'delivery history limit is out of range'; end if;
  return query select j.id,j.opportunity_id,j.kind,case when j.channel='review_email' then 'email' else j.channel end,j.state,j.provider_status,
    j.attempts,j.last_error_code,j.created_at,
    case when j.channel='review_email' and u.email is not null then left(u.email,1)||'***@'||split_part(u.email,'@',2)
      when j.channel='whatsapp' and p.whatsapp_e164 is not null then left(p.whatsapp_e164,3)||'****'||right(p.whatsapp_e164,2) else 'Unavailable' end,
    j.title
  from private.notification_jobs j join auth.users u on u.id=j.recipient_user_id
    left join private.review_communication_preferences p on p.user_id=j.recipient_user_id
  where j.audience_scope in ('platform','organisation') order by j.created_at desc,j.id desc limit p_limit;
end; $$;
revoke all on function public.review_communication_delivery_history(integer) from public,anon;
grant execute on function public.review_communication_delivery_history(integer) to authenticated;

create or replace function public.retry_review_communication(p_job_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_job private.notification_jobs%rowtype;
begin
  if auth.uid() is null or not private.has_role('administrator') or private.user_has_active_restriction(auth.uid(),'account_access') then
    raise exception 'administrator access required' using errcode='42501'; end if;
  select * into v_job from private.notification_jobs where id=p_job_id for update;
  if not found or v_job.audience_scope not in ('platform','organisation') or v_job.state<>'failed' then return false; end if;
  update private.notification_jobs set state='pending',provider_status='queued',attempts=0,scheduled_for=statement_timestamp(),
    lease_token=null,lease_expires_at=null,last_error_code=null,updated_at=statement_timestamp() where id=v_job.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'notification.review_delivery_retried','notification_job',v_job.id,jsonb_build_object('channel',v_job.channel,'kind',v_job.kind));
  return true;
end; $$;
revoke all on function public.retry_review_communication(uuid) from public,anon;
grant execute on function public.retry_review_communication(uuid) to authenticated;

create or replace function private.queue_daily_review_summaries()
returns integer language plpgsql security definer set search_path=''
as $$
declare v_user record; v_pending integer; v_opp uuid; v_count integer:=0; v_date date:=(statement_timestamp() at time zone 'Asia/Kolkata')::date;
begin
  for v_user in select p.user_id from private.review_communication_preferences p
    join public.user_roles r on r.user_id=p.user_id and r.role='administrator'
    where p.daily_pending_summary and p.email_admin_alerts and p.daily_summary_last_date is distinct from v_date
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

create or replace function public.notification_worker_queue_review_summaries()
returns integer language plpgsql security definer set search_path=''
as $$ begin
  if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
  if extract(hour from statement_timestamp() at time zone 'Asia/Kolkata')<>9 then return 0; end if;
  return private.queue_daily_review_summaries();
end; $$;
revoke all on function public.notification_worker_queue_review_summaries() from public,anon,authenticated;
grant execute on function public.notification_worker_queue_review_summaries() to service_role;

-- Admins can use an isolated synthetic event to verify their own delivery path.
-- External addresses are still constrained to .example.invalid by the worker.
create or replace function public.create_review_communication_test(p_opportunity_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$ declare v_op public.opportunities%rowtype;
begin
  if auth.uid() is null or not private.has_role('administrator') or private.user_has_active_restriction(auth.uid(),'account_access') then
    raise exception 'administrator access required' using errcode='42501'; end if;
  select * into v_op from public.opportunities where id=p_opportunity_id;
  if not found or v_op.organisation_id is null then raise exception 'synthetic organisation event is required'; end if;
  insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path)
    values(auth.uid(),v_op.id,'system','Synthetic Zevunio notification test','This local test checks your configured administrator communication channels.',
      'review-communication-test:'||auth.uid()::text||':'||gen_random_uuid()::text,'/admin/settings/notifications/delivery');
  perform private.enqueue_review_communication(auth.uid(),v_op.id,'review_submission','platform','Synthetic event awaiting approval — '||v_op.title,
    'This is a synthetic local notification test. No event decision or publication was performed.',
    '/admin/organiser-opportunities','review-test:'||auth.uid()::text||':'||gen_random_uuid()::text,'admin_new_submission');
  return true;
end; $$;
revoke all on function public.create_review_communication_test(uuid) from public,anon;
grant execute on function public.create_review_communication_test(uuid) to authenticated;

comment on table private.review_communication_preferences is 'Private per-account transactional organiser and reviewer delivery preferences. Phone values and verification stamps are never selectable by API roles.';
comment on table private.whatsapp_status_events is 'Redacted idempotency records for Meta-compatible WhatsApp delivery status webhooks. Raw payloads and phone numbers are not retained.';
comment on function public.notification_worker_claim_review_communications(text,integer) is 'Service-only, current-role/current-membership and consent-checked claim path for review email and WhatsApp mock jobs.';

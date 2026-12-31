-- Phase 7 notification foundation: retain public.notifications as the inbox
-- and keep scheduling/delivery state in the non-exposed private schema.
alter table public.notification_preferences
  -- Matching opportunity alerts are optional/promotion-like and must opt in.
  add column in_app_opportunity_alerts boolean not null default false,
  add column in_app_deadline_reminders boolean not null default true,
  add column in_app_event_reminders boolean not null default true,
  add column in_app_material_updates boolean not null default true,
  add column email_deadline_reminders boolean not null default false,
  add column email_event_reminders boolean not null default false,
  add column email_opportunity_alerts boolean not null default false,
  add column email_digests boolean not null default false,
  add column digest_frequency text not null default 'off' check(digest_frequency in ('off','daily','weekly')),
  add column timezone text not null default 'Asia/Kolkata'
    check(timezone in ('Asia/Kolkata','UTC','Asia/Dubai','Europe/London','America/New_York','America/Los_Angeles')),
  add column quiet_hours_start time,
  add column quiet_hours_end time,
  add constraint notification_preferences_quiet_hours_pair_check
    check((quiet_hours_start is null)=(quiet_hours_end is null));
-- Preserve current users' selections; new profiles can choose the one-hour reminder.
alter table public.notification_preferences alter column reminder_lead_hours
  set default array[168,24,1]::smallint[];
grant update (in_app_opportunity_alerts,in_app_deadline_reminders,in_app_event_reminders,
  in_app_material_updates,email_enabled,email_deadline_reminders,email_event_reminders,
  email_opportunity_alerts,email_digests,digest_frequency,timezone,quiet_hours_start,
  quiet_hours_end,deadline_reminders_enabled,reminder_lead_hours)
  on public.notification_preferences to authenticated;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check(kind in(
  'deadline_reminder','event_reminder','opportunity_alert','opportunity_update',
  'verification_update','submission_update','system'));
alter table public.notifications
  add column target_path text,
  add column archived_at timestamptz,
  add constraint notifications_safe_target_path_check check(
    target_path is null or(target_path like '/%' and target_path not like '//%' and target_path !~ '[[:cntrl:]]'));
create index notifications_inbox_idx on public.notifications(user_id,created_at desc,id desc) where archived_at is null;
create index notifications_unread_idx on public.notifications(user_id,created_at desc) where read_at is null and archived_at is null;
grant update(archived_at) on public.notifications to authenticated;

create table private.notification_jobs(
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  kind text not null check(kind in('deadline_reminder','event_reminder','opportunity_alert','opportunity_update')),
  channel text not null check(channel in('in_app','email')),
  title text not null check(char_length(title) between 1 and 160),
  body text not null check(char_length(body) between 1 and 1000),
  target_path text not null check(target_path like '/%' and target_path not like '//%' and target_path !~ '[[:cntrl:]]'),
  dedupe_key text not null check(char_length(dedupe_key) between 1 and 240),
  scheduled_for timestamptz not null,
  state text not null default 'pending' check(state in('pending','processing','delivered','cancelled','failed')),
  attempts smallint not null default 0 check(attempts between 0 and 6),
  lease_token uuid,
  lease_expires_at timestamptz,
  last_error_code text check(last_error_code is null or last_error_code ~ '^[a-z0-9_]{2,60}$'),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  delivered_at timestamptz,
  unique(dedupe_key,channel),
  check((state='processing')=(lease_token is not null and lease_expires_at is not null))
);
create index notification_jobs_due_idx on private.notification_jobs(scheduled_for,id) where state='pending';
create index notification_jobs_recipient_idx on private.notification_jobs(recipient_user_id,opportunity_id,state);
alter table private.notification_jobs enable row level security;
revoke all on private.notification_jobs from public,anon,authenticated,service_role;

create table private.notification_alert_events(
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  event_key text not null unique,
  cursor_user_id uuid,
  state text not null default 'pending' check(state in('pending','processing','complete','cancelled')),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp()
);
create index notification_alert_events_pending_idx on private.notification_alert_events(created_at,id)
  where state in('pending','processing');
alter table private.notification_alert_events enable row level security;
revoke all on private.notification_alert_events from public,anon,authenticated,service_role;

create or replace function private.enqueue_saved_opportunity_reminders(p_user_id uuid,p_opportunity_id uuid)
returns integer language plpgsql security definer set search_path=''
as $$
declare v_o public.opportunities%rowtype; v_p public.notification_preferences%rowtype;
  v_hour smallint; v_at timestamptz; v_key text; v_count integer:=0;
begin
  select * into v_o from public.opportunities where id=p_opportunity_id;
  select * into v_p from public.notification_preferences where user_id=p_user_id;
  if v_o.id is null or v_p.user_id is null or v_o.status<>'published' or v_o.moderation_state<>'normal'
    or v_o.registration_deadline<=statement_timestamp() or(v_o.ends_at is not null and v_o.ends_at<=statement_timestamp()) then return 0; end if;
  if v_p.deadline_reminders_enabled then
    foreach v_hour in array v_p.reminder_lead_hours loop
      v_at:=v_o.registration_deadline-(v_hour::text||' hours')::interval;
      if v_at>statement_timestamp() then
        v_key:='deadline:'||p_user_id::text||':'||p_opportunity_id::text||':'||v_o.registration_deadline::text||':'||v_hour::text;
        if v_p.in_app_deadline_reminders then
          insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for)
          values(p_user_id,p_opportunity_id,'deadline_reminder','in_app','Registration closes soon',
            'Your saved opportunity registration closes in '||v_hour::text||' hours. A bookmark does not mean you have registered.',
            '/opportunities/'||p_opportunity_id::text,v_key,v_at)
          on conflict(dedupe_key,channel) do update set state='pending',scheduled_for=excluded.scheduled_for,
            lease_token=null,lease_expires_at=null,updated_at=statement_timestamp()
          where private.notification_jobs.state='cancelled';
          v_count:=v_count+1;
        end if;
        if v_p.email_enabled and v_p.email_deadline_reminders then
          insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for)
          values(p_user_id,p_opportunity_id,'deadline_reminder','email','Registration closes soon',
            'Your saved opportunity registration closes in '||v_hour::text||' hours. A bookmark does not mean you have registered.',
            '/opportunities/'||p_opportunity_id::text,v_key,v_at)
          on conflict(dedupe_key,channel) do update set state='pending',scheduled_for=excluded.scheduled_for,
            lease_token=null,lease_expires_at=null,updated_at=statement_timestamp()
          where private.notification_jobs.state='cancelled';
          v_count:=v_count+1;
        end if;
      end if;
    end loop;
  end if;
  if v_o.starts_at is not null and v_o.starts_at-interval '24 hours'>statement_timestamp() then
    v_at:=v_o.starts_at-interval '24 hours'; v_key:='event:'||p_user_id::text||':'||p_opportunity_id::text||':'||v_o.starts_at::text;
    if v_p.in_app_event_reminders then
      insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for)
      values(p_user_id,p_opportunity_id,'event_reminder','in_app','Your saved opportunity begins tomorrow',
        'Your saved opportunity is scheduled to begin in about 24 hours. A bookmark does not mean you have registered.',
        '/opportunities/'||p_opportunity_id::text,v_key,v_at)
      on conflict(dedupe_key,channel) do update set state='pending',scheduled_for=excluded.scheduled_for,
        lease_token=null,lease_expires_at=null,updated_at=statement_timestamp()
      where private.notification_jobs.state='cancelled';
      v_count:=v_count+1;
    end if;
    if v_p.email_enabled and v_p.email_event_reminders then
      insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for)
      values(p_user_id,p_opportunity_id,'event_reminder','email','Your saved opportunity begins tomorrow',
        'Your saved opportunity is scheduled to begin in about 24 hours. A bookmark does not mean you have registered.',
        '/opportunities/'||p_opportunity_id::text,v_key,v_at)
      on conflict(dedupe_key,channel) do update set state='pending',scheduled_for=excluded.scheduled_for,
        lease_token=null,lease_expires_at=null,updated_at=statement_timestamp()
      where private.notification_jobs.state='cancelled';
      v_count:=v_count+1;
    end if;
  end if;
  return v_count;
end; $$;
revoke all on function private.enqueue_saved_opportunity_reminders(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function private.schedule_saved_opportunity_reminders()
returns trigger language plpgsql security definer set search_path=''
as $$ begin perform private.enqueue_saved_opportunity_reminders(new.user_id,new.opportunity_id); return new; end; $$;
revoke all on function private.schedule_saved_opportunity_reminders() from public,anon,authenticated,service_role;
create trigger saved_opportunity_notification_schedule after insert on public.saved_opportunities
for each row execute function private.schedule_saved_opportunity_reminders();

create or replace function private.cancel_saved_opportunity_reminders()
returns trigger language plpgsql security definer set search_path=''
as $$ begin
 update private.notification_jobs set state='cancelled',updated_at=statement_timestamp(),lease_token=null,lease_expires_at=null
 where recipient_user_id=old.user_id and opportunity_id=old.opportunity_id
   and kind in('deadline_reminder','event_reminder') and state in('pending','processing');
 return old;
end; $$;
revoke all on function private.cancel_saved_opportunity_reminders() from public,anon,authenticated,service_role;
create trigger saved_opportunity_notification_cancel after delete on public.saved_opportunities
for each row execute function private.cancel_saved_opportunity_reminders();

create or replace function private.refresh_saved_opportunity_reminders()
returns trigger language plpgsql security definer set search_path=''
as $$ declare v_saved record;
begin
 update private.notification_jobs set state='cancelled',updated_at=statement_timestamp(),lease_token=null,lease_expires_at=null
 where opportunity_id=new.id and kind in('deadline_reminder','event_reminder') and state in('pending','processing');
 if new.status='published' and new.moderation_state='normal' and new.registration_deadline>statement_timestamp()
   and(new.ends_at is null or new.ends_at>statement_timestamp()) then
   for v_saved in select so.user_id from public.saved_opportunities so where so.opportunity_id=new.id loop
     perform private.enqueue_saved_opportunity_reminders(v_saved.user_id,new.id);
   end loop;
 end if;
 return new;
end; $$;
revoke all on function private.refresh_saved_opportunity_reminders() from public,anon,authenticated,service_role;
create trigger opportunity_notification_reschedule after update of registration_deadline,starts_at,ends_at,status,moderation_state
on public.opportunities for each row execute function private.refresh_saved_opportunity_reminders();

create or replace function private.enqueue_published_opportunity_alert()
returns trigger language plpgsql security definer set search_path=''
as $$ declare v_key text;
begin
 if new.status='published' and new.moderation_state='normal'
   and(tg_op='INSERT' or old.status is distinct from 'published' or old.moderation_state is distinct from 'normal')
   and new.registration_deadline>statement_timestamp() and(new.ends_at is null or new.ends_at>statement_timestamp()) then
   v_key:='published:'||new.id::text||':'||coalesce(new.published_at,new.updated_at)::text;
   insert into private.notification_alert_events(opportunity_id,event_key) values(new.id,v_key) on conflict(event_key) do nothing;
 end if;
 return new;
end; $$;
revoke all on function private.enqueue_published_opportunity_alert() from public,anon,authenticated,service_role;
create trigger opportunity_published_notification_fanout after insert or update of status,moderation_state
on public.opportunities for each row execute function private.enqueue_published_opportunity_alert();

create or replace function private.enqueue_material_opportunity_update()
returns trigger language plpgsql security definer set search_path=''
as $$ declare v_saved record; v_key text; v_title text;
begin
 if new.status<>'published' or new.moderation_state<>'normal' or old.status<>'published' or old.moderation_state<>'normal' then return new; end if;
 if old.registration_deadline is not distinct from new.registration_deadline and old.starts_at is not distinct from new.starts_at
   and old.city is not distinct from new.city and old.venue is not distinct from new.venue
   and old.registration_fee is not distinct from new.registration_fee then return new; end if;
 v_key:='material-update:'||new.id::text||':'||new.updated_at::text;
 v_title:=case when new.registration_deadline is distinct from old.registration_deadline then 'Saved opportunity deadline updated'
   when new.starts_at is distinct from old.starts_at then 'Saved opportunity event date updated' else 'Saved opportunity details updated' end;
 for v_saved in select so.user_id,p.in_app_material_updates,p.email_enabled,p.email_opportunity_alerts
   from public.saved_opportunities so join public.notification_preferences p on p.user_id=so.user_id where so.opportunity_id=new.id loop
   if v_saved.in_app_material_updates then
     insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path)
     values(v_saved.user_id,new.id,'opportunity_update',v_title,
       'An approved update was made to an opportunity you saved. Review its current details before taking action.',
       v_key||':'||v_saved.user_id::text,'/opportunities/'||new.id::text)
     on conflict(dedupe_key) where dedupe_key is not null do nothing;
   end if;
   if v_saved.email_enabled and v_saved.email_opportunity_alerts then
     insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for)
     values(v_saved.user_id,new.id,'opportunity_update','email',v_title,
       'An approved update was made to an opportunity you saved. Review its current details before taking action.',
       '/opportunities/'||new.id::text,v_key||':'||v_saved.user_id::text,statement_timestamp()) on conflict do nothing;
   end if;
 end loop;
 return new;
end; $$;
revoke all on function private.enqueue_material_opportunity_update() from public,anon,authenticated,service_role;
create trigger opportunity_material_update_notification after update of registration_deadline,starts_at,city,venue,registration_fee
on public.opportunities for each row execute function private.enqueue_material_opportunity_update();

create or replace function private.process_notification_alert_batch(p_event_id uuid,p_limit integer default 100)
returns integer language plpgsql security definer set search_path=''
as $$
declare v_event private.notification_alert_events%rowtype; v_o public.opportunities%rowtype; v_candidate record;
 v_previous_sub text; v_done integer:=0; v_last uuid; v_match boolean;
begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 if p_limit not between 1 and 250 then raise exception 'batch limit out of range'; end if;
 select * into v_event from private.notification_alert_events where id=p_event_id for update;
 if not found or v_event.state in('complete','cancelled') then return 0; end if;
 select * into v_o from public.opportunities where id=v_event.opportunity_id;
 if not found or v_o.status<>'published' or v_o.moderation_state<>'normal' or v_o.registration_deadline<=statement_timestamp()
   or(v_o.registration_opens_at is not null and v_o.registration_opens_at>statement_timestamp()+interval '14 days')
   or(v_o.ends_at is not null and v_o.ends_at<=statement_timestamp())
   or(v_o.organisation_id is not null and not private.is_verified_organisation(v_o.organisation_id)) then
   update private.notification_alert_events set state='cancelled',updated_at=statement_timestamp() where id=p_event_id; return 0;
 end if;
 v_previous_sub:=current_setting('request.jwt.claim.sub',true);
 for v_candidate in
   select r.user_id from public.user_roles r join public.notification_preferences p on p.user_id=r.user_id
   where r.role='student' and p.in_app_opportunity_alerts and(v_event.cursor_user_id is null or r.user_id>v_event.cursor_user_id)
     and exists(select 1 from public.student_profiles sp where sp.user_id=r.user_id)
     and(exists(select 1 from public.student_discovery_preferences dp where dp.user_id=r.user_id and dp.explore_everything)
       or exists(select 1 from public.student_discovery_preferences dp where dp.user_id=r.user_id and dp.all_opportunity_types)
       or exists(select 1 from public.student_opportunity_preferences op where op.user_id=r.user_id and op.opportunity_type_id=v_o.opportunity_type_id)
       or exists(select 1 from public.student_interests si join public.opportunity_interests oi on oi.interest_id=si.interest_id where si.user_id=r.user_id and oi.opportunity_id=v_o.id)
       or exists(select 1 from public.student_custom_interests ci where ci.user_id=r.user_id and v_o.search_document@@websearch_to_tsquery('simple',ci.name))
       or exists(select 1 from public.student_profile_skills ss join public.opportunity_skills os on os.opportunity_id=v_o.id and os.skill_id=ss.skill_id where ss.user_id=r.user_id))
   order by r.user_id limit p_limit
 loop
   v_last:=v_candidate.user_id; perform set_config('request.jwt.claim.sub',v_candidate.user_id::text,true);
   if private.can_discover_opportunities() and private.is_student_eligible_for_opportunity(v_o.id) then
     v_match:=exists(select 1 from public.student_discovery_preferences dp where dp.user_id=v_candidate.user_id and dp.explore_everything)
       or exists(select 1 from public.student_interests si join public.opportunity_interests oi on oi.interest_id=si.interest_id where si.user_id=v_candidate.user_id and oi.opportunity_id=v_o.id)
       or exists(select 1 from public.student_custom_interests ci where ci.user_id=v_candidate.user_id and v_o.search_document@@websearch_to_tsquery('simple',ci.name))
       or exists(select 1 from public.student_profile_skills ss join public.opportunity_skills os on os.opportunity_id=v_o.id and os.skill_id=ss.skill_id where ss.user_id=v_candidate.user_id)
       or exists(select 1 from public.student_discovery_preferences dp where dp.user_id=v_candidate.user_id and dp.all_opportunity_types)
       or exists(select 1 from public.student_opportunity_preferences op where op.user_id=v_candidate.user_id and op.opportunity_type_id=v_o.opportunity_type_id);
     if v_match then
       insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path)
       values(v_candidate.user_id,v_o.id,'opportunity_alert','A new opportunity matches your preferences',
         'A newly approved opportunity may match your interests or preferred opportunity types. Confirm all requirements before applying.',
         'opportunity-alert:'||v_event.event_key||':'||v_candidate.user_id::text,'/opportunities/'||v_o.id::text)
       on conflict(dedupe_key) where dedupe_key is not null do nothing;
       insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for)
       select v_candidate.user_id,v_o.id,'opportunity_alert','email','A new opportunity may interest you',
         'A newly approved opportunity may match your preferences. Review its eligibility and details before applying.',
         '/opportunities/'||v_o.id::text,'opportunity-alert-email:'||v_event.event_key||':'||v_candidate.user_id::text,statement_timestamp()
       from public.notification_preferences p where p.user_id=v_candidate.user_id and p.email_enabled and p.email_opportunity_alerts
       on conflict do nothing;
     end if;
   end if;
   v_done:=v_done+1;
 end loop;
 perform set_config('request.jwt.claim.sub',coalesce(v_previous_sub,''),true);
 if v_last is not null then update private.notification_alert_events set cursor_user_id=v_last,state='processing',updated_at=statement_timestamp() where id=p_event_id; end if;
 if v_done<p_limit then update private.notification_alert_events set state='complete',updated_at=statement_timestamp() where id=p_event_id; end if;
 return v_done;
end; $$;
revoke all on function private.process_notification_alert_batch(uuid,integer) from public,anon,authenticated;
grant execute on function private.process_notification_alert_batch(uuid,integer) to service_role;

create or replace function private.claim_notification_email_jobs(p_limit integer default 25)
returns table(job_id uuid,claim_token uuid,recipient_email text,title text,body text,target_path text,kind text)
language plpgsql security definer set search_path=''
as $$ declare v_job private.notification_jobs%rowtype; v_sub text; v_email text;
begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 if p_limit not between 1 and 100 then raise exception 'batch limit out of range'; end if;
 update private.notification_jobs set state='pending',lease_token=null,lease_expires_at=null,updated_at=statement_timestamp()
   where state='processing' and lease_expires_at<statement_timestamp();
 for v_job in select j.* from private.notification_jobs j where j.channel='email' and j.state='pending' and j.scheduled_for<=statement_timestamp()
   order by j.scheduled_for,j.id for update skip locked limit p_limit
 loop
   v_sub:=current_setting('request.jwt.claim.sub',true); perform set_config('request.jwt.claim.sub',v_job.recipient_user_id::text,true);
   select u.email into v_email from auth.users u where u.id=v_job.recipient_user_id and u.deleted_at is null
     and(u.banned_until is null or u.banned_until<=statement_timestamp());
   if v_email is not null and private.can_discover_opportunities() and private.is_student_eligible_for_opportunity(v_job.opportunity_id)
     and(v_job.kind not in('deadline_reminder','event_reminder') or exists(select 1 from public.saved_opportunities s where s.user_id=v_job.recipient_user_id and s.opportunity_id=v_job.opportunity_id))
     and exists(select 1 from public.opportunities o where o.id=v_job.opportunity_id and o.status='published' and o.moderation_state='normal'
       and o.registration_deadline>statement_timestamp() and(o.registration_opens_at is null or o.registration_opens_at<=statement_timestamp()+interval '14 days')
       and(o.ends_at is null or o.ends_at>statement_timestamp())
       and(o.organisation_id is null or private.is_verified_organisation(o.organisation_id)))
     and exists(select 1 from public.notification_preferences p where p.user_id=v_job.recipient_user_id and p.email_enabled
       and case v_job.kind when 'deadline_reminder' then p.email_deadline_reminders when 'event_reminder' then p.email_event_reminders else p.email_opportunity_alerts end) then
     update private.notification_jobs set state='processing',attempts=attempts+1,lease_token=gen_random_uuid(),
       lease_expires_at=statement_timestamp()+interval '2 minutes',updated_at=statement_timestamp()
     where id=v_job.id returning * into v_job;
     job_id:=v_job.id; claim_token:=v_job.lease_token; recipient_email:=v_email; title:=v_job.title; body:=v_job.body;
     target_path:=v_job.target_path; kind:=v_job.kind; return next;
   else
     update private.notification_jobs set state='cancelled',updated_at=statement_timestamp(),last_error_code='recipient_no_longer_eligible'
       where id=v_job.id;
   end if;
   perform set_config('request.jwt.claim.sub',coalesce(v_sub,''),true);
 end loop;
end; $$;
revoke all on function private.claim_notification_email_jobs(integer) from public,anon,authenticated;
grant execute on function private.claim_notification_email_jobs(integer) to service_role;

create or replace function private.finish_notification_email_job(p_job_id uuid,p_claim_token uuid,p_success boolean,p_error_code text default null)
returns text language plpgsql security definer set search_path=''
as $$ declare v_job private.notification_jobs%rowtype;
begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 select * into v_job from private.notification_jobs where id=p_job_id for update;
 if not found or v_job.state<>'processing' or v_job.lease_token<>p_claim_token or v_job.lease_expires_at<statement_timestamp() then
   raise exception 'notification job claim is stale' using errcode='40001'; end if;
 if p_success then update private.notification_jobs set state='delivered',delivered_at=statement_timestamp(),
   lease_token=null,lease_expires_at=null,last_error_code=null,updated_at=statement_timestamp() where id=p_job_id; return 'delivered'; end if;
 if p_error_code is null or p_error_code !~ '^[a-z0-9_]{2,60}$' then raise exception 'invalid failure code'; end if;
 if v_job.attempts>=6 then update private.notification_jobs set state='failed',lease_token=null,lease_expires_at=null,
   last_error_code=p_error_code,updated_at=statement_timestamp() where id=p_job_id; return 'failed'; end if;
 update private.notification_jobs set state='pending',lease_token=null,lease_expires_at=null,last_error_code=p_error_code,
   scheduled_for=statement_timestamp()+make_interval(secs=>least(3600,(30*power(2,greatest(v_job.attempts-1,0)))::integer)),
   updated_at=statement_timestamp() where id=p_job_id;
 return 'retry_scheduled';
end; $$;
revoke all on function private.finish_notification_email_job(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function private.finish_notification_email_job(uuid,uuid,boolean,text) to service_role;

create or replace function private.deliver_due_in_app_notifications(p_limit integer default 100)
returns integer language plpgsql security definer set search_path=''
as $$ declare v_job private.notification_jobs%rowtype; v_sub text; v_count integer:=0;
begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 if p_limit not between 1 and 250 then raise exception 'batch limit out of range'; end if;
 for v_job in select j.* from private.notification_jobs j where j.channel='in_app' and j.state='pending' and j.scheduled_for<=statement_timestamp()
   order by j.scheduled_for,j.id for update skip locked limit p_limit
 loop
   v_sub:=current_setting('request.jwt.claim.sub',true); perform set_config('request.jwt.claim.sub',v_job.recipient_user_id::text,true);
   if private.can_discover_opportunities() and private.is_student_eligible_for_opportunity(v_job.opportunity_id)
     and(v_job.kind not in('deadline_reminder','event_reminder') or exists(select 1 from public.saved_opportunities s where s.user_id=v_job.recipient_user_id and s.opportunity_id=v_job.opportunity_id))
     and exists(select 1 from public.opportunities o where o.id=v_job.opportunity_id and o.status='published' and o.moderation_state='normal'
       and o.registration_deadline>statement_timestamp() and(o.ends_at is null or o.ends_at>statement_timestamp())
       and(o.organisation_id is null or private.is_verified_organisation(o.organisation_id)))
     and exists(select 1 from public.notification_preferences p where p.user_id=v_job.recipient_user_id
       and case v_job.kind when 'deadline_reminder' then p.deadline_reminders_enabled and p.in_app_deadline_reminders
        when 'event_reminder' then p.in_app_event_reminders
        when 'opportunity_alert' then p.in_app_opportunity_alerts
        when 'opportunity_update' then p.in_app_material_updates else false end) then
     insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path)
     values(v_job.recipient_user_id,v_job.opportunity_id,v_job.kind,v_job.title,v_job.body,v_job.dedupe_key,v_job.target_path)
     on conflict(dedupe_key) where dedupe_key is not null do nothing;
     update private.notification_jobs set state='delivered',delivered_at=statement_timestamp(),updated_at=statement_timestamp() where id=v_job.id;
     v_count:=v_count+1;
   else
     update private.notification_jobs set state='cancelled',updated_at=statement_timestamp(),last_error_code='recipient_no_longer_eligible' where id=v_job.id;
   end if;
   perform set_config('request.jwt.claim.sub',coalesce(v_sub,''),true);
 end loop;
 return v_count;
end; $$;
revoke all on function private.deliver_due_in_app_notifications(integer) from public,anon,authenticated;
grant execute on function private.deliver_due_in_app_notifications(integer) to service_role;

create or replace function private.notification_worker_status()
returns jsonb language plpgsql stable security definer set search_path=''
as $$ begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 return jsonb_build_object('pending',(select count(*) from private.notification_jobs where state='pending'),
   'processing',(select count(*) from private.notification_jobs where state='processing'),
   'failed',(select count(*) from private.notification_jobs where state='failed'),
   'alerts_pending',(select count(*) from private.notification_alert_events where state in('pending','processing')));
end; $$;
revoke all on function private.notification_worker_status() from public,anon,authenticated;
grant execute on function private.notification_worker_status() to service_role;
comment on table private.notification_jobs is 'Private lease-claimed notification delivery outbox; no API client access.';
comment on table private.notification_alert_events is 'Bounded cursor events for personalized alerts after publication approval.';
comment on column public.notification_preferences.email_enabled is 'Explicit opt-in gate for optional email categories; defaults false.';

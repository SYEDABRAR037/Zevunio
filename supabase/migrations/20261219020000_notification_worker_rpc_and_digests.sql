-- Public RPC surface for the local service worker. Every entry point checks
-- the service-role claim; private schema objects remain non-exposed.
alter table private.notification_jobs drop constraint notification_jobs_kind_check;
alter table private.notification_jobs add constraint notification_jobs_kind_check
  check(kind in('deadline_reminder','event_reminder','opportunity_alert','opportunity_update','opportunity_digest'));
alter table public.notification_preferences add column digest_last_checked_on date;
alter table public.notification_preferences add constraint notification_preferences_quiet_hours_nonzero_check
  check(quiet_hours_start is null or quiet_hours_start<>quiet_hours_end);

create or replace function private.next_notification_time_outside_quiet_hours(p_user_id uuid,p_at timestamptz)
returns timestamptz language plpgsql stable security definer set search_path=''
as $$ declare v_p public.notification_preferences%rowtype; v_local timestamp; v_clock time; v_end_date date;
begin
 select * into v_p from public.notification_preferences where user_id=p_user_id;
 if not found or v_p.quiet_hours_start is null or v_p.quiet_hours_end is null then return p_at; end if;
 v_local:=p_at at time zone v_p.timezone; v_clock:=v_local::time;
 if v_p.quiet_hours_start<v_p.quiet_hours_end then
   if v_clock>=v_p.quiet_hours_start and v_clock<v_p.quiet_hours_end then
     return ((v_local::date+v_p.quiet_hours_end)::timestamp at time zone v_p.timezone);
   end if;
 elsif v_clock>=v_p.quiet_hours_start or v_clock<v_p.quiet_hours_end then
   v_end_date:=v_local::date+case when v_clock>=v_p.quiet_hours_start then 1 else 0 end;
   return ((v_end_date+v_p.quiet_hours_end)::timestamp at time zone v_p.timezone);
 end if;
 return p_at;
end; $$;
revoke all on function private.next_notification_time_outside_quiet_hours(uuid,timestamptz) from public,anon,authenticated,service_role;

create or replace function public.notification_worker_defer_email_job(p_job_id uuid,p_claim_token uuid)
returns boolean language plpgsql security definer set search_path=''
as $$ declare v_job private.notification_jobs%rowtype; v_next timestamptz;
begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 select * into v_job from private.notification_jobs where id=p_job_id for update;
 if not found or v_job.state<>'processing' or v_job.lease_token<>p_claim_token or v_job.lease_expires_at<statement_timestamp() then
   raise exception 'notification job claim is stale' using errcode='40001'; end if;
 v_next:=private.next_notification_time_outside_quiet_hours(v_job.recipient_user_id,statement_timestamp());
 if v_next<=statement_timestamp() then return false; end if;
 update private.notification_jobs set state='pending',scheduled_for=v_next,lease_token=null,lease_expires_at=null,updated_at=statement_timestamp()
 where id=p_job_id;
 return true;
end; $$;
revoke all on function public.notification_worker_defer_email_job(uuid,uuid) from public,anon,authenticated;
grant execute on function public.notification_worker_defer_email_job(uuid,uuid) to service_role;

create or replace function public.notification_worker_process_alerts(p_event_limit integer default 10,p_candidate_limit integer default 100)
returns integer language plpgsql security definer set search_path=''
as $$ declare v_event record; v_total integer:=0;
begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 if p_event_limit not between 1 and 25 or p_candidate_limit not between 1 and 250 then raise exception 'batch limit out of range'; end if;
 for v_event in select e.id from private.notification_alert_events e where e.state in('pending','processing')
   order by e.created_at,e.id for update skip locked limit p_event_limit loop
   v_total:=v_total+private.process_notification_alert_batch(v_event.id,p_candidate_limit);
 end loop;
 return v_total;
end; $$;
revoke all on function public.notification_worker_process_alerts(integer,integer) from public,anon,authenticated;
grant execute on function public.notification_worker_process_alerts(integer,integer) to service_role;

create or replace function public.notification_worker_process_in_app(p_limit integer default 100)
returns integer language plpgsql security definer set search_path=''
as $$ begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 return private.deliver_due_in_app_notifications(p_limit);
end; $$;
revoke all on function public.notification_worker_process_in_app(integer) from public,anon,authenticated;
grant execute on function public.notification_worker_process_in_app(integer) to service_role;

create or replace function public.notification_worker_claim_email(p_limit integer default 25)
returns table(job_id uuid,claim_token uuid,recipient_email text,title text,body text,target_path text,kind text)
language plpgsql security definer set search_path=''
as $$ begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 return query select * from private.claim_notification_email_jobs(p_limit);
end; $$;
revoke all on function public.notification_worker_claim_email(integer) from public,anon,authenticated;
grant execute on function public.notification_worker_claim_email(integer) to service_role;

create or replace function public.notification_worker_finish_email(p_job_id uuid,p_claim_token uuid,p_success boolean,p_error_code text default null)
returns text language plpgsql security definer set search_path=''
as $$ begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 return private.finish_notification_email_job(p_job_id,p_claim_token,p_success,p_error_code);
end; $$;
revoke all on function public.notification_worker_finish_email(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.notification_worker_finish_email(uuid,uuid,boolean,text) to service_role;

create or replace function public.notification_worker_status()
returns jsonb language plpgsql stable security definer set search_path=''
as $$ begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 return private.notification_worker_status();
end; $$;
revoke all on function public.notification_worker_status() from public,anon,authenticated;
grant execute on function public.notification_worker_status() to service_role;

create or replace function public.notification_worker_queue_digests(p_limit integer default 100)
returns integer language plpgsql security definer set search_path=''
as $$ declare v_user record; v_previous_sub text; v_opp uuid; v_key text; v_local timestamp; v_date date; v_count integer:=0;
begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 if p_limit not between 1 and 250 then raise exception 'batch limit out of range'; end if;
 v_previous_sub:=current_setting('request.jwt.claim.sub',true);
 for v_user in select r.user_id,p.timezone,p.digest_frequency from public.user_roles r
   join public.notification_preferences p on p.user_id=r.user_id
   where r.role='student' and p.email_enabled and p.email_digests and p.digest_frequency in('daily','weekly')
     and p.digest_last_checked_on is distinct from (statement_timestamp() at time zone p.timezone)::date
     and extract(hour from statement_timestamp() at time zone p.timezone)=8
     and(p.digest_frequency='daily' or extract(isodow from statement_timestamp() at time zone p.timezone)=1)
   order by r.user_id limit p_limit
 loop
   v_local:=statement_timestamp() at time zone v_user.timezone;
   if extract(hour from v_local)::integer<>8
     or(v_user.digest_frequency='weekly' and extract(isodow from v_local)::integer<>1) then continue; end if;
   v_date:=v_local::date;
   v_key:='digest:'||v_user.digest_frequency||':'||v_user.user_id::text||':'||
     case when v_user.digest_frequency='weekly' then to_char(v_date,'IYYY-IW') else to_char(v_date,'YYYY-MM-DD') end;
   perform set_config('request.jwt.claim.sub',v_user.user_id::text,true);
   if private.can_discover_opportunities() then
     select o.id into v_opp from public.opportunities o
     where o.status='published' and o.moderation_state='normal' and o.registration_deadline>statement_timestamp()
       and(o.ends_at is null or o.ends_at>statement_timestamp())
       and(o.organisation_id is null or private.is_verified_organisation(o.organisation_id))
       and private.is_student_eligible_for_opportunity(o.id)
       and(exists(select 1 from public.student_discovery_preferences dp where dp.user_id=v_user.user_id and (dp.explore_everything or dp.all_opportunity_types))
         or exists(select 1 from public.student_opportunity_preferences op where op.user_id=v_user.user_id and op.opportunity_type_id=o.opportunity_type_id)
         or exists(select 1 from public.student_interests si join public.opportunity_interests oi on oi.interest_id=si.interest_id where si.user_id=v_user.user_id and oi.opportunity_id=o.id)
         or exists(select 1 from public.student_custom_interests ci where ci.user_id=v_user.user_id and o.search_document@@websearch_to_tsquery('simple',ci.name))
         or exists(select 1 from public.student_profile_skills ss join public.opportunity_skills os on os.opportunity_id=o.id and os.skill_id=ss.skill_id where ss.user_id=v_user.user_id))
     order by o.registration_deadline,o.id limit 1;
     if v_opp is not null then
       insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for)
       values(v_user.user_id,v_opp,'opportunity_digest','email',
         case v_user.digest_frequency when 'daily' then 'Your daily Zevunio opportunity digest' else 'Your weekly Zevunio opportunity digest' end,
         'Your digest includes current eligible opportunities. Details are refreshed again at dispatch.',
         '/explore',v_key,statement_timestamp()) on conflict do nothing;
       v_count:=v_count+1;
     end if;
   end if;
   update public.notification_preferences set digest_last_checked_on=v_date where user_id=v_user.user_id;
 end loop;
 perform set_config('request.jwt.claim.sub',coalesce(v_previous_sub,''),true);
 return v_count;
end; $$;
revoke all on function public.notification_worker_queue_digests(integer) from public,anon,authenticated;
grant execute on function public.notification_worker_queue_digests(integer) to service_role;

-- Digests are composed at claim time from current verified access and current
-- eligible records. This replaces the placeholder body with a bounded summary.
create or replace function private.claim_notification_email_jobs(p_limit integer default 25)
returns table(job_id uuid,claim_token uuid,recipient_email text,title text,body text,target_path text,kind text)
language plpgsql security definer set search_path=''
as $$ declare v_job private.notification_jobs%rowtype; v_sub text; v_email text; v_body text; v_timezone text;
begin
 if current_setting('request.jwt.claim.role',true)<>'service_role' then raise exception 'service worker required' using errcode='42501'; end if;
 if p_limit not between 1 and 100 then raise exception 'batch limit out of range'; end if;
 update private.notification_jobs set state='pending',lease_token=null,lease_expires_at=null,updated_at=statement_timestamp()
   where state='processing' and lease_expires_at<statement_timestamp();
 for v_job in select j.* from private.notification_jobs j where j.channel='email' and j.state='pending' and j.scheduled_for<=statement_timestamp()
   order by j.scheduled_for,j.id for update skip locked limit p_limit
 loop
   v_sub:=current_setting('request.jwt.claim.sub',true); v_body:=v_job.body;
   perform set_config('request.jwt.claim.sub',v_job.recipient_user_id::text,true);
   select p.timezone into v_timezone from public.notification_preferences p where p.user_id=v_job.recipient_user_id;
   select u.email into v_email from auth.users u where u.id=v_job.recipient_user_id and u.deleted_at is null
     and(u.banned_until is null or u.banned_until<=statement_timestamp());
   if v_job.kind='opportunity_digest' and v_email is not null and private.can_discover_opportunities()
     and exists(select 1 from public.notification_preferences p where p.user_id=v_job.recipient_user_id
       and p.email_enabled and p.email_digests and p.digest_frequency in('daily','weekly')) then
     select string_agg(format('%s — %s (%s; %s); registration closes %s %s; %s; matches your discovery preferences',
       q.title,q.host,q.category,q.participation_format,
       to_char(q.registration_deadline at time zone v_timezone,'DD Mon HH24:MI'),v_timezone,q.location),E'\n')
       into v_body from (
         select o.title,coalesce(org.name,hc.name,'Host details in Zevunio') as host,c.name as category,
           o.participation_format::text, o.registration_deadline,
           coalesce(nullif(concat_ws(', ',o.city,o.state),''),'Online or details in listing') as location
         from public.opportunities o left join public.organisations org on org.id=o.organisation_id
           left join public.colleges hc on hc.id=o.host_institution_id
           join public.categories c on c.id=o.category_id
         where o.status='published' and o.moderation_state='normal' and o.registration_deadline>statement_timestamp()
           and(o.registration_opens_at is null or o.registration_opens_at<=statement_timestamp()+interval '14 days')
           and(o.ends_at is null or o.ends_at>statement_timestamp())
           and(o.organisation_id is null or private.is_verified_organisation(o.organisation_id))
           and private.is_student_eligible_for_opportunity(o.id)
           and(exists(select 1 from public.student_discovery_preferences dp where dp.user_id=v_job.recipient_user_id and (dp.explore_everything or dp.all_opportunity_types))
             or exists(select 1 from public.student_opportunity_preferences op where op.user_id=v_job.recipient_user_id and op.opportunity_type_id=o.opportunity_type_id)
             or exists(select 1 from public.student_interests si join public.opportunity_interests oi on oi.interest_id=si.interest_id where si.user_id=v_job.recipient_user_id and oi.opportunity_id=o.id)
             or exists(select 1 from public.student_custom_interests ci where ci.user_id=v_job.recipient_user_id and o.search_document@@websearch_to_tsquery('simple',ci.name))
             or exists(select 1 from public.student_profile_skills ss join public.opportunity_skills os on os.opportunity_id=o.id and os.skill_id=ss.skill_id where ss.user_id=v_job.recipient_user_id))
         order by o.registration_deadline,o.id limit 5
       ) q;
   end if;
   if v_email is not null and v_job.kind='opportunity_digest' and v_body is not null
     or(v_email is not null and v_job.kind<>'opportunity_digest' and private.can_discover_opportunities()
       and private.is_student_eligible_for_opportunity(v_job.opportunity_id)
       and(v_job.kind not in('deadline_reminder','event_reminder') or exists(select 1 from public.saved_opportunities s where s.user_id=v_job.recipient_user_id and s.opportunity_id=v_job.opportunity_id))
       and exists(select 1 from public.opportunities o where o.id=v_job.opportunity_id and o.status='published' and o.moderation_state='normal'
         and o.registration_deadline>statement_timestamp() and(o.ends_at is null or o.ends_at>statement_timestamp())
         and(o.organisation_id is null or private.is_verified_organisation(o.organisation_id)))
       and exists(select 1 from public.notification_preferences p where p.user_id=v_job.recipient_user_id and p.email_enabled
         and case v_job.kind when 'deadline_reminder' then p.email_deadline_reminders when 'event_reminder' then p.email_event_reminders else p.email_opportunity_alerts end)) then
     update private.notification_jobs set state='processing',attempts=attempts+1,lease_token=gen_random_uuid(),
       lease_expires_at=statement_timestamp()+interval '2 minutes',updated_at=statement_timestamp()
     where id=v_job.id returning * into v_job;
     job_id:=v_job.id; claim_token:=v_job.lease_token; recipient_email:=v_email; title:=v_job.title; body:=v_body;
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

comment on function public.notification_worker_process_alerts(integer,integer) is 'Service-only bounded personalized opportunity alert batches.';
comment on function public.notification_worker_queue_digests(integer) is 'Queues non-empty daily or Monday 08:00 local-time synthetic/local email digests with deduplication.';

-- Queue alerts are aggregate, trusted operational signals. They intentionally
-- omit reporter, applicant, document and internal-note details.
create or replace function private.notify_pending_review_queue()
returns trigger language plpgsql security definer set search_path=''
as $$ declare v_id uuid; v_title text; v_path text; v_key text; v_recipient record;
begin
 v_id:=coalesce(nullif(to_jsonb(new)->>'id','')::uuid,gen_random_uuid());
 if tg_table_name='student_verifications' then
   if coalesce(to_jsonb(new)->>'status','')<>'pending_review' then return new; end if;
   v_title:='Student verification queue updated'; v_path:='/admin/verifications';
 elsif tg_table_name='opportunity_submissions' then
   if coalesce(to_jsonb(new)->>'status','')<>'pending_review' then return new; end if;
   v_title:='Opportunity submission needs review'; v_path:='/admin/opportunity-submissions';
 elsif tg_table_name='opportunity_revisions' then
   if coalesce(to_jsonb(new)->>'status','')<>'pending_review' then return new; end if;
   v_title:='Opportunity revision needs review'; v_path:='/admin/organiser-opportunities';
 elsif tg_table_name='reports' then
   if coalesce(to_jsonb(new)->>'status','') not in('open','reviewing') then return new; end if;
   v_title:='A new opportunity report needs review'; v_path:='/admin/reports';
 elsif tg_table_name='moderation_appeals' then
   if coalesce(to_jsonb(new)->>'status','') not in('submitted','under_review') then return new; end if;
   v_title:='A moderation appeal needs review'; v_path:='/admin/appeals';
 else
   return new;
 end if;
 for v_recipient in
   select distinct r.user_id from public.user_roles r
   where not private.user_has_active_restriction(r.user_id,'account_access')
     and case when tg_table_name='student_verifications' then
       (r.role='administrator' or(r.role in('moderator','administrator') and exists(
         select 1 from private.verification_reviewer_assignments a where a.user_id=r.user_id and a.revoked_at is null)))
       else r.role in('moderator','administrator') end
     and r.user_id is distinct from nullif(to_jsonb(new)->>case when tg_table_name='student_verifications' then 'user_id'
       when tg_table_name='opportunity_submissions' then 'submitter_id'
       when tg_table_name='moderation_appeals' then 'applicant_id' else 'proposed_by' end,'')::uuid
 loop
   v_key:='review-queue:'||tg_table_name||':'||v_id::text||':'||v_recipient.user_id::text;
   insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path)
   values(v_recipient.user_id,'system',v_title,'A trusted Zevunio review queue has a new item. Open the relevant queue to review it.',
     v_key,v_path)
   on conflict(dedupe_key) where dedupe_key is not null do nothing;
 end loop;
 return new;
end; $$;
revoke all on function private.notify_pending_review_queue() from public,anon,authenticated,service_role;
create trigger notify_verification_review_queue after insert or update of status on public.student_verifications
for each row execute function private.notify_pending_review_queue();
create trigger notify_submission_review_queue after insert on public.opportunity_submissions
for each row execute function private.notify_pending_review_queue();
create trigger notify_revision_review_queue after insert on public.opportunity_revisions
for each row execute function private.notify_pending_review_queue();
create trigger notify_report_review_queue after insert on public.reports
for each row execute function private.notify_pending_review_queue();
create trigger notify_appeal_review_queue after insert on public.moderation_appeals
for each row execute function private.notify_pending_review_queue();
comment on function private.notify_pending_review_queue() is 'Creates deduplicated queue-only reviewer notifications without confidential item details.';

create or replace function private.touch_notification_preferences()
returns trigger language plpgsql set search_path=''
as $$ begin new.updated_at:=statement_timestamp(); return new; end; $$;
revoke all on function private.touch_notification_preferences() from public,anon,authenticated,service_role;
create trigger notification_preferences_touch before update on public.notification_preferences
for each row execute function private.touch_notification_preferences();

create or replace function private.apply_notification_preferences()
returns trigger language plpgsql security definer set search_path=''
as $$ declare v_saved record;
begin
 update private.notification_jobs set state='cancelled',lease_token=null,lease_expires_at=null,updated_at=statement_timestamp()
 where recipient_user_id=new.user_id and state in('pending','processing') and (
   (channel='email' and (not new.email_enabled
     or(kind='deadline_reminder' and(not new.email_deadline_reminders or not new.deadline_reminders_enabled))
     or(kind='event_reminder' and not new.email_event_reminders)
     or(kind='deadline_reminder' and old.reminder_lead_hours is distinct from new.reminder_lead_hours)
     or(kind in('opportunity_alert','opportunity_update') and not new.email_opportunity_alerts)
     or(kind='opportunity_digest' and(not new.email_digests or new.digest_frequency='off'))))
   or(channel='in_app' and(kind='deadline_reminder' and(not new.deadline_reminders_enabled or not new.in_app_deadline_reminders)
     or(kind='deadline_reminder' and old.reminder_lead_hours is distinct from new.reminder_lead_hours)
     or(kind='event_reminder' and not new.in_app_event_reminders)
     or(kind='opportunity_update' and not new.in_app_material_updates)
     or(kind='opportunity_alert' and not new.in_app_opportunity_alerts))));
 for v_saved in select so.opportunity_id from public.saved_opportunities so where so.user_id=new.user_id loop
   perform private.enqueue_saved_opportunity_reminders(new.user_id,v_saved.opportunity_id);
 end loop;
 return new;
end; $$;
revoke all on function private.apply_notification_preferences() from public,anon,authenticated,service_role;
create trigger notification_preferences_reschedule after update on public.notification_preferences
for each row execute function private.apply_notification_preferences();

create or replace function private.notify_saved_opportunity_unavailable()
returns trigger language plpgsql security definer set search_path=''
as $$ declare v_saved record; v_reason text;
begin
 if old.status<>'published' or old.moderation_state<>'normal'
   or(new.status='published' and new.moderation_state='normal') then return new; end if;
 v_reason:=case when new.moderation_state='suspended' then 'suspended' when new.status='cancelled' then 'cancelled' else 'unavailable' end;
 for v_saved in select so.user_id from public.saved_opportunities so where so.opportunity_id=new.id loop
   insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path)
   values(v_saved.user_id,new.id,'opportunity_update','Saved opportunity unavailable',
     'An opportunity you saved is no longer available. Check your saved list for its current status.',
     'opportunity-unavailable:'||new.id::text||':'||v_reason||':'||coalesce(new.updated_at::text,'unknown')||':'||v_saved.user_id::text,
     '/saved')
   on conflict(dedupe_key) where dedupe_key is not null do nothing;
 end loop;
 return new;
end; $$;
revoke all on function private.notify_saved_opportunity_unavailable() from public,anon,authenticated,service_role;
create trigger opportunity_unavailable_notification after update of status,moderation_state on public.opportunities
for each row execute function private.notify_saved_opportunity_unavailable();

create or replace function private.notify_saved_opportunities_after_host_revocation()
returns trigger language plpgsql security definer set search_path=''
as $$ declare v_row record;
begin
 if old.status<>'approved' or new.status not in('rejected','expired','revoked') then return new; end if;
 for v_row in select o.id,so.user_id from public.opportunities o join public.saved_opportunities so on so.opportunity_id=o.id
   where o.organisation_id=new.organisation_id and o.status='published' loop
   insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path)
   values(v_row.user_id,v_row.id,'opportunity_update','Saved opportunity unavailable',
     'An opportunity you saved is no longer available. Check your saved list for its current status.',
     'host-verification-unavailable:'||new.organisation_id::text||':'||new.status::text||':'||coalesce(new.updated_at::text,'unknown')||':'||v_row.user_id::text,
     '/saved')
   on conflict(dedupe_key) where dedupe_key is not null do nothing;
 end loop;
 return new;
end; $$;
revoke all on function private.notify_saved_opportunities_after_host_revocation() from public,anon,authenticated,service_role;
create trigger host_verification_unavailable_notification after update of status on public.organiser_verifications
for each row execute function private.notify_saved_opportunities_after_host_revocation();

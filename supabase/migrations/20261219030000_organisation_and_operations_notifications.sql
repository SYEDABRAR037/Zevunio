-- Phase 7E: notify current organisation members and platform operators from
-- trusted lifecycle changes. Payloads stay generic and contain no evidence,
-- reporter identity, private review notes, invitation tokens, or case details.

create or replace function private.notify_organiser_verification_transition()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_name text; v_title text; v_body text; v_key text; v_member record;
begin
  if old.status is not distinct from new.status or new.status not in('approved','rejected','expired','revoked') then return new; end if;
  select o.name into v_name from public.organisations o where o.id=new.organisation_id;
  if v_name is null then return new; end if;
  v_title:=case new.status when 'approved' then 'Organisation verification approved'
    when 'rejected' then 'Organisation verification needs attention'
    when 'expired' then 'Organisation verification expired' else 'Organisation verification revoked' end;
  v_body:='The verification status for '||v_name||' is now '||new.status::text||'. Open your organisation workspace for permitted next steps.';
  v_key:='organisation-verification:'||new.organisation_id::text||':'||new.status::text||':'||
    to_char(coalesce(new.reviewed_at,new.updated_at) at time zone 'UTC','YYYYMMDDHH24MISSUS');
  for v_member in
    select m.user_id from public.organisation_members m
    where m.organisation_id=new.organisation_id and m.permission in('owner','admin')
      and not private.user_has_active_restriction(m.user_id,'account_access')
  loop
    insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path)
    values(v_member.user_id,'system',v_title,v_body,v_key||':'||v_member.user_id::text,'/organiser/organisation')
    on conflict(dedupe_key) where dedupe_key is not null do nothing;
  end loop;
  return new;
end; $$;
revoke all on function private.notify_organiser_verification_transition() from public,anon,authenticated,service_role;
create trigger notify_organiser_verification_transition after update of status on public.organiser_verifications
for each row when(old.status is distinct from new.status)
execute function private.notify_organiser_verification_transition();

create or replace function private.notify_organisation_member_change()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_organisation uuid; v_action text; v_title text; v_body text; v_permission text;
begin
  if tg_op='DELETE' then
    v_user:=old.user_id; v_organisation:=old.organisation_id; v_action:='removed';
    v_title:='Organisation access changed';
    v_body:='Your organisation workspace access has changed. Contact an organisation administrator if this was unexpected.';
  elsif tg_op='UPDATE' then
    if old.permission is not distinct from new.permission then return new; end if;
    v_user:=new.user_id; v_organisation:=new.organisation_id; v_action:='permission-updated'; v_permission:=new.permission::text;
    v_title:='Organisation permissions updated';
    v_body:='Your organisation workspace permission is now '||v_permission||'.';
  else
    v_user:=new.user_id; v_organisation:=new.organisation_id; v_action:='added'; v_permission:=new.permission::text;
    v_title:='Organisation workspace access added';
    v_body:='Your account now has '||v_permission||' access to an organisation workspace.';
  end if;
  insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path)
  select v_user,'system',v_title,v_body,'organisation-membership:'||v_organisation::text||':'||v_user::text||':'||v_action||':'||
    to_char(statement_timestamp() at time zone 'UTC','YYYYMMDDHH24MISSUS'),'/organiser/dashboard'
  where exists(select 1 from auth.users u where u.id=v_user)
  on conflict(dedupe_key) where dedupe_key is not null do nothing;
  if tg_op='DELETE' then return old; end if;
  return new;
end; $$;
revoke all on function private.notify_organisation_member_change() from public,anon,authenticated,service_role;
create trigger notify_organisation_member_added after insert on public.organisation_members
for each row execute function private.notify_organisation_member_change();
create trigger notify_organisation_member_permission after update of permission on public.organisation_members
for each row when(old.permission is distinct from new.permission)
execute function private.notify_organisation_member_change();
create trigger notify_organisation_member_removed after delete on public.organisation_members
for each row execute function private.notify_organisation_member_change();

create or replace function private.notify_organisation_invitation_accepted()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if old.accepted_at is not null or new.accepted_at is null then return new; end if;
  if exists(select 1 from public.organisation_members m where m.organisation_id=new.organisation_id and m.user_id=new.invited_by) then
    insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path)
    values(new.invited_by,'system','Organisation invitation accepted',
      'A team member accepted an organisation invitation. Open your workspace team page for the current membership list.',
      'organisation-invitation-accepted:'||new.id::text,'/organiser/team')
    on conflict(dedupe_key) where dedupe_key is not null do nothing;
  end if;
  return new;
end; $$;
revoke all on function private.notify_organisation_invitation_accepted() from public,anon,authenticated,service_role;
create trigger notify_organisation_invitation_accepted after update of accepted_at on public.organisation_invitations
for each row when(old.accepted_at is distinct from new.accepted_at)
execute function private.notify_organisation_invitation_accepted();

create or replace function private.notify_escalated_moderation_case()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_actor uuid; v_recipient record; v_key text;
begin
  if new.status<>'escalated' and new.priority not in('high','critical') then return new; end if;
  if tg_op='UPDATE' then
    if old.status is not distinct from new.status and old.priority is not distinct from new.priority
      and old.assigned_to is not distinct from new.assigned_to then return new; end if;
  end if;
  v_actor:=auth.uid();
  v_key:='moderation-case-alert:'||new.id::text||':'||new.status||':'||new.priority||':'||coalesce(new.assigned_to::text,'unassigned');
  for v_recipient in
    select r.user_id from public.user_roles r
    where (r.role='administrator' or(r.role='moderator' and r.user_id=new.assigned_to))
      and r.user_id is distinct from v_actor
      and not private.user_has_active_restriction(r.user_id,'account_access')
  loop
    insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path)
    values(v_recipient.user_id,'system','A moderation case needs attention',
      'A high-priority or escalated trust and safety case needs an authorised reviewer.',v_key||':'||v_recipient.user_id::text,'/admin/cases')
    on conflict(dedupe_key) where dedupe_key is not null do nothing;
  end loop;
  return new;
end; $$;
revoke all on function private.notify_escalated_moderation_case() from public,anon,authenticated,service_role;
create trigger notify_escalated_moderation_case after insert or update of status,priority,assigned_to on public.moderation_cases
for each row execute function private.notify_escalated_moderation_case();

create or replace function private.notify_failed_notification_job()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_admin record;
begin
  if new.state<>'failed' or old.state='failed' then return new; end if;
  for v_admin in select r.user_id from public.user_roles r where r.role='administrator'
    and not private.user_has_active_restriction(r.user_id,'account_access')
  loop
    insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path)
    values(v_admin.user_id,'system','A local notification delivery failed',
      'A notification job exhausted its retry limit. Check authorised worker status for a redacted operational count.',
      'notification-delivery-failed:'||new.id::text||':'||v_admin.user_id::text,'/admin')
    on conflict(dedupe_key) where dedupe_key is not null do nothing;
  end loop;
  return new;
end; $$;
revoke all on function private.notify_failed_notification_job() from public,anon,authenticated,service_role;
create trigger notify_failed_notification_job after update of state on private.notification_jobs
for each row when(old.state is distinct from new.state and new.state='failed')
execute function private.notify_failed_notification_job();

comment on function private.notify_organiser_verification_transition() is 'Sends redacted decisions to current organisation owners and admins only.';
comment on function private.notify_organisation_member_change() is 'Notifies only the affected user when current organisation membership is added, changed or removed.';
comment on function private.notify_escalated_moderation_case() is 'Sends generic high-priority case alerts to current administrators and the assigned moderator.';
comment on function private.notify_failed_notification_job() is 'Alerts current administrators after a delivery job permanently exhausts retries.';

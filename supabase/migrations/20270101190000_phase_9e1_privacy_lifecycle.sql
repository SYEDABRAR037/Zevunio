-- Phase 9E.1 durable privacy lifecycle metadata. Destructive work remains gated.

create table private.personal_data_export_requests (
  id uuid primary key default gen_random_uuid(),
  subject_user_id uuid references auth.users(id) on delete set null,
  idempotency_hash text not null check (idempotency_hash ~ '^[a-f0-9]{64}$'),
  state text not null default 'processing' check (state in ('processing','ready','consumed','failed','expired')),
  object_key text check (object_key is null or object_key ~ '^personal-exports/[a-f0-9]{48}\.enc$'),
  key_version text check (key_version is null or key_version ~ '^[A-Za-z0-9._-]{1,80}$'),
  capability_hash text check (capability_hash is null or capability_hash ~ '^[a-f0-9]{64}$'),
  requested_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  expires_at timestamptz not null,
  lease_until timestamptz,
  lease_token uuid,
  cleanup_state text not null default 'pending' check (cleanup_state in ('pending','running','retryable','complete')),
  cleanup_lease_until timestamptz,
  cleanup_attempts integer not null default 0 check (cleanup_attempts between 0 and 1000),
  cleanup_next_attempt_at timestamptz not null default statement_timestamp(),
  failure_code text check (failure_code is null or failure_code in ('export_prepare_failed','artifact_cleanup_failed')),
  unique(subject_user_id,idempotency_hash),
  check (expires_at > requested_at and expires_at <= requested_at + interval '24 hours'),
  check ((state='processing')=(lease_until is not null and lease_token is not null)),
  check (state <> 'ready' or (object_key is not null and key_version is not null and capability_hash is not null))
);
create index personal_data_export_expiry_idx on private.personal_data_export_requests(expires_at,id) where cleanup_state in ('pending','retryable','running');
alter table private.personal_data_export_requests enable row level security;
revoke all on private.personal_data_export_requests from public,anon,authenticated,service_role;

create table private.personal_export_rate_windows (
  subject_user_id uuid not null references auth.users(id) on delete cascade,
  window_date date not null,
  request_count smallint not null default 0 check (request_count between 0 and 3),
  updated_at timestamptz not null default statement_timestamp(),
  primary key(subject_user_id,window_date)
);
alter table private.personal_export_rate_windows enable row level security;
revoke all on private.personal_export_rate_windows from public,anon,authenticated,service_role;

create table private.privacy_lifecycle_events (
  id bigint generated always as identity primary key,
  request_id uuid not null,
  event_code text not null check (event_code in ('export_prepared','export_prepare_failed','export_download_consumed','export_expired','export_cleanup_retry','erasure_scheduled','erasure_cancelled','erasure_processing','erasure_step_completed','erasure_step_retry','erasure_completed','erasure_blocked')),
  subject_digest text check (subject_digest is null or subject_digest ~ '^[a-f0-9]{64}$'),
  event_at timestamptz not null default statement_timestamp(),
  safe_code text check (safe_code is null or safe_code in ('artifact_cleanup_failed','step_failed','policy_review_required','storage_cleanup_unconfirmed'))
);
create index privacy_lifecycle_events_request_idx on private.privacy_lifecycle_events(request_id,event_at,id);
alter table private.privacy_lifecycle_events enable row level security;
revoke all on private.privacy_lifecycle_events from public,anon,authenticated,service_role;

do $$
begin
  if exists(select 1 from storage.buckets where id='zevunio-personal-exports' and public) then
    raise exception 'The reserved personal export bucket must remain private';
  end if;
  insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('zevunio-personal-exports','zevunio-personal-exports',false,25165824,array['application/octet-stream'])
  on conflict(id) do nothing;
end;
$$;

drop function if exists public.my_personal_data_export_source_v1();
create function public.my_personal_data_export_source_v1(p_subject_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare subject_id uuid := p_subject_user_id;
begin
  if (select auth.role())<>'service_role' or subject_id is null then
    raise exception using errcode='42501',message='Export source access is not authorized.'; end if;
  return jsonb_build_object(
    'account',coalesce((select jsonb_build_object('id',u.id,'email',u.email,'created_at',u.created_at,'email_confirmed_at',u.email_confirmed_at)
      from auth.users u where u.id=subject_id and u.deleted_at is null),'null'::jsonb),
    'profile',coalesce((select jsonb_build_object('full_name',p.display_name,'biography',p.bio,'created_at',p.created_at,'updated_at',p.updated_at)
      from public.profiles p where p.user_id=subject_id),'null'::jsonb),
    'socialProfiles',coalesce((select jsonb_build_object('linkedin_url',s.linkedin_url,'instagram_url',s.instagram_url,'github_url',s.github_url,'portfolio_url',s.portfolio_url,'achievements',s.achievements,'updated_at',s.updated_at)
      from public.student_social_profiles s where s.user_id=subject_id),'null'::jsonb),
    'academic',coalesce((select jsonb_build_object(
      'institution_name',coalesce(sp.custom_institution_name,c.name),'institution_type',coalesce(sp.custom_institution_type,c.institution_type),
      'state',coalesce(sp.custom_institution_state,c.state),'district',c.district,'city',coalesce(sp.custom_institution_city,c.city),
      'course_name',coalesce(course.name,sp.custom_course_name),'specialisation_name',coalesce(b.name,sp.custom_specialisation_name),
      'academic_level',sp.education_level,'current_class_or_year',sp.academic_year,'expected_completion_year',sp.graduation_year,
      'review_status',case when sp.academic_reverification_required_at is not null then 'reverification_required' when sp.verified_college_id is not null then 'reviewed' else 'unreviewed' end,
      'verified_institution_name',vc.name,'verified_institution_type',vc.institution_type,'verified_state',vc.state,'verified_district',vc.district,'verified_city',vc.city,
      'verified_course_name',coalesce(vcourse.name,sp.verified_custom_course_name),'verified_specialisation_name',coalesce(vb.name,sp.verified_custom_specialisation_name),'verified_academic_level',sp.verified_education_level,
      'verified_current_class_or_year',sp.verified_academic_year,
      'higher_secondary_stream',case when sp.education_level::text='higher_secondary' then coalesce(sp.custom_course_name,course.name) else null end,
      'verified_higher_secondary_stream',case when sp.verified_education_level::text='higher_secondary' then vcourse.name else null end)
      from public.student_profiles sp left join public.colleges c on c.id=sp.college_id
      left join public.academic_courses course on course.id=sp.course_id left join public.academic_branches b on b.id=sp.branch_id
      left join public.colleges vc on vc.id=sp.verified_college_id left join public.academic_courses vcourse on vcourse.id=sp.verified_course_id
      left join public.academic_branches vb on vb.id=sp.verified_branch_id where sp.user_id=subject_id),'null'::jsonb),
    'verification',coalesce((select jsonb_build_object('status',v.status,'submitted_at',v.submitted_at,'decided_at',v.reviewed_at,'expires_at',v.expires_at,
      'student_visible_reason_code',v.rejection_reason_code) from public.student_verifications v where v.user_id=subject_id),'null'::jsonb),
    'skills',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',coalesce(x.custom_skill_name,x.catalog_name),'created_at',x.created_at) order by x.created_at,x.id)
      from (select sps.id,sps.custom_skill_name,sps.created_at,s.name catalog_name from public.student_profile_skills sps
        left join public.skills s on s.id=sps.skill_id where sps.user_id=subject_id) x),'[]'::jsonb),
    'interests',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'category',ic.name,'created_at',si.created_at) order by si.created_at,i.id)
      from public.student_interests si join public.interests i on i.id=si.interest_id left join public.interest_categories ic on ic.id=i.category_id
      where si.user_id=subject_id),'[]'::jsonb),
    'customInterests',coalesce((select jsonb_agg(jsonb_build_object('label',ci.name,'created_at',ci.created_at) order by ci.created_at,ci.id)
      from public.student_custom_interests ci where ci.user_id=subject_id),'[]'::jsonb),
    'opportunityPreferences',coalesce((select jsonb_agg(jsonb_build_object('id',ot.id,'name',ot.name,'created_at',p.created_at) order by p.created_at,ot.id)
      from public.student_opportunity_preferences p join public.opportunity_types ot on ot.id=p.opportunity_type_id where p.user_id=subject_id),'[]'::jsonb),
    'bookmarks',coalesce((select jsonb_agg(jsonb_build_object('opportunity_id',s.opportunity_id,'saved_at',s.created_at) order by s.created_at,s.opportunity_id)
      from public.saved_opportunities s where s.user_id=subject_id),'[]'::jsonb),
    'referrals',coalesce((select jsonb_agg(jsonb_build_object(
      'role',case when r.referrer_user_id=subject_id then 'referrer' else 'referred_student' end,
      'status',r.status,'created_at',r.attributed_at,'qualified_at',r.qualified_at,
      'points_awarded',coalesce((select sum(l.points_delta) from public.z_points_ledger l
        where l.referral_id=r.id and l.transaction_type='referral_reward' and l.student_user_id=subject_id),0),
      'reversed_at',r.reversed_at) order by r.attributed_at,r.id)
      from public.student_referrals r where r.referrer_user_id=subject_id or r.referred_user_id=subject_id),'[]'::jsonb),
    'notificationPreferences',coalesce((select jsonb_build_object('category','platform','email_enabled',n.email_enabled,
      'in_app_enabled',(n.in_app_deadline_reminders or n.in_app_event_reminders or n.in_app_material_updates or n.in_app_opportunity_alerts),
      'telegram_enabled',false,'updated_at',n.updated_at) from public.notification_preferences n where n.user_id=subject_id),'null'::jsonb),
    'notifications',coalesce((select jsonb_agg(jsonb_build_object('category',n.kind,'created_at',n.created_at,'read_at',n.read_at,'archived_at',n.archived_at) order by n.created_at,n.id)
      from public.notifications n where n.user_id=subject_id),'[]'::jsonb),
    'pointsLedger',coalesce((select jsonb_agg(jsonb_build_object('entry_type',l.transaction_type,'amount',l.points_delta,'created_at',l.created_at,
      'reversal_status',case when exists(select 1 from public.z_points_ledger rev where rev.reversal_of=l.id) then 'reversed' else 'not_reversed' end) order by l.created_at,l.id)
      from public.z_points_ledger l where l.student_user_id=subject_id),'[]'::jsonb),
    'ambassador',coalesce((select jsonb_agg(jsonb_build_object('application_status',a.status,'membership_status',m.status,'cohort_name',co.name,
      'training_status',case when m.training_completed_at is null then 'incomplete' else 'completed' end,'created_at',a.created_at,'updated_at',a.updated_at)
      order by a.created_at,a.id) from private.campus_ambassador_applications a left join private.campus_ambassador_memberships m on m.application_id=a.id
      left join private.campus_ambassador_cohorts co on co.id=a.cohort_id where a.applicant_user_id=subject_id),'[]'::jsonb),
    'ambassadorRecognition',coalesce((select jsonb_agg(jsonb_build_object('award_type',aw.achievement_key,'status',aw.status,'issued_at',aw.issued_at,'created_at',aw.issued_at)
      order by aw.issued_at,aw.id) from private.campus_ambassador_achievement_awards aw join private.campus_ambassador_memberships m on m.id=aw.membership_id
      where m.applicant_user_id=subject_id),'[]'::jsonb),
    'privacyRequests',coalesce((select jsonb_agg(jsonb_build_object('request_type',r.request_type,'status',r.state,'created_at',r.created_at,'updated_at',r.updated_at,'student_visible_note',null)
      order by r.created_at,r.id) from private.account_privacy_requests r where r.subject_user_id=subject_id),'[]'::jsonb)
  );
end;
$$;
revoke all on function public.my_personal_data_export_source_v1(uuid) from public,anon,authenticated;
grant execute on function public.my_personal_data_export_source_v1(uuid) to service_role;

-- Atomic daily request reservations. A repeated idempotency key does not spend
-- another slot, including when the first request was interrupted after reserve.
create table private.personal_export_rate_reservations (
  subject_user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_hash text not null check (idempotency_hash ~ '^[a-f0-9]{64}$'),
  window_date date not null,
  created_at timestamptz not null default statement_timestamp(),
  primary key(subject_user_id,idempotency_hash)
);
alter table private.personal_export_rate_reservations enable row level security;
revoke all on private.personal_export_rate_reservations from public,anon,authenticated,service_role;

create or replace function public.reserve_personal_data_export_rate(p_subject_user_id uuid,p_idempotency_hash text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$
declare v_day date := (statement_timestamp() at time zone 'UTC')::date; v_count smallint;
begin
  if (select auth.role()) <> 'service_role' or p_subject_user_id is null
     or p_idempotency_hash !~ '^[a-f0-9]{64}$' then
    raise exception using errcode='42501',message='Export rate reservation is not authorized.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_subject_user_id::text||':'||p_idempotency_hash,0));
  if exists(select 1 from private.personal_export_rate_reservations r
    where r.subject_user_id=p_subject_user_id and r.idempotency_hash=p_idempotency_hash) then return true; end if;
  insert into private.personal_export_rate_windows(subject_user_id,window_date,request_count)
    values(p_subject_user_id,v_day,1)
    on conflict(subject_user_id,window_date) do update
      set request_count=private.personal_export_rate_windows.request_count+1,updated_at=statement_timestamp()
      where private.personal_export_rate_windows.request_count<3
    returning request_count into v_count;
  if v_count is null then return false; end if;
  insert into private.personal_export_rate_reservations(subject_user_id,idempotency_hash,window_date)
    values(p_subject_user_id,p_idempotency_hash,v_day);
  return true;
end;
$$;
revoke all on function public.reserve_personal_data_export_rate(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_personal_data_export_rate(uuid,text) to service_role;

-- The service role is confined to these narrow RPCs. Request identity is
-- verified by the authenticated route before the server-only caller reaches
-- these functions. The request and rate reservation are bound to one subject.
create or replace function public.begin_personal_data_export_job(
  p_subject_user_id uuid,p_idempotency_hash text,p_expires_at timestamptz
)
returns jsonb language plpgsql volatile security definer set search_path=''
as $$
declare v_row private.personal_data_export_requests%rowtype; v_created boolean:=false; v_lease_token uuid:=gen_random_uuid();
begin
  if (select auth.role()) <> 'service_role' or p_subject_user_id is null
     or p_idempotency_hash !~ '^[a-f0-9]{64}$'
     or p_expires_at<=statement_timestamp()+interval '1 minute'
     or p_expires_at>statement_timestamp()+interval '24 hours' then
    raise exception using errcode='42501',message='Export job request is not authorized.';
  end if;
  if not exists(select 1 from private.personal_export_rate_reservations x
    where x.subject_user_id=p_subject_user_id and x.idempotency_hash=p_idempotency_hash) then
    raise exception using errcode='42501',message='Export rate reservation is required.';
  end if;
  select r.* into v_row from private.personal_data_export_requests r
    where r.subject_user_id=p_subject_user_id and r.idempotency_hash=p_idempotency_hash for update;
  if not found then
    insert into private.personal_data_export_requests(subject_user_id,idempotency_hash,expires_at,lease_until,lease_token)
      values(p_subject_user_id,p_idempotency_hash,p_expires_at,statement_timestamp()+interval '10 minutes',v_lease_token)
      returning * into v_row;
    v_created:=true;
  elsif (v_row.state='failed' or v_row.state='processing')
      and (v_row.lease_until is null or v_row.lease_until<statement_timestamp()) then
    update private.personal_data_export_requests set state='processing',expires_at=p_expires_at,
      lease_until=statement_timestamp()+interval '10 minutes',lease_token=v_lease_token,updated_at=statement_timestamp()
      where id=v_row.id returning * into v_row;
    v_created:=true;
  end if;
  return jsonb_build_object('created',v_created,'record',jsonb_build_object(
    'id',v_row.id,'subjectUserId',v_row.subject_user_id,'state',v_row.state,
    'objectKey',v_row.object_key,'keyVersion',v_row.key_version,
    'capabilityHash',v_row.capability_hash,'expiresAt',v_row.expires_at,'leaseToken',v_row.lease_token));
end;
$$;
revoke all on function public.begin_personal_data_export_job(uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.begin_personal_data_export_job(uuid,text,timestamptz) to service_role;

create or replace function public.get_personal_data_export_job(p_request_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare v_row private.personal_data_export_requests%rowtype;
begin
  if (select auth.role())<>'service_role' then raise exception using errcode='42501',message='Export store access is not authorized.'; end if;
  select r.* into v_row from private.personal_data_export_requests r where r.id=p_request_id;
  if not found then return null; end if;
  return jsonb_build_object('id',v_row.id,'subjectUserId',v_row.subject_user_id,'state',v_row.state,
    'objectKey',v_row.object_key,'keyVersion',v_row.key_version,'capabilityHash',v_row.capability_hash,'expiresAt',v_row.expires_at,'leaseToken',v_row.lease_token);
end; $$;
revoke all on function public.get_personal_data_export_job(uuid) from public,anon,authenticated;
grant execute on function public.get_personal_data_export_job(uuid) to service_role;

create or replace function public.reserve_personal_data_export_artifact(
  p_request_id uuid,p_subject_user_id uuid,p_lease_token uuid,p_object_key text,p_key_version text,p_capability_hash text,p_expires_at timestamptz
)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ begin
  if (select auth.role())<>'service_role' or p_object_key !~ '^personal-exports/[a-f0-9]{48}\.enc$'
     or p_key_version !~ '^[A-Za-z0-9._-]{1,80}$' or p_capability_hash !~ '^[a-f0-9]{64}$' then
    raise exception using errcode='42501',message='Export artifact reservation is not authorized.';
  end if;
  update private.personal_data_export_requests set object_key=p_object_key,key_version=p_key_version,
    capability_hash=p_capability_hash,expires_at=p_expires_at,updated_at=statement_timestamp()
    where id=p_request_id and subject_user_id=p_subject_user_id and state='processing'
      and lease_until>statement_timestamp() and lease_token=p_lease_token;
  return found;
end; $$;
revoke all on function public.reserve_personal_data_export_artifact(uuid,uuid,uuid,text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.reserve_personal_data_export_artifact(uuid,uuid,uuid,text,text,text,timestamptz) to service_role;

create or replace function public.mark_personal_data_export_ready(p_request_id uuid,p_lease_token uuid)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ begin
  if (select auth.role())<>'service_role' then raise exception using errcode='42501',message='Export service access required.'; end if;
  update private.personal_data_export_requests set state='ready',lease_until=null,lease_token=null,updated_at=statement_timestamp()
    where id=p_request_id and state='processing' and lease_until>statement_timestamp() and lease_token=p_lease_token
      and object_key is not null and key_version is not null and capability_hash is not null;
  if found then insert into private.privacy_lifecycle_events(request_id,event_code) values(p_request_id,'export_prepared'); end if;
  return found;
end; $$;
revoke all on function public.mark_personal_data_export_ready(uuid,uuid) from public,anon,authenticated;
grant execute on function public.mark_personal_data_export_ready(uuid,uuid) to service_role;

create or replace function public.mark_personal_data_export_failed(p_request_id uuid,p_lease_token uuid)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ begin
  if (select auth.role())<>'service_role' then raise exception using errcode='42501',message='Export service access required.'; end if;
  update private.personal_data_export_requests set state='failed',lease_until=null,lease_token=null,failure_code='export_prepare_failed',updated_at=statement_timestamp()
    where id=p_request_id and state='processing' and lease_until>statement_timestamp() and lease_token=p_lease_token;
  if found then insert into private.privacy_lifecycle_events(request_id,event_code,safe_code)
    values(p_request_id,'export_prepare_failed','step_failed'); end if;
  return found;
end; $$;
revoke all on function public.mark_personal_data_export_failed(uuid,uuid) from public,anon,authenticated;
grant execute on function public.mark_personal_data_export_failed(uuid,uuid) to service_role;

create or replace function public.get_ready_personal_data_export(p_request_id uuid,p_subject_user_id uuid,p_capability_hash text)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare v_row private.personal_data_export_requests%rowtype;
begin
  if (select auth.role())<>'service_role' or p_capability_hash !~ '^[a-f0-9]{64}$' then
    raise exception using errcode='42501',message='Export store access is not authorized.'; end if;
  select r.* into v_row from private.personal_data_export_requests r
    where r.id=p_request_id and r.subject_user_id=p_subject_user_id and r.state='ready'
      and r.expires_at>statement_timestamp() and r.capability_hash=p_capability_hash;
  if not found then return null; end if;
  return jsonb_build_object('id',v_row.id,'subjectUserId',v_row.subject_user_id,'objectKey',v_row.object_key,
    'keyVersion',v_row.key_version,'expiresAt',v_row.expires_at);
end; $$;
revoke all on function public.get_ready_personal_data_export(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.get_ready_personal_data_export(uuid,uuid,text) to service_role;

create or replace function public.consume_personal_data_export_capability(
  p_request_id uuid,p_subject_user_id uuid,p_capability_hash text
)
returns jsonb language plpgsql volatile security definer set search_path=''
as $$ declare v_row private.personal_data_export_requests%rowtype;
begin
  if (select auth.role())<>'service_role' or p_capability_hash !~ '^[a-f0-9]{64}$' then
    raise exception using errcode='42501',message='Export capability is invalid.';
  end if;
  update private.personal_data_export_requests set state='consumed',updated_at=statement_timestamp()
    where id=p_request_id and subject_user_id=p_subject_user_id and state='ready'
      and expires_at>statement_timestamp() and capability_hash=p_capability_hash
    returning * into v_row;
  if not found then return null; end if;
  insert into private.privacy_lifecycle_events(request_id,event_code) values(p_request_id,'export_download_consumed');
  return jsonb_build_object('id',v_row.id,'subjectUserId',v_row.subject_user_id,'objectKey',v_row.object_key,
    'keyVersion',v_row.key_version,'expiresAt',v_row.expires_at);
end; $$;
revoke all on function public.consume_personal_data_export_capability(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.consume_personal_data_export_capability(uuid,uuid,text) to service_role;

create or replace function public.claim_expired_personal_data_exports(p_limit integer)
returns table(id uuid,object_key text) language plpgsql volatile security definer set search_path=''
as $$ begin
  if (select auth.role())<>'service_role' or p_limit<1 or p_limit>500 then
    raise exception using errcode='42501',message='Export cleanup access is not authorized.';
  end if;
  return query with due as (
    select r.id from private.personal_data_export_requests r
    where r.expires_at<=statement_timestamp() and r.cleanup_state in('pending','retryable','running')
      and (r.state<>'processing' or r.lease_until is null or r.lease_until<statement_timestamp())
      and r.cleanup_next_attempt_at<=statement_timestamp()
      and (r.cleanup_lease_until is null or r.cleanup_lease_until<statement_timestamp())
    order by r.expires_at,r.id for update skip locked limit p_limit
  ) update private.personal_data_export_requests r set cleanup_state='running',
      cleanup_lease_until=statement_timestamp()+interval '10 minutes',updated_at=statement_timestamp()
    from due where r.id=due.id returning r.id,r.object_key;
end; $$;
revoke all on function public.claim_expired_personal_data_exports(integer) from public,anon,authenticated;
grant execute on function public.claim_expired_personal_data_exports(integer) to service_role;

create or replace function public.finish_personal_data_export_cleanup(p_request_id uuid,p_success boolean)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare v_row private.personal_data_export_requests%rowtype;
begin
  if (select auth.role())<>'service_role' then raise exception using errcode='42501',message='Export cleanup access is not authorized.'; end if;
  select r.* into v_row from private.personal_data_export_requests r where r.id=p_request_id
    and r.cleanup_state='running' and r.cleanup_lease_until>statement_timestamp() for update;
  if not found then return false; end if;
  if p_success then
    update private.personal_data_export_requests set state='expired',cleanup_state='complete',cleanup_lease_until=null,
      object_key=null,key_version=null,capability_hash=null,lease_until=null,lease_token=null,
      failure_code=null,updated_at=statement_timestamp() where id=p_request_id;
    insert into private.privacy_lifecycle_events(request_id,event_code) values(p_request_id,'export_expired');
  else
    update private.personal_data_export_requests set cleanup_state='retryable',cleanup_lease_until=null,
      cleanup_attempts=least(cleanup_attempts+1,1000),failure_code='artifact_cleanup_failed',
      cleanup_next_attempt_at=statement_timestamp()+least(interval '1 hour',interval '15 seconds'*power(2,least(cleanup_attempts,8))),
      updated_at=statement_timestamp() where id=p_request_id;
    insert into private.privacy_lifecycle_events(request_id,event_code,safe_code)
      values(p_request_id,'export_cleanup_retry','artifact_cleanup_failed');
  end if;
  return true;
end; $$;
revoke all on function public.finish_personal_data_export_cleanup(uuid,boolean) from public,anon,authenticated;
grant execute on function public.finish_personal_data_export_cleanup(uuid,boolean) to service_role;

create or replace function public.record_personal_data_export_event(p_request_id uuid,p_event_code text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ begin
  if (select auth.role())<>'service_role' or p_event_code not in('export_prepared','export_download_consumed','export_cleanup_retry','export_expired')
     or not exists(select 1 from private.personal_data_export_requests r where r.id=p_request_id) then
    raise exception using errcode='42501',message='Export audit access is not authorized.';
  end if;
  insert into private.privacy_lifecycle_events(request_id,event_code,safe_code)
    values(p_request_id,p_event_code,case when p_event_code='export_cleanup_retry' then 'artifact_cleanup_failed' else null end);
  return true;
end; $$;
revoke all on function public.record_personal_data_export_event(uuid,text) from public,anon,authenticated;
grant execute on function public.record_personal_data_export_event(uuid,text) to service_role;

-- Return only object references attached to the requested account. The RPC is
-- service-only and does not scan Storage or return bytes. Shared organisation
-- evidence is intentionally excluded from user-account erasure.
create or replace function public.list_account_erasure_storage_objects(p_subject_user_id uuid)
returns table(bucket_id text,object_path text) language plpgsql stable security definer set search_path=''
as $$ begin
  if (select auth.role())<>'service_role' or p_subject_user_id is null then
    raise exception using errcode='42501',message='Erasure Storage inventory is not authorized.';
  end if;
  if exists(
    select 1 from public.student_verifications v
    cross join lateral unnest(array[v.document_path,v.submission_object_path]) path(object_path)
    where v.user_id=p_subject_user_id and path.object_path is not null
      and private.verification_cleanup_in_progress('student',p_subject_user_id,path.object_path)
  ) then raise exception using errcode='55P03',message='Verification cleanup is in progress.'; end if;

  return query
  select distinct objects.bucket_id,objects.object_path
  from (
    select 'student-profile-photos'::text as bucket_id,p.avatar_path as object_path
      from public.profiles p where p.user_id=p_subject_user_id and p.avatar_path is not null
    union all
    select 'student-verification'::text,v.document_path from public.student_verifications v
      where v.user_id=p_subject_user_id and v.document_path is not null
    union all
    select 'student-verification'::text,v.submission_object_path from public.student_verifications v
      where v.user_id=p_subject_user_id and v.submission_object_path is not null
    union all
    select 'zevunio-personal-exports'::text,r.object_key from private.personal_data_export_requests r
      where r.subject_user_id=p_subject_user_id and r.object_key is not null
  ) objects
  join storage.objects stored on stored.bucket_id=objects.bucket_id and stored.name=objects.object_path;
end; $$;
revoke all on function public.list_account_erasure_storage_objects(uuid) from public,anon,authenticated;
grant execute on function public.list_account_erasure_storage_objects(uuid) to service_role;

create table private.account_erasure_jobs (
  request_id uuid primary key references private.account_privacy_requests(id) on delete restrict,
  subject_user_id uuid,
  state text not null check(state in('scheduled','processing','retryable','cancelled','completed')),
  requested_at timestamptz not null,
  owner_reauthenticated_at timestamptz not null,
  eligible_after timestamptz not null,
  policy_version text not null check(policy_version ~ '^[A-Za-z0-9._-]{1,80}$'),
  lease_token uuid,
  lease_expires_at timestamptz,
  attempts integer not null default 0 check(attempts between 0 and 1000),
  safe_failure_code text check(safe_failure_code is null or safe_failure_code in('step_failed','storage_cleanup_unconfirmed','policy_review_required')),
  completed_at timestamptz,
  updated_at timestamptz not null default statement_timestamp(),
  check(eligible_after>=requested_at+interval '7 days'),
  check((state='processing')=(lease_token is not null and lease_expires_at is not null)),
  check((state='completed')=(completed_at is not null))
);
create index account_erasure_jobs_due_idx on private.account_erasure_jobs(eligible_after,request_id) where state in('scheduled','retryable');
alter table private.account_erasure_jobs enable row level security;
revoke all on private.account_erasure_jobs from public,anon,authenticated,service_role;

create table private.account_erasure_job_steps (
  request_id uuid not null references private.account_erasure_jobs(request_id) on delete restrict,
  step_code text not null check(step_code in('verify_recent_auth_and_ownership','cancel_before_irreversible_work','mark_processing_and_block_access',
    'cancel_queued_jobs_and_revoke_public_tokens','delete_private_storage_through_storage_api_and_confirm','remove_or_anonymize_owned_relational_records',
    'reconcile_referrals_and_impact_ledger','write_minimized_processing_audit','delete_auth_user_after_storage_cleanup',
    'verify_no_owned_objects_or_actionable_rows','create_backup_erasure_tombstone','send_policy_approved_completion_notice')),
  state text not null default 'pending' check(state in('pending','running','retryable','completed')),
  attempt_count integer not null default 0 check(attempt_count between 0 and 1000),
  safe_code text check(safe_code is null or safe_code in('step_failed','storage_cleanup_unconfirmed','policy_review_required')),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default statement_timestamp(),
  primary key(request_id,step_code),
  check((state='completed')=(completed_at is not null))
);
alter table private.account_erasure_job_steps enable row level security;
revoke all on private.account_erasure_job_steps from public,anon,authenticated,service_role;

create table private.account_erasure_access_restrictions (
  request_id uuid primary key references private.account_erasure_jobs(request_id) on delete cascade,
  subject_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default statement_timestamp()
);
create index account_erasure_access_subject_idx on private.account_erasure_access_restrictions(subject_user_id);
alter table private.account_erasure_access_restrictions enable row level security;
revoke all on private.account_erasure_access_restrictions from public,anon,authenticated,service_role;

create table private.account_erasure_tombstones (
  request_id uuid primary key,
  subject_digest text not null unique check(subject_digest ~ '^[a-f0-9]{64}$'),
  completed_at timestamptz not null,
  replayed_at timestamptz,
  created_at timestamptz not null default statement_timestamp()
);
alter table private.account_erasure_tombstones enable row level security;
revoke all on private.account_erasure_tombstones from public,anon,authenticated,service_role;

-- Request-time MFA/password evidence is captured only from the verified JWT AMR.
alter table private.account_privacy_requests add column owner_reauthenticated_at timestamptz;
drop index private.account_privacy_requests_one_active_per_kind;
create unique index account_privacy_requests_one_active_per_kind
  on private.account_privacy_requests(subject_user_id,request_type)
  where state in('requested','under_review','scheduled','processing','retryable');
alter table private.account_privacy_requests drop constraint account_privacy_requests_state_check;
alter table private.account_privacy_requests add constraint account_privacy_requests_state_check
  check(state in('requested','under_review','scheduled','processing','retryable','declined','cancelled','completed'));
alter table private.account_privacy_request_events drop constraint account_privacy_request_events_event_type_check;
alter table private.account_privacy_request_events add constraint account_privacy_request_events_event_type_check
  check(event_type in('requested','review_started','declined','cancelled','scheduled','processing','retryable','completed'));

create or replace function public.create_account_privacy_request(p_request_type text,p_confirmation_text text)
returns uuid language plpgsql volatile security definer set search_path=''
as $$
declare subject_id uuid:=(select auth.uid()); request_id uuid; expected_confirmation text; auth_epoch bigint;
begin
  if subject_id is null then raise exception using errcode='42501',message='Authentication required.'; end if;
  if p_request_type is null or p_request_type not in('data_access','account_deletion') then
    raise exception using errcode='22023',message='Unsupported privacy request type.'; end if;
  perform private.require_recent_privacy_authentication();
  select max((method.value->>'timestamp')::bigint) into auth_epoch
  from jsonb_array_elements(case when jsonb_typeof((select auth.jwt()->'amr'))='array' then (select auth.jwt()->'amr') else '[]'::jsonb end) method(value)
  where method.value->>'method' in('password','otp','magiclink','oauth','sso','totp')
    and coalesce(method.value->>'timestamp','')~'^[0-9]{1,12}$'
    and (method.value->>'timestamp')::bigint<=floor(extract(epoch from statement_timestamp()))::bigint;
  expected_confirmation:=case p_request_type when 'data_access' then 'REQUEST MY DATA' else 'DELETE MY ACCOUNT' end;
  if p_confirmation_text is distinct from expected_confirmation then raise exception using errcode='22023',message='The confirmation phrase did not match.'; end if;
  insert into private.account_privacy_requests(subject_user_id,request_type,owner_reauthenticated_at)
    values(subject_id,p_request_type,to_timestamp(auth_epoch))
    on conflict(subject_user_id,request_type) where state in('requested','under_review','scheduled','processing','retryable') do nothing
    returning id into request_id;
  if request_id is null then
    select r.id into request_id from private.account_privacy_requests r
      where r.subject_user_id=subject_id and r.request_type=p_request_type
        and r.state in('requested','under_review','scheduled','processing','retryable') order by r.created_at desc limit 1;
  else
    insert into private.account_privacy_request_events(request_id,actor_user_id,event_type) values(request_id,subject_id,'requested');
  end if;
  return request_id;
end; $$;
revoke all on function public.create_account_privacy_request(text,text) from public,anon,service_role;
grant execute on function public.create_account_privacy_request(text,text) to authenticated;

create or replace function public.cancel_account_privacy_request(p_request_id uuid)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare subject_id uuid:=(select auth.uid()); v_state text;
begin
  if subject_id is null then raise exception using errcode='42501',message='Authentication required.'; end if;
  perform private.require_recent_privacy_authentication();
  select r.state into v_state from private.account_privacy_requests r
    where r.id=p_request_id and r.subject_user_id=subject_id for update;
  if not found or v_state not in('requested','under_review','scheduled') then return false; end if;
  if v_state='scheduled' then
    update private.account_erasure_jobs set state='cancelled',lease_token=null,lease_expires_at=null,updated_at=statement_timestamp()
      where request_id=p_request_id and state='scheduled';
    if not found then return false; end if;
  end if;
  update private.account_privacy_requests set state='cancelled',updated_at=statement_timestamp() where id=p_request_id;
  insert into private.account_privacy_request_events(request_id,actor_user_id,event_type) values(p_request_id,subject_id,'cancelled');
  if v_state='scheduled' then insert into private.privacy_lifecycle_events(request_id,event_code) values(p_request_id,'erasure_cancelled'); end if;
  return true;
end; $$;
revoke all on function public.cancel_account_privacy_request(uuid) from public,anon,service_role;
grant execute on function public.cancel_account_privacy_request(uuid) to authenticated;

create or replace function public.admin_schedule_account_erasure(p_request_id uuid,p_policy_version text)
returns jsonb language plpgsql volatile security definer set search_path=''
as $$
declare v_actor uuid:=(select auth.uid()); v_request private.account_privacy_requests%rowtype; v_job private.account_erasure_jobs%rowtype;
begin
  if v_actor is null or not exists(select 1 from public.user_roles r where r.user_id=v_actor and r.role='administrator') then
    raise exception using errcode='42501',message='Administrator access required.'; end if;
  perform private.require_recent_privacy_authentication();
  if p_policy_version !~ '^[A-Za-z0-9._-]{1,80}$' then raise exception using errcode='22023',message='Approved policy version is required.'; end if;
  select r.* into v_request from private.account_privacy_requests r where r.id=p_request_id
    and r.request_type='account_deletion' and r.state='under_review' for update;
  if not found or v_request.subject_user_id=v_actor or v_request.owner_reauthenticated_at is null then
    raise exception using errcode='42501',message='A verified, separately reviewed deletion request is required.'; end if;
  insert into private.account_erasure_jobs(request_id,subject_user_id,state,requested_at,owner_reauthenticated_at,eligible_after,policy_version)
    values(v_request.id,v_request.subject_user_id,'scheduled',statement_timestamp(),v_request.owner_reauthenticated_at,statement_timestamp()+interval '7 days',p_policy_version)
    on conflict(request_id) do nothing returning * into v_job;
  if not found then
    select j.* into v_job from private.account_erasure_jobs j where j.request_id=p_request_id;
    return jsonb_build_object('created',false,'request_id',v_job.request_id,'state',v_job.state,'eligible_after',v_job.eligible_after);
  end if;
  insert into private.account_erasure_job_steps(request_id,step_code)
  select v_request.id,x.step from unnest(array['verify_recent_auth_and_ownership','cancel_before_irreversible_work','mark_processing_and_block_access',
    'cancel_queued_jobs_and_revoke_public_tokens','delete_private_storage_through_storage_api_and_confirm','remove_or_anonymize_owned_relational_records',
    'reconcile_referrals_and_impact_ledger','write_minimized_processing_audit','delete_auth_user_after_storage_cleanup',
    'verify_no_owned_objects_or_actionable_rows','create_backup_erasure_tombstone','send_policy_approved_completion_notice']) x(step);
  update private.account_privacy_requests set state='scheduled',updated_at=statement_timestamp(),reviewed_at=statement_timestamp(),reviewer_user_id=v_actor
    where id=v_request.id;
  insert into private.account_privacy_request_events(request_id,actor_user_id,event_type) values(v_request.id,v_actor,'scheduled');
  insert into private.privacy_lifecycle_events(request_id,event_code) values(v_request.id,'erasure_scheduled');
  return jsonb_build_object('created',true,'request_id',v_job.request_id,'state',v_job.state,'eligible_after',v_job.eligible_after);
end; $$;
revoke all on function public.admin_schedule_account_erasure(uuid,text) from public,anon,service_role;
grant execute on function public.admin_schedule_account_erasure(uuid,text) to authenticated;

create or replace function public.claim_account_erasure_request(p_request_id uuid)
returns jsonb language plpgsql volatile security definer set search_path=''
as $$ declare v_job private.account_erasure_jobs%rowtype; v_token uuid:=gen_random_uuid();
begin
  if (select auth.role())<>'service_role' then raise exception using errcode='42501',message='Erasure worker access is not authorized.'; end if;
  update private.account_erasure_jobs set state='processing',lease_token=v_token,lease_expires_at=statement_timestamp()+interval '30 minutes',
      attempts=least(attempts+1,1000),updated_at=statement_timestamp()
    where request_id=p_request_id and eligible_after<=statement_timestamp()
      and (state in('scheduled','retryable') or (state='processing' and lease_expires_at<statement_timestamp()))
    returning * into v_job;
  if not found then return null; end if;
  update private.account_privacy_requests set state='processing',updated_at=statement_timestamp() where id=p_request_id;
  insert into private.account_privacy_request_events(request_id,actor_user_id,event_type)
    values(p_request_id,null,'processing');
  insert into private.privacy_lifecycle_events(request_id,event_code) values(p_request_id,'erasure_processing');
  -- The processing claim and account restriction are atomic. A worker crash
  -- cannot leave an actionable account unlocked while its deletion is active.
  insert into private.account_erasure_access_restrictions(request_id,subject_user_id,created_at)
    values(p_request_id,v_job.subject_user_id,statement_timestamp()) on conflict(request_id) do nothing;
  insert into private.account_erasure_job_steps(request_id,step_code) values(p_request_id,'mark_processing_and_block_access') on conflict do nothing;
  return jsonb_build_object('request_id',v_job.request_id,'subject_user_id',v_job.subject_user_id,
    'requested_at',v_job.requested_at,'owner_reauthenticated_at',v_job.owner_reauthenticated_at,
    'eligible_after',v_job.eligible_after,'lease_token',v_job.lease_token);
end; $$;
revoke all on function public.claim_account_erasure_request(uuid) from public,anon,authenticated;
grant execute on function public.claim_account_erasure_request(uuid) to service_role;

create or replace function public.get_account_erasure_job(p_request_id uuid,p_lease_token uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare v_job private.account_erasure_jobs%rowtype;
begin
  if (select auth.role())<>'service_role' then raise exception using errcode='42501',message='Erasure worker access is not authorized.'; end if;
  select j.* into v_job from private.account_erasure_jobs j where j.request_id=p_request_id and j.state='processing'
    and j.lease_token=p_lease_token and j.lease_expires_at>statement_timestamp();
  if not found then return null; end if;
  return jsonb_build_object('request_id',v_job.request_id,'subject_user_id',v_job.subject_user_id,
    'requested_at',v_job.requested_at,'owner_reauthenticated_at',v_job.owner_reauthenticated_at,'eligible_after',v_job.eligible_after);
end; $$;
revoke all on function public.get_account_erasure_job(uuid,uuid) from public,anon,authenticated;
grant execute on function public.get_account_erasure_job(uuid,uuid) to service_role;

create or replace function public.get_account_erasure_step(p_request_id uuid,p_lease_token uuid,p_step_code text)
returns text language plpgsql stable security definer set search_path=''
as $$ declare v_state text;
begin
  if (select auth.role())<>'service_role' then raise exception using errcode='42501',message='Erasure worker access is not authorized.'; end if;
  if not exists(select 1 from private.account_erasure_jobs j where j.request_id=p_request_id and j.lease_token=p_lease_token
      and j.state='processing' and j.lease_expires_at>statement_timestamp()) then return null; end if;
  select s.state into v_state from private.account_erasure_job_steps s where s.request_id=p_request_id and s.step_code=p_step_code;
  return v_state;
end; $$;
revoke all on function public.get_account_erasure_step(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.get_account_erasure_step(uuid,uuid,text) to service_role;

create or replace function public.checkpoint_account_erasure_step(
  p_request_id uuid,p_lease_token uuid,p_step_code text,p_state text,p_safe_code text default null
)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare v_step_count integer;
begin
  if (select auth.role())<>'service_role' or p_state not in('running','retryable','completed')
     or (p_safe_code is not null and p_safe_code not in('step_failed','storage_cleanup_unconfirmed','policy_review_required')) then
    raise exception using errcode='42501',message='Erasure checkpoint is not authorized.'; end if;
  if not exists(select 1 from private.account_erasure_jobs j where j.request_id=p_request_id and j.lease_token=p_lease_token
      and j.state='processing' and j.lease_expires_at>statement_timestamp()) then return false; end if;
  update private.account_erasure_job_steps set state=p_state,attempt_count=case when p_state='running' then least(attempt_count+1,1000) else attempt_count end,
    safe_code=p_safe_code,started_at=case when p_state='running' then coalesce(started_at,statement_timestamp()) else started_at end,
    completed_at=case when p_state='completed' then statement_timestamp() else null end,updated_at=statement_timestamp()
    where request_id=p_request_id and step_code=p_step_code;
  get diagnostics v_step_count = row_count;
  if v_step_count=0 then return false; end if;
  update private.account_erasure_jobs set lease_expires_at=statement_timestamp()+interval '30 minutes',updated_at=statement_timestamp()
    where request_id=p_request_id and lease_token=p_lease_token;
  if p_state='completed' then insert into private.privacy_lifecycle_events(request_id,event_code)
    values(p_request_id,'erasure_step_completed'); end if;
  return found;
end; $$;
revoke all on function public.checkpoint_account_erasure_step(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.checkpoint_account_erasure_step(uuid,uuid,text,text,text) to service_role;

create or replace function public.activate_account_erasure_access_restriction(p_request_id uuid,p_lease_token uuid)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare v_subject uuid;
begin
  if (select auth.role())<>'service_role' then raise exception using errcode='42501',message='Erasure worker access is not authorized.'; end if;
  select subject_user_id into v_subject from private.account_erasure_jobs where request_id=p_request_id and lease_token=p_lease_token
    and state='processing' and lease_expires_at>statement_timestamp();
  if v_subject is null then return false; end if;
  insert into private.account_erasure_access_restrictions(request_id,subject_user_id,created_at)
    values(p_request_id,v_subject,statement_timestamp()) on conflict(request_id) do nothing;
  return true;
end; $$;
revoke all on function public.activate_account_erasure_access_restriction(uuid,uuid) from public,anon,authenticated;
grant execute on function public.activate_account_erasure_access_restriction(uuid,uuid) to service_role;

create or replace function public.add_account_erasure_tombstone(p_request_id uuid,p_lease_token uuid,p_subject_digest text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ begin
  if (select auth.role())<>'service_role' or p_subject_digest !~ '^[a-f0-9]{64}$'
     or not exists(select 1 from private.account_erasure_jobs j where j.request_id=p_request_id and j.lease_token=p_lease_token
       and j.state='processing' and j.lease_expires_at>statement_timestamp()) then return false; end if;
  insert into private.account_erasure_tombstones(request_id,subject_digest,completed_at)
    values(p_request_id,p_subject_digest,statement_timestamp()) on conflict(request_id) do nothing;
  return true;
end; $$;
revoke all on function public.add_account_erasure_tombstone(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.add_account_erasure_tombstone(uuid,uuid,text) to service_role;

create or replace function public.finish_account_erasure_job(p_request_id uuid,p_lease_token uuid,p_success boolean,p_safe_code text default null)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare v_subject uuid;
begin
  if (select auth.role())<>'service_role' or (p_safe_code is not null and p_safe_code not in('step_failed','storage_cleanup_unconfirmed','policy_review_required')) then
    raise exception using errcode='42501',message='Erasure worker access is not authorized.'; end if;
  select j.subject_user_id into v_subject from private.account_erasure_jobs j where j.request_id=p_request_id
    and j.lease_token=p_lease_token and j.state='processing' and j.lease_expires_at>statement_timestamp() for update;
  if v_subject is null then return false; end if;
  if p_success then
    if exists(select 1 from private.account_erasure_job_steps s where s.request_id=p_request_id and s.state<>'completed') then return false; end if;
    update private.account_erasure_jobs set state='completed',subject_user_id=null,lease_token=null,lease_expires_at=null,completed_at=statement_timestamp(),updated_at=statement_timestamp()
      where request_id=p_request_id;
    update private.account_privacy_requests set state='completed',completed_at=statement_timestamp(),updated_at=statement_timestamp() where id=p_request_id;
    insert into private.account_privacy_request_events(request_id,actor_user_id,event_type) values(p_request_id,null,'completed');
    insert into private.privacy_lifecycle_events(request_id,event_code) values(p_request_id,'erasure_completed');
  else
    update private.account_erasure_jobs set state='retryable',lease_token=null,lease_expires_at=null,
      safe_failure_code=coalesce(p_safe_code,'step_failed'),updated_at=statement_timestamp() where request_id=p_request_id;
    update private.account_privacy_requests set state='retryable',updated_at=statement_timestamp() where id=p_request_id;
    insert into private.account_privacy_request_events(request_id,actor_user_id,event_type) values(p_request_id,null,'retryable');
    insert into private.privacy_lifecycle_events(request_id,event_code,safe_code)
      values(p_request_id,'erasure_step_retry',coalesce(p_safe_code,'step_failed'));
  end if;
  return true;
end; $$;
revoke all on function public.finish_account_erasure_job(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.finish_account_erasure_job(uuid,uuid,boolean,text) to service_role;

create or replace function private.user_has_active_restriction(p_user_id uuid,p_scope text)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.platform_restrictions r where r.subject_user_id=p_user_id and r.scope=p_scope
      and r.lifted_at is null and (r.expires_at is null or r.expires_at>statement_timestamp()))
  or (p_scope='account_access' and exists(select 1 from private.account_erasure_access_restrictions e where e.subject_user_id=p_user_id)); $$;
revoke all on function private.user_has_active_restriction(uuid,text) from public,anon,authenticated,service_role;

create or replace function public.my_active_restrictions()
returns table(id uuid,scope text,public_reason text,created_at timestamptz,expires_at timestamptz,organisation_id uuid)
language sql stable security definer set search_path=''
as $$
  select r.id,r.scope,r.public_reason,r.created_at,r.expires_at,null::uuid
    from public.platform_restrictions r where r.subject_user_id=(select auth.uid()) and r.lifted_at is null
      and (r.expires_at is null or r.expires_at>statement_timestamp())
  union all
  select r.id,r.scope,r.public_reason,r.created_at,r.expires_at,r.subject_organisation_id
    from public.platform_restrictions r join public.organisation_members m on m.organisation_id=r.subject_organisation_id
    where m.user_id=(select auth.uid()) and m.permission in ('owner','admin') and r.lifted_at is null
      and (r.expires_at is null or r.expires_at>statement_timestamp())
  union all
  select e.request_id,'account_access'::text,'Account access is temporarily restricted while an account request is processed.'::text,
      e.created_at,null::timestamptz,null::uuid
    from private.account_erasure_access_restrictions e where e.subject_user_id=(select auth.uid());
$$;
revoke all on function public.my_active_restrictions() from public,anon;
grant execute on function public.my_active_restrictions() to authenticated;

comment on table private.personal_data_export_requests is 'Owner-bound encrypted export lifecycle, capability hashes and cleanup lease. Artifact content lives only in private Supabase Storage.';
comment on table private.account_erasure_jobs is 'Durable synthetic-ready deletion schedule and worker lease. Execution remains disabled absent explicit policy approval.';
comment on table private.account_erasure_job_steps is 'Idempotent durable per-step checkpoints. Does not itself authorize destructive work.';
comment on table private.account_erasure_tombstones is 'Pseudonymous restoration-replay markers; contains no direct account identifier.';

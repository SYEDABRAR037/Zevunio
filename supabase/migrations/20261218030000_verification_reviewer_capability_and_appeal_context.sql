-- Verification decisions and identity evidence are separate from content moderation.
-- No existing moderator receives this capability automatically; administrators retain access.

create table private.verification_reviewer_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  granted_by uuid not null references auth.users(id) on delete restrict,
  granted_at timestamptz not null default statement_timestamp(),
  revoked_by uuid references auth.users(id) on delete restrict,
  revoked_at timestamptz,
  check ((revoked_by is null) = (revoked_at is null))
);
create unique index verification_reviewer_one_active_idx
  on private.verification_reviewer_assignments(user_id) where revoked_at is null;
create index verification_reviewer_history_idx
  on private.verification_reviewer_assignments(user_id,granted_at desc);
alter table private.verification_reviewer_assignments enable row level security;
revoke all on private.verification_reviewer_assignments from public, anon, authenticated;

create function private.can_review_verifications()
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.has_role('administrator') or exists (
    select 1 from private.verification_reviewer_assignments a
    join public.user_roles ur on ur.user_id=a.user_id and ur.role='moderator'
    where a.user_id=(select auth.uid()) and a.revoked_at is null
      and not private.user_has_active_restriction(a.user_id,'account_access')
  );
$$;
revoke all on function private.can_review_verifications() from public, anon;
grant execute on function private.can_review_verifications() to authenticated;

create function public.current_user_can_review_verifications()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((select auth.uid()) is not null and private.can_review_verifications(),false); $$;
revoke all on function public.current_user_can_review_verifications() from public, anon;
grant execute on function public.current_user_can_review_verifications() to authenticated;

create function public.admin_verification_reviewer_directory()
returns table(reviewer_id uuid, display_name text, is_verification_reviewer boolean, account_restricted boolean)
language plpgsql stable security definer set search_path = ''
as $$ begin
  if not private.has_role('administrator') then raise exception 'administrator permission required' using errcode='42501'; end if;
  return query select ur.user_id,
    coalesce(nullif(btrim(p.display_name),''),'Reviewer '||left(ur.user_id::text,8)),
    exists(select 1 from private.verification_reviewer_assignments a where a.user_id=ur.user_id and a.revoked_at is null),
    private.user_has_active_restriction(ur.user_id,'account_access')
  from public.user_roles ur left join public.profiles p on p.user_id=ur.user_id
  where ur.role='moderator'
  group by ur.user_id,p.display_name
  order by lower(coalesce(nullif(btrim(p.display_name),''),'Reviewer '||left(ur.user_id::text,8))),ur.user_id;
end; $$;
revoke all on function public.admin_verification_reviewer_directory() from public, anon;
grant execute on function public.admin_verification_reviewer_directory() to authenticated;

create function public.set_verification_reviewer_capability(p_user_id uuid,p_enabled boolean)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_id uuid;
begin
  if not private.has_role('administrator') then raise exception 'administrator permission required' using errcode='42501'; end if;
  if p_user_id is null or p_enabled is null or not exists(
    select 1 from public.user_roles ur where ur.user_id=p_user_id and ur.role='moderator'
  ) then raise exception 'verification capability can only be assigned to an existing moderator' using errcode='22023'; end if;
  if p_enabled then
    if private.user_has_active_restriction(p_user_id,'account_access') then raise exception 'restricted reviewers cannot receive verification access' using errcode='42501'; end if;
    insert into private.verification_reviewer_assignments(user_id,granted_by)
      values(p_user_id,auth.uid()) on conflict (user_id) where revoked_at is null do nothing returning id into v_id;
    if v_id is not null then
      insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
        values(auth.uid(),'verification.reviewer_capability_granted','user',p_user_id,'{}'::jsonb);
    end if;
  else
    update private.verification_reviewer_assignments set revoked_by=auth.uid(),revoked_at=statement_timestamp()
      where user_id=p_user_id and revoked_at is null returning id into v_id;
    if v_id is not null then
      insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
        values(auth.uid(),'verification.reviewer_capability_revoked','user',p_user_id,'{}'::jsonb);
    end if;
  end if;
end; $$;
revoke all on function public.set_verification_reviewer_capability(uuid,boolean) from public, anon;
grant execute on function public.set_verification_reviewer_capability(uuid,boolean) to authenticated;

drop policy student_verification_self_or_review_select on public.student_verifications;
create policy student_verification_self_or_review_select on public.student_verifications for select to authenticated
  using (user_id=(select auth.uid()) or private.can_review_verifications());
drop policy student_verification_review_update on public.student_verifications;
create policy student_verification_review_update on public.student_verifications for update to authenticated
  using (private.can_review_verifications()) with check (private.can_review_verifications());
drop policy organiser_verification_read on public.organiser_verifications;
create policy organiser_verification_read on public.organiser_verifications for select to authenticated using (
  private.can_review_verifications() or private.is_organisation_member(organisation_id,array['owner','admin']::public.organisation_permission[])
);
drop policy organiser_verification_review on public.organiser_verifications;
create policy organiser_verification_review on public.organiser_verifications for update to authenticated
  using (private.can_review_verifications()) with check (private.can_review_verifications());

create or replace function private.can_read_student_document(p_object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.student_verifications v
  where v.document_path=p_object_name and v.retention_delete_at>statement_timestamp()
    and ((v.user_id=(select auth.uid()) and (storage.foldername(p_object_name))[1]=(select auth.uid())::text)
      or private.can_review_verifications())
); $$;
create or replace function private.can_read_organisation_document(p_object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.organiser_verifications v
  where v.document_path=p_object_name and v.retention_delete_at>statement_timestamp()
    and (private.can_review_verifications() or private.is_organisation_member(v.organisation_id,array['owner','admin']::public.organisation_permission[]))
); $$;
revoke all on function private.can_read_student_document(text),private.can_read_organisation_document(text) from public,anon;
grant execute on function private.can_read_student_document(text),private.can_read_organisation_document(text) to authenticated;
-- Direct client Storage policies for verification documents were intentionally
-- removed by the server-mediated upload migration. Do not recreate them here.

-- Replace all externally callable verification decisions so a content moderator
-- without an explicit verification capability cannot use an older RPC as a bypass.
revoke execute on function public.review_student_verification(uuid,public.verification_status,timestamptz,text) from authenticated;

create or replace function public.review_student_verification_v2(
  p_user_id uuid,p_decision public.verification_status,p_expires_at timestamptz default null,p_reason_code text default null,
  p_canonical_college_id uuid default null,p_create_institution boolean default false,p_source_url text default null
)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_status public.verification_status; v_document_path text; v_profile public.student_profiles%rowtype; v_college_id uuid;
begin
  if not private.can_review_verifications() then raise exception 'verification reviewer permission required' using errcode='42501'; end if;
  if p_decision not in ('approved','rejected') or (p_decision='approved' and (p_expires_at is null or p_expires_at<=statement_timestamp())) then raise exception 'review decision or expiry is invalid'; end if;
  select status,document_path into v_status,v_document_path from public.student_verifications where user_id=p_user_id for update;
  if not found or v_status<>'pending_review' then raise exception 'verification is not pending review'; end if;
  if private.verification_cleanup_in_progress('student',p_user_id,v_document_path) then raise exception 'verification document cleanup is in progress' using errcode='55P03'; end if;
  select * into v_profile from public.student_profiles where user_id=p_user_id for update;
  if p_decision='approved' then
    if v_profile.user_id is null or v_profile.adult_pilot_attested_at is null or v_profile.adult_pilot_policy_version<>'adult-only-pilot-v1'
      or v_profile.course_id is null or v_profile.graduation_year is null then raise exception 'complete student onboarding is required before approval'; end if;
    v_college_id:=coalesce(p_canonical_college_id,v_profile.college_id);
    if p_create_institution then
      if p_canonical_college_id is not null or v_profile.custom_institution_name is null or p_source_url is null or p_source_url !~ '^https://[^[:space:]]+$' then raise exception 'a custom institution and reviewer source are required'; end if;
      select id into v_college_id from public.colleges where is_active and lower(btrim(name))=lower(btrim(v_profile.custom_institution_name))
        and lower(btrim(coalesce(city,'')))=lower(btrim(v_profile.custom_institution_city)) and lower(btrim(coalesce(state,'')))=lower(btrim(v_profile.custom_institution_state)) limit 1;
      if v_college_id is null then
        insert into public.colleges(name,country_code,state,city,institution_type,source_system,source_institution_id,source_name,source_references,source_checked_at,source_license_status,provenance_status)
        values(v_profile.custom_institution_name,'IN',v_profile.custom_institution_state,v_profile.custom_institution_city,
          case when v_profile.custom_institution_type in ('school','junior_college','college','university','institute') then v_profile.custom_institution_type else 'other' end,
          'reviewer_sourced','review:'||gen_random_uuid()::text,'Reviewer sourced public reference',array[p_source_url],current_date,'unknown','reviewer_verified') returning id into v_college_id;
      end if;
    end if;
    if v_college_id is null or not exists(select 1 from public.colleges c where c.id=v_college_id and c.is_active) then raise exception 'reviewer must associate the claim with an active institution'; end if;
    update public.student_profiles set college_id=v_college_id,verified_college_id=v_college_id,
      verified_branch_id=case when custom_specialisation_name is not null then null else branch_id end,
      verified_academic_year=academic_year,verified_graduation_year=graduation_year,verified_education_level=education_level,
      verified_course_id=course_id,verified_custom_course_name=custom_course_name,verified_custom_specialisation_name=custom_specialisation_name,
      verified_programme_duration_years=programme_duration_years,academic_reverification_required_at=null,updated_at=statement_timestamp()
      where user_id=p_user_id;
  end if;
  update public.student_verifications set status=p_decision,reviewed_at=statement_timestamp(),reviewed_by=(select auth.uid()),
    expires_at=case when p_decision='approved' then p_expires_at else null end,
    rejection_reason_code=case when p_decision='rejected' then p_reason_code else null end,
    retention_delete_at=statement_timestamp()+pg_catalog.make_interval(days=>private.verification_retention_days(true)),updated_at=statement_timestamp()
    where user_id=p_user_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'verification.student_claim_reviewed','student_profile',p_user_id,
      jsonb_build_object('decision',p_decision,'canonical_college_id',case when p_decision='approved' then v_college_id else null end,'created_institution',p_decision='approved' and p_create_institution));
end; $$;
revoke all on function public.review_student_verification_v2(uuid,public.verification_status,timestamptz,text,uuid,boolean,text) from public,anon;
grant execute on function public.review_student_verification_v2(uuid,public.verification_status,timestamptz,text,uuid,boolean,text) to authenticated;

create or replace function public.review_organisation_verification(
  p_organisation_id uuid,p_decision public.verification_status,p_expires_at timestamptz default null,p_reason_code text default null
)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_status public.verification_status; v_document_path text;
begin
  if not private.can_review_verifications() then raise exception 'verification reviewer permission required' using errcode='42501'; end if;
  if p_decision not in ('approved','rejected') or (p_decision='approved' and (p_expires_at is null or p_expires_at<=statement_timestamp())) then raise exception 'review decision or expiry is invalid'; end if;
  select status,document_path into v_status,v_document_path from public.organiser_verifications where organisation_id=p_organisation_id for update;
  if not found or v_status<>'pending_review' then raise exception 'verification is not pending review'; end if;
  if private.verification_cleanup_in_progress('organisation',p_organisation_id,v_document_path) then raise exception 'verification document cleanup is in progress' using errcode='55P03'; end if;
  update public.organiser_verifications set status=p_decision,reviewed_at=statement_timestamp(),reviewed_by=(select auth.uid()),
    expires_at=case when p_decision='approved' then p_expires_at else null end,
    rejection_reason_code=case when p_decision='rejected' then p_reason_code else null end,
    retention_delete_at=statement_timestamp()+pg_catalog.make_interval(days=>private.verification_retention_days(true)),updated_at=statement_timestamp()
    where organisation_id=p_organisation_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'verification.organisation_decided','organisation',p_organisation_id,jsonb_build_object('decision',p_decision));
end; $$;
revoke all on function public.review_organisation_verification(uuid,public.verification_status,timestamptz,text) from public,anon;
grant execute on function public.review_organisation_verification(uuid,public.verification_status,timestamptz,text) to authenticated;

create or replace function public.revoke_student_verification(p_user_id uuid,p_reason_code text)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_path text;
begin
  if not private.can_review_verifications() then raise exception 'verification reviewer permission required' using errcode='42501'; end if;
  select document_path into v_path from public.student_verifications where user_id=p_user_id and status='approved' for update;
  if not found then raise exception 'only an approved verification can be revoked'; end if;
  if private.verification_cleanup_in_progress('student',p_user_id,v_path) then raise exception 'verification document cleanup is in progress' using errcode='55P03'; end if;
  update public.student_verifications set status='revoked',reviewed_at=statement_timestamp(),reviewed_by=(select auth.uid()),expires_at=null,
    rejection_reason_code=p_reason_code,retention_delete_at=statement_timestamp()+pg_catalog.make_interval(days=>private.verification_retention_days(true)),updated_at=statement_timestamp()
    where user_id=p_user_id and status='approved';
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'verification.student_revoked','student_profile',p_user_id,jsonb_build_object('reason_code',p_reason_code));
end; $$;
revoke all on function public.revoke_student_verification(uuid,text) from public,anon;
grant execute on function public.revoke_student_verification(uuid,text) to authenticated;

create or replace function public.revoke_organisation_verification(p_organisation_id uuid,p_reason_code text)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_path text;
begin
  if not private.can_review_verifications() then raise exception 'verification reviewer permission required' using errcode='42501'; end if;
  select document_path into v_path from public.organiser_verifications where organisation_id=p_organisation_id and status='approved' for update;
  if not found then raise exception 'only an approved verification can be revoked'; end if;
  if private.verification_cleanup_in_progress('organisation',p_organisation_id,v_path) then raise exception 'verification document cleanup is in progress' using errcode='55P03'; end if;
  update public.organiser_verifications set status='revoked',reviewed_at=statement_timestamp(),reviewed_by=(select auth.uid()),expires_at=null,
    rejection_reason_code=p_reason_code,retention_delete_at=statement_timestamp()+pg_catalog.make_interval(days=>private.verification_retention_days(true)),updated_at=statement_timestamp()
    where organisation_id=p_organisation_id and status='approved';
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'verification.organisation_revoked','organisation',p_organisation_id,jsonb_build_object('reason_code',p_reason_code));
end; $$;
revoke all on function public.revoke_organisation_verification(uuid,text) from public,anon;
grant execute on function public.revoke_organisation_verification(uuid,text) to authenticated;

-- Appeal decisions are available only to administrators. Internal notes and
-- reporter identity are excluded from this response; Phase 6.1 accepts text only.
drop function public.admin_appeals_queue(text,integer,integer);
create function public.admin_appeals_queue(p_status text default 'all',p_limit integer default 25,p_offset integer default 0)
returns table(
  appeal_id uuid,decision_id uuid,restriction_id uuid,applicant_id uuid,organisation_id uuid,
  explanation text,status text,created_at timestamptz,public_response text,reviewed_at timestamptz,
  original_context jsonb,decision_history jsonb
)
language plpgsql stable security definer set search_path = ''
as $$ begin
  if not private.has_role('administrator') then raise exception 'administrator permission required' using errcode='42501'; end if;
  if p_status not in ('all','submitted','under_review','upheld','overturned','closed') then raise exception 'invalid appeal status' using errcode='22023'; end if;
  return query select a.id,a.decision_id,a.restriction_id,a.applicant_id,a.subject_organisation_id,a.explanation,a.status,a.created_at,
    a.public_response,a.reviewed_at,
    case when d.id is not null then jsonb_build_object('target_type',d.target_type,'action',d.action,'public_reason',d.public_reason,
      'created_at',d.created_at,'previous_state',d.previous_state,'resulting_state',d.resulting_state)
      when r.id is not null then jsonb_build_object('target_type','restriction','action','restriction_applied','public_reason',r.public_reason,
      'created_at',r.created_at,'scope',r.scope,'reason_code',r.reason_code) else '{}'::jsonb end,
    coalesce((select jsonb_agg(jsonb_build_object('action',md.action,'public_reason',md.public_reason,'created_at',md.created_at,
      'reviewer_name',coalesce(nullif(btrim(p.display_name),''),'Reviewer '||left(md.actor_id::text,8))) order by md.created_at,md.id)
      from public.moderation_decisions md left join public.profiles p on p.user_id=md.actor_id
      where md.target_type='case' and md.target_id=a.id),'[]'::jsonb)
  from public.moderation_appeals a
  left join public.moderation_decisions d on d.id=a.decision_id
  left join public.platform_restrictions r on r.id=a.restriction_id
  where p_status='all' or a.status=p_status
  order by a.created_at desc,a.id desc
  limit greatest(1,least(p_limit,50)) offset greatest(0,least(p_offset,10000));
end; $$;
revoke all on function public.admin_appeals_queue(text,integer,integer) from public,anon;
grant execute on function public.admin_appeals_queue(text,integer,integer) to authenticated;

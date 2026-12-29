-- Verification files are accepted only through the authenticated server boundary.
alter table public.student_verifications
  add column submission_token uuid,
  add column submission_started_at timestamptz,
  add constraint student_verification_upload_reservation_check
    check ((submission_token is null) = (submission_started_at is null));

alter table public.organiser_verifications
  add column submission_token uuid,
  add column submission_started_at timestamptz,
  add constraint organiser_verification_upload_reservation_check
    check ((submission_token is null) = (submission_started_at is null));

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg','image/png','image/webp']
where id in ('student-verification', 'organisation-verification');

revoke insert, update on public.student_verifications from authenticated;
revoke insert (user_id, status, document_path), update (status, document_path)
  on public.student_verifications from authenticated;
revoke insert, update on public.organiser_verifications from authenticated;
revoke insert (organisation_id, status, document_path), update (status, document_path)
  on public.organiser_verifications from authenticated;

create policy profile_reviewer_read on public.profiles for select to authenticated using (private.can_review());

drop policy if exists student_verification_upload_own on storage.objects;
drop policy if exists student_verification_read_own_or_reviewer on storage.objects;
drop policy if exists student_verification_delete_own_or_reviewer on storage.objects;
drop policy if exists organisation_verification_upload_member on storage.objects;
drop policy if exists organisation_verification_read_member_or_reviewer on storage.objects;
drop policy if exists organisation_verification_delete_member_or_reviewer on storage.objects;

-- The private image objects are never directly readable or writable with a user JWT.
-- A server route checks the live user/reviewer row before using its server-only Storage client.

create or replace function private.audit_verification_change()
returns trigger language plpgsql security definer set search_path = ''
as $$ declare v_actor uuid;
begin
  if old.status is distinct from new.status then
    v_actor := coalesce((select auth.uid()), nullif(current_setting('zevunio.audit_actor_id', true), '')::uuid);
    insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (v_actor, 'verification.status_changed', tg_table_name,
      (coalesce(pg_catalog.to_jsonb(new)->>'user_id', pg_catalog.to_jsonb(new)->>'organisation_id'))::uuid,
      jsonb_build_object('from', pg_catalog.to_jsonb(old)->>'status', 'to', pg_catalog.to_jsonb(new)->>'status'));
  end if;
  return new;
end; $$;
revoke all on function private.audit_verification_change() from public, anon, authenticated;

create or replace function public.reserve_student_verification_upload(p_user_id uuid, p_upload_token uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_status public.verification_status; v_old_path text; v_expires_at timestamptz;
        v_reverify timestamptz; v_token uuid; v_started timestamptz;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode = '42501'; end if;
  select v.status, v.document_path, v.expires_at, v.submission_token, v.submission_started_at,
         sp.academic_reverification_required_at
    into v_status, v_old_path, v_expires_at, v_token, v_started, v_reverify
  from public.student_verifications v
  join public.student_profiles sp on sp.user_id = v.user_id
  where v.user_id = p_user_id
    and exists (select 1 from public.user_roles r where r.user_id = p_user_id and r.role = 'student')
    and sp.college_id is not null and sp.branch_id is not null
    and sp.academic_year is not null and sp.graduation_year is not null
    and sp.adult_pilot_attested_at is not null and sp.adult_pilot_policy_version = 'adult-only-pilot-v1'
  for update of v;
  if not found then raise exception 'student onboarding is incomplete'; end if;
  if v_token is not null and v_started > statement_timestamp() - interval '10 minutes' then
    raise exception 'another verification upload is in progress' using errcode = '55P03';
  end if;
  if not (
    v_status in ('not_submitted','rejected','expired')
    or (v_status = 'approved' and (v_reverify is not null or v_expires_at <= statement_timestamp()))
  ) then raise exception 'verification cannot be replaced in its current state'; end if;
  update public.student_verifications
  set submission_token = p_upload_token, submission_started_at = statement_timestamp(), updated_at = statement_timestamp()
  where user_id = p_user_id;
  return v_old_path;
end; $$;
revoke all on function public.reserve_student_verification_upload(uuid, uuid) from public, anon, authenticated;
grant execute on function public.reserve_student_verification_upload(uuid, uuid) to service_role;

create or replace function public.record_student_verification_upload(
  p_user_id uuid, p_upload_token uuid, p_document_path text
)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_status public.verification_status; v_token uuid;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode = '42501'; end if;
  if p_document_path !~ ('^' || p_user_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$') then
    raise exception 'invalid verification object path';
  end if;
  select status, submission_token into v_status, v_token
    from public.student_verifications where user_id = p_user_id for update;
  if not found or v_token is distinct from p_upload_token then raise exception 'verification upload reservation is no longer valid'; end if;
  if not exists (select 1 from public.user_roles r where r.user_id = p_user_id and r.role = 'student') then
    raise exception 'student account is no longer active';
  end if;
  if not (
    v_status in ('not_submitted','rejected','expired')
    or (v_status = 'approved' and exists (
      select 1 from public.student_profiles sp where sp.user_id = p_user_id
        and (sp.academic_reverification_required_at is not null or exists (
          select 1 from public.student_verifications sv where sv.user_id = p_user_id and sv.expires_at <= statement_timestamp()
        ))
    ))
  ) then raise exception 'verification changed during upload'; end if;
  perform set_config('zevunio.audit_actor_id', p_user_id::text, true);
  update public.student_verifications
  set status = 'pending_review', document_path = p_document_path,
      submitted_at = statement_timestamp(), reviewed_at = null, reviewed_by = null,
      expires_at = null, rejection_reason_code = null,
      retention_delete_at = statement_timestamp() + interval '30 days',
      submission_token = null, submission_started_at = null, updated_at = statement_timestamp()
  where user_id = p_user_id;
end; $$;
revoke all on function public.record_student_verification_upload(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.record_student_verification_upload(uuid, uuid, text) to service_role;

create or replace function public.release_student_verification_upload(
  p_user_id uuid, p_upload_token uuid, p_clear_document boolean default false
)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode = '42501'; end if;
  update public.student_verifications
  set document_path = case when p_clear_document then null else document_path end,
      submission_token = null, submission_started_at = null, updated_at = statement_timestamp()
  where user_id = p_user_id and submission_token = p_upload_token;
end; $$;
revoke all on function public.release_student_verification_upload(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.release_student_verification_upload(uuid, uuid, boolean) to service_role;

create or replace function public.reserve_organisation_verification_upload(
  p_organisation_id uuid, p_actor_user_id uuid, p_upload_token uuid
)
returns text language plpgsql security definer set search_path = ''
as $$ declare v_status public.verification_status; v_old_path text; v_expires_at timestamptz;
         v_token uuid; v_started timestamptz;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode = '42501'; end if;
  if not exists (select 1 from public.organisation_members m where m.organisation_id = p_organisation_id
    and m.user_id = p_actor_user_id and m.permission in ('owner','admin')) then
    raise exception 'organisation owner or admin permission required' using errcode = '42501';
  end if;
  select status, document_path, expires_at, submission_token, submission_started_at
    into v_status, v_old_path, v_expires_at, v_token, v_started
  from public.organiser_verifications where organisation_id = p_organisation_id for update;
  if not found then raise exception 'organisation verification application not found'; end if;
  if v_token is not null and v_started > statement_timestamp() - interval '10 minutes' then
    raise exception 'another verification upload is in progress' using errcode = '55P03';
  end if;
  if not (v_status in ('not_submitted','rejected','expired')
    or (v_status = 'approved' and v_expires_at <= statement_timestamp())) then
    raise exception 'verification cannot be replaced in its current state';
  end if;
  update public.organiser_verifications
  set submission_token = p_upload_token, submission_started_at = statement_timestamp(), updated_at = statement_timestamp()
  where organisation_id = p_organisation_id;
  return v_old_path;
end; $$;
revoke all on function public.reserve_organisation_verification_upload(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.reserve_organisation_verification_upload(uuid, uuid, uuid) to service_role;

create or replace function public.record_organisation_verification_upload(
  p_organisation_id uuid, p_actor_user_id uuid, p_upload_token uuid, p_document_path text
)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_status public.verification_status; v_token uuid;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode = '42501'; end if;
  if not exists (select 1 from public.organisation_members m where m.organisation_id = p_organisation_id
    and m.user_id = p_actor_user_id and m.permission in ('owner','admin')) then
    raise exception 'organisation owner or admin permission required' using errcode = '42501';
  end if;
  if p_document_path !~ ('^' || p_organisation_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$') then
    raise exception 'invalid verification object path';
  end if;
  select status, submission_token into v_status, v_token
  from public.organiser_verifications where organisation_id = p_organisation_id for update;
  if not found or v_token is distinct from p_upload_token then raise exception 'verification upload reservation is no longer valid'; end if;
  if not (v_status in ('not_submitted','rejected','expired')
    or (v_status = 'approved' and exists (
      select 1 from public.organiser_verifications ov where ov.organisation_id = p_organisation_id
        and ov.expires_at <= statement_timestamp()
    ))) then raise exception 'verification changed during upload'; end if;
  perform set_config('zevunio.audit_actor_id', p_actor_user_id::text, true);
  update public.organiser_verifications
  set status = 'pending_review', document_path = p_document_path,
      submitted_at = statement_timestamp(), reviewed_at = null, reviewed_by = null,
      expires_at = null, rejection_reason_code = null,
      retention_delete_at = statement_timestamp() + interval '30 days',
      submission_token = null, submission_started_at = null, updated_at = statement_timestamp()
  where organisation_id = p_organisation_id;
end; $$;
revoke all on function public.record_organisation_verification_upload(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.record_organisation_verification_upload(uuid, uuid, uuid, text) to service_role;

create or replace function public.release_organisation_verification_upload(
  p_organisation_id uuid, p_upload_token uuid, p_clear_document boolean default false
)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode = '42501'; end if;
  update public.organiser_verifications
  set document_path = case when p_clear_document then null else document_path end,
      submission_token = null, submission_started_at = null, updated_at = statement_timestamp()
  where organisation_id = p_organisation_id and submission_token = p_upload_token;
end; $$;
revoke all on function public.release_organisation_verification_upload(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.release_organisation_verification_upload(uuid, uuid, boolean) to service_role;

create index student_verifications_upload_reservation_idx
  on public.student_verifications(submission_started_at) where submission_token is not null;
create index organiser_verifications_upload_reservation_idx
  on public.organiser_verifications(submission_started_at) where submission_token is not null;

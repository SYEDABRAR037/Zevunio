-- Configurable, service-only cleanup queue for private verification Storage objects.
-- The queue stores object keys and account UUIDs only; never document contents.

create table private.verification_retention_policy (
  singleton boolean primary key default true check (singleton),
  reviewed_document_days smallint not null default 7 check (reviewed_document_days between 1 and 30),
  unreviewed_document_days smallint not null default 30 check (unreviewed_document_days between 1 and 90),
  updated_at timestamptz not null default statement_timestamp()
);
insert into private.verification_retention_policy(singleton) values (true);
revoke all on private.verification_retention_policy from public, anon, authenticated, service_role;

create table private.verification_document_cleanup (
  id uuid primary key default gen_random_uuid(),
  verification_kind text not null check (verification_kind in ('student','organisation')),
  subject_id uuid not null,
  bucket_id text not null check (
    (verification_kind = 'student' and bucket_id = 'student-verification') or
    (verification_kind = 'organisation' and bucket_id = 'organisation-verification')
  ),
  object_path text not null,
  run_after timestamptz not null,
  status text not null default 'queued' check (status in ('queued','processing','retry','deleted')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  lease_token uuid,
  lease_expires_at timestamptz,
  last_error_code text check (last_error_code is null or last_error_code in ('storage_api_unavailable','storage_delete_failed','storage_confirmation_failed')),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  completed_at timestamptz,
  unique (bucket_id, object_path),
  check (object_path ~ ('^' || subject_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$')),
  check ((status = 'processing') = (lease_token is not null and lease_expires_at is not null)),
  check ((status = 'deleted') = (completed_at is not null))
);
create index verification_document_cleanup_ready_idx
  on private.verification_document_cleanup(status, run_after, lease_expires_at)
  where status in ('queued','retry','processing');
revoke all on private.verification_document_cleanup from public, anon, authenticated, service_role;

create or replace function private.verification_retention_days(p_reviewed boolean)
returns integer language sql stable security definer set search_path = ''
as $$
  select case when p_reviewed then p.reviewed_document_days else p.unreviewed_document_days end::integer
  from private.verification_retention_policy p where p.singleton
$$;
revoke all on function private.verification_retention_days(boolean) from public, anon, authenticated, service_role;

create or replace function private.enqueue_verification_document_cleanup(
  p_kind text, p_subject_id uuid, p_object_path text, p_run_after timestamptz
)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_bucket text;
begin
  if p_kind not in ('student','organisation') or p_subject_id is null or p_object_path is null
     or p_object_path !~ ('^' || p_subject_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$') then
    raise exception 'invalid verification cleanup object';
  end if;
  v_bucket := case p_kind when 'student' then 'student-verification' else 'organisation-verification' end;
  insert into private.verification_document_cleanup as existing (
    verification_kind, subject_id, bucket_id, object_path, run_after
  ) values (p_kind, p_subject_id, v_bucket, p_object_path, greatest(coalesce(p_run_after, statement_timestamp()), statement_timestamp()))
  on conflict (bucket_id, object_path) do update
    set verification_kind = excluded.verification_kind,
        subject_id = excluded.subject_id,
        run_after = excluded.run_after,
        status = 'queued', attempt_count = 0, lease_token = null, lease_expires_at = null,
        last_error_code = null, completed_at = null, updated_at = statement_timestamp()
  where existing.status <> 'deleted';
end;
$$;
revoke all on function private.enqueue_verification_document_cleanup(text, uuid, text, timestamptz) from public, anon, authenticated, service_role;

create or replace function private.set_verification_retention_deadline()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.status = 'pending_review' and
       (old.status is distinct from new.status or old.document_path is distinct from new.document_path) then
      new.retention_delete_at := statement_timestamp() + pg_catalog.make_interval(days => private.verification_retention_days(false));
    elsif (old.status = 'pending_review' and new.status in ('approved','rejected')) or
          (old.status = 'approved' and new.status = 'revoked') then
      new.retention_delete_at := statement_timestamp() + pg_catalog.make_interval(days => private.verification_retention_days(true));
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.set_verification_retention_deadline() from public, anon, authenticated, service_role;
create trigger set_student_verification_retention_deadline
  before update on public.student_verifications
  for each row execute function private.set_verification_retention_deadline();
create trigger set_organisation_verification_retention_deadline
  before update on public.organiser_verifications
  for each row execute function private.set_verification_retention_deadline();

create or replace function private.queue_verification_document_cleanup()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_kind text := case when tg_table_name = 'student_verifications' then 'student' else 'organisation' end;
        v_subject_id uuid;
begin
  if tg_op = 'DELETE' then
    v_subject_id := coalesce(
      nullif(pg_catalog.to_jsonb(old)->>'user_id',''),
      nullif(pg_catalog.to_jsonb(old)->>'organisation_id','')
    )::uuid;
    if old.document_path is not null then
      perform private.enqueue_verification_document_cleanup(v_kind, v_subject_id, old.document_path, statement_timestamp());
    end if;
    return old;
  end if;

  v_subject_id := coalesce(
    nullif(pg_catalog.to_jsonb(new)->>'user_id',''),
    nullif(pg_catalog.to_jsonb(new)->>'organisation_id','')
  )::uuid;
  if tg_op = 'UPDATE' and old.document_path is not null and old.document_path is distinct from new.document_path then
    perform private.enqueue_verification_document_cleanup(v_kind, v_subject_id, old.document_path, statement_timestamp());
  end if;
  if new.document_path is not null and new.retention_delete_at is not null and
     (tg_op = 'INSERT' or old.document_path is distinct from new.document_path or
      old.retention_delete_at is distinct from new.retention_delete_at or old.status is distinct from new.status) then
    perform private.enqueue_verification_document_cleanup(v_kind, v_subject_id, new.document_path, new.retention_delete_at);
  end if;
  return new;
end;
$$;
revoke all on function private.queue_verification_document_cleanup() from public, anon, authenticated, service_role;
create trigger queue_student_verification_document_cleanup
  after insert or update or delete on public.student_verifications
  for each row execute function private.queue_verification_document_cleanup();
create trigger queue_organisation_verification_document_cleanup
  after insert or update or delete on public.organiser_verifications
  for each row execute function private.queue_verification_document_cleanup();

create or replace function private.verification_cleanup_in_progress(p_kind text, p_subject_id uuid, p_object_path text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.verification_document_cleanup q
    where q.verification_kind = p_kind and q.subject_id = p_subject_id and q.object_path = p_object_path
      and q.status = 'processing' and q.lease_expires_at > statement_timestamp()
  )
$$;
revoke all on function private.verification_cleanup_in_progress(text, uuid, text) from public, anon, authenticated, service_role;

-- A reservation includes the final object key so a crashed upload can be collected later.
alter table public.student_verifications add column submission_object_path text;
alter table public.organiser_verifications add column submission_object_path text;
alter table public.student_verifications add constraint student_verification_reserved_path_check
  check (submission_object_path is null or submission_object_path ~ ('^' || user_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$'));
alter table public.organiser_verifications add constraint organiser_verification_reserved_path_check
  check (submission_object_path is null or submission_object_path ~ ('^' || organisation_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$'));
alter table public.student_verifications add constraint student_verification_reservation_fields_check
  check ((submission_token is null and submission_started_at is null and submission_object_path is null) or
         (submission_token is not null and submission_started_at is not null and submission_object_path is not null));
alter table public.organiser_verifications add constraint organiser_verification_reservation_fields_check
  check ((submission_token is null and submission_started_at is null and submission_object_path is null) or
         (submission_token is not null and submission_started_at is not null and submission_object_path is not null));

create or replace function public.reserve_student_verification_upload(p_user_id uuid, p_upload_token uuid, p_object_path text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_status public.verification_status; v_old_path text; v_expires_at timestamptz;
        v_reverify timestamptz; v_token uuid; v_started timestamptz; v_reserved_path text;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode = '42501'; end if;
  if p_object_path !~ ('^' || p_user_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$') then raise exception 'invalid verification object path'; end if;
  select v.status, v.document_path, v.expires_at, v.submission_token, v.submission_started_at, v.submission_object_path,
         sp.academic_reverification_required_at
    into v_status, v_old_path, v_expires_at, v_token, v_started, v_reserved_path, v_reverify
  from public.student_verifications v
  join public.student_profiles sp on sp.user_id = v.user_id
  where v.user_id = p_user_id
    and exists (select 1 from public.user_roles r where r.user_id = p_user_id and r.role = 'student')
    and sp.college_id is not null and sp.branch_id is not null
    and sp.academic_year is not null and sp.graduation_year is not null
    and sp.adult_pilot_attested_at is not null and sp.adult_pilot_policy_version = 'adult-only-pilot-v1'
  for update of v;
  if not found then raise exception 'student onboarding is incomplete'; end if;
  if v_old_path is not null and private.verification_cleanup_in_progress('student', p_user_id, v_old_path) then
    raise exception 'verification document cleanup is in progress' using errcode = '55P03';
  end if;
  if v_token is not null and v_started > statement_timestamp() - interval '10 minutes' then
    raise exception 'another verification upload is in progress' using errcode = '55P03';
  end if;
  if v_token is not null and v_reserved_path is not null then
    perform private.enqueue_verification_document_cleanup('student', p_user_id, v_reserved_path, statement_timestamp());
  end if;
  if not (v_status in ('not_submitted','rejected','expired') or
          (v_status = 'approved' and (v_reverify is not null or v_expires_at <= statement_timestamp()))) then
    raise exception 'verification cannot be replaced in its current state';
  end if;
  update public.student_verifications
  set submission_token = p_upload_token, submission_started_at = statement_timestamp(),
      submission_object_path = p_object_path, updated_at = statement_timestamp()
  where user_id = p_user_id;
  return v_old_path;
end;
$$;
revoke all on function public.reserve_student_verification_upload(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_student_verification_upload(uuid, uuid, text) to service_role;

create or replace function public.record_student_verification_upload(p_user_id uuid, p_upload_token uuid, p_document_path text)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_status public.verification_status; v_token uuid; v_reserved_path text;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode = '42501'; end if;
  select status, submission_token, submission_object_path into v_status, v_token, v_reserved_path
    from public.student_verifications where user_id = p_user_id for update;
  if not found or v_token is distinct from p_upload_token or v_reserved_path is distinct from p_document_path then raise exception 'verification upload reservation is no longer valid'; end if;
  if not exists (select 1 from public.user_roles r where r.user_id = p_user_id and r.role = 'student') then raise exception 'student account is no longer active'; end if;
  if not (v_status in ('not_submitted','rejected','expired') or (v_status = 'approved' and exists (
      select 1 from public.student_profiles sp where sp.user_id = p_user_id and
        (sp.academic_reverification_required_at is not null or exists (
          select 1 from public.student_verifications sv where sv.user_id = p_user_id and sv.expires_at <= statement_timestamp()
        ))
    ))) then raise exception 'verification changed during upload'; end if;
  perform set_config('zevunio.audit_actor_id', p_user_id::text, true);
  update public.student_verifications
  set status = 'pending_review', document_path = p_document_path,
      submitted_at = statement_timestamp(), reviewed_at = null, reviewed_by = null,
      expires_at = null, rejection_reason_code = null,
      retention_delete_at = statement_timestamp() + pg_catalog.make_interval(days => private.verification_retention_days(false)),
      submission_token = null, submission_started_at = null, submission_object_path = null, updated_at = statement_timestamp()
  where user_id = p_user_id;
end;
$$;
revoke all on function public.record_student_verification_upload(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.record_student_verification_upload(uuid, uuid, text) to service_role;

create or replace function public.release_student_verification_upload(p_user_id uuid, p_upload_token uuid, p_clear_document boolean default false)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode = '42501'; end if;
  update public.student_verifications
  set document_path = case when p_clear_document then null else document_path end,
      submission_token = null, submission_started_at = null, submission_object_path = null, updated_at = statement_timestamp()
  where user_id = p_user_id and submission_token = p_upload_token;
end;
$$;
revoke all on function public.release_student_verification_upload(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.release_student_verification_upload(uuid, uuid, boolean) to service_role;

create or replace function public.reserve_organisation_verification_upload(
  p_organisation_id uuid, p_actor_user_id uuid, p_upload_token uuid, p_object_path text
)
returns text language plpgsql security definer set search_path = ''
as $$ declare v_status public.verification_status; v_old_path text; v_expires_at timestamptz;
         v_token uuid; v_started timestamptz; v_reserved_path text;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode = '42501'; end if;
  if p_object_path !~ ('^' || p_organisation_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$') then raise exception 'invalid verification object path'; end if;
  if not exists (select 1 from public.organisation_members m where m.organisation_id = p_organisation_id
    and m.user_id = p_actor_user_id and m.permission in ('owner','admin')) then
    raise exception 'organisation owner or admin permission required' using errcode = '42501';
  end if;
  select status, document_path, expires_at, submission_token, submission_started_at, submission_object_path
    into v_status, v_old_path, v_expires_at, v_token, v_started, v_reserved_path
  from public.organiser_verifications where organisation_id = p_organisation_id for update;
  if not found then raise exception 'organisation verification application not found'; end if;
  if v_old_path is not null and private.verification_cleanup_in_progress('organisation', p_organisation_id, v_old_path) then
    raise exception 'verification document cleanup is in progress' using errcode = '55P03';
  end if;
  if v_token is not null and v_started > statement_timestamp() - interval '10 minutes' then raise exception 'another verification upload is in progress' using errcode = '55P03'; end if;
  if v_token is not null and v_reserved_path is not null then perform private.enqueue_verification_document_cleanup('organisation', p_organisation_id, v_reserved_path, statement_timestamp()); end if;
  if not (v_status in ('not_submitted','rejected','expired') or (v_status = 'approved' and v_expires_at <= statement_timestamp())) then
    raise exception 'verification cannot be replaced in its current state';
  end if;
  update public.organiser_verifications set submission_token = p_upload_token, submission_started_at = statement_timestamp(),
    submission_object_path = p_object_path, updated_at = statement_timestamp()
  where organisation_id = p_organisation_id;
  return v_old_path;
end;
$$;
revoke all on function public.reserve_organisation_verification_upload(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_organisation_verification_upload(uuid, uuid, uuid, text) to service_role;

create or replace function public.record_organisation_verification_upload(
  p_organisation_id uuid, p_actor_user_id uuid, p_upload_token uuid, p_document_path text
)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_status public.verification_status; v_token uuid; v_reserved_path text;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode = '42501'; end if;
  if not exists (select 1 from public.organisation_members m where m.organisation_id = p_organisation_id
    and m.user_id = p_actor_user_id and m.permission in ('owner','admin')) then
    raise exception 'organisation owner or admin permission required' using errcode = '42501';
  end if;
  select status, submission_token, submission_object_path into v_status, v_token, v_reserved_path
  from public.organiser_verifications where organisation_id = p_organisation_id for update;
  if not found or v_token is distinct from p_upload_token or v_reserved_path is distinct from p_document_path then raise exception 'verification upload reservation is no longer valid'; end if;
  if not (v_status in ('not_submitted','rejected','expired') or (v_status = 'approved' and exists (
      select 1 from public.organiser_verifications ov where ov.organisation_id = p_organisation_id and ov.expires_at <= statement_timestamp()
    ))) then raise exception 'verification changed during upload'; end if;
  perform set_config('zevunio.audit_actor_id', p_actor_user_id::text, true);
  update public.organiser_verifications
  set status = 'pending_review', document_path = p_document_path,
      submitted_at = statement_timestamp(), reviewed_at = null, reviewed_by = null,
      expires_at = null, rejection_reason_code = null,
      retention_delete_at = statement_timestamp() + pg_catalog.make_interval(days => private.verification_retention_days(false)),
      submission_token = null, submission_started_at = null, submission_object_path = null, updated_at = statement_timestamp()
  where organisation_id = p_organisation_id;
end;
$$;
revoke all on function public.record_organisation_verification_upload(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.record_organisation_verification_upload(uuid, uuid, uuid, text) to service_role;

create or replace function public.release_organisation_verification_upload(p_organisation_id uuid, p_upload_token uuid, p_clear_document boolean default false)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode = '42501'; end if;
  update public.organiser_verifications
  set document_path = case when p_clear_document then null else document_path end,
      submission_token = null, submission_started_at = null, submission_object_path = null, updated_at = statement_timestamp()
  where organisation_id = p_organisation_id and submission_token = p_upload_token;
end;
$$;
revoke all on function public.release_organisation_verification_upload(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.release_organisation_verification_upload(uuid, uuid, boolean) to service_role;

create or replace function public.review_student_verification(
  p_user_id uuid, p_decision public.verification_status, p_expires_at timestamptz default null, p_reason_code text default null
)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_status public.verification_status; v_document_path text;
begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode = '42501'; end if;
  if p_decision not in ('approved','rejected') or (p_decision = 'approved' and (p_expires_at is null or p_expires_at <= statement_timestamp())) then raise exception 'review decision or expiry is invalid'; end if;
  select status, document_path into v_status, v_document_path from public.student_verifications where user_id = p_user_id for update;
  if not found or v_status <> 'pending_review' then raise exception 'verification is not pending review'; end if;
  if private.verification_cleanup_in_progress('student', p_user_id, v_document_path) then raise exception 'verification document cleanup is in progress' using errcode = '55P03'; end if;
  if p_decision = 'approved' then
    update public.student_profiles set verified_college_id = college_id, verified_branch_id = branch_id,
      verified_academic_year = academic_year, verified_graduation_year = graduation_year,
      academic_reverification_required_at = null, updated_at = statement_timestamp()
    where user_id = p_user_id and college_id is not null
      and adult_pilot_attested_at is not null and adult_pilot_policy_version = 'adult-only-pilot-v1';
    if not found then raise exception 'student onboarding and adult pilot acknowledgement are required before approval'; end if;
  end if;
  update public.student_verifications set status = p_decision, reviewed_at = statement_timestamp(), reviewed_by = (select auth.uid()),
    expires_at = case when p_decision = 'approved' then p_expires_at else null end,
    rejection_reason_code = case when p_decision = 'rejected' then p_reason_code else null end,
    retention_delete_at = statement_timestamp() + pg_catalog.make_interval(days => private.verification_retention_days(true)),
    updated_at = statement_timestamp() where user_id = p_user_id;
end;
$$;
revoke all on function public.review_student_verification(uuid, public.verification_status, timestamptz, text) from public, anon;
grant execute on function public.review_student_verification(uuid, public.verification_status, timestamptz, text) to authenticated;

create or replace function public.review_organisation_verification(
  p_organisation_id uuid, p_decision public.verification_status, p_expires_at timestamptz default null, p_reason_code text default null
)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_status public.verification_status; v_document_path text;
begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode = '42501'; end if;
  if p_decision not in ('approved','rejected') or (p_decision = 'approved' and (p_expires_at is null or p_expires_at <= statement_timestamp())) then raise exception 'review decision or expiry is invalid'; end if;
  select status, document_path into v_status, v_document_path from public.organiser_verifications where organisation_id = p_organisation_id for update;
  if not found or v_status <> 'pending_review' then raise exception 'verification is not pending review'; end if;
  if private.verification_cleanup_in_progress('organisation', p_organisation_id, v_document_path) then raise exception 'verification document cleanup is in progress' using errcode = '55P03'; end if;
  update public.organiser_verifications set status = p_decision, reviewed_at = statement_timestamp(), reviewed_by = (select auth.uid()),
    expires_at = case when p_decision = 'approved' then p_expires_at else null end,
    rejection_reason_code = case when p_decision = 'rejected' then p_reason_code else null end,
    retention_delete_at = statement_timestamp() + pg_catalog.make_interval(days => private.verification_retention_days(true)),
    updated_at = statement_timestamp() where organisation_id = p_organisation_id;
end;
$$;
revoke all on function public.review_organisation_verification(uuid, public.verification_status, timestamptz, text) from public, anon;
grant execute on function public.review_organisation_verification(uuid, public.verification_status, timestamptz, text) to authenticated;

create or replace function public.revoke_student_verification(p_user_id uuid, p_reason_code text)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_path text;
begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode = '42501'; end if;
  select document_path into v_path from public.student_verifications where user_id = p_user_id and status = 'approved' for update;
  if not found then raise exception 'only an approved verification can be revoked'; end if;
  if private.verification_cleanup_in_progress('student', p_user_id, v_path) then raise exception 'verification document cleanup is in progress' using errcode = '55P03'; end if;
  update public.student_verifications set status = 'revoked', reviewed_at = statement_timestamp(), reviewed_by = (select auth.uid()),
    expires_at = null, rejection_reason_code = p_reason_code,
    retention_delete_at = statement_timestamp() + pg_catalog.make_interval(days => private.verification_retention_days(true)),
    updated_at = statement_timestamp() where user_id = p_user_id and status = 'approved';
end;
$$;
revoke all on function public.revoke_student_verification(uuid, text) from public, anon;
grant execute on function public.revoke_student_verification(uuid, text) to authenticated;

create or replace function public.revoke_organisation_verification(p_organisation_id uuid, p_reason_code text)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_path text;
begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode = '42501'; end if;
  select document_path into v_path from public.organiser_verifications where organisation_id = p_organisation_id and status = 'approved' for update;
  if not found then raise exception 'only an approved verification can be revoked'; end if;
  if private.verification_cleanup_in_progress('organisation', p_organisation_id, v_path) then raise exception 'verification document cleanup is in progress' using errcode = '55P03'; end if;
  update public.organiser_verifications set status = 'revoked', reviewed_at = statement_timestamp(), reviewed_by = (select auth.uid()),
    expires_at = null, rejection_reason_code = p_reason_code,
    retention_delete_at = statement_timestamp() + pg_catalog.make_interval(days => private.verification_retention_days(true)),
    updated_at = statement_timestamp() where organisation_id = p_organisation_id and status = 'approved';
end;
$$;
revoke all on function public.revoke_organisation_verification(uuid, text) from public, anon;
grant execute on function public.revoke_organisation_verification(uuid, text) to authenticated;

create or replace function public.set_verification_retention_policy(p_reviewed_days smallint, p_unreviewed_days smallint)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_old private.verification_retention_policy%rowtype;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted maintenance service required' using errcode = '42501'; end if;
  if p_reviewed_days not between 1 and 30 or p_unreviewed_days not between 1 and 90 then raise exception 'retention policy values are outside supported bounds'; end if;
  select * into v_old from private.verification_retention_policy where singleton for update;
  update private.verification_retention_policy set reviewed_document_days = p_reviewed_days,
    unreviewed_document_days = p_unreviewed_days, updated_at = statement_timestamp() where singleton;
  insert into public.audit_logs(actor_id, action, entity_type, metadata)
  values (null, 'verification.retention_policy_changed', 'verification_retention_policy',
    pg_catalog.jsonb_build_object('reviewed_days_from', v_old.reviewed_document_days, 'reviewed_days_to', p_reviewed_days,
      'unreviewed_days_from', v_old.unreviewed_document_days, 'unreviewed_days_to', p_unreviewed_days));
end;
$$;
revoke all on function public.set_verification_retention_policy(smallint, smallint) from public, anon, authenticated;
grant execute on function public.set_verification_retention_policy(smallint, smallint) to service_role;

create or replace function public.schedule_stale_verification_upload_cleanup()
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_row record; v_count integer := 0;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted maintenance service required' using errcode = '42501'; end if;
  for v_row in select user_id, submission_object_path from public.student_verifications
      where submission_token is not null and submission_started_at < statement_timestamp() - interval '10 minutes'
        and submission_object_path is not null for update skip locked
  loop
    perform private.enqueue_verification_document_cleanup('student', v_row.user_id, v_row.submission_object_path, statement_timestamp());
    update public.student_verifications set submission_token = null, submission_started_at = null,
      submission_object_path = null, updated_at = statement_timestamp() where user_id = v_row.user_id;
    v_count := v_count + 1;
  end loop;
  for v_row in select organisation_id, submission_object_path from public.organiser_verifications
      where submission_token is not null and submission_started_at < statement_timestamp() - interval '10 minutes'
        and submission_object_path is not null for update skip locked
  loop
    perform private.enqueue_verification_document_cleanup('organisation', v_row.organisation_id, v_row.submission_object_path, statement_timestamp());
    update public.organiser_verifications set submission_token = null, submission_started_at = null,
      submission_object_path = null, updated_at = statement_timestamp() where organisation_id = v_row.organisation_id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.schedule_stale_verification_upload_cleanup() from public, anon, authenticated;
grant execute on function public.schedule_stale_verification_upload_cleanup() to service_role;

create or replace function public.claim_verification_document_cleanup(p_limit integer default 25)
returns table(job_id uuid, verification_kind text, subject_id uuid, bucket_id text, object_path text, attempt_count integer, claim_token uuid)
language plpgsql security definer set search_path = ''
as $$
declare v_job private.verification_document_cleanup%rowtype; v_locked boolean; v_token uuid;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted maintenance service required' using errcode = '42501'; end if;
  for v_job in
    select q.* from private.verification_document_cleanup q
    where (q.status in ('queued','retry') and q.run_after <= statement_timestamp())
       or (q.status = 'processing' and q.lease_expires_at <= statement_timestamp())
    order by q.run_after, q.created_at, q.id
    limit greatest(1, least(coalesce(p_limit, 25), 100))
    for update of q skip locked
  loop
    v_locked := false;
    if v_job.verification_kind = 'student' then
      select true into v_locked from public.student_verifications v
      where v.user_id = v_job.subject_id and v.document_path = v_job.object_path
      for update skip locked;
    else
      select true into v_locked from public.organiser_verifications v
      where v.organisation_id = v_job.subject_id and v.document_path = v_job.object_path
      for update skip locked;
    end if;
    if coalesce(v_locked, false) then
      v_token := gen_random_uuid();
      update private.verification_document_cleanup q set status = 'processing', lease_token = v_token,
        lease_expires_at = statement_timestamp() + interval '10 minutes', updated_at = statement_timestamp()
      where q.id = v_job.id;
      job_id := v_job.id; verification_kind := v_job.verification_kind; subject_id := v_job.subject_id;
      bucket_id := v_job.bucket_id; object_path := v_job.object_path; attempt_count := v_job.attempt_count;
      claim_token := v_token; return next;
    elsif not exists (
      select 1 from public.student_verifications v where v.user_id = v_job.subject_id and v.document_path = v_job.object_path
      union all
      select 1 from public.organiser_verifications v where v.organisation_id = v_job.subject_id and v.document_path = v_job.object_path
    ) then
      v_token := gen_random_uuid();
      update private.verification_document_cleanup q set status = 'processing', lease_token = v_token,
        lease_expires_at = statement_timestamp() + interval '10 minutes', updated_at = statement_timestamp()
      where q.id = v_job.id;
      job_id := v_job.id; verification_kind := v_job.verification_kind; subject_id := v_job.subject_id;
      bucket_id := v_job.bucket_id; object_path := v_job.object_path; attempt_count := v_job.attempt_count;
      claim_token := v_token; return next;
    end if;
  end loop;
end;
$$;
revoke all on function public.claim_verification_document_cleanup(integer) from public, anon, authenticated;
grant execute on function public.claim_verification_document_cleanup(integer) to service_role;

create or replace function public.complete_verification_document_cleanup(p_job_id uuid, p_claim_token uuid)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_job private.verification_document_cleanup%rowtype; v_metadata_cleared integer := 0;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted maintenance service required' using errcode = '42501'; end if;
  update private.verification_document_cleanup q set status = 'deleted', completed_at = statement_timestamp(),
    lease_token = null, lease_expires_at = null, last_error_code = null, updated_at = statement_timestamp()
  where q.id = p_job_id and q.status = 'processing' and q.lease_token = p_claim_token
    and q.lease_expires_at > statement_timestamp()
  returning q.* into v_job;
  if not found then raise exception 'cleanup claim expired or is no longer valid' using errcode = '40001'; end if;

  if v_job.verification_kind = 'student' then
    update public.student_verifications set document_path = null,
      retention_delete_at = null,
      status = case when status = 'pending_review' then 'expired'::public.verification_status else status end,
      updated_at = statement_timestamp()
    where user_id = v_job.subject_id and document_path = v_job.object_path;
    get diagnostics v_metadata_cleared = row_count;
  else
    update public.organiser_verifications set document_path = null,
      retention_delete_at = null,
      status = case when status = 'pending_review' then 'expired'::public.verification_status else status end,
      updated_at = statement_timestamp()
    where organisation_id = v_job.subject_id and document_path = v_job.object_path;
    get diagnostics v_metadata_cleared = row_count;
  end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (null,
    case when v_metadata_cleared > 0 then 'verification.document_deleted' else 'verification.orphan_upload_deleted' end,
    case when v_job.verification_kind = 'student' then 'student_verifications' else 'organiser_verifications' end,
    v_job.subject_id,
    pg_catalog.jsonb_build_object('attempt', v_job.attempt_count + 1));
end;
$$;
revoke all on function public.complete_verification_document_cleanup(uuid, uuid) from public, anon, authenticated;
grant execute on function public.complete_verification_document_cleanup(uuid, uuid) to service_role;

create or replace function public.fail_verification_document_cleanup(p_job_id uuid, p_claim_token uuid, p_error_code text)
returns integer language plpgsql security definer set search_path = ''
as $$ declare v_job private.verification_document_cleanup%rowtype; v_delay_seconds integer;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted maintenance service required' using errcode = '42501'; end if;
  if p_error_code not in ('storage_api_unavailable','storage_delete_failed','storage_confirmation_failed') then raise exception 'invalid cleanup error category'; end if;
  update private.verification_document_cleanup q set status = 'retry', attempt_count = q.attempt_count + 1,
    run_after = statement_timestamp() + pg_catalog.make_interval(secs => least(86400, pg_catalog.power(2::numeric, least(q.attempt_count + 1, 16))::integer)),
    lease_token = null, lease_expires_at = null, last_error_code = p_error_code, updated_at = statement_timestamp()
  where q.id = p_job_id and q.status = 'processing' and q.lease_token = p_claim_token
    and q.lease_expires_at > statement_timestamp()
  returning q.* into v_job;
  if not found then raise exception 'cleanup claim expired or is no longer valid' using errcode = '40001'; end if;
  v_delay_seconds := least(86400, pg_catalog.power(2::numeric, least(v_job.attempt_count, 16))::integer);
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (null, 'verification.document_cleanup_retry',
    case when v_job.verification_kind = 'student' then 'student_verifications' else 'organiser_verifications' end,
    v_job.subject_id, pg_catalog.jsonb_build_object('attempt', v_job.attempt_count, 'error_code', p_error_code, 'retry_seconds', v_delay_seconds));
  return v_job.attempt_count;
end;
$$;
revoke all on function public.fail_verification_document_cleanup(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.fail_verification_document_cleanup(uuid, uuid, text) to service_role;

-- Revoke execution from default PUBLIC, including future role inheritance paths.
revoke all on function public.reserve_student_verification_upload(uuid, uuid, text) from public;
revoke all on function public.record_student_verification_upload(uuid, uuid, text) from public;
revoke all on function public.release_student_verification_upload(uuid, uuid, boolean) from public;
revoke all on function public.reserve_organisation_verification_upload(uuid, uuid, uuid, text) from public;
revoke all on function public.record_organisation_verification_upload(uuid, uuid, uuid, text) from public;
revoke all on function public.release_organisation_verification_upload(uuid, uuid, boolean) from public;
drop function public.reserve_student_verification_upload(uuid, uuid);
drop function public.reserve_organisation_verification_upload(uuid, uuid, uuid);

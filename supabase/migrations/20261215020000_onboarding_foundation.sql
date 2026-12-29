-- Phase 3B: trusted onboarding writes, missing-college requests and organiser applications.
-- Student claims remain separate from reviewer-approved academic snapshots.

alter table public.student_profiles
  add column adult_pilot_attested_at timestamptz,
  add column adult_pilot_policy_version text,
  add column academic_reverification_required_at timestamptz,
  add constraint student_profiles_adult_attestation_pair check (
    (adult_pilot_attested_at is null) = (adult_pilot_policy_version is null)
  ),
  add constraint student_profiles_adult_policy_version check (
    adult_pilot_policy_version is null or adult_pilot_policy_version = 'adult-only-pilot-v1'
  );

alter table public.organiser_verifications
  add column organisation_type text,
  add column official_email text,
  add column affiliated_college_id uuid references public.colleges(id) on delete set null,
  add column representative_name text,
  add constraint organiser_verification_organisation_type check (
    organisation_type is null or organisation_type in ('college', 'student_club', 'nonprofit', 'company', 'other')
  ),
  add constraint organiser_verification_official_email check (
    official_email is null or (char_length(official_email) between 3 and 254 and official_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
  ),
  add constraint organiser_verification_representative_name check (
    representative_name is null or char_length(representative_name) between 2 and 100
  );

create table public.college_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  proposed_name text not null check (char_length(proposed_name) between 3 and 200),
  state text not null check (char_length(state) between 2 and 100),
  city text not null check (char_length(city) between 2 and 100),
  website_url text check (website_url is null or website_url ~ '^https://[^[:space:]]+$'),
  status text not null default 'pending_review' check (status in ('pending_review', 'accepted', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'pending_review') = (reviewed_at is null))
);
create index college_requests_review_idx on public.college_requests(status, created_at) where status = 'pending_review';
create index college_requests_requester_idx on public.college_requests(requester_id, created_at desc);
alter table public.college_requests enable row level security;
grant select on public.college_requests to authenticated;
create policy college_requests_self_or_review_read on public.college_requests for select to authenticated
  using (requester_id = (select auth.uid()) or private.can_review());
grant select (rejection_reason_code) on public.student_verifications to authenticated;
grant select (rejection_reason_code) on public.organiser_verifications to authenticated;

-- Store no date of birth. This is a provisional adult-only pilot acknowledgement,
-- versioned so product/legal policy can be revisited before any public launch.
create or replace function private.is_verified_student()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.student_verifications v
  join public.student_profiles sp on sp.user_id = v.user_id
  where v.user_id = (select auth.uid()) and v.status = 'approved'
    and v.expires_at is not null and v.expires_at > statement_timestamp()
    and sp.adult_pilot_attested_at is not null
    and sp.adult_pilot_policy_version = 'adult-only-pilot-v1'
    and sp.academic_reverification_required_at is null
); $$;
revoke all on function private.is_verified_student() from public, anon;
grant execute on function private.is_verified_student() to authenticated;

-- RLS also allows users to manage their own opportunity submissions. Keep the
-- discovery view independently gated so that self-owned rows never become a feed bypass.
create or replace view public.active_opportunities with (security_invoker = true) as
select o.* from public.opportunities o
where private.is_verified_student()
  and o.status = 'published'
  and o.registration_deadline > statement_timestamp()
  and (o.ends_at is null or o.ends_at > statement_timestamp())
  and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id))
       or (o.organisation_id is null and o.source_url is not null));

create or replace function private.guard_organiser_verification()
returns trigger language plpgsql set search_path = ''
as $$ begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    if new.status = 'not_submitted' and new.document_path is null and new.submitted_at is null
       and new.reviewed_at is null and new.reviewed_by is null and new.expires_at is null
       and current_user not in ('anon', 'authenticated')
       and private.is_organisation_member(new.organisation_id, array['owner','admin']::public.organisation_permission[]) then
      return new;
    end if;
    if new.status <> 'pending_review' or new.reviewed_at is not null or new.reviewed_by is not null or new.expires_at is not null
       or not private.is_organisation_member(new.organisation_id, array['owner','admin']::public.organisation_permission[]) then
      raise exception 'only organisation owners or admins may submit pending verification';
    end if;
    new.submitted_at := statement_timestamp();
    new.retention_delete_at := statement_timestamp() + interval '30 days';
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if private.can_review() and ((old.status = 'pending_review' and new.status in ('approved','rejected')) or (old.status = 'approved' and new.status = 'revoked')) then
      return new;
    end if;
    if new.organisation_id <> old.organisation_id
       or new.reviewed_at is distinct from old.reviewed_at or new.reviewed_by is distinct from old.reviewed_by
       or new.expires_at is distinct from old.expires_at or new.rejection_reason_code is distinct from old.rejection_reason_code
       then
      raise exception 'verification decisions and expiry are reviewer-managed';
    end if;
    if old.status in ('not_submitted','rejected','expired') and new.status = 'pending_review'
       and new.document_path is not null and new.document_path like old.organisation_id::text || '/%'
       and private.is_organisation_member(old.organisation_id, array['owner','admin']::public.organisation_permission[]) then
      new.submitted_at := statement_timestamp();
      new.retention_delete_at := statement_timestamp() + interval '30 days';
    elsif old.status = 'pending_review' and new.status = old.status
       and new.document_path is not null and new.document_path like old.organisation_id::text || '/%'
       and private.is_organisation_member(old.organisation_id, array['owner','admin']::public.organisation_permission[]) then
      null;
    else
      raise exception 'only a new or pending verification can be submitted';
    end if;
    new.submitted_at := coalesce(new.submitted_at, old.submitted_at);
    new.retention_delete_at := coalesce(new.retention_delete_at, old.retention_delete_at);
    new.updated_at := statement_timestamp();
    return new;
  end if;
  raise exception 'verification rows cannot be deleted by application users';
end; $$;

-- Student academic data and interests are writable only through this validated RPC.
revoke insert (user_id, college_id, branch_id, academic_year, graduation_year) on public.student_profiles from authenticated;
revoke update (college_id, branch_id, academic_year, graduation_year) on public.student_profiles from authenticated;
drop policy student_profile_self_write on public.student_profiles;
revoke insert (user_id, interest_id) on public.student_interests from authenticated;
revoke delete on public.student_interests from authenticated;

create or replace function public.save_student_onboarding(
  p_display_name text,
  p_college_id uuid,
  p_branch_id uuid,
  p_academic_year smallint,
  p_graduation_year smallint,
  p_interest_ids uuid[],
  p_adult_pilot_attested boolean
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_existing public.student_profiles%rowtype;
  v_profile_exists boolean;
  v_verification_status public.verification_status;
  v_active_approval boolean := false;
  v_academic_change boolean := false;
  v_interests uuid[] := coalesce(p_interest_ids, array[]::uuid[]);
begin
  if v_user_id is null or not private.has_role('student') then
    raise exception 'student account required' using errcode = '42501';
  end if;
  if p_display_name is null or char_length(btrim(p_display_name)) not between 2 and 100
     or p_college_id is null or p_branch_id is null
     or p_academic_year is null or p_academic_year not between 1 and 8
     or p_graduation_year is null
     or p_graduation_year < extract(year from statement_timestamp())::integer
     or p_graduation_year > extract(year from statement_timestamp())::integer + 8
     or p_adult_pilot_attested is distinct from true
     or cardinality(v_interests) > 12
     or array_position(v_interests, null) is not null
     or cardinality(v_interests) <> (select count(distinct i) from unnest(v_interests) as i) then
    raise exception 'onboarding details are invalid';
  end if;
  if not exists (
    select 1 from public.academic_branches b join public.colleges c on c.id = b.college_id
    where b.id = p_branch_id and b.college_id = p_college_id and c.is_active
  ) then
    raise exception 'select an active college and a branch belonging to it';
  end if;
  if cardinality(v_interests) > 0 and (
    select count(*) from public.interests i where i.id = any(v_interests) and i.is_active
  ) <> cardinality(v_interests) then
    raise exception 'one or more interests are unavailable';
  end if;

  insert into public.profiles(user_id, display_name)
  values (v_user_id, btrim(p_display_name))
  on conflict (user_id) do update set display_name = excluded.display_name;

  select * into v_existing from public.student_profiles where user_id = v_user_id for update;
  v_profile_exists := found;
  select status into v_verification_status from public.student_verifications where user_id = v_user_id for update;
  v_active_approval := v_verification_status = 'approved' and exists (
    select 1 from public.student_verifications v where v.user_id = v_user_id
      and v.status = 'approved' and v.expires_at > statement_timestamp()
  );

  if v_profile_exists then
    v_academic_change := v_existing.college_id is distinct from p_college_id
      or v_existing.branch_id is distinct from p_branch_id
      or v_existing.academic_year is distinct from p_academic_year
      or v_existing.graduation_year is distinct from p_graduation_year;
    update public.student_profiles set
      college_id = p_college_id,
      branch_id = p_branch_id,
      academic_year = p_academic_year,
      graduation_year = p_graduation_year,
      adult_pilot_attested_at = coalesce(adult_pilot_attested_at, statement_timestamp()),
      adult_pilot_policy_version = 'adult-only-pilot-v1',
      academic_reverification_required_at = case
        when v_active_approval and v_academic_change then coalesce(academic_reverification_required_at, statement_timestamp())
        else academic_reverification_required_at
      end,
      updated_at = statement_timestamp()
    where user_id = v_user_id;
    if v_active_approval and v_academic_change then
      insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
      values (v_user_id, 'student.academic_reverification_required', 'student_profile', v_user_id, '{"source":"student_onboarding"}'::jsonb);
    end if;
  else
    insert into public.student_profiles(
      user_id, college_id, branch_id, academic_year, graduation_year,
      adult_pilot_attested_at, adult_pilot_policy_version
    ) values (
      v_user_id, p_college_id, p_branch_id, p_academic_year, p_graduation_year,
      statement_timestamp(), 'adult-only-pilot-v1'
    );
  end if;

  delete from public.student_interests where user_id = v_user_id;
  insert into public.student_interests(user_id, interest_id)
  select v_user_id, i from unnest(v_interests) as i;
end;
$$;
revoke all on function public.save_student_onboarding(text, uuid, uuid, smallint, smallint, uuid[], boolean) from public, anon;
grant execute on function public.save_student_onboarding(text, uuid, uuid, smallint, smallint, uuid[], boolean) to authenticated;

create or replace function public.submit_college_request(
  p_name text, p_state text, p_city text, p_website_url text default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_request_id uuid;
begin
  if v_user_id is null or not private.has_role('student') then
    raise exception 'student account required' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text, 0));
  if p_name is null or char_length(btrim(p_name)) not between 3 and 200
     or p_state is null or char_length(btrim(p_state)) not between 2 and 100
     or p_city is null or char_length(btrim(p_city)) not between 2 and 100
     or (p_website_url is not null and p_website_url !~ '^https://[^[:space:]]+$') then
    raise exception 'college request details are invalid';
  end if;
  if exists (select 1 from public.college_requests r where r.requester_id = v_user_id
      and r.created_at > statement_timestamp() - interval '24 hours') then
    raise exception 'a college request was already submitted recently';
  end if;
  insert into public.college_requests(requester_id, proposed_name, state, city, website_url)
  values (v_user_id, btrim(p_name), btrim(p_state), btrim(p_city), nullif(btrim(p_website_url), ''))
  returning id into v_request_id;
  return v_request_id;
end;
$$;
revoke all on function public.submit_college_request(text, text, text, text) from public, anon;
grant execute on function public.submit_college_request(text, text, text, text) to authenticated;

-- Contact and affiliation data are visible to organisation owners/admins and reviewers only.
grant select (organisation_id, organisation_type, official_email, affiliated_college_id, representative_name)
  on public.organiser_verifications to authenticated;
revoke insert (name, website_url, country_code, created_by) on public.organisations from authenticated;
revoke insert (organisation_id, status, document_path), update (status, document_path)
  on public.organiser_verifications from authenticated;

create or replace function public.create_organisation_application(
  p_name text,
  p_organisation_type text,
  p_official_email text,
  p_website_url text,
  p_representative_name text,
  p_affiliated_college_id uuid default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_organisation_id uuid;
begin
  if v_user_id is null or not private.has_role('student') then
    raise exception 'student account required' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text, 1));
  if p_name is null or char_length(btrim(p_name)) not between 2 and 200
     or p_organisation_type is null or p_organisation_type not in ('college', 'student_club', 'nonprofit', 'company', 'other')
     or p_official_email is null or char_length(btrim(p_official_email)) not between 3 and 254
     or btrim(p_official_email) !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or (p_website_url is not null and p_website_url !~ '^https://[^[:space:]]+$')
     or p_representative_name is null or char_length(btrim(p_representative_name)) not between 2 and 100 then
    raise exception 'organisation application details are invalid';
  end if;
  if p_affiliated_college_id is not null and not exists (
    select 1 from public.colleges c where c.id = p_affiliated_college_id and c.is_active
  ) then
    raise exception 'select an active affiliated college';
  end if;
  if exists (
    select 1 from public.organisations o where o.created_by = v_user_id
      and o.created_at > statement_timestamp() - interval '24 hours'
  ) then
    raise exception 'an organisation application was already submitted recently';
  end if;

  insert into public.organisations(name, website_url, country_code, created_by)
  values (btrim(p_name), nullif(btrim(p_website_url), ''), 'IN', v_user_id)
  returning id into v_organisation_id;

  insert into public.organiser_verifications(
    organisation_id, status, organisation_type, official_email, affiliated_college_id, representative_name
  ) values (
    v_organisation_id, 'not_submitted', p_organisation_type,
    lower(btrim(p_official_email)), p_affiliated_college_id, btrim(p_representative_name)
  );
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_user_id, 'organisation.application_created', 'organisation', v_organisation_id, '{}'::jsonb);
  return v_organisation_id;
end;
$$;
revoke all on function public.create_organisation_application(text, text, text, text, text, uuid) from public, anon;
grant execute on function public.create_organisation_application(text, text, text, text, text, uuid) to authenticated;

-- Approval copies only reviewed claims and clears the internal re-verification gate.
create or replace function public.review_student_verification(
  p_user_id uuid, p_decision public.verification_status, p_expires_at timestamptz default null, p_reason_code text default null
)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_status public.verification_status;
begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode = '42501'; end if;
  if p_decision not in ('approved','rejected') or (p_decision = 'approved' and (p_expires_at is null or p_expires_at <= statement_timestamp())) then
    raise exception 'review decision or expiry is invalid';
  end if;
  select status into v_status from public.student_verifications where user_id = p_user_id for update;
  if not found or v_status <> 'pending_review' then raise exception 'verification is not pending review'; end if;
  if p_decision = 'approved' then
    update public.student_profiles set
      verified_college_id = college_id,
      verified_branch_id = branch_id,
      verified_academic_year = academic_year,
      verified_graduation_year = graduation_year,
      academic_reverification_required_at = null,
      updated_at = statement_timestamp()
    where user_id = p_user_id and college_id is not null
      and adult_pilot_attested_at is not null and adult_pilot_policy_version = 'adult-only-pilot-v1';
    if not found then raise exception 'student onboarding and adult pilot acknowledgement are required before approval'; end if;
  end if;
  update public.student_verifications set status = p_decision, reviewed_at = statement_timestamp(), reviewed_by = (select auth.uid()),
    expires_at = case when p_decision = 'approved' then p_expires_at else null end,
    rejection_reason_code = case when p_decision = 'rejected' then p_reason_code else null end,
    retention_delete_at = statement_timestamp() + interval '7 days', updated_at = statement_timestamp()
  where user_id = p_user_id;
end; $$;
revoke all on function public.review_student_verification(uuid, public.verification_status, timestamptz, text) from public, anon;
grant execute on function public.review_student_verification(uuid, public.verification_status, timestamptz, text) to authenticated;

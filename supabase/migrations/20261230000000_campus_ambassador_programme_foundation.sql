-- Phase 9D.1: Campus Ambassador programme, application and scoped membership foundation.
-- Production application intake intentionally remains disabled. Enabling the private
-- feature flag requires a separately approved deployment-owner operation.

create table private.campus_ambassador_feature_flags (
  singleton boolean primary key default true check (singleton),
  applications_enabled boolean not null default false,
  updated_at timestamptz not null default statement_timestamp(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into private.campus_ambassador_feature_flags(singleton, applications_enabled)
values (true, false) on conflict (singleton) do nothing;

create table private.campus_ambassador_programmes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  name text not null check (char_length(btrim(name)) between 3 and 160),
  description text not null check (char_length(btrim(description)) between 20 and 8000),
  eligibility_description text not null default '' check (char_length(eligibility_description) <= 4000),
  lifecycle_status text not null default 'draft'
    check (lifecycle_status in ('draft','scheduled','open','closed','active','completed','archived')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp()
);
create index campus_ambassador_programmes_status_idx
  on private.campus_ambassador_programmes(lifecycle_status, updated_at desc, id);

create table private.campus_ambassador_cohorts (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references private.campus_ambassador_programmes(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 160),
  description text not null default '' check (char_length(description) <= 4000),
  application_opens_at timestamptz not null,
  application_closes_at timestamptz not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity integer check (capacity is null or capacity between 1 and 100000),
  lifecycle_status text not null default 'draft'
    check (lifecycle_status in ('draft','scheduled','open','closed','active','completed','archived')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  check (application_opens_at < application_closes_at),
  check (starts_at < ends_at)
);
create index campus_ambassador_cohorts_queue_idx
  on private.campus_ambassador_cohorts(programme_id, lifecycle_status, application_opens_at, id);

create table private.campus_ambassador_policies (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references private.campus_ambassador_programmes(id) on delete restrict,
  policy_type text not null check (policy_type in ('terms','conduct')),
  version integer not null check (version > 0),
  title text not null check (char_length(btrim(title)) between 3 and 160),
  body text not null check (char_length(btrim(body)) between 20 and 50000),
  published_at timestamptz not null default statement_timestamp(),
  created_by uuid not null references auth.users(id) on delete restrict,
  unique (programme_id, policy_type, version)
);
create index campus_ambassador_policies_latest_idx
  on private.campus_ambassador_policies(programme_id, policy_type, version desc);

create table private.campus_ambassador_cohort_campuses (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references private.campus_ambassador_cohorts(id) on delete restrict,
  college_id uuid not null references public.colleges(id) on delete restrict,
  capacity integer not null check (capacity between 1 and 10000),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  unique (cohort_id, college_id)
);
create index campus_ambassador_campuses_college_idx
  on private.campus_ambassador_cohort_campuses(college_id, cohort_id);

create table private.campus_ambassador_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_user_id uuid not null references auth.users(id) on delete restrict,
  cohort_id uuid not null references private.campus_ambassador_cohorts(id) on delete restrict,
  verified_college_id uuid not null references public.colleges(id) on delete restrict,
  motivation text not null default '' check (char_length(motivation) <= 5000),
  leadership_experience text not null default '' check (char_length(leadership_experience) <= 5000),
  campus_outreach_proposal text not null default '' check (char_length(campus_outreach_proposal) <= 5000),
  accepted_terms_policy_id uuid references private.campus_ambassador_policies(id) on delete restrict,
  accepted_conduct_policy_id uuid references private.campus_ambassador_policies(id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft','submitted','shortlisted','changes_requested','selected','waitlisted','rejected','withdrawn')),
  submitted_at timestamptz,
  withdrawn_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  unique (applicant_user_id, cohort_id),
  check ((status = 'draft' and submitted_at is null and withdrawn_at is null)
      or (status = 'withdrawn' and submitted_at is not null and withdrawn_at is not null)
      or (status <> 'draft' and status <> 'withdrawn' and submitted_at is not null and withdrawn_at is null)),
  check ((accepted_terms_policy_id is null) = (accepted_conduct_policy_id is null))
);
create index campus_ambassador_applications_queue_idx
  on private.campus_ambassador_applications(status, updated_at desc, id);
create index campus_ambassador_applications_applicant_idx
  on private.campus_ambassador_applications(applicant_user_id, created_at desc, id);
create index campus_ambassador_applications_cohort_campus_idx
  on private.campus_ambassador_applications(cohort_id, verified_college_id, status);

create table private.campus_ambassador_application_history (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references private.campus_ambassador_applications(id) on delete restrict,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  actor_kind text not null check (actor_kind in ('applicant','administrator')),
  previous_status text check (previous_status is null or previous_status in ('draft','submitted','shortlisted','changes_requested','selected','waitlisted','rejected','withdrawn')),
  new_status text not null check (new_status in ('draft','submitted','shortlisted','changes_requested','selected','waitlisted','rejected','withdrawn')),
  applicant_feedback text check (applicant_feedback is null or char_length(btrim(applicant_feedback)) between 8 and 2000),
  internal_note text check (internal_note is null or char_length(btrim(internal_note)) between 8 and 4000),
  created_at timestamptz not null default statement_timestamp()
);
create index campus_ambassador_application_history_idx
  on private.campus_ambassador_application_history(application_id, created_at desc, id);

create table private.campus_ambassador_memberships (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references private.campus_ambassador_applications(id) on delete restrict,
  applicant_user_id uuid not null references auth.users(id) on delete restrict,
  cohort_id uuid not null references private.campus_ambassador_cohorts(id) on delete restrict,
  college_id uuid not null references public.colleges(id) on delete restrict,
  status text not null default 'training_pending'
    check (status in ('training_pending','active','suspended','withdrawn','expired','revoked')),
  training_completed_at timestamptz,
  scoped_permissions text[] not null default array[]::text[],
  status_reason text check (status_reason is null or char_length(btrim(status_reason)) between 8 and 1000),
  status_changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  unique (applicant_user_id, cohort_id),
  check (scoped_permissions <@ array['campus_outreach','campaign_reporting','approved_resource_access']::text[]),
  check (status <> 'active' or training_completed_at is not null)
);
create index campus_ambassador_memberships_user_idx
  on private.campus_ambassador_memberships(applicant_user_id, status, updated_at desc);
create index campus_ambassador_memberships_capacity_idx
  on private.campus_ambassador_memberships(cohort_id, college_id, status)
  where status in ('training_pending','active','suspended');

alter table private.campus_ambassador_feature_flags enable row level security;
alter table private.campus_ambassador_programmes enable row level security;
alter table private.campus_ambassador_cohorts enable row level security;
alter table private.campus_ambassador_policies enable row level security;
alter table private.campus_ambassador_cohort_campuses enable row level security;
alter table private.campus_ambassador_applications enable row level security;
alter table private.campus_ambassador_application_history enable row level security;
alter table private.campus_ambassador_memberships enable row level security;
revoke all on private.campus_ambassador_feature_flags, private.campus_ambassador_programmes,
  private.campus_ambassador_cohorts, private.campus_ambassador_policies,
  private.campus_ambassador_cohort_campuses, private.campus_ambassador_applications,
  private.campus_ambassador_application_history, private.campus_ambassador_memberships
from public, anon, authenticated, service_role;

comment on table private.campus_ambassador_feature_flags is
  'Private server-enforced intake switch. Applications remain disabled until a separately approved owner operation changes the flag.';
comment on table private.campus_ambassador_policies is
  'Versioned terms and conduct text. Rows are immutable; applications retain the exact accepted versions.';
comment on table private.campus_ambassador_applications is
  'Private student applications. Campus is copied only from reviewer-approved student affiliation at write time.';
comment on table private.campus_ambassador_memberships is
  'Scoped programme membership. This table never adds a global app_role or grants platform privileges.';

create or replace function private.campus_ambassador_applications_enabled()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce((select f.applications_enabled from private.campus_ambassador_feature_flags f where f.singleton), false);
$$;
revoke all on function private.campus_ambassador_applications_enabled() from public, anon, authenticated, service_role;

create or replace function private.campus_ambassador_student_eligible(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_user_id is not null
    and exists (select 1 from auth.users u where u.id = p_user_id and u.email_confirmed_at is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= statement_timestamp()))
    and exists (select 1 from public.user_roles r where r.user_id = p_user_id and r.role = 'student')
    and exists (select 1 from public.student_verifications v
      where v.user_id = p_user_id and v.status = 'approved'
        and v.expires_at is not null and v.expires_at > statement_timestamp())
    and exists (select 1 from public.student_profiles sp join public.colleges c on c.id = sp.verified_college_id
      where sp.user_id = p_user_id and c.is_active
        and sp.verified_academic_year is not null and sp.verified_graduation_year is not null
        and sp.adult_pilot_attested_at is not null
        and sp.adult_pilot_policy_version = 'adult-only-pilot-v1'
        and sp.academic_reverification_required_at is null)
    and not private.user_has_active_restriction(p_user_id, 'account_access')
    and not private.user_has_active_restriction(p_user_id, 'student_access');
$$;
revoke all on function private.campus_ambassador_student_eligible(uuid) from public, anon, authenticated, service_role;

create or replace function private.is_active_campus_ambassador(p_user_id uuid, p_cohort_id uuid default null)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.campus_ambassador_memberships m
    join private.campus_ambassador_cohorts c on c.id = m.cohort_id
    join private.campus_ambassador_programmes p on p.id = c.programme_id
    join public.student_profiles sp on sp.user_id = m.applicant_user_id
    where m.applicant_user_id = p_user_id
      and (p_cohort_id is null or m.cohort_id = p_cohort_id)
      and m.status = 'active' and m.training_completed_at is not null
      and p.lifecycle_status = 'active' and c.lifecycle_status = 'active'
      and c.starts_at <= statement_timestamp() and c.ends_at > statement_timestamp()
      and sp.verified_college_id = m.college_id
  ) and private.campus_ambassador_student_eligible(p_user_id);
$$;
revoke all on function private.is_active_campus_ambassador(uuid, uuid) from public, anon, authenticated, service_role;

create or replace function private.reject_campus_ambassador_policy_mutation()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin raise exception 'published ambassador policies are immutable; publish a new version' using errcode = '55000'; end; $$;
revoke all on function private.reject_campus_ambassador_policy_mutation() from public, anon, authenticated, service_role;
create trigger campus_ambassador_policies_immutable
before update or delete on private.campus_ambassador_policies
for each row execute function private.reject_campus_ambassador_policy_mutation();

create or replace function public.campus_ambassador_public_programmes()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select case when private.campus_ambassador_applications_enabled() then coalesce((
    select jsonb_agg(jsonb_build_object(
      'programme_id', p.id, 'slug', p.slug, 'name', p.name, 'description', p.description,
      'eligibility_description', p.eligibility_description,
      'cohorts', coalesce((
        select jsonb_agg(jsonb_build_object(
          'cohort_id', c.id, 'name', c.name, 'description', c.description,
          'application_opens_at', c.application_opens_at, 'application_closes_at', c.application_closes_at,
          'starts_at', c.starts_at, 'ends_at', c.ends_at,
          'terms', (select jsonb_build_object('id', pol.id, 'version', pol.version, 'title', pol.title, 'body', pol.body)
            from private.campus_ambassador_policies pol where pol.programme_id = p.id and pol.policy_type = 'terms'
            order by pol.version desc limit 1),
          'conduct', (select jsonb_build_object('id', pol.id, 'version', pol.version, 'title', pol.title, 'body', pol.body)
            from private.campus_ambassador_policies pol where pol.programme_id = p.id and pol.policy_type = 'conduct'
            order by pol.version desc limit 1)
        ) order by c.application_opens_at)
        from private.campus_ambassador_cohorts c
        where c.programme_id = p.id and c.lifecycle_status = 'open'
          and c.application_opens_at <= statement_timestamp() and c.application_closes_at > statement_timestamp()
          and exists (select 1 from private.campus_ambassador_cohort_campuses cc where cc.cohort_id = c.id)
          and exists (select 1 from private.campus_ambassador_policies t where t.programme_id = p.id and t.policy_type = 'terms')
          and exists (select 1 from private.campus_ambassador_policies t where t.programme_id = p.id and t.policy_type = 'conduct')
      ), '[]'::jsonb)
    ) order by p.name)
    from private.campus_ambassador_programmes p
    where p.lifecycle_status = 'open'
      and exists (select 1 from private.campus_ambassador_cohorts c where c.programme_id = p.id and c.lifecycle_status = 'open'
        and c.application_opens_at <= statement_timestamp() and c.application_closes_at > statement_timestamp())
  ), '[]'::jsonb) else '[]'::jsonb end;
$$;
revoke all on function public.campus_ambassador_public_programmes() from public;
grant execute on function public.campus_ambassador_public_programmes() to anon, authenticated;

create or replace function public.my_campus_ambassador_applications()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'authentication required' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'application_id', a.id, 'cohort_id', a.cohort_id, 'cohort_name', c.name,
      'programme_id', p.id, 'programme_name', p.name, 'college_name', co.name,
      'motivation', a.motivation, 'leadership_experience', a.leadership_experience,
      'campus_outreach_proposal', a.campus_outreach_proposal, 'status', a.status,
      'submitted_at', a.submitted_at, 'updated_at', a.updated_at,
      'latest_feedback', (select h.applicant_feedback from private.campus_ambassador_application_history h
        where h.application_id = a.id and h.actor_kind = 'administrator' and h.applicant_feedback is not null
        order by h.created_at desc, h.id desc limit 1)
    ) order by a.updated_at desc, a.id)
    from private.campus_ambassador_applications a
    join private.campus_ambassador_cohorts c on c.id = a.cohort_id
    join private.campus_ambassador_programmes p on p.id = c.programme_id
    join public.colleges co on co.id = a.verified_college_id
    where a.applicant_user_id = v_user), '[]'::jsonb);
end; $$;
revoke all on function public.my_campus_ambassador_applications() from public, anon;
grant execute on function public.my_campus_ambassador_applications() to authenticated;

create or replace function public.save_campus_ambassador_application_draft(
  p_cohort_id uuid, p_motivation text, p_leadership_experience text,
  p_campus_outreach_proposal text, p_application_id uuid default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_college uuid; v_app private.campus_ambassador_applications%rowtype; v_now timestamptz := statement_timestamp();
begin
  if v_user is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(v_user)
     or private.user_has_active_restriction(v_user, 'account_access')
     or not private.campus_ambassador_applications_enabled() then
    raise exception 'eligible student and open programme required' using errcode = '42501';
  end if;
  if char_length(coalesce(p_motivation, '')) > 5000 or char_length(coalesce(p_leadership_experience, '')) > 5000
     or char_length(coalesce(p_campus_outreach_proposal, '')) > 5000 then
    raise exception 'application answer exceeds the allowed length' using errcode = '22023';
  end if;
  select sp.verified_college_id into v_college from public.student_profiles sp where sp.user_id = v_user;
  if v_college is null then raise exception 'reviewed institution is required' using errcode = '42501'; end if;
  if not exists(select 1 from private.campus_ambassador_cohorts c
      join private.campus_ambassador_programmes p on p.id = c.programme_id
      join private.campus_ambassador_cohort_campuses cc on cc.cohort_id = c.id and cc.college_id = v_college
      where c.id = p_cohort_id and c.lifecycle_status = 'open' and p.lifecycle_status = 'open'
        and c.application_opens_at <= v_now and c.application_closes_at > v_now) then
    raise exception 'applications are not open for this verified campus' using errcode = '55000';
  end if;
  if p_application_id is null then
    insert into private.campus_ambassador_applications(
      applicant_user_id, cohort_id, verified_college_id, motivation, leadership_experience, campus_outreach_proposal)
    values(v_user, p_cohort_id, v_college, coalesce(p_motivation,''), coalesce(p_leadership_experience,''), coalesce(p_campus_outreach_proposal,''))
    returning id into v_app.id;
  else
    select * into v_app from private.campus_ambassador_applications a
      where a.id = p_application_id and a.applicant_user_id = v_user for update;
    if not found or v_app.cohort_id <> p_cohort_id or v_app.status not in ('draft','changes_requested') then
      raise exception 'application cannot be edited' using errcode = '42501';
    end if;
    update private.campus_ambassador_applications set verified_college_id = v_college,
      motivation = coalesce(p_motivation,''), leadership_experience = coalesce(p_leadership_experience,''),
      campus_outreach_proposal = coalesce(p_campus_outreach_proposal,''), updated_at = v_now
      where id = p_application_id;
    v_app.id := p_application_id;
  end if;
  insert into private.campus_ambassador_application_history(application_id, actor_user_id, actor_kind,
    previous_status, new_status)
  values(v_app.id, v_user, 'applicant', v_app.status, coalesce(v_app.status, 'draft'));
  return v_app.id;
exception when unique_violation then
  raise exception 'an application already exists for this cohort' using errcode = '23505';
end; $$;
revoke all on function public.save_campus_ambassador_application_draft(uuid,text,text,text,uuid) from public, anon;
grant execute on function public.save_campus_ambassador_application_draft(uuid,text,text,text,uuid) to authenticated;

create or replace function public.submit_campus_ambassador_application(
  p_application_id uuid, p_terms_policy_id uuid, p_conduct_policy_id uuid,
  p_accepted_terms boolean, p_accepted_conduct boolean
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_app private.campus_ambassador_applications%rowtype; v_cohort private.campus_ambassador_cohorts%rowtype;
        v_now timestamptz := statement_timestamp(); v_source text;
begin
  if v_user is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(v_user)
     or not private.campus_ambassador_applications_enabled() then
    raise exception 'eligible student and open programme required' using errcode = '42501';
  end if;
  select * into v_app from private.campus_ambassador_applications a
    where a.id = p_application_id and a.applicant_user_id = v_user for update;
  if not found or v_app.status not in ('draft','changes_requested')
       or not exists(select 1 from public.student_profiles sp where sp.user_id=v_user and sp.verified_college_id=v_app.verified_college_id) then
    raise exception 'application cannot be submitted' using errcode = '42501';
  end if;
  select * into v_cohort from private.campus_ambassador_cohorts c where c.id = v_app.cohort_id for update;
  if not found or v_cohort.lifecycle_status <> 'open'
     or not exists(select 1 from public.student_profiles sp where sp.user_id=v_user and sp.verified_college_id=v_app.verified_college_id)
     or v_cohort.application_opens_at > v_now or v_cohort.application_closes_at <= v_now
     or not exists(select 1 from private.campus_ambassador_programmes p where p.id = v_cohort.programme_id and p.lifecycle_status = 'open')
     or not exists(select 1 from private.campus_ambassador_cohort_campuses cc
       where cc.cohort_id = v_cohort.id and cc.college_id = v_app.verified_college_id) then
    raise exception 'applications are closed for this verified campus' using errcode = '55000';
  end if;
  if char_length(btrim(v_app.motivation)) < 50 or char_length(btrim(v_app.leadership_experience)) < 50
     or char_length(btrim(v_app.campus_outreach_proposal)) < 50 then
    raise exception 'complete all application questions before submission' using errcode = '23514';
  end if;
  if p_accepted_terms is distinct from true or p_accepted_conduct is distinct from true
     or p_terms_policy_id is null or p_conduct_policy_id is null
     or not exists(select 1 from private.campus_ambassador_policies t
       where t.id = p_terms_policy_id and t.programme_id = v_cohort.programme_id and t.policy_type = 'terms'
         and t.version = (select max(x.version) from private.campus_ambassador_policies x where x.programme_id = t.programme_id and x.policy_type = 'terms'))
     or not exists(select 1 from private.campus_ambassador_policies t
       where t.id = p_conduct_policy_id and t.programme_id = v_cohort.programme_id and t.policy_type = 'conduct'
         and t.version = (select max(x.version) from private.campus_ambassador_policies x where x.programme_id = t.programme_id and x.policy_type = 'conduct')) then
    raise exception 'current programme terms and conduct policies must be accepted' using errcode = '23514';
  end if;
  update private.campus_ambassador_applications set status = 'submitted', submitted_at = v_now,
    withdrawn_at = null, accepted_terms_policy_id = p_terms_policy_id,
    accepted_conduct_policy_id = p_conduct_policy_id, updated_at = v_now where id = v_app.id;
  insert into private.campus_ambassador_application_history(application_id, actor_user_id, actor_kind,
    previous_status, new_status)
  values(v_app.id, v_user, 'applicant', v_app.status, 'submitted');
  v_source := 'campus-ambassador:application:' || v_app.id::text || ':' || to_char(v_now at time zone 'UTC','YYYYMMDDHH24MISS.US');
  insert into public.notifications(user_id, kind, title, body, dedupe_key, target_path, source_event_key)
  values(v_user, 'submission_update', 'Campus Ambassador application received',
    'Your application was submitted. You can check its current status in your Zevunio account.',
    v_source, '/ambassadors/application', v_source)
  on conflict(source_event_key) where source_event_key is not null do nothing;
  return true;
end; $$;
revoke all on function public.submit_campus_ambassador_application(uuid,uuid,uuid,boolean,boolean) from public, anon;
grant execute on function public.submit_campus_ambassador_application(uuid,uuid,uuid,boolean,boolean) to authenticated;

create or replace function public.withdraw_campus_ambassador_application(p_application_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_app private.campus_ambassador_applications%rowtype; v_now timestamptz := statement_timestamp();
begin
  if v_user is null then raise exception 'authentication required' using errcode = '42501'; end if;
  select * into v_app from private.campus_ambassador_applications a
    where a.id = p_application_id and a.applicant_user_id = v_user for update;
  if not found or v_app.status not in ('submitted','shortlisted','changes_requested','waitlisted') then
    raise exception 'application cannot be withdrawn' using errcode = '42501';
  end if;
  update private.campus_ambassador_applications set status = 'withdrawn', withdrawn_at = v_now, updated_at = v_now where id = v_app.id;
  insert into private.campus_ambassador_application_history(application_id, actor_user_id, actor_kind,
    previous_status, new_status)
  values(v_app.id, v_user, 'applicant', v_app.status, 'withdrawn');
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values(v_user, 'campus_ambassador.application_withdrawn', 'campus_ambassador_application', v_app.id, '{}'::jsonb);
  return true;
end; $$;
revoke all on function public.withdraw_campus_ambassador_application(uuid) from public, anon;
grant execute on function public.withdraw_campus_ambassador_application(uuid) to authenticated;

create or replace function public.admin_campus_ambassador_configuration()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_role('administrator') then raise exception 'administrator access required' using errcode = '42501'; end if;
  return jsonb_build_object('applications_enabled', private.campus_ambassador_applications_enabled(),
    'enablement', 'disabled until a separately approved owner operation');
end; $$;
revoke all on function public.admin_campus_ambassador_configuration() from public, anon;
grant execute on function public.admin_campus_ambassador_configuration() to authenticated;

create or replace function public.admin_create_campus_ambassador_programme(
  p_slug text, p_name text, p_description text, p_eligibility_description text default ''
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_id uuid;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode = '42501'; end if;
  if char_length(coalesce(p_slug,'')) not between 3 and 80 or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
     or char_length(btrim(coalesce(p_name,''))) not between 3 and 160
     or char_length(btrim(coalesce(p_description,''))) not between 20 and 8000
     or char_length(coalesce(p_eligibility_description,'')) > 4000 then
    raise exception 'invalid programme details' using errcode = '22023';
  end if;
  insert into private.campus_ambassador_programmes(slug,name,description,eligibility_description,created_by,updated_by)
    values(p_slug,btrim(p_name),btrim(p_description),btrim(coalesce(p_eligibility_description,'')),v_actor,v_actor)
    returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.programme_created','campus_ambassador_programme',v_id,jsonb_build_object('status','draft'));
  return v_id;
end; $$;
revoke all on function public.admin_create_campus_ambassador_programme(text,text,text,text) from public, anon;
grant execute on function public.admin_create_campus_ambassador_programme(text,text,text,text) to authenticated;

create or replace function public.admin_create_campus_ambassador_cohort(
  p_programme_id uuid, p_name text, p_description text, p_application_opens_at timestamptz,
  p_application_closes_at timestamptz, p_starts_at timestamptz, p_ends_at timestamptz, p_capacity integer default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_id uuid;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 160 or char_length(coalesce(p_description,'')) > 4000
     or p_application_opens_at is null or p_application_closes_at is null or p_starts_at is null or p_ends_at is null
     or p_application_opens_at >= p_application_closes_at or p_starts_at >= p_ends_at
     or (p_capacity is not null and p_capacity not between 1 and 100000) then
    raise exception 'invalid cohort details' using errcode = '22023';
  end if;
  if not exists(select 1 from private.campus_ambassador_programmes p where p.id=p_programme_id and p.lifecycle_status in ('draft','scheduled')) then
    raise exception 'programme must be draft or scheduled' using errcode = '55000';
  end if;
  insert into private.campus_ambassador_cohorts(programme_id,name,description,application_opens_at,
    application_closes_at,starts_at,ends_at,capacity,created_by,updated_by)
  values(p_programme_id,btrim(p_name),btrim(coalesce(p_description,'')),p_application_opens_at,
    p_application_closes_at,p_starts_at,p_ends_at,p_capacity,v_actor,v_actor) returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.cohort_created','campus_ambassador_cohort',v_id,jsonb_build_object('programme_id',p_programme_id));
  return v_id;
end; $$;
revoke all on function public.admin_create_campus_ambassador_cohort(uuid,text,text,timestamptz,timestamptz,timestamptz,timestamptz,integer) from public, anon;
grant execute on function public.admin_create_campus_ambassador_cohort(uuid,text,text,timestamptz,timestamptz,timestamptz,timestamptz,integer) to authenticated;

create or replace function public.admin_add_campus_ambassador_campus(p_cohort_id uuid,p_college_id uuid,p_capacity integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_id uuid;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if p_capacity is null or p_capacity not between 1 and 10000 or not exists(select 1 from public.colleges c where c.id=p_college_id and c.is_active)
     or not exists(select 1 from private.campus_ambassador_cohorts c join private.campus_ambassador_programmes p on p.id=c.programme_id
       where c.id=p_cohort_id and c.lifecycle_status in ('draft','scheduled') and p.lifecycle_status in ('draft','scheduled')) then
    raise exception 'active canonical campus and editable cohort are required' using errcode='22023';
  end if;
  insert into private.campus_ambassador_cohort_campuses(cohort_id,college_id,capacity,created_by)
  values(p_cohort_id,p_college_id,p_capacity,v_actor)
  on conflict (cohort_id,college_id) do update set capacity=excluded.capacity
  returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.campus_capacity_set','campus_ambassador_cohort',p_cohort_id,
      jsonb_build_object('college_id',p_college_id,'capacity',p_capacity));
  return v_id;
end; $$;
revoke all on function public.admin_add_campus_ambassador_campus(uuid,uuid,integer) from public, anon;
grant execute on function public.admin_add_campus_ambassador_campus(uuid,uuid,integer) to authenticated;

create or replace function public.admin_add_campus_ambassador_policy(
  p_programme_id uuid, p_policy_type text, p_title text, p_body text
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_version integer; v_id uuid;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if p_policy_type is null or p_policy_type not in ('terms','conduct') or char_length(btrim(coalesce(p_title,''))) not between 3 and 160
     or char_length(btrim(coalesce(p_body,''))) not between 20 and 50000
     or not exists(select 1 from private.campus_ambassador_programmes p where p.id=p_programme_id and p.lifecycle_status in ('draft','scheduled')) then
    raise exception 'policy can be added only to a draft or scheduled programme' using errcode='22023';
  end if;
  perform 1 from private.campus_ambassador_programmes p where p.id=p_programme_id for update;
  select coalesce(max(p.version),0)+1 into v_version from private.campus_ambassador_policies p
    where p.programme_id = p_programme_id and p.policy_type = p_policy_type;
  insert into private.campus_ambassador_policies(programme_id,policy_type,version,title,body,created_by)
    values(p_programme_id,p_policy_type,v_version,btrim(p_title),btrim(p_body),v_actor) returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.policy_published','campus_ambassador_programme',p_programme_id,
      jsonb_build_object('policy_type',p_policy_type,'version',v_version));
  return v_id;
end; $$;
revoke all on function public.admin_add_campus_ambassador_policy(uuid,text,text,text) from public, anon;
grant execute on function public.admin_add_campus_ambassador_policy(uuid,text,text,text) to authenticated;

create or replace function public.admin_set_campus_ambassador_cohort_status(p_cohort_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_cohort private.campus_ambassador_cohorts%rowtype; v_program_status text;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if p_status is null or p_status not in ('scheduled','open','closed','active','completed','archived') then raise exception 'invalid cohort status' using errcode='22023'; end if;
  select * into v_cohort from private.campus_ambassador_cohorts c where c.id=p_cohort_id for update;
  if not found then raise exception 'cohort not found' using errcode='P0002'; end if;
  if not ((v_cohort.lifecycle_status='draft' and p_status='scheduled')
      or (v_cohort.lifecycle_status='scheduled' and p_status in ('open','closed'))
      or (v_cohort.lifecycle_status='open' and p_status='closed')
      or (v_cohort.lifecycle_status='closed' and p_status in ('active','completed'))
      or (v_cohort.lifecycle_status='active' and p_status='completed')
      or p_status='archived') then raise exception 'invalid cohort lifecycle transition' using errcode='55000'; end if;
  select p.lifecycle_status into v_program_status from private.campus_ambassador_programmes p where p.id=v_cohort.programme_id for update;
  if p_status='open' and (not private.campus_ambassador_applications_enabled() or v_program_status not in ('scheduled','open')
      or not exists(select 1 from private.campus_ambassador_cohort_campuses cc where cc.cohort_id=p_cohort_id)
      or not exists(select 1 from private.campus_ambassador_policies p where p.programme_id=v_cohort.programme_id and p.policy_type='terms')
      or not exists(select 1 from private.campus_ambassador_policies p where p.programme_id=v_cohort.programme_id and p.policy_type='conduct')) then
    raise exception 'approved intake flag, policies, campus capacities and scheduled programme are required' using errcode='55000';
  end if;
  if p_status='active' and (v_program_status <> 'active' or v_cohort.lifecycle_status not in ('open','closed','active')
      or v_cohort.starts_at > statement_timestamp() or v_cohort.ends_at <= statement_timestamp()) then
    raise exception 'active programme dates are required' using errcode='55000';
  end if;
  update private.campus_ambassador_cohorts set lifecycle_status=p_status,updated_by=v_actor,updated_at=statement_timestamp() where id=p_cohort_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.cohort_status_changed','campus_ambassador_cohort',p_cohort_id,jsonb_build_object('status',p_status));
  return true;
end; $$;
revoke all on function public.admin_set_campus_ambassador_cohort_status(uuid,text) from public, anon;
grant execute on function public.admin_set_campus_ambassador_cohort_status(uuid,text) to authenticated;

create or replace function public.admin_set_campus_ambassador_programme_status(p_programme_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_status text;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if p_status is null or p_status not in ('scheduled','open','closed','active','completed','archived') then raise exception 'invalid programme status' using errcode='22023'; end if;
  select p.lifecycle_status into v_status from private.campus_ambassador_programmes p where p.id=p_programme_id for update;
  if not found then raise exception 'programme not found' using errcode='P0002'; end if;
  if not ((v_status='draft' and p_status='scheduled')
      or (v_status='scheduled' and p_status in ('open','closed'))
      or (v_status='open' and p_status in ('closed','active'))
      or (v_status='closed' and p_status in ('open','active','completed'))
      or (v_status='active' and p_status='completed')
      or p_status='archived') then raise exception 'invalid programme lifecycle transition' using errcode='55000'; end if;
  if p_status='open' and (not private.campus_ambassador_applications_enabled() or v_status not in ('scheduled','closed')
    or not exists(select 1 from private.campus_ambassador_cohorts c where c.programme_id=p_programme_id and c.lifecycle_status='open')) then
    raise exception 'application intake is disabled or no open cohort is ready' using errcode='55000';
  end if;
  if p_status='active' and (v_status not in ('closed','open') or not exists(select 1 from private.campus_ambassador_cohorts c
     where c.programme_id=p_programme_id and c.lifecycle_status in ('open','closed','active') and c.starts_at<=statement_timestamp() and c.ends_at>statement_timestamp())) then
    raise exception 'an in-date cohort is required for programme activation' using errcode='55000';
  end if;
  update private.campus_ambassador_programmes set lifecycle_status=p_status,updated_by=v_actor,updated_at=statement_timestamp()
    where id=p_programme_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.programme_status_changed','campus_ambassador_programme',p_programme_id,jsonb_build_object('status',p_status));
  return true;
end; $$;
revoke all on function public.admin_set_campus_ambassador_programme_status(uuid,text) from public, anon;
grant execute on function public.admin_set_campus_ambassador_programme_status(uuid,text) to authenticated;

create or replace function public.admin_campus_ambassador_programmes()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'programme_id',p.id,'slug',p.slug,'name',p.name,'description',p.description,'eligibility_description',p.eligibility_description,
    'status',p.lifecycle_status,'created_at',p.created_at,'updated_at',p.updated_at,
    'cohorts',coalesce((select jsonb_agg(jsonb_build_object('cohort_id',c.id,'name',c.name,'description',c.description,'status',c.lifecycle_status,
      'application_opens_at',c.application_opens_at,'application_closes_at',c.application_closes_at,
      'starts_at',c.starts_at,'ends_at',c.ends_at,'capacity',c.capacity,
      'campuses',coalesce((select jsonb_agg(jsonb_build_object('college_id',cc.college_id,'college_name',cl.name,'capacity',cc.capacity)
        order by cl.name) from private.campus_ambassador_cohort_campuses cc join public.colleges cl on cl.id=cc.college_id
        where cc.cohort_id=c.id),'[]'::jsonb)) order by c.application_opens_at)
      from private.campus_ambassador_cohorts c where c.programme_id=p.id),'[]'::jsonb),
    'terms_version',(select max(pol.version) from private.campus_ambassador_policies pol where pol.programme_id=p.id and pol.policy_type='terms'),
    'conduct_version',(select max(pol.version) from private.campus_ambassador_policies pol where pol.programme_id=p.id and pol.policy_type='conduct'),
    'current_policies',coalesce((select jsonb_agg(jsonb_build_object('policy_type',latest.policy_type,
        'version',latest.version,'title',latest.title,'body',latest.body) order by latest.policy_type)
      from (select distinct on (pol.policy_type) pol.policy_type,pol.version,pol.title,pol.body
        from private.campus_ambassador_policies pol where pol.programme_id=p.id
        order by pol.policy_type,pol.version desc) latest),'[]'::jsonb)) order by p.updated_at desc,p.id)
    from private.campus_ambassador_programmes p),'[]'::jsonb);
end; $$;
revoke all on function public.admin_campus_ambassador_programmes() from public, anon;
grant execute on function public.admin_campus_ambassador_programmes() to authenticated;

create or replace function public.admin_campus_ambassador_applications(
  p_search text default '', p_status text default null, p_limit integer default 25, p_offset integer default 0
)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_limit integer := least(greatest(coalesce(p_limit,25),1),100); v_offset integer := least(greatest(coalesce(p_offset,0),0),100000);
        v_search text := left(btrim(coalesce(p_search,'')),120);
begin
  if not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if p_status is not null and p_status not in ('draft','submitted','shortlisted','changes_requested','selected','waitlisted','rejected','withdrawn') then
    raise exception 'invalid application status filter' using errcode='22023';
  end if;
  return jsonb_build_object('total', (select count(*) from private.campus_ambassador_applications a
      join public.profiles pr on pr.user_id=a.applicant_user_id join public.colleges cl on cl.id=a.verified_college_id
      where (p_status is null or a.status=p_status) and (v_search='' or pr.display_name ilike '%'||v_search||'%' or cl.name ilike '%'||v_search||'%')),
    'rows', coalesce((select jsonb_agg(row_data order by updated_at desc, application_id)
      from (select jsonb_build_object('application_id',a.id,'applicant_user_id',a.applicant_user_id,
          'applicant_name',pr.display_name,'cohort_id',c.id,'cohort_name',c.name,'programme_name',p.name,
          'college_id',cl.id,'college_name',cl.name,'status',a.status,'motivation',a.motivation,
          'leadership_experience',a.leadership_experience,'campus_outreach_proposal',a.campus_outreach_proposal,
          'submitted_at',a.submitted_at,'updated_at',a.updated_at,
          'history',coalesce((select jsonb_agg(jsonb_build_object('previous_status',h.previous_status,'new_status',h.new_status,
              'applicant_feedback',h.applicant_feedback,'internal_note',h.internal_note,'actor_kind',h.actor_kind,'created_at',h.created_at)
              order by h.created_at desc,h.id desc) from private.campus_ambassador_application_history h where h.application_id=a.id),'[]'::jsonb)
        ) as row_data, a.updated_at, a.id as application_id
        from private.campus_ambassador_applications a join private.campus_ambassador_cohorts c on c.id=a.cohort_id
        join private.campus_ambassador_programmes p on p.id=c.programme_id join public.profiles pr on pr.user_id=a.applicant_user_id
        join public.colleges cl on cl.id=a.verified_college_id
        where (p_status is null or a.status=p_status) and (v_search='' or pr.display_name ilike '%'||v_search||'%' or cl.name ilike '%'||v_search||'%')
        order by a.updated_at desc,a.id limit v_limit offset v_offset) q),'[]'::jsonb));
end; $$;
revoke all on function public.admin_campus_ambassador_applications(text,text,integer,integer) from public, anon;
grant execute on function public.admin_campus_ambassador_applications(text,text,integer,integer) to authenticated;

create or replace function public.admin_review_campus_ambassador_application(
  p_application_id uuid, p_decision text, p_feedback text default null, p_internal_note text default null
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_app private.campus_ambassador_applications%rowtype;
        v_cohort private.campus_ambassador_cohorts%rowtype; v_campus private.campus_ambassador_cohort_campuses%rowtype;
        v_now timestamptz := statement_timestamp(); v_id uuid; v_key text; v_total integer; v_campus_total integer;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if p_decision is null or p_decision not in ('shortlisted','changes_requested','selected','waitlisted','rejected')
     or (p_feedback is not null and char_length(btrim(p_feedback)) not between 8 and 2000)
     or (p_internal_note is not null and char_length(btrim(p_internal_note)) not between 8 and 4000)
     or (p_decision in ('changes_requested','rejected') and p_feedback is null) then
    raise exception 'a valid decision and applicant-facing feedback are required' using errcode='22023';
  end if;
  select * into v_app from private.campus_ambassador_applications a where a.id=p_application_id for update;
  if not found then raise exception 'application not found' using errcode='P0002'; end if;
  if v_app.applicant_user_id=v_actor then raise exception 'reviewers cannot decide their own application' using errcode='42501'; end if;
  if v_app.status not in ('submitted','shortlisted','changes_requested','waitlisted') then
    raise exception 'application is not in a reviewable state' using errcode='55000';
  end if;
  select * into v_cohort from private.campus_ambassador_cohorts c where c.id=v_app.cohort_id for update;
  if p_decision='selected' then
    if not private.campus_ambassador_student_eligible(v_app.applicant_user_id)
       or not exists(select 1 from public.student_profiles sp where sp.user_id=v_app.applicant_user_id
         and sp.verified_college_id=v_app.verified_college_id) then
      raise exception 'student is no longer eligible' using errcode='42501';
    end if;
    select * into v_campus from private.campus_ambassador_cohort_campuses cc
      where cc.cohort_id=v_app.cohort_id and cc.college_id=v_app.verified_college_id for update;
    if not found then raise exception 'verified campus is not configured for this cohort' using errcode='23514'; end if;
    select count(*) into v_total from private.campus_ambassador_memberships m
      where m.cohort_id=v_app.cohort_id and m.status in ('training_pending','active','suspended');
    select count(*) into v_campus_total from private.campus_ambassador_memberships m
      where m.cohort_id=v_app.cohort_id and m.college_id=v_app.verified_college_id
        and m.status in ('training_pending','active','suspended');
    if (v_cohort.capacity is not null and v_total>=v_cohort.capacity) or v_campus_total>=v_campus.capacity then
      raise exception 'programme or campus capacity is full' using errcode='23514';
    end if;
  end if;
  update private.campus_ambassador_applications set status=p_decision,updated_at=v_now where id=v_app.id;
  insert into private.campus_ambassador_application_history(application_id,actor_user_id,actor_kind,previous_status,new_status,applicant_feedback,internal_note)
    values(v_app.id,v_actor,'administrator',v_app.status,p_decision,p_feedback,p_internal_note) returning id into v_id;
  if p_decision='selected' then
    insert into private.campus_ambassador_memberships(application_id,applicant_user_id,cohort_id,college_id,status,status_changed_by)
      values(v_app.id,v_app.applicant_user_id,v_app.cohort_id,v_app.verified_college_id,'training_pending',v_actor);
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.application_decided','campus_ambassador_application',v_app.id,
      jsonb_build_object('from',v_app.status,'to',p_decision,'history_id',v_id));
  v_key := 'campus-ambassador:decision:'||v_id::text;
  insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
    values(v_app.applicant_user_id,'submission_update','Campus Ambassador application update',
      case when p_feedback is null then 'A programme decision is available in your Zevunio account.' else btrim(p_feedback) end,
      v_key,'/ambassadors/application',v_key)
    on conflict(source_event_key) where source_event_key is not null do nothing;
  return true;
end; $$;
revoke all on function public.admin_review_campus_ambassador_application(uuid,text,text,text) from public, anon;
grant execute on function public.admin_review_campus_ambassador_application(uuid,text,text,text) to authenticated;

create or replace function public.my_campus_ambassador_memberships()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'authentication required' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('membership_id',m.id,'programme_name',p.name,
    'cohort_name',c.name,'college_name',cl.name,'status',m.status,'training_completed',m.training_completed_at is not null,
    'permissions',m.scoped_permissions,'starts_at',c.starts_at,'ends_at',c.ends_at,
    'currently_authorized',private.is_active_campus_ambassador(v_user,c.id)) order by m.created_at desc,m.id)
    from private.campus_ambassador_memberships m join private.campus_ambassador_cohorts c on c.id=m.cohort_id
    join private.campus_ambassador_programmes p on p.id=c.programme_id join public.colleges cl on cl.id=m.college_id
    where m.applicant_user_id=v_user),'[]'::jsonb);
end; $$;
revoke all on function public.my_campus_ambassador_memberships() from public, anon;
grant execute on function public.my_campus_ambassador_memberships() to authenticated;

create or replace function public.withdraw_campus_ambassador_membership(p_membership_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_membership private.campus_ambassador_memberships%rowtype;
begin
  if v_user is null then raise exception 'authentication required' using errcode='42501'; end if;
  select * into v_membership from private.campus_ambassador_memberships m
    where m.id=p_membership_id and m.applicant_user_id=v_user for update;
  if not found or v_membership.status not in ('training_pending','active','suspended') then
    raise exception 'membership cannot be withdrawn' using errcode='42501';
  end if;
  update private.campus_ambassador_memberships set status='withdrawn',status_reason=null,
    status_changed_by=v_user,updated_at=statement_timestamp() where id=v_membership.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_user,'campus_ambassador.membership_withdrawn','campus_ambassador_membership',v_membership.id,'{}'::jsonb);
  return true;
end; $$;
revoke all on function public.withdraw_campus_ambassador_membership(uuid) from public, anon;
grant execute on function public.withdraw_campus_ambassador_membership(uuid) to authenticated;

create or replace function public.admin_update_campus_ambassador_membership(
  p_membership_id uuid, p_status text, p_reason text default null,
  p_scoped_permissions text[] default array[]::text[], p_mark_training_complete boolean default false
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_member private.campus_ambassador_memberships%rowtype;
        v_cohort private.campus_ambassador_cohorts%rowtype; v_program private.campus_ambassador_programmes%rowtype;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if p_status is null or p_status not in ('training_pending','active','suspended','withdrawn','expired','revoked')
     or p_scoped_permissions is null or not (p_scoped_permissions <@ array['campus_outreach','campaign_reporting','approved_resource_access']::text[])
     or (p_reason is not null and char_length(btrim(p_reason)) not between 8 and 1000)
     or (p_status in ('suspended','withdrawn','expired','revoked') and p_reason is null) then
    raise exception 'valid membership status, scoped permissions and reason are required' using errcode='22023';
  end if;
  select * into v_member from private.campus_ambassador_memberships m where m.id=p_membership_id for update;
  if not found then raise exception 'membership not found' using errcode='P0002'; end if;
  if v_member.applicant_user_id=v_actor then raise exception 'administrators cannot activate or review their own membership' using errcode='42501'; end if;
  select * into v_cohort from private.campus_ambassador_cohorts c where c.id=v_member.cohort_id;
  select * into v_program from private.campus_ambassador_programmes p where p.id=v_cohort.programme_id;
  if p_status='active' and (not coalesce(p_mark_training_complete,false) and v_member.training_completed_at is null)
     or (p_status='active' and (v_program.lifecycle_status<>'active' or v_cohort.lifecycle_status<>'active'
       or v_cohort.starts_at>statement_timestamp() or v_cohort.ends_at<=statement_timestamp()
       or not private.campus_ambassador_student_eligible(v_member.applicant_user_id))) then
    raise exception 'training, active programme dates and current verified-student eligibility are required' using errcode='55000';
  end if;
  if p_status='active' and v_member.status not in ('training_pending','suspended') then
    raise exception 'membership cannot be activated from its current state' using errcode='55000';
  end if;
  if p_status='suspended' and v_member.status not in ('training_pending','active') then
    raise exception 'membership cannot be suspended from its current state' using errcode='55000';
  end if;
  if not ((v_member.status='training_pending' and p_status in ('training_pending','active','suspended','withdrawn','expired','revoked'))
      or (v_member.status='active' and p_status in ('suspended','withdrawn','expired','revoked'))
      or (v_member.status='suspended' and p_status in ('active','withdrawn','expired','revoked'))) then
    raise exception 'invalid membership lifecycle transition' using errcode='55000';
  end if;
  if p_status='expired' and v_cohort.ends_at>statement_timestamp() then
    raise exception 'membership can expire only after the cohort end date' using errcode='55000';
  end if;
  update private.campus_ambassador_memberships set status=p_status,
    training_completed_at=case when coalesce(p_mark_training_complete,false) then coalesce(training_completed_at,statement_timestamp()) else training_completed_at end,
    scoped_permissions=case when p_status='active' then p_scoped_permissions else array[]::text[] end,
    status_reason=p_reason,status_changed_by=v_actor,updated_at=statement_timestamp() where id=v_member.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.membership_status_changed','campus_ambassador_membership',v_member.id,
      jsonb_build_object('from',v_member.status,'to',p_status,'training_marked_complete',coalesce(p_mark_training_complete,false)));
  return true;
end; $$;
revoke all on function public.admin_update_campus_ambassador_membership(uuid,text,text,text[],boolean) from public, anon;
grant execute on function public.admin_update_campus_ambassador_membership(uuid,text,text,text[],boolean) to authenticated;

create or replace function public.admin_campus_ambassador_memberships(p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_limit integer := least(greatest(coalesce(p_limit,25),1),100); v_offset integer := least(greatest(coalesce(p_offset,0),0),100000);
begin
  if not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_memberships),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('membership_id',m.id,'applicant_user_id',m.applicant_user_id,
    'applicant_name',pr.display_name,'programme_name',p.name,'cohort_name',c.name,'college_name',cl.name,
    'status',m.status,'training_completed',m.training_completed_at is not null,'permissions',m.scoped_permissions,
    'status_reason',m.status_reason,'updated_at',m.updated_at) order by m.updated_at desc,m.id)
    from (select * from private.campus_ambassador_memberships order by updated_at desc,id limit v_limit offset v_offset) m
    join public.profiles pr on pr.user_id=m.applicant_user_id join private.campus_ambassador_cohorts c on c.id=m.cohort_id
    join private.campus_ambassador_programmes p on p.id=c.programme_id join public.colleges cl on cl.id=m.college_id),'[]'::jsonb));
end; $$;
revoke all on function public.admin_campus_ambassador_memberships(integer,integer) from public, anon;
grant execute on function public.admin_campus_ambassador_memberships(integer,integer) to authenticated;



create or replace function public.my_campus_ambassador_available_cohorts()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_college uuid;
begin
  if v_user is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(v_user) then
    return '[]'::jsonb;
  end if;
  if not private.campus_ambassador_applications_enabled() then return '[]'::jsonb; end if;
  select sp.verified_college_id into v_college from public.student_profiles sp where sp.user_id=v_user;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'programme_id',p.id,'programme_name',p.name,'programme_slug',p.slug,
      'programme_description',p.description,'eligibility_description',p.eligibility_description,
      'cohort_id',c.id,'cohort_name',c.name,'cohort_description',c.description,
      'application_opens_at',c.application_opens_at,'application_closes_at',c.application_closes_at,
      'starts_at',c.starts_at,'ends_at',c.ends_at,
      'terms', (select jsonb_build_object('id',pol.id,'version',pol.version,'title',pol.title,'body',pol.body)
        from private.campus_ambassador_policies pol where pol.programme_id=p.id and pol.policy_type='terms' order by pol.version desc limit 1),
      'conduct', (select jsonb_build_object('id',pol.id,'version',pol.version,'title',pol.title,'body',pol.body)
        from private.campus_ambassador_policies pol where pol.programme_id=p.id and pol.policy_type='conduct' order by pol.version desc limit 1))
      order by c.application_closes_at)
    from private.campus_ambassador_cohorts c join private.campus_ambassador_programmes p on p.id=c.programme_id
    join private.campus_ambassador_cohort_campuses cc on cc.cohort_id=c.id and cc.college_id=v_college
    where p.lifecycle_status='open' and c.lifecycle_status='open'
      and c.application_opens_at<=statement_timestamp() and c.application_closes_at>statement_timestamp()
      and exists(select 1 from private.campus_ambassador_policies t where t.programme_id=p.id and t.policy_type='terms')
      and exists(select 1 from private.campus_ambassador_policies t where t.programme_id=p.id and t.policy_type='conduct')
      and not exists(select 1 from private.campus_ambassador_applications a where a.applicant_user_id=v_user and a.cohort_id=c.id
        and a.status not in ('draft','changes_requested'))), '[]'::jsonb);
end; $$;
revoke all on function public.my_campus_ambassador_available_cohorts() from public, anon;
grant execute on function public.my_campus_ambassador_available_cohorts() to authenticated;

create or replace function public.admin_search_campus_ambassador_institutions(p_query text,p_limit integer default 20)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_query text:=left(btrim(coalesce(p_query,'')),120); v_limit integer:=least(greatest(coalesce(p_limit,20),1),50);
begin
  if not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if char_length(v_query)<2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('college_id',q.id,'name',q.name,'city',q.city,'state',q.state)
      order by q.rank,q.name,q.id)
    from (select c.id,c.name,c.city,c.state,
        case when lower(c.name)=lower(v_query) then 0 when lower(c.name) like lower(v_query)||'%' then 1 else 2 end as rank
      from public.colleges c where c.is_active and c.country_code='IN'
        and (c.name ilike '%'||v_query||'%' or coalesce(c.city,'') ilike '%'||v_query||'%' or coalesce(c.state,'') ilike '%'||v_query||'%')
      order by rank,c.name,c.id limit v_limit) q),'[]'::jsonb);
end; $$;
revoke all on function public.admin_search_campus_ambassador_institutions(text,integer) from public, anon;
grant execute on function public.admin_search_campus_ambassador_institutions(text,integer) to authenticated;

create or replace function public.admin_update_campus_ambassador_programme(
  p_programme_id uuid,p_name text,p_description text,p_eligibility_description text
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_status text;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_name,''))) not between 3 and 160 or char_length(btrim(coalesce(p_description,''))) not between 20 and 8000
     or char_length(coalesce(p_eligibility_description,''))>4000 then raise exception 'invalid programme details' using errcode='22023'; end if;
  select p.lifecycle_status into v_status from private.campus_ambassador_programmes p where p.id=p_programme_id for update;
  if not found then raise exception 'programme not found' using errcode='P0002'; end if;
  if v_status not in ('draft','scheduled') then raise exception 'programme details are locked after opening' using errcode='55000'; end if;
  update private.campus_ambassador_programmes set name=btrim(p_name),description=btrim(p_description),
    eligibility_description=btrim(coalesce(p_eligibility_description,'')),updated_by=v_actor,updated_at=statement_timestamp()
    where id=p_programme_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.programme_updated','campus_ambassador_programme',p_programme_id,'{}'::jsonb);
  return true;
end; $$;
revoke all on function public.admin_update_campus_ambassador_programme(uuid,text,text,text) from public,anon;
grant execute on function public.admin_update_campus_ambassador_programme(uuid,text,text,text) to authenticated;

create or replace function public.admin_update_campus_ambassador_cohort(
  p_cohort_id uuid,p_name text,p_description text,p_application_opens_at timestamptz,
  p_application_closes_at timestamptz,p_starts_at timestamptz,p_ends_at timestamptz,p_capacity integer
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_status text;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 160 or char_length(coalesce(p_description,''))>4000
     or p_application_opens_at is null or p_application_closes_at is null or p_starts_at is null or p_ends_at is null
     or p_application_opens_at>=p_application_closes_at or p_starts_at>=p_ends_at
     or (p_capacity is not null and p_capacity not between 1 and 100000) then raise exception 'invalid cohort details' using errcode='22023'; end if;
  select c.lifecycle_status into v_status from private.campus_ambassador_cohorts c where c.id=p_cohort_id for update;
  if not found then raise exception 'cohort not found' using errcode='P0002'; end if;
  if v_status not in ('draft','scheduled') then raise exception 'cohort details are locked after opening' using errcode='55000'; end if;
  update private.campus_ambassador_cohorts set name=btrim(p_name),description=btrim(coalesce(p_description,'')),
    application_opens_at=p_application_opens_at,application_closes_at=p_application_closes_at,
    starts_at=p_starts_at,ends_at=p_ends_at,capacity=p_capacity,updated_by=v_actor,updated_at=statement_timestamp()
    where id=p_cohort_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.cohort_updated','campus_ambassador_cohort',p_cohort_id,'{}'::jsonb);
  return true;
end; $$;
revoke all on function public.admin_update_campus_ambassador_cohort(uuid,text,text,timestamptz,timestamptz,timestamptz,timestamptz,integer) from public,anon;
grant execute on function public.admin_update_campus_ambassador_cohort(uuid,text,text,timestamptz,timestamptz,timestamptz,timestamptz,integer) to authenticated;

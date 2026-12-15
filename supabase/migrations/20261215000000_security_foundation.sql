-- Zevunio security-first database foundation. All timestamps are timestamptz (UTC instants).
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pgtap with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create type public.app_role as enum ('student', 'organiser', 'moderator', 'administrator');
create type public.verification_status as enum ('not_submitted', 'pending_review', 'approved', 'rejected', 'expired', 'revoked');
create type public.organisation_permission as enum ('owner', 'admin', 'publisher', 'editor', 'viewer');
create type public.opportunity_status as enum ('draft', 'pending_review', 'published', 'rejected', 'cancelled', 'archived');
create type public.participation_mode as enum ('individual', 'team', 'either');
create type public.participation_format as enum ('online', 'offline', 'hybrid');
create type public.eligibility_criterion as enum ('college', 'branch', 'academic_year', 'country', 'state', 'custom');
create type public.eligibility_operator as enum ('include', 'exclude');
create type public.report_status as enum ('open', 'reviewing', 'resolved', 'dismissed');

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 100),
  avatar_path text,
  bio text not null default '' check (char_length(bio) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, role),
  check (assigned_by is null or assigned_by <> user_id)
);
create index user_roles_user_role_idx on public.user_roles(user_id, role);

create table public.colleges (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 200),
  country_code text not null default 'IN' check (country_code ~ '^[A-Z]{2}$'),
  state text,
  city text,
  website_url text check (website_url is null or website_url ~ '^https://'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (name, city, state, country_code)
);
create index colleges_location_idx on public.colleges(country_code, state, city) where is_active;

create table public.academic_branches (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  created_at timestamptz not null default now(),
  unique (college_id, name),
  unique (id, college_id)
);
create index academic_branches_college_idx on public.academic_branches(college_id);

create table public.student_profiles (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  college_id uuid references public.colleges(id) on delete set null,
  branch_id uuid,
  academic_year smallint check (academic_year between 1 and 8),
  graduation_year smallint check (graduation_year between 2000 and 2150),
  verified_college_id uuid references public.colleges(id) on delete restrict,
  verified_branch_id uuid,
  verified_academic_year smallint check (verified_academic_year between 1 and 8),
  verified_graduation_year smallint check (verified_graduation_year between 2000 and 2150),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (branch_id, college_id) references public.academic_branches(id, college_id) on delete set null (branch_id),
  foreign key (verified_branch_id, verified_college_id) references public.academic_branches(id, college_id) on delete restrict
);
create index student_profiles_college_idx on public.student_profiles(college_id, branch_id);

create table public.student_verifications (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  status public.verification_status not null default 'not_submitted',
  document_path text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz,
  retention_delete_at timestamptz,
  rejection_reason_code text check (rejection_reason_code is null or rejection_reason_code ~ '^[a-z0-9_]{1,50}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'not_submitted') = (submitted_at is null)),
  check (status <> 'approved' or (reviewed_at is not null and expires_at is not null)),
  check (status <> 'pending_review' or (document_path is not null and retention_delete_at is not null)),
  check (document_path is null or document_path like user_id::text || '/%')
);
create index student_verifications_review_idx on public.student_verifications(status, submitted_at) where status = 'pending_review';
create index student_verifications_expiry_idx on public.student_verifications(expires_at) where status = 'approved';

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 200),
  website_url text check (website_url is null or website_url ~ '^https://'),
  country_code text not null default 'IN' check (country_code ~ '^[A-Z]{2}$'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index organisations_created_by_idx on public.organisations(created_by);

create table public.organisation_members (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  permission public.organisation_permission not null,
  created_at timestamptz not null default now(),
  unique (organisation_id, user_id)
);
create index organisation_members_user_idx on public.organisation_members(user_id, organisation_id);

create table public.organiser_verifications (
  organisation_id uuid primary key references public.organisations(id) on delete cascade,
  status public.verification_status not null default 'not_submitted',
  document_path text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz,
  retention_delete_at timestamptz,
  rejection_reason_code text check (rejection_reason_code is null or rejection_reason_code ~ '^[a-z0-9_]{1,50}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'not_submitted') = (submitted_at is null)),
  check (status <> 'approved' or (reviewed_at is not null and expires_at is not null)),
  check (status <> 'pending_review' or (document_path is not null and retention_delete_at is not null)),
  check (document_path is null or document_path like organisation_id::text || '/%')
);
create index organiser_verifications_review_idx on public.organiser_verifications(status, submitted_at) where status = 'pending_review';
create index organiser_verifications_expiry_idx on public.organiser_verifications(expires_at) where status = 'approved';

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null unique check (char_length(name) between 2 and 80),
  is_active boolean not null default true,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);

create table public.interests (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null unique check (char_length(name) between 2 and 80),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.student_interests (
  user_id uuid not null references public.student_profiles(user_id) on delete cascade,
  interest_id uuid not null references public.interests(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (user_id, interest_id)
);
create index student_interests_interest_idx on public.student_interests(interest_id, user_id);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 5 and 240),
  description text not null check (char_length(description) between 1 and 30000),
  organisation_id uuid references public.organisations(id) on delete restrict,
  category_id uuid not null references public.categories(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  status public.opportunity_status not null default 'draft',
  eligibility_mode text not null default 'unrestricted' check (eligibility_mode in ('unrestricted','restricted')),
  participation_format public.participation_format not null,
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  state text,
  city text,
  venue text,
  banner_path text,
  starts_at timestamptz,
  ends_at timestamptz,
  registration_deadline timestamptz not null,
  registration_url text not null check (registration_url ~ '^https://[^[:space:]]+$'),
  source_url text check (source_url is null or source_url ~ '^https://[^[:space:]]+$'),
  registration_fee numeric(12,2) not null default 0 check (registration_fee >= 0),
  currency_code text not null default 'INR' check (currency_code ~ '^[A-Z]{3}$'),
  prize_information text check (prize_information is null or char_length(prize_information) <= 5000),
  participation_mode public.participation_mode not null default 'individual',
  minimum_team_size smallint,
  maximum_team_size smallint,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check ((participation_mode = 'individual' and minimum_team_size is null and maximum_team_size is null) or
         (participation_mode <> 'individual' and minimum_team_size is not null and maximum_team_size is not null and minimum_team_size between 1 and 100 and maximum_team_size between minimum_team_size and 100)),
  check (organisation_id is not null or source_url is not null),
  check (banner_path is null or banner_path like coalesce(organisation_id::text, created_by::text) || '/%')
);
create index opportunities_status_deadline_idx on public.opportunities(status, registration_deadline);
create index opportunities_category_deadline_idx on public.opportunities(category_id, registration_deadline) where status = 'published';
create index opportunities_organisation_idx on public.opportunities(organisation_id, status) where organisation_id is not null;
create index opportunities_created_by_idx on public.opportunities(created_by);
create index opportunities_location_idx on public.opportunities(country_code, state, city) where status = 'published';

create table public.opportunity_eligibility_groups (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  criterion public.eligibility_criterion not null,
  operator public.eligibility_operator not null default 'include',
  description text,
  created_at timestamptz not null default now(),
  unique (id, opportunity_id),
  unique (opportunity_id, criterion, operator),
  check ((criterion = 'custom' and description is not null and char_length(description) between 3 and 500)
      or (criterion <> 'custom' and description is null))
);

create table public.opportunity_eligibility (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  opportunity_id uuid not null,
  college_id uuid references public.colleges(id) on delete restrict,
  branch_id uuid references public.academic_branches(id) on delete restrict,
  academic_year smallint check (academic_year between 1 and 8),
  country_code text check (country_code ~ '^[A-Z]{2}$'),
  state text,
  created_at timestamptz not null default now(),
  foreign key (group_id, opportunity_id) references public.opportunity_eligibility_groups(id, opportunity_id) on delete cascade,
  check (num_nonnulls(college_id, branch_id, academic_year, country_code, state) = 1),
  unique nulls not distinct (group_id, college_id, branch_id, academic_year, country_code, state)
);
create index opportunity_eligibility_opportunity_idx on public.opportunity_eligibility(opportunity_id, group_id);
create index opportunity_eligibility_college_idx on public.opportunity_eligibility(college_id) where college_id is not null;
create index opportunity_eligibility_branch_idx on public.opportunity_eligibility(branch_id) where branch_id is not null;

create table public.opportunity_submissions (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null unique references public.opportunities(id) on delete cascade,
  submitter_id uuid not null references auth.users(id) on delete restrict,
  status public.opportunity_status not null default 'pending_review' check (status in ('pending_review', 'published', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  moderation_note text check (moderation_note is null or char_length(moderation_note) <= 2000),
  created_at timestamptz not null default now(),
  check ((status = 'pending_review') = (reviewed_at is null))
);
create index opportunity_submissions_review_idx on public.opportunity_submissions(status, created_at) where status = 'pending_review';
create index opportunity_submissions_submitter_idx on public.opportunity_submissions(submitter_id, created_at desc);

create table public.saved_opportunities (
  user_id uuid not null references public.student_profiles(user_id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);
create index saved_opportunities_opportunity_idx on public.saved_opportunities(opportunity_id);

create table public.notification_preferences (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  email_enabled boolean not null default false,
  push_enabled boolean not null default false,
  deadline_reminders_enabled boolean not null default true,
  reminder_lead_hours smallint[] not null default array[168, 24]::smallint[],
  updated_at timestamptz not null default now(),
  check (cardinality(reminder_lead_hours) <= 10 and 0 < all (reminder_lead_hours))
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  kind text not null check (kind in ('deadline_reminder', 'verification_update', 'submission_update', 'system')),
  title text not null check (char_length(title) between 1 and 160),
  body text not null check (char_length(body) <= 1000),
  scheduled_for timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_created_idx on public.notifications(user_id, created_at desc);
create index notifications_pending_delivery_idx on public.notifications(scheduled_for) where delivered_at is null and scheduled_for is not null;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete restrict,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  reported_organisation_id uuid references public.organisations(id) on delete set null,
  reason_code text not null check (reason_code ~ '^[a-z0-9_]{2,60}$'),
  description text not null default '' check (char_length(description) <= 2000),
  status public.report_status not null default 'open',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (num_nonnulls(opportunity_id, reported_organisation_id) = 1)
);
create index reports_queue_idx on public.reports(status, created_at) where status in ('open', 'reviewing');
create index reports_reporter_idx on public.reports(reporter_id, created_at desc);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action ~ '^[a-z0-9_.-]{2,80}$'),
  entity_type text not null check (entity_type ~ '^[a-z0-9_.-]{2,60}$'),
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb check (octet_length(metadata::text) <= 4000),
  created_at timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs(entity_type, entity_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs(actor_id, created_at desc);

-- All authorization is based on current database rows and auth.uid(), never user-editable metadata/JWT app_metadata.
create function private.has_role(p_role public.app_role)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = p_role); $$;

create function private.is_verified_student()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.student_verifications v
  where v.user_id = (select auth.uid()) and v.status = 'approved'
    and v.expires_at is not null and v.expires_at > statement_timestamp()
); $$;

create function private.is_verified_organisation(p_organisation_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.organiser_verifications v
  where v.organisation_id = p_organisation_id and v.status = 'approved'
    and v.expires_at is not null and v.expires_at > statement_timestamp()
); $$;

create function private.is_organisation_member(p_organisation_id uuid, p_permissions public.organisation_permission[])
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.organisation_members m
  where m.organisation_id = p_organisation_id and m.user_id = (select auth.uid()) and m.permission = any(p_permissions)
); $$;

create function private.can_review()
returns boolean language sql stable security definer set search_path = ''
as $$ select private.has_role('moderator') or private.has_role('administrator'); $$;

create function private.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = statement_timestamp(); return new; end; $$;

create function private.handle_auth_user_created()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  insert into public.profiles(user_id) values (new.id) on conflict do nothing;
  insert into public.user_roles(user_id, role) values (new.id, 'student') on conflict do nothing;
  insert into public.student_verifications(user_id) values (new.id) on conflict do nothing;
  insert into public.notification_preferences(user_id) values (new.id) on conflict do nothing;
  return new;
end; $$;
revoke all on function private.handle_auth_user_created() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_auth_user_created();

create function private.audit_role_change()
returns trigger language plpgsql security definer set search_path = ''
as $$ declare v_row jsonb; v_actor uuid;
begin
  v_row := case when tg_op = 'DELETE' then pg_catalog.to_jsonb(old) else pg_catalog.to_jsonb(new) end;
  v_actor := coalesce((select auth.uid()), nullif(v_row->>'assigned_by','')::uuid);
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, case when tg_op = 'INSERT' then 'role.assigned' when tg_op = 'DELETE' then 'role.removed' else 'role.changed' end,
          'user_role', (v_row->>'id')::uuid, jsonb_build_object('user_id', v_row->>'user_id', 'role', v_row->>'role'));
  if tg_op = 'DELETE' then return old; end if;
  return new;
end; $$;
revoke all on function private.audit_role_change() from public, anon, authenticated;
create trigger audit_role_assignment after insert or update or delete on public.user_roles for each row execute function private.audit_role_change();

create function private.audit_verification_change()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  if old.status is distinct from new.status then
    insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values ((select auth.uid()), 'verification.status_changed', tg_table_name,
      (coalesce(pg_catalog.to_jsonb(new)->>'user_id', pg_catalog.to_jsonb(new)->>'organisation_id'))::uuid,
      jsonb_build_object('from', pg_catalog.to_jsonb(old)->>'status', 'to', pg_catalog.to_jsonb(new)->>'status'));
  end if;
  return new;
end; $$;
revoke all on function private.audit_verification_change() from public, anon, authenticated;
create trigger audit_student_verification after update on public.student_verifications for each row execute function private.audit_verification_change();
create trigger audit_organiser_verification after update on public.organiser_verifications for each row execute function private.audit_verification_change();

create function private.guard_student_verification()
returns trigger language plpgsql set search_path = ''
as $$ begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    if new.user_id <> (select auth.uid()) or new.status <> 'pending_review' or new.reviewed_at is not null
       or new.reviewed_by is not null or new.expires_at is not null then
      raise exception 'verification submissions must be pending and self-owned';
    end if;
    new.submitted_at := statement_timestamp();
    new.retention_delete_at := statement_timestamp() + interval '30 days';
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if private.can_review() and ((old.status = 'pending_review' and new.status in ('approved','rejected')) or (old.status = 'approved' and new.status = 'revoked')) then
      return new;
    end if;
    if new.status is distinct from old.status
       and not (old.status in ('not_submitted','rejected','expired') and new.status = 'pending_review') then
      raise exception 'verification decisions and expiry are reviewer-managed';
    end if;
    if new.user_id <> old.user_id or new.reviewed_at is distinct from old.reviewed_at or new.reviewed_by is distinct from old.reviewed_by
       or new.expires_at is distinct from old.expires_at or new.rejection_reason_code is distinct from old.rejection_reason_code then
      raise exception 'verification decisions and expiry are reviewer-managed';
    end if;
    if old.status in ('not_submitted','rejected','expired') and new.status = 'pending_review'
       and new.document_path is not null and new.document_path like old.user_id::text || '/%' then
      new.submitted_at := statement_timestamp();
      new.retention_delete_at := statement_timestamp() + interval '30 days';
    elsif old.status = 'pending_review' and new.status = old.status
       and new.document_path is not null and new.document_path like old.user_id::text || '/%' then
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
create trigger guard_student_verification before insert or update or delete on public.student_verifications for each row execute function private.guard_student_verification();

create function private.guard_organiser_verification()
returns trigger language plpgsql set search_path = ''
as $$ begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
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
create trigger guard_organiser_verification before insert or update or delete on public.organiser_verifications for each row execute function private.guard_organiser_verification();

create function private.assign_organisation_creator()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  insert into public.organisation_members(organisation_id, user_id, permission)
  values (new.id, new.created_by, 'owner') on conflict (organisation_id, user_id) do nothing;
  return new;
end; $$;
revoke all on function private.assign_organisation_creator() from public, anon, authenticated;
create trigger organisation_creator_membership after insert on public.organisations for each row execute function private.assign_organisation_creator();

create function private.eligibility_is_complete(p_opportunity_id uuid, p_mode text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case
    when p_mode = 'unrestricted' then not exists (select 1 from public.opportunity_eligibility_groups g where g.opportunity_id = p_opportunity_id)
    when p_mode = 'restricted' then exists (select 1 from public.opportunity_eligibility_groups g where g.opportunity_id = p_opportunity_id)
      and not exists (
        select 1 from public.opportunity_eligibility_groups g
        where g.opportunity_id = p_opportunity_id and (
          (g.criterion = 'custom' and exists (select 1 from public.opportunity_eligibility e where e.group_id = g.id))
          or (g.criterion <> 'custom' and not exists (select 1 from public.opportunity_eligibility e where e.group_id = g.id))
        )
      )
    else false
  end;
$$;
revoke all on function private.eligibility_is_complete(uuid, text) from public, anon;
grant execute on function private.eligibility_is_complete(uuid, text) to authenticated;

create function private.is_student_eligible_for_opportunity(p_opportunity_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.opportunities o
    where o.id = p_opportunity_id and (
      o.eligibility_mode = 'unrestricted'
      or (o.eligibility_mode = 'restricted'
        and exists (select 1 from public.student_profiles sp where sp.user_id = (select auth.uid()))
        and not exists (
          select 1 from public.opportunity_eligibility_groups g
          join public.student_profiles sp on sp.user_id = (select auth.uid())
          left join public.colleges c on c.id = sp.verified_college_id
          where g.opportunity_id = o.id and g.criterion <> 'custom' and (
            (g.operator = 'include' and not exists (
              select 1 from public.opportunity_eligibility e where e.group_id = g.id and (
                (g.criterion = 'college' and e.college_id = sp.verified_college_id)
                or (g.criterion = 'branch' and e.branch_id = sp.verified_branch_id)
                or (g.criterion = 'academic_year' and e.academic_year = sp.verified_academic_year)
                or (g.criterion = 'country' and e.country_code = c.country_code)
                or (g.criterion = 'state' and e.state = c.state)
              )
            ))
            or (g.operator = 'exclude' and exists (
              select 1 from public.opportunity_eligibility e where e.group_id = g.id and (
                (g.criterion = 'college' and e.college_id = sp.verified_college_id)
                or (g.criterion = 'branch' and e.branch_id = sp.verified_branch_id)
                or (g.criterion = 'academic_year' and e.academic_year = sp.verified_academic_year)
                or (g.criterion = 'country' and e.country_code = c.country_code)
                or (g.criterion = 'state' and e.state = c.state)
              )
            ))
          )
        )
      )
    )
  );
$$;
revoke all on function private.is_student_eligible_for_opportunity(uuid) from public, anon;
grant execute on function private.is_student_eligible_for_opportunity(uuid) to authenticated;

create function public.review_student_verification(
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
      updated_at = statement_timestamp()
    where user_id = p_user_id and college_id is not null;
    if not found then raise exception 'student college affiliation is required before approval'; end if;
  end if;
  update public.student_verifications set status = p_decision, reviewed_at = statement_timestamp(), reviewed_by = (select auth.uid()),
    expires_at = case when p_decision = 'approved' then p_expires_at else null end,
    rejection_reason_code = case when p_decision = 'rejected' then p_reason_code else null end,
    retention_delete_at = statement_timestamp() + interval '7 days', updated_at = statement_timestamp()
  where user_id = p_user_id;
end; $$;
revoke all on function public.review_student_verification(uuid, public.verification_status, timestamptz, text) from public, anon;
grant execute on function public.review_student_verification(uuid, public.verification_status, timestamptz, text) to authenticated;

create function public.review_organisation_verification(
  p_organisation_id uuid, p_decision public.verification_status, p_expires_at timestamptz default null, p_reason_code text default null
)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_status public.verification_status;
begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode = '42501'; end if;
  if p_decision not in ('approved','rejected') or (p_decision = 'approved' and (p_expires_at is null or p_expires_at <= statement_timestamp())) then
    raise exception 'review decision or expiry is invalid';
  end if;
  select status into v_status from public.organiser_verifications where organisation_id = p_organisation_id for update;
  if not found or v_status <> 'pending_review' then raise exception 'verification is not pending review'; end if;
  update public.organiser_verifications set status = p_decision, reviewed_at = statement_timestamp(), reviewed_by = (select auth.uid()),
    expires_at = case when p_decision = 'approved' then p_expires_at else null end,
    rejection_reason_code = case when p_decision = 'rejected' then p_reason_code else null end,
    retention_delete_at = statement_timestamp() + interval '7 days', updated_at = statement_timestamp()
  where organisation_id = p_organisation_id;
end; $$;
revoke all on function public.review_organisation_verification(uuid, public.verification_status, timestamptz, text) from public, anon;
grant execute on function public.review_organisation_verification(uuid, public.verification_status, timestamptz, text) to authenticated;

create function public.revoke_student_verification(p_user_id uuid, p_reason_code text)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode = '42501'; end if;
  update public.student_verifications set status = 'revoked', reviewed_at = statement_timestamp(), reviewed_by = (select auth.uid()),
    expires_at = null, rejection_reason_code = p_reason_code, retention_delete_at = statement_timestamp() + interval '7 days', updated_at = statement_timestamp()
  where user_id = p_user_id and status = 'approved';
  if not found then raise exception 'only an approved verification can be revoked'; end if;
end; $$;
revoke all on function public.revoke_student_verification(uuid, text) from public, anon;
grant execute on function public.revoke_student_verification(uuid, text) to authenticated;

create function public.revoke_organisation_verification(p_organisation_id uuid, p_reason_code text)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode = '42501'; end if;
  update public.organiser_verifications set status = 'revoked', reviewed_at = statement_timestamp(), reviewed_by = (select auth.uid()),
    expires_at = null, rejection_reason_code = p_reason_code, retention_delete_at = statement_timestamp() + interval '7 days', updated_at = statement_timestamp()
  where organisation_id = p_organisation_id and status = 'approved';
  if not found then raise exception 'only an approved verification can be revoked'; end if;
end; $$;
revoke all on function public.revoke_organisation_verification(uuid, text) from public, anon;
grant execute on function public.revoke_organisation_verification(uuid, text) to authenticated;

create function public.expire_verifications()
returns integer language plpgsql security definer set search_path = ''
as $$ declare v_students integer; v_organisations integer;
begin
  update public.student_verifications set status = 'expired', updated_at = statement_timestamp()
  where status = 'approved' and expires_at <= statement_timestamp();
  get diagnostics v_students = row_count;
  update public.organiser_verifications set status = 'expired', updated_at = statement_timestamp()
  where status = 'approved' and expires_at <= statement_timestamp();
  get diagnostics v_organisations = row_count;
  return v_students + v_organisations;
end; $$;
revoke all on function public.expire_verifications() from public, anon, authenticated;
grant execute on function public.expire_verifications() to service_role;

create function private.guard_opportunity()
returns trigger language plpgsql set search_path = ''
as $$ begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    if new.created_by <> (select auth.uid()) then raise exception 'created_by must be the authenticated user'; end if;
    if new.organisation_id is null then
      if new.status <> 'pending_review' or not private.is_verified_student() or new.source_url is null then
        raise exception 'student submissions require verified status, source URL, and moderation';
      end if;
    elsif new.status <> 'draft' or not private.is_organisation_member(new.organisation_id, array['owner','admin','publisher','editor']::public.organisation_permission[]) then
      raise exception 'organisation members may create drafts only';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.created_by <> old.created_by or new.organisation_id is distinct from old.organisation_id then
      raise exception 'opportunity owner and creator are immutable';
    end if;
    if new.eligibility_mode is distinct from old.eligibility_mode then
      if old.status not in ('draft','pending_review')
         or (new.eligibility_mode = 'restricted' and not private.eligibility_is_complete(old.id, new.eligibility_mode))
         or (new.eligibility_mode = 'unrestricted' and exists (select 1 from public.opportunity_eligibility_groups g where g.opportunity_id = old.id)) then
        raise exception 'eligibility mode can only change while a draft or pending submission is complete';
      end if;
    end if;
    if new.status is distinct from old.status then
      if old.status = 'draft' and new.status = 'published' and old.organisation_id is not null
         and private.is_verified_organisation(old.organisation_id)
         and private.is_organisation_member(old.organisation_id, array['owner','admin','publisher']::public.organisation_permission[])
         and private.eligibility_is_complete(old.id, new.eligibility_mode) then
        new.published_at := statement_timestamp();
      elsif old.status = 'pending_review' and new.status in ('published','rejected') and private.can_review() then
        if new.status = 'published' and not private.eligibility_is_complete(old.id, new.eligibility_mode) then
          raise exception 'restricted eligibility requires at least one criterion group';
        end if;
        new.published_at := case when new.status = 'published' then statement_timestamp() else null end;
      elsif old.status = 'published' and new.status in ('cancelled','archived') and old.organisation_id is not null
         and private.is_organisation_member(old.organisation_id, array['owner','admin','publisher']::public.organisation_permission[]) then
        null;
      else
        raise exception 'invalid or unauthorized opportunity lifecycle transition';
      end if;
    end if;
    new.updated_at := statement_timestamp();
    return new;
  end if;
  raise exception 'opportunities are archived rather than deleted';
end; $$;
create trigger guard_opportunity before insert or update or delete on public.opportunities for each row execute function private.guard_opportunity();

create function private.guard_opportunity_submission()
returns trigger language plpgsql set search_path = ''
as $$ declare v_owner uuid; v_creator uuid; v_status public.opportunity_status;
begin
  if auth.uid() is null then return new; end if;
  select organisation_id, created_by, status into v_owner, v_creator, v_status from public.opportunities where id = new.opportunity_id;
  if tg_op = 'INSERT' then
    if new.submitter_id <> (select auth.uid()) or v_owner is not null or v_creator <> new.submitter_id or v_status <> 'pending_review' or new.status <> 'pending_review' then
      raise exception 'submission must point to own pending student opportunity';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if not private.can_review() or new.opportunity_id <> old.opportunity_id or new.submitter_id <> old.submitter_id
       or new.reviewed_by <> (select auth.uid()) or new.status not in ('published','rejected') or old.status <> 'pending_review' then
      raise exception 'only reviewers can make a final moderation decision';
    end if;
    new.reviewed_at := statement_timestamp();
    return new;
  end if;
  raise exception 'submissions are retained for moderation audit';
end; $$;
create trigger guard_opportunity_submission before insert or update or delete on public.opportunity_submissions for each row execute function private.guard_opportunity_submission();

create function private.guard_eligibility_value()
returns trigger language plpgsql set search_path = ''
as $$ declare v_criterion public.eligibility_criterion;
begin
  select criterion into v_criterion from public.opportunity_eligibility_groups where id = new.group_id and opportunity_id = new.opportunity_id;
  if not found or v_criterion = 'custom' then raise exception 'custom eligibility uses its description and has no structured values'; end if;
  if (v_criterion = 'college' and (new.college_id is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state) <> 1))
     or (v_criterion = 'branch' and (new.branch_id is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state) <> 1))
     or (v_criterion = 'academic_year' and (new.academic_year is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state) <> 1))
     or (v_criterion = 'country' and (new.country_code is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state) <> 1))
     or (v_criterion = 'state' and (new.state is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state) <> 1)) then
    raise exception 'eligibility value must match its criterion type';
  end if;
  return new;
end; $$;
create trigger guard_eligibility_value before insert or update on public.opportunity_eligibility for each row execute function private.guard_eligibility_value();

create function private.audit_opportunity_submission()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  if old.status is distinct from new.status then
    insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values ((select auth.uid()), 'opportunity.moderated', 'opportunity_submission', new.id,
      jsonb_build_object('status', new.status, 'opportunity_id', new.opportunity_id));
  end if;
  return new;
end; $$;
revoke all on function private.audit_opportunity_submission() from public, anon, authenticated;
create trigger audit_opportunity_moderation after update on public.opportunity_submissions for each row execute function private.audit_opportunity_submission();

create function private.audit_organisation_membership()
returns trigger language plpgsql security definer set search_path = ''
as $$ declare v_row jsonb;
begin
  v_row := case when tg_op = 'DELETE' then pg_catalog.to_jsonb(old) else pg_catalog.to_jsonb(new) end;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), case when tg_op = 'INSERT' then 'organisation.member_added' when tg_op = 'DELETE' then 'organisation.member_removed' else 'organisation.member_changed' end,
    'organisation_member', (v_row->>'id')::uuid,
    jsonb_build_object('organisation_id',v_row->>'organisation_id','user_id',v_row->>'user_id','permission',v_row->>'permission'));
  if tg_op = 'DELETE' then return old; end if;
  return new;
end; $$;
revoke all on function private.audit_organisation_membership() from public, anon, authenticated;
create trigger audit_organisation_membership after insert or update or delete on public.organisation_members for each row execute function private.audit_organisation_membership();

create function private.audit_opportunity_lifecycle()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  if old.status is distinct from new.status then
    insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values ((select auth.uid()), 'opportunity.status_changed', 'opportunity', new.id,
      jsonb_build_object('from',old.status,'to',new.status,'organisation_id',new.organisation_id));
  end if;
  return new;
end; $$;
revoke all on function private.audit_opportunity_lifecycle() from public, anon, authenticated;
create trigger audit_opportunity_lifecycle after update on public.opportunities for each row execute function private.audit_opportunity_lifecycle();

create function public.moderate_opportunity_submission(p_submission_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_submission public.opportunity_submissions%rowtype;
begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode = '42501'; end if;
  select * into v_submission from public.opportunity_submissions where id = p_submission_id for update;
  if not found or v_submission.status <> 'pending_review' then raise exception 'submission is unavailable for review'; end if;
  update public.opportunities set status = case when p_approve then 'published'::public.opportunity_status else 'rejected'::public.opportunity_status end
    where id = v_submission.opportunity_id and status = 'pending_review';
  if not found then raise exception 'opportunity is not pending review'; end if;
  update public.opportunity_submissions set status = case when p_approve then 'published'::public.opportunity_status else 'rejected'::public.opportunity_status end,
    reviewed_by = (select auth.uid()), reviewed_at = statement_timestamp(), moderation_note = left(p_note, 2000)
    where id = v_submission.id;
end; $$;
revoke all on function public.moderate_opportunity_submission(uuid, boolean, text) from public, anon;
grant execute on function public.moderate_opportunity_submission(uuid, boolean, text) to authenticated;

create function public.publish_organisation_opportunity(p_opportunity_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_organisation_id uuid; v_status public.opportunity_status;
begin
  select organisation_id, status into v_organisation_id, v_status from public.opportunities where id = p_opportunity_id for update;
  if not found or v_organisation_id is null or v_status <> 'draft'
     or not private.is_organisation_member(v_organisation_id, array['owner','admin','publisher']::public.organisation_permission[])
     or not private.is_verified_organisation(v_organisation_id) then
    raise exception 'verified publisher permission required for this draft' using errcode = '42501';
  end if;
  update public.opportunities set status = 'published' where id = p_opportunity_id;
end; $$;
revoke all on function public.publish_organisation_opportunity(uuid) from public, anon;
grant execute on function public.publish_organisation_opportunity(uuid) to authenticated;

-- Signup creates only the baseline student role. Elevated roles and organization memberships have no client write grants.
-- Table and column grants are restrictive even when a row policy would otherwise match.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated;

do $$ declare t text;
begin
  for t in select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'
  loop execute format('alter table public.%I enable row level security', t); end loop;
end $$;

-- Common updated_at triggers.
create trigger profiles_touch before update on public.profiles for each row execute function private.touch_updated_at();
create trigger student_profiles_touch before update on public.student_profiles for each row execute function private.touch_updated_at();
create trigger organisations_touch before update on public.organisations for each row execute function private.touch_updated_at();

-- Current-user helpers are callable from RLS but are not exposed through the Supabase Data API schema list.
revoke all on function private.has_role(public.app_role) from public, anon;
revoke all on function private.is_verified_student() from public, anon;
revoke all on function private.is_verified_organisation(uuid) from public, anon;
revoke all on function private.is_organisation_member(uuid, public.organisation_permission[]) from public, anon;
revoke all on function private.can_review() from public, anon;
grant execute on function private.has_role(public.app_role), private.is_verified_student(), private.is_verified_organisation(uuid), private.is_organisation_member(uuid, public.organisation_permission[]), private.can_review() to authenticated;

-- Explicit SELECT and narrow mutation grants.
grant select on public.profiles, public.user_roles, public.colleges, public.academic_branches, public.student_profiles,
  public.organisations, public.organisation_members, public.categories, public.interests, public.student_interests,
  public.opportunities, public.opportunity_eligibility_groups, public.opportunity_eligibility,
  public.opportunity_submissions, public.saved_opportunities, public.notification_preferences,
  public.notifications, public.reports, public.audit_logs to authenticated;
grant select (user_id, status, submitted_at, reviewed_at, expires_at, created_at, updated_at) on public.student_verifications to authenticated;
grant select (organisation_id, status, submitted_at, reviewed_at, expires_at, created_at, updated_at) on public.organiser_verifications to authenticated;
grant insert (user_id, display_name, avatar_path, bio) on public.profiles to authenticated;
grant update (display_name, avatar_path, bio) on public.profiles to authenticated;
grant insert (user_id, college_id, branch_id, academic_year, graduation_year) on public.student_profiles to authenticated;
grant update (college_id, branch_id, academic_year, graduation_year) on public.student_profiles to authenticated;
grant insert (user_id, status, document_path) on public.student_verifications to authenticated;
grant update (status, document_path) on public.student_verifications to authenticated;
grant insert (name, website_url, country_code, created_by) on public.organisations to authenticated;
grant update (name, website_url, country_code) on public.organisations to authenticated;
grant insert (organisation_id, status, document_path) on public.organiser_verifications to authenticated;
grant update (status, document_path) on public.organiser_verifications to authenticated;
grant insert (user_id, interest_id) on public.student_interests to authenticated;
grant delete on public.student_interests to authenticated;
grant insert (title, description, organisation_id, category_id, created_by, status, eligibility_mode, participation_format, country_code, state, city, venue, banner_path, starts_at, ends_at, registration_deadline, registration_url, source_url, registration_fee, currency_code, prize_information, participation_mode, minimum_team_size, maximum_team_size) on public.opportunities to authenticated;
grant update (title, description, category_id, eligibility_mode, participation_format, country_code, state, city, venue, banner_path, starts_at, ends_at, registration_deadline, registration_url, source_url, registration_fee, currency_code, prize_information, participation_mode, minimum_team_size, maximum_team_size) on public.opportunities to authenticated;
grant insert (group_id, opportunity_id, college_id, branch_id, academic_year, country_code, state) on public.opportunity_eligibility to authenticated;
grant insert (opportunity_id, criterion, operator, description) on public.opportunity_eligibility_groups to authenticated;
grant insert (opportunity_id, submitter_id, status) on public.opportunity_submissions to authenticated;
grant insert (user_id, opportunity_id) on public.saved_opportunities to authenticated;
grant delete on public.saved_opportunities to authenticated;
grant update (email_enabled, push_enabled, deadline_reminders_enabled, reminder_lead_hours) on public.notification_preferences to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert (reporter_id, opportunity_id, reported_organisation_id, reason_code, description) on public.reports to authenticated;

-- No anonymous table access. Only verified students can see active discovery rows and taxonomy.
create policy profile_self_select on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy profile_self_insert on public.profiles for insert to authenticated with check (user_id = (select auth.uid()));
create policy profile_self_update on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy user_role_self_read on public.user_roles for select to authenticated using (user_id = (select auth.uid()) or private.has_role('administrator'));
create policy college_verified_read on public.colleges for select to authenticated using (private.has_role('student') or private.can_review());
create policy branch_verified_read on public.academic_branches for select to authenticated using (private.has_role('student') or private.can_review());
create policy student_profile_self_read on public.student_profiles for select to authenticated using (user_id = (select auth.uid()) or private.can_review());
create policy student_profile_self_write on public.student_profiles for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy student_verification_self_or_review_select on public.student_verifications for select to authenticated using (user_id = (select auth.uid()) or private.can_review());
create policy student_verification_self_insert on public.student_verifications for insert to authenticated with check (user_id = (select auth.uid()));
create policy student_verification_self_update on public.student_verifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy student_verification_review_update on public.student_verifications for update to authenticated using (private.can_review()) with check (private.can_review());
create policy organisations_member_read on public.organisations for select to authenticated using (
  private.is_verified_student() or private.can_review() or private.is_organisation_member(id, array['owner','admin','publisher','editor','viewer']::public.organisation_permission[])
);
create policy organisations_verified_student_create on public.organisations for insert to authenticated with check (created_by = (select auth.uid()));
create policy organisations_admin_update on public.organisations for update to authenticated using (
  private.is_organisation_member(id, array['owner','admin']::public.organisation_permission[])
) with check (private.is_organisation_member(id, array['owner','admin']::public.organisation_permission[]));
create policy organisation_member_read on public.organisation_members for select to authenticated using (user_id = (select auth.uid()) or private.can_review());
create policy organiser_verification_read on public.organiser_verifications for select to authenticated using (
  private.can_review() or private.is_organisation_member(organisation_id, array['owner','admin']::public.organisation_permission[])
);
create policy organiser_verification_submit on public.organiser_verifications for insert to authenticated with check (
  private.is_organisation_member(organisation_id, array['owner','admin']::public.organisation_permission[])
);
create policy organiser_verification_resubmit on public.organiser_verifications for update to authenticated using (
  private.is_organisation_member(organisation_id, array['owner','admin']::public.organisation_permission[])
) with check (private.is_organisation_member(organisation_id, array['owner','admin']::public.organisation_permission[]));
create policy organiser_verification_review on public.organiser_verifications for update to authenticated using (private.can_review()) with check (private.can_review());
create policy category_verified_read on public.categories for select to authenticated using (is_active and private.is_verified_student());
create policy interest_verified_read on public.interests for select to authenticated using (is_active and private.has_role('student'));
create policy student_interest_self_all on public.student_interests for all to authenticated using (user_id = (select auth.uid()) and private.has_role('student')) with check (user_id = (select auth.uid()) and private.has_role('student'));
create policy opportunity_read on public.opportunities for select to authenticated using (
  private.can_review()
  or (status = 'published' and registration_deadline > statement_timestamp() and (ends_at is null or ends_at > statement_timestamp()) and private.is_verified_student() and private.is_student_eligible_for_opportunity(id)
      and ((organisation_id is not null and private.is_verified_organisation(organisation_id)) or (organisation_id is null and source_url is not null)))
  or (organisation_id is not null and private.is_organisation_member(organisation_id, array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]))
  or (created_by = (select auth.uid()) and organisation_id is null)
);
create policy opportunity_insert on public.opportunities for insert to authenticated with check (created_by = (select auth.uid()));
create policy opportunity_update on public.opportunities for update to authenticated using (
  (organisation_id is not null and private.is_organisation_member(organisation_id, array['owner','admin','publisher','editor']::public.organisation_permission[]))
  or (created_by = (select auth.uid()) and organisation_id is null and status = 'pending_review')
) with check (
  (organisation_id is not null and private.is_organisation_member(organisation_id, array['owner','admin','publisher','editor']::public.organisation_permission[]))
  or (created_by = (select auth.uid()) and organisation_id is null and status = 'pending_review')
);
create policy eligibility_groups_read on public.opportunity_eligibility_groups for select to authenticated using (
  private.can_review() or exists (select 1 from public.opportunities o where o.id = opportunity_id and (
    (o.status = 'published' and o.registration_deadline > statement_timestamp() and (o.ends_at is null or o.ends_at > statement_timestamp()) and private.is_verified_student() and private.is_student_eligible_for_opportunity(o.id) and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id)) or (o.organisation_id is null and o.source_url is not null)))
    or o.created_by = (select auth.uid()) or (o.organisation_id is not null and private.is_organisation_member(o.organisation_id, array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]))))
);
create policy eligibility_groups_insert on public.opportunity_eligibility_groups for insert to authenticated with check (
  exists (select 1 from public.opportunities o where o.id = opportunity_id and o.created_by = (select auth.uid()) and o.status in ('draft','pending_review'))
);
create policy eligibility_read on public.opportunity_eligibility for select to authenticated using (
  private.can_review() or exists (select 1 from public.opportunities o where o.id = opportunity_id and (
    (o.status = 'published' and o.registration_deadline > statement_timestamp() and (o.ends_at is null or o.ends_at > statement_timestamp()) and private.is_verified_student() and private.is_student_eligible_for_opportunity(o.id) and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id)) or (o.organisation_id is null and o.source_url is not null)))
    or o.created_by = (select auth.uid()) or (o.organisation_id is not null and private.is_organisation_member(o.organisation_id, array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]))))
);
create policy eligibility_insert on public.opportunity_eligibility for insert to authenticated with check (
  exists (select 1 from public.opportunities o where o.id = opportunity_id and o.created_by = (select auth.uid()) and o.status in ('draft','pending_review'))
);
create policy submission_self_or_review_read on public.opportunity_submissions for select to authenticated using (submitter_id = (select auth.uid()) or private.can_review());
create policy submission_student_insert on public.opportunity_submissions for insert to authenticated with check (submitter_id = (select auth.uid()));
create policy submission_review_update on public.opportunity_submissions for update to authenticated using (private.can_review()) with check (private.can_review());
create policy saved_opportunity_self on public.saved_opportunities for all to authenticated using (user_id = (select auth.uid()) and private.is_verified_student()) with check (user_id = (select auth.uid()) and private.is_verified_student());
create policy notification_preferences_self on public.notification_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy notification_preferences_self_update on public.notification_preferences for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_self on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_self_update on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy reports_insert_self on public.reports for insert to authenticated with check (reporter_id = (select auth.uid()));
create policy reports_self_read on public.reports for select to authenticated using (reporter_id = (select auth.uid()) or private.can_review());
create policy reports_review_update on public.reports for update to authenticated using (private.can_review()) with check (private.can_review());
create policy audit_reviewer_read on public.audit_logs for select to authenticated using (private.can_review());

create view public.active_opportunities with (security_invoker = true) as
select o.* from public.opportunities o
where o.status = 'published'
  and o.registration_deadline > statement_timestamp()
  and (o.ends_at is null or o.ends_at > statement_timestamp())
  and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id))
       or (o.organisation_id is null and o.source_url is not null));
revoke all on public.active_opportunities from anon, authenticated;
grant select on public.active_opportunities to authenticated;

-- Supabase Storage enables RLS on storage.objects in its managed schema migration.
-- Do not ALTER this managed table here. These policies use its existing RLS boundary.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('student-verification', 'student-verification', false, 10485760, array['image/jpeg','image/png','application/pdf']),
  ('organisation-verification', 'organisation-verification', false, 10485760, array['image/jpeg','image/png','application/pdf']),
  ('opportunity-banners', 'opportunity-banners', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create function private.can_upload_student_document(p_object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.student_verifications v
  where v.user_id = (select auth.uid()) and v.status = 'pending_review'
    and v.document_path = p_object_name and v.retention_delete_at > statement_timestamp()
    and (storage.foldername(p_object_name))[1] = (select auth.uid())::text
); $$;
create function private.can_read_student_document(p_object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.student_verifications v
  where v.document_path = p_object_name and v.retention_delete_at > statement_timestamp()
    and ((v.user_id = (select auth.uid()) and (storage.foldername(p_object_name))[1] = (select auth.uid())::text) or private.can_review())
); $$;
create function private.can_upload_organisation_document(p_object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.organiser_verifications v
  where v.organisation_id::text = (storage.foldername(p_object_name))[1] and v.status = 'pending_review'
    and v.document_path = p_object_name and v.retention_delete_at > statement_timestamp()
    and private.is_organisation_member(v.organisation_id, array['owner','admin']::public.organisation_permission[])
); $$;
create function private.can_read_organisation_document(p_object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.organiser_verifications v
  where v.document_path = p_object_name and v.retention_delete_at > statement_timestamp()
    and (private.can_review() or private.is_organisation_member(v.organisation_id, array['owner','admin']::public.organisation_permission[]))
); $$;
revoke all on function private.can_upload_student_document(text), private.can_read_student_document(text), private.can_upload_organisation_document(text), private.can_read_organisation_document(text) from public, anon;
grant execute on function private.can_upload_student_document(text), private.can_read_student_document(text), private.can_upload_organisation_document(text), private.can_read_organisation_document(text) to authenticated;

create policy student_verification_upload_own on storage.objects for insert to authenticated with check (
  bucket_id = 'student-verification' and private.can_upload_student_document(name)
);
create policy student_verification_read_own_or_reviewer on storage.objects for select to authenticated using (
  bucket_id = 'student-verification' and private.can_read_student_document(name)
);
create policy student_verification_delete_own_or_reviewer on storage.objects for delete to authenticated using (
  bucket_id = 'student-verification' and ((storage.foldername(name))[1] = (select auth.uid())::text or private.can_review())
);
create policy organisation_verification_upload_member on storage.objects for insert to authenticated with check (
  bucket_id = 'organisation-verification' and private.can_upload_organisation_document(name)
);
create policy organisation_verification_read_member_or_reviewer on storage.objects for select to authenticated using (
  bucket_id = 'organisation-verification' and private.can_read_organisation_document(name)
);
create policy organisation_verification_delete_member_or_reviewer on storage.objects for delete to authenticated using (
  bucket_id = 'organisation-verification' and (
    private.can_review() or private.is_organisation_member(((storage.foldername(name))[1])::uuid, array['owner','admin']::public.organisation_permission[])
  )
);
create policy opportunity_banner_upload_verified_organisation on storage.objects for insert to authenticated with check (
  bucket_id = 'opportunity-banners'
  and private.is_verified_organisation(((storage.foldername(name))[1])::uuid)
  and private.is_organisation_member(((storage.foldername(name))[1])::uuid, array['owner','admin','publisher','editor']::public.organisation_permission[])
  and exists (select 1 from public.opportunities o where o.organisation_id = ((storage.foldername(name))[1])::uuid and o.created_by = (select auth.uid()) and o.banner_path = name)
);
create policy opportunity_banner_read_verified_student on storage.objects for select to authenticated using (
  bucket_id = 'opportunity-banners' and private.is_verified_student()
  and private.is_student_eligible_for_opportunity((select o.id from public.opportunities o where o.banner_path = name))
  and exists (select 1 from public.opportunities o where o.banner_path = name and o.status = 'published' and o.registration_deadline > statement_timestamp() and (o.ends_at is null or o.ends_at > statement_timestamp()) and private.is_verified_organisation(o.organisation_id))
);
create policy opportunity_banner_manage_own on storage.objects for delete to authenticated using (
  bucket_id = 'opportunity-banners' and private.is_organisation_member(((storage.foldername(name))[1])::uuid, array['owner','admin','publisher']::public.organisation_permission[])
);

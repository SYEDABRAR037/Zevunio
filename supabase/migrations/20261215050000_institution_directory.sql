-- Institution directory search, general programme options, request review and drafts.
-- AISHE's live portal does not grant redistribution rights, so the separately
-- maintained reference CSV records its own source and licence review status.

create extension if not exists pg_trgm with schema extensions;

alter table public.colleges
  add column district text,
  add column institution_type text,
  add column ownership_type text,
  add column aishe_code text,
  add column source_system text,
  add column source_institution_id text,
  add column source_name text,
  add column source_references text[] not null default array[]::text[],
  add column source_updated_at date,
  add column source_checked_at date,
  add column source_license_status text not null default 'unknown',
  add column affiliating_university_id uuid references public.colleges(id) on delete set null,
  add constraint colleges_institution_type check (
    institution_type is null or institution_type in ('college','university','institute','standalone','other')
  ),
  add constraint colleges_ownership_type check (
    ownership_type is null or ownership_type in ('government','private','aided','other')
  ),
  add constraint colleges_aishe_code check (
    aishe_code is null or aishe_code ~ '^[CUS]-[A-Z0-9-]{2,30}$'
  ),
  add constraint colleges_source_system check (source_system is null or char_length(source_system) between 2 and 80),
  add constraint colleges_source_institution_id check (source_institution_id is null or char_length(source_institution_id) between 2 and 100),
  add constraint colleges_source_name check (source_name is null or char_length(source_name) between 2 and 200),
  add constraint colleges_source_references check (cardinality(source_references) <= 5),
  add constraint colleges_source_license_status check (
    source_license_status in ('ogd-license-india','permission-review-required','permission-required','unknown')
  );

create unique index colleges_aishe_code_unique_idx on public.colleges(aishe_code) where aishe_code is not null;
create unique index colleges_source_record_unique_idx on public.colleges(source_system, source_institution_id)
  where source_system is not null and source_institution_id is not null;
create index colleges_name_trgm_idx on public.colleges using gin (lower(name) extensions.gin_trgm_ops) where is_active;
create index colleges_district_location_idx on public.colleges(country_code, state, district, city) where is_active;

create table public.college_aliases (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges(id) on delete cascade,
  alias text not null check (char_length(btrim(alias)) between 2 and 120),
  source_name text not null check (char_length(source_name) between 2 and 200),
  source_url text not null check (source_url ~ '^https://[^[:space:]]+$'),
  created_at timestamptz not null default now(),
  unique (college_id, alias)
);
create unique index college_aliases_normalized_unique_idx on public.college_aliases(lower(btrim(alias)));
create index college_aliases_search_idx on public.college_aliases using gin (lower(alias) extensions.gin_trgm_ops);
alter table public.college_aliases enable row level security;
revoke all on table public.college_aliases from public, anon, authenticated;
grant select on public.college_aliases to authenticated;
create policy college_aliases_student_read on public.college_aliases for select to authenticated
  using (private.has_role('student') or private.can_review());

alter table public.academic_branches alter column college_id drop not null;
alter table public.academic_branches
  add column discipline text not null default 'other',
  add column duration_years smallint,
  add column is_active boolean not null default true,
  add column source_url text check (source_url is null or source_url ~ '^https://[^[:space:]]+$'),
  add column source_checked_at date,
  add constraint academic_branches_discipline check (
    discipline in ('engineering','science','commerce','arts','management','law','medicine','design','architecture','education','humanities','other')
  ),
  add constraint academic_branches_duration check (duration_years is null or duration_years between 1 and 8);
create unique index academic_branches_general_name_unique_idx on public.academic_branches(lower(btrim(name))) where college_id is null;
create index academic_branches_name_trgm_idx on public.academic_branches using gin (lower(name) extensions.gin_trgm_ops) where is_active;
create index academic_branches_general_idx on public.academic_branches(discipline, name) where is_active and college_id is null;
create unique index academic_branches_institution_name_unique_idx on public.academic_branches(college_id, lower(btrim(name))) where college_id is not null;

alter table public.student_profiles drop constraint student_profiles_branch_id_college_id_fkey;
alter table public.student_profiles drop constraint student_profiles_verified_branch_id_verified_college_id_fkey;
alter table public.student_profiles
  add constraint student_profiles_branch_id_fkey foreign key (branch_id) references public.academic_branches(id) on delete set null,
  add constraint student_profiles_verified_branch_id_fkey foreign key (verified_branch_id) references public.academic_branches(id) on delete restrict;

insert into public.academic_branches(college_id,name,discipline,duration_years)
values
  (null,'Bachelor of Arts','arts',4),
  (null,'Bachelor of Commerce','commerce',4),
  (null,'Bachelor of Science','science',4),
  (null,'Bachelor of Business Administration','management',4),
  (null,'Bachelor of Laws','law',3),
  (null,'Bachelor of Medicine and Bachelor of Surgery','medicine',5),
  (null,'Bachelor of Design','design',4),
  (null,'Bachelor of Engineering','engineering',4),
  (null,'Bachelor of Technology','engineering',4),
  (null,'Bachelor of Architecture','architecture',5),
  (null,'Bachelor of Education','education',2),
  (null,'Bachelor of Social Work','humanities',4),
  (null,'Master of Arts','arts',2),
  (null,'Master of Commerce','commerce',2),
  (null,'Master of Science','science',2),
  (null,'Master of Business Administration','management',2),
  (null,'Master of Laws','law',1),
  (null,'Master of Design','design',2),
  (null,'Master of Technology','engineering',2),
  (null,'Doctor of Philosophy','other',6)
on conflict do nothing;

create or replace function public.search_colleges(p_query text, p_limit integer default 12, p_offset integer default 0)
returns table (
  id uuid, name text, city text, district text, state text, institution_type text,
  ownership_type text, aishe_code text, relevance real
)
language sql stable set search_path = ''
as $$
  with query_value as (
    select btrim(coalesce(p_query, '')) as raw, lower(btrim(coalesce(p_query, ''))) as normalized
  ), ranked as (
    select c.id, c.name, c.city, c.district, c.state, c.institution_type, c.ownership_type, c.aishe_code,
      greatest(
        case when lower(c.name) = q.normalized then 100.0 else 0.0 end,
        case when lower(c.name) like q.normalized || '%' then 90.0 else 0.0 end,
        case when lower(c.name) like '%' || q.normalized || '%' then 80.0 else 0.0 end,
        case when c.city is not null and lower(c.city) like '%' || q.normalized || '%' then 70.0 else 0.0 end,
        case when c.district is not null and lower(c.district) like '%' || q.normalized || '%' then 68.0 else 0.0 end,
        case when c.state is not null and lower(c.state) like '%' || q.normalized || '%' then 65.0 else 0.0 end,
        coalesce((select max(case when lower(a.alias) = q.normalized then 88.0
                            when lower(a.alias) like q.normalized || '%' then 78.0
                            when lower(a.alias) like '%' || q.normalized || '%' then 72.0
                            else extensions.similarity(q.normalized, lower(a.alias)) * 60.0 end)
                  from public.college_aliases a where a.college_id = c.id), 0.0),
        extensions.similarity(q.normalized, lower(c.name)) * 60.0
      )::real as rank_score
    from public.colleges c cross join query_value q
    where c.is_active and char_length(q.normalized) between 2 and 80 and (
      lower(c.name) like '%' || q.normalized || '%'
      or lower(c.name) operator(extensions.%) q.normalized
      or lower(coalesce(c.city,'')) like '%' || q.normalized || '%'
      or lower(coalesce(c.district,'')) like '%' || q.normalized || '%'
      or lower(coalesce(c.state,'')) like '%' || q.normalized || '%'
      or exists (select 1 from public.college_aliases a where a.college_id = c.id and (
        lower(a.alias) like '%' || q.normalized || '%' or lower(a.alias) operator(extensions.%) q.normalized
      ))
    )
  )
  select r.id, r.name, r.city, r.district, r.state, r.institution_type, r.ownership_type, r.aishe_code, r.rank_score
  from ranked r order by r.rank_score desc, r.name
  limit greatest(1, least(coalesce(p_limit, 12), 20)) offset greatest(0, least(coalesce(p_offset, 0), 1000));
$$;
revoke all on function public.search_colleges(text, integer, integer) from public, anon;
grant execute on function public.search_colleges(text, integer, integer) to authenticated;

create or replace function public.search_academic_branches(p_query text, p_college_id uuid default null)
returns table (id uuid, college_id uuid, name text, discipline text, duration_years smallint, is_general boolean)
language sql stable set search_path = ''
as $$
  with query_value as (select lower(btrim(coalesce(p_query,''))) as normalized)
  select b.id, b.college_id, b.name, b.discipline, b.duration_years, b.college_id is null
  from public.academic_branches b cross join query_value q
  where b.is_active and (b.college_id = p_college_id or b.college_id is null)
    and char_length(q.normalized) between 2 and 80
    and (lower(b.name) like '%' || q.normalized || '%' or lower(b.name) operator(extensions.%) q.normalized)
  order by case when lower(b.name) = q.normalized then 0 when b.college_id = p_college_id then 1 else 2 end,
    extensions.similarity(q.normalized, lower(b.name)) desc, b.name
  limit 25;
$$;
revoke all on function public.search_academic_branches(text, uuid) from public, anon;
grant execute on function public.search_academic_branches(text, uuid) to authenticated;

create table public.academic_programme_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  college_id uuid not null references public.colleges(id) on delete restrict,
  proposed_name text not null check (char_length(btrim(proposed_name)) between 3 and 160),
  discipline text not null check (discipline in ('engineering','science','commerce','arts','management','law','medicine','design','architecture','education','humanities','other')),
  status text not null default 'pending_review' check (status in ('pending_review','accepted','rejected')),
  resulting_branch_id uuid references public.academic_branches(id) on delete set null,
  source_url text check (source_url is null or source_url ~ '^https://[^[:space:]]+$'),
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint academic_programme_request_review_state check (
    (status = 'pending_review' and reviewed_by is null and reviewed_at is null)
    or (status in ('accepted','rejected') and reviewed_by is not null and reviewed_at is not null)
  )
);
create index academic_programme_requests_review_idx on public.academic_programme_requests(status, created_at) where status = 'pending_review';
create index academic_programme_requests_requester_idx on public.academic_programme_requests(requester_id, created_at desc);
create unique index academic_programme_requests_duplicate_pending_idx
  on public.academic_programme_requests(college_id, lower(btrim(proposed_name))) where status = 'pending_review';
alter table public.academic_programme_requests enable row level security;
revoke all on public.academic_programme_requests from public, anon, authenticated;
grant select on public.academic_programme_requests to authenticated;
create policy academic_programme_requests_owner_or_reviewer_read on public.academic_programme_requests for select to authenticated
  using ((private.has_role('student') and requester_id = (select auth.uid())) or private.can_review());

create function public.submit_academic_programme_request(p_college_id uuid, p_name text, p_discipline text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid()); v_request_id uuid;
begin
  if v_user_id is null or not private.has_role('student') then raise exception 'student account required' using errcode = '42501'; end if;
  if p_college_id is null or p_name is null or char_length(btrim(p_name)) not between 3 and 160
     or p_discipline not in ('engineering','science','commerce','arts','management','law','medicine','design','architecture','education','humanities','other') then
    raise exception 'programme request details are invalid';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text, 3));
  if not exists (select 1 from public.colleges c where c.id = p_college_id and c.is_active) then raise exception 'select an active institution'; end if;
  if exists (select 1 from public.academic_branches b where b.is_active and lower(btrim(b.name)) = lower(btrim(p_name))
      and (b.college_id = p_college_id or b.college_id is null)) then raise exception 'this programme is already listed'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_college_id::text || '|' || lower(btrim(p_name)), 4));
  if exists (select 1 from public.academic_programme_requests r where r.status = 'pending_review'
      and r.college_id = p_college_id and lower(btrim(r.proposed_name)) = lower(btrim(p_name))) then
    raise exception 'a matching programme request is already under review';
  end if;
  if exists (select 1 from public.academic_programme_requests r where r.requester_id = v_user_id
      and r.created_at > statement_timestamp() - interval '24 hours') then raise exception 'a programme request was already submitted recently'; end if;
  insert into public.academic_programme_requests(requester_id,college_id,proposed_name,discipline)
  values(v_user_id,p_college_id,btrim(p_name),p_discipline) returning id into v_request_id;
  return v_request_id;
end; $$;
revoke all on function public.submit_academic_programme_request(uuid,text,text) from public, anon;
grant execute on function public.submit_academic_programme_request(uuid,text,text) to authenticated;

create function public.review_academic_programme_request(
  p_request_id uuid, p_decision text, p_source_url text default null,
  p_duration_years smallint default null, p_decision_note text default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_request public.academic_programme_requests%rowtype; v_branch_id uuid;
begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode = '42501'; end if;
  if p_decision not in ('accepted','rejected') or (p_decision_note is not null and char_length(p_decision_note) > 500)
     or (p_decision = 'accepted' and (p_source_url is null or p_source_url !~ '^https://[^[:space:]]+$'
       or p_duration_years is null or p_duration_years not between 1 and 8)) then raise exception 'programme review decision is invalid'; end if;
  select * into v_request from public.academic_programme_requests where id = p_request_id for update;
  if not found or v_request.status <> 'pending_review' then raise exception 'programme request is no longer pending'; end if;
  if p_decision = 'accepted' then
    insert into public.academic_branches(college_id,name,discipline,duration_years,is_active,source_url,source_checked_at)
    values(v_request.college_id,v_request.proposed_name,v_request.discipline,p_duration_years,true,p_source_url,current_date)
    returning id into v_branch_id;
  end if;
  update public.academic_programme_requests set status=p_decision,resulting_branch_id=v_branch_id,source_url=p_source_url,
    decision_note=nullif(btrim(p_decision_note),''),reviewed_by=(select auth.uid()),reviewed_at=statement_timestamp()
    where id=p_request_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values((select auth.uid()),'academic_programme_request.reviewed','academic_programme_request',p_request_id,
    jsonb_build_object('decision',p_decision,'branch_id',v_branch_id,'college_id',v_request.college_id));
  return v_branch_id;
end; $$;
revoke all on function public.review_academic_programme_request(uuid,text,text,smallint,text) from public, anon;
grant execute on function public.review_academic_programme_request(uuid,text,text,smallint,text) to authenticated;

create or replace function private.persist_student_onboarding(
  p_display_name text, p_college_id uuid, p_branch_id uuid, p_academic_year smallint,
  p_graduation_year smallint, p_interest_ids uuid[], p_adult_pilot_attested boolean
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_existing public.student_profiles%rowtype;
  v_exists boolean;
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
     or cardinality(v_interests) > 12 or array_position(v_interests, null) is not null
     or cardinality(v_interests) <> (select count(distinct i) from unnest(v_interests) as i) then
    raise exception 'onboarding details are invalid';
  end if;
  if not exists (
    select 1 from public.academic_branches b join public.colleges c on c.id = p_college_id
    where b.id = p_branch_id and (b.college_id = p_college_id or b.college_id is null) and c.is_active
  ) then raise exception 'select an active college and a listed programme'; end if;
  if cardinality(v_interests) > 0 and (
    select count(*) from public.interests i where i.id = any(v_interests) and i.is_active
  ) <> cardinality(v_interests) then raise exception 'one or more interests are unavailable'; end if;

  insert into public.profiles(user_id, display_name) values (v_user_id, btrim(p_display_name))
    on conflict (user_id) do update set display_name = excluded.display_name;
  select * into v_existing from public.student_profiles where user_id = v_user_id for update;
  v_exists := found;
  select exists (select 1 from public.student_verifications v where v.user_id = v_user_id
    and v.status = 'approved' and v.expires_at > statement_timestamp()) into v_active_approval;
  if v_exists then
    v_academic_change := v_existing.college_id is distinct from p_college_id
      or v_existing.branch_id is distinct from p_branch_id
      or v_existing.academic_year is distinct from p_academic_year
      or v_existing.graduation_year is distinct from p_graduation_year;
    update public.student_profiles set college_id = p_college_id, branch_id = p_branch_id,
      academic_year = p_academic_year, graduation_year = p_graduation_year,
      adult_pilot_attested_at = case when p_adult_pilot_attested then coalesce(adult_pilot_attested_at, statement_timestamp()) else adult_pilot_attested_at end,
      adult_pilot_policy_version = case when p_adult_pilot_attested then 'adult-only-pilot-v1' else adult_pilot_policy_version end,
      academic_reverification_required_at = case when v_active_approval and v_academic_change
        then coalesce(academic_reverification_required_at, statement_timestamp()) else academic_reverification_required_at end,
      updated_at = statement_timestamp() where user_id = v_user_id;
  else
    insert into public.student_profiles(user_id,college_id,branch_id,academic_year,graduation_year,adult_pilot_attested_at,adult_pilot_policy_version)
    values (v_user_id,p_college_id,p_branch_id,p_academic_year,p_graduation_year,
      case when p_adult_pilot_attested then statement_timestamp() else null end,
      case when p_adult_pilot_attested then 'adult-only-pilot-v1' else null end);
  end if;
  if v_active_approval and v_academic_change then
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_user_id,'student.academic_reverification_required','student_profile',v_user_id,'{"source":"student_onboarding"}'::jsonb);
  end if;
  delete from public.student_interests where user_id = v_user_id;
  insert into public.student_interests(user_id,interest_id) select v_user_id,i from unnest(v_interests) as i;
end;
$$;
revoke all on function private.persist_student_onboarding(text,uuid,uuid,smallint,smallint,uuid[],boolean) from public, anon, authenticated;

create or replace function public.save_student_onboarding(
  p_display_name text, p_college_id uuid, p_branch_id uuid, p_academic_year smallint,
  p_graduation_year smallint, p_interest_ids uuid[], p_adult_pilot_attested boolean
)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  if p_adult_pilot_attested is distinct from true then raise exception 'pilot acknowledgement is required'; end if;
  perform private.persist_student_onboarding(p_display_name,p_college_id,p_branch_id,p_academic_year,p_graduation_year,p_interest_ids,true);
end; $$;
revoke all on function public.save_student_onboarding(text,uuid,uuid,smallint,smallint,uuid[],boolean) from public, anon;
grant execute on function public.save_student_onboarding(text,uuid,uuid,smallint,smallint,uuid[],boolean) to authenticated;

create function public.save_student_onboarding_draft(
  p_display_name text, p_college_id uuid, p_branch_id uuid, p_academic_year smallint,
  p_graduation_year smallint, p_interest_ids uuid[] default array[]::uuid[]
)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  perform private.persist_student_onboarding(p_display_name,p_college_id,p_branch_id,p_academic_year,p_graduation_year,p_interest_ids,false);
end; $$;
revoke all on function public.save_student_onboarding_draft(text,uuid,uuid,smallint,smallint,uuid[]) from public, anon;
grant execute on function public.save_student_onboarding_draft(text,uuid,uuid,smallint,smallint,uuid[]) to authenticated;

create or replace function public.submit_college_request(
  p_name text, p_state text, p_city text, p_website_url text default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid()); v_request_id uuid;
begin
  if v_user_id is null or not private.has_role('student') then raise exception 'student account required' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text, 0));
  if p_name is null or char_length(btrim(p_name)) not between 3 and 200
     or p_state is null or char_length(btrim(p_state)) not between 2 and 100
     or p_city is null or char_length(btrim(p_city)) not between 2 and 100
     or (p_website_url is not null and p_website_url !~ '^https://[^[:space:]]+$') then raise exception 'college request details are invalid'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(lower(btrim(p_name)) || '|' || lower(btrim(p_city)) || '|' || lower(btrim(p_state)), 2));
  if exists (select 1 from public.colleges c where c.is_active and lower(btrim(c.name)) = lower(btrim(p_name))
      and lower(coalesce(c.city,'')) = lower(btrim(p_city)) and lower(coalesce(c.state,'')) = lower(btrim(p_state))) then
    raise exception 'this institution is already listed';
  end if;
  if exists (select 1 from public.college_requests r where r.status = 'pending_review'
      and lower(btrim(r.proposed_name)) = lower(btrim(p_name)) and lower(btrim(r.city)) = lower(btrim(p_city))
      and lower(btrim(r.state)) = lower(btrim(p_state))) then raise exception 'a matching institution request is already under review'; end if;
  if exists (select 1 from public.college_requests r where r.requester_id = v_user_id
      and r.created_at > statement_timestamp() - interval '24 hours') then raise exception 'a college request was already submitted recently'; end if;
  insert into public.college_requests(requester_id,proposed_name,state,city,website_url)
  values(v_user_id,btrim(p_name),btrim(p_state),btrim(p_city),nullif(btrim(p_website_url),'')) returning id into v_request_id;
  return v_request_id;
end; $$;
revoke all on function public.submit_college_request(text,text,text,text) from public, anon;
grant execute on function public.submit_college_request(text,text,text,text) to authenticated;

alter table public.college_requests
  add column merged_into_college_id uuid references public.colleges(id) on delete set null,
  add column decision_note text check (decision_note is null or char_length(decision_note) <= 500);
create unique index college_requests_duplicate_pending_idx on public.college_requests(lower(btrim(proposed_name)),lower(btrim(state)),lower(btrim(city))) where status = 'pending_review';

create function public.review_college_request(
  p_request_id uuid, p_decision text, p_source_url text default null,
  p_merge_into_college_id uuid default null, p_institution_type text default 'college', p_decision_note text default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_request public.college_requests%rowtype; v_college_id uuid;
begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode = '42501'; end if;
  if p_decision is null or p_decision not in ('accepted','rejected') or (p_decision = 'accepted' and p_institution_type not in ('college','university','institute','standalone','other'))
     or (p_decision_note is not null and char_length(p_decision_note) > 500) then raise exception 'review decision is invalid'; end if;
  select * into v_request from public.college_requests where id = p_request_id for update;
  if not found or v_request.status <> 'pending_review' then raise exception 'institution request is no longer pending'; end if;
  if p_decision = 'accepted' then
    if p_merge_into_college_id is not null then
      select id into v_college_id from public.colleges where id = p_merge_into_college_id and is_active for update;
      if not found then raise exception 'select an active institution to merge into'; end if;
    else
      if p_source_url is null or p_source_url !~ '^https://[^[:space:]]+$' then raise exception 'an authoritative HTTPS source is required before approval'; end if;
      insert into public.colleges(name,country_code,state,city,website_url,institution_type,source_system,source_name,source_references,source_updated_at,source_checked_at,source_license_status)
      values(v_request.proposed_name,'IN',v_request.state,v_request.city,v_request.website_url,p_institution_type,
        'reviewer-curated','Reviewer-verified institution source',array[p_source_url],null,current_date,'permission-review-required')
      on conflict (name,city,state,country_code) do update set
        website_url = coalesce(excluded.website_url,public.colleges.website_url),
        source_name = excluded.source_name, source_references = excluded.source_references,
        source_updated_at = excluded.source_updated_at, source_checked_at = excluded.source_checked_at,
        source_license_status = excluded.source_license_status,
        updated_at = statement_timestamp()
      returning id into v_college_id;
    end if;
  end if;
  update public.college_requests set status = p_decision, reviewed_by = (select auth.uid()), reviewed_at = statement_timestamp(),
    merged_into_college_id = v_college_id, decision_note = nullif(btrim(p_decision_note),'') where id = p_request_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values((select auth.uid()),'college_request.reviewed','college_request',p_request_id,
    jsonb_build_object('decision',p_decision,'college_id',v_college_id));
  return v_college_id;
end; $$;
revoke all on function public.review_college_request(uuid,text,text,uuid,text,text) from public, anon;
grant execute on function public.review_college_request(uuid,text,text,uuid,text,text) to authenticated;

-- General programme options are intentionally global and are not assertions
-- that any particular institution offers those courses.

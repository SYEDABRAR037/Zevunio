-- Phase 3.3A: private student profiles, skills and completion-gated discovery.
-- Existing identity verification and academic snapshots remain reviewer-owned.

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  is_active boolean not null default true,
  created_at timestamptz not null default statement_timestamp()
);
create unique index skills_name_ci_uq on public.skills (lower(btrim(name)));
alter table public.skills enable row level security;
revoke all on public.skills from public, anon, authenticated;
grant select (id, name, is_active) on public.skills to authenticated;
create policy active_skill_catalog_student_read on public.skills for select to authenticated
  using (is_active and private.has_role('student'));

insert into public.skills(name) values
  ('Python'),('Java'),('C'),('C++'),('JavaScript'),('TypeScript'),('HTML'),('CSS'),('React'),('Next.js'),('Flutter'),('SQL'),('Git'),
  ('Artificial Intelligence'),('Machine Learning'),('Data Analysis'),('Cybersecurity'),('Cloud Computing'),('Graphic Design'),('UI/UX Design'),('Figma'),
  ('Photography'),('Video Editing'),('Content Writing'),('Animation'),('Accounting'),('Financial Analysis'),('Digital Marketing'),('Entrepreneurship'),
  ('Business Analysis'),('Microsoft Excel'),('Project Management'),('Communication'),('Leadership'),('Teamwork'),('Public Speaking'),('Research'),
  ('Problem Solving'),('Event Management'),('Creative Thinking'),('Time Management'),('Scientific Research'),('Teaching'),('Electronics'),('Robotics'),
  ('Mechanical Design'),('Sports'),('Music'),('Dance')
on conflict do nothing;

create table public.student_profile_skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.student_profiles(user_id) on delete cascade,
  skill_id uuid references public.skills(id) on delete restrict,
  custom_skill_name text check (custom_skill_name is null or char_length(btrim(custom_skill_name)) between 2 and 80),
  created_at timestamptz not null default statement_timestamp(),
  constraint student_profile_skill_exactly_one check ((skill_id is null) <> (custom_skill_name is null))
);
create unique index student_profile_skill_catalog_uq on public.student_profile_skills(user_id, skill_id) where skill_id is not null;
create unique index student_profile_skill_custom_ci_uq on public.student_profile_skills(user_id, lower(btrim(custom_skill_name))) where custom_skill_name is not null;
create index student_profile_skills_user_idx on public.student_profile_skills(user_id);
alter table public.student_profile_skills enable row level security;
revoke all on public.student_profile_skills from public, anon, authenticated;
grant select on public.student_profile_skills to authenticated;
create policy student_profile_skills_self_read on public.student_profile_skills for select to authenticated
  using (user_id = (select auth.uid()) and private.has_role('student'));

create table public.student_social_profiles (
  user_id uuid primary key references public.student_profiles(user_id) on delete cascade,
  linkedin_url text,
  instagram_url text,
  github_url text,
  portfolio_url text,
  achievements text[] not null default array[]::text[],
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint student_social_achievements_count check (cardinality(achievements) <= 10),
  constraint student_social_achievements_length check (array_position(achievements, null) is null)
);
alter table public.student_social_profiles enable row level security;
revoke all on public.student_social_profiles from public, anon, authenticated;
grant select on public.student_social_profiles to authenticated;
create policy student_social_profiles_owner_read on public.student_social_profiles for select to authenticated
  using (user_id = (select auth.uid()) and private.has_role('student'));
create policy student_social_profiles_admin_read on public.student_social_profiles for select to authenticated
  using (private.has_role('administrator'));

-- The user-scoped write API is the only way to modify biography, links, skills or interests.
revoke select on public.profiles from anon, authenticated;
grant select (user_id, display_name, created_at, updated_at) on public.profiles to authenticated;
revoke insert, update, delete on public.profiles from authenticated;
revoke insert (user_id, display_name, avatar_path, bio), update (display_name, avatar_path, bio) on public.profiles from authenticated;
revoke insert, update, delete on public.student_profile_skills from authenticated;
revoke insert, update, delete on public.student_social_profiles from authenticated;
revoke insert, update, delete on public.skills from authenticated;

create or replace function private.is_valid_social_profile_url(p_url text, p_platform text)
returns boolean language plpgsql immutable security definer set search_path = ''
as $$
declare v_url text := pg_catalog.btrim(coalesce(p_url, '')); v_handle text;
begin
  if v_url = '' or v_url ~ '[[:space:]]' or v_url ~ '[?#]'
    or v_url ~* '^https?://[^/]*@' then return false; end if;
  if p_platform = 'linkedin' then
    if v_url !~* '^https://(www\.)?linkedin\.com/in/[a-z0-9][a-z0-9-]{1,99}/?$' then return false; end if;
    v_handle := pg_catalog.lower(pg_catalog.regexp_replace(v_url, '^https://(www\.)?linkedin\.com/in/([^/]+)/?$', '\2', 'i'));
  elsif p_platform = 'instagram' then
    if v_url !~* '^https://(www\.)?instagram\.com/[a-z0-9._]{1,30}/?$' then return false; end if;
    v_handle := pg_catalog.lower(pg_catalog.regexp_replace(v_url, '^https://(www\.)?instagram\.com/([^/]+)/?$', '\2', 'i'));
  elsif p_platform = 'github' then
    if v_url !~* '^https://(www\.)?github\.com/[a-z0-9-]{1,39}/?$' then return false; end if;
    v_handle := pg_catalog.lower(pg_catalog.regexp_replace(v_url, '^https://(www\.)?github\.com/([^/]+)/?$', '\2', 'i'));
  else return false; end if;
  return v_handle not in ('username','yourname','example','placeholder','your-user','test','null','na','n-a','profile');
end; $$;
revoke all on function private.is_valid_social_profile_url(text,text) from public, anon, authenticated;

create or replace function private.is_student_profile_complete(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case when p_user_id is null or not ((select auth.uid()) = p_user_id or private.has_role('administrator')) then false else (
    exists (select 1 from public.profiles p where p.user_id = p_user_id and char_length(btrim(p.display_name)) between 2 and 100)
    and exists (select 1 from auth.users u where u.id = p_user_id and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until <= statement_timestamp()))
    and exists (select 1 from public.student_profiles sp left join public.academic_courses c on c.id = sp.verified_course_id where sp.user_id = p_user_id
      and sp.verified_college_id is not null and sp.verified_academic_year is not null and sp.verified_graduation_year is not null
      and (sp.verified_course_id is not null or nullif(btrim(sp.verified_custom_course_name),'') is not null)
      and (case when coalesce(c.requires_specialisation, false)
        then sp.verified_branch_id is not null or nullif(btrim(sp.verified_custom_specialisation_name),'') is not null else true end)
      and sp.academic_reverification_required_at is null
      and sp.adult_pilot_attested_at is not null and sp.adult_pilot_policy_version = 'adult-only-pilot-v1'
      and (sp.verified_course_id is null or c.id is not null))
    and exists (select 1 from public.profiles p join storage.objects o on o.name = p.avatar_path and o.bucket_id = 'student-profile-photos'
      where p.user_id = p_user_id and p.avatar_path ~ ('^'||p_user_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$'))
    and exists (select 1 from public.profiles p where p.user_id = p_user_id and char_length(btrim(p.bio)) between 20 and 500)
    and exists (select 1 from public.student_profile_skills s left join public.skills k on k.id = s.skill_id
      where s.user_id = p_user_id and ((s.skill_id is not null and k.is_active) or (s.custom_skill_name is not null and char_length(btrim(s.custom_skill_name)) between 2 and 80)))
    and exists (select 1 from public.student_interests si join public.interests i on i.id = si.interest_id where si.user_id = p_user_id and i.is_active)
    and exists (select 1 from public.student_social_profiles s where s.user_id = p_user_id
      and private.is_valid_social_profile_url(s.linkedin_url,'linkedin')
      and private.is_valid_social_profile_url(s.instagram_url,'instagram')
      and private.is_valid_social_profile_url(s.github_url,'github'))
  ) end;
$$;
revoke all on function private.is_student_profile_complete(uuid) from public, anon, authenticated;

create or replace function public.student_profile_completion()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid()); v_checks boolean[]; v_missing text[] := array[]::text[];
  v_name boolean; v_email boolean; v_institution boolean; v_course boolean; v_specialisation boolean; v_year boolean; v_grad boolean;
  v_photo boolean; v_bio boolean; v_skill boolean; v_interest boolean; v_links boolean;
begin
  if v_user_id is null or not private.has_role('student') then raise exception 'student account required' using errcode = '42501'; end if;
  select exists(select 1 from public.profiles p where p.user_id=v_user_id and char_length(btrim(p.display_name)) between 2 and 100),
    exists(select 1 from auth.users u where u.id=v_user_id and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp()))
    into v_name,v_email;
  select exists(select 1 from public.student_profiles sp where sp.user_id=v_user_id and sp.verified_college_id is not null and sp.academic_reverification_required_at is null),
    exists(select 1 from public.student_profiles sp where sp.user_id=v_user_id and sp.academic_reverification_required_at is null and (sp.verified_course_id is not null or nullif(btrim(sp.verified_custom_course_name),'') is not null)),
    exists(select 1 from public.student_profiles sp left join public.academic_courses c on c.id=sp.verified_course_id where sp.user_id=v_user_id and
      (case when coalesce(c.requires_specialisation,false) then sp.verified_branch_id is not null or nullif(btrim(sp.verified_custom_specialisation_name),'') is not null else true end) and sp.academic_reverification_required_at is null),
    exists(select 1 from public.student_profiles sp where sp.user_id=v_user_id and sp.verified_academic_year is not null and sp.academic_reverification_required_at is null),
    exists(select 1 from public.student_profiles sp where sp.user_id=v_user_id and sp.verified_graduation_year is not null and sp.academic_reverification_required_at is null)
    into v_institution,v_course,v_specialisation,v_year,v_grad;
  select exists(select 1 from public.profiles p join storage.objects o on o.name=p.avatar_path and o.bucket_id='student-profile-photos' where p.user_id=v_user_id),
    exists(select 1 from public.profiles p where p.user_id=v_user_id and char_length(btrim(p.bio)) between 20 and 500),
    exists(select 1 from public.student_profile_skills s left join public.skills k on k.id=s.skill_id where s.user_id=v_user_id and ((s.skill_id is not null and k.is_active) or (s.custom_skill_name is not null and char_length(btrim(s.custom_skill_name)) between 2 and 80))),
    exists(select 1 from public.student_interests si join public.interests i on i.id=si.interest_id where si.user_id=v_user_id and i.is_active),
    exists(select 1 from public.student_social_profiles s where s.user_id=v_user_id and private.is_valid_social_profile_url(s.linkedin_url,'linkedin') and private.is_valid_social_profile_url(s.instagram_url,'instagram') and private.is_valid_social_profile_url(s.github_url,'github'))
    into v_photo,v_bio,v_skill,v_interest,v_links;
  v_checks := array[v_name,v_email,v_institution,v_course,v_specialisation,v_year,v_grad,v_photo,v_bio,v_skill,v_interest,v_links];
  if not v_name then v_missing := array_append(v_missing,'full_name'); end if;
  if not v_email then v_missing := array_append(v_missing,'confirmed_email'); end if;
  if not v_institution then v_missing := array_append(v_missing,'verified_institution'); end if;
  if not v_course then v_missing := array_append(v_missing,'verified_course'); end if;
  if not v_specialisation then v_missing := array_append(v_missing,'verified_specialisation'); end if;
  if not v_year then v_missing := array_append(v_missing,'academic_year'); end if;
  if not v_grad then v_missing := array_append(v_missing,'graduation_year'); end if;
  if not v_photo then v_missing := array_append(v_missing,'profile_photo'); end if;
  if not v_bio then v_missing := array_append(v_missing,'bio'); end if;
  if not v_skill then v_missing := array_append(v_missing,'skill'); end if;
  if not v_interest then v_missing := array_append(v_missing,'interest'); end if;
  if not v_links then v_missing := array_append(v_missing,'social_profiles'); end if;
  return jsonb_build_object('complete', coalesce(private.is_student_profile_complete(v_user_id),false), 'percentage', round(100.0 * (cardinality(v_checks)-cardinality(v_missing)) / cardinality(v_checks))::integer, 'missing_fields', to_jsonb(v_missing));
end; $$;
revoke all on function public.student_profile_completion() from public, anon;
grant execute on function public.student_profile_completion() to authenticated;

create or replace function public.student_current_verification()
returns boolean language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.has_role('student') then raise exception 'student account required' using errcode='42501'; end if;
  return private.is_verified_student();
end; $$;
revoke all on function public.student_current_verification() from public, anon;
grant execute on function public.student_current_verification() to authenticated;

create or replace function private.can_discover_opportunities()
returns boolean language sql stable security definer set search_path = ''
as $$ select private.is_verified_student() and private.is_student_profile_complete((select auth.uid())); $$;
revoke all on function private.can_discover_opportunities() from public, anon;
grant execute on function private.can_discover_opportunities() to authenticated;

create or replace function public.save_student_profile_details(
  p_display_name text, p_bio text, p_linkedin_url text, p_instagram_url text, p_github_url text,
  p_portfolio_url text, p_achievements text[], p_skill_ids uuid[], p_custom_skills text[], p_interest_ids uuid[]
) returns void language plpgsql security definer set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid()); v_skill_ids uuid[] := coalesce(p_skill_ids,array[]::uuid[]);
  v_custom text[] := coalesce(p_custom_skills,array[]::text[]); v_interests uuid[] := coalesce(p_interest_ids,array[]::uuid[]);
  v_achievements text[] := coalesce(p_achievements,array[]::text[]); v_name text := nullif(btrim(p_display_name),''); v_bio text := nullif(btrim(p_bio),'');
  v_linkedin text := nullif(btrim(p_linkedin_url),''); v_instagram text := nullif(btrim(p_instagram_url),''); v_github text := nullif(btrim(p_github_url),'');
begin
  if v_user_id is null or not private.has_role('student') then raise exception 'student account required' using errcode='42501'; end if;
  if v_name is not null and char_length(v_name) not between 2 and 100 then raise exception 'full name must be between 2 and 100 characters'; end if;
  if v_bio is not null and char_length(v_bio) not between 20 and 500 then raise exception 'bio must be between 20 and 500 characters'; end if;
  if cardinality(v_skill_ids)+cardinality(v_custom) > 20 or cardinality(v_interests)>20 or cardinality(v_achievements)>10 then raise exception 'profile selection limit exceeded'; end if;
  if cardinality(v_custom)>0 and exists(select 1 from unnest(v_custom) x where char_length(btrim(x)) not between 2 and 80) then raise exception 'custom skills must be between 2 and 80 characters'; end if;
  if cardinality(v_skill_ids)<>(select count(distinct x) from unnest(v_skill_ids) x) or cardinality(v_custom)<>(select count(distinct lower(btrim(x))) from unnest(v_custom) x) then raise exception 'duplicate skills are not allowed'; end if;
  if cardinality(v_interests)<>(select count(distinct x) from unnest(v_interests) x) then raise exception 'duplicate interests are not allowed'; end if;
  if cardinality(v_skill_ids)>0 and (select count(*) from public.skills k where k.id=any(v_skill_ids) and k.is_active)<>cardinality(v_skill_ids) then raise exception 'one or more skills are unavailable'; end if;
  if cardinality(v_custom)>0 and exists(select 1 from unnest(v_custom) x join public.skills k on lower(btrim(k.name))=lower(btrim(x)) where k.is_active) then raise exception 'custom skills must be distinct from the shared skill catalog'; end if;
  if cardinality(v_interests)>0 and (select count(*) from public.interests i where i.id=any(v_interests) and i.is_active)<>cardinality(v_interests) then raise exception 'one or more interests are unavailable'; end if;
  if p_linkedin_url is not null and btrim(p_linkedin_url)<>'' and not private.is_valid_social_profile_url(p_linkedin_url,'linkedin') then raise exception 'invalid LinkedIn profile URL'; end if;
  if p_instagram_url is not null and btrim(p_instagram_url)<>'' and not private.is_valid_social_profile_url(p_instagram_url,'instagram') then raise exception 'invalid Instagram profile URL'; end if;
  if p_github_url is not null and btrim(p_github_url)<>'' and not private.is_valid_social_profile_url(p_github_url,'github') then raise exception 'invalid GitHub profile URL'; end if;
  if v_linkedin is not null then v_linkedin:=pg_catalog.regexp_replace(pg_catalog.regexp_replace(v_linkedin,'^https://(www\.)?','https://','i'),'/+$',''); end if;
  if v_instagram is not null then v_instagram:=pg_catalog.regexp_replace(pg_catalog.regexp_replace(v_instagram,'^https://(www\.)?','https://','i'),'/+$','')||'/'; end if;
  if v_github is not null then v_github:=pg_catalog.regexp_replace(pg_catalog.regexp_replace(v_github,'^https://(www\.)?','https://','i'),'/+$',''); end if;
  if p_portfolio_url is not null and btrim(p_portfolio_url)<>'' and (btrim(p_portfolio_url) !~* '^https://[^[:space:]@/?#]+(\.[^[:space:]@/?#]+)+(/[^[:space:]?#]*)?$' or btrim(p_portfolio_url) ~ '[?#]') then raise exception 'portfolio must be a clean HTTPS URL'; end if;
  if cardinality(v_achievements)>0 and exists(select 1 from unnest(v_achievements) x where char_length(btrim(x)) not between 1 and 200) then raise exception 'achievement entries must be between 1 and 200 characters'; end if;
  -- A SQL NULL means omitted during a partial save. Explicit blank values clear
  -- the field and are immediately reflected in the database-derived gate.
  insert into public.profiles(user_id,display_name,bio) values(v_user_id,coalesce(v_name,''),coalesce(v_bio,''))
    on conflict(user_id) do update set display_name=case when p_display_name is null then profiles.display_name else coalesce(v_name,'') end,
      bio=case when p_bio is null then profiles.bio else coalesce(v_bio,'') end, updated_at=statement_timestamp();
  insert into public.student_social_profiles(user_id,linkedin_url,instagram_url,github_url,portfolio_url,achievements)
    values(v_user_id,v_linkedin,v_instagram,v_github,nullif(btrim(p_portfolio_url),''),v_achievements)
    on conflict(user_id) do update set linkedin_url=case when p_linkedin_url is null then student_social_profiles.linkedin_url else v_linkedin end,
      instagram_url=case when p_instagram_url is null then student_social_profiles.instagram_url else v_instagram end,
      github_url=case when p_github_url is null then student_social_profiles.github_url else v_github end,
      portfolio_url=case when p_portfolio_url is null then student_social_profiles.portfolio_url else nullif(btrim(p_portfolio_url),'') end,
      achievements=v_achievements, updated_at=statement_timestamp();
  delete from public.student_profile_skills where user_id=v_user_id;
  insert into public.student_profile_skills(user_id,skill_id) select v_user_id,x from unnest(v_skill_ids) x;
  insert into public.student_profile_skills(user_id,custom_skill_name) select v_user_id,btrim(x) from unnest(v_custom) x;
  delete from public.student_interests where user_id=v_user_id;
  insert into public.student_interests(user_id,interest_id) select v_user_id,x from unnest(v_interests) x;
end; $$;
revoke all on function public.save_student_profile_details(text,text,text,text,text,text,text[],uuid[],text[],uuid[]) from public, anon;
grant execute on function public.save_student_profile_details(text,text,text,text,text,text,text[],uuid[],text[],uuid[]) to authenticated;

create or replace function public.save_student_profile_photo_path(p_object_path text)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null or not private.has_role('student') then raise exception 'student account required' using errcode='42501'; end if;
  if p_object_path !~ ('^'||v_user_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$') then raise exception 'invalid profile photo object path'; end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='student-profile-photos' and o.name=p_object_path and coalesce(o.metadata->>'mimetype','')='image/jpeg') then raise exception 'profile photo upload is not confirmed'; end if;
  update public.profiles set avatar_path=p_object_path, updated_at=statement_timestamp() where user_id=v_user_id;
  if not found then raise exception 'student profile is unavailable'; end if;
end; $$;
revoke all on function public.save_student_profile_photo_path(text) from public, anon;
grant execute on function public.save_student_profile_photo_path(text) to authenticated;

create or replace function public.complete_student_profile_photo_deletion(p_user_id uuid, p_object_path text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted profile-photo service required' using errcode='42501'; end if;
  if p_user_id is null or p_object_path !~ ('^'||p_user_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$') then raise exception 'invalid profile photo object path'; end if;
  if exists(select 1 from storage.objects o where o.bucket_id='student-profile-photos' and o.name=p_object_path) then
    raise exception 'profile photo still exists in private storage';
  end if;
  update public.profiles set avatar_path=null,updated_at=statement_timestamp()
    where user_id=p_user_id and avatar_path=p_object_path;
  if not found then raise exception 'profile photo reference changed during deletion' using errcode='40001'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(p_user_id,'student.profile_photo_deleted','student_profile',p_user_id,'{"source":"profile_photo_route"}'::jsonb);
end; $$;
revoke all on function public.complete_student_profile_photo_deletion(uuid,text) from public, anon, authenticated;
grant execute on function public.complete_student_profile_photo_deletion(uuid,text) to service_role;

create or replace function public.authorized_student_photo_path(p_user_id uuid)
returns text language plpgsql stable security definer set search_path = ''
as $$ declare v_actor uuid := (select auth.uid()); v_path text;
begin
  if v_actor is null or (v_actor <> p_user_id and not private.has_role('administrator')) then raise exception 'profile photo permission denied' using errcode='42501'; end if;
  select p.avatar_path into v_path from public.profiles p where p.user_id=p_user_id;
  return v_path;
end; $$;
revoke all on function public.authorized_student_photo_path(uuid) from public, anon;
grant execute on function public.authorized_student_photo_path(uuid) to authenticated;

create or replace function public.my_student_profile_details()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$ declare v_user_id uuid := (select auth.uid()); v_result jsonb;
begin
  if v_user_id is null or not private.has_role('student') then raise exception 'student account required' using errcode='42501'; end if;
  select jsonb_build_object('bio',p.bio,'photo_available',p.avatar_path is not null) into v_result from public.profiles p where p.user_id=v_user_id;
  return coalesce(v_result,'{"bio":null,"photo_available":false}'::jsonb);
end; $$;
revoke all on function public.my_student_profile_details() from public, anon;
grant execute on function public.my_student_profile_details() to authenticated;

-- No direct user Storage policy is installed. Only the server validates and writes photos.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('student-profile-photos','student-profile-photos',false,5242880,array['image/jpeg'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create or replace function public.admin_student_stats()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_result jsonb;
begin
  if not private.has_role('administrator') then raise exception 'administrator permission required' using errcode='42501'; end if;
  with students as (
    select r.user_id, coalesce(v.status::text,'not_submitted') as raw_status, v.expires_at,
      private.is_student_profile_complete(r.user_id) as profile_complete
    from public.user_roles r left join public.student_verifications v on v.user_id=r.user_id
    where r.role='student'
  ), normalized as (
    select *, case when raw_status='approved' and expires_at<=statement_timestamp() then 'expired' else raw_status end status
    from students
  )
  select jsonb_build_object(
    'total_students',count(*), 'verified_students',count(*) filter(where status='approved'), 'pending_applications',count(*) filter(where status='pending_review'),
    'rejected_applications',count(*) filter(where status='rejected'), 'expired_verifications',count(*) filter(where status='expired'),
    'revoked_verifications',count(*) filter(where status='revoked'), 'completed_profiles',count(*) filter(where profile_complete),
    'incomplete_profiles',count(*) filter(where not profile_complete),
    'awaiting_profile_completion',count(*) filter(where status='approved' and not profile_complete)
  ) into v_result from normalized;
  return v_result;
end; $$;
revoke all on function public.admin_student_stats() from public, anon;
grant execute on function public.admin_student_stats() to authenticated;

create or replace function public.admin_student_directory(p_search text default '', p_status text default 'all', p_completion text default 'all', p_limit integer default 25, p_offset integer default 0)
returns table(user_id uuid, full_name text, email text, registered_at timestamptz, verification_status text, approved_at timestamptz,
  profile_complete boolean, institution text, city text, state text, course text, branch text, academic_year smallint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_role('administrator') then raise exception 'administrator permission required' using errcode='42501'; end if;
  if p_status not in ('all','approved','pending_review','rejected','expired','revoked','not_submitted') or p_completion not in ('all','complete','incomplete') then raise exception 'invalid student filter'; end if;
  return query
  with students as (
    select r.user_id, coalesce(nullif(p.display_name,''),'Student') as full_name, u.email::text as email, u.created_at as registered_at,
      case when v.status='approved' and v.expires_at<=statement_timestamp() then 'expired' else coalesce(v.status::text,'not_submitted') end as status,
      case when v.status='approved' then v.reviewed_at else null end as approved_at,
      private.is_student_profile_complete(r.user_id) as is_complete,
      coalesce(vc.name,c.name,sp.custom_institution_name) as institution,
      coalesce(vc.city,c.city,sp.custom_institution_city) as city,
      coalesce(vc.state,c.state,sp.custom_institution_state) as state,
      coalesce(vcourse.name,course.name,sp.custom_course_name) as course,
      coalesce(vbranch.name,branch.name,sp.custom_specialisation_name) as branch,
      coalesce(sp.verified_academic_year,sp.academic_year) as academic_year
    from public.user_roles r join auth.users u on u.id=r.user_id
      left join public.profiles p on p.user_id=r.user_id left join public.student_profiles sp on sp.user_id=r.user_id
      left join public.student_verifications v on v.user_id=r.user_id
      left join public.colleges c on c.id=sp.college_id left join public.colleges vc on vc.id=sp.verified_college_id
      left join public.academic_courses course on course.id=sp.course_id left join public.academic_courses vcourse on vcourse.id=sp.verified_course_id
      left join public.academic_branches branch on branch.id=sp.branch_id left join public.academic_branches vbranch on vbranch.id=sp.verified_branch_id
    where r.role='student' and u.deleted_at is null
  )
  select s.user_id,s.full_name,s.email,s.registered_at,s.status,s.approved_at,s.is_complete,s.institution,s.city,s.state,s.course,s.branch,s.academic_year
  from students s
  where (p_status='all' or s.status=p_status)
    and (p_completion='all' or (p_completion='complete' and s.is_complete) or (p_completion='incomplete' and not s.is_complete))
    and (nullif(btrim(p_search),'') is null or lower(concat_ws(' ',s.full_name,s.email,s.institution,s.city,s.state,s.course,s.branch,s.academic_year)) like '%'||lower(btrim(p_search))||'%')
  order by s.registered_at desc,s.user_id
  limit greatest(1,least(coalesce(p_limit,25),50)) offset greatest(0,least(coalesce(p_offset,0),100000));
end; $$;
revoke all on function public.admin_student_directory(text,text,text,integer,integer) from public, anon;
grant execute on function public.admin_student_directory(text,text,text,integer,integer) to authenticated;

create or replace function public.admin_student_profile(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$ declare v_result jsonb;
begin
  if not private.has_role('administrator') then raise exception 'administrator permission required' using errcode='42501'; end if;
  if not exists(select 1 from public.user_roles r where r.user_id=p_user_id and r.role='student') then return null; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values((select auth.uid()),'admin.student_profile_viewed','student_profile',p_user_id,'{"source":"admin_student_management"}'::jsonb);
  select jsonb_build_object(
    'account',jsonb_build_object('user_id',u.id,'full_name',p.display_name,'email',u.email,'registered_at',u.created_at,'email_confirmed_at',u.email_confirmed_at,
      'account_status',case when u.deleted_at is not null then 'deleted' when u.banned_until>statement_timestamp() then 'suspended' else 'active' end,'profile_complete',private.is_student_profile_complete(u.id)),
    'academics',jsonb_build_object(
      'claimed',jsonb_build_object('institution',coalesce(c.name,sp.custom_institution_name),'institution_type',sp.custom_institution_type,'city',coalesce(c.city,sp.custom_institution_city),'state',coalesce(c.state,sp.custom_institution_state),'course',coalesce(course.name,sp.custom_course_name),'branch',coalesce(branch.name,sp.custom_specialisation_name),'academic_year',sp.academic_year,'graduation_year',sp.graduation_year),
      'approved',jsonb_build_object('institution',vc.name,'city',vc.city,'state',vc.state,'course',vcourse.name,'branch',vbranch.name,'academic_year',sp.verified_academic_year,'graduation_year',sp.verified_graduation_year,'reverification_required',sp.academic_reverification_required_at is not null)),
    'personal',jsonb_build_object('bio',p.bio,'photo_available',p.avatar_path is not null,'skills',coalesce((select jsonb_agg(coalesce(k.name,s.custom_skill_name) order by coalesce(k.name,s.custom_skill_name)) from public.student_profile_skills s left join public.skills k on k.id=s.skill_id where s.user_id=u.id),'[]'::jsonb),
      'interests',coalesce((select jsonb_agg(i.name order by i.name) from public.student_interests si join public.interests i on i.id=si.interest_id where si.user_id=u.id),'[]'::jsonb),
      'social',jsonb_build_object('linkedin',social.linkedin_url,'instagram',social.instagram_url,'github',social.github_url,'portfolio',social.portfolio_url,'achievements',social.achievements)),
    'verification',jsonb_build_object('status',case when v.status='approved' and v.expires_at<=statement_timestamp() then 'expired' else coalesce(v.status::text,'not_submitted') end,
      'submitted_at',v.submitted_at,'reviewed_at',v.reviewed_at,'expires_at',v.expires_at,'rejection_reason_code',v.rejection_reason_code,
      'history',coalesce((select jsonb_agg(jsonb_build_object('action',a.action,'created_at',a.created_at,'actor_id',a.actor_id,'metadata',a.metadata) order by a.created_at desc)
        from public.audit_logs a where a.entity_type='student_verifications' and a.entity_id=u.id),'[]'::jsonb)))
    into v_result
  from auth.users u join public.profiles p on p.user_id=u.id join public.student_profiles sp on sp.user_id=u.id
    left join public.colleges c on c.id=sp.college_id left join public.colleges vc on vc.id=sp.verified_college_id
    left join public.academic_courses course on course.id=sp.course_id left join public.academic_courses vcourse on vcourse.id=sp.verified_course_id
    left join public.academic_branches branch on branch.id=sp.branch_id left join public.academic_branches vbranch on vbranch.id=sp.verified_branch_id
    left join public.student_verifications v on v.user_id=u.id left join public.student_social_profiles social on social.user_id=u.id
  where u.id=p_user_id;
  return v_result;
end; $$;
revoke all on function public.admin_student_profile(uuid) from public, anon;
grant execute on function public.admin_student_profile(uuid) to authenticated;

-- Completion gates the actual opportunity RLS surface as well as the dashboard route.
drop policy opportunity_read on public.opportunities;
create policy opportunity_read on public.opportunities for select to authenticated using (
  private.can_review()
  or (status='published' and registration_deadline>statement_timestamp() and (ends_at is null or ends_at>statement_timestamp()) and private.can_discover_opportunities() and private.is_student_eligible_for_opportunity(id)
      and ((organisation_id is not null and private.is_verified_organisation(organisation_id)) or (organisation_id is null and source_url is not null)))
  or (organisation_id is not null and private.is_organisation_member(organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]))
  or (created_by=(select auth.uid()) and organisation_id is null)
);
drop policy eligibility_groups_read on public.opportunity_eligibility_groups;
create policy eligibility_groups_read on public.opportunity_eligibility_groups for select to authenticated using (
  private.can_review() or exists(select 1 from public.opportunities o where o.id=opportunity_id and (
    (o.status='published' and o.registration_deadline>statement_timestamp() and (o.ends_at is null or o.ends_at>statement_timestamp()) and private.can_discover_opportunities() and private.is_student_eligible_for_opportunity(o.id)
      and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id)) or (o.organisation_id is null and o.source_url is not null)))
    or o.created_by=(select auth.uid()) or (o.organisation_id is not null and private.is_organisation_member(o.organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]))))
);
drop policy eligibility_read on public.opportunity_eligibility;
create policy eligibility_read on public.opportunity_eligibility for select to authenticated using (
  private.can_review() or exists(select 1 from public.opportunities o where o.id=opportunity_id and (
    (o.status='published' and o.registration_deadline>statement_timestamp() and (o.ends_at is null or o.ends_at>statement_timestamp()) and private.can_discover_opportunities() and private.is_student_eligible_for_opportunity(o.id)
      and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id)) or (o.organisation_id is null and o.source_url is not null)))
    or o.created_by=(select auth.uid()) or (o.organisation_id is not null and private.is_organisation_member(o.organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]))))
);
drop policy saved_opportunity_self on public.saved_opportunities;
create policy saved_opportunity_self on public.saved_opportunities for all to authenticated using (user_id=(select auth.uid()) and private.can_discover_opportunities()) with check (user_id=(select auth.uid()) and private.can_discover_opportunities());
create or replace view public.active_opportunities with (security_invoker=true) as
select o.* from public.opportunities o where private.can_discover_opportunities() and o.status='published'
  and o.registration_deadline>statement_timestamp() and (o.ends_at is null or o.ends_at>statement_timestamp())
  and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id)) or (o.organisation_id is null and o.source_url is not null));
drop policy opportunity_banner_read_verified_student on storage.objects;
create policy opportunity_banner_read_verified_student on storage.objects for select to authenticated using (
  bucket_id='opportunity-banners' and private.can_discover_opportunities()
  and private.is_student_eligible_for_opportunity((select o.id from public.opportunities o where o.banner_path=name))
  and exists(select 1 from public.opportunities o where o.banner_path=name and o.status='published' and o.registration_deadline>statement_timestamp()
    and (o.ends_at is null or o.ends_at>statement_timestamp()) and private.is_verified_organisation(o.organisation_id))
);

comment on table public.student_profile_skills is 'Private per-student skills; custom entries are not inserted into the shared skills catalogue.';
comment on table public.student_social_profiles is 'Private self-reported student links; visible to the owner and administrators only.';

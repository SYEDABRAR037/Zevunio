-- Phase 3.3B: grouped student interests, opportunity-type preferences and
-- trusted verification notifications. Existing interest IDs are retained.

create table public.interest_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null unique check (char_length(name) between 2 and 100),
  sort_order smallint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default statement_timestamp()
);

insert into public.interest_categories(id, slug, name, sort_order) values
  ('42000000-0000-4000-8000-000000000001','technology-engineering','Technology and engineering',1),
  ('42000000-0000-4000-8000-000000000002','business-commerce','Business and commerce',2),
  ('42000000-0000-4000-8000-000000000003','creative-culture','Creative and cultural',3),
  ('42000000-0000-4000-8000-000000000004','science-education-research','Science, education and research',4),
  ('42000000-0000-4000-8000-000000000005','sports-personal-development','Sports and personal development',5),
  ('42000000-0000-4000-8000-000000000006','general-interests','Other interests',6)
on conflict (slug) do update set name=excluded.name, sort_order=excluded.sort_order, is_active=true;

alter table public.interests add column category_id uuid;
alter table public.interests add column sort_order smallint not null default 0;

-- Keep the original IDs. The old broad Design selection remains broad, and
-- the old Software entry is mapped to the expanded Software Development label.
update public.interests set slug='software-development', name='Software Development',
  category_id='42000000-0000-4000-8000-000000000001', sort_order=1 where slug='software';
update public.interests set slug='design-and-visual-creativity', name='Design and visual creativity',
  category_id='42000000-0000-4000-8000-000000000003', sort_order=1 where slug='design';
update public.interests set category_id='42000000-0000-4000-8000-000000000002', sort_order=1 where slug='entrepreneurship';
update public.interests set category_id='42000000-0000-4000-8000-000000000006' where category_id is null;

alter table public.interests alter column category_id set not null;
alter table public.interests add constraint interests_category_id_fkey
  foreign key (category_id) references public.interest_categories(id) on delete restrict;
create index interests_active_category_order_idx on public.interests(category_id, sort_order, lower(name)) where is_active;
create index interests_name_trgm_idx on public.interests using gin (name extensions.gin_trgm_ops);

insert into public.interests(slug,name,category_id,sort_order) values
  ('web-development','Web Development','42000000-0000-4000-8000-000000000001',2),
  ('mobile-app-development','Mobile app development','42000000-0000-4000-8000-000000000001',3),
  ('artificial-intelligence-machine-learning','Artificial intelligence and machine learning','42000000-0000-4000-8000-000000000001',4),
  ('data-science','Data science','42000000-0000-4000-8000-000000000001',5),
  ('cybersecurity','Cybersecurity','42000000-0000-4000-8000-000000000001',6),
  ('cloud-computing','Cloud computing','42000000-0000-4000-8000-000000000001',7),
  ('blockchain','Blockchain','42000000-0000-4000-8000-000000000001',8),
  ('robotics-iot','Robotics and IoT','42000000-0000-4000-8000-000000000001',9),
  ('electronics','Electronics','42000000-0000-4000-8000-000000000001',10),
  ('mechanical-engineering','Mechanical engineering','42000000-0000-4000-8000-000000000001',11),
  ('civil-engineering','Civil engineering','42000000-0000-4000-8000-000000000001',12),
  ('aerospace-engineering','Aerospace engineering','42000000-0000-4000-8000-000000000001',13),
  ('game-development','Game development','42000000-0000-4000-8000-000000000001',14),
  ('startups','Startups','42000000-0000-4000-8000-000000000002',2),
  ('finance-investing','Finance and investing','42000000-0000-4000-8000-000000000002',3),
  ('accounting','Accounting','42000000-0000-4000-8000-000000000002',4),
  ('economics','Economics','42000000-0000-4000-8000-000000000002',5),
  ('marketing','Marketing','42000000-0000-4000-8000-000000000002',6),
  ('management','Management','42000000-0000-4000-8000-000000000002',7),
  ('business-analytics','Business analytics','42000000-0000-4000-8000-000000000002',8),
  ('product-management','Product management','42000000-0000-4000-8000-000000000002',9),
  ('e-commerce','E-commerce','42000000-0000-4000-8000-000000000002',10),
  ('graphic-design','Graphic design','42000000-0000-4000-8000-000000000003',2),
  ('ui-ux-design','UI/UX design','42000000-0000-4000-8000-000000000003',3),
  ('fashion-design','Fashion design','42000000-0000-4000-8000-000000000003',4),
  ('music','Music','42000000-0000-4000-8000-000000000003',5),
  ('dance','Dance','42000000-0000-4000-8000-000000000003',6),
  ('photography','Photography','42000000-0000-4000-8000-000000000003',7),
  ('filmmaking','Filmmaking','42000000-0000-4000-8000-000000000003',8),
  ('video-editing','Video editing','42000000-0000-4000-8000-000000000003',9),
  ('content-creation','Content creation','42000000-0000-4000-8000-000000000003',10),
  ('creative-writing','Creative writing','42000000-0000-4000-8000-000000000003',11),
  ('literature','Literature','42000000-0000-4000-8000-000000000003',12),
  ('theatre','Theatre','42000000-0000-4000-8000-000000000003',13),
  ('fine-arts','Fine arts','42000000-0000-4000-8000-000000000003',14),
  ('science-research','Science and research','42000000-0000-4000-8000-000000000004',1),
  ('mathematics','Mathematics','42000000-0000-4000-8000-000000000004',2),
  ('physics','Physics','42000000-0000-4000-8000-000000000004',3),
  ('chemistry','Chemistry','42000000-0000-4000-8000-000000000004',4),
  ('biology','Biology','42000000-0000-4000-8000-000000000004',5),
  ('biotechnology','Biotechnology','42000000-0000-4000-8000-000000000004',6),
  ('healthcare-medicine','Healthcare and medicine','42000000-0000-4000-8000-000000000004',7),
  ('pharmacy','Pharmacy','42000000-0000-4000-8000-000000000004',8),
  ('psychology','Psychology','42000000-0000-4000-8000-000000000004',9),
  ('law','Law','42000000-0000-4000-8000-000000000004',10),
  ('agriculture','Agriculture','42000000-0000-4000-8000-000000000004',11),
  ('environmental-science','Environmental science','42000000-0000-4000-8000-000000000004',12),
  ('space-astronomy','Space and astronomy','42000000-0000-4000-8000-000000000004',13),
  ('teaching-education','Teaching and education','42000000-0000-4000-8000-000000000004',14),
  ('sports-fitness','Sports and fitness','42000000-0000-4000-8000-000000000005',1),
  ('cricket','Cricket','42000000-0000-4000-8000-000000000005',2),
  ('football','Football','42000000-0000-4000-8000-000000000005',3),
  ('badminton','Badminton','42000000-0000-4000-8000-000000000005',4),
  ('athletics','Athletics','42000000-0000-4000-8000-000000000005',5),
  ('gaming-esports','Gaming and esports','42000000-0000-4000-8000-000000000005',6),
  ('public-speaking','Public speaking','42000000-0000-4000-8000-000000000005',7),
  ('leadership','Leadership','42000000-0000-4000-8000-000000000005',8),
  ('debates','Debates','42000000-0000-4000-8000-000000000005',9),
  ('quizzes','Quizzes','42000000-0000-4000-8000-000000000005',10),
  ('volunteering','Volunteering','42000000-0000-4000-8000-000000000005',11),
  ('social-impact','Social impact','42000000-0000-4000-8000-000000000005',12),
  ('community-development','Community development','42000000-0000-4000-8000-000000000005',13)
on conflict (slug) do update set name=excluded.name, category_id=excluded.category_id, sort_order=excluded.sort_order, is_active=true;

-- Reuse the existing event category IDs. Add only category concepts not already
-- represented in the current opportunity taxonomy.
insert into public.categories(id,slug,name,sort_order) values
  ('40000000-0000-4000-8000-000000000001','hackathon','Hackathon',1),
  ('40000000-0000-4000-8000-000000000002','college-fest','College Fest',2),
  ('40000000-0000-4000-8000-000000000003','internship','Internship',3),
  ('40000000-0000-4000-8000-000000000004','workshop','Workshop',4),
  ('40000000-0000-4000-8000-000000000005','scholarship','Scholarship',5),
  ('40000000-0000-4000-8000-000000000006','fellowship','Fellowship',6),
  ('40000000-0000-4000-8000-000000000007','conference','Conference',7),
  ('40000000-0000-4000-8000-000000000008','competition','Competition',8),
  ('40000000-0000-4000-8000-000000000009','other','Other',9),
  ('43000000-0000-4000-8000-000000000001','seminar','Seminar',10),
  ('43000000-0000-4000-8000-000000000002','research','Research opportunity',11),
  ('43000000-0000-4000-8000-000000000003','entrepreneurship-event','Entrepreneurship event',12),
  ('43000000-0000-4000-8000-000000000004','sports-event','Sports event',13),
  ('43000000-0000-4000-8000-000000000005','esports-tournament','Gaming and esports tournament',14),
  ('43000000-0000-4000-8000-000000000006','networking-event','Networking event',15),
  ('43000000-0000-4000-8000-000000000007','volunteering-opportunity','Volunteering opportunity',16),
  ('43000000-0000-4000-8000-000000000008','career-development','Career development',17)
on conflict (slug) do nothing;

create table public.opportunity_types (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  name text not null unique check (char_length(name) between 2 and 100),
  sort_order smallint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default statement_timestamp()
);
create index opportunity_types_active_order_idx on public.opportunity_types(sort_order, lower(name)) where is_active;

insert into public.opportunity_types(category_id,slug,name,sort_order) values
  ('40000000-0000-4000-8000-000000000001','hackathons','Hackathons',1),
  ('40000000-0000-4000-8000-000000000008','ideathons','Ideathons',2),
  ('40000000-0000-4000-8000-000000000008','coding-competitions','Coding competitions',3),
  ('40000000-0000-4000-8000-000000000002','technical-college-fests','Technical college fests',4),
  ('40000000-0000-4000-8000-000000000002','cultural-college-fests','Cultural college fests',5),
  ('40000000-0000-4000-8000-000000000003','internships','Internships',6),
  ('40000000-0000-4000-8000-000000000004','workshops','Workshops',7),
  ('40000000-0000-4000-8000-000000000004','bootcamps','Bootcamps',8),
  ('40000000-0000-4000-8000-000000000005','scholarships','Scholarships',9),
  ('40000000-0000-4000-8000-000000000006','fellowships','Fellowships',10),
  ('43000000-0000-4000-8000-000000000001','seminars','Seminars',11),
  ('40000000-0000-4000-8000-000000000007','conferences','Conferences',12),
  ('43000000-0000-4000-8000-000000000002','research-opportunities','Research opportunities',13),
  ('43000000-0000-4000-8000-000000000003','entrepreneurship-events','Entrepreneurship events',14),
  ('40000000-0000-4000-8000-000000000008','case-competitions','Case competitions',15),
  ('43000000-0000-4000-8000-000000000004','sports-events','Sports events',16),
  ('43000000-0000-4000-8000-000000000005','gaming-esports-tournaments','Gaming and esports tournaments',17),
  ('43000000-0000-4000-8000-000000000006','networking-events','Networking events',18),
  ('43000000-0000-4000-8000-000000000007','volunteering-opportunities','Volunteering opportunities',19),
  ('43000000-0000-4000-8000-000000000008','career-development','Career development',20)
on conflict (slug) do update set category_id=excluded.category_id, name=excluded.name, sort_order=excluded.sort_order, is_active=true;

create table public.student_custom_interests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.student_profiles(user_id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80 and name !~ '[[:cntrl:]]'),
  created_at timestamptz not null default statement_timestamp()
);
create unique index student_custom_interests_owner_name_uq on public.student_custom_interests(user_id, lower(btrim(name)));
create index student_custom_interests_owner_idx on public.student_custom_interests(user_id);

create table public.student_discovery_preferences (
  user_id uuid primary key references public.student_profiles(user_id) on delete cascade,
  explore_everything boolean not null default false,
  all_opportunity_types boolean not null default true,
  updated_at timestamptz not null default statement_timestamp()
);

create table public.student_opportunity_preferences (
  user_id uuid not null references public.student_profiles(user_id) on delete cascade,
  opportunity_type_id uuid not null references public.opportunity_types(id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  primary key(user_id, opportunity_type_id)
);
create index student_opportunity_preferences_type_idx on public.student_opportunity_preferences(opportunity_type_id,user_id);

alter table public.interest_categories enable row level security;
alter table public.interests enable row level security;
alter table public.opportunity_types enable row level security;
alter table public.student_custom_interests enable row level security;
alter table public.student_discovery_preferences enable row level security;
alter table public.student_opportunity_preferences enable row level security;

revoke all on public.interest_categories, public.interests, public.opportunity_types,
  public.student_custom_interests, public.student_discovery_preferences, public.student_opportunity_preferences
  from public, anon, authenticated;
grant select on public.interest_categories, public.interests, public.opportunity_types to authenticated;
grant select on public.student_custom_interests, public.student_discovery_preferences, public.student_opportunity_preferences to authenticated;

create policy interest_categories_student_read on public.interest_categories for select to authenticated
  using (is_active and private.has_role('student'));
create policy interest_catalog_student_read on public.interests for select to authenticated
  using (is_active and private.has_role('student'));
create policy opportunity_types_student_read on public.opportunity_types for select to authenticated
  using (is_active and private.has_role('student'));
drop policy category_verified_read on public.categories;
create policy category_student_taxonomy_read on public.categories for select to authenticated
  using (is_active and private.has_role('student'));
create policy student_custom_interests_owner_read on public.student_custom_interests for select to authenticated
  using (user_id=(select auth.uid()) and private.has_role('student'));
create policy student_discovery_preferences_owner_read on public.student_discovery_preferences for select to authenticated
  using (user_id=(select auth.uid()) and private.has_role('student'));
create policy student_opportunity_preferences_owner_read on public.student_opportunity_preferences for select to authenticated
  using (user_id=(select auth.uid()) and private.has_role('student'));

-- Give all existing students the explicit default of all opportunity types.
insert into public.student_discovery_preferences(user_id)
select r.user_id from public.user_roles r
join public.student_profiles sp on sp.user_id=r.user_id
where r.role='student'
on conflict(user_id) do nothing;

-- Writes to all discovery preferences are atomic and derive ownership from auth.uid().
create or replace function public.save_student_discovery_preferences(
  p_interest_ids uuid[], p_custom_interests text[], p_explore_everything boolean,
  p_opportunity_type_ids uuid[], p_require_interest boolean default false
) returns void language plpgsql security definer set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid());
  v_interest_ids uuid[] := coalesce(p_interest_ids,array[]::uuid[]);
  v_custom text[] := coalesce(p_custom_interests,array[]::text[]);
  v_type_ids uuid[] := coalesce(p_opportunity_type_ids,array[]::uuid[]);
  v_custom_normalized text[];
begin
  if v_user_id is null or not private.has_role('student') then raise exception 'student account required' using errcode='42501'; end if;
  if p_explore_everything is null or cardinality(v_interest_ids)+cardinality(v_custom)>20 or cardinality(v_custom)>10 or cardinality(v_type_ids)>20
    or array_position(v_interest_ids,null) is not null or array_position(v_type_ids,null) is not null then raise exception 'discovery selections are invalid'; end if;
  if cardinality(v_interest_ids)<>(select count(distinct x) from unnest(v_interest_ids) x)
    or cardinality(v_type_ids)<>(select count(distinct x) from unnest(v_type_ids) x) then raise exception 'duplicate discovery selections are not allowed'; end if;
  if cardinality(v_custom)>0 and exists(select 1 from unnest(v_custom) x where char_length(btrim(x)) not between 2 and 80 or x ~ '[[:cntrl:]]') then
    raise exception 'custom interests must be between 2 and 80 characters';
  end if;
  select coalesce(array_agg(lower(btrim(x))),array[]::text[]) into v_custom_normalized from unnest(v_custom) x;
  if cardinality(v_custom_normalized)<>(select count(distinct x) from unnest(v_custom_normalized) x) then raise exception 'duplicate custom interests are not allowed'; end if;
  if cardinality(v_custom)>0 and exists(select 1 from unnest(v_custom) x join public.interests i on lower(btrim(i.name))=lower(btrim(x)) and i.is_active) then
    raise exception 'use the listed interest instead of adding a duplicate';
  end if;
  if cardinality(v_interest_ids)>0 and (select count(*) from public.interests i where i.id=any(v_interest_ids) and i.is_active)<>cardinality(v_interest_ids) then
    raise exception 'one or more interests are unavailable';
  end if;
  if cardinality(v_type_ids)>0 and (select count(*) from public.opportunity_types t where t.id=any(v_type_ids) and t.is_active)<>cardinality(v_type_ids) then
    raise exception 'one or more opportunity types are unavailable';
  end if;
  if p_require_interest and cardinality(v_interest_ids)+cardinality(v_custom)=0 and not p_explore_everything then
    raise exception 'choose at least one interest or explore everything';
  end if;

  delete from public.student_interests where user_id=v_user_id;
  insert into public.student_interests(user_id,interest_id) select v_user_id,x from unnest(v_interest_ids) x;
  delete from public.student_custom_interests where user_id=v_user_id;
  insert into public.student_custom_interests(user_id,name) select v_user_id,btrim(x) from unnest(v_custom) x;
  insert into public.student_discovery_preferences(user_id,explore_everything,all_opportunity_types,updated_at)
    values(v_user_id,p_explore_everything,cardinality(v_type_ids)=0,statement_timestamp())
    on conflict(user_id) do update set explore_everything=excluded.explore_everything,
      all_opportunity_types=excluded.all_opportunity_types,updated_at=excluded.updated_at;
  delete from public.student_opportunity_preferences where user_id=v_user_id;
  insert into public.student_opportunity_preferences(user_id,opportunity_type_id) select v_user_id,x from unnest(v_type_ids) x;
end; $$;
revoke all on function public.save_student_discovery_preferences(uuid[],text[],boolean,uuid[],boolean) from public,anon;
grant execute on function public.save_student_discovery_preferences(uuid[],text[],boolean,uuid[],boolean) to authenticated;

-- Keep the old interest requirement and extend it to private custom interests or
-- an explicit Explore Everything choice. Existing active interest IDs stay valid.
create or replace function private.is_student_profile_complete(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case when p_user_id is null or not ((select auth.uid())=p_user_id or private.has_role('administrator')) then false else (
    exists(select 1 from public.profiles p where p.user_id=p_user_id and char_length(btrim(p.display_name)) between 2 and 100)
    and exists(select 1 from auth.users u where u.id=p_user_id and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp()))
    and exists(select 1 from public.student_profiles sp left join public.academic_courses c on c.id=sp.verified_course_id where sp.user_id=p_user_id
      and sp.verified_college_id is not null and sp.verified_academic_year is not null and sp.verified_graduation_year is not null
      and (sp.verified_course_id is not null or nullif(btrim(sp.verified_custom_course_name),'') is not null)
      and (case when coalesce(c.requires_specialisation,false) then sp.verified_branch_id is not null or nullif(btrim(sp.verified_custom_specialisation_name),'') is not null else true end)
      and sp.academic_reverification_required_at is null and sp.adult_pilot_attested_at is not null and sp.adult_pilot_policy_version='adult-only-pilot-v1'
      and (sp.verified_course_id is null or c.id is not null))
    and exists(select 1 from public.profiles p join storage.objects o on o.name=p.avatar_path and o.bucket_id='student-profile-photos' where p.user_id=p_user_id
      and p.avatar_path ~ ('^'||p_user_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$'))
    and exists(select 1 from public.profiles p where p.user_id=p_user_id and char_length(btrim(p.bio)) between 20 and 500)
    and exists(select 1 from public.student_profile_skills s left join public.skills k on k.id=s.skill_id where s.user_id=p_user_id and ((s.skill_id is not null and k.is_active) or (s.custom_skill_name is not null and char_length(btrim(s.custom_skill_name)) between 2 and 80)))
    and (exists(select 1 from public.student_interests si join public.interests i on i.id=si.interest_id where si.user_id=p_user_id and i.is_active)
      or exists(select 1 from public.student_custom_interests ci where ci.user_id=p_user_id and char_length(btrim(ci.name)) between 2 and 80)
      or exists(select 1 from public.student_discovery_preferences dp where dp.user_id=p_user_id and dp.explore_everything))
    and exists(select 1 from public.student_social_profiles s where s.user_id=p_user_id and private.is_valid_social_profile_url(s.linkedin_url,'linkedin')
      and private.is_valid_social_profile_url(s.instagram_url,'instagram') and private.is_valid_social_profile_url(s.github_url,'github'))
  ) end;
$$;
revoke all on function private.is_student_profile_complete(uuid) from public,anon,authenticated;

create or replace function public.student_profile_completion()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid()); v_checks boolean[]; v_missing text[] := array[]::text[];
  v_name boolean; v_email boolean; v_institution boolean; v_course boolean; v_specialisation boolean; v_year boolean; v_grad boolean;
  v_photo boolean; v_bio boolean; v_skill boolean; v_interest boolean; v_links boolean;
begin
  if v_user_id is null or not private.has_role('student') then raise exception 'student account required' using errcode='42501'; end if;
  select exists(select 1 from public.profiles p where p.user_id=v_user_id and char_length(btrim(p.display_name)) between 2 and 100),
    exists(select 1 from auth.users u where u.id=v_user_id and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp())) into v_name,v_email;
  select exists(select 1 from public.student_profiles sp where sp.user_id=v_user_id and sp.verified_college_id is not null and sp.academic_reverification_required_at is null),
    exists(select 1 from public.student_profiles sp where sp.user_id=v_user_id and sp.academic_reverification_required_at is null and (sp.verified_course_id is not null or nullif(btrim(sp.verified_custom_course_name),'') is not null)),
    exists(select 1 from public.student_profiles sp left join public.academic_courses c on c.id=sp.verified_course_id where sp.user_id=v_user_id and
      (case when coalesce(c.requires_specialisation,false) then sp.verified_branch_id is not null or nullif(btrim(sp.verified_custom_specialisation_name),'') is not null else true end) and sp.academic_reverification_required_at is null),
    exists(select 1 from public.student_profiles sp where sp.user_id=v_user_id and sp.verified_academic_year is not null and sp.academic_reverification_required_at is null),
    exists(select 1 from public.student_profiles sp where sp.user_id=v_user_id and sp.verified_graduation_year is not null and sp.academic_reverification_required_at is null) into v_institution,v_course,v_specialisation,v_year,v_grad;
  select exists(select 1 from public.profiles p join storage.objects o on o.name=p.avatar_path and o.bucket_id='student-profile-photos' where p.user_id=v_user_id),
    exists(select 1 from public.profiles p where p.user_id=v_user_id and char_length(btrim(p.bio)) between 20 and 500),
    exists(select 1 from public.student_profile_skills s left join public.skills k on k.id=s.skill_id where s.user_id=v_user_id and ((s.skill_id is not null and k.is_active) or (s.custom_skill_name is not null and char_length(btrim(s.custom_skill_name)) between 2 and 80))),
    exists(select 1 from public.student_interests si join public.interests i on i.id=si.interest_id where si.user_id=v_user_id and i.is_active)
      or exists(select 1 from public.student_custom_interests ci where ci.user_id=v_user_id and char_length(btrim(ci.name)) between 2 and 80)
      or exists(select 1 from public.student_discovery_preferences dp where dp.user_id=v_user_id and dp.explore_everything),
    exists(select 1 from public.student_social_profiles s where s.user_id=v_user_id and private.is_valid_social_profile_url(s.linkedin_url,'linkedin')
      and private.is_valid_social_profile_url(s.instagram_url,'instagram') and private.is_valid_social_profile_url(s.github_url,'github')) into v_photo,v_bio,v_skill,v_interest,v_links;
  v_checks:=array[v_name,v_email,v_institution,v_course,v_specialisation,v_year,v_grad,v_photo,v_bio,v_skill,v_interest,v_links];
  if not v_name then v_missing:=array_append(v_missing,'full_name'); end if;
  if not v_email then v_missing:=array_append(v_missing,'confirmed_email'); end if;
  if not v_institution then v_missing:=array_append(v_missing,'verified_institution'); end if;
  if not v_course then v_missing:=array_append(v_missing,'verified_course'); end if;
  if not v_specialisation then v_missing:=array_append(v_missing,'verified_specialisation'); end if;
  if not v_year then v_missing:=array_append(v_missing,'academic_year'); end if;
  if not v_grad then v_missing:=array_append(v_missing,'graduation_year'); end if;
  if not v_photo then v_missing:=array_append(v_missing,'profile_photo'); end if;
  if not v_bio then v_missing:=array_append(v_missing,'bio'); end if;
  if not v_skill then v_missing:=array_append(v_missing,'skill'); end if;
  if not v_interest then v_missing:=array_append(v_missing,'interest'); end if;
  if not v_links then v_missing:=array_append(v_missing,'social_profiles'); end if;
  return jsonb_build_object('complete',coalesce(private.is_student_profile_complete(v_user_id),false),
    'percentage',round(100.0*(cardinality(v_checks)-cardinality(v_missing))/cardinality(v_checks))::integer,
    'missing_fields',to_jsonb(v_missing));
end; $$;
revoke all on function public.student_profile_completion() from public,anon;
grant execute on function public.student_profile_completion() to authenticated;

create or replace function public.admin_student_profile(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$ declare v_result jsonb;
begin
  if not private.has_role('administrator') then raise exception 'administrator permission required' using errcode='42501'; end if;
  if not exists(select 1 from public.user_roles r where r.user_id=p_user_id and r.role='student') then return null; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values((select auth.uid()),'admin.student_profile_viewed','student_profile',p_user_id,'{"source":"admin_student_management"}'::jsonb);
  select jsonb_build_object(
    'account',jsonb_build_object('user_id',u.id,'full_name',p.display_name,'email',u.email,'registered_at',u.created_at,
      'email_confirmed_at',u.email_confirmed_at,'account_status',case when u.deleted_at is not null then 'deleted' when u.banned_until>statement_timestamp() then 'suspended' else 'active' end,
      'profile_complete',private.is_student_profile_complete(u.id)),
    'academics',jsonb_build_object(
      'claimed',jsonb_build_object('institution',coalesce(c.name,sp.custom_institution_name),'institution_type',sp.custom_institution_type,
        'city',coalesce(c.city,sp.custom_institution_city),'state',coalesce(c.state,sp.custom_institution_state),'course',coalesce(course.name,sp.custom_course_name),
        'branch',coalesce(branch.name,sp.custom_specialisation_name),'academic_year',sp.academic_year,'graduation_year',sp.graduation_year),
      'approved',jsonb_build_object('institution',vc.name,'city',vc.city,'state',vc.state,'course',vcourse.name,'branch',vbranch.name,
        'academic_year',sp.verified_academic_year,'graduation_year',sp.verified_graduation_year,'reverification_required',sp.academic_reverification_required_at is not null)),
    'personal',jsonb_build_object('bio',p.bio,'photo_available',p.avatar_path is not null,
      'skills',coalesce((select jsonb_agg(coalesce(k.name,s.custom_skill_name) order by coalesce(k.name,s.custom_skill_name)) from public.student_profile_skills s left join public.skills k on k.id=s.skill_id where s.user_id=u.id),'[]'::jsonb),
      'interests',coalesce((select jsonb_agg(i.name order by i.name) from public.student_interests si join public.interests i on i.id=si.interest_id where si.user_id=u.id),'[]'::jsonb),
      'custom_interests',coalesce((select jsonb_agg(ci.name order by ci.name) from public.student_custom_interests ci where ci.user_id=u.id),'[]'::jsonb),
      'discovery',jsonb_build_object('explore_everything',coalesce(dp.explore_everything,false),'all_opportunity_types',coalesce(dp.all_opportunity_types,true)),
      'opportunity_types',coalesce((select jsonb_agg(t.name order by t.sort_order,t.name) from public.student_opportunity_preferences pref
        join public.opportunity_types t on t.id=pref.opportunity_type_id where pref.user_id=u.id),'[]'::jsonb),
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
    left join public.student_discovery_preferences dp on dp.user_id=u.id
  where u.id=p_user_id;
  return v_result;
end; $$;
revoke all on function public.admin_student_profile(uuid) from public,anon;
grant execute on function public.admin_student_profile(uuid) to authenticated;

-- Add a stable idempotency key without changing notification access policy.
alter table public.notifications add column source_event_key text;
alter table public.notifications add constraint notifications_source_event_key_length check (source_event_key is null or char_length(source_event_key) between 1 and 200);
create unique index notifications_source_event_key_uq on public.notifications(source_event_key) where source_event_key is not null;

create or replace function private.notify_student_verification_transition()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_key text; v_title text; v_body text;
begin
  if new.status=old.status or new.status not in ('approved','rejected','expired','revoked') then return new; end if;
  v_key := 'student-verification:'||new.user_id::text||':'||new.status::text||':'||to_char(new.updated_at at time zone 'UTC','YYYYMMDDHH24MISSUS');
  if new.status='approved' then v_title:='Student verification approved'; v_body:='Your student affiliation has been approved. Complete your profile to continue.';
  elsif new.status='rejected' then v_title:='Student verification needs attention'; v_body:='Your student verification was not approved. Review the status page for next steps.';
  elsif new.status='expired' then v_title:='Student verification expired'; v_body:='Your student verification has expired. Review the status page for permitted next steps.';
  else v_title:='Student verification revoked'; v_body:='Your student verification was revoked. Review the status page for next steps.';
  end if;
  insert into public.notifications(user_id,kind,title,body,source_event_key)
    values(new.user_id,'verification_update',v_title,v_body,v_key)
    on conflict(source_event_key) where source_event_key is not null do nothing;
  return new;
end; $$;
revoke all on function private.notify_student_verification_transition() from public,anon,authenticated;
create trigger student_verification_notification_transition
  after update of status on public.student_verifications
  for each row when (old.status is distinct from new.status)
  execute function private.notify_student_verification_transition();

-- The decision function is the only writer of verification notification rows.
revoke insert, delete on public.notifications from authenticated;
comment on table public.interest_categories is 'Grouped, curated student interest categories.';
comment on table public.opportunity_types is 'Fine-grained student discovery preferences mapped to the existing opportunity categories.';
comment on table public.student_custom_interests is 'Private student-entered interests. Values are never published into the shared taxonomy.';
comment on table public.student_discovery_preferences is 'Private per-student Explore Everything and opportunity-type default preferences.';
comment on column public.notifications.source_event_key is 'Nullable unique key used to deduplicate trusted verification event notifications.';

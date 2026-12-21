-- Phase 4A. Extend the existing opportunity model without replacing validated
-- tables or changing existing IDs. All dates remain UTC timestamptz instants.
create or replace function private.is_safe_external_https_url(p_url text)
returns boolean language plpgsql immutable security definer set search_path = ''
as $$
declare v_host text;
begin
  if p_url is null or char_length(p_url)>2048 or p_url<>pg_catalog.btrim(p_url)
    or p_url ~ '[[:space:][:cntrl:]]' or p_url !~* '^https://[a-z0-9][a-z0-9.-]*(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'
    or p_url ~* '^https://[^/]*@' then return false; end if;
  v_host:=pg_catalog.lower(pg_catalog.split_part(pg_catalog.regexp_replace(p_url,'^https://','', 'i'),'/',1));
  v_host:=pg_catalog.split_part(pg_catalog.split_part(v_host,'?',1),'#',1);
  v_host:=pg_catalog.split_part(v_host,':',1);
  if v_host in ('localhost','localhost.localdomain','127.0.0.1','0.0.0.0','::1')
    or v_host like '127.%' or v_host like '10.%' or v_host like '192.168.%'
    or v_host like '169.254.%' or v_host ~ '^172\.(1[6-9]|2[0-9]|3[01])\.'
    or v_host like '%.localhost' or v_host like '%.local' then return false; end if;
  return true;
end; $$;
revoke all on function private.is_safe_external_https_url(text) from public, anon;
grant execute on function private.is_safe_external_https_url(text) to authenticated;

alter table public.opportunities
  add column opportunity_type_id uuid references public.opportunity_types(id) on delete restrict,
  add column registration_opens_at timestamptz,
  add column district text check (district is null or char_length(district) between 2 and 120),
  add column host_institution_id uuid references public.colleges(id) on delete restrict,
  add column official_url text,
  add column search_document tsvector generated always as (
    to_tsvector('simple'::regconfig, coalesce(title,'') || ' ' || coalesce(description,'') || ' ' ||
      coalesce(country_code,'') || ' ' || coalesce(state,'') || ' ' || coalesce(district,'') || ' ' ||
      coalesce(city,'') || ' ' || coalesce(venue,''))
  ) stored,
  add constraint opportunities_registration_window check (registration_opens_at is null or registration_opens_at < registration_deadline),
  add constraint opportunities_safe_registration_url check (private.is_safe_external_https_url(registration_url)),
  add constraint opportunities_safe_source_url check (source_url is null or private.is_safe_external_https_url(source_url)),
  add constraint opportunities_safe_official_url check (official_url is null or private.is_safe_external_https_url(official_url));

-- Preserve existing category and type identifiers when backfilling.
update public.opportunities o
set opportunity_type_id = (
  select t.id from public.opportunity_types t where t.category_id = o.category_id
  order by t.sort_order, t.id limit 1
)
where o.opportunity_type_id is null and exists(select 1 from public.opportunity_types t where t.category_id=o.category_id);

create index opportunities_search_document_idx on public.opportunities using gin(search_document);
create index opportunities_opening_idx on public.opportunities(registration_opens_at, registration_deadline)
  where status = 'published';
create index opportunities_event_start_idx on public.opportunities(starts_at) where status = 'published';
create index opportunities_type_deadline_idx on public.opportunities(opportunity_type_id, registration_deadline)
  where status = 'published';
create index opportunities_host_institution_idx on public.opportunities(host_institution_id)
  where host_institution_id is not null;
create index opportunities_category_title_fts_idx on public.categories using gin(to_tsvector('simple',name));
create index opportunities_type_title_fts_idx on public.opportunity_types using gin(to_tsvector('simple',name));
create index organisations_name_fts_idx on public.organisations using gin(to_tsvector('simple',name));
create index colleges_name_fts_idx on public.colleges using gin(to_tsvector('simple',name));
create index interests_name_fts_idx on public.interests using gin(to_tsvector('simple',name));
create index skills_name_fts_idx on public.skills using gin(to_tsvector('simple',name));

insert into public.opportunity_types(category_id, slug, name, sort_order) values
  ('40000000-0000-4000-8000-000000000008','robotics-competitions','Robotics competitions',21),
  ('40000000-0000-4000-8000-000000000009','other-opportunities','Other student opportunities',22)
on conflict (slug) do update set category_id=excluded.category_id, name=excluded.name,
  sort_order=excluded.sort_order, is_active=true;

create table public.opportunity_interests (
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  interest_id uuid not null references public.interests(id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  primary key (opportunity_id, interest_id)
);
create index opportunity_interests_interest_idx on public.opportunity_interests(interest_id, opportunity_id);

create table public.opportunity_skills (
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  primary key (opportunity_id, skill_id)
);
create index opportunity_skills_skill_idx on public.opportunity_skills(skill_id, opportunity_id);

alter table public.opportunity_interests enable row level security;
alter table public.opportunity_skills enable row level security;
revoke all on public.opportunity_interests, public.opportunity_skills from public, anon, authenticated;
grant select, insert, delete on public.opportunity_interests, public.opportunity_skills to authenticated;
create policy opportunity_interests_read on public.opportunity_interests for select to authenticated using (
  exists (select 1 from public.opportunities o where o.id=opportunity_id)
);
create policy opportunity_interests_author_write on public.opportunity_interests for all to authenticated using (
  exists (select 1 from public.opportunities o where o.id=opportunity_id and o.status in ('draft','pending_review')
    and (o.created_by=(select auth.uid()) or (o.organisation_id is not null and private.is_organisation_member(o.organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]))))
) with check (
  exists (select 1 from public.opportunities o where o.id=opportunity_id and o.status in ('draft','pending_review')
    and (o.created_by=(select auth.uid()) or (o.organisation_id is not null and private.is_organisation_member(o.organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]))))
  and exists (select 1 from public.interests i where i.id=interest_id and i.is_active)
);
create policy opportunity_skills_read on public.opportunity_skills for select to authenticated using (
  exists (select 1 from public.opportunities o where o.id=opportunity_id)
);
create policy opportunity_skills_author_write on public.opportunity_skills for all to authenticated using (
  exists (select 1 from public.opportunities o where o.id=opportunity_id and o.status in ('draft','pending_review')
    and (o.created_by=(select auth.uid()) or (o.organisation_id is not null and private.is_organisation_member(o.organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]))))
) with check (
  exists (select 1 from public.opportunities o where o.id=opportunity_id and o.status in ('draft','pending_review')
    and (o.created_by=(select auth.uid()) or (o.organisation_id is not null and private.is_organisation_member(o.organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]))))
  and exists (select 1 from public.skills s where s.id=skill_id and s.is_active)
);

-- Extend normalized eligibility values. Academic year and education level are a
-- pair. The former is never inferred from a student-entered claim.
alter table public.opportunity_eligibility
  add column course_id uuid references public.academic_courses(id) on delete restrict,
  add column stream_course_id uuid references public.academic_courses(id) on delete restrict,
  add column stream text check (stream is null or char_length(btrim(stream)) between 2 and 120),
  add column graduation_year smallint check (graduation_year between 2000 and 2150);
alter table public.opportunity_eligibility drop constraint if exists opportunity_eligibility_check;
alter table public.opportunity_eligibility drop constraint if exists opportunity_eligibility_value_unique;
alter table public.opportunity_eligibility add constraint opportunity_eligibility_one_criterion_value check (
  num_nonnulls(college_id,branch_id,country_code,state,course_id,stream_course_id,stream,graduation_year)
    + case when academic_year is not null or education_level is not null then 1 else 0 end = 1
  and (academic_year is null or education_level is not null)
);
alter table public.opportunity_eligibility add constraint opportunity_eligibility_value_unique
  unique nulls not distinct (group_id,college_id,branch_id,academic_year,education_level,country_code,state,course_id,stream_course_id,stream,graduation_year);
create index opportunity_eligibility_course_idx on public.opportunity_eligibility(course_id) where course_id is not null;
create index opportunity_eligibility_stream_idx on public.opportunity_eligibility(stream_course_id, lower(stream)) where stream_course_id is not null;

create or replace function private.guard_eligibility_value()
returns trigger language plpgsql set search_path = ''
as $$
declare v_criterion public.eligibility_criterion; v_course_kind text;
begin
  select criterion into v_criterion from public.opportunity_eligibility_groups
    where id=new.group_id and opportunity_id=new.opportunity_id;
  if not found or v_criterion='custom' then raise exception 'custom eligibility uses its description and has no structured values'; end if;
  if v_criterion='course' or v_criterion='stream' then
    select course_kind into v_course_kind from public.academic_courses where id=coalesce(new.course_id,new.stream_course_id);
  end if;
  if (v_criterion='college' and (new.college_id is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state,new.course_id,new.stream_course_id,new.stream,new.graduation_year)<>1 or new.education_level is not null))
     or (v_criterion='branch' and (new.branch_id is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state,new.course_id,new.stream_course_id,new.stream,new.graduation_year)<>1 or new.education_level is not null))
     or (v_criterion='academic_year' and (new.academic_year is null or new.education_level is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state,new.course_id,new.stream_course_id,new.stream,new.graduation_year)<>1))
     or (v_criterion='education_level' and (new.education_level is null or new.academic_year is not null or num_nonnulls(new.college_id,new.branch_id,new.country_code,new.state,new.course_id,new.stream_course_id,new.stream,new.graduation_year)<>0))
     or (v_criterion='country' and (new.country_code is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state,new.course_id,new.stream_course_id,new.stream,new.graduation_year)<>1 or new.education_level is not null))
     or (v_criterion='state' and (new.state is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state,new.course_id,new.stream_course_id,new.stream,new.graduation_year)<>1 or new.education_level is not null))
     or (v_criterion='course' and (new.course_id is null or v_course_kind='higher_secondary_stream' or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state,new.course_id,new.stream_course_id,new.stream,new.graduation_year)<>1 or new.education_level is not null))
     or (v_criterion='stream' and (new.stream_course_id is null or v_course_kind is distinct from 'higher_secondary_stream' or new.stream is not null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state,new.course_id,new.stream_course_id,new.graduation_year)<>1 or new.education_level is not null))
     or (v_criterion='graduation_year' and (new.graduation_year is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state,new.course_id,new.stream_course_id,new.stream,new.graduation_year)<>1 or new.education_level is not null)) then
    raise exception 'eligibility value must match its criterion type';
  end if;
  return new;
end; $$;

create or replace function private.is_student_eligible_for_opportunity(p_opportunity_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.opportunities o where o.id=p_opportunity_id and (
      o.eligibility_mode='unrestricted'
      or (o.eligibility_mode='restricted'
        and exists(select 1 from public.student_profiles sp where sp.user_id=(select auth.uid()))
        and not exists(
          select 1 from public.opportunity_eligibility_groups g
          join public.student_profiles sp on sp.user_id=(select auth.uid())
          left join public.colleges c on c.id=sp.verified_college_id
          where g.opportunity_id=o.id and g.criterion<>'custom' and (
            (g.operator='include' and not exists(select 1 from public.opportunity_eligibility e where e.group_id=g.id and (
              (g.criterion='college' and e.college_id=sp.verified_college_id)
              or (g.criterion='branch' and e.branch_id=sp.verified_branch_id)
              or (g.criterion='academic_year' and e.academic_year=sp.verified_academic_year and e.education_level=sp.verified_education_level)
              or (g.criterion='education_level' and e.education_level=sp.verified_education_level and e.academic_year is null)
              or (g.criterion='course' and e.course_id=sp.verified_course_id)
              or (g.criterion='stream' and e.stream_course_id=sp.verified_course_id)
              or (g.criterion='graduation_year' and e.graduation_year=sp.verified_graduation_year)
              or (g.criterion='country' and e.country_code=c.country_code)
              or (g.criterion='state' and e.state=c.state)
            )))
            or (g.operator='exclude' and exists(select 1 from public.opportunity_eligibility e where e.group_id=g.id and (
              (g.criterion='college' and e.college_id=sp.verified_college_id)
              or (g.criterion='branch' and e.branch_id=sp.verified_branch_id)
              or (g.criterion='academic_year' and e.academic_year=sp.verified_academic_year and e.education_level=sp.verified_education_level)
              or (g.criterion='education_level' and e.education_level=sp.verified_education_level and e.academic_year is null)
              or (g.criterion='course' and e.course_id=sp.verified_course_id)
              or (g.criterion='stream' and e.stream_course_id=sp.verified_course_id)
              or (g.criterion='graduation_year' and e.graduation_year=sp.verified_graduation_year)
              or (g.criterion='country' and e.country_code=c.country_code)
              or (g.criterion='state' and e.state=c.state)
            )))
          )
        )
      )
    )
  );
$$;
revoke all on function private.is_student_eligible_for_opportunity(uuid) from public, anon;
grant execute on function private.is_student_eligible_for_opportunity(uuid) to authenticated;

-- Avoid a silent trigger cancellation on DELETE. A local/server service-role
-- maintenance operation may remove explicitly synthetic fixture rows; users cannot.
create or replace function private.guard_opportunity()
returns trigger language plpgsql set search_path = ''
as $$ begin
  if auth.uid() is null then
    if tg_op='DELETE' and coalesce(auth.role(),'')='service_role' then return old; end if;
    if tg_op='DELETE' then raise exception 'opportunities are archived rather than deleted'; end if;
    return new;
  end if;
  if tg_op='INSERT' then
    if new.created_by<>(select auth.uid()) then raise exception 'created_by must be the authenticated user'; end if;
    if new.organisation_id is null then
      if new.status<>'pending_review' or not private.can_discover_opportunities() or new.source_url is null
        or not private.is_safe_external_https_url(new.registration_url) or not private.is_safe_external_https_url(new.source_url) then
        raise exception 'student submissions require a complete verified student profile, safe source URL, and moderation';
      end if;
    elsif new.status<>'draft' or not private.is_organisation_member(new.organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]) then
      raise exception 'organisation members may create drafts only';
    end if;
    return new;
  end if;
  if tg_op='UPDATE' then
    if new.created_by is distinct from old.created_by or new.organisation_id is distinct from old.organisation_id then
      raise exception 'opportunity owner and creator are immutable';
    end if;
    if new.eligibility_mode is distinct from old.eligibility_mode then
      if old.status not in ('draft','pending_review')
        or (new.eligibility_mode='restricted' and not private.eligibility_is_complete(old.id,new.eligibility_mode))
        or (new.eligibility_mode='unrestricted' and exists(select 1 from public.opportunity_eligibility_groups g where g.opportunity_id=old.id)) then
        raise exception 'eligibility mode can only change while a draft or pending submission is complete';
      end if;
    end if;
    if new.status is distinct from old.status then
      if old.status='draft' and new.status='published' and old.organisation_id is not null
        and private.is_verified_organisation(old.organisation_id)
        and private.is_organisation_member(old.organisation_id,array['owner','admin','publisher']::public.organisation_permission[])
        and private.eligibility_is_complete(old.id,new.eligibility_mode)
        and new.registration_deadline>statement_timestamp()
        and (new.ends_at is null or new.ends_at>statement_timestamp()) then
        new.published_at:=statement_timestamp();
      elsif old.status='pending_review' and new.status in ('published','rejected') and private.can_review() then
        if new.status='published' and (not private.eligibility_is_complete(old.id,new.eligibility_mode)
          or new.registration_deadline<=statement_timestamp() or (new.ends_at is not null and new.ends_at<=statement_timestamp())) then
          raise exception 'publication requires complete eligibility and an active registration and event window';
        end if;
        new.published_at:=case when new.status='published' then statement_timestamp() else null end;
      elsif old.status='published' and new.status in ('cancelled','archived') and old.organisation_id is not null
        and private.is_organisation_member(old.organisation_id,array['owner','admin','publisher']::public.organisation_permission[]) then
        null;
      else raise exception 'invalid or unauthorized opportunity lifecycle transition';
      end if;
    end if;
    if old.status in ('published','cancelled','archived') and (
      new.title is distinct from old.title or new.description is distinct from old.description or
      new.registration_url is distinct from old.registration_url or new.registration_deadline is distinct from old.registration_deadline or
      new.registration_opens_at is distinct from old.registration_opens_at or new.category_id is distinct from old.category_id or
      new.opportunity_type_id is distinct from old.opportunity_type_id or new.eligibility_mode is distinct from old.eligibility_mode
    ) then raise exception 'published opportunity content is immutable; cancel or archive it'; end if;
    new.updated_at:=statement_timestamp();
    return new;
  end if;
  raise exception 'opportunities are archived rather than deleted';
end; $$;

-- All custom criteria are descriptive self-checks. Structured criteria are
-- evaluated as AND across groups, OR within a group, then exclusions apply.
create or replace view public.discoverable_opportunities with (security_invoker=true) as
select o.*,
  case when o.registration_opens_at is not null and o.registration_opens_at>statement_timestamp() then 'opening_soon' else 'open' end as registration_state,
  case when o.starts_at is null or o.starts_at>statement_timestamp() then 'upcoming'
       when o.ends_at is null or o.ends_at>statement_timestamp() then 'ongoing' else 'completed' end as event_state,
  exists(select 1 from public.opportunity_eligibility_groups g where g.opportunity_id=o.id and g.criterion='custom') as has_self_assessed_eligibility
from public.opportunities o
where private.can_discover_opportunities() and o.status='published'
  and o.registration_deadline>statement_timestamp()
  and (o.registration_opens_at is null or o.registration_opens_at<=statement_timestamp()+interval '14 days')
  and (o.ends_at is null or o.ends_at>statement_timestamp())
  and private.is_student_eligible_for_opportunity(o.id)
  and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id))
       or (o.organisation_id is null and o.source_url is not null));
revoke all on public.discoverable_opportunities from public, anon;
grant select on public.discoverable_opportunities to authenticated;
create or replace view public.active_opportunities with (security_invoker=true) as
select o.* from public.discoverable_opportunities o where o.registration_state='open';
revoke all on public.active_opportunities from anon, authenticated;
grant select on public.active_opportunities to authenticated;

-- Personalised, deterministic scoring over a bounded, eligible result set.
-- This SECURITY INVOKER RPC preserves table RLS and uses verified fields only
-- for eligibility. Interests and skills are ranking signals, never proof.
create or replace function public.search_opportunities(
  p_query text default null,
  p_category_id uuid default null,
  p_opportunity_type_id uuid default null,
  p_participation_format public.participation_format default null,
  p_state text default null,
  p_city text default null,
  p_free_only boolean default false,
  p_registration_status text default 'all',
  p_event_from timestamptz default null,
  p_event_to timestamptz default null,
  p_participation_mode public.participation_mode default null,
  p_sort text default 'recommended',
  p_page_size integer default 12,
  p_offset integer default 0,
  p_opportunity_id uuid default null
)
returns table (
  id uuid,title text,description text,category_id uuid,category_name text,opportunity_type_id uuid,opportunity_type_name text,
  organisation_id uuid,host_name text,host_is_verified boolean,host_institution_id uuid,banner_path text,
  country_code text,state text,district text,city text,venue text,participation_format public.participation_format,
  registration_opens_at timestamptz,registration_deadline timestamptz,starts_at timestamptz,ends_at timestamptz,
  registration_url text,official_url text,source_url text,registration_fee numeric,currency_code text,prize_information text,
  participation_mode public.participation_mode,minimum_team_size smallint,maximum_team_size smallint,
  eligibility_mode text,eligibility_instructions text[],has_self_assessed_eligibility boolean,
  subject_interests text[],skill_tags text[],registration_state text,event_state text,score numeric,reasons text[],
  status public.opportunity_status,published_at timestamptz,created_at timestamptz,total_count bigint
)
language plpgsql stable security invoker set search_path = ''
as $$
declare v_query text:=nullif(pg_catalog.left(pg_catalog.btrim(coalesce(p_query,'')),120),'');
begin
  if not private.can_discover_opportunities() then raise exception 'verified complete student profile required' using errcode='42501'; end if;
  if coalesce(p_page_size,12)<1 or p_page_size>50 or coalesce(p_offset,0)<0 or p_offset>5000 then
    raise exception 'invalid pagination limits';
  end if;
  if p_sort not in ('recommended','recent','closing','upcoming') then raise exception 'invalid sort order'; end if;
  if p_registration_status not in ('all','open','opening_soon') then raise exception 'invalid registration status'; end if;
  return query
  with candidates as (
    select o.*,c.name as category_label,t.name as type_label,
      coalesce(org.name,host.name) as display_host,
      coalesce(org.name is not null and private.is_verified_organisation(o.organisation_id),false) as verified_host,
      (o.registration_opens_at is not null and o.registration_opens_at>statement_timestamp()) as opening_soon,
      exists(select 1 from public.opportunity_eligibility_groups g where g.opportunity_id=o.id and g.criterion='custom') as custom_eligibility,
      exists(select 1 from public.student_interests si join public.opportunity_interests oi on oi.interest_id=si.interest_id where si.user_id=(select auth.uid()) and oi.opportunity_id=o.id) as matched_interest,
      exists(select 1 from public.student_custom_interests sci where sci.user_id=(select auth.uid()) and o.search_document @@ websearch_to_tsquery('simple',sci.name)) as matched_custom_interest,
      exists(select 1 from public.student_opportunity_preferences pref join public.student_discovery_preferences dp on dp.user_id=pref.user_id where pref.user_id=(select auth.uid()) and pref.opportunity_type_id=o.opportunity_type_id and not dp.all_opportunity_types) as matched_type,
      exists(select 1 from public.student_profile_skills s left join public.skills sk on sk.id=s.skill_id join public.opportunity_skills os on os.opportunity_id=o.id and os.skill_id=s.skill_id where s.user_id=(select auth.uid()) and sk.is_active)
        or exists(select 1 from public.student_profile_skills s join public.opportunity_skills os on os.opportunity_id=o.id join public.skills sk on sk.id=os.skill_id where s.user_id=(select auth.uid()) and s.custom_skill_name is not null and lower(btrim(s.custom_skill_name))=lower(btrim(sk.name))) as matched_skill,
      coalesce((select array_agg(distinct i.name order by i.name) from public.opportunity_interests oi join public.interests i on i.id=oi.interest_id where oi.opportunity_id=o.id and i.is_active),array[]::text[]) as interest_labels,
      coalesce((select array_agg(distinct s.name order by s.name) from public.opportunity_skills os join public.skills s on s.id=os.skill_id where os.opportunity_id=o.id and s.is_active),array[]::text[]) as skill_labels,
      coalesce((select array_agg(g.description order by g.created_at) from public.opportunity_eligibility_groups g where g.opportunity_id=o.id and g.criterion='custom'),array[]::text[]) as eligibility_notes
    from public.discoverable_opportunities o
    join public.categories c on c.id=o.category_id
    left join public.opportunity_types t on t.id=o.opportunity_type_id
    left join public.organisations org on org.id=o.organisation_id
    left join public.colleges host on host.id=o.host_institution_id
    where (p_opportunity_id is null or o.id=p_opportunity_id)
      and (p_category_id is null or o.category_id=p_category_id)
      and (p_opportunity_type_id is null or o.opportunity_type_id=p_opportunity_type_id)
      and (p_participation_format is null or o.participation_format=p_participation_format)
      and (p_state is null or lower(coalesce(o.state,''))=lower(p_state))
      and (p_city is null or lower(coalesce(o.city,''))=lower(p_city))
      and (not coalesce(p_free_only,false) or o.registration_fee=0)
      and (p_registration_status='all' or (p_registration_status='open' and not (o.registration_opens_at is not null and o.registration_opens_at>statement_timestamp()))
        or (p_registration_status='opening_soon' and o.registration_opens_at>statement_timestamp()))
      and (p_event_from is null or o.starts_at>=p_event_from)
      and (p_event_to is null or o.starts_at<=p_event_to)
      and (p_participation_mode is null or o.participation_mode=p_participation_mode)
      and (v_query is null or o.search_document @@ websearch_to_tsquery('simple',v_query)
        or c.name ilike '%'||v_query||'%' or coalesce(t.name,'') ilike '%'||v_query||'%'
        or coalesce(org.name,host.name,'') ilike '%'||v_query||'%'
        or exists(select 1 from public.opportunity_interests oi join public.interests i on i.id=oi.interest_id where oi.opportunity_id=o.id and i.name ilike '%'||v_query||'%')
        or exists(select 1 from public.opportunity_skills os join public.skills s on s.id=os.skill_id where os.opportunity_id=o.id and s.name ilike '%'||v_query||'%'))
  ), scored as (
    select c.*,
      ((case when c.matched_interest or c.matched_custom_interest then 30 else 0 end)
       +(case when c.matched_type then 20 else 0 end)
       +(case when c.matched_skill then 10 else 0 end)
       +(case when c.registration_deadline<=statement_timestamp()+interval '48 hours' then 10
              when c.registration_deadline<=statement_timestamp()+interval '7 days' then 6
              when c.registration_deadline<=statement_timestamp()+interval '14 days' then 3 else 0 end)
       +(case when c.published_at>=statement_timestamp()-interval '7 days' then 4
              when c.published_at>=statement_timestamp()-interval '30 days' then 2 else 0 end))::numeric as ranking_score
    from candidates c
  )
  select s.id,s.title,s.description,s.category_id,s.category_label,s.opportunity_type_id,s.type_label,s.organisation_id,
    s.display_host,s.verified_host,s.host_institution_id,s.banner_path,s.country_code,s.state,s.district,s.city,s.venue,s.participation_format,
    s.registration_opens_at,s.registration_deadline,s.starts_at,s.ends_at,s.registration_url,s.official_url,s.source_url,
    s.registration_fee,s.currency_code,s.prize_information,s.participation_mode,s.minimum_team_size,s.maximum_team_size,
    s.eligibility_mode,s.eligibility_notes,s.custom_eligibility,s.interest_labels,s.skill_labels,
    case when s.opening_soon then 'opening_soon' else 'open' end,
    case when s.starts_at is null or s.starts_at>statement_timestamp() then 'upcoming'
      when s.ends_at is null or s.ends_at>statement_timestamp() then 'ongoing' else 'completed' end,
    s.ranking_score,
    array_remove(array[case when s.matched_interest or s.matched_custom_interest then 'Matches your selected interests' end,
      case when s.matched_type then 'Matches your preferred opportunity types' end,
      case when s.matched_skill then 'Relevant to your listed skills' end,
      case when s.registration_deadline<=statement_timestamp()+interval '7 days' then 'Registration closing soon' end,
      case when s.eligibility_mode='unrestricted' then 'No additional academic restriction listed' end],null),
    s.status,s.published_at,s.created_at,count(*) over() as total_count
  from scored s
  order by
    case when p_sort='recommended' then s.ranking_score end desc,
    case when p_sort='recent' then s.published_at end desc,
    case when p_sort='closing' then s.registration_deadline end asc,
    case when p_sort='upcoming' then s.starts_at end asc,
    s.published_at desc,s.id asc
  limit p_page_size offset p_offset;
end; $$;
revoke all on function public.search_opportunities(text,uuid,uuid,public.participation_format,text,text,boolean,text,timestamptz,timestamptz,public.participation_mode,text,integer,integer,uuid) from public,anon;
grant execute on function public.search_opportunities(text,uuid,uuid,public.participation_format,text,text,boolean,text,timestamptz,timestamptz,public.participation_mode,text,integer,integer,uuid) to authenticated;

-- Atomic, current-user-only submission. A student-submitted listing is always
-- pending review and never receives organiser verification.
create or replace function public.submit_student_opportunity(
  p_title text,p_description text,p_category_id uuid,p_opportunity_type_id uuid,
  p_registration_url text,p_source_url text,p_registration_deadline timestamptz,
  p_registration_opens_at timestamptz,p_starts_at timestamptz,p_ends_at timestamptz,
  p_participation_format public.participation_format,p_country_code text,p_state text,p_district text,p_city text,p_venue text,
  p_registration_fee numeric,p_currency_code text,p_prize_information text,p_participation_mode public.participation_mode,
  p_minimum_team_size smallint,p_maximum_team_size smallint,p_host_institution_id uuid,
  p_eligibility_instructions text,p_interest_ids uuid[],p_skill_ids uuid[]
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_user_id uuid:=(select auth.uid()); v_id uuid:=extensions.gen_random_uuid(); v_mode text;
begin
  if v_user_id is null or not private.can_discover_opportunities() then raise exception 'verified complete student profile required' using errcode='42501'; end if;
  if char_length(btrim(p_title)) not between 5 and 240 or char_length(btrim(p_description)) not between 20 and 30000
    or p_registration_deadline is null or p_registration_deadline<=statement_timestamp()
    or not private.is_safe_external_https_url(p_registration_url) or not private.is_safe_external_https_url(p_source_url)
    or (p_registration_opens_at is not null and p_registration_opens_at>=p_registration_deadline)
    or (p_ends_at is not null and (p_starts_at is null or p_ends_at<=p_starts_at))
    or coalesce(cardinality(p_interest_ids),0)>20 or coalesce(cardinality(p_skill_ids),0)>20 then
    raise exception 'invalid opportunity details';
  end if;
  if not exists(select 1 from public.categories where id=p_category_id and is_active)
    or not exists(select 1 from public.opportunity_types where id=p_opportunity_type_id and is_active)
    or not exists(select 1 from public.opportunity_types where id=p_opportunity_type_id and category_id=p_category_id) then
    raise exception 'active matching category and opportunity type are required';
  end if;
  if p_host_institution_id is not null and not exists(select 1 from public.colleges where id=p_host_institution_id and is_active) then
    raise exception 'unknown host institution';
  end if;
  if exists(select 1 from unnest(coalesce(p_interest_ids,array[]::uuid[])) x where not exists(select 1 from public.interests i where i.id=x and i.is_active))
    or exists(select 1 from unnest(coalesce(p_skill_ids,array[]::uuid[])) x where not exists(select 1 from public.skills s where s.id=x and s.is_active)) then
    raise exception 'unknown interest or skill';
  end if;
  if coalesce(p_registration_fee,0)<0 or coalesce(p_currency_code,'INR') !~ '^[A-Z]{3}$' then raise exception 'invalid registration fee'; end if;
  if p_participation_mode='individual' and (p_minimum_team_size is not null or p_maximum_team_size is not null)
    or p_participation_mode<>'individual' and (p_minimum_team_size is null or p_maximum_team_size is null or p_minimum_team_size<1 or p_maximum_team_size<p_minimum_team_size or p_maximum_team_size>100) then
    raise exception 'invalid participation team size';
  end if;
  v_mode:=case when nullif(btrim(coalesce(p_eligibility_instructions,'')),'') is null then 'unrestricted' else 'restricted' end;
  insert into public.opportunities(id,title,description,organisation_id,category_id,opportunity_type_id,created_by,status,eligibility_mode,
    participation_format,country_code,state,district,city,venue,host_institution_id,starts_at,ends_at,registration_opens_at,registration_deadline,
    registration_url,official_url,source_url,registration_fee,currency_code,prize_information,participation_mode,minimum_team_size,maximum_team_size)
  values(v_id,btrim(p_title),btrim(p_description),null,p_category_id,p_opportunity_type_id,v_user_id,'pending_review',v_mode,
    p_participation_format,coalesce(p_country_code,'IN'),nullif(btrim(p_state),''),nullif(btrim(p_district),''),nullif(btrim(p_city),''),nullif(btrim(p_venue),''),
    p_host_institution_id,p_starts_at,p_ends_at,p_registration_opens_at,p_registration_deadline,p_registration_url,p_source_url,p_source_url,
    coalesce(p_registration_fee,0),coalesce(p_currency_code,'INR'),nullif(btrim(p_prize_information),''),p_participation_mode,p_minimum_team_size,p_maximum_team_size);
  if v_mode='restricted' then
    insert into public.opportunity_eligibility_groups(opportunity_id,criterion,operator,description)
      values(v_id,'custom','include',btrim(p_eligibility_instructions));
  end if;
  insert into public.opportunity_interests(opportunity_id,interest_id)
    select v_id,x from unnest(coalesce(p_interest_ids,array[]::uuid[])) x on conflict do nothing;
  insert into public.opportunity_skills(opportunity_id,skill_id)
    select v_id,x from unnest(coalesce(p_skill_ids,array[]::uuid[])) x on conflict do nothing;
  insert into public.opportunity_submissions(opportunity_id,submitter_id,status) values(v_id,v_user_id,'pending_review');
  return v_id;
end; $$;
revoke all on function public.submit_student_opportunity(text,text,uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,timestamptz,public.participation_format,text,text,text,text,text,numeric,text,text,public.participation_mode,smallint,smallint,uuid,text,uuid[],uuid[]) from public,anon,authenticated;

-- Saved historical listings remain available only to the owner of that bookmark.
drop policy opportunity_read on public.opportunities;
create policy opportunity_read on public.opportunities for select to authenticated using (
  private.can_review()
  or (status='published' and registration_deadline>statement_timestamp() and (ends_at is null or ends_at>statement_timestamp())
    and private.can_discover_opportunities() and private.is_student_eligible_for_opportunity(id)
    and ((organisation_id is not null and private.is_verified_organisation(organisation_id)) or (organisation_id is null and source_url is not null)))
  or (private.can_discover_opportunities() and status in ('published','cancelled','archived')
    and exists(select 1 from public.saved_opportunities so where so.user_id=(select auth.uid()) and so.opportunity_id=id))
  or (organisation_id is not null and private.is_organisation_member(organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]))
  or (created_by=(select auth.uid()) and organisation_id is null)
);
drop policy saved_opportunity_self on public.saved_opportunities;
create policy saved_opportunity_self on public.saved_opportunities for all to authenticated
  using(user_id=(select auth.uid()) and private.can_discover_opportunities())
  with check(user_id=(select auth.uid()) and private.can_discover_opportunities());

-- One active report of a given reason per student/listing prevents report spam.
create unique index reports_one_open_opportunity_reason_idx on public.reports(reporter_id,opportunity_id,reason_code)
  where opportunity_id is not null and status in ('open','reviewing');

create unique index notifications_submission_once_idx on public.notifications(user_id,opportunity_id,kind)
  where kind='submission_update' and opportunity_id is not null;
create or replace function private.notify_opportunity_submission_decision()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.status='pending_review' and new.status in ('published','rejected') then
    insert into public.notifications(user_id,opportunity_id,kind,title,body)
    values(new.submitter_id,new.opportunity_id,'submission_update',
      case when new.status='published' then 'Your opportunity was approved' else 'Your opportunity needs an update' end,
      case when new.status='published' then 'Your submitted opportunity has passed moderation and is now available to eligible students.'
        else 'A reviewer has declined this listing. Check your submissions for any feedback.' end)
    on conflict do nothing;
  end if;
  return new;
end; $$;
revoke all on function private.notify_opportunity_submission_decision() from public,anon,authenticated;
create trigger notify_opportunity_submission_decision after update of status on public.opportunity_submissions
  for each row execute function private.notify_opportunity_submission_decision();

comment on column public.opportunities.registration_opens_at is 'UTC instant when registration opens. Null means registration is open immediately.';
comment on column public.opportunities.opportunity_type_id is 'Fine-grained type; category_id remains the broad existing category.';
comment on column public.opportunities.search_document is 'Indexed server-side search fields. Related category/host/interest/skill text is joined by search_opportunities.';
comment on table public.opportunity_interests is 'Public subject-interest tags for moderation-approved opportunity listings.';
comment on table public.opportunity_skills is 'Suggested skills for matching only; never an eligibility or verification claim.';
comment on function public.search_opportunities(text,uuid,uuid,public.participation_format,text,text,boolean,text,timestamptz,timestamptz,public.participation_mode,text,integer,integer,uuid)
  is 'Bounded, personalized search over RLS-protected, active, academically eligible listings. Registration opening soon means within 14 days.';

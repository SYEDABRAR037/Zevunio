-- Avoid the full-window count pass and defer ranking arithmetic until it is needed.
-- Exact result totals, stable ordering, output scores and the existing eligibility,
-- publication, deadline, RLS and SECURITY INVOKER checks are preserved.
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
  p_opportunity_id uuid default null,
  p_paid_only boolean default false,
  p_registration_deadline_from timestamptz default null,
  p_registration_deadline_to timestamptz default null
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
declare
  v_query text := nullif(pg_catalog.left(pg_catalog.btrim(coalesce(p_query,'')),120),'');
  v_user_id uuid := auth.uid();
  v_interest_ids uuid[] := array[]::uuid[];
  v_type_ids uuid[] := array[]::uuid[];
  v_skill_ids uuid[] := array[]::uuid[];
  v_custom_interest_names text[] := array[]::text[];
  v_all_opportunity_types boolean := true;
begin
  if not private.can_discover_opportunities() then
    raise exception 'verified complete student profile required' using errcode='42501';
  end if;
  if coalesce(p_page_size,12)<1 or p_page_size>50 or coalesce(p_offset,0)<0 or p_offset>5000 then
    raise exception 'invalid pagination limits';
  end if;
  if p_sort not in ('recommended','recent','closing','upcoming') then raise exception 'invalid sort order'; end if;
  if p_registration_status not in ('all','open','opening_soon') then raise exception 'invalid registration status'; end if;
  if p_event_from is not null and p_event_to is not null and p_event_from>p_event_to then raise exception 'invalid event date range'; end if;
  if p_registration_deadline_from is not null and p_registration_deadline_to is not null
    and p_registration_deadline_from>p_registration_deadline_to then raise exception 'invalid registration deadline range'; end if;

  select coalesce(pg_catalog.array_agg(si.interest_id),array[]::uuid[])
    into v_interest_ids
  from public.student_interests si where si.user_id=v_user_id;

  select coalesce(pg_catalog.array_agg(pref.opportunity_type_id),array[]::uuid[]),
         coalesce(pg_catalog.bool_and(dp.all_opportunity_types),true)
    into v_type_ids,v_all_opportunity_types
  from public.student_discovery_preferences dp
  left join public.student_opportunity_preferences pref on pref.user_id=dp.user_id
  where dp.user_id=v_user_id;

  select coalesce(pg_catalog.array_agg(distinct matches.skill_id),array[]::uuid[])
    into v_skill_ids
  from (
    select s.skill_id
    from public.student_profile_skills s
    join public.skills sk on sk.id=s.skill_id and sk.is_active
    where s.user_id=v_user_id and s.skill_id is not null
    union
    select sk.id
    from public.student_profile_skills s
    join public.skills sk on lower(pg_catalog.btrim(sk.name))=lower(pg_catalog.btrim(s.custom_skill_name)) and sk.is_active
    where s.user_id=v_user_id and s.custom_skill_name is not null
  ) matches;

  select coalesce(pg_catalog.array_agg(sci.name),array[]::text[])
    into v_custom_interest_names
  from public.student_custom_interests sci where sci.user_id=v_user_id;

  return query
  with interest_matches as materialized (
    select distinct oi.opportunity_id
    from public.opportunity_interests oi
    where oi.interest_id=any(v_interest_ids)
  ),
  skill_matches as materialized (
    select distinct os.opportunity_id
    from public.opportunity_skills os
    where os.skill_id=any(v_skill_ids)
  ),
  candidates as materialized (
    select o.id,o.category_id,o.opportunity_type_id,o.registration_deadline,o.registration_opens_at,
      o.starts_at,o.ends_at,o.published_at,o.created_at,o.status,o.eligibility_mode,
      (o.registration_opens_at is not null and o.registration_opens_at>statement_timestamp()) as opening_soon,
      (im.opportunity_id is not null) as matched_interest,
      (coalesce(cardinality(v_custom_interest_names),0)>0 and exists(
        select 1 from unnest(v_custom_interest_names) ci(name)
        where o.search_document @@ websearch_to_tsquery('simple',ci.name)
      )) as matched_custom_interest,
      (not v_all_opportunity_types and o.opportunity_type_id=any(v_type_ids)) as matched_type,
      (sm.opportunity_id is not null) as matched_skill
    from public.discoverable_opportunities o
    join public.categories c on c.id=o.category_id
    left join public.opportunity_types t on t.id=o.opportunity_type_id
    left join public.organisations org on org.id=o.organisation_id
    left join public.colleges host on host.id=o.host_institution_id
    left join interest_matches im on im.opportunity_id=o.id
    left join skill_matches sm on sm.opportunity_id=o.id
    where (p_opportunity_id is null or o.id=p_opportunity_id)
      and (p_category_id is null or o.category_id=p_category_id)
      and (p_opportunity_type_id is null or o.opportunity_type_id=p_opportunity_type_id)
      and (p_participation_format is null or o.participation_format=p_participation_format)
      and (p_state is null or lower(coalesce(o.state,''))=lower(p_state))
      and (p_city is null or lower(coalesce(o.city,''))=lower(p_city))
      and (not coalesce(p_free_only,false) or o.registration_fee=0)
      and (not coalesce(p_paid_only,false) or o.registration_fee>0)
      and (p_registration_status='all' or (p_registration_status='open' and not (o.registration_opens_at is not null and o.registration_opens_at>statement_timestamp()))
        or (p_registration_status='opening_soon' and o.registration_opens_at>statement_timestamp()))
      and (p_event_from is null or o.starts_at>=p_event_from)
      and (p_event_to is null or o.starts_at<=p_event_to)
      and (p_registration_deadline_from is null or o.registration_deadline>=p_registration_deadline_from)
      and (p_registration_deadline_to is null or o.registration_deadline<=p_registration_deadline_to)
      and (p_participation_mode is null or o.participation_mode=p_participation_mode)
      and (v_query is null or o.search_document @@ websearch_to_tsquery('simple',v_query)
        or c.name ilike '%'||v_query||'%' or coalesce(t.name,'') ilike '%'||v_query||'%'
        or coalesce(org.name,host.name,'') ilike '%'||v_query||'%'
        or exists(select 1 from public.opportunity_interests oi join public.interests i on i.id=oi.interest_id where oi.opportunity_id=o.id and i.name ilike '%'||v_query||'%')
        or exists(select 1 from public.opportunity_skills os join public.skills s on s.id=os.skill_id where os.opportunity_id=o.id and s.name ilike '%'||v_query||'%'))
  ),
  candidate_totals as materialized (
    select count(*)::bigint as total_count
    from candidates
  ),
  ranked_candidates as materialized (
    select c.id,c.registration_deadline,c.published_at,c.created_at,c.starts_at,c.status,c.eligibility_mode,
      c.opening_soon,c.matched_interest,c.matched_custom_interest,c.matched_type,c.matched_skill,
      case when p_sort='recommended' then (
        (case when c.matched_interest or c.matched_custom_interest then w.interest_match_points else 0 end)
        +(case when c.matched_type then w.opportunity_type_match_points else 0 end)
        +(case when c.matched_skill then w.listed_skill_match_points else 0 end)
        +(case when c.registration_deadline<=statement_timestamp()+interval '48 hours' then w.deadline_48h_points
               when c.registration_deadline<=statement_timestamp()+interval '7 days' then w.deadline_7d_points
               when c.registration_deadline<=statement_timestamp()+interval '14 days' then w.deadline_14d_points else 0 end)
        +(case when c.published_at>=statement_timestamp()-interval '7 days' then w.recency_7d_points
               when c.published_at>=statement_timestamp()-interval '30 days' then w.recency_30d_points else 0 end)
      )::numeric else 0::numeric end as sort_score
    from candidates c
    cross join private.get_opportunity_recommendation_weights() w
  ),
  page as materialized (
    select r.id,r.sort_score,t.total_count,r.opening_soon,r.matched_interest,r.matched_custom_interest,
      r.matched_type,r.matched_skill,r.eligibility_mode,r.registration_deadline,r.published_at,r.starts_at
    from ranked_candidates r
    cross join candidate_totals t
    order by
      case when p_sort='recommended' then r.sort_score end desc,
      case when p_sort='recent' then r.published_at end desc,
      case when p_sort='closing' then r.registration_deadline end asc,
      case when p_sort='upcoming' then r.starts_at end asc,
      r.published_at desc,r.id asc
    limit coalesce(p_page_size,12) offset coalesce(p_offset,0)
  ),
  page_with_score as materialized (
    select p.id,p.total_count,p.opening_soon,p.matched_interest,p.matched_custom_interest,
      p.matched_type,p.matched_skill,p.eligibility_mode,p.registration_deadline,p.published_at,p.starts_at,
      case when p_sort='recommended' then p.sort_score else (
        (case when p.matched_interest or p.matched_custom_interest then w.interest_match_points else 0 end)
        +(case when p.matched_type then w.opportunity_type_match_points else 0 end)
        +(case when p.matched_skill then w.listed_skill_match_points else 0 end)
        +(case when p.registration_deadline<=statement_timestamp()+interval '48 hours' then w.deadline_48h_points
               when p.registration_deadline<=statement_timestamp()+interval '7 days' then w.deadline_7d_points
               when p.registration_deadline<=statement_timestamp()+interval '14 days' then w.deadline_14d_points else 0 end)
        +(case when p.published_at>=statement_timestamp()-interval '7 days' then w.recency_7d_points
               when p.published_at>=statement_timestamp()-interval '30 days' then w.recency_30d_points else 0 end)
      )::numeric end as ranking_score
    from page p
    cross join private.get_opportunity_recommendation_weights() w
  )
  select o.id,o.title,o.description,o.category_id,c.name,o.opportunity_type_id,t.name,o.organisation_id,
    coalesce(org.name,host.name,o.host_name),
    coalesce(org.name is not null and private.is_verified_organisation(o.organisation_id),false),
    o.host_institution_id,o.banner_path,o.country_code,o.state,o.district,o.city,o.venue,o.participation_format,
    o.registration_opens_at,o.registration_deadline,o.starts_at,o.ends_at,o.registration_url,o.official_url,o.source_url,
    o.registration_fee,o.currency_code,o.prize_information,o.participation_mode,o.minimum_team_size,o.maximum_team_size,
    o.eligibility_mode,
    coalesce((select array_agg(g.description order by g.created_at) from public.opportunity_eligibility_groups g where g.opportunity_id=o.id and g.criterion='custom'),array[]::text[]),
    exists(select 1 from public.opportunity_eligibility_groups g where g.opportunity_id=o.id and g.criterion='custom'),
    coalesce((select array_agg(distinct i.name order by i.name) from public.opportunity_interests oi join public.interests i on i.id=oi.interest_id where oi.opportunity_id=o.id and i.is_active),array[]::text[]),
    coalesce((select array_agg(distinct sk.name order by sk.name) from public.opportunity_skills os join public.skills sk on sk.id=os.skill_id where os.opportunity_id=o.id and sk.is_active),array[]::text[]),
    case when p.opening_soon then 'opening_soon' else 'open' end,
    case when o.starts_at is null or o.starts_at>statement_timestamp() then 'upcoming'
      when o.ends_at is null or o.ends_at>statement_timestamp() then 'ongoing' else 'completed' end,
    p.ranking_score,
    array_remove(array[case when p.matched_interest or p.matched_custom_interest then 'Matches your selected interests' end,
      case when p.matched_type then 'Matches your preferred opportunity types' end,
      case when p.matched_skill then 'Relevant to your listed skills' end,
      case when o.registration_deadline<=statement_timestamp()+interval '7 days' then 'Registration closing soon' end,
      case when o.eligibility_mode='unrestricted' then 'No additional academic restriction listed' end],null),
    o.status,o.published_at,o.created_at,p.total_count
  from page_with_score p
  join public.discoverable_opportunities o on o.id=p.id
  join public.categories c on c.id=o.category_id
  left join public.opportunity_types t on t.id=o.opportunity_type_id
  left join public.organisations org on org.id=o.organisation_id
  left join public.colleges host on host.id=o.host_institution_id
  order by
    case when p_sort='recommended' then p.ranking_score end desc,
    case when p_sort='recent' then p.published_at end desc,
    case when p_sort='closing' then p.registration_deadline end asc,
    case when p_sort='upcoming' then p.starts_at end asc,
    p.published_at desc,p.id asc;
end; $$;

revoke all on function public.search_opportunities(text,uuid,uuid,public.participation_format,text,text,boolean,text,timestamptz,timestamptz,public.participation_mode,text,integer,integer,uuid,boolean,timestamptz,timestamptz) from public,anon;
grant execute on function public.search_opportunities(text,uuid,uuid,public.participation_format,text,text,boolean,text,timestamptz,timestamptz,public.participation_mode,text,integer,integer,uuid,boolean,timestamptz,timestamptz) to authenticated;

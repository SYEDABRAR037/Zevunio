-- Build all four dashboard lists from one authorized, eligibility-filtered
-- candidate set. This avoids four concurrent full recommendation RPC scans.
-- The function is SECURITY INVOKER; discoverable_opportunities and its RLS
-- checks remain the source of truth for every returned listing.
create function public.get_opportunity_dashboard()
returns table (
  section text,
  section_position integer,
  id uuid,
  title text,
  category_name text,
  opportunity_type_name text,
  host_name text,
  host_is_verified boolean,
  banner_path text,
  state text,
  city text,
  participation_format public.participation_format,
  registration_deadline timestamptz,
  registration_fee numeric,
  currency_code text,
  participation_mode public.participation_mode,
  minimum_team_size smallint,
  maximum_team_size smallint,
  has_self_assessed_eligibility boolean,
  registration_state text,
  reasons text[]
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_interest_ids uuid[] := array[]::uuid[];
  v_type_ids uuid[] := array[]::uuid[];
  v_skill_ids uuid[] := array[]::uuid[];
  v_custom_interest_names text[] := array[]::text[];
  v_all_opportunity_types boolean := true;
begin
  if not private.can_discover_opportunities() then
    raise exception 'verified complete student profile required' using errcode = '42501';
  end if;

  select coalesce(pg_catalog.array_agg(si.interest_id), array[]::uuid[])
    into v_interest_ids
  from public.student_interests si
  where si.user_id = v_user_id;

  select coalesce(pg_catalog.array_agg(pref.opportunity_type_id), array[]::uuid[]),
         coalesce(pg_catalog.bool_and(dp.all_opportunity_types), true)
    into v_type_ids, v_all_opportunity_types
  from public.student_discovery_preferences dp
  left join public.student_opportunity_preferences pref on pref.user_id = dp.user_id
  where dp.user_id = v_user_id;

  select coalesce(pg_catalog.array_agg(distinct matches.skill_id), array[]::uuid[])
    into v_skill_ids
  from (
    select s.skill_id
    from public.student_profile_skills s
    join public.skills sk on sk.id = s.skill_id and sk.is_active
    where s.user_id = v_user_id and s.skill_id is not null
    union
    select sk.id
    from public.student_profile_skills s
    join public.skills sk on lower(pg_catalog.btrim(sk.name)) = lower(pg_catalog.btrim(s.custom_skill_name)) and sk.is_active
    where s.user_id = v_user_id and s.custom_skill_name is not null
  ) matches;

  select coalesce(pg_catalog.array_agg(sci.name), array[]::text[])
    into v_custom_interest_names
  from public.student_custom_interests sci
  where sci.user_id = v_user_id;

  return query
  with interest_matches as materialized (
    select distinct oi.opportunity_id
    from public.opportunity_interests oi
    where oi.interest_id = any(v_interest_ids)
  ),
  skill_matches as materialized (
    select distinct os.opportunity_id
    from public.opportunity_skills os
    where os.skill_id = any(v_skill_ids)
  ),
  candidates as materialized (
    select o.id, o.category_id, o.opportunity_type_id, o.registration_deadline,
      o.registration_opens_at, o.starts_at, o.ends_at, o.published_at, o.created_at,
      o.status, o.eligibility_mode, o.registration_fee, o.currency_code,
      o.participation_mode, o.minimum_team_size, o.maximum_team_size,
      o.participation_format, o.state, o.city,
      o.registration_opens_at is not null and o.registration_opens_at > statement_timestamp() as opening_soon,
      o.has_self_assessed_eligibility,
      im.opportunity_id is not null as matched_interest,
      coalesce(cardinality(v_custom_interest_names), 0) > 0 and exists (
        select 1 from unnest(v_custom_interest_names) ci(name)
        where o.search_document @@ websearch_to_tsquery('simple', ci.name)
      ) as matched_custom_interest,
      not v_all_opportunity_types and o.opportunity_type_id = any(v_type_ids) as matched_type,
      sm.opportunity_id is not null as matched_skill,
      ((case when im.opportunity_id is not null or (coalesce(cardinality(v_custom_interest_names), 0) > 0 and exists (
          select 1 from unnest(v_custom_interest_names) ci(name)
          where o.search_document @@ websearch_to_tsquery('simple', ci.name)
        )) then w.interest_match_points else 0 end)
       +(case when not v_all_opportunity_types and o.opportunity_type_id = any(v_type_ids) then w.opportunity_type_match_points else 0 end)
       +(case when sm.opportunity_id is not null then w.listed_skill_match_points else 0 end)
       +(case when o.registration_deadline <= statement_timestamp() + interval '48 hours' then w.deadline_48h_points
              when o.registration_deadline <= statement_timestamp() + interval '7 days' then w.deadline_7d_points
              when o.registration_deadline <= statement_timestamp() + interval '14 days' then w.deadline_14d_points else 0 end)
       +(case when o.published_at >= statement_timestamp() - interval '7 days' then w.recency_7d_points
              when o.published_at >= statement_timestamp() - interval '30 days' then w.recency_30d_points else 0 end))::numeric as ranking_score
    from public.discoverable_opportunities o
    left join interest_matches im on im.opportunity_id = o.id
    left join skill_matches sm on sm.opportunity_id = o.id
    cross join private.get_opportunity_recommendation_weights() w
  ),
  ranked as materialized (
    select c.*,
      row_number() over (order by c.ranking_score desc, c.published_at desc, c.id asc) as recommended_position,
      row_number() over (order by c.registration_deadline asc, c.published_at desc, c.id asc) as closing_position,
      row_number() over (order by c.published_at desc, c.id asc) as recent_position,
      row_number() over (order by c.starts_at asc nulls last, c.published_at desc, c.id asc) as upcoming_position
    from candidates c
  ),
  section_rows as (
    select 'recommended'::text as section, 1::integer as section_order, r.recommended_position::integer as section_position,
      r.id, r.matched_interest, r.matched_custom_interest, r.matched_type, r.matched_skill, r.opening_soon, r.has_self_assessed_eligibility
    from ranked r where r.recommended_position <= 6
    union all
    select 'closing', 2, r.closing_position::integer,
      r.id, r.matched_interest, r.matched_custom_interest, r.matched_type, r.matched_skill, r.opening_soon, r.has_self_assessed_eligibility
    from ranked r where r.closing_position <= 3
    union all
    select 'recent', 3, r.recent_position::integer,
      r.id, r.matched_interest, r.matched_custom_interest, r.matched_type, r.matched_skill, r.opening_soon, r.has_self_assessed_eligibility
    from ranked r where r.recent_position <= 3
    union all
    select 'upcoming', 4, r.upcoming_position::integer,
      r.id, r.matched_interest, r.matched_custom_interest, r.matched_type, r.matched_skill, r.opening_soon, r.has_self_assessed_eligibility
    from ranked r where r.upcoming_position <= 3
  )
  select p.section, p.section_position, o.id, o.title, c.name, t.name,
    coalesce(org.name, host.name, o.host_name),
    coalesce(org.name is not null and private.is_verified_organisation(o.organisation_id), false),
    o.banner_path, o.state, o.city, o.participation_format, o.registration_deadline,
    o.registration_fee, o.currency_code, o.participation_mode, o.minimum_team_size, o.maximum_team_size,
    o.has_self_assessed_eligibility,
    case when p.opening_soon then 'opening_soon' else 'open' end,
    array_remove(array[
      case when p.matched_interest or p.matched_custom_interest then 'Matches your selected interests' end,
      case when p.matched_type then 'Matches your preferred opportunity types' end,
      case when p.matched_skill then 'Relevant to your listed skills' end,
      case when o.registration_deadline <= statement_timestamp() + interval '7 days' then 'Registration closing soon' end,
      case when o.eligibility_mode = 'unrestricted' then 'No additional academic restriction listed' end
    ], null)
  from section_rows p
  join public.discoverable_opportunities o on o.id = p.id
  join public.categories c on c.id = o.category_id
  left join public.opportunity_types t on t.id = o.opportunity_type_id
  left join public.organisations org on org.id = o.organisation_id
  left join public.colleges host on host.id = o.host_institution_id
  order by p.section_order, p.section_position;
end;
$$;

revoke all on function public.get_opportunity_dashboard() from public, anon;
grant execute on function public.get_opportunity_dashboard() to authenticated;
comment on function public.get_opportunity_dashboard() is
  'Returns bounded personalized dashboard sections from one live, eligibility-filtered candidate set as an invoker; no cross-user cache.';

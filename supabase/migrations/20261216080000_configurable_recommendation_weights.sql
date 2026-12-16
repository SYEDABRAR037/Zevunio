-- Deployment-owned scoring weights keep ranking deterministic and adjustable
-- without giving API roles write access to recommendation policy.
create table private.opportunity_recommendation_weights (
  singleton boolean primary key default true check (singleton),
  interest_match_points smallint not null default 30 check (interest_match_points between 0 and 100),
  opportunity_type_match_points smallint not null default 20 check (opportunity_type_match_points between 0 and 100),
  listed_skill_match_points smallint not null default 10 check (listed_skill_match_points between 0 and 100),
  deadline_48h_points smallint not null default 10 check (deadline_48h_points between 0 and 100),
  deadline_7d_points smallint not null default 6 check (deadline_7d_points between 0 and 100),
  deadline_14d_points smallint not null default 3 check (deadline_14d_points between 0 and 100),
  recency_7d_points smallint not null default 4 check (recency_7d_points between 0 and 100),
  recency_30d_points smallint not null default 2 check (recency_30d_points between 0 and 100),
  updated_at timestamptz not null default statement_timestamp(),
  check (deadline_48h_points >= deadline_7d_points and deadline_7d_points >= deadline_14d_points),
  check (recency_7d_points >= recency_30d_points)
);
revoke all on private.opportunity_recommendation_weights from public, anon, authenticated, service_role;
insert into private.opportunity_recommendation_weights(singleton)
values (true) on conflict (singleton) do nothing;

create or replace function private.get_opportunity_recommendation_weights()
returns table (
  interest_match_points smallint,
  opportunity_type_match_points smallint,
  listed_skill_match_points smallint,
  deadline_48h_points smallint,
  deadline_7d_points smallint,
  deadline_14d_points smallint,
  recency_7d_points smallint,
  recency_30d_points smallint
)
language sql stable security definer set search_path = ''
as $$
  select w.interest_match_points,w.opportunity_type_match_points,w.listed_skill_match_points,
    w.deadline_48h_points,w.deadline_7d_points,w.deadline_14d_points,w.recency_7d_points,w.recency_30d_points
  from private.opportunity_recommendation_weights w where w.singleton
$$;
revoke all on function private.get_opportunity_recommendation_weights() from public, anon, service_role;
grant execute on function private.get_opportunity_recommendation_weights() to authenticated;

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
      ((case when c.matched_interest or c.matched_custom_interest then w.interest_match_points else 0 end)
       +(case when c.matched_type then w.opportunity_type_match_points else 0 end)
       +(case when c.matched_skill then w.listed_skill_match_points else 0 end)
       +(case when c.registration_deadline<=statement_timestamp()+interval '48 hours' then w.deadline_48h_points
              when c.registration_deadline<=statement_timestamp()+interval '7 days' then w.deadline_7d_points
              when c.registration_deadline<=statement_timestamp()+interval '14 days' then w.deadline_14d_points else 0 end)
       +(case when c.published_at>=statement_timestamp()-interval '7 days' then w.recency_7d_points
              when c.published_at>=statement_timestamp()-interval '30 days' then w.recency_30d_points else 0 end))::numeric as ranking_score
    from candidates c
    cross join private.get_opportunity_recommendation_weights() w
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

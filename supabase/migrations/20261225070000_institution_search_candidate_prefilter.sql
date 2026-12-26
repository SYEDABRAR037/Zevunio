-- Rank only institution rows that matched the bounded search predicate.
-- The previous SQL function could evaluate its correlated alias-score query
-- across the full 26k+ institution directory before returning 12 results.
-- Candidate materialization keeps relevance semantics and RLS intact while
-- making expensive per-row ranking proportional to the matching result set.
create or replace function public.search_colleges(
  p_query text,
  p_limit integer default 12,
  p_offset integer default 0
)
returns table(
  id uuid,
  name text,
  city text,
  district text,
  state text,
  institution_type text,
  ownership_type text,
  aishe_code text,
  relevance real,
  source_location_label text,
  provenance_status text
)
language sql stable set search_path = ''
as $$
  with q as materialized (
    select lower(btrim(coalesce(p_query, ''))) as normalized
  ), candidates as materialized (
    select c.id
    from public.colleges c
    cross join q
    where c.is_active
      and char_length(q.normalized) between 2 and 80
      and (
        lower(c.name) like '%' || q.normalized || '%'
        or lower(c.name) operator(extensions.%) q.normalized
        or lower(coalesce(c.city, '')) like '%' || q.normalized || '%'
        or lower(coalesce(c.district, '')) like '%' || q.normalized || '%'
        or lower(coalesce(c.state, '')) like '%' || q.normalized || '%'
        or lower(coalesce(c.source_location_label, '')) like '%' || q.normalized || '%'
        or lower(coalesce(c.source_parent_location_label, '')) like '%' || q.normalized || '%'
        or exists (
          select 1
          from public.college_aliases a
          where a.college_id = c.id
            and (
              lower(a.alias) like '%' || q.normalized || '%'
              or lower(a.alias) operator(extensions.%) q.normalized
            )
        )
      )
  ), ranked as (
    select
      c.id,
      c.name,
      c.city,
      c.district,
      c.state,
      c.institution_type,
      c.ownership_type,
      c.aishe_code,
      c.source_location_label,
      c.provenance_status,
      greatest(
        case when lower(c.name) = q.normalized then 100.0 else 0 end,
        case when lower(c.name) like q.normalized || '%' then 90.0 else 0 end,
        case when lower(coalesce(c.city, '')) = q.normalized then 96.0 else 0 end,
        case when lower(coalesce(c.district, '')) = q.normalized then 94.0 else 0 end,
        case when lower(coalesce(c.state, '')) = q.normalized then 92.0 else 0 end,
        case when lower(c.name) like '%' || q.normalized || '%' then 80.0 else 0 end,
        case when lower(coalesce(c.city, '')) like '%' || q.normalized || '%' then 91.0 else 0 end,
        case when lower(coalesce(c.district, '')) like '%' || q.normalized || '%' then 89.0 else 0 end,
        case when lower(coalesce(c.state, '')) like '%' || q.normalized || '%' then 87.0 else 0 end,
        case when lower(coalesce(c.source_location_label, '')) like '%' || q.normalized || '%' then 60.0 else 0 end,
        case when lower(coalesce(c.source_parent_location_label, '')) like '%' || q.normalized || '%' then 58.0 else 0 end,
        coalesce((
          select max(
            case
              when lower(a.alias) = q.normalized then 98.0
              when lower(a.alias) like q.normalized || '%' then 92.0
              when lower(a.alias) like '%' || q.normalized || '%' then 86.0
              else extensions.similarity(q.normalized, lower(a.alias)) * 60.0
            end
          )
          from public.college_aliases a
          where a.college_id = c.id
        ), 0.0),
        extensions.similarity(q.normalized, lower(c.name)) * 60.0
      )::real as rank_score
    from candidates candidate
    join public.colleges c on c.id = candidate.id
    cross join q
  )
  select
    r.id,
    r.name,
    r.city,
    r.district,
    r.state,
    r.institution_type,
    r.ownership_type,
    r.aishe_code,
    r.rank_score,
    r.source_location_label,
    r.provenance_status
  from ranked r
  order by r.rank_score desc, r.name
  limit greatest(1, least(coalesce(p_limit, 12), 20))
  offset greatest(0, least(coalesce(p_offset, 0), 1000));
$$;

revoke all on function public.search_colleges(text, integer, integer) from public, anon;
grant execute on function public.search_colleges(text, integer, integer) to authenticated;

-- Preserve the same student/reviewer policy while planning the stable role
-- checks once per statement instead of invoking them once for each directory
-- row. These are current database-role checks, not JWT metadata or caches.
alter policy college_verified_read on public.colleges
  using ((select private.has_role('student')) or (select private.can_review()));
alter policy college_aliases_student_read on public.college_aliases
  using ((select private.has_role('student')) or (select private.can_review()));

-- Correct the effective public leaderboard RPC without changing its grant boundary.
-- The previous definition referenced an undeclared scores alias. Keep the
-- minimum cohort size private and preserve only explicit-consent entries.
create or replace function public.my_campus_ambassador_leaderboard(
  p_scope text,
  p_scope_id uuid,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  u uuid := (select auth.uid());
  n integer := least(greatest(coalesce(p_limit, 25), 1), 50);
  o integer := least(greatest(coalesce(p_offset, 0), 0), 10000);
begin
  if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then
    raise exception 'verified student required' using errcode = '42501';
  end if;

  if not coalesce((select f.leaderboard_enabled from private.campus_ambassador_feature_flags f where f.singleton), false) then
    return jsonb_build_object('enabled', false, 'suppressed', true, 'minimum', 5, 'rows', '[]'::jsonb, 'total', 0);
  end if;

  if p_scope is null or p_scope not in ('programme', 'cohort', 'campus') or p_scope_id is null then
    raise exception 'select one supported leaderboard scope' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from private.campus_ambassador_memberships as m
    join private.campus_ambassador_cohorts as h on h.id = m.cohort_id
    join private.campus_ambassador_programmes as p on p.id = h.programme_id
    where m.applicant_user_id = u
      and m.status = 'active'
      and m.training_review_status = 'approved'
      and private.is_active_campus_ambassador(u, m.cohort_id)
      and (
        (p_scope = 'programme' and p.id = p_scope_id)
        or (p_scope = 'cohort' and h.id = p_scope_id)
        or (p_scope = 'campus' and m.college_id = p_scope_id)
      )
  ) then
    raise exception 'active member of this leaderboard scope required' using errcode = '42501';
  end if;

  return (
    with scores as (
      select
        m.id,
        consent.public_alias,
        consent.show_campus,
        campus.name as campus,
        coalesce((
          select sum(ledger.points_delta)::integer
          from private.campus_ambassador_impact_ledger as ledger
          where ledger.membership_id = m.id
            and ledger.entry_type = 'award'
            and not exists (
              select 1
              from private.campus_ambassador_impact_ledger as reversed
              where reversed.reverses_entry_id = ledger.id
            )
        ), 0) as score
      from private.campus_ambassador_memberships as m
      join private.campus_ambassador_leaderboard_consent as consent
        on consent.membership_id = m.id and consent.opted_in
      join private.campus_ambassador_cohorts as h on h.id = m.cohort_id
      join private.campus_ambassador_programmes as p on p.id = h.programme_id
      join public.colleges as campus on campus.id = m.college_id
      where m.status = 'active'
        and m.training_review_status = 'approved'
        and private.is_active_campus_ambassador(m.applicant_user_id, m.cohort_id)
        and (
          (p_scope = 'programme' and p.id = p_scope_id)
          or (p_scope = 'cohort' and h.id = p_scope_id)
          or (p_scope = 'campus' and campus.id = p_scope_id)
        )
    ), counts as (
      select count(*)::integer as total from scores
    ), ranked as (
      select
        s.*,
        dense_rank() over (order by s.score desc) as rank,
        row_number() over (order by s.score desc, s.public_alias collate "C", s.id) as row_no
      from scores as s
    )
    select jsonb_build_object(
      'enabled', true,
      'suppressed', counts.total < 5,
      'minimum', 5,
      'total', case when counts.total < 5 then 0 else counts.total end,
      'rows', case when counts.total < 5 then '[]'::jsonb else coalesce(
        jsonb_agg(jsonb_build_object(
          'position', ranked.row_no,
          'rank', ranked.rank,
          'alias', ranked.public_alias,
          'score', ranked.score,
          'campus', case when ranked.show_campus then ranked.campus else null end,
          'badges', coalesce((
            select jsonb_agg(definition.title order by definition.title, definition.achievement_key)
            from private.campus_ambassador_achievement_awards as award
            join private.campus_ambassador_achievement_definitions as definition
              on definition.achievement_key = award.achievement_key
              and definition.policy_version = award.policy_version
            where award.membership_id = ranked.id and award.status = 'issued'
          ), '[]'::jsonb)
        ) order by ranked.row_no)
        filter (where ranked.row_no between o + 1 and o + n),
        '[]'::jsonb
      ) end
    )
    from counts
    left join ranked on counts.total >= 5
    group by counts.total
  );
end;
$$;

revoke all on function public.my_campus_ambassador_leaderboard(text, uuid, integer, integer) from public, anon;
grant execute on function public.my_campus_ambassador_leaderboard(text, uuid, integer, integer) to authenticated;

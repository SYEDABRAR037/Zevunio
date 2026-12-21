-- Return only the existence of a student profile image to reviewers. This
-- avoids requesting private image URLs for profiles that have no stored path.
-- The object key remains inaccessible and image bytes still use the authorized
-- server route.
drop function public.admin_student_directory(text,text,text,integer,integer);

create function public.admin_student_directory(
  p_search text default '',
  p_status text default 'all',
  p_completion text default 'all',
  p_limit integer default 25,
  p_offset integer default 0
)
returns table(
  user_id uuid,
  full_name text,
  email text,
  registered_at timestamptz,
  verification_status text,
  approved_at timestamptz,
  profile_complete boolean,
  institution text,
  city text,
  state text,
  course text,
  branch text,
  academic_year smallint,
  photo_available boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_role('administrator') then
    raise exception 'administrator permission required' using errcode='42501';
  end if;
  if p_status not in ('all','approved','pending_review','rejected','expired','revoked','not_submitted')
     or p_completion not in ('all','complete','incomplete') then
    raise exception 'invalid student filter';
  end if;

  return query
  with students as (
    select r.user_id,
      coalesce(nullif(p.display_name,''),'Student') as full_name,
      u.email::text as email,
      u.created_at as registered_at,
      case when v.status='approved' and v.expires_at<=statement_timestamp() then 'expired'
           else coalesce(v.status::text,'not_submitted') end as status,
      case when v.status='approved' then v.reviewed_at else null end as approved_at,
      private.is_student_profile_complete(r.user_id) as is_complete,
      coalesce(vc.name,c.name,sp.custom_institution_name) as institution,
      coalesce(vc.city,c.city,sp.custom_institution_city) as city,
      coalesce(vc.state,c.state,sp.custom_institution_state) as state,
      coalesce(vcourse.name,course.name,sp.custom_course_name) as course,
      coalesce(vbranch.name,branch.name,sp.custom_specialisation_name) as branch,
      coalesce(sp.verified_academic_year,sp.academic_year) as academic_year,
      coalesce(nullif(p.avatar_path,''),'')<>'' as photo_available
    from public.user_roles r
    join auth.users u on u.id=r.user_id
    left join public.profiles p on p.user_id=r.user_id
    left join public.student_profiles sp on sp.user_id=r.user_id
    left join public.student_verifications v on v.user_id=r.user_id
    left join public.colleges c on c.id=sp.college_id
    left join public.colleges vc on vc.id=sp.verified_college_id
    left join public.academic_courses course on course.id=sp.course_id
    left join public.academic_courses vcourse on vcourse.id=sp.verified_course_id
    left join public.academic_branches branch on branch.id=sp.branch_id
    left join public.academic_branches vbranch on vbranch.id=sp.verified_branch_id
    where r.role='student' and u.deleted_at is null
  )
  select s.user_id,s.full_name,s.email,s.registered_at,s.status,s.approved_at,
    s.is_complete,s.institution,s.city,s.state,s.course,s.branch,s.academic_year,s.photo_available
  from students s
  where (p_status='all' or s.status=p_status)
    and (p_completion='all' or (p_completion='complete' and s.is_complete)
      or (p_completion='incomplete' and not s.is_complete))
    and (nullif(btrim(p_search),'') is null
      or lower(concat_ws(' ',s.full_name,s.email,s.institution,s.city,s.state,s.course,s.branch,s.academic_year))
        like '%'||lower(btrim(p_search))||'%')
  order by s.registered_at desc,s.user_id
  limit greatest(1,least(coalesce(p_limit,25),50))
  offset greatest(0,least(coalesce(p_offset,0),100000));
end;
$$;

revoke all on function public.admin_student_directory(text,text,text,integer,integer) from public, anon;
grant execute on function public.admin_student_directory(text,text,text,integer,integer) to authenticated;
comment on function public.admin_student_directory(text,text,text,integer,integer) is
  'Administrator-only paginated student directory; photo_available is a boolean and never exposes a private Storage object path.';

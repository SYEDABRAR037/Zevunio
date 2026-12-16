-- Let administrators inspect a student account even if a profile row is missing.
-- This preserves the existing not-found response for non-student user IDs.

create or replace function public.admin_student_profile(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not private.has_role('administrator') then
    raise exception 'administrator permission required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.user_roles r
    where r.user_id = p_user_id and r.role = 'student'
  ) then
    return null;
  end if;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), 'admin.student_profile_viewed', 'student_profile', p_user_id,
    '{"source":"admin_student_management"}'::jsonb);

  select jsonb_build_object(
    'account', jsonb_build_object(
      'user_id', u.id,
      'full_name', coalesce(p.display_name, ''),
      'email', u.email,
      'registered_at', u.created_at,
      'email_confirmed_at', u.email_confirmed_at,
      'account_status', case
        when u.deleted_at is not null then 'deleted'
        when u.banned_until > statement_timestamp() then 'suspended'
        else 'active'
      end,
      'profile_complete', private.is_student_profile_complete(u.id)
    ),
    'missing_profile_fields', to_jsonb(private.admin_student_profile_missing_fields(u.id)),
    'academics', jsonb_build_object(
      'claimed', jsonb_build_object(
        'institution', coalesce(c.name, sp.custom_institution_name),
        'institution_type', sp.custom_institution_type,
        'city', coalesce(c.city, sp.custom_institution_city),
        'state', coalesce(c.state, sp.custom_institution_state),
        'course', coalesce(course.name, sp.custom_course_name),
        'branch', coalesce(branch.name, sp.custom_specialisation_name),
        'academic_year', sp.academic_year,
        'graduation_year', sp.graduation_year
      ),
      'approved', jsonb_build_object(
        'institution', vc.name,
        'city', vc.city,
        'state', vc.state,
        'course', vcourse.name,
        'branch', vbranch.name,
        'academic_year', sp.verified_academic_year,
        'graduation_year', sp.verified_graduation_year,
        'reverification_required', sp.academic_reverification_required_at is not null
      )
    ),
    'personal', jsonb_build_object(
      'bio', p.bio,
      'photo_available', exists (
        select 1 from storage.objects o
        where o.name = p.avatar_path and o.bucket_id = 'student-profile-photos'
          and p.avatar_path ~ ('^' || u.id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$')
      ),
      'skills', coalesce((
        select jsonb_agg(coalesce(k.name, s.custom_skill_name) order by coalesce(k.name, s.custom_skill_name))
        from public.student_profile_skills s
        left join public.skills k on k.id = s.skill_id
        where s.user_id = u.id
      ), '[]'::jsonb),
      'interests', coalesce((
        select jsonb_agg(i.name order by i.name)
        from public.student_interests si
        join public.interests i on i.id = si.interest_id
        where si.user_id = u.id
      ), '[]'::jsonb),
      'custom_interests', coalesce((
        select jsonb_agg(ci.name order by ci.name)
        from public.student_custom_interests ci
        where ci.user_id = u.id
      ), '[]'::jsonb),
      'discovery', jsonb_build_object(
        'explore_everything', coalesce(dp.explore_everything, false),
        'all_opportunity_types', coalesce(dp.all_opportunity_types, true)
      ),
      'opportunity_types', coalesce((
        select jsonb_agg(t.name order by t.sort_order, t.name)
        from public.student_opportunity_preferences pref
        join public.opportunity_types t on t.id = pref.opportunity_type_id
        where pref.user_id = u.id
      ), '[]'::jsonb),
      'social', jsonb_build_object(
        'linkedin', social.linkedin_url,
        'instagram', social.instagram_url,
        'github', social.github_url,
        'portfolio', social.portfolio_url,
        'achievements', coalesce(social.achievements, array[]::text[])
      )
    ),
    'verification', jsonb_build_object(
      'status', case
        when v.status = 'approved' and v.expires_at <= statement_timestamp() then 'expired'
        else coalesce(v.status::text, 'not_submitted')
      end,
      'submitted_at', v.submitted_at,
      'reviewed_at', v.reviewed_at,
      'expires_at', v.expires_at,
      'rejection_reason_code', v.rejection_reason_code,
      'history', coalesce((
        select jsonb_agg(jsonb_build_object(
          'action', a.action,
          'created_at', a.created_at,
          'actor_id', a.actor_id,
          'metadata', a.metadata
        ) order by a.created_at desc)
        from public.audit_logs a
        where a.entity_type = 'student_verifications' and a.entity_id = u.id
      ), '[]'::jsonb)
    )
  )
  into v_result
  from auth.users u
  left join public.profiles p on p.user_id = u.id
  left join public.student_profiles sp on sp.user_id = u.id
  left join public.colleges c on c.id = sp.college_id
  left join public.colleges vc on vc.id = sp.verified_college_id
  left join public.academic_courses course on course.id = sp.course_id
  left join public.academic_courses vcourse on vcourse.id = sp.verified_course_id
  left join public.academic_branches branch on branch.id = sp.branch_id
  left join public.academic_branches vbranch on vbranch.id = sp.verified_branch_id
  left join public.student_verifications v on v.user_id = u.id
  left join public.student_social_profiles social on social.user_id = u.id
  left join public.student_discovery_preferences dp on dp.user_id = u.id
  where u.id = p_user_id;

  return v_result;
end;
$$;

revoke all on function public.admin_student_profile(uuid) from public, anon;
grant execute on function public.admin_student_profile(uuid) to authenticated;

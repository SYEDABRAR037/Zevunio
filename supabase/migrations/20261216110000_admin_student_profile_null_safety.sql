-- Keep the administrator profile contract safe for students who have not
-- created a social-profile row yet. Also return the mandatory fields still
-- needed to complete the profile, using the same checks as the discovery gate.

create or replace function private.admin_student_profile_missing_fields(p_user_id uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_missing text[] := array[]::text[];
begin
  if not private.has_role('administrator') then
    raise exception 'administrator permission required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.user_roles r
    where r.user_id = p_user_id and r.role = 'student'
  ) then
    return v_missing;
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.user_id = p_user_id and char_length(btrim(p.display_name)) between 2 and 100
  ) then v_missing := array_append(v_missing, 'full_name'); end if;

  if not exists (
    select 1 from auth.users u
    where u.id = p_user_id and u.email_confirmed_at is not null
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= statement_timestamp())
  ) then v_missing := array_append(v_missing, 'confirmed_email'); end if;

  if not exists (
    select 1 from public.student_profiles sp
    where sp.user_id = p_user_id and sp.verified_college_id is not null
      and sp.academic_reverification_required_at is null
  ) then v_missing := array_append(v_missing, 'verified_institution'); end if;

  if not exists (
    select 1 from public.student_profiles sp
    where sp.user_id = p_user_id and sp.academic_reverification_required_at is null
      and (sp.verified_course_id is not null or nullif(btrim(sp.verified_custom_course_name), '') is not null)
  ) then v_missing := array_append(v_missing, 'verified_course'); end if;

  if not exists (
    select 1
    from public.student_profiles sp
    left join public.academic_courses c on c.id = sp.verified_course_id
    where sp.user_id = p_user_id and sp.academic_reverification_required_at is null
      and case when coalesce(c.requires_specialisation, false)
        then sp.verified_branch_id is not null or nullif(btrim(sp.verified_custom_specialisation_name), '') is not null
        else true end
  ) then v_missing := array_append(v_missing, 'verified_specialisation'); end if;

  if not exists (
    select 1 from public.student_profiles sp
    where sp.user_id = p_user_id and sp.verified_academic_year is not null
      and sp.academic_reverification_required_at is null
  ) then v_missing := array_append(v_missing, 'academic_year'); end if;

  if not exists (
    select 1 from public.student_profiles sp
    where sp.user_id = p_user_id and sp.verified_graduation_year is not null
      and sp.academic_reverification_required_at is null
  ) then v_missing := array_append(v_missing, 'graduation_year'); end if;

  if not exists (
    select 1 from public.student_profiles sp
    where sp.user_id = p_user_id and sp.adult_pilot_attested_at is not null
      and sp.adult_pilot_policy_version = 'adult-only-pilot-v1'
  ) then v_missing := array_append(v_missing, 'adult_pilot_attestation'); end if;

  if not exists (
    select 1 from public.profiles p
    join storage.objects o on o.name = p.avatar_path and o.bucket_id = 'student-profile-photos'
    where p.user_id = p_user_id
      and p.avatar_path ~ ('^' || p_user_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$')
  ) then v_missing := array_append(v_missing, 'profile_photo'); end if;

  if not exists (
    select 1 from public.profiles p
    where p.user_id = p_user_id and char_length(btrim(p.bio)) between 20 and 500
  ) then v_missing := array_append(v_missing, 'bio'); end if;

  if not exists (
    select 1 from public.student_profile_skills s
    left join public.skills k on k.id = s.skill_id
    where s.user_id = p_user_id
      and ((s.skill_id is not null and k.is_active)
        or (s.custom_skill_name is not null and char_length(btrim(s.custom_skill_name)) between 2 and 80))
  ) then v_missing := array_append(v_missing, 'skill'); end if;

  if not (
    exists (
      select 1 from public.student_interests si
      join public.interests i on i.id = si.interest_id
      where si.user_id = p_user_id and i.is_active
    )
    or exists (
      select 1 from public.student_custom_interests ci
      where ci.user_id = p_user_id and char_length(btrim(ci.name)) between 2 and 80
    )
    or exists (
      select 1 from public.student_discovery_preferences dp
      where dp.user_id = p_user_id and dp.explore_everything
    )
  ) then v_missing := array_append(v_missing, 'interest'); end if;

  if not exists (
    select 1 from public.student_social_profiles s
    where s.user_id = p_user_id and private.is_valid_social_profile_url(s.linkedin_url, 'linkedin')
  ) then v_missing := array_append(v_missing, 'linkedin_profile'); end if;

  if not exists (
    select 1 from public.student_social_profiles s
    where s.user_id = p_user_id and private.is_valid_social_profile_url(s.instagram_url, 'instagram')
  ) then v_missing := array_append(v_missing, 'instagram_profile'); end if;

  if not exists (
    select 1 from public.student_social_profiles s
    where s.user_id = p_user_id and private.is_valid_social_profile_url(s.github_url, 'github')
  ) then v_missing := array_append(v_missing, 'github_profile'); end if;

  return v_missing;
end;
$$;

revoke all on function private.admin_student_profile_missing_fields(uuid) from public, anon, authenticated;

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
      'full_name', p.display_name,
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
  join public.profiles p on p.user_id = u.id
  join public.student_profiles sp on sp.user_id = u.id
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

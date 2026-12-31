-- Expose only a compact JSON API for student opportunity submission. The
-- implementation remains a restricted SECURITY DEFINER function and derives
-- the submitter from auth.uid().
create or replace function public.submit_student_opportunity_json(p_payload jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_interests uuid[]; v_skills uuid[]; v_opportunity_id uuid;
begin
  if pg_catalog.jsonb_typeof(p_payload)<>'object' or pg_catalog.octet_length(p_payload::text)>40000 then
    raise exception 'invalid opportunity submission payload';
  end if;
  select coalesce(array_agg(value::uuid),array[]::uuid[]) into v_interests
    from pg_catalog.jsonb_array_elements_text(coalesce(p_payload->'interest_ids','[]'::jsonb)) as x(value);
  select coalesce(array_agg(value::uuid),array[]::uuid[]) into v_skills
    from pg_catalog.jsonb_array_elements_text(coalesce(p_payload->'skill_ids','[]'::jsonb)) as x(value);
  v_opportunity_id:=public.submit_student_opportunity(
    p_payload->>'title',p_payload->>'description',(p_payload->>'category_id')::uuid,(p_payload->>'opportunity_type_id')::uuid,
    p_payload->>'registration_url',p_payload->>'source_url',(p_payload->>'registration_deadline')::timestamptz,
    nullif(p_payload->>'registration_opens_at','')::timestamptz,nullif(p_payload->>'starts_at','')::timestamptz,
    nullif(p_payload->>'ends_at','')::timestamptz,(p_payload->>'participation_format')::public.participation_format,
    coalesce(nullif(p_payload->>'country_code',''),'IN'),p_payload->>'state',p_payload->>'district',p_payload->>'city',p_payload->>'venue',
    coalesce(nullif(p_payload->>'registration_fee','')::numeric,0),coalesce(nullif(p_payload->>'currency_code',''),'INR'),
    p_payload->>'prize_information',(p_payload->>'participation_mode')::public.participation_mode,
    nullif(p_payload->>'minimum_team_size','')::smallint,nullif(p_payload->>'maximum_team_size','')::smallint,
    nullif(p_payload->>'host_institution_id','')::uuid,p_payload->>'eligibility_instructions',v_interests,v_skills
  );
  update public.opportunities set host_name=nullif(pg_catalog.btrim(p_payload->>'host_name'),'') where id=v_opportunity_id;
  return v_opportunity_id;
end; $$;
revoke all on function public.submit_student_opportunity_json(jsonb) from public,anon;
grant execute on function public.submit_student_opportunity_json(jsonb) to authenticated;

-- Narrow column privileges for institution/organisation drafts. Lifecycle and
-- authorisation remain enforced by the existing RLS policies and triggers.
grant insert (opportunity_type_id,registration_opens_at,district,host_institution_id,official_url)
  on public.opportunities to authenticated;
grant update (opportunity_type_id,registration_opens_at,district,host_institution_id,official_url)
  on public.opportunities to authenticated;
grant insert (host_name) on public.opportunities to authenticated;
grant update (host_name) on public.opportunities to authenticated;
grant insert (course_id,stream_course_id,stream,graduation_year,education_level)
  on public.opportunity_eligibility to authenticated;

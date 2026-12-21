-- Phase 5B–D: draft authoring, structured eligibility and direct publication
-- for currently approved organisations with a publish-capable member.

create or replace function public.save_organiser_opportunity_draft(
  p_organisation_id uuid,
  p_opportunity_id uuid,
  p_payload jsonb,
  p_publish boolean default false
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid(); v_id uuid; v_op public.opportunities%rowtype;
  v_group jsonb; v_value jsonb; v_group_id uuid; v_mode text;
  v_interests uuid[]; v_skills uuid[];
begin
  if v_user is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>40000 then
    raise exception 'valid opportunity details are required';
  end if;
  if not private.is_organisation_member(p_organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]) then
    raise exception 'opportunity editor permission required' using errcode = '42501';
  end if;
  if char_length(coalesce(p_payload->>'title','')) not between 5 and 240
    or char_length(coalesce(p_payload->>'description','')) not between 20 and 30000
    or not private.is_safe_external_https_url(p_payload->>'registration_url')
    or (nullif(p_payload->>'source_url','') is not null and not private.is_safe_external_https_url(p_payload->>'source_url'))
    or (nullif(p_payload->>'official_url','') is not null and not private.is_safe_external_https_url(p_payload->>'official_url'))
    or (p_payload->>'participation_format') not in ('online','offline','hybrid')
    or (p_payload->>'participation_mode') not in ('individual','team','either') then
    raise exception 'opportunity details are invalid';
  end if;
  if nullif(p_payload->>'registration_deadline','') is null
    or (nullif(p_payload->>'registration_opens_at','') is not null and (p_payload->>'registration_opens_at')::timestamptz >= (p_payload->>'registration_deadline')::timestamptz)
    or (nullif(p_payload->>'starts_at','') is not null and nullif(p_payload->>'ends_at','') is not null and (p_payload->>'ends_at')::timestamptz <= (p_payload->>'starts_at')::timestamptz)
    or coalesce(nullif(p_payload->>'registration_fee','')::numeric,0)<0 then
    raise exception 'opportunity dates or fee are invalid';
  end if;
  if (p_payload->>'participation_mode')='individual' and (nullif(p_payload->>'minimum_team_size','') is not null or nullif(p_payload->>'maximum_team_size','') is not null)
    or (p_payload->>'participation_mode')<>'individual' and (
      nullif(p_payload->>'minimum_team_size','') is null or nullif(p_payload->>'maximum_team_size','') is null
      or (p_payload->>'minimum_team_size')::smallint<1 or (p_payload->>'maximum_team_size')::smallint<(p_payload->>'minimum_team_size')::smallint
      or (p_payload->>'maximum_team_size')::smallint>100) then
    raise exception 'team size is invalid';
  end if;
  if not exists(select 1 from public.categories c where c.id=(p_payload->>'category_id')::uuid and c.is_active)
    or not exists(select 1 from public.opportunity_types t where t.id=(p_payload->>'opportunity_type_id')::uuid and t.is_active and t.category_id=(p_payload->>'category_id')::uuid) then
    raise exception 'active matching opportunity category and type are required';
  end if;
  if coalesce(jsonb_typeof(p_payload->'eligibility_groups'),'array')<>'array'
    or coalesce(jsonb_typeof(p_payload->'interest_ids'),'array')<>'array'
    or coalesce(jsonb_typeof(p_payload->'skill_ids'),'array')<>'array'
    or jsonb_array_length(coalesce(p_payload->'eligibility_groups','[]'::jsonb))>12
    or jsonb_array_length(coalesce(p_payload->'interest_ids','[]'::jsonb))>20
    or jsonb_array_length(coalesce(p_payload->'skill_ids','[]'::jsonb))>20 then
    raise exception 'too many opportunity classifications';
  end if;
  v_mode := case when jsonb_array_length(coalesce(p_payload->'eligibility_groups','[]'::jsonb))=0 then 'unrestricted' else 'restricted' end;
  if p_opportunity_id is null then
    insert into public.opportunities(title,description,organisation_id,category_id,opportunity_type_id,created_by,status,eligibility_mode,
      participation_format,country_code,state,district,city,venue,host_name,host_institution_id,banner_path,
      starts_at,ends_at,registration_opens_at,registration_deadline,registration_url,official_url,source_url,
      registration_fee,currency_code,prize_information,participation_mode,minimum_team_size,maximum_team_size)
    values(btrim(p_payload->>'title'),btrim(p_payload->>'description'),p_organisation_id,(p_payload->>'category_id')::uuid,(p_payload->>'opportunity_type_id')::uuid,
      v_user,'draft',v_mode,(p_payload->>'participation_format')::public.participation_format,'IN',nullif(p_payload->>'state',''),
      nullif(p_payload->>'district',''),nullif(p_payload->>'city',''),nullif(p_payload->>'venue',''),
      nullif(p_payload->>'host_name',''),nullif(p_payload->>'host_institution_id','')::uuid,null,
      nullif(p_payload->>'starts_at','')::timestamptz,nullif(p_payload->>'ends_at','')::timestamptz,
      nullif(p_payload->>'registration_opens_at','')::timestamptz,(p_payload->>'registration_deadline')::timestamptz,
      p_payload->>'registration_url',nullif(p_payload->>'official_url',''),nullif(p_payload->>'source_url',''),
      coalesce(nullif(p_payload->>'registration_fee','')::numeric,0),coalesce(nullif(p_payload->>'currency_code',''),'INR'),
      nullif(p_payload->>'prize_information',''),(p_payload->>'participation_mode')::public.participation_mode,
      nullif(p_payload->>'minimum_team_size','')::smallint,nullif(p_payload->>'maximum_team_size','')::smallint)
    returning id into v_id;
  else
    select * into v_op from public.opportunities where id=p_opportunity_id for update;
    if not found or v_op.organisation_id<>p_organisation_id or v_op.status<>'draft'
      or not private.is_organisation_member(p_organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]) then
      raise exception 'only your organisation drafts can be edited' using errcode = '42501';
    end if;
    v_id := v_op.id;
    update public.opportunities set title=btrim(p_payload->>'title'),description=btrim(p_payload->>'description'),
      category_id=(p_payload->>'category_id')::uuid,opportunity_type_id=(p_payload->>'opportunity_type_id')::uuid,
      eligibility_mode=v_mode,participation_format=(p_payload->>'participation_format')::public.participation_format,
      state=nullif(p_payload->>'state',''),district=nullif(p_payload->>'district',''),city=nullif(p_payload->>'city',''),venue=nullif(p_payload->>'venue',''),
      host_name=nullif(p_payload->>'host_name',''),host_institution_id=nullif(p_payload->>'host_institution_id','')::uuid,
      starts_at=nullif(p_payload->>'starts_at','')::timestamptz,ends_at=nullif(p_payload->>'ends_at','')::timestamptz,
      registration_opens_at=nullif(p_payload->>'registration_opens_at','')::timestamptz,
      registration_deadline=(p_payload->>'registration_deadline')::timestamptz,registration_url=p_payload->>'registration_url',
      official_url=nullif(p_payload->>'official_url',''),source_url=nullif(p_payload->>'source_url',''),
      registration_fee=coalesce(nullif(p_payload->>'registration_fee','')::numeric,0),currency_code=coalesce(nullif(p_payload->>'currency_code',''),'INR'),
      prize_information=nullif(p_payload->>'prize_information',''),participation_mode=(p_payload->>'participation_mode')::public.participation_mode,
      minimum_team_size=nullif(p_payload->>'minimum_team_size','')::smallint,maximum_team_size=nullif(p_payload->>'maximum_team_size','')::smallint
      where id=v_id;
    delete from public.opportunity_eligibility_groups where opportunity_id=v_id;
    delete from public.opportunity_interests where opportunity_id=v_id;
    delete from public.opportunity_skills where opportunity_id=v_id;
  end if;
  for v_group in select value from jsonb_array_elements(coalesce(p_payload->'eligibility_groups','[]'::jsonb)) loop
    if v_group->>'criterion' not in ('college','branch','academic_year','country','state','course','education_level','stream','graduation_year','custom')
      or coalesce(v_group->>'operator','include') not in ('include','exclude') then raise exception 'unsupported eligibility criterion'; end if;
    if v_group->>'criterion'='custom' then
      insert into public.opportunity_eligibility_groups(opportunity_id,criterion,operator,description)
        values(v_id,'custom',(coalesce(v_group->>'operator','include'))::public.eligibility_operator,btrim(v_group->>'description'));
    else
      if jsonb_typeof(v_group->'values')<>'array' or jsonb_array_length(v_group->'values')<1 or jsonb_array_length(v_group->'values')>30 then
        raise exception 'each structured eligibility group needs one or more values';
      end if;
      insert into public.opportunity_eligibility_groups(opportunity_id,criterion,operator)
        values(v_id,(v_group->>'criterion')::public.eligibility_criterion,(coalesce(v_group->>'operator','include'))::public.eligibility_operator)
        returning id into v_group_id;
      for v_value in select value from jsonb_array_elements(v_group->'values') loop
        insert into public.opportunity_eligibility(group_id,opportunity_id,college_id,branch_id,academic_year,education_level,
          country_code,state,course_id,stream_course_id,stream,graduation_year)
        values(v_group_id,v_id,nullif(v_value->>'college_id','')::uuid,nullif(v_value->>'branch_id','')::uuid,
          nullif(v_value->>'academic_year','')::smallint,nullif(v_value->>'education_level','')::public.academic_education_level,
          nullif(v_value->>'country_code',''),nullif(v_value->>'state',''),nullif(v_value->>'course_id','')::uuid,
          nullif(v_value->>'stream_course_id','')::uuid,nullif(v_value->>'stream',''),nullif(v_value->>'graduation_year','')::smallint);
      end loop;
    end if;
  end loop;
  select coalesce(array_agg(value::uuid),array[]::uuid[]) into v_interests
    from jsonb_array_elements_text(coalesce(p_payload->'interest_ids','[]'::jsonb)) as ids(value);
  select coalesce(array_agg(value::uuid),array[]::uuid[]) into v_skills
    from jsonb_array_elements_text(coalesce(p_payload->'skill_ids','[]'::jsonb)) as ids(value);
  insert into public.opportunity_interests(opportunity_id,interest_id) select v_id,x from unnest(v_interests) x on conflict do nothing;
  insert into public.opportunity_skills(opportunity_id,skill_id) select v_id,x from unnest(v_skills) x on conflict do nothing;
  if p_publish then
    if not private.is_verified_organisation(p_organisation_id)
      or not private.is_organisation_member(p_organisation_id,array['owner','admin','publisher']::public.organisation_permission[]) then
      raise exception 'an approved organisation and publisher permission are required' using errcode = '42501';
    end if;
    update public.opportunities set status='published' where id=v_id and status='draft';
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_user,case when p_publish then 'opportunity.organiser_published' else 'opportunity.draft_saved' end,'opportunity',v_id,
      jsonb_build_object('organisation_id',p_organisation_id));
  return v_id;
end; $$;
revoke all on function public.save_organiser_opportunity_draft(uuid,uuid,jsonb,boolean) from public,anon;
grant execute on function public.save_organiser_opportunity_draft(uuid,uuid,jsonb,boolean) to authenticated;

create or replace function public.organiser_cancel_opportunity(p_opportunity_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_org uuid;
begin
  select organisation_id into v_org from public.opportunities where id=p_opportunity_id for update;
  if v_org is null or not private.is_verified_organisation(v_org)
    or not private.is_organisation_member(v_org,array['owner','admin','publisher']::public.organisation_permission[]) then
    raise exception 'approved organisation publisher permission required' using errcode = '42501';
  end if;
  update public.opportunities set status='cancelled' where id=p_opportunity_id and status='published';
  if not found then raise exception 'only a published listing can be cancelled'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'opportunity.organiser_cancelled','opportunity',p_opportunity_id,jsonb_build_object('organisation_id',v_org));
end; $$;
revoke all on function public.organiser_cancel_opportunity(uuid) from public,anon;
grant execute on function public.organiser_cancel_opportunity(uuid) to authenticated;

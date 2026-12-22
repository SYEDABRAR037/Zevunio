-- Only protect the final administrator account from an administrative
-- restriction. The prior predicate checked whether the actor was an admin,
-- which incorrectly blocked that admin from restricting ordinary users.
create or replace function public.apply_platform_restriction(
  p_scope text,
  p_reason_code text,
  p_public_reason text,
  p_user_id uuid default null,
  p_organisation_id uuid default null,
  p_internal_reason text default null,
  p_expires_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_previous jsonb;
begin
  if not private.has_role('administrator') or (p_user_id is null)=(p_organisation_id is null)
    or p_scope not in ('student_access','account_access','organisation_access','organisation_publish')
    or char_length(btrim(coalesce(p_public_reason,''))) not between 8 and 500
    or char_length(coalesce(p_internal_reason,''))>2000
    or (p_expires_at is not null and p_expires_at<=statement_timestamp())
    or p_user_id=auth.uid() then
    raise exception 'administrator and valid restriction details required' using errcode='42501';
  end if;
  if p_user_id is not null and p_scope not in ('student_access','account_access') then
    raise exception 'restriction scope does not apply to this subject';
  end if;
  if p_organisation_id is not null and p_scope not in ('organisation_access','organisation_publish') then
    raise exception 'restriction scope does not apply to this subject';
  end if;
  if p_user_id is not null
    and exists (select 1 from public.user_roles where user_id=p_user_id and role='administrator')
    and (select count(*) from public.user_roles where role='administrator')<=1 then
    raise exception 'cannot restrict the last administrator';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(coalesce(p_user_id::text,p_organisation_id::text),612));
  if p_user_id is not null then
    select jsonb_build_object('active',true) into v_previous
    where private.user_has_active_restriction(p_user_id,p_scope);
  else
    select jsonb_build_object('active',true) into v_previous
    where private.organisation_has_active_restriction(p_organisation_id,p_scope);
  end if;
  if v_previous is not null then raise exception 'an active restriction for this scope already exists'; end if;

  insert into public.platform_restrictions(subject_user_id,subject_organisation_id,scope,reason_code,public_reason,internal_reason,created_by,expires_at)
    values(p_user_id,p_organisation_id,p_scope,p_reason_code,btrim(p_public_reason),nullif(btrim(p_internal_reason),''),auth.uid(),p_expires_at)
    returning id into v_id;
  insert into public.moderation_decisions(actor_id,subject_user_id,subject_organisation_id,target_type,target_id,action,public_reason,internal_reason,previous_state,resulting_state)
    values(auth.uid(),p_user_id,p_organisation_id,case when p_user_id is not null then 'account' else 'organisation' end,
      coalesce(p_user_id,p_organisation_id),'restriction_applied',btrim(p_public_reason),nullif(btrim(p_internal_reason),''),'{}'::jsonb,
      jsonb_build_object('restriction_id',v_id,'scope',p_scope,'expires_at',p_expires_at));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'trust.restriction_applied',case when p_user_id is not null then 'account' else 'organisation' end,
      coalesce(p_user_id,p_organisation_id),jsonb_build_object('scope',p_scope,'restriction_id',v_id,'expires_at',p_expires_at));
  if p_user_id is not null then
    insert into public.notifications(user_id,kind,title,body,dedupe_key)
      values(p_user_id,'system','Platform access updated',btrim(p_public_reason),'restriction-applied:'||v_id::text)
      on conflict (dedupe_key) where dedupe_key is not null do nothing;
  else
    insert into public.notifications(user_id,kind,title,body,dedupe_key)
      select m.user_id,'system','Organisation access updated',btrim(p_public_reason),'restriction-applied:'||v_id::text||':'||m.user_id::text
      from public.organisation_members m
      where m.organisation_id=p_organisation_id and m.permission in ('owner','admin')
      on conflict (dedupe_key) where dedupe_key is not null do nothing;
  end if;
  return v_id;
end;
$$;

revoke all on function public.apply_platform_restriction(text,text,text,uuid,uuid,text,timestamptz) from public,anon;
grant execute on function public.apply_platform_restriction(text,text,text,uuid,uuid,text,timestamptz) to authenticated;

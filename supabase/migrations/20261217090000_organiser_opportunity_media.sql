-- Organisation listing media remains private and is attached only to drafts
-- through a current organisation member check. The application validates and
-- re-encodes image bytes before using its server-only Storage credential.
alter table public.opportunities
  add column banner_alt_text text check (banner_alt_text is null or char_length(btrim(banner_alt_text)) between 5 and 200);

create or replace function public.attach_organiser_opportunity_banner(
  p_opportunity_id uuid,
  p_banner_path text,
  p_alt_text text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_opportunity public.opportunities%rowtype;
begin
  if v_user_id is null then
    raise exception 'organisation membership required' using errcode = '42501';
  end if;
  select * into v_opportunity from public.opportunities where id=p_opportunity_id for update;
  if not found or v_opportunity.organisation_id is null or v_opportunity.status<>'draft'
    or not private.is_organisation_member(v_opportunity.organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]) then
    raise exception 'an editable organisation draft is required' using errcode = '42501';
  end if;
  if p_banner_path is null or btrim(p_banner_path) = '' then
    if nullif(btrim(p_alt_text),'') is not null then raise exception 'alternative text requires a banner'; end if;
  else
    if p_banner_path !~ ('^'||v_opportunity.organisation_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$')
      or p_alt_text is null or char_length(btrim(p_alt_text)) not between 5 and 200 then
      raise exception 'banner path or alternative text is invalid';
    end if;
    if not exists(
      select 1 from storage.objects object
      where object.bucket_id='opportunity-banners' and object.name=p_banner_path
        and object.metadata->>'mimetype'='image/webp'
        and object.metadata->>'size' ~ '^[0-9]{1,7}$'
        and (object.metadata->>'size')::bigint between 1 and 5242880
    ) then raise exception 'processed banner object is unavailable'; end if;
  end if;
  update public.opportunities set banner_path=nullif(btrim(p_banner_path),''),banner_alt_text=nullif(btrim(p_alt_text),'')
    where id=p_opportunity_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_user_id,case when p_banner_path is null then 'opportunity.banner_removed' else 'opportunity.banner_attached' end,
      'opportunity',p_opportunity_id,'{}'::jsonb);
  return v_opportunity.banner_path;
end;
$$;
revoke all on function public.attach_organiser_opportunity_banner(uuid,text,text) from public,anon;
grant execute on function public.attach_organiser_opportunity_banner(uuid,text,text) to authenticated;
comment on function public.attach_organiser_opportunity_banner(uuid,text,text) is
  'Attaches or removes an already-processed private banner only on an organisation draft the current member may edit.';

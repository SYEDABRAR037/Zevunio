-- Phase 5A: organisation profile and membership capabilities. Additive only.
alter table public.organisations
  add column description text not null default '' check (char_length(description) <= 2000),
  add column state text check (state is null or char_length(state) between 2 and 100),
  add column city text check (city is null or char_length(city) between 2 and 100);

alter table public.organiser_verifications
  add column representative_role text check (representative_role is null or char_length(representative_role) between 2 and 120);

create table public.organisation_invitations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  invited_email text not null check (invited_email = lower(btrim(invited_email)) and invited_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  permission public.organisation_permission not null check (permission <> 'owner'),
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  invited_by uuid not null references auth.users(id) on delete restrict,
  accepted_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  check ((accepted_by is null) = (accepted_at is null)),
  check (accepted_at is null or revoked_at is null)
);
create unique index organisation_invitations_active_email_idx
  on public.organisation_invitations(organisation_id, invited_email)
  where accepted_at is null and revoked_at is null;
create index organisation_invitations_org_created_idx on public.organisation_invitations(organisation_id, created_at desc);
alter table public.organisation_invitations enable row level security;
revoke all on public.organisation_invitations from public, anon, authenticated;
grant select (id, organisation_id, invited_email, permission, expires_at, invited_by, accepted_by, accepted_at, revoked_at, created_at)
  on public.organisation_invitations to authenticated;
create policy organisation_invitation_member_read on public.organisation_invitations
  for select to authenticated using (
    private.is_organisation_member(organisation_id, array['owner','admin']::public.organisation_permission[])
    or invited_by = (select auth.uid())
  );

-- Prevent direct REST mutations from assigning membership permissions.
revoke insert, update, delete on public.organisation_members from authenticated;
revoke update on public.organisations from authenticated;
create policy organisation_member_admin_read on public.organisation_members for select to authenticated
  using (private.is_organisation_member(organisation_id,array['owner','admin']::public.organisation_permission[]));

create or replace function public.organisation_team_members(p_organisation_id uuid)
returns table(user_id uuid,display_name text,permission public.organisation_permission,created_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_organisation_member(p_organisation_id,array['owner','admin']::public.organisation_permission[]) then
    raise exception 'organisation owner or administrator required' using errcode = '42501';
  end if;
  return query select m.user_id,p.display_name,m.permission,m.created_at
    from public.organisation_members m join public.profiles p on p.user_id=m.user_id
    where m.organisation_id=p_organisation_id order by case m.permission when 'owner' then 0 when 'admin' then 1 else 2 end,m.created_at;
end; $$;
revoke all on function public.organisation_team_members(uuid) from public,anon;
grant execute on function public.organisation_team_members(uuid) to authenticated;

create or replace function public.update_organisation_profile(
  p_organisation_id uuid, p_name text, p_website_url text, p_description text, p_state text, p_city text
)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_organisation_member(p_organisation_id, array['owner','admin']::public.organisation_permission[]) then
    raise exception 'organisation owner or administrator required' using errcode = '42501';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 2 and 200
    or (p_website_url is not null and not private.is_safe_external_https_url(p_website_url))
    or char_length(coalesce(p_description,'')) > 2000
    or (p_state is not null and char_length(btrim(p_state)) not between 2 and 100)
    or (p_city is not null and char_length(btrim(p_city)) not between 2 and 100) then
    raise exception 'organisation profile fields are invalid';
  end if;
  update public.organisations set name=btrim(p_name), website_url=nullif(btrim(p_website_url),''),
    description=btrim(coalesce(p_description,'')), state=nullif(btrim(p_state),''), city=nullif(btrim(p_city),''), updated_at=statement_timestamp()
    where id=p_organisation_id;
  if not found then raise exception 'organisation not found'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'organisation.profile_updated','organisation',p_organisation_id,'{}'::jsonb);
end; $$;
revoke all on function public.update_organisation_profile(uuid,text,text,text,text,text) from public, anon;
grant execute on function public.update_organisation_profile(uuid,text,text,text,text,text) to authenticated;

create or replace function public.create_organisation_application_v2(
  p_name text,p_organisation_type text,p_official_email text,p_website_url text,
  p_representative_name text,p_representative_role text,p_affiliated_college_id uuid,
  p_description text,p_state text,p_city text
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := auth.uid(); v_org uuid;
begin
  if v_user is null or not private.has_role('student') then raise exception 'student account required' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text,1));
  if p_name is null or char_length(btrim(p_name)) not between 2 and 200
    or p_organisation_type not in ('college','student_club','nonprofit','company','other')
    or p_official_email is null or btrim(p_official_email) !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or char_length(btrim(p_official_email))>254
    or (nullif(btrim(p_website_url),'') is not null and not private.is_safe_external_https_url(p_website_url))
    or p_representative_name is null or char_length(btrim(p_representative_name)) not between 2 and 100
    or p_representative_role is null or char_length(btrim(p_representative_role)) not between 2 and 120
    or char_length(coalesce(p_description,''))>2000
    or (nullif(btrim(p_state),'') is not null and char_length(btrim(p_state))>100)
    or (nullif(btrim(p_city),'') is not null and char_length(btrim(p_city))>100) then
    raise exception 'organisation application details are invalid';
  end if;
  if p_affiliated_college_id is not null and not exists(select 1 from public.colleges where id=p_affiliated_college_id and is_active) then
    raise exception 'select an active affiliated institution';
  end if;
  if exists(select 1 from public.organisations where created_by=v_user and created_at>statement_timestamp()-interval '24 hours') then
    raise exception 'an organisation application was already submitted recently';
  end if;
  insert into public.organisations(name,website_url,country_code,created_by,description,state,city)
    values(btrim(p_name),nullif(btrim(p_website_url),''),'IN',v_user,btrim(coalesce(p_description,'')),nullif(btrim(p_state),''),nullif(btrim(p_city),'')) returning id into v_org;
  insert into public.organiser_verifications(organisation_id,status,organisation_type,official_email,affiliated_college_id,representative_name,representative_role)
    values(v_org,'not_submitted',p_organisation_type,lower(btrim(p_official_email)),p_affiliated_college_id,btrim(p_representative_name),btrim(p_representative_role));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_user,'organisation.application_created','organisation',v_org,'{}'::jsonb);
  return v_org;
end; $$;
revoke all on function public.create_organisation_application_v2(text,text,text,text,text,text,uuid,text,text,text) from public,anon;
grant execute on function public.create_organisation_application_v2(text,text,text,text,text,text,uuid,text,text,text) to authenticated;

-- Organiser authoring needs safe reference taxonomies even when the owner has
-- not completed student verification. This exposes only active catalog rows.
create policy organiser_skill_catalog_read on public.skills for select to authenticated
  using (is_active and private.has_role('student'));

create or replace function public.create_organisation_invitation(
  p_organisation_id uuid, p_email text, p_permission public.organisation_permission
)
returns table(invitation_id uuid, invitation_token text, invitation_expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare v_token text; v_id uuid; v_expires timestamptz;
begin
  if auth.uid() is null or not private.is_organisation_member(p_organisation_id, array['owner','admin']::public.organisation_permission[]) then
    raise exception 'organisation owner or administrator required' using errcode = '42501';
  end if;
  if p_email is null or char_length(btrim(p_email)) not between 3 and 254
    or btrim(p_email) !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or p_permission not in ('admin','publisher','editor','viewer') then
    raise exception 'invitation details are invalid';
  end if;
  if exists(select 1 from public.organisation_members m join auth.users u on u.id=m.user_id
    where m.organisation_id=p_organisation_id and lower(u.email)=lower(btrim(p_email))) then
    raise exception 'this account is already an organisation member';
  end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_expires := statement_timestamp() + interval '7 days';
  insert into public.organisation_invitations(organisation_id,invited_email,permission,token_hash,expires_at,invited_by)
    values(p_organisation_id,lower(btrim(p_email)),p_permission,extensions.digest(v_token,'sha256'),v_expires,auth.uid())
    returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'organisation.member_invited','organisation',p_organisation_id,jsonb_build_object('permission',p_permission));
  return query select v_id,v_token,v_expires;
end; $$;
revoke all on function public.create_organisation_invitation(uuid,text,public.organisation_permission) from public, anon;
grant execute on function public.create_organisation_invitation(uuid,text,public.organisation_permission) to authenticated;

create or replace function public.accept_organisation_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := auth.uid(); v_email text; v_inv public.organisation_invitations%rowtype;
begin
  if v_user is null or p_token is null or p_token !~ '^[a-f0-9]{64}$' then
    raise exception 'valid signed-in invitation required' using errcode = '42501';
  end if;
  select lower(email) into v_email from auth.users where id=v_user and email_confirmed_at is not null;
  if v_email is null then raise exception 'confirmed email required' using errcode = '42501'; end if;
  select * into v_inv from public.organisation_invitations
    where token_hash=extensions.digest(p_token,'sha256') for update;
  if not found or v_inv.accepted_at is not null or v_inv.revoked_at is not null or v_inv.expires_at<=statement_timestamp()
    or v_inv.invited_email<>v_email then raise exception 'invitation is invalid or expired' using errcode = '42501'; end if;
  insert into public.organisation_members(organisation_id,user_id,permission)
    values(v_inv.organisation_id,v_user,v_inv.permission) on conflict (organisation_id,user_id) do nothing;
  if not found then raise exception 'account is already a member of this organisation'; end if;
  update public.organisation_invitations set accepted_by=v_user,accepted_at=statement_timestamp() where id=v_inv.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_user,'organisation.invitation_accepted','organisation',v_inv.organisation_id,jsonb_build_object('permission',v_inv.permission));
  return v_inv.organisation_id;
end; $$;
revoke all on function public.accept_organisation_invitation(text) from public, anon;
grant execute on function public.accept_organisation_invitation(text) to authenticated;

create or replace function public.revoke_organisation_invitation(p_invitation_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_org uuid;
begin
  select organisation_id into v_org from public.organisation_invitations where id=p_invitation_id for update;
  if v_org is null or not private.is_organisation_member(v_org,array['owner','admin']::public.organisation_permission[]) then
    raise exception 'organisation owner or administrator required' using errcode = '42501';
  end if;
  update public.organisation_invitations set revoked_at=statement_timestamp()
    where id=p_invitation_id and accepted_at is null and revoked_at is null;
  if not found then raise exception 'invitation is no longer active'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'organisation.invitation_revoked','organisation',v_org,'{}'::jsonb);
end; $$;
revoke all on function public.revoke_organisation_invitation(uuid) from public, anon;
grant execute on function public.revoke_organisation_invitation(uuid) to authenticated;

create or replace function public.remove_organisation_member(p_organisation_id uuid,p_user_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_permission public.organisation_permission; v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'authentication required' using errcode = '42501'; end if;
  select permission into v_permission from public.organisation_members
    where organisation_id=p_organisation_id and user_id=p_user_id for update;
  if not found then raise exception 'member not found'; end if;
  if v_permission='owner' then raise exception 'organisation ownership cannot be removed here'; end if;
  if v_actor<>p_user_id and not private.is_organisation_member(p_organisation_id,array['owner','admin']::public.organisation_permission[]) then
    raise exception 'organisation owner or administrator required' using errcode = '42501';
  end if;
  delete from public.organisation_members where organisation_id=p_organisation_id and user_id=p_user_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'organisation.member_removed','organisation',p_organisation_id,jsonb_build_object('removed_user_id',p_user_id));
end; $$;
revoke all on function public.remove_organisation_member(uuid,uuid) from public, anon;
grant execute on function public.remove_organisation_member(uuid,uuid) to authenticated;

comment on table public.organisation_invitations is
  'Single-use, email-bound membership invitations. Only SHA-256 token hashes are stored; the raw token is returned once to the authorised inviter.';

-- Permit an organisation application without a canonical college association.
-- The optional association remains null and never establishes verification.
create or replace function public.create_organisation_application_v2(
  p_name text,
  p_organisation_type text,
  p_official_email text,
  p_website_url text,
  p_representative_name text,
  p_representative_role text,
  p_affiliated_college_id uuid default null,
  p_description text default '',
  p_state text default '',
  p_city text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_org uuid;
begin
  if v_user is null or not private.has_role('student') then
    raise exception 'student account required' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 1));
  if p_name is null or char_length(btrim(p_name)) not between 2 and 200
    or p_organisation_type not in ('school_junior_college','college','university','student_club','technical_society','cultural_society',
      'entrepreneurship_cell','festival_committee','developer_community','startup','company','nonprofit','research_organisation',
      'training_organisation','independent_organiser','other')
    or p_official_email is null or btrim(p_official_email) !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or char_length(btrim(p_official_email)) > 254
    or (nullif(btrim(p_website_url), '') is not null and not private.is_safe_external_https_url(p_website_url))
    or p_representative_name is null or char_length(btrim(p_representative_name)) not between 2 and 100
    or p_representative_role is null or char_length(btrim(p_representative_role)) not between 2 and 120
    or char_length(coalesce(p_description, '')) > 2000
    or (nullif(btrim(p_state), '') is not null and char_length(btrim(p_state)) > 100)
    or (nullif(btrim(p_city), '') is not null and char_length(btrim(p_city)) > 100) then
    raise exception 'organisation application details are invalid';
  end if;
  if p_affiliated_college_id is not null and not exists(
    select 1 from public.colleges where id = p_affiliated_college_id and is_active
  ) then
    raise exception 'select an active affiliated institution';
  end if;
  if exists(select 1 from public.organisations where created_by = v_user and created_at > statement_timestamp() - interval '24 hours') then
    raise exception 'an organisation application was already submitted recently';
  end if;
  insert into public.organisations(name, website_url, country_code, created_by, description, state, city)
    values(btrim(p_name), nullif(btrim(p_website_url), ''), 'IN', v_user, btrim(coalesce(p_description, '')),
      nullif(btrim(p_state), ''), nullif(btrim(p_city), '')) returning id into v_org;
  insert into public.organiser_verifications(organisation_id, status, organisation_type, official_email,
    affiliated_college_id, representative_name, representative_role)
    values(v_org, 'not_submitted', p_organisation_type, lower(btrim(p_official_email)), p_affiliated_college_id,
      btrim(p_representative_name), btrim(p_representative_role));
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values(v_user, 'organisation.application_created', 'organisation', v_org, '{}'::jsonb);
  return v_org;
end;
$$;
revoke all on function public.create_organisation_application_v2(text,text,text,text,text,text,uuid,text,text,text) from public, anon;
grant execute on function public.create_organisation_application_v2(text,text,text,text,text,text,uuid,text,text,text) to authenticated;

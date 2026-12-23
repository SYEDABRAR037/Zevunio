-- An approved verification record is not enough to establish a trusted
-- organisation if its canonical organisation row is missing. Preserve any
-- historical orphan records, but make them fail closed in all callers.
create or replace function private.is_verified_organisation(p_organisation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_organisation_id is not null
    and exists (
      select 1
      from public.organisations o
      join public.organiser_verifications v on v.organisation_id = o.id
      where o.id = p_organisation_id
        and v.status = 'approved'
        and v.expires_at is not null
        and v.expires_at > statement_timestamp()
    )
    and not private.organisation_has_active_restriction(p_organisation_id, 'organisation_publish')
    and not private.organisation_has_active_restriction(p_organisation_id, 'organisation_access');
$$;

revoke all on function private.is_verified_organisation(uuid) from public, anon;
grant execute on function private.is_verified_organisation(uuid) to authenticated;

comment on function private.is_verified_organisation(uuid) is
  'Returns true only for a currently approved, unexpired verification linked to an existing canonical organisation with no active access or publishing restriction.';

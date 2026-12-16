-- Student submissions are immutable after submission, so moderation cannot be
-- changed after a reviewer has inspected the listing. Organisation members may
-- still maintain content they own under the existing permission checks.
drop policy opportunity_update on public.opportunities;
create policy opportunity_update on public.opportunities for update to authenticated
  using(organisation_id is not null and private.is_organisation_member(organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]))
  with check(organisation_id is not null and private.is_organisation_member(organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]));

drop policy reports_insert_self on public.reports;
create policy reports_insert_self on public.reports for insert to authenticated with check(
  reporter_id=(select auth.uid()) and (
    (opportunity_id is not null and exists(select 1 from public.discoverable_opportunities o where o.id=opportunity_id))
    or (reported_organisation_id is not null and private.is_verified_organisation(reported_organisation_id))
  )
);

-- Student-submitted listings may use a private server-mediated banner path
-- after moderation. Existing direct Storage writes remain restricted to verified
-- organisation members.
create or replace function private.is_safe_external_https_url(p_url text)
returns boolean language plpgsql immutable security definer set search_path = ''
as $$
declare v_host text;
begin
  if p_url is null or char_length(p_url)>2048 or p_url<>pg_catalog.btrim(p_url)
    or p_url ~ '[[:space:][:cntrl:]]' or p_url !~* '^https://[a-z0-9][a-z0-9.-]*(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'
    or p_url ~* '^https://[^/]*@' then return false; end if;
  v_host:=pg_catalog.lower(pg_catalog.split_part(pg_catalog.regexp_replace(p_url,'^https://','', 'i'),'/',1));
  v_host:=pg_catalog.split_part(pg_catalog.split_part(v_host,'?',1),'#',1);
  v_host:=pg_catalog.split_part(v_host,':',1);
  if pg_catalog.strpos(v_host,'.')=0 or v_host ~ '(^\.|\.\.|\.$|\.-|-\.)' then return false; end if;
  if v_host in ('localhost','localhost.localdomain','127.0.0.1','0.0.0.0','::1')
    or v_host like '127.%' or v_host like '10.%' or v_host like '192.168.%'
    or v_host like '169.254.%' or v_host ~ '^172\.(1[6-9]|2[0-9]|3[01])\.'
    or v_host like '%.localhost' or v_host like '%.local' then return false; end if;
  return true;
end; $$;
revoke all on function private.is_safe_external_https_url(text) from public,anon;
grant execute on function private.is_safe_external_https_url(text) to authenticated;

drop policy opportunity_banner_read_verified_student on storage.objects;
create policy opportunity_banner_read_verified_student on storage.objects for select to authenticated using(
  bucket_id='opportunity-banners' and private.can_discover_opportunities()
  and exists(select 1 from public.opportunities o where o.banner_path=name and o.status='published'
    and o.registration_deadline>statement_timestamp() and (o.ends_at is null or o.ends_at>statement_timestamp())
    and private.is_student_eligible_for_opportunity(o.id)
    and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id))
      or (o.organisation_id is null and o.source_url is not null)))
);

comment on policy opportunity_update on public.opportunities is 'Only authorised organisation members can update listing content. Student submissions remain unchanged after entering moderation.';
comment on policy reports_insert_self on public.reports is 'Students may report only currently discoverable opportunities or verified organisations.';

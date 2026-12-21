-- Organisation members need a narrow set of contact fields to manage their own
-- application. Existing RLS policies continue to scope every row to reviewers
-- and authorised members of that organisation.
grant select (official_email, representative_name, representative_role)
  on public.organiser_verifications to authenticated;

-- A student-submitted opportunity has no organisation to approve. It may become
-- discoverable only while its matching submission is pending and a current
-- platform reviewer performs the existing locked moderation operation.
create or replace function private.guard_opportunity()
returns trigger language plpgsql set search_path = ''
as $$
declare v_revision public.opportunity_revisions%rowtype;
begin
  if auth.uid() is null then
    if tg_op='DELETE' and coalesce(auth.role(),'')='service_role' then return old; end if;
    if tg_op='DELETE' then raise exception 'opportunities are archived rather than deleted'; end if;
    return new;
  end if;
  if tg_op='INSERT' then
    if new.created_by<>(select auth.uid()) then raise exception 'created_by must be the authenticated user'; end if;
    if new.organisation_id is null then
      if new.status<>'pending_review' or not private.can_discover_opportunities() or new.source_url is null
        or not private.is_safe_external_https_url(new.registration_url) or not private.is_safe_external_https_url(new.source_url) then
        raise exception 'student submissions require a complete verified student profile, safe source URL, and moderation';
      end if;
    elsif new.status<>'draft' or not private.is_organisation_member(new.organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]) then
      raise exception 'organisation members may create drafts only';
    end if;
    return new;
  end if;
  if tg_op='UPDATE' then
    if new.created_by is distinct from old.created_by or new.organisation_id is distinct from old.organisation_id then
      raise exception 'opportunity owner and creator are immutable';
    end if;
    if new.eligibility_mode is distinct from old.eligibility_mode then
      if old.status not in ('draft','pending_review')
        or (new.eligibility_mode='restricted' and not private.eligibility_is_complete(old.id,new.eligibility_mode))
        or (new.eligibility_mode='unrestricted' and exists(select 1 from public.opportunity_eligibility_groups g where g.opportunity_id=old.id)) then
        raise exception 'eligibility mode can only change while a draft or pending submission is complete';
      end if;
    end if;
    if new.status is distinct from old.status then
      if old.status='draft' and new.status='pending_review' and old.organisation_id is not null
        and private.is_verified_organisation(old.organisation_id)
        and private.is_organisation_member(old.organisation_id,array['owner','admin','publisher']::public.organisation_permission[])
        and private.eligibility_is_complete(old.id,new.eligibility_mode)
        and new.registration_deadline>statement_timestamp()
        and (new.ends_at is null or new.ends_at>statement_timestamp()) then
        new.published_at:=null;
      elsif old.status in ('rejected','pending_review') and new.status='draft' and old.organisation_id is not null
        and private.is_organisation_member(old.organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]) then
        new.published_at:=null;
      elsif old.status='pending_review' and new.status in ('published','rejected') and private.can_review() then
        if new.status='published' and (
          (old.organisation_id is not null and not private.is_verified_organisation(old.organisation_id))
          or (old.organisation_id is null and not exists (
            select 1 from public.opportunity_submissions s
            where s.opportunity_id=old.id and s.submitter_id=old.created_by and s.status='pending_review'
          ))
          or not private.eligibility_is_complete(old.id,new.eligibility_mode)
          or new.registration_deadline<=statement_timestamp()
          or (new.ends_at is not null and new.ends_at<=statement_timestamp())
        ) then
          raise exception 'publication requires a pending student submission or current organisation approval, complete eligibility, and an active registration and event window';
        end if;
        new.published_at:=case when new.status='published' then statement_timestamp() else null end;
      elsif old.status='published' and new.status in ('cancelled','archived') and old.organisation_id is not null
        and (private.is_organisation_member(old.organisation_id,array['owner','admin','publisher']::public.organisation_permission[])
          or (new.status='archived' and private.can_review() and not private.is_verified_organisation(old.organisation_id))) then
        null;
      else raise exception 'invalid or unauthorized opportunity lifecycle transition';
      end if;
    end if;
    if old.status in ('published','cancelled','archived') and row(
      new.title,new.description,new.category_id,new.opportunity_type_id,new.registration_url,new.official_url,new.source_url,
      new.registration_deadline,new.registration_opens_at,new.starts_at,new.ends_at,new.participation_format,new.state,new.district,new.city,new.venue,
      new.registration_fee,new.currency_code,new.prize_information,new.participation_mode,new.minimum_team_size,new.maximum_team_size,new.host_name,new.host_institution_id
    ) is distinct from row(
      old.title,old.description,old.category_id,old.opportunity_type_id,old.registration_url,old.official_url,old.source_url,
      old.registration_deadline,old.registration_opens_at,old.starts_at,old.ends_at,old.participation_format,old.state,old.district,old.city,old.venue,
      old.registration_fee,old.currency_code,old.prize_information,old.participation_mode,old.minimum_team_size,old.maximum_team_size,old.host_name,old.host_institution_id
    ) then
      select * into v_revision from public.opportunity_revisions r
        where r.opportunity_id=old.id and r.status='approved' and r.reviewed_by=(select auth.uid())
          and r.base_updated_at=old.updated_at for update;
      if not found or v_revision.proposed_content is distinct from jsonb_build_object(
        'title',new.title,'description',new.description,'category_id',new.category_id,'opportunity_type_id',new.opportunity_type_id,
        'registration_url',new.registration_url,'official_url',new.official_url,'source_url',new.source_url,
        'registration_deadline',new.registration_deadline,'registration_opens_at',new.registration_opens_at,
        'starts_at',new.starts_at,'ends_at',new.ends_at,'participation_format',new.participation_format,
        'state',new.state,'district',new.district,'city',new.city,'venue',new.venue,'registration_fee',new.registration_fee,
        'currency_code',new.currency_code,'prize_information',new.prize_information,'participation_mode',new.participation_mode,
        'minimum_team_size',new.minimum_team_size,'maximum_team_size',new.maximum_team_size,'host_name',new.host_name,'host_institution_id',new.host_institution_id
      ) then raise exception 'published opportunity content changes require an approved revision'; end if;
      if new.status<>'published' then raise exception 'only active published records can receive an approved revision'; end if;
    end if;
    new.updated_at:=statement_timestamp();
    return new;
  end if;
  raise exception 'opportunities are archived rather than deleted';
end; $$;

comment on function private.guard_opportunity() is
  'Enforces lifecycle permissions. Reviewer-approved student submissions may publish only while their matching moderation row is pending; organiser listings still require current organisation approval.';

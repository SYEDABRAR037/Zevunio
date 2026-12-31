-- Published edits do not change discovery results until an authorised
-- moderator approves the exact proposal against the version reviewed.
create table public.opportunity_revisions (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  organisation_id uuid not null references public.organisations(id) on delete restrict,
  proposed_by uuid not null references auth.users(id) on delete restrict,
  base_updated_at timestamptz not null,
  proposed_content jsonb not null check (jsonb_typeof(proposed_content)='object' and octet_length(proposed_content::text)<=30000),
  status text not null default 'pending_review' check (status in ('pending_review','approved','rejected','stale')),
  reviewer_feedback text check (reviewer_feedback is null or char_length(reviewer_feedback)<=2000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  check ((status='pending_review')=(reviewed_at is null)),
  check ((status='pending_review')=(reviewed_by is null))
);
create unique index opportunity_revisions_one_pending_idx on public.opportunity_revisions(opportunity_id) where status='pending_review';
create index opportunity_revisions_review_idx on public.opportunity_revisions(status,created_at) where status='pending_review';
create index opportunity_revisions_org_idx on public.opportunity_revisions(organisation_id,created_at desc);
alter table public.opportunity_revisions enable row level security;
revoke all on public.opportunity_revisions from public,anon,authenticated;
grant select on public.opportunity_revisions to authenticated;
create policy opportunity_revisions_author_or_reviewer_read on public.opportunity_revisions
  for select to authenticated using (private.can_review() or private.is_organisation_member(organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]));

create or replace function public.propose_opportunity_revision(p_opportunity_id uuid,p_content jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_op public.opportunities%rowtype; v_revision uuid; v_content jsonb; v_allowed text[] := array[
  'title','description','category_id','opportunity_type_id','registration_url','official_url','source_url',
  'registration_deadline','registration_opens_at','starts_at','ends_at','participation_format','state','district','city','venue',
  'registration_fee','currency_code','prize_information','participation_mode','minimum_team_size','maximum_team_size','host_name','host_institution_id'
];
begin
  if auth.uid() is null or jsonb_typeof(p_content)<>'object' or p_content - v_allowed <> '{}'::jsonb then
    raise exception 'invalid opportunity revision';
  end if;
  select * into v_op from public.opportunities where id=p_opportunity_id for update;
  if not found or v_op.organisation_id is null or v_op.status<>'published'
    or not private.is_verified_organisation(v_op.organisation_id)
    or not private.is_organisation_member(v_op.organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]) then
    raise exception 'a current published organisation opportunity is required' using errcode = '42501';
  end if;
  if char_length(coalesce(p_content->>'title','')) not between 5 and 240
    or char_length(coalesce(p_content->>'description','')) not between 20 and 30000
    or not private.is_safe_external_https_url(p_content->>'registration_url')
    or (nullif(p_content->>'source_url','') is not null and not private.is_safe_external_https_url(p_content->>'source_url'))
    or (nullif(p_content->>'official_url','') is not null and not private.is_safe_external_https_url(p_content->>'official_url'))
    or (p_content->>'participation_format') not in ('online','offline','hybrid')
    or (p_content->>'participation_mode') not in ('individual','team','either') then
    raise exception 'opportunity revision fields are invalid';
  end if;
  v_content:=jsonb_build_object(
    'title',btrim(p_content->>'title'),'description',btrim(p_content->>'description'),
    'category_id',(p_content->>'category_id')::uuid,'opportunity_type_id',(p_content->>'opportunity_type_id')::uuid,
    'registration_url',p_content->>'registration_url','official_url',nullif(p_content->>'official_url',''),
    'source_url',nullif(p_content->>'source_url',''),'registration_deadline',(p_content->>'registration_deadline')::timestamptz,
    'registration_opens_at',nullif(p_content->>'registration_opens_at','')::timestamptz,
    'starts_at',nullif(p_content->>'starts_at','')::timestamptz,'ends_at',nullif(p_content->>'ends_at','')::timestamptz,
    'participation_format',p_content->>'participation_format','state',nullif(p_content->>'state',''),
    'district',nullif(p_content->>'district',''),'city',nullif(p_content->>'city',''),'venue',nullif(p_content->>'venue',''),
    'registration_fee',coalesce(nullif(p_content->>'registration_fee','')::numeric,0),
    'currency_code',coalesce(nullif(p_content->>'currency_code',''),'INR'),
    'prize_information',nullif(p_content->>'prize_information',''),'participation_mode',p_content->>'participation_mode',
    'minimum_team_size',nullif(p_content->>'minimum_team_size','')::smallint,
    'maximum_team_size',nullif(p_content->>'maximum_team_size','')::smallint,
    'host_name',nullif(p_content->>'host_name',''),'host_institution_id',nullif(p_content->>'host_institution_id','')::uuid
  );
  insert into public.opportunity_revisions(opportunity_id,organisation_id,proposed_by,base_updated_at,proposed_content)
    values(v_op.id,v_op.organisation_id,auth.uid(),v_op.updated_at,v_content) returning id into v_revision;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'opportunity.revision_submitted','opportunity_revision',v_revision,jsonb_build_object('opportunity_id',v_op.id));
  return v_revision;
end; $$;
revoke all on function public.propose_opportunity_revision(uuid,jsonb) from public,anon;
grant execute on function public.propose_opportunity_revision(uuid,jsonb) to authenticated;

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
      if old.status='draft' and new.status='published' and old.organisation_id is not null
        and private.is_verified_organisation(old.organisation_id)
        and private.is_organisation_member(old.organisation_id,array['owner','admin','publisher']::public.organisation_permission[])
        and private.eligibility_is_complete(old.id,new.eligibility_mode)
        and new.registration_deadline>statement_timestamp()
        and (new.ends_at is null or new.ends_at>statement_timestamp()) then
        new.published_at:=statement_timestamp();
      elsif old.status='pending_review' and new.status in ('published','rejected') and private.can_review() then
        if new.status='published' and (not private.eligibility_is_complete(old.id,new.eligibility_mode)
          or new.registration_deadline<=statement_timestamp() or (new.ends_at is not null and new.ends_at<=statement_timestamp())) then
          raise exception 'publication requires complete eligibility and an active registration and event window';
        end if;
        new.published_at:=case when new.status='published' then statement_timestamp() else null end;
      elsif old.status='published' and new.status in ('cancelled','archived') and old.organisation_id is not null
        and private.is_organisation_member(old.organisation_id,array['owner','admin','publisher']::public.organisation_permission[]) then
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

create or replace function public.review_opportunity_revision(p_revision_id uuid,p_approve boolean,p_feedback text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_revision public.opportunity_revisions%rowtype; v_op public.opportunities%rowtype;
begin
  if not private.can_review() then raise exception 'reviewer role required' using errcode = '42501'; end if;
  if p_feedback is not null and char_length(p_feedback)>2000 then raise exception 'review feedback is too long'; end if;
  select * into v_revision from public.opportunity_revisions where id=p_revision_id for update;
  if not found or v_revision.status<>'pending_review' then raise exception 'revision is no longer pending'; end if;
  select * into v_op from public.opportunities where id=v_revision.opportunity_id for update;
  if not found or v_op.status<>'published' or v_op.updated_at<>v_revision.base_updated_at then
    update public.opportunity_revisions set status='stale',reviewed_by=auth.uid(),reviewed_at=statement_timestamp(),reviewer_feedback='The listing changed while this revision was under review.' where id=v_revision.id;
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values(auth.uid(),'opportunity.revision_stale','opportunity_revision',v_revision.id,'{}'::jsonb);
    return 'stale';
  end if;
  update public.opportunity_revisions set status=case when p_approve then 'approved' else 'rejected' end,
    reviewed_by=auth.uid(),reviewed_at=statement_timestamp(),reviewer_feedback=nullif(btrim(p_feedback),'') where id=v_revision.id;
  if p_approve then
    update public.opportunities set
      title=v_revision.proposed_content->>'title',description=v_revision.proposed_content->>'description',
      category_id=(v_revision.proposed_content->>'category_id')::uuid,opportunity_type_id=(v_revision.proposed_content->>'opportunity_type_id')::uuid,
      registration_url=v_revision.proposed_content->>'registration_url',official_url=v_revision.proposed_content->>'official_url',source_url=v_revision.proposed_content->>'source_url',
      registration_deadline=(v_revision.proposed_content->>'registration_deadline')::timestamptz,
      registration_opens_at=nullif(v_revision.proposed_content->>'registration_opens_at','')::timestamptz,
      starts_at=nullif(v_revision.proposed_content->>'starts_at','')::timestamptz,ends_at=nullif(v_revision.proposed_content->>'ends_at','')::timestamptz,
      participation_format=(v_revision.proposed_content->>'participation_format')::public.participation_format,
      state=v_revision.proposed_content->>'state',district=v_revision.proposed_content->>'district',city=v_revision.proposed_content->>'city',venue=v_revision.proposed_content->>'venue',
      registration_fee=(v_revision.proposed_content->>'registration_fee')::numeric,currency_code=v_revision.proposed_content->>'currency_code',
      prize_information=v_revision.proposed_content->>'prize_information',participation_mode=(v_revision.proposed_content->>'participation_mode')::public.participation_mode,
      minimum_team_size=nullif(v_revision.proposed_content->>'minimum_team_size','')::smallint,maximum_team_size=nullif(v_revision.proposed_content->>'maximum_team_size','')::smallint,
      host_name=v_revision.proposed_content->>'host_name',host_institution_id=nullif(v_revision.proposed_content->>'host_institution_id','')::uuid
    where id=v_op.id and status='published';
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),case when p_approve then 'opportunity.revision_approved' else 'opportunity.revision_rejected' end,'opportunity_revision',v_revision.id,'{}'::jsonb);
  return case when p_approve then 'approved' else 'rejected' end;
end; $$;
revoke all on function public.review_opportunity_revision(uuid,boolean,text) from public,anon;
grant execute on function public.review_opportunity_revision(uuid,boolean,text) to authenticated;

comment on table public.opportunity_revisions is
  'Published listing edits remain proposals until current authorised reviewer approval applies the exact version-checked content.';

-- Phase 5 publication hardening. Organiser listings and material revisions
-- require an independent, current reviewer decision before they go live.

-- Remove the legacy boolean RPC so clients cannot ask it to publish directly.
revoke all on function public.save_organiser_opportunity_draft(uuid,uuid,jsonb,boolean) from public,anon,authenticated;

alter table public.organiser_verifications drop constraint organiser_verification_organisation_type;
alter table public.organiser_verifications add constraint organiser_verification_organisation_type check (
  organisation_type is null or organisation_type in (
    'school_junior_college','college','university','student_club','technical_society','cultural_society',
    'entrepreneurship_cell','festival_committee','developer_community','startup','company','nonprofit',
    'research_organisation','training_organisation','independent_organiser','other'
  )
);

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
    or p_organisation_type not in ('school_junior_college','college','university','student_club','technical_society','cultural_society',
      'entrepreneurship_cell','festival_committee','developer_community','startup','company','nonprofit','research_organisation',
      'training_organisation','independent_organiser','other')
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

create or replace function public.save_organiser_opportunity_draft_v2(
  p_organisation_id uuid,p_opportunity_id uuid,p_payload jsonb
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_status public.opportunity_status;
begin
  if p_opportunity_id is not null then
    select status into v_status from public.opportunities where id=p_opportunity_id and organisation_id=p_organisation_id for update;
    if v_status='rejected' then update public.opportunities set status='draft' where id=p_opportunity_id; end if;
  end if;
  return public.save_organiser_opportunity_draft(p_organisation_id,p_opportunity_id,p_payload,false);
end; $$;
revoke all on function public.save_organiser_opportunity_draft_v2(uuid,uuid,jsonb) from public,anon;
grant execute on function public.save_organiser_opportunity_draft_v2(uuid,uuid,jsonb) to authenticated;

create or replace function public.submit_organiser_opportunity_for_review(
  p_organisation_id uuid,p_opportunity_id uuid,p_payload jsonb
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_status public.opportunity_status;
begin
  if auth.uid() is null or not private.is_verified_organisation(p_organisation_id)
    or not private.is_organisation_member(p_organisation_id,array['owner','admin','publisher']::public.organisation_permission[]) then
    raise exception 'current approved organisation publisher permission required' using errcode = '42501';
  end if;
  if p_opportunity_id is not null then
    select status into v_status from public.opportunities where id=p_opportunity_id and organisation_id=p_organisation_id for update;
    if not found or v_status not in ('draft','rejected') then raise exception 'only a private draft or rejected listing can be submitted for review'; end if;
    if v_status='rejected' then update public.opportunities set status='draft' where id=p_opportunity_id; end if;
  end if;
  v_id:=public.save_organiser_opportunity_draft(p_organisation_id,p_opportunity_id,p_payload,false);
  update public.opportunities set status='pending_review' where id=v_id and organisation_id=p_organisation_id and status='draft';
  if not found then raise exception 'opportunity could not enter review'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'opportunity.organiser_submitted','opportunity',v_id,jsonb_build_object('organisation_id',p_organisation_id));
  return v_id;
end; $$;
revoke all on function public.submit_organiser_opportunity_for_review(uuid,uuid,jsonb) from public,anon;
grant execute on function public.submit_organiser_opportunity_for_review(uuid,uuid,jsonb) to authenticated;

create table public.opportunity_moderation_history (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete restrict,
  organisation_id uuid not null references public.organisations(id) on delete restrict,
  reviewer_id uuid references auth.users(id) on delete set null,
  decision text not null check (decision in ('approved','rejected','stale')),
  feedback text check (feedback is null or char_length(feedback)<=2000),
  created_at timestamptz not null default statement_timestamp()
);
create index opportunity_moderation_history_opportunity_idx on public.opportunity_moderation_history(opportunity_id,created_at desc);
create index opportunities_organisation_updated_idx on public.opportunities(organisation_id,updated_at desc,id) where organisation_id is not null;
alter table public.opportunity_moderation_history enable row level security;
revoke all on public.opportunity_moderation_history from public,anon,authenticated;
grant select on public.opportunity_moderation_history to authenticated;
create policy opportunity_moderation_history_author_or_reviewer_read on public.opportunity_moderation_history
  for select to authenticated using (private.can_review()
    or private.is_organisation_member(organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]));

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
        if new.status='published' and (old.organisation_id is null or not private.is_verified_organisation(old.organisation_id)
          or not private.eligibility_is_complete(old.id,new.eligibility_mode)
          or new.registration_deadline<=statement_timestamp()
          or (new.ends_at is not null and new.ends_at<=statement_timestamp())) then
          raise exception 'publication requires current organisation approval, complete eligibility, and an active registration and event window';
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

-- Reject self-review even if a reviewer has more than one platform role.
create or replace function private.guard_opportunity_revision_review()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  if old.status='pending_review' and new.status in ('approved','rejected','stale') then
    if not private.can_review() or new.reviewed_by is distinct from (select auth.uid()) or new.reviewed_at is null then
      raise exception 'current reviewer authorization is required';
    end if;
    if new.status='approved' and (old.proposed_by=(select auth.uid())
      or private.is_organisation_member(old.organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[])) then
      raise exception 'reviewers cannot approve their own organisation revision';
    end if;
  elsif new.status is distinct from old.status then raise exception 'revision history is immutable';
  end if;
  return new;
end; $$;
revoke all on function private.guard_opportunity_revision_review() from public,anon,authenticated;
create trigger guard_opportunity_revision_review before update on public.opportunity_revisions
  for each row execute function private.guard_opportunity_revision_review();

create or replace function public.review_organiser_opportunity(p_opportunity_id uuid,p_approve boolean,p_feedback text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_op public.opportunities%rowtype; v_result text;
begin
  if not private.can_review() then raise exception 'reviewer role required' using errcode = '42501'; end if;
  if p_feedback is not null and char_length(p_feedback)>2000 then raise exception 'review feedback is too long'; end if;
  select * into v_op from public.opportunities where id=p_opportunity_id for update;
  if not found or v_op.organisation_id is null or v_op.status<>'pending_review' then raise exception 'organiser opportunity is no longer pending'; end if;
  if v_op.created_by=(select auth.uid())
    or private.is_organisation_member(v_op.organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]) then
    raise exception 'organisation members cannot review their own listing' using errcode = '42501';
  end if;
  if p_approve and not private.is_verified_organisation(v_op.organisation_id) then
    raise exception 'organisation verification is not current; listing cannot be approved' using errcode = '42501';
  end if;
  v_result:=case when p_approve then 'approved' else 'rejected' end;
  update public.opportunities set status=case when p_approve then 'published'::public.opportunity_status else 'rejected'::public.opportunity_status end
    where id=v_op.id and status='pending_review';
  if not found then raise exception 'opportunity is no longer pending'; end if;
  insert into public.opportunity_moderation_history(opportunity_id,organisation_id,reviewer_id,decision,feedback)
    values(v_op.id,v_op.organisation_id,auth.uid(),v_result,nullif(btrim(p_feedback),''));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'opportunity.organiser_reviewed','opportunity',v_op.id,jsonb_build_object('decision',v_result,'organisation_id',v_op.organisation_id));
  return v_result;
end; $$;
revoke all on function public.review_organiser_opportunity(uuid,boolean,text) from public,anon;
grant execute on function public.review_organiser_opportunity(uuid,boolean,text) to authenticated;

create or replace function public.withdraw_organiser_opportunity_submission(p_opportunity_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_org uuid;
begin
  select organisation_id into v_org from public.opportunities where id=p_opportunity_id for update;
  if v_org is null or not private.is_organisation_member(v_org,array['owner','admin','publisher','editor']::public.organisation_permission[]) then
    raise exception 'organisation editor permission required' using errcode = '42501';
  end if;
  update public.opportunities set status='draft' where id=p_opportunity_id and status='pending_review';
  if not found then raise exception 'listing is no longer pending review'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'opportunity.organiser_withdrawn','opportunity',p_opportunity_id,jsonb_build_object('organisation_id',v_org));
end; $$;
revoke all on function public.withdraw_organiser_opportunity_submission(uuid) from public,anon;
grant execute on function public.withdraw_organiser_opportunity_submission(uuid) to authenticated;

create or replace function public.archive_organiser_opportunity(p_opportunity_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_org uuid;
begin
  select organisation_id into v_org from public.opportunities where id=p_opportunity_id for update;
  if v_org is null or not private.is_verified_organisation(v_org)
    or not private.is_organisation_member(v_org,array['owner','admin','publisher']::public.organisation_permission[]) then
    raise exception 'approved organisation publisher permission required' using errcode = '42501';
  end if;
  update public.opportunities set status='archived' where id=p_opportunity_id and status='published';
  if not found then raise exception 'only a published listing can be archived'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'opportunity.organiser_archived','opportunity',p_opportunity_id,jsonb_build_object('organisation_id',v_org));
end; $$;
revoke all on function public.archive_organiser_opportunity(uuid) from public,anon;
grant execute on function public.archive_organiser_opportunity(uuid) to authenticated;

create or replace function public.duplicate_organiser_opportunity(p_organisation_id uuid,p_source_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_source public.opportunities%rowtype; v_new_id uuid; v_group record; v_new_group uuid;
begin
  if auth.uid() is null or not private.is_organisation_member(p_organisation_id,array['owner','admin','publisher','editor']::public.organisation_permission[]) then
    raise exception 'organisation editor permission required' using errcode = '42501';
  end if;
  select * into v_source from public.opportunities where id=p_source_id and organisation_id=p_organisation_id for share;
  if not found then raise exception 'source listing not found'; end if;
  insert into public.opportunities(title,description,organisation_id,category_id,opportunity_type_id,created_by,status,eligibility_mode,
    participation_format,country_code,state,district,city,venue,host_name,host_institution_id,banner_path,starts_at,ends_at,
    registration_opens_at,registration_deadline,registration_url,official_url,source_url,registration_fee,currency_code,
    prize_information,participation_mode,minimum_team_size,maximum_team_size)
  values(left('Copy of '||v_source.title,240),v_source.description,p_organisation_id,v_source.category_id,v_source.opportunity_type_id,auth.uid(),'draft',v_source.eligibility_mode,
    v_source.participation_format,v_source.country_code,v_source.state,v_source.district,v_source.city,v_source.venue,v_source.host_name,v_source.host_institution_id,null,
    v_source.starts_at,v_source.ends_at,v_source.registration_opens_at,v_source.registration_deadline,v_source.registration_url,v_source.official_url,v_source.source_url,
    v_source.registration_fee,v_source.currency_code,v_source.prize_information,v_source.participation_mode,v_source.minimum_team_size,v_source.maximum_team_size)
  returning id into v_new_id;
  for v_group in select * from public.opportunity_eligibility_groups where opportunity_id=p_source_id order by created_at loop
    insert into public.opportunity_eligibility_groups(opportunity_id,criterion,operator,description)
      values(v_new_id,v_group.criterion,v_group.operator,v_group.description) returning id into v_new_group;
    if v_group.criterion<>'custom' then
      insert into public.opportunity_eligibility(group_id,opportunity_id,college_id,branch_id,academic_year,education_level,country_code,state,course_id,stream_course_id,stream,graduation_year)
        select v_new_group,v_new_id,college_id,branch_id,academic_year,education_level,country_code,state,course_id,stream_course_id,stream,graduation_year
          from public.opportunity_eligibility where group_id=v_group.id;
    end if;
  end loop;
  insert into public.opportunity_interests(opportunity_id,interest_id) select v_new_id,interest_id from public.opportunity_interests where opportunity_id=p_source_id;
  insert into public.opportunity_skills(opportunity_id,skill_id) select v_new_id,skill_id from public.opportunity_skills where opportunity_id=p_source_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'opportunity.organiser_duplicated','opportunity',v_new_id,jsonb_build_object('organisation_id',p_organisation_id,'source_opportunity_id',p_source_id));
  return v_new_id;
end; $$;
revoke all on function public.duplicate_organiser_opportunity(uuid,uuid) from public,anon;
grant execute on function public.duplicate_organiser_opportunity(uuid,uuid) to authenticated;

create or replace function private.archive_unverified_organisation_opportunities()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  if new.status in ('expired','revoked') and old.status is distinct from new.status then
    update public.opportunities set status='archived' where organisation_id=new.organisation_id and status='published';
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values(auth.uid(),'opportunity.organisation_suspension','organisation',new.organisation_id,jsonb_build_object('verification_status',new.status));
  end if;
  return new;
end; $$;
revoke all on function private.archive_unverified_organisation_opportunities() from public,anon,authenticated;
create trigger archive_unverified_organisation_opportunities after update of status on public.organiser_verifications
  for each row when (old.status is distinct from new.status and new.status in ('expired','revoked'))
  execute function private.archive_unverified_organisation_opportunities();

create or replace function private.record_organiser_opportunity_decision()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_decision text;
begin
  if old.status is not distinct from new.status then return new; end if;
  if new.organisation_id is not null and old.status='pending_review' and new.status in ('published','rejected') then
    v_decision:=case when new.status='published' then 'approved' else 'rejected' end;
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values((select auth.uid()),'opportunity.organiser_status_changed','opportunity',new.id,jsonb_build_object('status',new.status,'organisation_id',new.organisation_id));
    insert into public.notifications(user_id,opportunity_id,kind,title,body,source_event_key)
      values(new.created_by,new.id,'submission_update',case when new.status='published' then 'Opportunity approved' else 'Opportunity needs an update' end,
        case when new.status='published' then 'Your organisation listing is now available to eligible students.' else 'A reviewer declined this listing. Check your workspace for the decision details.' end,
        'organiser-opportunity:'||new.id::text||':'||new.status::text||':'||to_char(new.updated_at at time zone 'UTC','YYYYMMDDHH24MISSUS'))
      on conflict(source_event_key) where source_event_key is not null do nothing;
  elsif new.organisation_id is not null and old.status is distinct from new.status and new.status='pending_review' then
    insert into public.notifications(user_id,opportunity_id,kind,title,body,source_event_key)
      values(new.created_by,new.id,'submission_update','Opportunity submitted for review','Your organisation listing is awaiting a moderator decision.',
        'organiser-opportunity:'||new.id::text||':pending_review:'||to_char(new.updated_at at time zone 'UTC','YYYYMMDDHH24MISSUS'))
      on conflict(source_event_key) where source_event_key is not null do nothing;
  end if;
  return new;
end; $$;
revoke all on function private.record_organiser_opportunity_decision() from public,anon,authenticated;
create trigger record_organiser_opportunity_decision after update of status on public.opportunities
  for each row when (old.status is distinct from new.status and new.organisation_id is not null)
  execute function private.record_organiser_opportunity_decision();

create or replace function private.record_opportunity_revision_history()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_decision text;
begin
  if old.status='pending_review' and new.status in ('approved','rejected','stale') then
    v_decision:=case when new.status='approved' then 'approved' when new.status='rejected' then 'rejected' else 'stale' end;
    insert into public.opportunity_moderation_history(opportunity_id,organisation_id,reviewer_id,decision,feedback)
      values(new.opportunity_id,new.organisation_id,(select auth.uid()),v_decision,new.reviewer_feedback);
    if new.status in ('approved','rejected') then
      insert into public.notifications(user_id,opportunity_id,kind,title,body,source_event_key)
        values(new.proposed_by,new.opportunity_id,'submission_update',case when new.status='approved' then 'Opportunity update approved' else 'Opportunity update declined' end,
          case when new.status='approved' then 'Your reviewed opportunity update is now visible.' else 'A reviewer declined your proposed update. Check the organisation workspace for feedback.' end,
          'organiser-revision:'||new.id::text||':'||new.status::text)
        on conflict(source_event_key) where source_event_key is not null do nothing;
    end if;
  end if;
  return new;
end; $$;
revoke all on function private.record_opportunity_revision_history() from public,anon,authenticated;
create trigger record_opportunity_revision_history after update of status on public.opportunity_revisions
  for each row when (old.status is distinct from new.status)
  execute function private.record_opportunity_revision_history();

create or replace function public.update_organisation_profile(
  p_organisation_id uuid,p_name text,p_website_url text,p_description text,p_state text,p_city text
)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_existing public.organisations%rowtype; v_approved boolean;
begin
  if auth.uid() is null or not private.is_organisation_member(p_organisation_id,array['owner','admin']::public.organisation_permission[]) then
    raise exception 'organisation owner or administrator required' using errcode = '42501';
  end if;
  select * into v_existing from public.organisations where id=p_organisation_id for update;
  if not found then raise exception 'organisation not found'; end if;
  select exists(select 1 from public.organiser_verifications v where v.organisation_id=p_organisation_id and v.status='approved' and v.expires_at>statement_timestamp()) into v_approved;
  if p_name is null or char_length(btrim(p_name)) not between 2 and 200
    or (p_website_url is not null and not private.is_safe_external_https_url(p_website_url))
    or char_length(coalesce(p_description,''))>2000
    or (p_state is not null and char_length(btrim(p_state)) not between 2 and 100)
    or (p_city is not null and char_length(btrim(p_city)) not between 2 and 100) then
    raise exception 'organisation profile fields are invalid';
  end if;
  if v_approved and (btrim(p_name) is distinct from v_existing.name or nullif(btrim(p_website_url),'') is distinct from v_existing.website_url) then
    raise exception 'verified organisation identity changes require reverification';
  end if;
  update public.organisations set name=btrim(p_name),website_url=nullif(btrim(p_website_url),''),
    description=btrim(coalesce(p_description,'')),state=nullif(btrim(p_state),''),city=nullif(btrim(p_city),''),updated_at=statement_timestamp()
    where id=p_organisation_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'organisation.profile_updated','organisation',p_organisation_id,'{}'::jsonb);
end; $$;
revoke all on function public.update_organisation_profile(uuid,text,text,text,text,text) from public,anon;
grant execute on function public.update_organisation_profile(uuid,text,text,text,text,text) to authenticated;

comment on function public.submit_organiser_opportunity_for_review(uuid,uuid,jsonb)
  is 'Saves validated organiser content and submits it for independent moderation; it never publishes directly.';
comment on table public.opportunity_moderation_history
  is 'Append-only reviewer decisions and applicant-facing feedback for organiser opportunities and material revisions.';

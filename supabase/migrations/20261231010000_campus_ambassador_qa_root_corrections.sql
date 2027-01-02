-- Correct effective Phase 9D.3/9D.4 RPC definitions that were redefined
-- later in the recognition migration. Keep the existing RPC signatures and
-- grants while restoring the earlier resubmission and locking behavior.

create or replace function public.request_campus_ambassador_completion_review(p_membership uuid)
returns uuid language plpgsql volatile security definer set search_path=''
as $$
declare
  v_user uuid := (select auth.uid());
  v_member private.campus_ambassador_memberships%rowtype;
  v_policy private.campus_ambassador_completion_policies%rowtype;
  v_approved_count integer;
  v_review_id uuid;
  v_prior private.campus_ambassador_completion_reviews%rowtype;
begin
  if v_user is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(v_user) then
    raise exception 'verified student required' using errcode='42501';
  end if;
  if not coalesce((select f.programme_completion_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then
    raise exception 'programme completion disabled' using errcode='55000';
  end if;

  select * into v_member
  from private.campus_ambassador_memberships x
  where x.id=p_membership and x.applicant_user_id=v_user and x.status='active' and x.training_review_status='approved'
  for update;
  if not found or not private.is_active_campus_ambassador(v_user,v_member.cohort_id) or v_member.programme_completed_at is not null then
    raise exception 'eligible active membership required' using errcode='42501';
  end if;
  if private.user_has_active_restriction(v_user,'account_access') or private.user_has_active_restriction(v_user,'student_access') then
    raise exception 'restricted accounts cannot request programme completion' using errcode='42501';
  end if;

  select * into v_policy
  from private.campus_ambassador_completion_policies p
  where p.effective_at<=statement_timestamp() and (p.expires_at is null or p.expires_at>statement_timestamp())
  order by p.version desc limit 1;
  if not found then raise exception 'completion policy unavailable' using errcode='55000'; end if;

  select count(distinct a.id) into v_approved_count
  from private.campus_ambassador_task_assignments a
  join private.campus_ambassador_task_submissions s on s.assignment_id=a.id
  where a.membership_id=v_member.id and s.status='approved';
  if v_approved_count<v_policy.minimum_approved_tasks then
    raise exception 'required reviewed activities are incomplete' using errcode='42501';
  end if;

  select * into v_prior
  from private.campus_ambassador_completion_reviews r
  where r.membership_id=v_member.id and r.status='changes_requested'
  order by r.updated_at desc,r.id desc limit 1
  for update;
  if found then
    v_review_id:=v_prior.id;
    update private.campus_ambassador_completion_reviews as review
    set status='pending',policy_version=v_policy.version,submitted_by=v_user,reviewer_user_id=null,
      member_feedback=null,internal_note=null,submitted_at=statement_timestamp(),reviewed_at=null,updated_at=statement_timestamp()
    where review.id=v_prior.id;
  else
    insert into private.campus_ambassador_completion_reviews as completion_review(membership_id,policy_version,submitted_by)
    values(v_member.id,v_policy.version,v_user)
    returning completion_review.id into v_review_id;
  end if;

  insert into private.campus_ambassador_completion_history(completion_id,actor_user_id,status,member_feedback,internal_note)
  values(v_review_id,v_user,'pending',null,null);
  perform private.notify_campus_ambassador_administrators(
    'completion-request:'||v_review_id::text||':'||to_char(statement_timestamp(),'YYYYMMDDHH24MISSMS'),
    'Programme completion review received',
    'A member requested a private programme completion review.',
    '/admin/ambassadors/recognition');
  return v_review_id;
end;
$$;
revoke all on function public.request_campus_ambassador_completion_review(uuid) from public,anon;
grant execute on function public.request_campus_ambassador_completion_review(uuid) to authenticated;

create or replace function public.admin_decide_campus_ambassador_completion(
  p_review uuid,p_decision text,p_feedback text,p_internal_note text default null)
returns boolean language plpgsql volatile security definer set search_path=''
as $$
declare
  v_user uuid := (select auth.uid());
  v_review private.campus_ambassador_completion_reviews%rowtype;
  v_member private.campus_ambassador_memberships%rowtype;
  v_policy private.campus_ambassador_completion_policies%rowtype;
  v_approved_count integer;
begin
  if v_user is null or not private.has_role('administrator') then
    raise exception 'administrator access required' using errcode='42501';
  end if;
  if p_decision is null or p_decision not in('approved','changes_requested','declined') or p_feedback is null
    or char_length(btrim(p_feedback)) not between 8 and 2000
    or p_internal_note is not null and char_length(p_internal_note)>4000 then
    raise exception 'valid completion decision required' using errcode='22023';
  end if;

  select * into v_review from private.campus_ambassador_completion_reviews x where x.id=p_review for update;
  if not found or v_review.status not in('pending','changes_requested') or v_review.submitted_by=v_user then
    raise exception 'reviewable completion request not found' using errcode='42501';
  end if;
  select * into v_member from private.campus_ambassador_memberships x where x.id=v_review.membership_id for update;
  select * into v_policy from private.campus_ambassador_completion_policies x where x.version=v_review.policy_version;
  select count(distinct a.id) into v_approved_count
  from private.campus_ambassador_task_assignments a
  join private.campus_ambassador_task_submissions s on s.assignment_id=a.id
  where a.membership_id=v_member.id and s.status='approved';
  if v_policy.version is null then
    raise exception 'completion policy is unavailable' using errcode='55000';
  end if;

  if p_decision='approved' and (
    not coalesce((select f.programme_completion_enabled from private.campus_ambassador_feature_flags f where f.singleton),false)
    or v_member.status<>'active' or v_member.training_review_status<>'approved'
    or not private.campus_ambassador_student_eligible(v_member.applicant_user_id)
    or private.user_has_active_restriction(v_member.applicant_user_id,'account_access')
    or private.user_has_active_restriction(v_member.applicant_user_id,'student_access')
    or v_approved_count<v_policy.minimum_approved_tasks
  ) then
    raise exception 'current programme completion requirements are not met' using errcode='42501';
  end if;

  update private.campus_ambassador_completion_reviews
  set status=p_decision,reviewer_user_id=v_user,member_feedback=btrim(p_feedback),
    internal_note=nullif(btrim(coalesce(p_internal_note,'')),''),reviewed_at=statement_timestamp(),updated_at=statement_timestamp()
  where id=v_review.id;
  if p_decision='approved' then
    update private.campus_ambassador_memberships
    set programme_completed_at=statement_timestamp(),programme_completed_by=v_user,
      programme_completion_policy_version=v_policy.version
    where id=v_member.id and programme_completed_at is null;
  end if;
  insert into private.campus_ambassador_completion_history(completion_id,actor_user_id,status,member_feedback,internal_note)
  values(v_review.id,v_user,p_decision,btrim(p_feedback),nullif(btrim(coalesce(p_internal_note,'')),''));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(v_user,'campus_ambassador.completion_review_decided','campus_ambassador_completion_review',v_review.id,
    jsonb_build_object('decision',p_decision,'policy_version',v_policy.version));
  if private.campus_ambassador_notifications_enabled(v_member.applicant_user_id) then
    insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
    values(v_member.applicant_user_id,'system','Programme completion review updated',
      'An administrator updated your programme completion review. Open your private recognition workspace for details.',
      'ambassador-completion:'||v_review.id::text||':'||p_decision,'/ambassadors/achievements',
      'ambassador-completion:'||v_review.id::text||':'||p_decision)
    on conflict(source_event_key) where source_event_key is not null do nothing;
  end if;
  return true;
end;
$$;
revoke all on function public.admin_decide_campus_ambassador_completion(uuid,text,text,text) from public,anon;
grant execute on function public.admin_decide_campus_ambassador_completion(uuid,text,text,text) to authenticated;

create or replace function public.submit_campus_ambassador_certificate_appeal(p_certificate uuid,p_category text,p_message text)
returns uuid language plpgsql volatile security definer set search_path=''
as $$
declare
  v_user uuid := (select auth.uid());
  v_certificate private.campus_ambassador_certificates%rowtype;
  v_appeal private.campus_ambassador_certificate_appeals%rowtype;
  v_appeal_id uuid;
begin
  if v_user is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(v_user) then
    raise exception 'verified student required' using errcode='42501';
  end if;
  if p_category is null or p_category not in('incorrect_name','wrong_programme','eligibility','revoked_recognition','duplicate_or_missing','other')
    or p_message is null or char_length(btrim(p_message)) not between 20 and 2000 then
    raise exception 'valid correction request required' using errcode='22023';
  end if;

  select certificate.* into v_certificate
  from private.campus_ambassador_certificates as certificate
  join private.campus_ambassador_memberships as member on member.id=certificate.membership_id
  where certificate.id=p_certificate and member.applicant_user_id=v_user
  for update of certificate;
  if not found then raise exception 'owned credential not found' using errcode='42501'; end if;

  select appeal.* into v_appeal
  from private.campus_ambassador_certificate_appeals as appeal
  where appeal.certificate_id=v_certificate.id and appeal.status='changes_requested'
  for update;
  if found then
    v_appeal_id:=v_appeal.id;
    update private.campus_ambassador_certificate_appeals as appeal
    set category=p_category,member_message=btrim(p_message),status='submitted',member_feedback=null,
      internal_note=null,reviewer_user_id=null,updated_at=statement_timestamp()
    where appeal.id=v_appeal.id;
  else
    select appeal.* into v_appeal
    from private.campus_ambassador_certificate_appeals as appeal
    where appeal.certificate_id=v_certificate.id and appeal.status in('submitted','under_review')
    for update;
    if found then raise exception 'a certificate appeal is already under review' using errcode='23505'; end if;
    insert into private.campus_ambassador_certificate_appeals(certificate_id,membership_id,category,member_message)
    values(v_certificate.id,v_certificate.membership_id,p_category,btrim(p_message))
    returning id into v_appeal_id;
  end if;

  insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason)
  values(v_certificate.id,v_user,'appeal','Member submitted a private correction or recognition appeal.');
  perform private.notify_campus_ambassador_administrators(
    'certificate-appeal:'||v_appeal_id::text||':'||to_char(statement_timestamp(),'YYYYMMDDHH24MISSMS'),
    'Certificate correction request received',
    'A private certificate correction or review request is ready for administrator review.',
    '/admin/ambassadors/recognition');
  return v_appeal_id;
end;
$$;
revoke all on function public.submit_campus_ambassador_certificate_appeal(uuid,text,text) from public,anon;
grant execute on function public.submit_campus_ambassador_certificate_appeal(uuid,text,text) to authenticated;

create or replace function public.admin_review_campus_ambassador_appeal(
  p_appeal uuid,p_status text,p_feedback text,p_internal_note text default null)
returns boolean language plpgsql volatile security definer set search_path=''
as $$
declare
  v_user uuid := (select auth.uid());
  v_appeal private.campus_ambassador_certificate_appeals%rowtype;
begin
  if v_user is null or not private.has_role('administrator') then
    raise exception 'administrator access required' using errcode='42501';
  end if;
  if p_status is null or p_status not in('under_review','changes_requested','resolved','declined')
    or p_feedback is null or char_length(btrim(p_feedback)) not between 8 and 2000
    or p_internal_note is not null and char_length(p_internal_note)>4000 then
    raise exception 'valid appeal decision required' using errcode='22023';
  end if;
  select * into v_appeal
  from private.campus_ambassador_certificate_appeals a
  where a.id=p_appeal
  for update;
  if not found or v_appeal.status not in('submitted','under_review','changes_requested')
    or exists(select 1 from private.campus_ambassador_memberships m
      where m.id=v_appeal.membership_id and m.applicant_user_id=v_user) then
    raise exception 'reviewable appeal not found or self-review denied' using errcode='42501';
  end if;
  update private.campus_ambassador_certificate_appeals
  set status=p_status,member_feedback=btrim(p_feedback),
    internal_note=nullif(btrim(coalesce(p_internal_note,'')),''),reviewer_user_id=v_user,updated_at=statement_timestamp()
  where id=v_appeal.id;
  insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason)
  values(v_appeal.certificate_id,v_user,'appeal',btrim(p_feedback));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(v_user,'campus_ambassador.certificate_appeal_decided','campus_ambassador_certificate_appeal',v_appeal.id,
    jsonb_build_object('status',p_status));
  return true;
end;
$$;
revoke all on function public.admin_review_campus_ambassador_appeal(uuid,text,text,text) from public,anon;
grant execute on function public.admin_review_campus_ambassador_appeal(uuid,text,text,text) to authenticated;

create or replace function public.resolve_campus_ambassador_tracking_link(p_code text)
returns table(referral_code text,tracking_code text,destination_path text)
language plpgsql volatile security definer set search_path=''
as $$
declare
  v_link private.campus_ambassador_tracking_links%rowtype;
  v_member private.campus_ambassador_memberships%rowtype;
  v_referral_code text;
  v_minute timestamptz:=date_trunc('minute',statement_timestamp());
  v_day date:=(statement_timestamp() at time zone 'UTC')::date;
begin
  if p_code is null or p_code !~ '^[a-f0-9]{36}$'
    or not coalesce((select f.growth_enabled from private.campus_ambassador_feature_flags f where f.singleton),false)
    or not private.campus_ambassador_campaigns_enabled() then
    return;
  end if;

  select * into v_link
  from private.campus_ambassador_tracking_links x
  where x.public_code=p_code and x.status='active' and x.expires_at>statement_timestamp()
  for update;
  if not found then return; end if;

  select * into v_member
  from private.campus_ambassador_memberships x
  where x.id=v_link.membership_id and x.status='active' and x.training_review_status='approved'
  for share;
  if not found or not private.is_active_campus_ambassador(v_member.applicant_user_id,v_member.cohort_id) then return; end if;
  if v_link.campaign_id is not null and not exists(
    select 1 from private.campus_ambassador_campaigns as campaign
    where campaign.id=v_link.campaign_id and campaign.status='active'
      and campaign.starts_at<=statement_timestamp() and campaign.ends_at>statement_timestamp()
  ) then
    return;
  end if;
  if v_link.window_minute=v_minute and v_link.window_visits>=120 then return; end if;

  select referral_code_row.code into v_referral_code
  from public.student_referral_codes as referral_code_row
  where referral_code_row.id=v_link.referral_code_id
    and referral_code_row.status='active'
    and referral_code_row.owner_user_id=v_member.applicant_user_id;
  if v_referral_code is null then return; end if;

  update private.campus_ambassador_tracking_links
  set total_visits=total_visits+1,window_minute=v_minute,
    window_visits=case when window_minute=v_minute then window_visits+1 else 1 end
  where id=v_link.id;
  insert into private.campus_ambassador_tracking_daily(link_id,event_day,visits)
  values(v_link.id,v_day,1)
  on conflict(link_id,event_day) do update
  set visits=private.campus_ambassador_tracking_daily.visits+1;
  return query select v_referral_code,v_link.public_code,v_link.destination_path;
end;
$$;
revoke all on function public.resolve_campus_ambassador_tracking_link(text) from public;
grant execute on function public.resolve_campus_ambassador_tracking_link(text) to anon,authenticated;

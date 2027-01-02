-- Forward-only correction: preserve recent authentication, separate review and
-- the seven-day delay when an administrator retries an already scheduled request.
create or replace function public.admin_schedule_account_erasure(p_request_id uuid,p_policy_version text)
returns jsonb language plpgsql volatile security definer set search_path=''
as $$
declare v_actor uuid:=(select auth.uid()); v_request private.account_privacy_requests%rowtype; v_job private.account_erasure_jobs%rowtype;
begin
  if v_actor is null or not exists(select 1 from public.user_roles r where r.user_id=v_actor and r.role='administrator') then
    raise exception using errcode='42501',message='Administrator access required.'; end if;
  perform private.require_recent_privacy_authentication();
  if p_policy_version !~ '^[A-Za-z0-9._-]{1,80}$' then raise exception using errcode='22023',message='Approved policy version is required.'; end if;
  select r.* into v_request from private.account_privacy_requests r where r.id=p_request_id
    and r.request_type='account_deletion' and r.state in ('under_review','scheduled') for update;
  if not found or v_request.subject_user_id=v_actor or v_request.owner_reauthenticated_at is null then
    raise exception using errcode='42501',message='A verified, separately reviewed deletion request is required.'; end if;
  -- Retry only an already scheduled request with the same policy version.
  if v_request.state='scheduled' then
    select j.* into v_job from private.account_erasure_jobs j where j.request_id=p_request_id
      and j.state='scheduled' and j.policy_version=p_policy_version;
    if not found then raise exception using errcode='42501',message='The scheduled request or policy does not match.'; end if;
    return jsonb_build_object('created',false,'request_id',v_job.request_id,'state',v_job.state,'eligible_after',v_job.eligible_after);
  end if;
  insert into private.account_erasure_jobs(request_id,subject_user_id,state,requested_at,owner_reauthenticated_at,eligible_after,policy_version)
    values(v_request.id,v_request.subject_user_id,'scheduled',statement_timestamp(),v_request.owner_reauthenticated_at,statement_timestamp()+interval '7 days',p_policy_version)
    on conflict(request_id) do nothing returning * into v_job;
  if not found then
    select j.* into v_job from private.account_erasure_jobs j where j.request_id=p_request_id;
    return jsonb_build_object('created',false,'request_id',v_job.request_id,'state',v_job.state,'eligible_after',v_job.eligible_after);
  end if;
  insert into private.account_erasure_job_steps(request_id,step_code)
  select v_request.id,x.step from unnest(array['verify_recent_auth_and_ownership','cancel_before_irreversible_work','mark_processing_and_block_access',
    'cancel_queued_jobs_and_revoke_public_tokens','delete_private_storage_through_storage_api_and_confirm','remove_or_anonymize_owned_relational_records',
    'reconcile_referrals_and_impact_ledger','write_minimized_processing_audit','delete_auth_user_after_storage_cleanup',
    'verify_no_owned_objects_or_actionable_rows','create_backup_erasure_tombstone','send_policy_approved_completion_notice']) x(step);
  update private.account_privacy_requests set state='scheduled',updated_at=statement_timestamp(),reviewed_at=statement_timestamp(),reviewer_user_id=v_actor
    where id=v_request.id;
  insert into private.account_privacy_request_events(request_id,actor_user_id,event_type) values(v_request.id,v_actor,'scheduled');
  insert into private.privacy_lifecycle_events(request_id,event_code) values(v_request.id,'erasure_scheduled');
  return jsonb_build_object('created',true,'request_id',v_job.request_id,'state',v_job.state,'eligible_after',v_job.eligible_after);
end; $$;
revoke all on function public.admin_schedule_account_erasure(uuid,text) from public,anon,service_role;
grant execute on function public.admin_schedule_account_erasure(uuid,text) to authenticated;


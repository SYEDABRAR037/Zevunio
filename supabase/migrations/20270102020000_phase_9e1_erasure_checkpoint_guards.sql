-- Keep durable erasure checkpoints sequential and monotonic. A service worker
-- may retry a running/retryable idempotent action, but may not skip a step or
-- regress a completed step. Production disposition handlers remain separately gated.
create or replace function public.checkpoint_account_erasure_step(
  p_request_id uuid,p_lease_token uuid,p_step_code text,p_state text,p_safe_code text default null
)
returns boolean language plpgsql volatile security definer set search_path=''
as $$
declare
  v_order text[]:=array[
    'verify_recent_auth_and_ownership','cancel_before_irreversible_work','mark_processing_and_block_access',
    'cancel_queued_jobs_and_revoke_public_tokens','delete_private_storage_through_storage_api_and_confirm',
    'remove_or_anonymize_owned_relational_records','reconcile_referrals_and_impact_ledger','write_minimized_processing_audit',
    'delete_auth_user_after_storage_cleanup','verify_no_owned_objects_or_actionable_rows',
    'create_backup_erasure_tombstone','send_policy_approved_completion_notice'];
  v_order_number integer;
  v_current_state text;
begin
  if (select auth.role())<>'service_role' or p_state not in('running','retryable','completed')
     or (p_safe_code is not null and p_safe_code not in('step_failed','storage_cleanup_unconfirmed','policy_review_required')) then
    raise exception using errcode='42501',message='Erasure checkpoint is not authorized.';
  end if;
  if not exists(select 1 from private.account_erasure_jobs j where j.request_id=p_request_id
      and j.lease_token=p_lease_token and j.state='processing' and j.lease_expires_at>statement_timestamp()) then
    return false;
  end if;
  v_order_number:=array_position(v_order,p_step_code);
  if v_order_number is null then return false; end if;
  select s.state into v_current_state from private.account_erasure_job_steps s
    where s.request_id=p_request_id and s.step_code=p_step_code for update;
  if not found then return false; end if;
  if v_current_state='completed' then return p_state='completed'; end if;
  if (p_state='running' and v_current_state not in('pending','retryable','running'))
     or (p_state='retryable' and v_current_state not in('running','retryable'))
     or (p_state='completed' and v_current_state<>'running') then
    return false;
  end if;
  if exists(
    select 1 from unnest(v_order) with ordinality previous(step_code,step_number)
    where step_number<v_order_number and not exists(
      select 1 from private.account_erasure_job_steps completed_step
      where completed_step.request_id=p_request_id and completed_step.step_code=previous.step_code
        and completed_step.state='completed')
  ) then return false; end if;
  if p_step_code='mark_processing_and_block_access' and not exists(
    select 1 from private.account_erasure_access_restrictions r
    where r.request_id=p_request_id
  ) then return false; end if;
  if p_step_code='create_backup_erasure_tombstone' and not exists(
    select 1 from private.account_erasure_tombstones t where t.request_id=p_request_id
  ) then return false; end if;

  update private.account_erasure_job_steps set state=p_state,
    attempt_count=case when p_state='running' then least(attempt_count+1,1000) else attempt_count end,
    safe_code=p_safe_code,
    started_at=case when p_state='running' then coalesce(started_at,statement_timestamp()) else started_at end,
    completed_at=case when p_state='completed' then statement_timestamp() else null end,
    updated_at=statement_timestamp()
    where request_id=p_request_id and step_code=p_step_code;
  update private.account_erasure_jobs set lease_expires_at=statement_timestamp()+interval '30 minutes',updated_at=statement_timestamp()
    where request_id=p_request_id and lease_token=p_lease_token;
  if p_state='completed' then
    insert into private.privacy_lifecycle_events(request_id,event_code) values(p_request_id,'erasure_step_completed');
  end if;
  return found;
end; $$;
revoke all on function public.checkpoint_account_erasure_step(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.checkpoint_account_erasure_step(uuid,uuid,text,text,text) to service_role;

create or replace function public.finish_account_erasure_job(p_request_id uuid,p_lease_token uuid,p_success boolean,p_safe_code text default null)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare v_subject uuid;
begin
  if (select auth.role())<>'service_role' or (p_safe_code is not null and p_safe_code not in('step_failed','storage_cleanup_unconfirmed','policy_review_required')) then
    raise exception using errcode='42501',message='Erasure worker access is not authorized.'; end if;
  select j.subject_user_id into v_subject from private.account_erasure_jobs j where j.request_id=p_request_id
    and j.lease_token=p_lease_token and j.state='processing' and j.lease_expires_at>statement_timestamp() for update;
  if v_subject is null then return false; end if;
  if p_success then
    if exists(select 1 from private.account_erasure_job_steps s where s.request_id=p_request_id and s.state<>'completed')
       or not exists(select 1 from private.account_erasure_tombstones t where t.request_id=p_request_id) then return false; end if;
    update private.account_erasure_jobs set state='completed',subject_user_id=null,lease_token=null,lease_expires_at=null,completed_at=statement_timestamp(),updated_at=statement_timestamp()
      where request_id=p_request_id;
    update private.account_privacy_requests set state='completed',completed_at=statement_timestamp(),updated_at=statement_timestamp() where id=p_request_id;
    insert into private.account_privacy_request_events(request_id,actor_user_id,event_type) values(p_request_id,null,'completed');
    insert into private.privacy_lifecycle_events(request_id,event_code) values(p_request_id,'erasure_completed');
  else
    update private.account_erasure_jobs set state='retryable',lease_token=null,lease_expires_at=null,
      safe_failure_code=coalesce(p_safe_code,'step_failed'),updated_at=statement_timestamp() where request_id=p_request_id;
    update private.account_privacy_requests set state='retryable',updated_at=statement_timestamp() where id=p_request_id;
    insert into private.account_privacy_request_events(request_id,actor_user_id,event_type) values(p_request_id,null,'retryable');
    insert into private.privacy_lifecycle_events(request_id,event_code,safe_code)
      values(p_request_id,'erasure_step_retry',coalesce(p_safe_code,'step_failed'));
  end if;
  return true;
end; $$;
revoke all on function public.finish_account_erasure_job(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.finish_account_erasure_job(uuid,uuid,boolean,text) to service_role;

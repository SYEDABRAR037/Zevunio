-- Correct the terminal tombstone lifecycle. The tombstone is created by the
-- action between the running and completed checkpoints, so only completion may
-- require the row to already exist. Locking the job row serializes checkpoint
-- writes with lease reclamation. All destructive execution remains gated.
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
  perform 1 from private.account_erasure_jobs j where j.request_id=p_request_id
    and j.lease_token=p_lease_token and j.state='processing'
    and j.lease_expires_at>statement_timestamp() for update;
  if not found then return false; end if;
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
    select 1 from private.account_erasure_access_restrictions r where r.request_id=p_request_id
  ) then return false; end if;
  if p_step_code='create_backup_erasure_tombstone' and p_state='completed' and not exists(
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

create or replace function public.add_account_erasure_tombstone(p_request_id uuid,p_lease_token uuid,p_subject_digest text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$
declare v_existing_digest text; v_step_state text;
begin
  if (select auth.role())<>'service_role' or p_subject_digest is null or p_subject_digest !~ '^[a-f0-9]{64}$' then return false; end if;
  perform 1 from private.account_erasure_jobs j where j.request_id=p_request_id and j.lease_token=p_lease_token
    and j.state='processing' and j.lease_expires_at>statement_timestamp() for update;
  if not found then return false; end if;
  select s.state into v_step_state from private.account_erasure_job_steps s
    where s.request_id=p_request_id and s.step_code='create_backup_erasure_tombstone' for update;
  if not found or v_step_state<>'running' then return false; end if;
  if exists(select 1 from private.account_erasure_job_steps s where s.request_id=p_request_id
    and s.step_code<>'create_backup_erasure_tombstone' and s.state<>'completed'
    and s.step_code in('verify_recent_auth_and_ownership','cancel_before_irreversible_work','mark_processing_and_block_access',
      'cancel_queued_jobs_and_revoke_public_tokens','delete_private_storage_through_storage_api_and_confirm',
      'remove_or_anonymize_owned_relational_records','reconcile_referrals_and_impact_ledger','write_minimized_processing_audit',
      'delete_auth_user_after_storage_cleanup','verify_no_owned_objects_or_actionable_rows')) then return false; end if;
  select t.subject_digest into v_existing_digest from private.account_erasure_tombstones t where t.request_id=p_request_id;
  if found then return v_existing_digest=p_subject_digest; end if;
  insert into private.account_erasure_tombstones(request_id,subject_digest,completed_at)
    values(p_request_id,p_subject_digest,statement_timestamp()) on conflict(request_id) do nothing;
  select t.subject_digest into v_existing_digest from private.account_erasure_tombstones t where t.request_id=p_request_id;
  return found and v_existing_digest=p_subject_digest;
end; $$;
revoke all on function public.add_account_erasure_tombstone(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.add_account_erasure_tombstone(uuid,uuid,text) to service_role;

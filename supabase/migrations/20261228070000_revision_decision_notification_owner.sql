-- Revision history already emits the detailed approved/rejected organiser
-- notification through opportunity_moderation_history. Avoid overwriting it
-- with the older generic revision notice after the audit trigger runs.
-- Stale revisions have no approval/rejection receipt, so retain a specific
-- organiser notification for that case.
create or replace function private.record_revision_moderation_decision()
returns trigger language plpgsql security definer set search_path = ''
as $$ declare v_user_id uuid;
begin
  if old.status is distinct from new.status and new.status in ('approved','rejected','stale') then
    insert into public.moderation_decisions(actor_id,subject_organisation_id,opportunity_id,target_type,target_id,action,public_reason,previous_state,resulting_state)
      values(new.reviewed_by,new.organisation_id,new.opportunity_id,'revision',new.id,'revision_'||new.status,
        new.reviewer_feedback,jsonb_build_object('status',old.status,'base_updated_at',new.base_updated_at),jsonb_build_object('status',new.status));
    if new.status='stale' then
      for v_user_id in select m.user_id from public.organisation_members m
        where m.organisation_id=new.organisation_id and m.permission in ('owner','admin') loop
        insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
          values(v_user_id,new.opportunity_id,'submission_update','Your proposed event update could not be applied',
            'The published listing changed while your proposed update was under review. Please review the current listing before submitting another update.',
            'revision-stale:'||v_user_id::text||':'||new.id::text,'/organiser/opportunities','revision-stale:'||v_user_id::text||':'||new.id::text)
          on conflict(user_id,opportunity_id,kind) where kind='submission_update' and opportunity_id is not null
          do update set title=excluded.title,body=excluded.body,dedupe_key=excluded.dedupe_key,target_path=excluded.target_path,
            source_event_key=excluded.source_event_key,created_at=statement_timestamp(),read_at=null;
      end loop;
    end if;
  end if;
  return new;
end; $$;
revoke all on function private.record_revision_moderation_decision() from public,anon,authenticated,service_role;

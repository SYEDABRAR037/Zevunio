-- Review receipts and decisions intentionally share one current submission
-- notification per user/listing. Use that partial unique key for the upsert.
create or replace function private.notify_organiser_moderation_decision()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_op public.opportunities%rowtype; v_org text; v_title text; v_kind text; v_template text; v_path text; v_body text; v_rec record;
        v_event_title text;
begin
  if new.decision='stale' then return new; end if;
  update private.notification_jobs set state='cancelled',provider_status='suppressed',lease_token=null,lease_expires_at=null,
    last_error_code='review_resolved',updated_at=statement_timestamp()
  where opportunity_id=new.opportunity_id and audience_scope='platform' and state in ('pending','processing')
    and kind in ('review_submission','review_resubmission','review_revision');
  select * into v_op from public.opportunities where id=new.opportunity_id;
  select name into v_org from public.organisations where id=new.organisation_id;
  v_event_title:=coalesce((select r.proposed_content->>'title' from public.opportunity_revisions r where r.id=new.related_revision_id),v_op.title);
  if new.decision='approved' then
    v_title:=case when new.related_revision_id is not null
      then 'Your published event revision was approved — '||v_event_title else 'Your event has been approved and published — '||v_event_title end;
    v_kind:='review_decision'; v_template:='organiser_approved';
    v_body:='The reviewer approved “'||v_event_title||'”. The listing status is '||case when new.related_revision_id is not null then 'published' else v_op.status::text end||'. Decision recorded '||to_char(new.created_at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST.';
  elsif new.decision='changes_requested' then
    v_title:='Action required: update your event submission — '||v_event_title;
    v_kind:='review_decision'; v_template:='organiser_changes_requested';
    v_body:='A reviewer requested changes to “'||v_event_title||'”. Instructions: '||coalesce(new.feedback,'Open your workspace for details.')||' Decision recorded '||to_char(new.created_at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST.';
  else
    v_title:='Update on your Zevunio event submission — '||v_event_title;
    v_kind:='review_decision'; v_template:='organiser_rejected';
    v_body:='A reviewer rejected “'||v_event_title||'”. Reason: '||coalesce(new.feedback,'Open your workspace for details.')||' Decision recorded '||to_char(new.created_at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST.';
  end if;
  v_path:='/organiser/opportunities';
  if exists(select 1 from public.organisation_members m where m.user_id=v_op.created_by and m.organisation_id=new.organisation_id
      and m.permission in ('owner','admin','publisher','editor')) then
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(v_op.created_by,new.opportunity_id,'submission_update',left(v_title,160),left(coalesce(new.feedback,'A reviewer decision is available in your organisation workspace.'),1000),
        'organiser-decision:'||new.id::text,'/organiser/opportunities','organiser-decision:'||new.id::text)
      on conflict(user_id,opportunity_id,kind) where kind='submission_update' and opportunity_id is not null
      do update set title=excluded.title,body=excluded.body,dedupe_key=excluded.dedupe_key,target_path=excluded.target_path,
        source_event_key=excluded.source_event_key,created_at=statement_timestamp(),read_at=null;
    perform private.enqueue_review_communication(v_op.created_by,new.opportunity_id,v_kind,'organisation',left(v_title,160),left(v_body,1000),v_path,
      'decision:'||new.id::text||':'||v_op.created_by::text,v_template);
  end if;
  for v_rec in select distinct m.user_id from public.organisation_members m
      join private.review_communication_preferences p on p.user_id=m.user_id
      where m.organisation_id=new.organisation_id and m.permission in ('owner','admin','publisher','editor')
        and m.user_id<>v_op.created_by and (p.email_organiser_updates or p.whatsapp_organiser_updates) loop
    perform private.enqueue_review_communication(v_rec.user_id,new.opportunity_id,v_kind,'organisation',left(v_title,160),left(v_body,1000),v_path,
      'decision:'||new.id::text||':'||v_rec.user_id::text,v_template);
  end loop;
  if new.reviewer_id is not null then
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(new.reviewer_id,new.opportunity_id,'system','Review decision recorded',left('Your '||new.decision||' decision for “'||v_event_title||'” was recorded.',1000),
        'review-decision-confirm:'||new.id::text,'/admin/organiser-opportunities','review-decision-confirm:'||new.id::text)
      on conflict(source_event_key) where source_event_key is not null do nothing;
  end if;
  return new;
end; $$;
revoke all on function private.notify_organiser_moderation_decision() from public,anon,authenticated,service_role;

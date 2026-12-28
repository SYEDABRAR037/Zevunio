-- A revision receipt and a listing submission decision share the same current
-- organiser notification row. Upsert that partial unique key instead of
-- aborting the revision transaction on notifications_submission_once_idx.
create or replace function private.notify_organiser_revision_submission()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_op public.opportunities%rowtype; v_org text; v_body text; v_title text; v_rec record;
begin
  if new.status<>'pending_review' then return new; end if;
  select * into v_op from public.opportunities where id=new.opportunity_id;
  select name into v_org from public.organisations where id=new.organisation_id;
  v_title:='Published event revision awaiting review — '||coalesce(new.proposed_content->>'title',v_op.title);
  v_body:=coalesce(v_org,'Organisation')||' submitted a revision at '||to_char(new.created_at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST.';
  for v_rec in select distinct r.user_id from public.user_roles r
      where r.role in ('moderator','administrator') and not private.user_has_active_restriction(r.user_id,'account_access')
        and r.user_id is distinct from new.proposed_by
        and not exists(select 1 from public.organisation_members m where m.user_id=r.user_id and m.organisation_id=new.organisation_id) loop
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(v_rec.user_id,new.opportunity_id,'system',left(v_title,160),left(v_body||' · revision '||new.id::text,1000),
        'organiser-revision-review:'||new.id::text||':'||v_rec.user_id::text,'/admin/organiser-opportunities',
        'revision-review:'||new.id::text||':'||v_rec.user_id::text)
      on conflict(source_event_key) where source_event_key is not null do nothing;
    perform private.enqueue_review_communication(v_rec.user_id,new.opportunity_id,'review_revision','platform',left(v_title,160),
      left(v_body||' Revision ID: '||new.id::text||' · Review the pending revision in Zevunio.',1000),'/admin/organiser-opportunities',
      'revision:'||new.id::text||':'||v_rec.user_id::text,'admin_revision');
  end loop;
  if exists(select 1 from public.organisation_members m where m.user_id=new.proposed_by and m.organisation_id=new.organisation_id
    and m.permission in ('owner','admin','publisher','editor')) then
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(new.proposed_by,new.opportunity_id,'submission_update','Event revision submitted',
        'Your proposed change is awaiting review. The currently published listing remains available while the revision is reviewed.',
        'organiser-revision-receipt:'||new.id::text,'/organiser/opportunities','revision-receipt:'||new.id::text)
      on conflict(user_id,opportunity_id,kind) where kind='submission_update' and opportunity_id is not null
      do update set title=excluded.title,body=excluded.body,dedupe_key=excluded.dedupe_key,target_path=excluded.target_path,
        source_event_key=excluded.source_event_key,created_at=statement_timestamp(),read_at=null;
    perform private.enqueue_review_communication(new.proposed_by,new.opportunity_id,'review_revision','organisation',
      'We received your event revision — '||coalesce(new.proposed_content->>'title',v_op.title),
      'Your proposed revision for “'||coalesce(new.proposed_content->>'title',v_op.title)||'” is awaiting review. The existing published version remains active.',
      '/organiser/opportunities','revision-receipt-email:'||new.id::text,'organiser_submission_received');
  end if;
  for v_rec in select distinct m.user_id from public.organisation_members m
      join private.review_communication_preferences p on p.user_id=m.user_id
      where m.organisation_id=new.organisation_id and m.user_id<>new.proposed_by
        and m.permission in ('owner','admin','publisher','editor')
        and (p.email_organiser_updates or p.whatsapp_organiser_updates)
        and not private.user_has_active_restriction(m.user_id,'account_access') loop
    perform private.enqueue_review_communication(v_rec.user_id,new.opportunity_id,'review_revision','organisation',
      'We received your event revision — '||coalesce(new.proposed_content->>'title',v_op.title),
      'Your proposed revision for “'||coalesce(new.proposed_content->>'title',v_op.title)||'” is awaiting review. The existing published version remains active.',
      '/organiser/opportunities','revision-receipt-email:'||new.id::text||':'||v_rec.user_id::text,'organiser_submission_received');
  end loop;
  return new;
end; $$;
revoke all on function private.notify_organiser_revision_submission() from public,anon,authenticated,service_role;

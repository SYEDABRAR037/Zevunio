-- Every resubmission must use a new administrator alert dedupe key while
-- continuing to update the organiser's single current listing notification.
create or replace function private.notify_organiser_submission_transition()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_org text; v_category text; v_kind text; v_title text; v_body text; v_path text; v_rec record;
begin
  if new.organisation_id is null then return new; end if;
  select o.name,c.name into v_org,v_category from public.organisations o join public.categories c on c.id=new.category_id where o.id=new.organisation_id;
  if old.status is distinct from new.status and new.status='pending_review' then
    v_kind:=case when exists(select 1 from public.opportunity_moderation_history h where h.opportunity_id=new.id) then 'review_resubmission' else 'review_submission' end;
    v_title:=case when v_kind='review_resubmission' then 'Updated event awaiting review — ' else 'New event awaiting approval — ' end||new.title;
    v_body:=coalesce(v_org,'Organisation')||' · '||coalesce(v_category,'Opportunity')||' · submitted '||to_char(statement_timestamp() at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST';
    v_path:='/admin/organiser-opportunities';
    for v_rec in select distinct r.user_id from public.user_roles r
      where r.role in ('moderator','administrator') and not private.user_has_active_restriction(r.user_id,'account_access')
        and r.user_id is distinct from new.created_by
        and not exists(select 1 from public.organisation_members m where m.user_id=r.user_id and m.organisation_id=new.organisation_id) loop
      insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(v_rec.user_id,new.id,'system',left(v_title,160),left(v_body||' · review submission '||new.id::text,1000),
        'organiser-review:'||new.id::text||':'||v_kind||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text,'/admin/organiser-opportunities',
        'review-submission:'||new.id::text||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text)
      on conflict(source_event_key) where source_event_key is not null do nothing;
      perform private.enqueue_review_communication(v_rec.user_id,new.id,v_kind,'platform',left(v_title,160),left(v_body||' · Submission ID: '||new.id::text||' · Review in Zevunio.',1000),v_path,
        'submission:'||new.id::text||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text,
        case when v_kind='review_resubmission' then 'admin_resubmission' else 'admin_new_submission' end);
    end loop;
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(new.created_by,new.id,'submission_update','We received your event submission',
        'Your event is awaiting a Zevunio review. You can follow its status in your organisation workspace.',
        'organiser-receipt:'||new.id::text||':'||replace(new.updated_at::text,' ','T'),'/organiser/opportunities',
        'organiser-receipt:'||new.id::text||':'||replace(new.updated_at::text,' ','T'))
      on conflict(user_id,opportunity_id,kind) where kind='submission_update' and opportunity_id is not null
      do update set title=excluded.title,body=excluded.body,dedupe_key=excluded.dedupe_key,target_path=excluded.target_path,
        source_event_key=excluded.source_event_key,created_at=statement_timestamp(),read_at=null;
    for v_rec in select distinct m.user_id from public.organisation_members m
      join private.review_communication_preferences p on p.user_id=m.user_id
      where m.organisation_id=new.organisation_id and m.user_id<>new.created_by
        and m.permission in ('owner','admin','publisher','editor')
        and (p.email_organiser_updates or p.whatsapp_organiser_updates)
        and not private.user_has_active_restriction(m.user_id,'account_access') loop
      perform private.enqueue_review_communication(v_rec.user_id,new.id,v_kind,'organisation',
        'We received your event submission — '||new.title,
        'Your event “'||new.title||'” was submitted to Zevunio for review. Check your organisation workspace for the current status.',
        '/organiser/opportunities','organiser-submission:'||new.id::text||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text,
        'organiser_submission_received');
    end loop;
    perform private.enqueue_review_communication(new.created_by,new.id,v_kind,'organisation',
      'We received your event submission — '||new.title,
      'Your event “'||new.title||'” was submitted to Zevunio for review. Check your organisation workspace for the current status.',
      '/organiser/opportunities','organiser-submission:'||new.id::text||':'||replace(new.updated_at::text,' ','T'),'organiser_submission_received');
  elsif old.status='published' and new.status='cancelled' then
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values(auth.uid(),'opportunity.organiser_cancelled','opportunity',new.id,jsonb_build_object('organisation_id',new.organisation_id));
    v_title:='Published event cancelled — '||new.title;
    v_body:=coalesce(v_org,'Organisation')||' cancelled a published event at '||to_char(statement_timestamp() at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST.';
    for v_rec in select distinct r.user_id from public.user_roles r where r.role in ('moderator','administrator')
      and not private.user_has_active_restriction(r.user_id,'account_access') loop
      insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(v_rec.user_id,new.id,'system',left(v_title,160),left(v_body,1000),'organiser-cancel:'||new.id::text||':'||v_rec.user_id::text,
        '/admin/moderation/'||new.id::text,'organiser-cancel:'||new.id::text||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text)
      on conflict(source_event_key) where source_event_key is not null do nothing;
      perform private.enqueue_review_communication(v_rec.user_id,new.id,'review_cancellation','platform',left(v_title,160),v_body,
        '/admin/moderation/'||new.id::text,'cancel-admin:'||new.id::text||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text,'admin_cancellation');
    end loop;
    for v_rec in select distinct m.user_id from public.organisation_members m
      join private.review_communication_preferences p on p.user_id=m.user_id
      where m.organisation_id=new.organisation_id and m.user_id<>new.created_by
        and m.permission in ('owner','admin','publisher','editor')
        and (p.email_organiser_updates or p.whatsapp_organiser_updates)
        and not private.user_has_active_restriction(m.user_id,'account_access') loop
      perform private.enqueue_review_communication(v_rec.user_id,new.id,'review_cancellation','organisation',
        'Event cancellation confirmed — '||new.title,
        'The cancellation for “'||new.title||'” was recorded. The listing is no longer available to students.',
        '/organiser/opportunities','cancel-org:'||new.id::text||':'||replace(new.updated_at::text,' ','T')||':'||v_rec.user_id::text,
        'organiser_cancellation');
    end loop;
    if exists(select 1 from public.organisation_members m where m.user_id=new.created_by and m.organisation_id=new.organisation_id
      and m.permission in ('owner','admin','publisher','editor')) then
      insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key,target_path,source_event_key)
        values(new.created_by,new.id,'submission_update','Event cancellation confirmed','Your event cancellation is recorded. The listing is no longer available to students.',
          'organiser-cancel-confirm:'||new.id::text||':'||replace(new.updated_at::text,' ','T'),'/organiser/opportunities',
          'organiser-cancel-confirm:'||new.id::text||':'||replace(new.updated_at::text,' ','T'))
        on conflict(user_id,opportunity_id,kind) where kind='submission_update' and opportunity_id is not null
        do update set title=excluded.title,body=excluded.body,dedupe_key=excluded.dedupe_key,target_path=excluded.target_path,
          source_event_key=excluded.source_event_key,created_at=statement_timestamp(),read_at=null;
      perform private.enqueue_review_communication(new.created_by,new.id,'review_cancellation','organisation','Event cancellation confirmed — '||new.title,
        'The cancellation for “'||new.title||'” was recorded. The listing is no longer available to students.',
        '/organiser/opportunities','cancel-org:'||new.id::text||':'||replace(new.updated_at::text,' ','T'),'organiser_cancellation');
    end if;
  end if;
  return new;
end; $$;
revoke all on function private.notify_organiser_submission_transition() from public,anon,authenticated,service_role;

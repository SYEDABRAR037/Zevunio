-- Keep one current submission notification per organisation listing. The
-- existing partial unique index is intentionally per user/listing/kind, so
-- lifecycle transitions update that row instead of attempting a duplicate.
create or replace function private.record_organiser_opportunity_decision()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.status is not distinct from new.status then return new; end if;
  if new.organisation_id is not null and old.status='pending_review' and new.status in ('published','rejected') then
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values((select auth.uid()),'opportunity.organiser_status_changed','opportunity',new.id,
        jsonb_build_object('status',new.status,'organisation_id',new.organisation_id));
    insert into public.notifications(user_id,opportunity_id,kind,title,body,source_event_key)
      values(new.created_by,new.id,'submission_update',
        case when new.status='published' then 'Opportunity approved' else 'Opportunity needs an update' end,
        case when new.status='published' then 'Your organisation listing is now available to eligible students.'
          else 'A reviewer declined this listing. Check your workspace for the decision details.' end,
        'organiser-opportunity:'||new.id::text||':'||new.status::text||':'||to_char(new.updated_at at time zone 'UTC','YYYYMMDDHH24MISSUS'))
      on conflict(user_id,opportunity_id,kind)
        where kind='submission_update' and opportunity_id is not null
      do update set title=excluded.title,body=excluded.body,source_event_key=excluded.source_event_key,
        created_at=statement_timestamp(),read_at=null;
  elsif new.organisation_id is not null and new.status='pending_review' then
    insert into public.notifications(user_id,opportunity_id,kind,title,body,source_event_key)
      values(new.created_by,new.id,'submission_update','Opportunity submitted for review',
        'Your organisation listing is awaiting a moderator decision.',
        'organiser-opportunity:'||new.id::text||':pending_review:'||to_char(new.updated_at at time zone 'UTC','YYYYMMDDHH24MISSUS'))
      on conflict(user_id,opportunity_id,kind)
        where kind='submission_update' and opportunity_id is not null
      do update set title=excluded.title,body=excluded.body,source_event_key=excluded.source_event_key,
        created_at=statement_timestamp(),read_at=null;
  end if;
  return new;
end; $$;
revoke all on function private.record_organiser_opportunity_decision() from public,anon,authenticated;

comment on function private.record_organiser_opportunity_decision() is
  'Audits organiser review decisions and upserts one redacted current submission notification per listing.';

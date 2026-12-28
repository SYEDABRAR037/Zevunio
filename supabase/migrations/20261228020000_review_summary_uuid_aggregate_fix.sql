-- PostgreSQL has no min(uuid) aggregate. Select a deterministic opportunity
-- identifier separately from the pending count used by the daily summary.
create or replace function private.queue_daily_review_summaries()
returns integer language plpgsql security definer set search_path=''
as $$
declare v_user record; v_pending integer; v_opp uuid; v_count integer:=0; v_date date:=(statement_timestamp() at time zone 'Asia/Kolkata')::date;
begin
  for v_user in select p.user_id from private.review_communication_preferences p
    join public.user_roles r on r.user_id=p.user_id and r.role='administrator'
    where p.daily_pending_summary and p.email_admin_alerts and p.daily_summary_last_date is distinct from v_date
      and not private.user_has_active_restriction(p.user_id,'account_access') for update of p skip locked limit 100 loop
    select count(*)::integer into v_pending from public.opportunities o
      where o.organisation_id is not null and o.status='pending_review';
    select o.id into v_opp from public.opportunities o
      where o.organisation_id is not null and o.status='pending_review' order by o.id limit 1;
    if v_pending>0 and v_opp is not null then
      perform private.enqueue_review_communication(v_user.user_id,v_opp,'review_summary','platform','Daily pending review summary',
        v_pending::text||' organisation opportunity submission(s) are awaiting review. Open the restricted review queue for current details.',
        '/admin/organiser-opportunities','review-summary:'||v_user.user_id::text||':'||v_date::text,'admin_daily_summary');
      v_count:=v_count+1;
    end if;
    update private.review_communication_preferences set daily_summary_last_date=v_date where user_id=v_user.user_id;
  end loop;
  return v_count;
end; $$;
revoke all on function private.queue_daily_review_summaries() from public,anon,authenticated,service_role;

-- Upsert Telegram preferences without constructing a candidate row that
-- violates the connected-chat checks before ON CONFLICT can update it.
create or replace function public.save_telegram_notification_preferences(p_admin_alerts boolean,p_organiser_updates boolean)
returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null or private.user_has_active_restriction(v_uid,'account_access') then
    raise exception 'authenticated account required' using errcode='42501';
  end if;
  if p_admin_alerts and not exists(select 1 from public.user_roles r
    where r.user_id=v_uid and r.role in ('administrator','moderator')) then
    raise exception 'platform reviewer role required' using errcode='42501';
  end if;
  if p_organiser_updates and not exists(select 1 from public.organisation_members m
    where m.user_id=v_uid and m.permission in ('owner','admin','publisher','editor')) then
    raise exception 'active organisation publisher membership required' using errcode='42501';
  end if;
  if (p_admin_alerts or p_organiser_updates) and not exists(select 1 from private.review_communication_preferences p
    where p.user_id=v_uid and p.telegram_chat_id is not null and p.telegram_opt_in_at is not null) then
    raise exception 'Telegram must be connected with explicit opt-in';
  end if;

  insert into private.review_communication_preferences(user_id) values(v_uid) on conflict(user_id) do nothing;
  update private.review_communication_preferences set telegram_admin_alerts=p_admin_alerts,
    telegram_organiser_updates=p_organiser_updates,updated_at=statement_timestamp() where user_id=v_uid;

  if not p_admin_alerts and not p_organiser_updates then
    update private.notification_jobs set state='cancelled',provider_status='suppressed',lease_token=null,lease_expires_at=null,
      last_error_code='telegram_preference_disabled',updated_at=statement_timestamp()
      where recipient_user_id=v_uid and channel='telegram' and state in ('pending','processing');
  end if;
end; $$;
revoke all on function public.save_telegram_notification_preferences(boolean,boolean) from public,anon;
grant execute on function public.save_telegram_notification_preferences(boolean,boolean) to authenticated;

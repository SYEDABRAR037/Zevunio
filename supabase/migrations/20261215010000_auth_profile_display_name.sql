-- Keep public profile display names aligned with the name collected at signup.
-- This user-provided field is not used for identity, role, or verification decisions.
create or replace function private.handle_auth_user_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles(user_id, display_name)
  values (
    new.id,
    coalesce(nullif(pg_catalog.btrim(pg_catalog.left(new.raw_user_meta_data ->> 'display_name', 100)), ''), '')
  )
  on conflict (user_id) do nothing;

  insert into public.user_roles(user_id, role) values (new.id, 'student') on conflict do nothing;
  insert into public.student_verifications(user_id) values (new.id) on conflict do nothing;
  insert into public.notification_preferences(user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

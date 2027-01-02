-- Row-locking membership RPCs must be VOLATILE in PostgreSQL.
-- Preserve SELECT FOR SHARE, ownership, SECURITY DEFINER, pinned search_path,
-- grants, eligibility checks, and all production feature flags.
alter function public.my_campus_ambassador_training(uuid) volatile;
alter function public.my_campus_ambassador_campaigns(uuid) volatile;
alter function public.my_campus_ambassador_tasks(uuid, integer, integer, uuid) volatile;

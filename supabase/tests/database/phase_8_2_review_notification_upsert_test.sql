begin;
select plan(4);

select ok(position('on conflict(user_id,opportunity_id,kind)' in
  lower(pg_get_functiondef('private.notify_organiser_moderation_decision()'::regprocedure))) > 0,
  'review decisions update the existing per-listing organiser submission notification');
select ok((select prosecdef and proconfig @> array['search_path=""']
  from pg_proc where oid='private.notify_organiser_moderation_decision()'::regprocedure),
  'the corrected review notification trigger remains security definer with an empty search path');

select ok(position('insert into public.moderation_decisions' in
  lower(pg_get_functiondef('private.record_revision_moderation_decision()'::regprocedure))) > 0,
  'revision moderation decisions remain recorded in the restricted audit decision table');
select ok(position('opportunity revision reviewed' in
  lower(pg_get_functiondef('private.record_revision_moderation_decision()'::regprocedure))) = 0
  and position('revision-stale:' in
  lower(pg_get_functiondef('private.record_revision_moderation_decision()'::regprocedure))) > 0,
  'revision decisions preserve the detailed decision receipt and stale revisions keep a specific organiser notice');

select * from finish();
rollback;

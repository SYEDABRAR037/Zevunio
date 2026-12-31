begin;
select plan(5);

select ok(position('on conflict(user_id,opportunity_id,kind)' in
  lower(pg_get_functiondef('private.notify_organiser_submission_transition()'::regprocedure))) > 0,
  'resubmission receipts and cancellation confirmations reuse one current organiser notification');
select ok(position('''organiser-review:''||new.id::text||'':''||v_kind||'':''||replace(new.updated_at::text' in
  lower(pg_get_functiondef('private.notify_organiser_submission_transition()'::regprocedure))) > 0,
  'repeated resubmissions use distinct reviewer notification keys');
select ok((select prosecdef and proconfig @> array['search_path=""']
  from pg_proc where oid='private.notify_organiser_submission_transition()'::regprocedure),
  'the corrected organiser submission notification trigger remains server-owned');
select ok(position('on conflict(user_id,opportunity_id,kind)' in
  lower(pg_get_functiondef('private.notify_organiser_revision_submission()'::regprocedure))) > 0,
  'published revision receipts reuse the single current organiser notification row');
select ok((select prosecdef and proconfig @> array['search_path=""']
  from pg_proc where oid='private.notify_organiser_revision_submission()'::regprocedure),
  'the corrected revision notification trigger remains security definer with an empty search path');

select * from finish();
rollback;

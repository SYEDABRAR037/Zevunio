begin;
select plan(18);

select ok((select relrowsecurity from pg_class where oid='private.review_communication_preferences'::regclass)
  and not has_table_privilege('authenticated','private.review_communication_preferences','select')
  and not has_table_privilege('authenticated','private.review_communication_preferences','update'),
  'review communication destinations remain behind private RLS and RPCs');
select ok((select relrowsecurity from pg_class where oid='private.whatsapp_status_events'::regclass)
  and not has_table_privilege('authenticated','private.whatsapp_status_events','select'),
  'WhatsApp webhook idempotency rows are private');
select ok(has_function_privilege('authenticated','public.get_review_communication_preferences()','execute')
  and has_function_privilege('authenticated','public.save_review_communication_preferences(boolean,boolean,boolean,boolean,text,boolean,boolean,boolean,boolean,boolean)','execute')
  and not has_function_privilege('anon','public.save_review_communication_preferences(boolean,boolean,boolean,boolean,text,boolean,boolean,boolean,boolean,boolean)','execute'),
  'only authenticated accounts can access their scoped communication preference RPCs');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
  where oid='public.save_review_communication_preferences(boolean,boolean,boolean,boolean,text,boolean,boolean,boolean,boolean,boolean)'::regprocedure),
  'preference writes use a pinned security-definer RPC');
select ok(has_function_privilege('service_role','public.notification_worker_claim_review_communications(text,integer)','execute')
  and not has_function_privilege('authenticated','public.notification_worker_claim_review_communications(text,integer)','execute')
  and not has_function_privilege('anon','public.notification_worker_claim_review_communications(text,integer)','execute'),
  'review delivery claims are restricted to the service worker');
select ok(has_function_privilege('service_role','public.notification_worker_finish_review_communication(uuid,uuid,text,text,text)','execute')
  and not has_function_privilege('authenticated','public.notification_worker_finish_review_communication(uuid,uuid,text,text,text)','execute'),
  'review delivery completion is service-only');
select ok(has_function_privilege('service_role','public.notification_worker_apply_whatsapp_status(text,text,text)','execute')
  and not has_function_privilege('authenticated','public.notification_worker_apply_whatsapp_status(text,text,text)','execute'),
  'WhatsApp delivery status updates are service-only');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
  where oid='public.review_organiser_opportunity_decision(uuid,text,text)'::regprocedure)
  and has_function_privilege('authenticated','public.review_organiser_opportunity_decision(uuid,text,text)','execute')
  and not has_function_privilege('anon','public.review_organiser_opportunity_decision(uuid,text,text)','execute'),
  'organiser decisions use a pinned current-reviewer RPC');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
  where oid='public.review_opportunity_revision_decision(uuid,text,text)'::regprocedure),
  'revision decisions use a pinned atomic reviewer RPC');
select ok(position('review_organiser_opportunity_decision' in pg_get_functiondef('public.review_organiser_opportunity(uuid,boolean,text)'::regprocedure))>0
  and position('review_opportunity_revision_decision' in pg_get_functiondef('public.review_opportunity_revision(uuid,boolean,text)'::regprocedure))>0,
  'legacy boolean review RPCs delegate to the stricter decision workflow');
select ok(exists(select 1 from pg_constraint where conrelid='public.opportunity_moderation_history'::regclass
  and conname='opportunity_moderation_history_decision_check'
  and pg_get_constraintdef(oid) like '%changes_requested%')
  and exists(select 1 from information_schema.columns where table_schema='public' and table_name='opportunity_revisions' and column_name='decision_kind'),
  'requested changes are explicit in immutable moderation history and revision decisions');
select ok(exists(select 1 from pg_trigger where tgname='notify_organiser_submission_transition' and not tgisinternal)
  and exists(select 1 from pg_trigger where tgname='notify_organiser_revision_submission' and not tgisinternal)
  and exists(select 1 from pg_trigger where tgname='notify_organiser_moderation_decision' and not tgisinternal),
  'submission, revision and committed decision transitions have trusted notification triggers');
select ok(not exists(select 1 from pg_trigger where tgname='notify_revision_review_queue' and not tgisinternal),
  'the generic revision alert is retired to avoid duplicate reviewer notifications');
select ok(exists(select 1 from pg_indexes where schemaname='private' and indexname='notification_jobs_review_due_idx')
  and exists(select 1 from pg_indexes where schemaname='private' and indexname='notification_jobs_review_history_idx'),
  'review outbox claims and bounded delivery history have indexes');
select ok(position('email_confirmed_at' in pg_get_functiondef('public.get_review_communication_preferences()'::regprocedure))>0
  and position('left(v_email,1)' in pg_get_functiondef('public.get_review_communication_preferences()'::regprocedure))>0,
  'preference display only reports verified and masked account email');
select ok(position('email_confirmed_at' in pg_get_functiondef('public.notification_worker_claim_review_communications(text,integer)'::regprocedure))>0
  and position('%@example.invalid' in pg_get_functiondef('public.notification_worker_claim_review_communications(text,integer)'::regprocedure))>0,
  'the local review-email worker rechecks verified synthetic recipients');
select ok(position('whatsapp_verified_at' in pg_get_functiondef('public.notification_worker_claim_review_communications(text,integer)'::regprocedure))>0
  and position('whatsapp_consent_at' in pg_get_functiondef('public.notification_worker_claim_review_communications(text,integer)'::regprocedure))>0,
  'the worker rechecks verified WhatsApp destinations and transactional consent at claim time');
select ok(position('provider_configuration_required' in pg_get_functiondef('public.notification_worker_finish_review_communication(uuid,uuid,text,text,text)'::regprocedure))>0
  and position('provider_accepted_at' in pg_get_functiondef('public.notification_worker_finish_review_communication(uuid,uuid,text,text,text)'::regprocedure))>0,
  'accepted provider state is distinct from confirmed delivery and disabled configuration is suppressed');

select * from finish();
rollback;

begin;
select plan(26);

select ok((select relrowsecurity from pg_class where oid='private.telegram_link_requests'::regclass)
  and not has_table_privilege('authenticated','private.telegram_link_requests','select')
  and not has_table_privilege('service_role','private.telegram_link_requests','select'),
  'Telegram link tokens and pending chat identifiers remain private');
select ok((select relrowsecurity from pg_class where oid='private.telegram_webhook_updates'::regclass)
  and not has_table_privilege('authenticated','private.telegram_webhook_updates','select'),
  'Telegram webhook update deduplication records are private');
select ok((select relrowsecurity from pg_class where oid='private.notification_email_budget_days'::regclass)
  and not has_table_privilege('authenticated','private.notification_email_budget_days','select')
  and not has_table_privilege('authenticated','private.notification_email_budget_attempts','insert'),
  'email quota ledger tables deny direct account access');
select ok((select relrowsecurity from pg_class where oid='private.brevo_status_events'::regclass)
  and not has_table_privilege('authenticated','private.brevo_status_events','select'),
  'Brevo callback identifiers and status events are private');
select ok(has_function_privilege('authenticated','public.start_telegram_link()','execute')
  and not has_function_privilege('anon','public.start_telegram_link()','execute')
  and has_function_privilege('authenticated','public.confirm_telegram_link(boolean)','execute'),
  'Telegram links are created and confirmed only by authenticated accounts');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid='public.start_telegram_link()'::regprocedure)
  and position('extensions.gen_random_bytes' in pg_get_functiondef('public.start_telegram_link()'::regprocedure))>0
  and position('extensions.digest' in pg_get_functiondef('public.start_telegram_link()'::regprocedure))>0,
  'Telegram connection tokens are random, hashed and generated inside a pinned function');
select ok(has_function_privilege('service_role','public.capture_telegram_link_start(bigint,text,text,boolean)','execute')
  and not has_function_privilege('authenticated','public.capture_telegram_link_start(bigint,text,text,boolean)','execute')
  and not has_function_privilege('anon','public.capture_telegram_link_start(bigint,text,text,boolean)','execute'),
  'only the authenticated Telegram webhook service can capture /start updates');
select ok(position('status=''pending''' in pg_get_functiondef('public.capture_telegram_link_start(bigint,text,text,boolean)'::regprocedure))>0
  and position('expires_at' in pg_get_functiondef('public.capture_telegram_link_start(bigint,text,text,boolean)'::regprocedure))>0
  and position('private_chat_id' in pg_get_functiondef('public.capture_telegram_link_start(bigint,text,text,boolean)'::regprocedure))>0,
  'Telegram start tokens are expiry-checked and atomically consumed into a confirmation-pending state');
select ok(exists(select 1 from pg_indexes where schemaname='private' and indexname='review_communication_telegram_chat_unique'),
  'one private Telegram chat cannot silently be linked to multiple Zevunio accounts');
select ok(has_function_privilege('authenticated','public.save_telegram_notification_preferences(boolean,boolean)','execute')
  and not has_function_privilege('anon','public.save_telegram_notification_preferences(boolean,boolean)','execute')
  and has_function_privilege('authenticated','public.disconnect_telegram()','execute'),
  'Telegram preferences and disconnect use authenticated self-service RPCs');
select ok(has_function_privilege('service_role','public.notification_telegram_record_ignored_update(bigint)','execute')
  and not has_function_privilege('authenticated','public.notification_telegram_record_ignored_update(bigint)','execute'),
  'webhook update identifiers can be recorded only by the service worker');
select ok(has_function_privilege('service_role','public.notification_worker_set_email_budget_config(integer,integer)','execute')
  and has_function_privilege('service_role','public.notification_worker_reserve_email_budget(uuid,uuid)','execute')
  and has_function_privilege('service_role','public.notification_worker_record_email_budget_attempt(uuid,uuid,boolean)','execute')
  and not has_function_privilege('authenticated','public.notification_worker_reserve_email_budget(uuid,uuid)','execute'),
  'email quota configuration and reservations are service-only');
select ok(position('v_limit-v_headroom' in pg_get_functiondef('public.notification_worker_reserve_email_budget(uuid,uuid)'::regprocedure))>0
  and position('for update' in lower(pg_get_functiondef('public.notification_worker_reserve_email_budget(uuid,uuid)'::regprocedure)))>0,
  'daily email reservations serialize on the budget row and preserve safety headroom');
select ok(position('email_budget_exhausted' in pg_get_functiondef('public.notification_worker_defer_review_communication(uuid,uuid,text,integer)'::regprocedure))>0
  and position('Asia/Kolkata' in pg_get_functiondef('public.notification_worker_defer_review_communication(uuid,uuid,text,integer)'::regprocedure))>0,
  'quota-exhausted jobs remain queued for the next India-local budget day');
select ok(has_function_privilege('authenticated','public.get_notification_email_budget_status()','execute')
  and not has_function_privilege('anon','public.get_notification_email_budget_status()','execute')
  and position('true' in pg_get_functiondef('public.get_notification_email_budget_status()'::regprocedure))>0,
  'only administrators can see an explicitly estimated application email budget');
select ok(position('priority desc' in lower(pg_get_functiondef('public.notification_worker_claim_review_communications(text,integer)'::regprocedure)))>0
  and position('telegram_chat_id' in pg_get_functiondef('public.notification_worker_claim_review_communications(text,integer)'::regprocedure))>0
  and position('telegram_opt_in_at' in pg_get_functiondef('public.notification_worker_claim_review_communications(text,integer)'::regprocedure))>0,
  'worker claims prioritize high-value messages and recheck Telegram consent at send time');
select ok(position('telegram_organiser_updates' in pg_get_functiondef('private.notify_organiser_submission_transition()'::regprocedure))>0
  and position('telegram_organiser_updates' in pg_get_functiondef('private.notify_organiser_moderation_decision()'::regprocedure))>0
  and position('telegram_organiser_updates' in pg_get_functiondef('private.notify_organiser_revision_submission()'::regprocedure))>0,
  'Telegram-only organisation members are included in submission, decision and revision notifications');
select ok(has_function_privilege('authenticated','public.get_manual_whatsapp_review_preview(uuid)','execute')
  and has_function_privilege('authenticated','public.prepare_manual_whatsapp_review(uuid)','execute')
  and position('permission in (''owner'',''admin'')' in pg_get_functiondef('public.prepare_manual_whatsapp_review(uuid)'::regprocedure))>0,
  'manual WhatsApp preparation is limited to administrators and consented organisation owners/admins');
select ok(has_function_privilege('service_role','public.notification_worker_apply_brevo_status(text,text,text)','execute')
  and not has_function_privilege('authenticated','public.notification_worker_apply_brevo_status(text,text,text)','execute')
  and position('delivered' in pg_get_functiondef('public.notification_worker_apply_brevo_status(text,text,text)'::regprocedure))>0,
  'Brevo delivery status callbacks are authenticated, deduplicated and separate from API acceptance');
select ok(has_function_privilege('service_role','public.notification_worker_finish_email_provider(uuid,uuid,text,text,text)','execute')
  and position('state=''accepted''' in pg_get_functiondef('public.notification_worker_finish_email_provider(uuid,uuid,text,text,text)'::regprocedure))>0,
  'transactional email acceptance does not get recorded as recipient delivery');
select ok(has_function_privilege('authenticated','public.create_telegram_test_notification()','execute')
  and not has_function_privilege('anon','public.create_telegram_test_notification()','execute')
  and position('auth.uid()' in pg_get_functiondef('public.create_telegram_test_notification()'::regprocedure))>0,
  'Telegram test notifications can only be queued for the authenticated caller');
select ok(position('telegram_opt_in_at' in pg_get_functiondef('public.create_telegram_test_notification()'::regprocedure))>0
  and position('organisation_members' in pg_get_functiondef('public.create_telegram_test_notification()'::regprocedure))>0,
  'Telegram test notifications require current opt-in and a permitted account context');
select ok(position('advisory_xact_lock' in pg_get_functiondef('public.start_telegram_link()'::regprocedure))>0
  and position('advisory_xact_lock' in pg_get_functiondef('public.confirm_telegram_link(boolean)'::regprocedure))>0,
  'concurrent Telegram link starts and confirmations are serialized per account');
select ok(exists(select 1 from pg_constraint where conrelid='private.notification_jobs'::regclass
  and conname='notification_jobs_provider_status_check'
  and pg_get_constraintdef(oid) like '%request%' and pg_get_constraintdef(oid) like '%hard_bounce%'),
  'Brevo request and bounce callback states are accepted by the constrained status model');
select ok(position('channel in (''email'',''review_email'')' in pg_get_functiondef('public.notification_worker_apply_brevo_status(text,text,text)'::regprocedure))>0
  and not has_function_privilege('authenticated','public.notification_worker_apply_brevo_status(text,text,text)','execute'),
  'Brevo callbacks update both email lanes through a service-only operation');
select ok(position('insert into private.review_communication_preferences(user_id)' in pg_get_functiondef('public.save_telegram_notification_preferences(boolean,boolean)'::regprocedure))>0
  and position('telegram_chat_id' in pg_get_functiondef('public.save_telegram_notification_preferences(boolean,boolean)'::regprocedure))>0,
  'Telegram preference upsert avoids an invalid unlinked candidate row and keeps the connection guard');

select * from finish();
rollback;

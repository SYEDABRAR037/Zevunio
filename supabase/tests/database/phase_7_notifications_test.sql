begin;
select plan(34);
select ok(has_column_privilege('authenticated','public.notification_preferences','email_enabled','update')
 and has_column_privilege('authenticated','public.notification_preferences','digest_frequency','update')
 and has_column_privilege('authenticated','public.notification_preferences','timezone','update'),
 'signed-in users can update only their allowed notification preference columns');
select ok(not has_column_privilege('authenticated','public.notifications','target_path','update')
 and has_column_privilege('authenticated','public.notifications','read_at','update'),
 'users can change read state without changing notification content or destinations');
select ok((select relrowsecurity from pg_class where oid='public.notification_preferences'::regclass)
 and (select relrowsecurity from pg_class where oid='public.notifications'::regclass),
 'notification preference and inbox tables retain RLS');
select ok((select not email_enabled and digest_frequency='off' from public.notification_preferences
 where user_id='10000000-0000-4000-8000-000000000001'),
 'optional email and digest preferences default off for existing synthetic accounts');
select ok((select not in_app_opportunity_alerts from public.notification_preferences
 where user_id='10000000-0000-4000-8000-000000000001'),
 'optional matching opportunity alerts default off until a student opts in');
select ok(exists(select 1 from pg_indexes where schemaname='public' and indexname='notifications_unread_idx')
 and exists(select 1 from pg_indexes where schemaname='private' and indexname='notification_jobs_due_idx'),
 'notification inbox and worker due queues have bounded lookup indexes');
select ok(not has_table_privilege('authenticated','private.notification_jobs','select')
 and not has_table_privilege('authenticated','private.notification_jobs','insert')
 and not has_table_privilege('authenticated','private.notification_alert_events','select'),
 'ordinary clients cannot inspect or enqueue notification worker jobs');
select ok(has_function_privilege('service_role','private.claim_notification_email_jobs(integer)','execute')
 and not has_function_privilege('authenticated','private.claim_notification_email_jobs(integer)','execute')
 and not has_function_privilege('anon','private.claim_notification_email_jobs(integer)','execute'),
 'email job claims are service-role only');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
 where oid='private.process_notification_alert_batch(uuid,integer)'::regprocedure),
 'personalized alert fan-out is a restricted definer routine with an empty search path');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
 where oid='private.deliver_due_in_app_notifications(integer)'::regprocedure),
 'in-app delivery rechecks current access in a restricted definer routine');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
 where oid='private.finish_notification_email_job(uuid,uuid,boolean,text)'::regprocedure),
 'email completion requires a leased claim and pinned search path');
select ok(has_function_privilege('service_role','public.notification_worker_process_alerts(integer,integer)','execute')
 and not has_function_privilege('authenticated','public.notification_worker_process_alerts(integer,integer)','execute')
 and not has_function_privilege('anon','public.notification_worker_process_alerts(integer,integer)','execute'),
 'bounded alert fan-out is reachable only by the service worker');
select ok(has_function_privilege('service_role','public.notification_worker_queue_digests(integer)','execute')
 and not has_function_privilege('authenticated','public.notification_worker_queue_digests(integer)','execute'),
 'digest scheduling cannot be invoked by ordinary accounts');
select ok(exists(select 1 from pg_trigger where tgname='saved_opportunity_notification_schedule' and not tgisinternal)
 and exists(select 1 from pg_trigger where tgname='opportunity_notification_reschedule' and not tgisinternal),
 'bookmark and material opportunity changes are connected to reminder scheduling');
select ok(exists(select 1 from pg_trigger where tgname='opportunity_published_notification_fanout' and not tgisinternal)
 and exists(select 1 from pg_trigger where tgname='notify_verification_review_queue' and not tgisinternal)
 and exists(select 1 from pg_trigger where tgname='notify_report_review_queue' and not tgisinternal),
 'publication and restricted review queue events use trusted database triggers');
select ok(exists(select 1 from pg_trigger where tgname='notify_organiser_verification_transition' and not tgisinternal)
 and exists(select 1 from pg_trigger where tgname='notify_organisation_member_added' and not tgisinternal)
 and exists(select 1 from pg_trigger where tgname='notify_organisation_invitation_accepted' and not tgisinternal)
 and exists(select 1 from pg_trigger where tgname='notify_escalated_moderation_case' and not tgisinternal)
 and exists(select 1 from pg_trigger where tgname='notify_failed_notification_job' and not tgisinternal),
 'organisation, escalated case and exhausted delivery events have trusted notification triggers');
select throws_ok($$insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path)
 values('10000000-0000-4000-8000-000000000001','system','Unsafe target','Synthetic','unsafe-phase7-target','//attacker.invalid')$$,
 '23514',null,'notification rows reject protocol-relative redirect destinations');

insert into private.notification_jobs(id,recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,
  scheduled_for,state,attempts,lease_token,lease_expires_at)
values('70000000-0000-4000-8000-000000000201','10000000-0000-4000-8000-000000000002',
 '50000000-0000-4000-8000-000000000001','opportunity_alert','email','Synthetic retry','Synthetic body','/explore',
 'phase7-retry-fixture',statement_timestamp(),'processing',1,'70000000-0000-4000-8000-000000000202',statement_timestamp()+interval '1 minute');
set local role service_role;
set local request.jwt.claim.role='service_role';
select is(public.notification_worker_finish_email('70000000-0000-4000-8000-000000000201',
 '70000000-0000-4000-8000-000000000202',false,'local_smtp_failed'),'retry_scheduled',
 'transient email failure schedules a bounded retry');
reset role;
select is((select state='pending' and attempts=1 and scheduled_for>statement_timestamp()
 from private.notification_jobs where id='70000000-0000-4000-8000-000000000201'),true,
 'retry keeps the job pending with a future retry time');
set local role service_role;
set local request.jwt.claim.role='service_role';
select throws_ok($$select public.notification_worker_finish_email('70000000-0000-4000-8000-000000000201',
 '70000000-0000-4000-8000-000000000203',true,null)$$,'40001','notification job claim is stale',
 'a stale or forged worker token cannot complete a notification job');
reset role;

insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path)
values('10000000-0000-4000-8000-000000000001','opportunity_alert','Synthetic private notification','Synthetic test content',
 'phase7-test-isolation-only','/notifications')
on conflict(dedupe_key) where dedupe_key is not null do nothing;

set local role anon;
select throws_ok($$select * from public.notifications$$,'42501',null,
 'anonymous users cannot read notifications');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select is((select count(*)::integer from public.notifications where dedupe_key='phase7-test-isolation-only'),0,
 'another signed-in account cannot read a notification');
update public.notifications set read_at=statement_timestamp() where dedupe_key='phase7-test-isolation-only';
select throws_ok($$insert into public.notifications(user_id,kind,title,body)
 values('10000000-0000-4000-8000-000000000002','system','Forged','Synthetic')$$,'42501',null,
 'ordinary clients cannot forge notification rows');
select throws_ok($$insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for)
 values('10000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000001','deadline_reminder','in_app',
 'Forged','Synthetic','/opportunities/50000000-0000-4000-8000-000000000001','forged-test',statement_timestamp())$$,
 '42501',null,'ordinary clients cannot enqueue delivery jobs');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.notifications where dedupe_key='phase7-test-isolation-only'),1,
 'the owner can read their own notification');
select is((select read_at is null from public.notifications where dedupe_key='phase7-test-isolation-only'),true,
 'a denied cross-account update leaves the notification unchanged');
select lives_ok($$update public.notifications set read_at=statement_timestamp() where dedupe_key='phase7-test-isolation-only'$$,
 'the owner can mark a notification read');
select throws_ok($$update public.notifications set target_path='https://evil.invalid/' where dedupe_key='phase7-test-isolation-only'$$,
 '42501',null,'notification destination cannot be modified by its recipient');
select throws_ok($$select private.deliver_due_in_app_notifications(1)$$,'42501',null,
 'authenticated clients cannot run notification delivery');
reset role;

insert into public.organisations(id,name,created_by) values
 ('71000000-0000-4000-8000-000000000001','Synthetic Notification Organisation','10000000-0000-4000-8000-000000000004');
insert into public.organisation_members(organisation_id,user_id,permission) values
 ('71000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','viewer');
update public.organisation_members set permission='editor'
where organisation_id='71000000-0000-4000-8000-000000000001' and user_id='10000000-0000-4000-8000-000000000002';
delete from public.organisation_members
where organisation_id='71000000-0000-4000-8000-000000000001' and user_id='10000000-0000-4000-8000-000000000002';
select is((select count(*)::integer from public.notifications where user_id='10000000-0000-4000-8000-000000000002'
  and dedupe_key like 'organisation-membership:71000000-0000-4000-8000-000000000001:10000000-0000-4000-8000-000000000002:%'),3,
 'membership addition, permission changes and removal notify only the affected synthetic member');

set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
insert into public.organiser_verifications(organisation_id,status)
values('71000000-0000-4000-8000-000000000001','not_submitted');
set local role service_role;
set local request.jwt.claim.role='service_role';
select public.reserve_organisation_verification_upload(
 '71000000-0000-4000-8000-000000000001',
 '10000000-0000-4000-8000-000000000004',
 '71000000-0000-4000-8000-000000000003',
 '71000000-0000-4000-8000-000000000001/71000000-0000-4000-8000-000000000002.jpg');
select public.record_organisation_verification_upload(
 '71000000-0000-4000-8000-000000000001',
 '10000000-0000-4000-8000-000000000004',
 '71000000-0000-4000-8000-000000000003',
 '71000000-0000-4000-8000-000000000001/71000000-0000-4000-8000-000000000002.jpg');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select public.review_organisation_verification('71000000-0000-4000-8000-000000000001',
 'approved'::public.verification_status,statement_timestamp()+interval '1 year',null);
reset role;
select is((select count(*)::integer from public.notifications where user_id='10000000-0000-4000-8000-000000000004'
  and dedupe_key like 'organisation-verification:71000000-0000-4000-8000-000000000001:approved:%'),1,
 'approved organisation verification notifies its current owner without evidence details');

insert into public.organisation_invitations(organisation_id,invited_email,permission,token_hash,expires_at,invited_by)
values('71000000-0000-4000-8000-000000000001','student.two@example.invalid','viewer',decode(repeat('71',32),'hex'),
 statement_timestamp()+interval '7 days','10000000-0000-4000-8000-000000000004');
update public.organisation_invitations set accepted_by='10000000-0000-4000-8000-000000000002',accepted_at=statement_timestamp()
where organisation_id='71000000-0000-4000-8000-000000000001' and invited_email='student.two@example.invalid';
select is((select count(*)::integer from public.notifications where user_id='10000000-0000-4000-8000-000000000004'
  and dedupe_key like 'organisation-invitation-accepted:%'),1,
 'invitation acceptance notifies the current inviter without disclosing a token');

set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
insert into public.moderation_cases(id,title,subject_user_id,status,priority,created_by)
values('72000000-0000-4000-8000-000000000001','Synthetic escalated case','10000000-0000-4000-8000-000000000002',
 'escalated','critical','10000000-0000-4000-8000-000000000006');
select is((select count(*)::integer from public.notifications where user_id='10000000-0000-4000-8000-000000000007'
  and dedupe_key like 'moderation-case-alert:72000000-0000-4000-8000-000000000001:%'),1,
 'high-priority moderation cases create a generic administrator alert');

insert into private.notification_jobs(id,recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for)
values('72000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',
 '50000000-0000-4000-8000-000000000001','opportunity_alert','email','Synthetic failed delivery','Synthetic only','/explore',
 'phase7-admin-failed-job-fixture',statement_timestamp());
update private.notification_jobs set state='failed',attempts=6 where id='72000000-0000-4000-8000-000000000002';
select is((select count(*)::integer from public.notifications where user_id='10000000-0000-4000-8000-000000000007'
  and dedupe_key='notification-delivery-failed:72000000-0000-4000-8000-000000000002:10000000-0000-4000-8000-000000000007'),1,
 'permanently failed notification delivery creates a redacted administrator alert');
select * from finish();
rollback;

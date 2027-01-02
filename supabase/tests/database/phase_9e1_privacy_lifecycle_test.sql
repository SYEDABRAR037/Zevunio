begin;
select plan(95);

select ok((select relrowsecurity from pg_class where oid='private.personal_data_export_requests'::regclass),
  'export request persistence has RLS enabled');
select ok((select relrowsecurity from pg_class where oid='private.personal_export_rate_windows'::regclass)
  and (select relrowsecurity from pg_class where oid='private.personal_export_rate_reservations'::regclass),
  'export quota records are private and RLS protected');
select ok((select relrowsecurity from pg_class where oid='private.privacy_lifecycle_events'::regclass),
  'privacy lifecycle audit rows have RLS enabled');
select ok((select relrowsecurity from pg_class where oid='private.account_erasure_jobs'::regclass)
  and (select relrowsecurity from pg_class where oid='private.account_erasure_job_steps'::regclass),
  'erasure jobs and checkpoints have RLS enabled');
select ok((select relrowsecurity from pg_class where oid='private.account_erasure_tombstones'::regclass)
  and (select relrowsecurity from pg_class where oid='private.account_erasure_access_restrictions'::regclass),
  'erasure tombstones and access restrictions have RLS enabled');
select ok(not has_table_privilege('anon','private.personal_data_export_requests','select')
  and not has_table_privilege('authenticated','private.personal_data_export_requests','select')
  and not has_table_privilege('service_role','private.personal_data_export_requests','select'),
  'no API or worker role has direct export-table access');
select ok(not has_table_privilege('anon','private.account_erasure_jobs','select')
  and not has_table_privilege('authenticated','private.account_erasure_jobs','select')
  and not has_table_privilege('service_role','private.account_erasure_jobs','select'),
  'erasure jobs are exposed only through narrow RPCs');
select ok(exists(select 1 from storage.buckets where id='zevunio-personal-exports' and public=false),
  'personal export artifacts use a private bucket');
select ok(has_function_privilege('service_role','public.my_personal_data_export_source_v1(uuid)','execute')
  and not has_function_privilege('authenticated','public.my_personal_data_export_source_v1(uuid)','execute')
  and not has_function_privilege('anon','public.my_personal_data_export_source_v1(uuid)','execute'),
  'export source collection is unavailable to browser API roles');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid='public.my_personal_data_export_source_v1(uuid)'::regprocedure),
  'export source collection is a pinned security definer');
select ok((select pg_get_functiondef('public.my_personal_data_export_source_v1(uuid)'::regprocedure) like '%auth.role()%'
  and pg_get_functiondef('public.my_personal_data_export_source_v1(uuid)'::regprocedure) like '%p_subject_user_id%'),
  'export source is restricted to the server role and an explicit verified subject');
select ok(has_function_privilege('service_role','public.reserve_personal_data_export_rate(uuid,text)','execute')
  and not has_function_privilege('authenticated','public.reserve_personal_data_export_rate(uuid,text)','execute'),
  'persistent export rate reservations are service-only');
select ok(has_function_privilege('service_role','public.begin_personal_data_export_job(uuid,text,timestamptz)','execute')
  and not has_function_privilege('authenticated','public.begin_personal_data_export_job(uuid,text,timestamptz)','execute'),
  'durable export jobs require the server adapter');
select ok(has_function_privilege('service_role','public.consume_personal_data_export_capability(uuid,uuid,text)','execute')
  and not has_function_privilege('authenticated','public.consume_personal_data_export_capability(uuid,uuid,text)','execute'),
  'single-use export consumption is service-only');
select ok((select pg_get_functiondef('public.get_ready_personal_data_export(uuid,uuid,text)'::regprocedure)
  ~ 'subject_user_id[[:space:]]*=[[:space:]]*p_subject_user_id[[:space:]]+and[[:space:]]+(r[.])?state[[:space:]]*=[[:space:]]*''ready'''
  and pg_get_functiondef('public.get_ready_personal_data_export(uuid,uuid,text)'::regprocedure) like '%capability_hash=p_capability_hash%'
  and not has_function_privilege('authenticated','public.get_ready_personal_data_export(uuid,uuid,text)','execute')),
  'export artifact reads require the verified owner and matching one-use capability hash');
select ok((select pg_get_functiondef('public.consume_personal_data_export_capability(uuid,uuid,text)'::regprocedure)
  ~ 'state[[:space:]]*=[[:space:]]*''ready''[[:space:]]+and[[:space:]]+expires_at[[:space:]]*>[[:space:]]*statement_timestamp\(\)[[:space:]]+and[[:space:]]+capability_hash[[:space:]]*=[[:space:]]*p_capability_hash'),
  'export consumption binds request state, trusted expiry and capability hash');
select ok((select pg_get_functiondef('public.claim_expired_personal_data_exports(integer)'::regprocedure) like '%skip locked%'
  and has_function_privilege('service_role','public.claim_expired_personal_data_exports(integer)','execute')
  and not has_function_privilege('authenticated','public.claim_expired_personal_data_exports(integer)','execute')),
  'export cleanup uses a bounded service-only concurrent claim');
select ok(has_function_privilege('authenticated','public.admin_schedule_account_erasure(uuid,text)','execute')
  and not has_function_privilege('anon','public.admin_schedule_account_erasure(uuid,text)','execute')
  and not has_function_privilege('service_role','public.admin_schedule_account_erasure(uuid,text)','execute'),
  'erasure scheduling is an authenticated administrator RPC, not a worker bypass');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid='public.admin_schedule_account_erasure(uuid,text)'::regprocedure),
  'erasure scheduling is a pinned security definer');
select ok((select pg_get_functiondef('public.admin_schedule_account_erasure(uuid,text)'::regprocedure) like '%private.require_recent_privacy_authentication()%'
  and pg_get_functiondef('public.admin_schedule_account_erasure(uuid,text)'::regprocedure) ~ 'request_type[[:space:]]*=[[:space:]]*''account_deletion'''
  and pg_get_functiondef('public.admin_schedule_account_erasure(uuid,text)'::regprocedure) ~ 'v_request.subject_user_id[[:space:]]*=[[:space:]]*v_actor'),
  'erasure scheduling requires recent authentication, deletion intent and reviewer separation');
select ok((select pg_get_constraintdef(oid) like '%7 days%' from pg_constraint where conrelid='private.account_erasure_jobs'::regclass and conname='account_erasure_jobs_check'),
  'the seven-day cancellation period is an enforced proposal in the synthetic schema');
select ok(exists(select 1 from information_schema.columns where table_schema='private' and table_name='account_privacy_requests' and column_name='owner_reauthenticated_at'),
  'request-time reauthentication evidence is stored separately from account credentials');
select ok(exists(select 1 from pg_indexes where schemaname='private' and indexname='account_privacy_requests_one_active_per_kind'
  and indexdef like '%scheduled%' and indexdef like '%retryable%'),
  'one active deletion request remains enforced through scheduled and retryable states');
select ok(has_function_privilege('service_role','public.claim_account_erasure_request(uuid)','execute')
  and not has_function_privilege('authenticated','public.claim_account_erasure_request(uuid)','execute'),
  'erasure worker claims are service-only');
select ok(has_function_privilege('service_role','public.checkpoint_account_erasure_step(uuid,uuid,text,text,text)','execute')
  and not has_function_privilege('authenticated','public.checkpoint_account_erasure_step(uuid,uuid,text,text,text)','execute'),
  'durable erasure checkpoints are service-only');
select ok(has_function_privilege('service_role','public.finish_account_erasure_job(uuid,uuid,boolean,text)','execute')
  and not has_function_privilege('authenticated','public.finish_account_erasure_job(uuid,uuid,boolean,text)','execute'),
  'erasure completion cannot be requested by a client');
select ok(has_function_privilege('service_role','public.list_account_erasure_storage_objects(uuid)','execute')
  and not has_function_privilege('authenticated','public.list_account_erasure_storage_objects(uuid)','execute')
  and not has_function_privilege('anon','public.list_account_erasure_storage_objects(uuid)','execute'),
  'erasure Storage inventory is a subject-scoped service-only RPC');
select ok(pg_get_functiondef('public.list_account_erasure_storage_objects(uuid)'::regprocedure)
  like '%private.document_quarantine_jobs%' and pg_get_functiondef('public.list_account_erasure_storage_objects(uuid)'::regprocedure)
  like '%zevunio-document-quarantine%' and pg_get_functiondef('public.list_account_erasure_storage_objects(uuid)'::regprocedure)
  like '%document_kind%student%',
  'erasure inventory includes only the subject student’s still-quarantined evidence');
select ok((select pg_get_functiondef('public.finish_account_erasure_job(uuid,uuid,boolean,text)'::regprocedure)
  ~ 'state[[:space:]]*<>[[:space:]]*''completed'''),
  'the erasure worker cannot complete until every checkpoint is complete');
select ok(has_function_privilege('authenticated','public.my_active_restrictions()','execute')
  and (select pg_get_functiondef('public.my_active_restrictions()'::regprocedure) like '%account_erasure_access_restrictions%'),
  'processing erasure restrictions are visible through the existing access gate');
select ok((select pg_get_functiondef('private.user_has_active_restriction(uuid,text)'::regprocedure) like '%account_erasure_access_restrictions%'),
  'existing authorization helpers enforce erasure account-access restrictions');
select ok((select pg_get_functiondef('public.cancel_account_privacy_request(uuid)'::regprocedure) like '%state=''scheduled''%'
  and pg_get_functiondef('public.cancel_account_privacy_request(uuid)'::regprocedure) not like '%processing%'),
  'owners can cancel scheduled requests before processing but cannot cancel active deletion');
select ok(not exists(select 1 from pg_constraint where conrelid='private.account_erasure_tombstones'::regclass and contype='f'),
  'restoration tombstones are not lost by Auth-user cascade deletion');
select ok(not exists(select 1 from pg_constraint c where c.conrelid='private.account_erasure_jobs'::regclass
  and c.contype='f' and pg_get_constraintdef(c.oid) like '%subject_user_id%'),
  'completed erasure checkpoints can outlive removal of the Auth subject');

-- Runtime lifecycle coverage uses only the canonical seeded synthetic student
-- and administrator identities. The enclosing transaction is rolled back.
create temporary table phase9e1_test_requests(kind text primary key,id uuid not null);
create temporary table phase9e1_test_schedules(kind text primary key,result jsonb not null);
-- A refused early claim intentionally returns SQL NULL; the fixture must retain it.
create temporary table phase9e1_test_claims(kind text primary key,result jsonb);
grant select,insert,update on phase9e1_test_requests,phase9e1_test_schedules,phase9e1_test_claims to authenticated,service_role;

set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000001','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
insert into phase9e1_test_requests values('cancel',public.create_account_privacy_request('account_deletion','DELETE MY ACCOUNT'));
select ok((select id is not null from phase9e1_test_requests where kind='cancel'),
  'synthetic owner can create a deletion request with recent authentication');
reset role;

set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000007','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
select is(public.admin_review_account_privacy_request((select id from phase9e1_test_requests where kind='cancel'),'under_review',null),true,
  'separate synthetic administrator can move a deletion request into review');
insert into phase9e1_test_schedules values('cancel',public.admin_schedule_account_erasure((select id from phase9e1_test_requests where kind='cancel'),'synthetic-proposal-v1'));
select is((select (result->>'created')::boolean from phase9e1_test_schedules where kind='cancel'),true,
  'administrator can durably schedule the synthetic request after recent reauthentication');
reset role;
select ok((select j.eligible_after>=r.created_at+interval '7 days'
  from private.account_erasure_jobs j join private.account_privacy_requests r on r.id=j.request_id
  where j.request_id=(select id from phase9e1_test_requests where kind='cancel')),
  'scheduled synthetic erasure enforces the proposed seven-day cancellation interval');
select is((select count(*)::integer from private.account_erasure_job_steps where request_id=(select id from phase9e1_test_requests where kind='cancel')),
  12,'scheduled erasure persists every ordered execution checkpoint');
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000007','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
insert into phase9e1_test_schedules values('duplicate',public.admin_schedule_account_erasure((select id from phase9e1_test_requests where kind='cancel'),'synthetic-proposal-v1'));
select is((select (result->>'created')::boolean from phase9e1_test_schedules where kind='duplicate'),false,
  'a repeated administrator scheduling request returns the existing erasure job');
reset role;
set local role service_role;
set local request.jwt.claim.role='service_role';
insert into phase9e1_test_claims values('early',public.claim_account_erasure_request((select id from phase9e1_test_requests where kind='cancel')));
select ok(exists(select 1 from phase9e1_test_claims where kind='early' and result is null),
  'the erasure worker cannot claim work before the cancellation interval ends');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000001','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
select is(public.cancel_account_privacy_request((select id from phase9e1_test_requests where kind='cancel')),true,
  'the synthetic request owner can cancel an erasure before the worker starts');
reset role;
select ok(not exists(select 1 from private.account_erasure_access_restrictions where request_id=(select id from phase9e1_test_requests where kind='cancel'))
  and (select state='cancelled' from private.account_erasure_jobs where request_id=(select id from phase9e1_test_requests where kind='cancel')),
  'cancellation leaves the synthetic account unrestricted and the job cancelled');

set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000001','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
insert into phase9e1_test_requests values('claim',public.create_account_privacy_request('account_deletion','DELETE MY ACCOUNT'));
select ok((select id is not null from phase9e1_test_requests where kind='claim'),
  'a second synthetic deletion request can be created after cancellation');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000007','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
select is(public.admin_review_account_privacy_request((select id from phase9e1_test_requests where kind='claim'),'under_review',null),true,
  'separate administrator review is required for a later synthetic request');
insert into phase9e1_test_schedules values('claim',public.admin_schedule_account_erasure((select id from phase9e1_test_requests where kind='claim'),'synthetic-proposal-v1'));
select is((select (result->>'created')::boolean from phase9e1_test_schedules where kind='claim'),true,
  'the later synthetic request receives its own durable job');
reset role;
-- Age only the rollback-only synthetic fixture while preserving the enforced delay.
update private.account_erasure_jobs set requested_at=statement_timestamp()-interval '7 days 1 second',
  eligible_after=statement_timestamp()-interval '1 second'
  where request_id=(select id from phase9e1_test_requests where kind='claim');
set local role service_role;
set local request.jwt.claim.role='service_role';
insert into phase9e1_test_claims values('claimed',public.claim_account_erasure_request((select id from phase9e1_test_requests where kind='claim')));
select ok((select result is not null from phase9e1_test_claims where kind='claimed'),
  'a due synthetic erasure job obtains one durable worker lease');
select is(public.checkpoint_account_erasure_step((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,'missing-step','completed',null),false,
  'a worker cannot report success for a nonexistent durable checkpoint');
select is(public.checkpoint_account_erasure_step((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,'mark_processing_and_block_access','completed',null),false,
  'the worker cannot skip earlier erasure checkpoints');
select is(public.checkpoint_account_erasure_step((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,'verify_recent_auth_and_ownership','running',null),true,
  'the first erasure checkpoint can start under its active lease');
select is(public.checkpoint_account_erasure_step((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,'verify_recent_auth_and_ownership','completed',null),true,
  'the first erasure checkpoint can complete after running');
select is(public.checkpoint_account_erasure_step((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,'verify_recent_auth_and_ownership','retryable','step_failed'),false,
  'a completed erasure checkpoint cannot be regressed');
select is(public.checkpoint_account_erasure_step((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,'cancel_before_irreversible_work','running',null),true,
  'the next checkpoint can start after its predecessor completes');
select is(public.checkpoint_account_erasure_step((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,'cancel_before_irreversible_work','completed',null),true,
  'the next checkpoint can complete under the same lease');
select ok(public.checkpoint_account_erasure_step((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,'mark_processing_and_block_access','running',null)
  and public.checkpoint_account_erasure_step((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,'mark_processing_and_block_access','completed',null),
  'access restriction checkpoint completes only after predecessors and restriction exist');
reset role;
select ok(exists(select 1 from private.account_erasure_access_restrictions where request_id=(select id from phase9e1_test_requests where kind='claim')),
  'claiming an erasure job persists its account-access restriction');
select ok(private.user_has_active_restriction('10000000-0000-4000-8000-000000000001','account_access'),
  'the claimed synthetic account remains access-restricted while erasure processing is active');
-- Prepare only rollback-local checkpoint metadata to exercise the terminal RPC
-- guard without performing any deletion, Auth, Storage, or ledger operation.
update private.account_erasure_job_steps set
  state=case when step_code='create_backup_erasure_tombstone' then 'pending' else 'completed' end,
  completed_at=case when step_code='create_backup_erasure_tombstone' then null else statement_timestamp() end,
  updated_at=statement_timestamp()
  where request_id=(select id from phase9e1_test_requests where kind='claim');
set local role service_role;
set local request.jwt.claim.role='service_role';
select is(public.finish_account_erasure_job((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,true,null),false,
  'the erasure worker cannot finish a successful job before recording its tombstone');
select is(public.add_account_erasure_tombstone((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,repeat('a',64)),false,
  'the service worker cannot persist a tombstone before its checkpoint starts');
select is(public.checkpoint_account_erasure_step((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,'create_backup_erasure_tombstone','running',null),true,
  'the tombstone checkpoint can start before its tombstone is created');
select is(public.checkpoint_account_erasure_step((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,'create_backup_erasure_tombstone','completed',null),false,
  'the tombstone checkpoint cannot complete before the tombstone is created');
select is(public.add_account_erasure_tombstone((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,repeat('a',64)),true,
  'the service worker can persist a synthetic tombstone under its current lease');
select is(public.add_account_erasure_tombstone((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,repeat('a',64)),true,
  'replaying the same tombstone write is idempotent');
select is(public.add_account_erasure_tombstone((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,repeat('b',64)),false,
  'a retry cannot replace a request tombstone with a different subject digest');
select is(public.checkpoint_account_erasure_step((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,'create_backup_erasure_tombstone','completed',null),true,
  'the tombstone checkpoint completes after the matching tombstone is persisted');
select is(public.finish_account_erasure_job((select id from phase9e1_test_requests where kind='claim'),
  ((select result->>'lease_token' from phase9e1_test_claims where kind='claimed'))::uuid,true,null),true,
  'a synthetic job can finish after all checkpoints and its tombstone are present');
reset role;


select ok((select relrowsecurity from pg_class where oid='private.document_quarantine_jobs'::regclass),
  'document quarantine metadata has RLS enabled');
select ok(not has_table_privilege('anon','private.document_quarantine_jobs','select')
  and not has_table_privilege('authenticated','private.document_quarantine_jobs','select')
  and not has_table_privilege('service_role','private.document_quarantine_jobs','select'),
  'document quarantine metadata is available only through narrow server RPCs');
select ok(exists(select 1 from storage.buckets where id='zevunio-document-quarantine' and public=false
  and file_size_limit=5242880 and allowed_mime_types=array['image/jpeg']::text[]),
  'quarantine Storage is private and restricted to sanitized JPEG objects');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
  where oid='public.begin_document_quarantine(uuid,text,text,text)'::regprocedure),
  'quarantine creation is a pinned security-definer routine');
select ok(has_function_privilege('service_role','public.begin_document_quarantine(uuid,text,text,text)','execute')
  and not has_function_privilege('authenticated','public.begin_document_quarantine(uuid,text,text,text)','execute')
  and not has_function_privilege('anon','public.begin_document_quarantine(uuid,text,text,text)','execute'),
  'quarantine creation is service-only');
select ok(has_function_privilege('service_role','public.advance_document_quarantine(uuid,text)','execute')
  and not has_function_privilege('authenticated','public.advance_document_quarantine(uuid,text)','execute'),
  'quarantine state changes are service-only');
select ok(has_function_privilege('service_role','public.claim_document_quarantine_cleanup(integer)','execute')
  and not has_function_privilege('authenticated','public.claim_document_quarantine_cleanup(integer)','execute'),
  'quarantine cleanup claims are service-only');
select ok(has_function_privilege('service_role','public.finish_document_quarantine_cleanup(uuid,uuid,boolean)','execute')
  and not has_function_privilege('authenticated','public.finish_document_quarantine_cleanup(uuid,uuid,boolean)','execute'),
  'quarantine cleanup completion is service-only');
select ok((select pg_get_functiondef('public.claim_document_quarantine_cleanup(integer)'::regprocedure) like '%skip locked%'
  and pg_get_functiondef('public.claim_document_quarantine_cleanup(integer)'::regprocedure) like '%cleanup_lease_until%'),
  'quarantine cleanup uses bounded concurrent claims and expiring leases');
select ok((select pg_get_functiondef('public.finish_document_quarantine_cleanup(uuid,uuid,boolean)'::regprocedure)
  like '%cleanup_lease_token=p_claim_token%' and pg_get_functiondef('public.finish_document_quarantine_cleanup(uuid,uuid,boolean)'::regprocedure) like '%retryable%'),
  'quarantine cleanup completion is token-bound and failures remain retryable');

set local role service_role;
set local request.jwt.claim.role='service_role';
select is(public.begin_document_quarantine('90000000-0000-4000-8000-000000000001',repeat('a',64),'student',
  'pending/90000000-0000-4000-8000-000000000001.jpg'),true,'service worker can record a synthetic quarantine object');
select is(public.begin_document_quarantine('90000000-0000-4000-8000-000000000001',repeat('a',64),'student',
  'pending/90000000-0000-4000-8000-000000000001.jpg'),false,'duplicate quarantine item creation does not replace existing metadata');
select is(public.advance_document_quarantine('90000000-0000-4000-8000-000000000001','scanning'),false,
  'quarantine cannot skip the stored-object confirmation state');
select is(public.advance_document_quarantine('90000000-0000-4000-8000-000000000001','quarantined'),true,
  'quarantine advances after its private object is stored');
select is(public.advance_document_quarantine('90000000-0000-4000-8000-000000000001','scanning'),true,
  'a stored quarantine object can enter scanning');
select is(public.advance_document_quarantine('90000000-0000-4000-8000-000000000001','promoted'),true,
  'a clean quarantine object can be marked promoted');
select is(public.advance_document_quarantine('90000000-0000-4000-8000-000000000001','promoted'),true,
  'repeating the final quarantine state is idempotent');
create temporary table phase9e1_quarantine_claims(item_id uuid,object_path text,claim_token uuid) on commit drop;
insert into phase9e1_quarantine_claims select * from public.claim_document_quarantine_cleanup(10);
select is((select count(*)::integer from phase9e1_quarantine_claims),1,'promoted quarantine object is claimed once for cleanup');
select is((select count(*)::integer from public.claim_document_quarantine_cleanup(10)),0,'concurrent cleanup cannot claim the live quarantine lease twice');
select is(public.finish_document_quarantine_cleanup('90000000-0000-4000-8000-000000000001',
  '90000000-0000-4000-8000-000000000099',true),false,'cleanup rejects a stale or forged lease token');
select is(public.finish_document_quarantine_cleanup((select item_id from phase9e1_quarantine_claims limit 1),
  (select claim_token from phase9e1_quarantine_claims limit 1),true),true,'cleanup completes only under the current lease');
select is((select count(*)::integer from public.claim_document_quarantine_cleanup(10)),0,'completed quarantine cleanup is not claimed again');
select is(public.begin_document_quarantine('90000000-0000-4000-8000-000000000002',repeat('b',64),'organisation',
  'pending/90000000-0000-4000-8000-000000000002.jpg'),true,'organisation quarantine metadata can be recorded without storing organisation identity');
select is(public.advance_document_quarantine('90000000-0000-4000-8000-000000000002','quarantined'),true,
  'organisation object storage can be recorded');
select is(public.advance_document_quarantine('90000000-0000-4000-8000-000000000002','scanning'),true,
  'organisation evidence enters scanning after storage');
select is(public.advance_document_quarantine('90000000-0000-4000-8000-000000000002','rejected'),true,
  'scanner rejection creates cleanup-eligible quarantine state');
create temporary table phase9e1_quarantine_retry(item_id uuid,object_path text,claim_token uuid) on commit drop;
insert into phase9e1_quarantine_retry select * from public.claim_document_quarantine_cleanup(10);
select is((select count(*)::integer from phase9e1_quarantine_retry),1,'rejected synthetic evidence is claimed for cleanup');
select is(public.finish_document_quarantine_cleanup((select item_id from phase9e1_quarantine_retry limit 1),
  (select claim_token from phase9e1_quarantine_retry limit 1),false),true,'failed Storage deletion records a retryable cleanup');
select is((select count(*)::integer from public.claim_document_quarantine_cleanup(10)),0,
  'failed quarantine cleanup respects retry backoff instead of hot-looping');
reset role;

select * from finish();
rollback;

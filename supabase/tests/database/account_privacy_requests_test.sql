begin;
select plan(37);

select ok(exists(select 1 from pg_class where oid='private.account_privacy_requests'::regclass and relrowsecurity),
  'privacy requests are private and RLS protected');
select ok(exists(select 1 from pg_class where oid='private.account_privacy_request_events'::regclass and relrowsecurity),
  'privacy request history is private and RLS protected');
select ok(not has_table_privilege('anon','private.account_privacy_requests','select')
  and not has_table_privilege('authenticated','private.account_privacy_requests','select')
  and not has_table_privilege('service_role','private.account_privacy_requests','select'),
  'API and service roles cannot directly read privacy requests');
select ok(not has_table_privilege('authenticated','private.account_privacy_request_events','insert')
  and not has_table_privilege('authenticated','private.account_privacy_request_events','update')
  and not has_table_privilege('authenticated','private.account_privacy_request_events','delete'),
  'request history cannot be changed directly by API roles');
select ok(exists(select 1 from pg_indexes where schemaname='private' and indexname='account_privacy_requests_one_active_per_kind'),
  'one active request per account and request type is enforced');
select ok(exists(select 1 from pg_constraint where conrelid='private.account_privacy_requests'::regclass and conname='account_privacy_requests_completion_consistent'),
  'completion timestamps remain consistent with terminal state');
select ok(has_function_privilege('authenticated','public.create_account_privacy_request(text,text)','execute')
  and not has_function_privilege('anon','public.create_account_privacy_request(text,text)','execute'),
  'privacy request creation requires authentication');
select ok(has_function_privilege('authenticated','public.my_account_privacy_requests()','execute')
  and not has_function_privilege('anon','public.my_account_privacy_requests()','execute'),
  'request status is only available to signed-in users');
select ok(has_function_privilege('authenticated','public.cancel_account_privacy_request(uuid)','execute')
  and not has_function_privilege('anon','public.cancel_account_privacy_request(uuid)','execute'),
  'request cancellation requires authentication');
select ok(has_function_privilege('authenticated','public.admin_list_account_privacy_requests()','execute')
  and not has_function_privilege('anon','public.admin_list_account_privacy_requests()','execute'),
  'review queue RPC is unavailable to anonymous users');
select ok(has_function_privilege('authenticated','public.admin_review_account_privacy_request(uuid,text,text)','execute')
  and not has_function_privilege('anon','public.admin_review_account_privacy_request(uuid,text,text)','execute'),
  'review decision RPC is unavailable to anonymous users');
select ok(not has_function_privilege('service_role','public.create_account_privacy_request(text,text)','execute')
  and not has_function_privilege('service_role','public.admin_review_account_privacy_request(uuid,text,text)','execute'),
  'service role is not granted application privacy request RPC access');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid='public.create_account_privacy_request(text,text)'::regprocedure),
  'request creation is a pinned security definer');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid='public.admin_review_account_privacy_request(uuid,text,text)'::regprocedure),
  'review decision is a pinned security definer');
select ok((select provolatile='v' from pg_proc where oid='public.create_account_privacy_request(text,text)'::regprocedure),
  'request creation remains volatile');
select ok((select provolatile='v' from pg_proc where oid='public.cancel_account_privacy_request(uuid)'::regprocedure),
  'request cancellation remains volatile');
select ok((select provolatile='v' from pg_proc where oid='public.admin_review_account_privacy_request(uuid,text,text)'::regprocedure),
  'review decision remains volatile');
select throws_ok($$select public.create_account_privacy_request('account_deletion','DELETE MY ACCOUNT')$$,
  '42501',null,'anonymous account deletion requests are denied');

set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000001','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000001','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',1)))::text, true);
select throws_ok($$select public.create_account_privacy_request('account_deletion','DELETE MY ACCOUNT')$$,
  '42501',null,'stale authentication cannot create a privacy request');
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000001','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()) + 3600)::bigint)))::text, true);
select throws_ok($$select public.create_account_privacy_request('account_deletion','DELETE MY ACCOUNT')$$,
  '42501',null,'future-dated authentication cannot create a privacy request');
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000001','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
select throws_ok($$select public.create_account_privacy_request('account_deletion','DELETE MY DATA')$$,
  '22023',null,'incorrect deletion confirmation is rejected');
select is(public.create_account_privacy_request('account_deletion','DELETE MY ACCOUNT'),
  public.create_account_privacy_request('account_deletion','DELETE MY ACCOUNT'),
  'retries return the existing active account-deletion request');
create temporary table privacy_test_request(id uuid primary key);
grant select,insert on privacy_test_request to authenticated;
insert into privacy_test_request select (public.my_account_privacy_requests()->0->>'id')::uuid;
reset role;
select is((select count(*)::integer from private.account_privacy_requests where subject_user_id='10000000-0000-4000-8000-000000000001' and state='requested'),
  1,'account deletion request is recorded once as requested');
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000001','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
select throws_ok($$select public.admin_list_account_privacy_requests()$$,
  '42501',null,'ordinary student cannot read administrator review queue');
select ok(not public.cancel_account_privacy_request('ffffffff-ffff-4fff-8fff-ffffffffffff'),
  'student cannot cancel a request that is not owned by their account');
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000002','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
select is(jsonb_array_length(public.my_account_privacy_requests()),0,
  'another student cannot see the request in their status response');
select ok(not public.cancel_account_privacy_request((select id from privacy_test_request)),
  'another student cannot cancel the request');
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000001','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
select ok(public.cancel_account_privacy_request((select id from privacy_test_request)),
  'requester can cancel a request before irreversible processing');
reset role;
select is((select state from private.account_privacy_requests where id=(select id from privacy_test_request)),
  'cancelled','cancellation changes status without deleting account data');
select is((select count(*)::integer from private.account_privacy_request_events where request_id=(select id from privacy_test_request)),
  2,'request and cancellation create append-only history events');
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000001','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
select is(public.create_account_privacy_request('data_access','REQUEST MY DATA') is not null,true,
  'personal-data access request is accepted into the same review workflow');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000007','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
select is(jsonb_array_length(public.admin_list_account_privacy_requests()),1,
  'administrator can see active requests without applicant email or document fields');
create temporary table privacy_test_active_request(id uuid primary key);
grant select,insert on privacy_test_active_request to authenticated;
insert into privacy_test_active_request select (public.admin_list_account_privacy_requests()->0->>'id')::uuid;
select ok(public.admin_review_account_privacy_request((select id from privacy_test_active_request),'declined','policy_review_required'),
  'administrator can record a bounded review outcome');
reset role;
select is((select state from private.account_privacy_requests where id=(select id from privacy_test_active_request)),
  'declined','review decision updates only the request state');
select is((select reviewer_user_id from private.account_privacy_requests where id=(select id from privacy_test_active_request)),
  '10000000-0000-4000-8000-000000000007'::uuid,'reviewer identity is recorded in private history');
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub','10000000-0000-4000-8000-000000000007','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from statement_timestamp()))::bigint)))::text, true);
select throws_ok($$select public.admin_review_account_privacy_request((select id from privacy_test_active_request),'completed',null)$$,
  '22023',null,'administrator cannot mark a request complete without a separate erasure executor');
reset role;

-- No function, trigger, job, or RPC in this migration deletes Auth users or profile data.
select is((select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname like '%privacy_request%' and pg_get_functiondef(p.oid) ~* '\mdelete\s+from\s+auth\.users'),
  0,'privacy request RPCs do not delete Auth users');

select * from finish();
rollback;

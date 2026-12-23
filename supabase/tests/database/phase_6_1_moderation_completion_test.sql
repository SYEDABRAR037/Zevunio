begin;
select plan(27);

select ok(
  (select relrowsecurity from pg_class where oid='private.verification_reviewer_assignments'::regclass)
  and not has_table_privilege('authenticated','private.verification_reviewer_assignments','select')
  and not has_table_privilege('authenticated','private.verification_reviewer_assignments','insert'),
  'verification reviewer capability history is private, RLS enabled and inaccessible directly'
);
select is(
  (select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname=any(array['admin_content_reviewers','admin_report_reviewer_options','admin_case_reviewer_options','admin_report_queue','review_opportunity_duplicate','admin_opportunity_duplicate_reviews','current_user_can_review_verifications','admin_verification_reviewer_directory','set_verification_reviewer_capability','admin_appeals_queue']::name[])
    and p.prosecdef and p.proconfig @> array['search_path=""']),
  10,
  'new moderation and verification capability RPCs use SECURITY DEFINER with an empty search path'
);
select ok(
  not has_function_privilege('anon','public.current_user_can_review_verifications()','execute')
  and not has_function_privilege('anon','public.set_verification_reviewer_capability(uuid,boolean)','execute'),
  'anonymous callers cannot check or assign verification reviewer capability'
);

insert into public.user_roles(user_id,role) values
  ('10000000-0000-4000-8000-000000000006','moderator'),
  ('10000000-0000-4000-8000-000000000007','administrator')
on conflict do nothing;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select is(public.current_user_can_review_verifications(),false,
  'content moderator has no identity evidence access until explicitly assigned verification capability');
select throws_ok(
  $$select public.review_student_verification_v2('10000000-0000-4000-8000-000000000002','rejected',null,'details_mismatch',null,false,null)$$,
  '42501','verification reviewer permission required',
  'content moderator cannot invoke the student verification decision RPC'
);
select is((select count(*)::integer from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'),0,
  'content moderator cannot read another student verification record through RLS');
select lives_ok($$select public.admin_report_queue('', 'all','all','all',null,false,null,null,'priority',10,0)$$,
  'content moderator retains the intended bounded report queue capability');
select throws_ok($$select * from public.admin_verification_reviewer_directory()$$,
  '42501','administrator permission required','content moderator cannot manage verification reviewer assignments');
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select is(public.current_user_can_review_verifications(),true,'administrator retains verification review access');
select lives_ok($$select public.set_verification_reviewer_capability('10000000-0000-4000-8000-000000000006',true)$$,
  'administrator can explicitly grant verification capability to an existing moderator');
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select is(public.current_user_can_review_verifications(),true,'explicit capability grants the current verification permission');
select is((select count(*)::integer from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'),1,
  'explicit verification reviewer may read the application needed for review');
select ok(exists(select 1 from public.admin_content_reviewers() where reviewer_id='10000000-0000-4000-8000-000000000006'),
  'verification capability does not remove the existing content moderation role');
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select lives_ok($$select public.set_verification_reviewer_capability('10000000-0000-4000-8000-000000000006',false)$$,
  'administrator can revoke verification capability independently of content moderation role');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select is(public.current_user_can_review_verifications(),false,'revocation immediately removes verification reviewer access');
reset role;

insert into public.reports(reporter_id,opportunity_id,reason_code,description)
-- Keep this fixture's unique key distinct from the shared opportunity report
-- used by security_policies_test.sql, because pg_prove may execute files in
-- parallel transactions.
values('10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','incorrect_information','Phase 6.1 report filter fixture.');

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select is((public.admin_report_queue('Phase 6.1 report filter fixture.','all','all','incorrect_information',null,false,null,null,'newest',1,0)->>'total_count')::integer,1,
  'report queue applies search and reason filters and returns a total independently of page size');
select is(jsonb_array_length(public.admin_report_queue('Phase 6.1 report filter fixture.','all','all','incorrect_information',null,false,null,null,'newest',1,0)->'items'),1,
  'report queue returns a bounded page of matching rows');
select is(public.admin_report_queue('Phase 6.1 report filter fixture.','all','all','fake_opportunity',null,false,null,null,'newest',25,0)->>'total_count','0',
  'report category filters exclude nonmatching rows');
select ok(exists(select 1 from public.admin_report_reviewer_options(
  array(select (item->>'report_id')::uuid from jsonb_array_elements(
    public.admin_report_queue('Phase 6.1 report filter fixture.','all','all','incorrect_information',null,false,null,null,'newest',1,0)->'items'
  ) as queue_item(item))) where reviewer_id='10000000-0000-4000-8000-000000000006'),
  'report reviewer options include active platform reviewers without an organisation conflict');
select throws_ok(
  $$select public.triage_report((select (item->>'report_id')::uuid from jsonb_array_elements(
    public.admin_report_queue('Phase 6.1 report filter fixture.','all','all','incorrect_information',null,false,null,null,'newest',1,0)->'items'
  ) as queue_item(item) limit 1),'under_investigation','high','10000000-0000-4000-8000-000000000002',null,null)$$,
  '42501','assignment must target an active authorised platform reviewer',
  'report assignment rejects ordinary students at the database boundary'
);
select lives_ok(
  $$select public.triage_report((select (item->>'report_id')::uuid from jsonb_array_elements(
    public.admin_report_queue('Phase 6.1 report filter fixture.','all','all','incorrect_information',null,false,null,null,'newest',1,0)->'items'
  ) as queue_item(item) limit 1),'under_investigation','high','10000000-0000-4000-8000-000000000006',null,null)$$,
  'report triage can assign an eligible reviewer through the audited RPC'
);
reset role;
select is((select assigned_to::text from public.reports where description='Phase 6.1 report filter fixture.'),'10000000-0000-4000-8000-000000000006',
  'reviewer assignment is persisted after the RPC succeeds');
select ok(exists(select 1 from public.audit_logs where action='report.triaged'
  and entity_id=(select id from public.reports where description='Phase 6.1 report filter fixture.')
  and metadata->>'assignment_changed'='true'),
  'report assignment changes are recorded in restricted audit metadata');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select public.review_opportunity_duplicate('50000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000007','confirmed_duplicate','50000000-0000-4000-8000-000000000001',null)$$,
  '42501','moderator permission required',
  'ordinary student cannot invoke duplicate adjudication'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select lives_ok(
  $$select public.review_opportunity_duplicate('50000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000007','confirmed_duplicate','50000000-0000-4000-8000-000000000001','Synthetic human-reviewed pair; no automatic merge.')$$,
  'authorised moderator can record a duplicate decision without changing either listing');
select ok(exists(select 1 from public.admin_opportunity_duplicate_reviews('50000000-0000-4000-8000-000000000001')
  where candidate_id='50000000-0000-4000-8000-000000000007' and action='confirmed_duplicate'
    and canonical_opportunity_id='50000000-0000-4000-8000-000000000001'),
  'duplicate decision history retains both records, canonical choice and reviewer rationale');
select is((select count(*)::integer from public.opportunities where id in ('50000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000007')),2,
  'duplicate adjudication preserves both listings');
reset role;

select * from finish();
rollback;

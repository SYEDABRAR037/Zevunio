begin;
select plan(60);

select is(
  (select count(*)::integer from pg_tables where schemaname='public' and tablename=any(array[
    'platform_restrictions','moderation_cases','moderation_case_reports','moderation_case_notes','moderation_decisions','moderation_appeals'
  ]::name[]) and rowsecurity),
  6,
  'all Phase 6 private workflow tables have RLS enabled'
);
select ok(
  not has_table_privilege('authenticated','public.platform_restrictions','select')
  and not has_table_privilege('authenticated','public.moderation_cases','select')
  and not has_table_privilege('authenticated','public.moderation_case_notes','select')
  and not has_table_privilege('authenticated','public.moderation_decisions','select')
  and not has_table_privilege('authenticated','public.moderation_appeals','select'),
  'case notes, restrictions, decisions and appeal records have no direct user table reads'
);
select ok(
  not has_table_privilege('authenticated','public.platform_restrictions','insert')
  and not has_table_privilege('authenticated','public.platform_restrictions','update')
  and not has_table_privilege('authenticated','public.moderation_cases','insert')
  and not has_table_privilege('authenticated','public.moderation_decisions','delete'),
  'ordinary API roles cannot create restrictions/cases or alter decision history directly'
);
select ok(
  has_column_privilege('authenticated','public.reports','description','select')
  and has_column_privilege('authenticated','public.reports','reporter_update','select')
  and not has_column_privilege('authenticated','public.reports','assigned_to','select')
  and not has_column_privilege('authenticated','public.reports','triaged_by','select')
  and not has_column_privilege('authenticated','public.reports','triage_status','select')
  and not has_column_privilege('authenticated','public.reports','reviewer_feedback','select'),
  'reporters can read their safe report fields without private reviewer triage metadata'
);
select is(
  (select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname=any(array['admin_trust_safety_overview','admin_moderation_queue','admin_report_queue','triage_report','create_moderation_case','associate_report_with_case','admin_case_queue','admin_case_detail','update_moderation_case','add_moderation_case_note','apply_platform_restriction','lift_platform_restriction','create_moderation_appeal','admin_appeals_queue','review_moderation_appeal','admin_organisation_directory','admin_subject_restrictions','admin_audit_history','opportunity_duplicate_candidates','opportunity_risk_indicators','set_opportunity_moderation_state']::name[])
   and p.prosecdef and p.proconfig @> array['search_path=""']),
  21,
  'all Phase 6 privileged RPCs are SECURITY DEFINER with an empty search path'
);

-- Give a synthetic student a reviewer role only inside this rolled-back test,
-- then prove their own pending submission cannot be approved by that account.
insert into public.user_roles(user_id,role) values('10000000-0000-4000-8000-000000000001','moderator') on conflict do nothing;
update public.opportunities set status='pending_review',created_by='10000000-0000-4000-8000-000000000001',organisation_id=null,
  source_url='https://source.example.invalid/future-systems',
  banner_path='10000000-0000-4000-8000-000000000001/future-systems.webp'
  where id='50000000-0000-4000-8000-000000000001';
insert into public.opportunity_submissions(opportunity_id,submitter_id)
  values('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select throws_ok(
  $$select public.moderate_opportunity_submission((select id from public.opportunity_submissions where opportunity_id='50000000-0000-4000-8000-000000000001'),true,'Synthetic self-review attempt')$$,
  '42501','reviewers cannot decide on their own submission or organisation listing',
  'a reviewer cannot approve their own student opportunity submission'
);
select is(
  (select status::text from public.opportunity_submissions where opportunity_id='50000000-0000-4000-8000-000000000001'),
  'pending_review',
  'a denied self-review leaves the submission pending'
);
reset role;
-- Restore the fixture's ordinary student role before later tests exercise
-- student-only direct table visibility and restriction behavior.
delete from public.user_roles where user_id='10000000-0000-4000-8000-000000000001' and role='moderator';
select ok(
  not has_function_privilege('anon','public.submit_opportunity_report(uuid,text,text)','execute')
  and not has_function_privilege('anon','public.admin_moderation_queue(text,text,integer,integer)','execute')
  and not has_function_privilege('anon','public.apply_platform_restriction(text,text,text,uuid,uuid,text,timestamp with time zone)','execute'),
  'anonymous clients cannot submit reports or invoke moderation and restriction RPCs'
);
select ok(
  (select reloptions=array['security_invoker=true']::text[] from pg_class where oid='public.discoverable_opportunities'::regclass)
  and pg_get_viewdef('public.discoverable_opportunities'::regclass) ilike '%moderation_state%normal%',
  'discoverable opportunities use invoker security and exclude suspended or withdrawn rows'
);
select ok(
  not has_column_privilege('authenticated','public.opportunities','moderation_state','update')
  and not has_column_privilege('authenticated','public.opportunities','moderation_state_changed_by','update'),
  'client roles cannot edit moderation state or reviewer attribution'
);
select ok(
  exists(select 1 from pg_indexes where schemaname='public' and indexname='opportunities_title_trgm_idx')
  and exists(select 1 from pg_indexes where schemaname='public' and indexname='reports_triage_queue_idx'),
  'bounded duplicate detection and report triage have supporting indexes'
);

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select public.admin_trust_safety_overview()$$,
  '42501', 'moderator permission required',
  'a student cannot query the Trust and Safety dashboard'
);
select throws_ok(
  $$select * from public.admin_moderation_queue('', 'pending', 25, 0)$$,
  '42501', 'moderator permission required',
  'an unverified student cannot query the moderation queue'
);
select throws_ok(
  $$insert into public.reports(reporter_id,opportunity_id,reason_code,description)
    values('10000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000001','other','direct insert attempt')$$,
  '42501', null,
  'students cannot bypass the rate-limited report submission RPC'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is(
  public.submit_opportunity_report(
    (select id from public.opportunities where title='[SYNTHETIC DEMO] Learning Access Scholarship'),
    'other','Synthetic Phase 6 report fixture.'
  )->>'duplicate',
  'false',
  'a verified synthetic student can submit a report through the protected RPC'
);
select is(
  public.submit_opportunity_report(
    (select id from public.opportunities where title='[SYNTHETIC DEMO] Learning Access Scholarship'),
    'other','Synthetic Phase 6 report fixture.'
  )->>'duplicate',
  'true',
  'a retry returns the existing active report instead of creating a duplicate'
);
reset role;
select is(
  (select count(*)::integer from public.reports where reporter_id='10000000-0000-4000-8000-000000000001'
    and opportunity_id=(select id from public.opportunities where title='[SYNTHETIC DEMO] Learning Access Scholarship') and reason_code='other'),
  1,
  'the report retry leaves exactly one persisted report'
);
select is(
  (select moderation_state from public.opportunities where title='[SYNTHETIC DEMO] Learning Access Scholarship'),
  'normal',
  'submitting a report does not hide or suspend its opportunity'
);

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select ok(
  exists(select 1 from public.admin_moderation_queue('', 'pending', 100, 0)
    where work_type='student_submission'),
  'an authorised platform moderator can see student submissions in the unified queue'
);
select lives_ok(
  $$select public.triage_report(
    (select id from public.reports where reporter_id='10000000-0000-4000-8000-000000000001' and reason_code='other' order by created_at desc limit 1),
    'under_investigation','medium',null,'Synthetic public status update.','Synthetic confidential reviewer note.')$$,
  'an authorised moderator can triage a report'
);
select is(
  (select public.admin_report_queue('', 'under_investigation', 'medium', 'all', null, false, null, null, 'priority', 100, 0)
    ->'items'->0->>'reporter_update'),
  'Synthetic public status update.',
  'the report queue returns the explicit reporter update separately from the confidential note'
);
select lives_ok(
  $$select public.triage_report(
    (select id from public.reports where reporter_id='10000000-0000-4000-8000-000000000001' and reason_code='other' order by created_at desc limit 1),
    'resolved','medium',null,'Synthetic public resolution.','Do not disclose this confidential note.')$$,
  'a moderator can resolve a report with separate public and private explanations'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is(
  (select body from public.notifications where user_id='10000000-0000-4000-8000-000000000001'
    and dedupe_key='report-review:'||(select id::text from public.reports where reporter_id='10000000-0000-4000-8000-000000000001' and reason_code='other' order by created_at desc limit 1)||':resolved'),
  'Synthetic public resolution.',
  'reporter notification contains the public response and never the confidential reviewer note'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select lives_ok(
  $$select public.create_moderation_case('Synthetic report investigation','A fictional case for Phase 6 tests.',
    (select id from public.reports where reporter_id='10000000-0000-4000-8000-000000000001' and reason_code='other' order by created_at desc limit 1),
    null,null,null,'medium')$$,
  'an authorised moderator can create a case and associate the report'
);
select ok(
  exists(
    select 1 from public.admin_case_queue('Synthetic report investigation','all',100,0) c
    cross join lateral jsonb_array_elements(public.admin_case_detail(c.case_id)->'reports') report(value)
    where report.value->>'reason_code'='other' and not (report.value ? 'reporter_id')
  ),
  'the moderator case-detail RPC preserves the linked report while withholding reporter identity'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is(
  public.submit_opportunity_report(
    (select id from public.opportunities where title='[SYNTHETIC DEMO] Learning Access Scholarship'),
    'broken_registration_link','A second synthetic report about the same fictional listing.') ->> 'duplicate',
  'false',
  'a distinct report reason remains a separate report for moderator review'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select lives_ok(
  $$select public.associate_report_with_case(
    (select case_id from public.admin_case_queue('Synthetic report investigation','all',100,0) limit 1),
    (select id from public.reports where reporter_id='10000000-0000-4000-8000-000000000001' and reason_code='broken_registration_link' order by created_at desc limit 1))$$,
  'a moderator can associate a second same-listing report with an existing case'
);
select is(
  (select jsonb_array_length(public.admin_case_detail(
    (select case_id from public.admin_case_queue('Synthetic report investigation','all',100,0) limit 1))->'reports')),
  2,
  'related report association preserves both original reports'
);
select lives_ok(
  $$select public.associate_report_with_case(
    (select case_id from public.admin_case_queue('Synthetic report investigation','all',100,0) limit 1),
    (select id from public.reports where reporter_id='10000000-0000-4000-8000-000000000001' and reason_code='broken_registration_link' order by created_at desc limit 1))$$,
  'replaying the same case association is idempotent'
);
select throws_ok(
  $$select public.apply_platform_restriction('student_access','policy_review','Synthetic restriction reason','10000000-0000-4000-8000-000000000001')$$,
  '42501', 'administrator and valid restriction details required',
  'a moderator cannot apply platform account restrictions'
);
select lives_ok(
  $$select public.set_opportunity_moderation_state(
    (select id from public.opportunities where title='[SYNTHETIC DEMO] Learning Access Scholarship'),'suspended','Synthetic QA suspension reason.')$$,
  'a moderator can apply a reasoned reversible suspension to a published opportunity'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is(
  (select count(*)::integer from public.opportunities where title='[SYNTHETIC DEMO] Learning Access Scholarship'),
  0,
  'a suspended opportunity is hidden from direct student REST table reads'
);
reset role;
select is(
  (select status::text from public.opportunities where title='[SYNTHETIC DEMO] Learning Access Scholarship'),
  'published',
  'moderation suspension does not rewrite the event lifecycle status'
);
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select lives_ok(
  $$select public.set_opportunity_moderation_state((select id from public.opportunities where title='[SYNTHETIC DEMO] Learning Access Scholarship'),'normal','Synthetic reviewer restored the listing after a documented review.')$$,
  'a moderator can restore a suspended listing without changing its publication lifecycle'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is(
  (select count(*)::integer from public.discoverable_opportunities where title='[SYNTHETIC DEMO] Learning Access Scholarship'),
  1,
  'the eligible listing returns to discovery after an authorised restoration'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
-- Keep this test transaction in a deterministic sole-administrator state.
-- All changes are rolled back at the end of this pgTAP file.
reset role;
delete from public.user_roles
where role='administrator' and user_id<>'10000000-0000-4000-8000-000000000007';
insert into public.user_roles(user_id,role)
values('10000000-0000-4000-8000-000000000007','administrator'),
      ('10000000-0000-4000-8000-000000000004','organiser')
on conflict do nothing;
select is((select count(*)::integer from public.user_roles where role='administrator'),1,
  'restriction regression fixture contains exactly one administrator');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select lives_ok(
  $$select public.apply_platform_restriction('student_access','policy_review','Synthetic student access restriction','10000000-0000-4000-8000-000000000001')$$,
  'an administrator can apply a scoped, reasoned restriction'
);
select is(
  (select count(*)::integer from public.admin_subject_restrictions('10000000-0000-4000-8000-000000000001',null) where lifted_at is null),
  1,
  'administrator restriction history records the active restriction'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select ok(not private.can_discover_opportunities(),'an active student restriction immediately fails the database discovery gate');
select is((select count(*)::integer from public.my_active_restrictions()),1,'students can inspect their own public restriction reason');
select is((select status::text from public.student_verifications where user_id='10000000-0000-4000-8000-000000000001'),'approved','enforcement does not rewrite student verification history');
select lives_ok(
  $$select public.create_moderation_appeal('Synthetic appeal explaining the account restriction should be reconsidered.',null,(select id from public.my_active_restrictions() limit 1))$$,
  'an affected student can submit an appeal for their own restriction'
);
select throws_ok(
  $$select public.admin_audit_history('',50,0)$$,
  '42501', 'administrator permission required',
  'students cannot access platform audit history'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select lives_ok(
  $$select public.review_moderation_appeal((select appeal_id from public.admin_appeals_queue('all',20,0) limit 1),'overturned','The synthetic appeal was accepted for the fixture.')$$,
  'an administrator can decide an eligible appeal'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select ok(not private.can_discover_opportunities(),'overturning an appeal does not automatically restore access');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select lives_ok(
  $$select public.lift_platform_restriction((select id from public.admin_subject_restrictions('10000000-0000-4000-8000-000000000001',null) where lifted_at is null limit 1),'Synthetic review completed.')$$,
  'an administrator can separately lift the restriction after reconsideration'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select ok(private.can_discover_opportunities(),'discovery access returns only after the independent restriction is lifted');
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select lives_ok(
  $$select public.apply_platform_restriction('account_access','policy_review','Synthetic organiser access restriction','10000000-0000-4000-8000-000000000004')$$,
  'the sole administrator can restrict an ordinary organiser account'
);
reset role;
select is((select count(*)::integer from public.platform_restrictions
  where subject_user_id='10000000-0000-4000-8000-000000000004' and scope='account_access' and lifted_at is null),1,
  'the organiser restriction is persisted once');
select is((select count(*)::integer from public.audit_logs
  where action='trust.restriction_applied' and entity_id='10000000-0000-4000-8000-000000000004'),1,
  'the organiser restriction creates its audit event');
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select public.apply_platform_restriction('account_access','policy_review','Synthetic unauthorised organiser restriction','10000000-0000-4000-8000-000000000004')$$,
  '42501','administrator and valid restriction details required',
  'an ordinary student cannot restrict an organiser account'
);
reset role;
select is((select count(*)::integer from public.platform_restrictions
  where subject_user_id='10000000-0000-4000-8000-000000000004' and scope='account_access' and lifted_at is null),1,
  'a denied restriction request leaves the existing organiser restriction unchanged');

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select throws_ok(
  $$select public.apply_platform_restriction('account_access','policy_review','Synthetic last administrator self-restriction','10000000-0000-4000-8000-000000000007')$$,
  '42501','administrator and valid restriction details required',
  'the sole administrator cannot apply an account restriction to themself'
);
reset role;
select ok(private.has_role('administrator') and not exists(
  select 1 from public.platform_restrictions where subject_user_id='10000000-0000-4000-8000-000000000007'
    and scope='account_access' and lifted_at is null),
  'a denied self-restriction leaves the last administrator active');

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select lives_ok(
  $$select public.apply_platform_restriction('account_access','policy_review','Synthetic full-account restriction for access-gate test.','10000000-0000-4000-8000-000000000001')$$,
  'an administrator can apply a full-account access restriction'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select ok(not private.has_role('student') and not private.has_role('moderator') and not private.can_discover_opportunities(),
  'account access restriction immediately blocks role-backed protected access');
select is((select count(*)::integer from public.my_active_restrictions()),1,
  'an account-restricted user can still read their public restriction reason');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select lives_ok(
  $$select public.lift_platform_restriction((select id from public.admin_subject_restrictions('10000000-0000-4000-8000-000000000001',null) where scope='account_access' and lifted_at is null limit 1),'Synthetic full-account review completed.')$$,
  'an administrator can separately lift a full-account restriction'
);
reset role;

select ok(
  not has_table_privilege('authenticated','public.audit_logs','update')
  and (select count(*)::integer=1 from pg_policies where schemaname='public' and tablename='audit_logs' and policyname='audit_administrator_read'),
  'audit history remains read-only to application roles and uses an administrator-only policy'
);
select ok(
  exists(select 1 from pg_indexes where schemaname='public' and indexname='notifications_dedupe_key_idx'),
  'notification idempotency is backed by a unique deduplication key'
);

select * from finish();
rollback;

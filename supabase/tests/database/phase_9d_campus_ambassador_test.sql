begin;
select plan(59);

select ok((select applications_enabled=false from private.campus_ambassador_feature_flags where singleton),
  'Campus Ambassador applications default to disabled');
select is((select count(*)::integer from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='private' and c.relname=any(array[
    'campus_ambassador_feature_flags','campus_ambassador_programmes','campus_ambassador_cohorts',
    'campus_ambassador_policies','campus_ambassador_cohort_campuses','campus_ambassador_applications',
    'campus_ambassador_application_history','campus_ambassador_memberships']::name[]) and c.relrowsecurity),
  8,'all private Campus Ambassador tables enable RLS');
select ok(not has_table_privilege('anon','private.campus_ambassador_applications','select')
  and not has_table_privilege('authenticated','private.campus_ambassador_applications','select')
  and not has_table_privilege('authenticated','private.campus_ambassador_memberships','update')
  and not has_table_privilege('service_role','private.campus_ambassador_feature_flags','update'),
  'API roles and service role receive no direct application, membership or feature-flag access');
select ok(not has_table_privilege('authenticated','private.campus_ambassador_programmes','select')
  and not has_table_privilege('authenticated','private.campus_ambassador_application_history','select')
  and not has_table_privilege('authenticated','private.campus_ambassador_policies','insert')
  and not has_table_privilege('authenticated','private.campus_ambassador_cohort_campuses','delete'),
  'ordinary clients cannot read internal review history or mutate programme records directly');
select ok(has_function_privilege('anon','public.campus_ambassador_public_programmes()','execute')
  and has_function_privilege('authenticated','public.campus_ambassador_public_programmes()','execute')
  and not has_function_privilege('anon','public.my_campus_ambassador_applications()','execute')
  and has_function_privilege('authenticated','public.my_campus_ambassador_applications()','execute'),
  'only the allowlisted public programme catalogue is anonymous');
select ok(has_function_privilege('authenticated','public.save_campus_ambassador_application_draft(uuid,text,text,text,uuid)','execute')
  and has_function_privilege('authenticated','public.submit_campus_ambassador_application(uuid,uuid,uuid,boolean,boolean)','execute')
  and has_function_privilege('authenticated','public.withdraw_campus_ambassador_application(uuid)','execute')
  and not has_function_privilege('anon','public.save_campus_ambassador_application_draft(uuid,text,text,text,uuid)','execute'),
  'application RPCs require authentication');
select ok(has_function_privilege('authenticated','public.admin_create_campus_ambassador_programme(text,text,text,text)','execute')
  and has_function_privilege('authenticated','public.admin_review_campus_ambassador_application(uuid,text,text,text)','execute')
  and has_function_privilege('authenticated','public.admin_update_campus_ambassador_membership(uuid,text,text,text[],boolean)','execute')
  and not has_function_privilege('anon','public.admin_review_campus_ambassador_application(uuid,text,text,text)','execute'),
  'administrator RPCs are unavailable to anonymous users and recheck database roles');
select is((select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname like '%campus_ambassador%'
    and has_function_privilege('anon',p.oid,'execute') and p.proname <> 'campus_ambassador_public_programmes'),
  0,'no student or administrator Campus Ambassador RPC is executable by anonymous users');
select ok(not has_function_privilege('authenticated','private.campus_ambassador_applications_enabled()','execute')
  and not has_function_privilege('authenticated','private.campus_ambassador_student_eligible(uuid)','execute')
  and not has_function_privilege('authenticated','private.is_active_campus_ambassador(uuid,uuid)','execute'),
  'private eligibility and feature-flag predicates are not client-callable');
select is((select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname like '%campus_ambassador%'
    and p.prosecdef and p.proconfig @> array['search_path=""']),
  (select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like '%campus_ambassador%'),
  'every privileged public RPC pins an empty search path');
select ok(exists(select 1 from pg_trigger where tgname='campus_ambassador_policies_immutable' and not tgisinternal),
  'published terms and conduct policies are immutable');
select ok(exists(select 1 from pg_indexes where indexname='campus_ambassador_applications_applicant_idx')
  and exists(select 1 from pg_indexes where indexname='campus_ambassador_applications_cohort_campus_idx')
  and exists(select 1 from pg_indexes where indexname='campus_ambassador_application_history_idx'),
  'student status, bounded campus review and reviewer history paths are indexed');
select ok(exists(select 1 from pg_indexes where indexname='campus_ambassador_memberships_capacity_idx')
  and exists(select 1 from pg_indexes where indexname='campus_ambassador_memberships_user_idx'),
  'membership capacity and account history paths are indexed');
select ok(exists(select 1 from pg_constraint where conrelid='private.campus_ambassador_applications'::regclass
  and contype='u' and conkey=(select array_agg(attnum::smallint order by attnum) from pg_attribute
    where attrelid='private.campus_ambassador_applications'::regclass and attname=any(array['applicant_user_id','cohort_id']))),
  'one application per student and cohort is enforced by a unique constraint');
select ok(exists(select 1 from pg_constraint where conrelid='private.campus_ambassador_memberships'::regclass and contype='u'),
  'one scoped membership per selected application and cohort is enforced');
select ok((select pg_get_constraintdef(oid) like '%scoped_permissions%' from pg_constraint
  where conrelid='private.campus_ambassador_memberships'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%scoped_permissions%'),
  'membership permission values are constrained to programme-scoped capabilities');
select is((select count(*)::integer from unnest(enum_range(null::public.app_role)) r),
  4,'Campus Ambassador membership does not add a platform role');
select is(public.campus_ambassador_public_programmes(),'[]'::jsonb,
  'public programme RPC discloses no programme while the global feature flag is disabled');

create temporary table phase_9d_test_programme(id uuid primary key);
grant select,insert,update on phase_9d_test_programme to authenticated;
create temporary table phase_9d_test_cohort(id uuid primary key);
create temporary table phase_9d_test_terms(id uuid primary key);
create temporary table phase_9d_test_conduct(id uuid primary key);
create temporary table phase_9d_test_application_one(id uuid primary key);
create temporary table phase_9d_test_application_two(id uuid primary key);
create temporary table phase_9d_test_membership(id uuid primary key);
create temporary table phase_9d_test_campaign(id uuid primary key);
create temporary table phase_9d_test_task(id uuid primary key);
grant select,insert,update on phase_9d_test_cohort,phase_9d_test_terms,phase_9d_test_conduct,
  phase_9d_test_application_one,phase_9d_test_application_two,phase_9d_test_membership,
  phase_9d_test_campaign,phase_9d_test_task to authenticated;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
insert into phase_9d_test_programme(id)
  select public.admin_create_campus_ambassador_programme('synthetic-ambassador-test','Synthetic ambassador programme',
    'Rollback-only fixture for Campus Ambassador programme lifecycle security testing.',
    'Current reviewer-approved student affiliation is required.') as id;
select ok((select id is not null from phase_9d_test_programme),'authorised administrator can create a draft programme');
reset role;
select is((select lifecycle_status from private.campus_ambassador_programmes where id=(select id from phase_9d_test_programme)),
  'draft','new programmes begin in draft state');
set local role authenticated;
select public.admin_set_campus_ambassador_programme_status((select id from phase_9d_test_programme),'scheduled');
reset role;
select is((select lifecycle_status from private.campus_ambassador_programmes where id=(select id from phase_9d_test_programme)),
  'scheduled','administrator can schedule a configured programme while intake remains disabled');
set local role authenticated;
select throws_ok($$select public.admin_set_campus_ambassador_programme_status((select id from phase_9d_test_programme),'open')$$,
  '55000',null,'administrator cannot open applications without separately approved feature enablement and an open cohort');
reset role;
select is((select lifecycle_status from private.campus_ambassador_programmes where id=(select id from phase_9d_test_programme)),
  'scheduled','a rejected activation leaves the programme unchanged');
reset role;

-- A rollback-only lifecycle exercises the trusted, reviewer-approved campus
-- fixtures from supabase/seed.sql. The owner-only flag update never escapes
-- this transaction and is not exposed through an API function.
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
insert into phase_9d_test_cohort(id)
  select public.admin_create_campus_ambassador_cohort((select id from phase_9d_test_programme),
    'Synthetic cohort','Rollback-only capacity and lifecycle checks',statement_timestamp()-interval '1 hour',
    statement_timestamp()+interval '1 day',statement_timestamp()-interval '1 day',statement_timestamp()+interval '30 days',1);
insert into phase_9d_test_terms(id)
  select public.admin_add_campus_ambassador_policy((select id from phase_9d_test_programme),'terms',
    'Synthetic programme terms','Synthetic policy text used only by rollback-only QA assertions.') as id;
insert into phase_9d_test_conduct(id)
  select public.admin_add_campus_ambassador_policy((select id from phase_9d_test_programme),'conduct',
    'Synthetic conduct policy','Synthetic conduct requirements used only by rollback-only QA assertions.') as id;
select public.admin_add_campus_ambassador_campus((select id from phase_9d_test_cohort),
  '20000000-0000-4000-8000-000000000001',1);
select public.admin_add_campus_ambassador_campus((select id from phase_9d_test_cohort),
  '20000000-0000-4000-8000-000000000002',1);
select public.admin_set_campus_ambassador_cohort_status((select id from phase_9d_test_cohort),'scheduled');
reset role;
update private.campus_ambassador_feature_flags set applications_enabled=true where singleton;
select is((select applications_enabled from private.campus_ambassador_feature_flags where singleton),true,
  'the rollback-only database owner can explicitly enable intake for lifecycle tests');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select lives_ok($$select public.admin_set_campus_ambassador_cohort_status((select id from phase_9d_test_cohort),'open')$$,
  'configured cohort can open after owner flag is enabled');
select lives_ok($$select public.admin_set_campus_ambassador_programme_status((select id from phase_9d_test_programme),'open')$$,
  'configured programme can open after cohort readiness');
reset role;
select is(jsonb_array_length(public.campus_ambassador_public_programmes()),1,
  'only the open, capacity-configured programme is publicly listed');

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
insert into phase_9d_test_application_one(id)
  select public.save_campus_ambassador_application_draft((select id from phase_9d_test_cohort),
    'I want to help students discover verified opportunities across my campus and make the programme useful.',
    'I have led student activities and coordinated peers across multiple campus events.',
    'I would share reliable opportunity information through permitted student communities and campus clubs.',null);
select ok(public.submit_campus_ambassador_application((select id from phase_9d_test_application_one),
  (select id from phase_9d_test_terms),(select id from phase_9d_test_conduct),true,true),
  'currently eligible student can submit after accepting both exact current policies');
select throws_ok($$select public.save_campus_ambassador_application_draft(
  (select id from phase_9d_test_cohort),'duplicate response with sufficient text for a draft',
  'another sufficiently long leadership response for a duplicate application test',
  'another sufficiently long outreach response for a duplicate application test',null)$$,
  '23505',null,'unique student and cohort rule prevents a duplicate application');
reset role;
select is((select count(*)::integer from public.notifications where user_id='10000000-0000-4000-8000-000000000001'
  and source_event_key like 'campus-ambassador:application:%'),1,
  'successful submission creates one deduplicated private status notification');

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000010';
insert into phase_9d_test_application_two(id)
  select public.save_campus_ambassador_application_draft((select id from phase_9d_test_cohort),
    'I want to make useful student opportunities easier to find across my college community.',
    'I have helped coordinate multiple activities and communicate with students from different years.',
    'I would share sourced opportunities and explain eligibility without collecting private classmate data.',null);
select ok(public.submit_campus_ambassador_application((select id from phase_9d_test_application_two),
  (select id from phase_9d_test_terms),(select id from phase_9d_test_conduct),true,true),
  'a second independently eligible campus student can submit a distinct application');
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
reset role;
insert into public.user_roles(user_id,role,assigned_by)
  values('10000000-0000-4000-8000-000000000010','administrator','10000000-0000-4000-8000-000000000007');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000010';
select throws_ok($$select public.admin_review_campus_ambassador_application(
  (select id from phase_9d_test_application_two),'shortlisted',null,null)$$,
  '42501',null,'a student who also has an administrator role cannot review their own application');
reset role;
delete from public.user_roles where user_id='10000000-0000-4000-8000-000000000010' and role='administrator';
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select ok(public.admin_review_campus_ambassador_application((select id from phase_9d_test_application_one),'selected',null,null),
  'administrator selection creates a training-pending membership');
select throws_ok($$select public.admin_review_campus_ambassador_application(
  (select id from phase_9d_test_application_two),'selected',null,null)$$,
  '23514',null,'programme capacity blocks a second selection');
reset role;
select is((select status from private.campus_ambassador_applications where id=(select id from phase_9d_test_application_two)),
  'submitted','capacity rejection leaves the second application unchanged');
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select ok(public.admin_review_campus_ambassador_application((select id from phase_9d_test_application_two),
  'changes_requested','Please clarify the proposed campus activities.','Internal rubric note stays private.'),
  'administrator can request changes with separate applicant feedback and private notes');
reset role;
select is((select status from private.campus_ambassador_applications where id=(select id from phase_9d_test_application_two)),
  'changes_requested','administrator change request is persisted');
insert into phase_9d_test_membership(id)
  select m.id from private.campus_ambassador_memberships m where m.application_id=(select id from phase_9d_test_application_one);
select is((select status from private.campus_ambassador_memberships where id=(select id from phase_9d_test_membership)),
  'training_pending','selection begins with training-pending scoped membership');
select is((select count(*)::integer from public.user_roles where user_id='10000000-0000-4000-8000-000000000001'
  and role::text not in ('student')) ,0,'selection does not add a global platform role');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select throws_ok($$select public.admin_set_campus_ambassador_cohort_status((select id from phase_9d_test_cohort),'active')$$,
  '55000',null,'an open cohort cannot transition directly to active');
select lives_ok($$select public.admin_set_campus_ambassador_cohort_status((select id from phase_9d_test_cohort),'closed')$$,
  'authorized administrator closes applications before cohort activation');
select lives_ok($$select public.admin_set_campus_ambassador_programme_status((select id from phase_9d_test_programme),'active')$$,
  'administrator activates the programme after its in-date cohort is closed');
select lives_ok($$select public.admin_set_campus_ambassador_cohort_status((select id from phase_9d_test_cohort),'active')$$,
  'administrator activates the in-date cohort after the programme is active and applications are closed');
select throws_ok($$select public.admin_update_campus_ambassador_membership((select id from phase_9d_test_membership),
  'active',null,array['campus_outreach','campaign_reporting'],true)$$,
  '55000',null,'administrator cannot bypass required module completion and training review');
reset role;
select ok(not private.is_active_campus_ambassador('10000000-0000-4000-8000-000000000001',(select id from phase_9d_test_cohort)),
  'training-pending membership remains inactive until verified training review');
reset role;
select is((select count(*)::integer from public.notifications where source_event_key like 'campus-ambassador:decision:%'),2,
  'administrator decisions create one deduplicated notification per authoritative decision');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000010';
select is((public.my_campus_ambassador_applications()->0->>'latest_feedback'),'Please clarify the proposed campus activities.',
  'the applicant can see current reviewer feedback');
select ok(not ((public.my_campus_ambassador_applications()->0) ? 'internal_note'),
  'the applicant cannot retrieve confidential reviewer notes');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is(jsonb_array_length(public.my_campus_ambassador_applications()),1,
  'the student status RPC returns only the current account application');
select is((public.my_campus_ambassador_applications()->0->>'application_id'),
  (select id::text from phase_9d_test_application_one),'the student cannot retrieve another account application');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select is(jsonb_array_length(public.my_campus_ambassador_available_cohorts()),0,
  'an unverified student cannot see open campus applications even while intake is enabled');
reset role;
select is((select count(*)::integer from public.notifications
  where dedupe_key like 'campus-ambassador:%' or dedupe_key like 'ambassador-training-assigned:%'),5,
  'rollback-only submission, decision, and training-assignment events create five notifications');

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select throws_ok($$select public.save_campus_ambassador_application_draft(
  '90000000-0000-4000-8000-000000000001','','','',null)$$,
  '42501',null,'an unverified student cannot create an application even while intake is enabled');
reset role;
set local role anon;
select throws_ok($$select * from private.campus_ambassador_applications$$,
  '42501',null,'anonymous API cannot read private applications directly');
reset role;

-- Exercise all three row-locking student RPCs against rollback-only synthetic
-- rows and current eligible identities. Training review and membership
-- activation still pass through their existing authorization RPCs.
insert into private.campus_ambassador_training_progress
  (membership_id,module_key,module_version,status,attempts,best_score,completed_at,updated_at)
select (select id from phase_9d_test_membership),m.module_key,m.version,'completed',1,m.passing_score,
  statement_timestamp(),statement_timestamp()
from private.campus_ambassador_training_modules m where m.active and m.required;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select public.admin_review_campus_ambassador_training((select id from phase_9d_test_membership),'approved',
  'Synthetic runtime fixture has completed required modules.');
select public.admin_update_campus_ambassador_membership((select id from phase_9d_test_membership),'active',null,
  array['campus_outreach'],false);
reset role;
update private.campus_ambassador_feature_flags set campaigns_enabled=true where singleton;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
insert into phase_9d_test_campaign(id)
select public.admin_create_campus_ambassador_campaign((select id from phase_9d_test_cohort),
  'Synthetic runtime campaign','A rollback-only campaign used to exercise membership-scoped reads.',
  'Verify an active student can retrieve a permitted campaign.',statement_timestamp()-interval '1 minute',
  statement_timestamp()+interval '1 day',array['campus'],'Use only the synthetic campaign instructions.',
  'Complete a privacy-safe campus awareness task.','Review the submitted synthetic summary.',
  array['20000000-0000-4000-8000-000000000001'::uuid]);
select public.admin_transition_campus_ambassador_campaign((select id from phase_9d_test_campaign),'scheduled',null);
select public.admin_transition_campus_ambassador_campaign((select id from phase_9d_test_campaign),'active',null);
insert into phase_9d_test_task(id)
select public.admin_create_campus_ambassador_task((select id from phase_9d_test_cohort),
  (select id from phase_9d_test_campaign),'campus_promotion','Synthetic runtime task',
  'A rollback-only task used to verify scoped student task access.',
  'Share only the approved synthetic campaign information.',15,statement_timestamp()+interval '1 day',
  '20000000-0000-4000-8000-000000000001'::uuid,
  'Provide a short privacy-safe summary of the activity.',
  'Review accuracy, policy compliance and completeness.',3,array[(select id from phase_9d_test_membership)]::uuid[]);
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is(jsonb_array_length(public.my_campus_ambassador_training((select id from phase_9d_test_membership))->'modules'),9,
  'eligible student can retrieve the reviewed training projection through the row-locking RPC');
select is(jsonb_array_length(public.my_campus_ambassador_campaigns((select id from phase_9d_test_membership))),1,
  'active eligible member can retrieve the in-scope campaign through the row-locking RPC');
select is((public.my_campus_ambassador_tasks((select id from phase_9d_test_membership),25,0,null)->>'total')::integer,1,
  'active eligible member can retrieve the assigned task through the row-locking RPC');
reset role;

select ok(not exists(select 1 from public.user_roles where user_id='10000000-0000-4000-8000-000000000007'
    and role::text not in ('student','organiser','moderator','administrator')),
  'programme administration does not create an extra global privilege');
select is((select count(*)::integer from private.campus_ambassador_applications),2,
  'rollback-only fixture creates only the two explicitly synthetic test applications');
select * from finish();
rollback;

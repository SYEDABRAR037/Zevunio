begin;
select plan(129);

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
  and has_function_privilege('anon','public.resolve_campus_ambassador_tracking_link(text)','execute')
  and has_function_privilege('authenticated','public.campus_ambassador_public_programmes()','execute')
  and not has_function_privilege('anon','public.my_campus_ambassador_applications()','execute')
  and has_function_privilege('authenticated','public.my_campus_ambassador_applications()','execute'),
  'only the exact programme catalogue and tracking resolver are anonymous');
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
    and has_function_privilege('anon',p.oid,'execute')
    and p.oid not in (
      'public.campus_ambassador_public_programmes()'::regprocedure,
      'public.resolve_campus_ambassador_tracking_link(text)'::regprocedure
    )),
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
select ok(not (select growth_enabled from private.campus_ambassador_feature_flags where singleton),
  'ambassador growth tracking remains disabled by default');
select ok(not (select impact_awards_enabled from private.campus_ambassador_feature_flags where singleton),
  'Campus Impact Score awards remain disabled by default');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_tracking_links'::regclass)
  and not has_table_privilege('anon','private.campus_ambassador_tracking_links','select')
  and not has_table_privilege('authenticated','private.campus_ambassador_tracking_links','select'),
  'tracking links remain RLS protected with no direct API table reads');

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
create temporary table phase_9d_test_impact_award(id uuid primary key);
create temporary table phase_9d_test_referral(id uuid primary key);
create temporary table phase_9d_test_completion_review(id uuid primary key);
create temporary table phase_9d_test_certificate(id uuid primary key);
create temporary table phase_9d_test_appeal(id uuid primary key);
create temporary table phase_9d_test_growth_links(
  link_kind text primary key, public_code text unique not null, referral_code text, expires_at timestamptz not null
);
grant select,insert,update on phase_9d_test_cohort,phase_9d_test_terms,phase_9d_test_conduct,
  phase_9d_test_application_one,phase_9d_test_application_two,phase_9d_test_membership,
  phase_9d_test_campaign,phase_9d_test_task,phase_9d_test_impact_award to authenticated;
grant select on phase_9d_test_referral to authenticated;
grant select,insert,update on phase_9d_test_growth_links to authenticated,anon;
grant select,insert on phase_9d_test_completion_review,phase_9d_test_certificate,phase_9d_test_appeal to authenticated;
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
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is(public.my_campus_ambassador_leaderboard('programme',(select id from phase_9d_test_programme),25,0),
  jsonb_build_object('enabled',false,'suppressed',true,'minimum',5,'rows','[]'::jsonb,'total',0),
  'disabled leaderboard returns its complete privacy-safe response contract');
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

-- Exercise the effective completion RPC with reviewed membership, owner-created
-- rollback-only policy state, and a real student/admin resubmission cycle.
reset role;
insert into private.campus_ambassador_completion_policies(version,minimum_approved_tasks,effective_at,created_by)
select coalesce(max(p.version),0)+1,0,statement_timestamp(),'10000000-0000-4000-8000-000000000007'
from private.campus_ambassador_completion_policies p;
update private.campus_ambassador_feature_flags set programme_completion_enabled=true where singleton;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
insert into phase_9d_test_completion_review(id)
  select public.request_campus_ambassador_completion_review((select id from phase_9d_test_membership));
select ok((select id is not null from phase_9d_test_completion_review),
  'eligible active synthetic member can create a completion review request');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select ok(public.admin_decide_campus_ambassador_completion((select id from phase_9d_test_completion_review),
  'changes_requested','Please clarify the reviewed activity summary.','Synthetic internal review note.'),
  'administrator can request completion changes with separate private notes');
select throws_ok($$select public.admin_decide_campus_ambassador_completion(
  (select id from phase_9d_test_completion_review),null,'A valid synthetic decision note.',null)$$,
  '22023',null,'null completion decisions are rejected before state mutation');
reset role;
select is((select status from private.campus_ambassador_completion_reviews
  where id=(select id from phase_9d_test_completion_review)),
  'changes_requested','completion review stores the requested-changes decision');
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is(public.request_campus_ambassador_completion_review((select id from phase_9d_test_membership)),
  (select id from phase_9d_test_completion_review),'member resubmission reuses its changes-requested review');
reset role;
select ok((select status='pending' and reviewer_user_id is null and member_feedback is null and internal_note is null
    from private.campus_ambassador_completion_reviews where id=(select id from phase_9d_test_completion_review))
  and (select count(*)=3 from private.campus_ambassador_completion_history
    where completion_id=(select id from phase_9d_test_completion_review)),
  'completion resubmission clears prior review fields and appends a new history event');

-- Certificate appeal changes-requested retries reuse the existing locked row.
with inserted as (
  insert into private.campus_ambassador_certificates(membership_id,certificate_type,policy_version,recipient_display_name,requested_by)
  values((select id from phase_9d_test_membership),'participation',1,'Synthetic Ambassador','10000000-0000-4000-8000-000000000001')
  returning id
)
insert into phase_9d_test_certificate select id from inserted;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
insert into phase_9d_test_appeal(id)
  select public.submit_campus_ambassador_certificate_appeal((select id from phase_9d_test_certificate),
    'incorrect_name','Please correct the synthetic certificate display name.');
select ok((select id is not null from phase_9d_test_appeal),
  'eligible certificate owner can submit a private correction appeal');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select ok(public.admin_review_campus_ambassador_appeal((select id from phase_9d_test_appeal),
  'changes_requested','Please provide the correct display name.','Synthetic reviewer context.'),
  'administrator can request a correction before resolving an appeal');
select throws_ok($$select public.admin_review_campus_ambassador_appeal(
  (select id from phase_9d_test_appeal),null,'A valid synthetic review note.',null)$$,
  '22023',null,'null appeal decisions are rejected before state mutation');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is(public.submit_campus_ambassador_certificate_appeal((select id from phase_9d_test_certificate),
  'incorrect_name','The corrected synthetic certificate display name is provided.'),
  (select id from phase_9d_test_appeal),'appeal resubmission reuses its changes-requested row');
reset role;
select ok((select status='submitted' and reviewer_user_id is null and member_feedback is null and internal_note is null
    from private.campus_ambassador_certificate_appeals where id=(select id from phase_9d_test_appeal))
  and (select count(*)=1 from private.campus_ambassador_certificate_appeals
    where certificate_id=(select id from phase_9d_test_certificate) and status in('submitted','under_review','changes_requested')),
  'appeal resubmission clears reviewer fields without creating a second open appeal');

select throws_ok($$select * from public.create_campus_ambassador_tracking_link(
  (select id from phase_9d_test_membership),'personal_referral',null,'campus','/signup/student',statement_timestamp()+interval '30 days')$$,
  '55000',null,'tracking-link creation is denied while the growth feature flag is disabled');
reset role;
update private.campus_ambassador_feature_flags
set growth_enabled=true,impact_awards_enabled=true,leaderboard_enabled=true where singleton;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select ok(public.set_my_campus_ambassador_leaderboard_consent(
  (select id from phase_9d_test_membership),true,'Synthetic Ambassador',false),
  'an active eligible ambassador can explicitly opt in to a private-alias leaderboard');
select is(public.my_campus_ambassador_leaderboard('programme',(select id from phase_9d_test_programme),25,0),
  jsonb_build_object('enabled',true,'suppressed',true,'minimum',5,'rows','[]'::jsonb,'total',0),
  'enabled leaderboard executes the score query but suppresses fewer than five opted-in members');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
insert into phase_9d_test_growth_links(link_kind,public_code,referral_code,expires_at)
select 'personal',x.public_code,x.referral_code,x.expires_at
from public.create_campus_ambassador_tracking_link((select id from phase_9d_test_membership),
  'personal_referral',null,'campus','/signup/student',statement_timestamp()+interval '30 days') x;
select is((select count(*)::integer from phase_9d_test_growth_links where link_kind='personal'),1,
  'active eligible member can create a personal referral link using their canonical referral code');
insert into phase_9d_test_growth_links(link_kind,public_code,referral_code,expires_at)
select 'campaign',x.public_code,x.referral_code,x.expires_at
from public.create_campus_ambassador_tracking_link((select id from phase_9d_test_membership),
  'campaign',(select id from phase_9d_test_campaign),'campus','/signup/student',statement_timestamp()+interval '30 days') x;
select is((select count(*)::integer from phase_9d_test_growth_links where link_kind='campaign'),1,
  'campaign link creation is scoped to its active campaign, cohort, campus and approved channel');
select is((select count(*)::integer from public.resolve_campus_ambassador_tracking_link('invalid-code')),0,
  'malformed tracking codes resolve to no destination');
reset role;
set local role anon;
select is((select count(*)::integer from public.resolve_campus_ambassador_tracking_link(
  (select public_code from phase_9d_test_growth_links where link_kind='personal'))),1,
  'anonymous visitors can resolve a valid link without reading its private database row');
select is((select count(*)::integer from public.resolve_campus_ambassador_tracking_link(
  (select public_code from phase_9d_test_growth_links where link_kind='campaign'))),1,
  'anonymous visitors resolve a campaign link only while its campaign and member remain eligible');
reset role;
create temporary table phase_9d_test_rate_attempts(visit_number integer primary key,accepted boolean not null);
grant select,insert on phase_9d_test_rate_attempts to anon;
update private.campus_ambassador_tracking_links
set total_visits=0,window_minute=null,window_visits=0
where public_code=(select public_code from phase_9d_test_growth_links where link_kind='campaign');
delete from private.campus_ambassador_tracking_daily
where link_id=(select id from private.campus_ambassador_tracking_links
  where public_code=(select public_code from phase_9d_test_growth_links where link_kind='campaign'));
set local role anon;
-- One DO statement keeps statement_timestamp() constant across the sequential attempts,
-- so crossing a wall-clock minute boundary cannot reset the production window mid-test.
do $rate_limit$
declare
  v_visit integer;
  v_code text;
  v_accepted boolean;
begin
  select public_code into strict v_code from pg_temp.phase_9d_test_growth_links where link_kind='campaign';
  for v_visit in 1..125 loop
    select exists(select 1 from public.resolve_campus_ambassador_tracking_link(v_code)) into v_accepted;
    insert into pg_temp.phase_9d_test_rate_attempts(visit_number,accepted) values(v_visit,v_accepted);
  end loop;
end;
$rate_limit$;
select is((select count(*)::integer from phase_9d_test_rate_attempts where accepted),120,
  'the anonymous resolver accepts exactly the first 120 sequential campaign visits');
select is((select count(*)::integer from phase_9d_test_rate_attempts where not accepted),5,
  'the anonymous resolver rejects subsequent visits after the unchanged 120-visit limit');
reset role;
select is((select jsonb_build_object('total',link.total_visits,'window',link.window_visits,
    'daily',coalesce((select sum(daily.visits)::integer from private.campus_ambassador_tracking_daily daily where daily.link_id=link.id),0))
  from private.campus_ambassador_tracking_links link
  where link.public_code=(select public_code from phase_9d_test_growth_links where link_kind='campaign')),
  jsonb_build_object('total',120,'window',120,'daily',120),
  'accepted anonymous visits persist matching aggregate link and daily counters');
set local role anon;
select is((select count(*)::integer from public.resolve_campus_ambassador_tracking_link(
  (select public_code from phase_9d_test_growth_links where link_kind='personal'))),1,
  'repeated public visits remain counted while attribution data stays aggregate');
reset role;
select is((select total_visits::integer from private.campus_ambassador_tracking_links
  where public_code=(select public_code from phase_9d_test_growth_links where link_kind='personal')),2,
  'each valid link visit increments the persisted link total');
select is((select visits::integer from private.campus_ambassador_tracking_daily
  where link_id=(select id from private.campus_ambassador_tracking_links
    where public_code=(select public_code from phase_9d_test_growth_links where link_kind='personal'))
    and event_day=(statement_timestamp() at time zone 'UTC')::date),2,
  'visits are stored only as one per-link daily aggregate');
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is(jsonb_array_length(public.my_campus_ambassador_tracking_links((select id from phase_9d_test_membership))),2,
  'an ambassador sees only their own personal and campaign tracking links');
reset role;
with source as (
  select * from private.campus_ambassador_tracking_links
  where public_code=(select public_code from phase_9d_test_growth_links where link_kind='personal')
), inserted as (
  insert into private.campus_ambassador_tracking_links(
    public_code,membership_id,programme_id,cohort_id,college_id,campaign_id,referral_code_id,
    link_kind,approved_channel,destination_path,created_by,created_at,expires_at
  )
  select encode(extensions.gen_random_bytes(18),'hex'),membership_id,programme_id,cohort_id,college_id,
    campaign_id,referral_code_id,link_kind,approved_channel,destination_path,created_by,
    statement_timestamp()-interval '2 days',statement_timestamp()-interval '1 day'
  from source returning public_code,expires_at
)
insert into phase_9d_test_growth_links(link_kind,public_code,referral_code,expires_at)
select 'expired',public_code,null,expires_at from inserted;
set local role anon;
select is((select count(*)::integer from public.resolve_campus_ambassador_tracking_link(
  (select public_code from phase_9d_test_growth_links where link_kind='expired'))),0,
  'expired tracking links resolve to no destination');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000010';
select throws_ok($$select public.my_campus_ambassador_tracking_links((select id from phase_9d_test_membership))$$,
  '42501',null,'another verified student cannot list the ambassador’s links');
select is(public.revoke_campus_ambassador_tracking_link(
  (select public_code from phase_9d_test_growth_links where link_kind='personal')),false,
  'another verified student cannot revoke the ambassador’s link');
select throws_ok($$select public.my_campus_ambassador_growth((select id from phase_9d_test_membership),null,null,null)$$,
  '42501',null,'another verified student cannot read a different ambassador’s growth metrics');
reset role;
insert into auth.users(id,created_at,updated_at) values ('10000000-0000-4000-8000-000000000010',statement_timestamp(),statement_timestamp())
on conflict(id) do update set created_at=statement_timestamp(),updated_at=statement_timestamp(),
  email_confirmed_at=coalesce(auth.users.email_confirmed_at,statement_timestamp());
update public.student_profiles
set course_id=(select id from public.academic_courses where code='btech' limit 1),
  verified_course_id=(select id from public.academic_courses where code='btech' limit 1),
  verified_education_level=education_level,verified_custom_course_name=null
where user_id='10000000-0000-4000-8000-000000000010';
update public.profiles set display_name='Synthetic Referred Student',
  bio='This fictional profile exists only inside a rollback-only referral qualification test.',
  avatar_path='10000000-0000-4000-8000-000000000010/00000000-0000-4000-8000-000000000011.jpg'
where user_id='10000000-0000-4000-8000-000000000010';
insert into storage.objects(bucket_id,name,owner,owner_id,metadata)
values('student-profile-photos','10000000-0000-4000-8000-000000000010/00000000-0000-4000-8000-000000000011.jpg',
  '10000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000010',
  '{"mimetype":"image/jpeg","size":42}'::jsonb)
on conflict do nothing;
insert into public.student_profile_skills(user_id,skill_id)
select '10000000-0000-4000-8000-000000000010',id from public.skills where name='Python' limit 1
on conflict do nothing;
insert into public.student_interests(user_id,interest_id)
values('10000000-0000-4000-8000-000000000010','41000000-0000-4000-8000-000000000001')
on conflict do nothing;
insert into public.student_social_profiles(user_id,linkedin_url,instagram_url,github_url)
values('10000000-0000-4000-8000-000000000010','https://linkedin.com/in/synthetic-referred-student',
  'https://instagram.com/synthetic_referred_student/','https://github.com/synthetic-referred-student')
on conflict(user_id) do update set linkedin_url=excluded.linkedin_url,
  instagram_url=excluded.instagram_url,github_url=excluded.github_url;
select ok(private.referral_account_is_eligible('10000000-0000-4000-8000-000000000010'),
  'the referred synthetic student satisfies the complete current referral eligibility predicate');
select ok(private.attribute_new_referral('10000000-0000-4000-8000-000000000010',
  (select referral_code from phase_9d_test_growth_links where link_kind='personal')),
  'signup referral metadata resolves to the existing authoritative Phase 7.1 referral workflow');
select ok(not private.attribute_new_referral('10000000-0000-4000-8000-000000000010',
  (select referral_code from phase_9d_test_growth_links where link_kind='personal')),
  'repeated attribution cannot create a second referral for the same account');
select ok(not private.attribute_new_referral('10000000-0000-4000-8000-000000000001',
  (select referral_code from phase_9d_test_growth_links where link_kind='personal')),
  'self-referral attribution is rejected by the existing referral authority');
select ok(private.attach_campus_ambassador_attribution('10000000-0000-4000-8000-000000000010',
  (select public_code from phase_9d_test_growth_links where link_kind='personal')),
  'campaign attribution attaches only to the matching existing referral record');
select ok(not private.attach_campus_ambassador_attribution('10000000-0000-4000-8000-000000000010',
  (select public_code from phase_9d_test_growth_links where link_kind='personal')),
  'duplicate campaign attribution is rejected without duplicating the referral');
select is((select count(*)::integer from private.campus_ambassador_referral_attributions a
  join public.student_referrals r on r.id=a.referral_id
  where r.referred_user_id='10000000-0000-4000-8000-000000000010'),1,
  'one referral row has at most one campaign attribution');
insert into phase_9d_test_referral(id)
select r.id from public.student_referrals as r
where r.referred_user_id='10000000-0000-4000-8000-000000000010';
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select ok(public.admin_review_referral((select id from phase_9d_test_referral),'clear',
  'Synthetic referral reviewed through the authorized administrator workflow.'),
  'administrator referral review remains the qualification authority');
reset role;
select is((select status from public.student_referrals
  where referred_user_id='10000000-0000-4000-8000-000000000010'),'qualified',
  'cleared eligible synthetic referral reaches its trusted qualified state');
select is((select count(*)::integer from public.z_points_ledger l join public.student_referrals r on r.id=l.referral_id
  where r.referred_user_id='10000000-0000-4000-8000-000000000010' and l.transaction_type='referral_reward'),1,
  'the existing Phase 7.1 ledger issues at most one referral award');
select is((select points_delta from public.z_points_ledger l join public.student_referrals r on r.id=l.referral_id
  where r.referred_user_id='10000000-0000-4000-8000-000000000010' and l.transaction_type='referral_reward'),100,
  'the synthetic referral uses the existing provisional 100 Z Points policy');
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select ok(public.my_campus_ambassador_growth((select id from phase_9d_test_membership),null,null,null)->>'enabled'='true',
  'authorized ambassador receives persisted growth data after explicit test-only flag enablement');
select is((public.my_campus_ambassador_growth((select id from phase_9d_test_membership),null,null,null)->>'attributed_signups')::integer,1,
  'the owner-scoped dashboard returns the persisted referral count');
select is((public.my_campus_ambassador_growth((select id from phase_9d_test_membership),null,null,null,'qualified')->>'attributed_signups')::integer,1,
  'the referral status filter returns matching qualified attribution rows');
select is((public.my_campus_ambassador_growth((select id from phase_9d_test_membership),null,null,null,'pending')->>'attributed_signups')::integer,0,
  'the referral status filter excludes rows in another status');
select throws_ok($$select public.my_campus_ambassador_growth((select id from phase_9d_test_membership),null,null,null,'invalid')$$,
  '22023',null,'unsupported referral statuses are rejected');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000010';
select throws_ok($$select public.admin_campus_ambassador_growth(null,null,25,0,null,null,null,null)$$,
  '42501',null,'ordinary students cannot access administrator acquisition analytics');
select throws_ok($$select public.admin_reconcile_campus_ambassador_impact((select id from phase_9d_test_membership))$$,
  '42501',null,'ordinary students cannot reconcile administrator Campus Impact awards');
select throws_ok($$select public.admin_campus_ambassador_memberships_by_status('active',25,0)$$,
  '42501',null,'ordinary students cannot access the administrator membership-status filter');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select ok((select (public.admin_campus_ambassador_growth(null,null,25,0,null,null,null,null)->'summary'->>'suppressed')::boolean),
  'administrator acquisition metrics suppress cells with fewer than five attributed signups');
select ok(not (public.admin_campus_ambassador_growth(null,null,25,0,null,null,null,null)::text ilike '%referred_user_id%'),
  'administrator growth reports contain aggregate measures without referred student identities');
select is((public.admin_campus_ambassador_memberships_by_status('active',25,0)->>'total')::integer,1,
  'administrator can filter the bounded membership selector by active status');
select is((public.admin_campus_ambassador_memberships_by_status('training_pending',25,0)->>'total')::integer,0,
  'administrator membership-status filters return no unrelated lifecycle rows');
select ok(public.admin_reconcile_campus_ambassador_impact((select id from phase_9d_test_membership))>=1,
  'administrator reconciliation awards only trusted completed contribution records');
select is(public.admin_reconcile_campus_ambassador_impact((select id from phase_9d_test_membership)),0,
  'repeated Campus Impact reconciliation is idempotent');
reset role;
select is((select count(*)::integer from private.campus_ambassador_impact_ledger
  where membership_id=(select id from phase_9d_test_membership) and contribution_type='training' and entry_type='award'),1,
  'approved training receives at most one Campus Impact award');
select is((select count(*)::integer from private.campus_ambassador_impact_ledger
  where membership_id=(select id from phase_9d_test_membership) and contribution_type='referral' and entry_type='award'),1,
  'each qualified attributed referral receives at most one Campus Impact award');
insert into phase_9d_test_impact_award select id from private.campus_ambassador_impact_ledger
  where membership_id=(select id from phase_9d_test_membership) and contribution_type='training' and entry_type='award';
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select ok(public.admin_reverse_campus_ambassador_impact_award((select id from phase_9d_test_impact_award),
  'Synthetic administrator regression reversal.','phase9d-training-reversal-v1'),
  'administrator reversal writes a compensating Campus Impact ledger entry');
select ok(public.admin_reverse_campus_ambassador_impact_award((select id from phase_9d_test_impact_award),
  'Synthetic administrator regression reversal.','phase9d-training-reversal-v1'),
  'retrying the same impact reversal does not create a duplicate entry');
reset role;
select is((select sum(points_delta)::integer from private.campus_ambassador_impact_ledger
  where membership_id=(select id from phase_9d_test_membership) and contribution_type='training'),0,
  'reversed training award is balanced by its compensating entry');
select is((select count(*)::integer from private.campus_ambassador_impact_ledger award
  where award.membership_id=(select id from phase_9d_test_membership) and award.entry_type='award'
    and award.contribution_type<>'referral'
    and not exists(select 1 from private.campus_ambassador_impact_ledger reversal where reversal.reverses_entry_id=award.id)),0,
  'a reversed award is not counted as a currently approved contribution');
select is((select count(*)::integer from public.audit_logs
  where action='campus_ambassador.impact_reversed'
    and entity_type='campus_ambassador_impact_ledger'
    and entity_id=(select reversal.id from private.campus_ambassador_impact_ledger as reversal
      where reversal.reverses_entry_id=(select id from phase_9d_test_impact_award))
    and metadata->>'award_id'=(select id::text from phase_9d_test_impact_award)),1,
  'one reversal audit event identifies the compensating ledger entry and its original award');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select ok(public.revoke_campus_ambassador_tracking_link(
  (select public_code from phase_9d_test_growth_links where link_kind='personal')),
  'the link owner can revoke a personal tracking link');
select is((select count(*)::integer from public.resolve_campus_ambassador_tracking_link(
  (select public_code from phase_9d_test_growth_links where link_kind='personal'))),0,
  'a revoked tracking link no longer resolves or accrues visits');
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select ok(public.admin_update_campus_ambassador_membership((select id from phase_9d_test_membership),
  'revoked','Synthetic membership revocation regression.',array[]::text[],false),
  'administrator can revoke an active synthetic ambassador membership');
reset role;
set local role anon;
select is((select count(*)::integer from public.resolve_campus_ambassador_tracking_link(
  (select public_code from phase_9d_test_growth_links where link_kind='campaign'))),0,
  'links stop resolving immediately after their owner membership is revoked');
reset role;
select ok(not exists(select 1 from public.user_roles where user_id='10000000-0000-4000-8000-000000000007'
    and role::text not in ('student','organiser','moderator','administrator')),
  'programme administration does not create an extra global privilege');
select is((select count(*)::integer from private.campus_ambassador_applications),2,
  'rollback-only fixture creates only the two explicitly synthetic test applications');
select * from finish();
rollback;

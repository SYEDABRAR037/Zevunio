begin;
select plan(60);

select ok((select relrowsecurity from pg_class where oid='public.referral_reward_policies'::regclass)
  and (select relrowsecurity from pg_class where oid='public.student_referral_codes'::regclass)
  and (select relrowsecurity from pg_class where oid='public.student_referrals'::regclass)
  and (select relrowsecurity from pg_class where oid='public.z_points_ledger'::regclass),
  'all referral and points tables enable row-level security');
select ok(not has_table_privilege('anon','public.referral_reward_policies','select')
  and not has_table_privilege('authenticated','public.student_referral_codes','select')
  and not has_table_privilege('authenticated','public.student_referrals','select')
  and not has_table_privilege('authenticated','public.z_points_ledger','select'),
  'ordinary API roles cannot read referral internals directly');
select ok(not has_table_privilege('authenticated','public.student_referral_codes','insert')
  and not has_table_privilege('authenticated','public.student_referrals','update')
  and not has_table_privilege('authenticated','public.z_points_ledger','insert')
  and not has_table_privilege('authenticated','public.z_points_ledger','update')
  and not has_table_privilege('authenticated','public.z_points_ledger','delete'),
  'ordinary API roles cannot assign codes, alter attribution or mutate the points ledger');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
  where oid='private.referral_account_is_eligible(uuid)'::regprocedure)
  and (select prosecdef and proconfig @> array['search_path=""'] from pg_proc
  where oid='private.try_qualify_referral(uuid)'::regprocedure)
  and (select prosecdef and proconfig @> array['search_path=""'] from pg_proc
  where oid='private.attribute_new_referral(uuid,text)'::regprocedure),
  'eligibility, signup attribution and qualification use pinned privileged functions');
select ok(exists(select 1 from pg_indexes where indexname='student_referral_codes_one_active_per_owner_idx')
  and exists(select 1 from pg_indexes where indexname='student_referrals_one_referrer_per_referred_idx'),
  'referral code ownership and one-referrer constraints have unique indexes');
select ok(exists(select 1 from pg_indexes where indexname='z_points_one_referral_award_idx')
  and exists(select 1 from pg_indexes where indexname='z_points_one_award_reversal_idx')
  and exists(select 1 from pg_indexes where indexname='z_points_student_history_idx'),
  'ledger uniqueness and student history are indexed');
select ok(not has_function_privilege('anon','public.my_referral_code()','execute')
  and has_function_privilege('authenticated','public.my_referral_code()','execute')
  and has_function_privilege('authenticated','public.reconcile_my_referrals(integer)','execute')
  and not has_function_privilege('anon','public.reconcile_my_referrals(integer)','execute')
  and not has_function_privilege('authenticated','private.attribute_new_referral(uuid,text)','execute'),
  'code creation is authenticated and internal attribution cannot be called by clients');

-- Model a pre-existing approved verification orphan in this rollback-only synthetic test.
-- The missing Auth user must not qualify or gain a referral code or points.
set local session_replication_role = replica;
insert into public.student_verifications(user_id,status,submitted_at,reviewed_at,expires_at)
values('10000000-0000-4000-8000-000000000099','approved',statement_timestamp(),statement_timestamp(),
       statement_timestamp()+interval '1 year');
set local session_replication_role = origin;
select ok(not exists(select 1 from auth.users where id='10000000-0000-4000-8000-000000000099')
  and not private.referral_account_is_eligible('10000000-0000-4000-8000-000000000099'),
  'an approved verification without a matching Auth account is not referral-eligible');
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000099';
select throws_ok($$select public.my_referral_code()$$,'42501',null,
  'an orphan verification cannot receive a referral code');
reset role;
select is((select count(*)::integer from public.student_referral_codes
    where owner_user_id='10000000-0000-4000-8000-000000000099')
  +(select count(*)::integer from public.student_referrals
    where referrer_user_id='10000000-0000-4000-8000-000000000099'
       or referred_user_id='10000000-0000-4000-8000-000000000099')
  +(select count(*)::integer from public.z_points_ledger
    where student_user_id='10000000-0000-4000-8000-000000000099'),0,
  'the orphan Auth identity receives no code, attribution or Z Points');

create temporary table phase71_state (code text, referral_id uuid, code_id uuid);
grant select, insert, update on phase71_state to authenticated;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
insert into phase71_state(code) select public.my_referral_code();
select ok((select code ~ '^ZEV-[A-F0-9]{16}$' from phase71_state limit 1),
  'an eligible synthetic student receives a random opaque code');
select is((select code from phase71_state limit 1), public.my_referral_code(),
  'referral code retrieval is idempotent and stable');
reset role;
update phase71_state set code_id=(select c.id from public.student_referral_codes c
  where c.code=(select code from phase71_state limit 1));

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select throws_ok($$select public.my_referral_code()$$,'42501',null,
  'an unverified incomplete student cannot receive a referral code');
select throws_ok($$select * from public.student_referral_codes$$,'42501',null,
  'ordinary users cannot read code ownership records');
reset role;
set local role anon;
select throws_ok($$select * from public.student_referrals$$,'42501',null,
  'anonymous users cannot read referral attribution');
reset role;

select throws_ok($$insert into public.student_referral_codes(owner_user_id,code)
  values('10000000-0000-4000-8000-000000000010',(select code from phase71_state limit 1))$$,
  '23505',null,'database uniqueness rejects a code collision');

set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values('10000000-0000-4000-8000-000000000011','00000000-0000-0000-0000-000000000000',
  'authenticated','authenticated','student.referral.one@example.invalid','',null,'{}',
  jsonb_build_object('display_name','Synthetic Referred Student','zevunio_referral_code',(select code from phase71_state limit 1)),
  statement_timestamp(),statement_timestamp());
insert into phase71_state(referral_id)
  select r.id from public.student_referrals r where r.referred_user_id='10000000-0000-4000-8000-000000000011';
select is((select count(*)::integer from public.student_referrals where referred_user_id='10000000-0000-4000-8000-000000000011'),1,
  'Auth account creation atomically stores exactly one referral association');
select is((select status from public.student_referrals where id=(select referral_id from phase71_state where referral_id is not null limit 1)),
  'pending','newly attributed signup remains pending');
select is((select count(*)::integer from public.z_points_ledger where transaction_type='referral_reward'),0,
  'registration alone never awards points');
select ok(exists(select 1 from public.notifications where user_id='10000000-0000-4000-8000-000000000001'
  and dedupe_key='referral-attributed:10000000-0000-4000-8000-000000000011'
  and body not ilike '%email%' and body not ilike '%verification document%'),
  'attribution creates one generic notification with no referred profile details');

update auth.users set email_confirmed_at=statement_timestamp()
  where id='10000000-0000-4000-8000-000000000011';
select is((select count(*)::integer from public.z_points_ledger where transaction_type='referral_reward'),0,
  'email confirmation alone does not award points');

-- Auth signup creates the base profile and verification row, but academic
-- onboarding deliberately creates the student_profiles row later.
insert into public.student_profiles(user_id,college_id,branch_id,academic_year,graduation_year,
  education_level,course_id,programme_duration_years,adult_pilot_attested_at,adult_pilot_policy_version)
values('10000000-0000-4000-8000-000000000011',
  '20000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000001',3,2028,
  'undergraduate',(select id from public.academic_courses where code='btech'),4,
  statement_timestamp(),'adult-only-pilot-v1');
update public.student_profiles set college_id='20000000-0000-4000-8000-000000000001',
  branch_id='21000000-0000-4000-8000-000000000001',academic_year=3,graduation_year=2028,
  education_level='undergraduate',course_id=(select id from public.academic_courses where code='btech'),
  adult_pilot_attested_at=statement_timestamp(),adult_pilot_policy_version='adult-only-pilot-v1'
where user_id='10000000-0000-4000-8000-000000000011';
set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
update public.student_verifications set status='pending_review',
  document_path='10000000-0000-4000-8000-000000000011/00000000-0000-4000-8000-000000000012.jpg',
  submitted_at=statement_timestamp()-interval '1 day',
  retention_delete_at=statement_timestamp()+interval '30 days'
where user_id='10000000-0000-4000-8000-000000000011';
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select public.review_student_verification_v2('10000000-0000-4000-8000-000000000011','approved',
  statement_timestamp()+interval '1 year',null,null,false,null);
reset role;
select is((select count(*)::integer from public.z_points_ledger where transaction_type='referral_reward'),0,
  'approved verification without completed mandatory profile does not award points');

update public.profiles set display_name='Synthetic Referred Student',
  bio='This is a fictional profile used exclusively in a rollback-only database security test.',
  avatar_path='10000000-0000-4000-8000-000000000011/00000000-0000-4000-8000-000000000011.jpg'
where user_id='10000000-0000-4000-8000-000000000011';
insert into storage.objects(bucket_id,name,owner,owner_id,metadata)
values('student-profile-photos','10000000-0000-4000-8000-000000000011/00000000-0000-4000-8000-000000000011.jpg',
  '10000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000011',
  '{"mimetype":"image/jpeg","size":42}'::jsonb);
insert into public.student_profile_skills(user_id,skill_id)
select '10000000-0000-4000-8000-000000000011',id from public.skills where name='Python' limit 1;
insert into public.student_interests(user_id,interest_id)
values('10000000-0000-4000-8000-000000000011','41000000-0000-4000-8000-000000000001');
insert into public.student_social_profiles(user_id,linkedin_url,instagram_url,github_url)
values('10000000-0000-4000-8000-000000000011','https://linkedin.com/in/synthetic-referred-student',
  'https://instagram.com/synthetic_referred_student/','https://github.com/synthetic-referred-student');
select is((select status from public.student_referrals where id=(select referral_id from phase71_state where referral_id is not null limit 1)),
  'qualified','final valid profile completion triggers exactly the trusted qualification path');
select is((select count(*)::integer from public.z_points_ledger where transaction_type='referral_reward'),1,
  'profile completion creates exactly one referral award');
select is((select rp.version from public.student_referrals r join public.referral_reward_policies rp on rp.id=r.reward_policy_id
  where r.id=(select referral_id from phase71_state where referral_id is not null limit 1)),1,
  'award stores the policy version used at qualification');
select is((select points_delta from public.z_points_ledger where transaction_type='referral_reward'
  and referral_id=(select referral_id from phase71_state where referral_id is not null limit 1)),100,
  'provisional policy awards the configured integer amount');
select is(private.try_qualify_referral((select referral_id from phase71_state where referral_id is not null limit 1)),false,
  'repeat qualification events cannot issue a second award');
select ok(exists(select 1 from public.notifications where user_id='10000000-0000-4000-8000-000000000001'
  and dedupe_key='referral-milestone:10000000-0000-4000-8000-000000000001:1'),
  'the first successful referral creates one progress-only milestone notification');
select is((select coalesce(sum(points_delta),0)::integer from public.z_points_ledger
  where student_user_id='10000000-0000-4000-8000-000000000001'),100,
  'available balance reconciles with persisted ledger transactions');

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.my_z_points_history(10,0,null)),1,
  'referrer can read their own bounded points history');
select is((select count(*)::integer from public.my_referrals(10,0)),1,
  'referrer can read privacy-safe referral progress');
select is((select points_balance from public.my_referral_summary()),100::bigint,
  'student referral summary reports its database-derived balance');
reset role;

set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
update public.student_verifications set status='expired',expires_at=statement_timestamp()-interval '1 second'
where user_id='10000000-0000-4000-8000-000000000011';
select is((select count(*)::integer from public.z_points_ledger where transaction_type='reward_reversal'),0,
  'ordinary verification expiry does not reverse a legitimate historical reward');

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select throws_ok($$select * from public.my_referral_summary()$$,'42501',null,
  'unverified accounts cannot inspect referral statistics');
select throws_ok($$insert into public.student_referrals(code_id,referrer_user_id,referred_user_id)
  values((select id from public.student_referral_codes limit 1),'10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000011')$$,'42501',null,
  'ordinary clients cannot create or replace attribution');
select throws_ok($$select * from public.z_points_ledger$$,'42501',null,
  'ordinary clients cannot read another account ledger');
reset role;

select throws_ok($$insert into public.student_referrals(code_id,referrer_user_id,referred_user_id)
  values((select id from public.student_referral_codes where code=(select code from phase71_state limit 1)),
  '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001')$$,'23514',null,
  'database constraint rejects self-referral');
insert into public.student_referral_codes(owner_user_id,code)
values('10000000-0000-4000-8000-000000000010','ZEV-AAAAAAAAAAAAAAAA');
select throws_ok($$insert into public.student_referrals(code_id,referrer_user_id,referred_user_id)
  values((select id from public.student_referral_codes where code='ZEV-AAAAAAAAAAAAAAAA'),
  '10000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000011')$$,'23505',null,
  'database uniqueness rejects multiple referrers for one account');
update auth.users set raw_user_meta_data=raw_user_meta_data || jsonb_build_object('zevunio_referral_code','ZEV-AAAAAAAAAAAAAAAA')
where id='10000000-0000-4000-8000-000000000002';
select is((select count(*)::integer from public.student_referrals where referred_user_id='10000000-0000-4000-8000-000000000002'),0,
  'editing metadata on an existing account cannot claim a referral retrospectively');

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select throws_ok($$select public.admin_referral_summary()$$,'42501',null,
  'content moderators cannot inspect referral administration');
select throws_ok($$select public.admin_adjust_z_points('10000000-0000-4000-8000-000000000001',10,
  'unauthorized adjustment attempt','moderator-adjust-01')$$,'42501',null,
  'content moderators cannot issue points adjustments');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select is((public.admin_referral_summary()->>'successful')::integer,1,
  'administrator sees database-derived aggregate referral counts');
select throws_ok($$select public.admin_adjust_z_points('10000000-0000-4000-8000-000000000007',100,
  'self benefit is forbidden','self-adjustment-0001')$$,'42501',null,
  'administrator cannot award points to their own account');
select is(public.admin_review_referral((select referral_id from phase71_state where referral_id is not null limit 1),
  'confirm_fraud','Synthetic confirmed fraud for reversal test'),true,
  'authorized independent administrator review can reverse a confirmed invalid award');
select is(public.admin_review_referral((select referral_id from phase71_state where referral_id is not null limit 1),
  'confirm_fraud','Repeat synthetic fraud decision'),false,
  'repeated fraud review does not create another reversal');
reset role;
select is((select count(*)::integer from public.z_points_ledger where transaction_type='reward_reversal'
  and referral_id=(select referral_id from phase71_state where referral_id is not null limit 1)),1,
  'a referral award can have only one compensating reversal');
select is((select coalesce(sum(points_delta),0)::integer from public.z_points_ledger
  where student_user_id='10000000-0000-4000-8000-000000000001'),0,
  'reversal reconciles the balance without rewriting the original award');
select ok(exists(select 1 from public.audit_logs where action='referral.reviewed'
  and entity_id=(select referral_id from phase71_state where referral_id is not null limit 1)),
  'review decision is recorded in the restricted audit log');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select ok(public.admin_adjust_z_points('10000000-0000-4000-8000-000000000001',25,
  'Synthetic QA adjustment','admin-adjustment-qa-0001') is not null,
  'administrator can record a reasoned adjustment for another student');
select is(public.admin_adjust_z_points('10000000-0000-4000-8000-000000000001',25,
  'Synthetic QA adjustment','admin-adjustment-qa-0001'),
  public.admin_adjust_z_points('10000000-0000-4000-8000-000000000001',25,
    'Synthetic QA adjustment','admin-adjustment-qa-0001'),
  'repeated adjustment request returns the original ledger transaction');
reset role;
select is((select count(*)::integer from public.z_points_ledger
  where idempotency_key='admin-adjustment:admin-adjustment-qa-0001'),1,
  'idempotency prevents duplicate administrative ledger rows');
select ok(exists(select 1 from public.audit_logs where action='z_points.adjusted'
  and entity_id=(select id from public.z_points_ledger where idempotency_key='admin-adjustment:admin-adjustment-qa-0001')),
  'administrative point adjustment creates a restricted audit event');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select ok(public.admin_rotate_referral_code(
  (select code_id from phase71_state limit 1),
  'Synthetic test of authorized code replacement') ~ '^ZEV-[A-F0-9]{16}$',
  'administrator can rotate a compromised code with a reason');
reset role;
select is((select status from public.student_referral_codes where code=(select code from phase71_state limit 1)),
  'replaced','code rotation preserves old code history');
select is((select count(*)::integer from public.student_referrals
  where id=(select referral_id from phase71_state where referral_id is not null limit 1)),1,
  'code rotation does not alter historical referral attribution');
update phase71_state set code_id=(select c.id from public.student_referral_codes c
  where c.owner_user_id='10000000-0000-4000-8000-000000000001' and c.status='active'),
  code=(select c.code from public.student_referral_codes c
    where c.owner_user_id='10000000-0000-4000-8000-000000000001' and c.status='active');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select is(public.admin_disable_referral_code(
  (select code_id from phase71_state limit 1),
  'Synthetic test of administrator code disable'),true,
  'administrator can disable a compromised replacement code');
reset role;
select is((select count(*)::integer from public.student_referral_codes
  where owner_user_id='10000000-0000-4000-8000-000000000001' and status='active'),0,
  'disabled code cannot remain active');
set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values('10000000-0000-4000-8000-000000000013','00000000-0000-0000-0000-000000000000',
  'authenticated','authenticated','student.disabled-referral@example.invalid','',null,'{}',
  jsonb_build_object('display_name','Synthetic Disabled Referral','zevunio_referral_code',(select code from phase71_state limit 1)),
  statement_timestamp(),statement_timestamp());
select is((select count(*)::integer from public.student_referrals where referred_user_id='10000000-0000-4000-8000-000000000013'),0,
  'disabled or replaced referral codes cannot attribute a new account');

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select is(public.admin_create_referral_reward_policy(150,statement_timestamp()+interval '1 day',
  'Future synthetic policy','Synthetic policy versioning test'),2,
  'administrator creates a future policy as an append-only new version');
reset role;
select is((select points_delta from public.z_points_ledger where transaction_type='referral_reward'
  and referral_id=(select referral_id from phase71_state where referral_id is not null limit 1)),100,
  'future policy changes do not rewrite an existing award');

reset role;
select * from finish();
rollback;

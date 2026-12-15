begin;
select plan(45);

-- Synthetic metadata only. No object bytes or real identity document are used.
update public.student_verifications
set document_path = '10000000-0000-4000-8000-000000000002/synthetic-test-document.pdf',
    retention_delete_at = now() + interval '1 day'
where user_id = '10000000-0000-4000-8000-000000000002';
insert into storage.objects(bucket_id, name, owner, owner_id, metadata)
values (
  'student-verification',
  '10000000-0000-4000-8000-000000000002/synthetic-test-document.pdf',
  '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000002',
  '{"mimetype":"application/pdf","size":42}'::jsonb
);

set local role anon;
select throws_ok(
  $$select * from public.active_opportunities$$,
  '42501', null,
  'anonymous users cannot query active opportunities'
);
select is(
  (select count(*)::integer from storage.objects where bucket_id='student-verification'),
  0,
  'anonymous direct storage API reads cannot retrieve verification objects'
);
reset role;
select is(
  (select count(*)::integer from pg_tables where schemaname='public' and tablename = any(array[
    'profiles','user_roles','colleges','academic_branches','student_profiles','student_verifications','organisations',
    'organisation_members','organiser_verifications','categories','interests','student_interests','opportunities',
    'opportunity_eligibility_groups','opportunity_eligibility','opportunity_submissions','saved_opportunities',
    'notifications','notification_preferences','reports','audit_logs'
  ]::name[]) and rowsecurity),
  21,
  'Row Level Security is enabled on every application table'
);
select is(
  (select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where p.prosecdef and n.nspname in ('public','private') and coalesce(array_to_string(p.proconfig,','),'') not like '%search_path=%'),
  0,
  'all security-definer functions pin an empty search path'
);
select is(
  (select count(*)::integer from storage.buckets where id in ('student-verification','organisation-verification','opportunity-banners') and public = false),
  3,
  'all configured buckets are private'
);
select is(
  (select count(*)::integer from pg_policies where schemaname='storage' and tablename='objects' and policyname='student_verification_read_own_or_reviewer' and roles=array['authenticated']::name[]),
  1,
  'verification document reads are limited to authenticated owner/reviewer policies'
);
select is(
  (select reloptions from pg_class where oid='public.active_opportunities'::regclass),
  array['security_invoker=true']::text[],
  'active opportunity views evaluate permissions as the invoking user'
);
select ok(
  not has_function_privilege('authenticated','public.expire_verifications()','execute')
  and not has_function_privilege('anon','public.expire_verifications()','execute'),
  'untrusted API roles cannot execute the privileged verification expiry function'
);

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select is((select count(*)::integer from public.active_opportunities),0,'unverified students cannot access the feed');
select is(
  (select count(*)::integer from storage.objects where bucket_id='student-verification'),
  1,
  'a student can read only their own retained verification object metadata'
);
select throws_ok(
  $$select document_path from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'$$,
  '42501', null,
  'verification object keys are not exposed through table reads'
);
select throws_ok(
  $$update public.student_verifications set status = 'approved' where user_id = '10000000-0000-4000-8000-000000000002'$$,
  'P0001', 'verification decisions and expiry are reviewer-managed',
  'a student cannot approve their own verification'
);
select throws_ok(
  $$update public.student_verifications set expires_at = now() + interval '10 years' where user_id = '10000000-0000-4000-8000-000000000002'$$,
  '42501', null,
  'students cannot edit verification expiry'
);
select throws_ok(
  $$insert into public.user_roles(user_id,role) values ('10000000-0000-4000-8000-000000000002','administrator')$$,
  '42501', null,
  'students cannot escalate privileged roles'
);
reset role;
select is((select status::text from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'),'pending_review','denied self-approval leaves the verification pending');
select is((select count(*)::integer from public.user_roles where user_id='10000000-0000-4000-8000-000000000002' and role='administrator'),'0'::integer,'denied role escalation leaves no admin role');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.active_opportunities),2,'verified students can discover active organiser and moderated student opportunities');
select is(
  (select count(*)::integer from storage.objects where bucket_id='student-verification'),
  0,
  'a verified student cannot retrieve another account verification object'
);
select is((select count(*)::integer from public.active_opportunities where id='50000000-0000-4000-8000-000000000002'),0,'expired opportunities are excluded even without a cleanup job');
select is((select count(*)::integer from public.active_opportunities where id='50000000-0000-4000-8000-000000000006'),1,'moderated student submissions become discoverable');
select is((select count(*)::integer from public.active_opportunities where id='50000000-0000-4000-8000-000000000001'),1,'matching college and branch eligibility passes');
select throws_ok(
  $$update public.student_profiles set verified_college_id='20000000-0000-4000-8000-000000000002' where user_id='10000000-0000-4000-8000-000000000001'$$,
  '42501', null,
  'students cannot update reviewer-approved academic attributes'
);
select lives_ok(
  $$update public.student_profiles set college_id='20000000-0000-4000-8000-000000000002', branch_id='21000000-0000-4000-8000-000000000003' where user_id='10000000-0000-4000-8000-000000000001'$$,
  'changing claimed profile values cannot change trusted verification snapshots'
);
select is((select count(*)::integer from public.active_opportunities where id='50000000-0000-4000-8000-000000000001'),1,'eligibility uses reviewer-approved attributes after a claimed affiliation change');
select is((select count(*)::integer from public.active_opportunities where id='50000000-0000-4000-8000-000000000003'),0,'cancelled opportunities are excluded');
select lives_ok(
  $$update public.profiles set display_name='Attempted Cross-Account Edit' where user_id='10000000-0000-4000-8000-000000000002'$$,
  'cross-account profile update affects no accessible rows'
);
select throws_ok(
  $$insert into public.opportunities(title,description,category_id,created_by,status,participation_format,country_code,registration_deadline,registration_url,source_url)
    values ('Student bypass attempt','Synthetic attempt to bypass review.','40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','published','online','IN',now()+interval '10 days','https://registration.example.invalid','https://source.example.invalid')$$,
  'P0001', 'student submissions require verified status, source URL, and moderation',
  'students cannot directly publish an opportunity'
);
select throws_ok(
  $$insert into public.audit_logs(actor_id,action,entity_type) values ('10000000-0000-4000-8000-000000000001','audit.forge','verification')$$,
  '42501', null,
  'ordinary users cannot insert audit entries'
);
select throws_ok(
  $$update public.audit_logs set action='audit.forge' where action='verification.status_changed'$$,
  '42501', null,
  'ordinary users cannot update audit entries'
);
select throws_ok(
  $$delete from public.audit_logs where action='verification.status_changed'$$,
  '42501', null,
  'ordinary users cannot delete audit entries'
);
reset role;
select is((select display_name from public.profiles where user_id='10000000-0000-4000-8000-000000000002'),'Fictional Student Two','cross-account denial preserves the persisted profile');
select is((select count(*)::integer from public.opportunities where title='Student bypass attempt'),0,'blocked direct publication leaves no persisted opportunity');
select is((select count(*)::integer from public.audit_logs where action='audit.forge'),0,'blocked audit insertion leaves no persisted log');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
select is((select count(*)::integer from public.active_opportunities),0,'revoked student verification blocks feed access');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000009';
select is((select count(*)::integer from public.active_opportunities),0,'an approved row with a past expiry cannot retain access');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000010';
select is((select count(*)::integer from public.active_opportunities where id='50000000-0000-4000-8000-000000000001'),0,'non-matching college and branch conditions exclude an opportunity');
reset role;
set local request.jwt.claim.sub = '';
set local role service_role;
select lives_ok($$select public.expire_verifications()$$,'trusted expiry job updates stale verification states');
reset role;
select is((select status::text from public.student_verifications where user_id='10000000-0000-4000-8000-000000000009'),'expired','expiry job records the expired state');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000005';
select throws_ok(
  $$select public.publish_organisation_opportunity('50000000-0000-4000-8000-000000000004')$$,
  '42501', 'verified publisher permission required for this draft',
  'unverified organisers cannot publish'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000008';
select lives_ok(
  $$update public.opportunities set title='Attempted foreign organisation edit' where id='50000000-0000-4000-8000-000000000001'$$,
  'another organisation cannot update the opportunity row'
);
select throws_ok(
  $$select public.publish_organisation_opportunity('50000000-0000-4000-8000-000000000003')$$,
  '42501', 'verified publisher permission required for this draft',
  'invalid lifecycle transitions are rejected'
);
reset role;
select is((select title from public.opportunities where id='50000000-0000-4000-8000-000000000001'),'Fictional Future Systems Hackathon','cross-organisation denial preserves the persisted opportunity');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000006';
select lives_ok(
  $$select public.review_student_verification('10000000-0000-4000-8000-000000000002','approved',now()+interval '1 year',null)$$,
  'moderators can approve a pending student verification'
);
reset role;
select is((select status::text from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'),'approved','moderation persists the decision');
select is((select reviewed_by from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'),'10000000-0000-4000-8000-000000000006'::uuid,'moderation records its reviewer');

select * from finish();
rollback;

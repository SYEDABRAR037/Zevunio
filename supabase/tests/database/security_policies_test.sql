begin;
select plan(230);

-- This rollback-only database suite explicitly provisions its synthetic
-- moderator as a verification reviewer, matching the administrator capability
-- workflow. Ordinary moderators remain unable to review identity evidence.
insert into private.verification_reviewer_assignments(user_id,granted_by)
values('10000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000007')
on conflict do nothing;

-- Stabilize only the fictional directory fixtures inside this rollback-only
-- test transaction. This does not change the local development records.
update public.student_verifications
set status='pending_review', submitted_at=statement_timestamp()-interval '1 day', reviewed_at=null,
  reviewed_by=null, expires_at=null, rejection_reason_code=null,
  document_path='10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000004.jpg',
  retention_delete_at=statement_timestamp()+interval '7 days', updated_at=statement_timestamp()
where user_id='10000000-0000-4000-8000-000000000002';
update public.student_verifications
set status='expired', submitted_at=statement_timestamp()-interval '1 year', reviewed_at=statement_timestamp()-interval '1 year',
  reviewed_by='10000000-0000-4000-8000-000000000006', expires_at=statement_timestamp()-interval '1 day',
  rejection_reason_code=null, updated_at=statement_timestamp()
where user_id='10000000-0000-4000-8000-000000000009';
update public.student_verifications
set status='approved', submitted_at=statement_timestamp()-interval '2 days', reviewed_at=statement_timestamp()-interval '1 day',
  reviewed_by='10000000-0000-4000-8000-000000000006', expires_at=statement_timestamp()+interval '1 year',
  rejection_reason_code=null, updated_at=statement_timestamp()
where user_id='10000000-0000-4000-8000-000000000010';
update public.student_profiles sp set course_id=c.id,branch_id=b.id,education_level=c.education_level
from public.academic_courses c join public.academic_branches b on b.course_id=c.id and b.college_id is null
where sp.user_id='10000000-0000-4000-8000-000000000002' and c.code='bdes' and b.name='Communication Design';
insert into public.student_profiles(user_id)
values ('10000000-0000-4000-8000-000000000009')
on conflict (user_id) do nothing;

-- Synthetic metadata only. No object bytes or real identity document are used.
update public.student_verifications
set document_path = '10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000004.jpg',
    retention_delete_at = now() + interval '1 day'
where user_id = '10000000-0000-4000-8000-000000000002';
update public.student_verifications
set submission_token = '70000000-0000-4000-8000-000000000009',
    submission_started_at = now() - interval '11 minutes',
    submission_object_path = '10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000006.jpg'
where user_id = '10000000-0000-4000-8000-000000000002';
insert into storage.objects(bucket_id, name, owner, owner_id, metadata)
select 'student-verification',
  '10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000004.jpg',
  '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000002',
  '{"mimetype":"image/jpeg","size":42}'::jsonb
where not exists (
  select 1 from storage.objects
  where bucket_id='student-verification'
    and name='10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000004.jpg'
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
    'profiles','user_roles','colleges','academic_branches','academic_courses','indian_states','student_profiles','student_verifications','organisations',
    'organisation_members','organiser_verifications','categories','interests','student_interests','opportunities',
    'opportunity_eligibility_groups','opportunity_eligibility','opportunity_submissions','saved_opportunities',
    'notifications','notification_preferences','reports','audit_logs','college_requests','college_aliases','academic_programme_requests',
    'interest_categories','opportunity_types','student_custom_interests','student_discovery_preferences','student_opportunity_preferences',
    'skills','student_profile_skills','student_social_profiles','opportunity_interests','opportunity_skills',
    'organisation_invitations','opportunity_revisions','organisation_opportunity_analytics_daily','opportunity_moderation_history',
    'platform_restrictions','moderation_cases','moderation_case_reports','moderation_case_notes','moderation_decisions','moderation_appeals'
  ]::name[]) and rowsecurity),
  46,
  'Row Level Security is enabled on every application table'
);
select is(
  (select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where p.prosecdef and n.nspname in ('public','private') and coalesce(array_to_string(p.proconfig,','),'') not like '%search_path=%'),
  0,
  'all security-definer functions pin an empty search path'
);
select ok(
  not (select p.prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='get_opportunity_dashboard')
  and has_function_privilege('authenticated','public.get_opportunity_dashboard()','execute')
  and not has_function_privilege('anon','public.get_opportunity_dashboard()','execute'),
  'the dashboard section RPC is invoker-only and unavailable to anonymous clients'
);
select is(
  (select count(*)::integer from storage.buckets where id in ('student-verification','organisation-verification','opportunity-banners') and public = false),
  3,
  'all configured buckets are private'
);
select is(
  (select count(*)::integer from storage.buckets where id in ('student-verification','organisation-verification')
    and file_size_limit=5242880 and allowed_mime_types=array['image/jpeg','image/png','image/webp']),
  2,
  'verification buckets accept only bounded JPEG, PNG and WebP images'
);
select is(
  (select reviewed_document_days::integer * 100 + unreviewed_document_days::integer
   from private.verification_retention_policy where singleton),
  730,
  'the provisional reviewed and unreviewed retention defaults are 7 and 30 days'
);
select ok(
  (select count(*)::integer = 1 from private.verification_document_cleanup
   where bucket_id='student-verification'
     and object_path='10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000004.jpg'
     and status='queued' and run_after > statement_timestamp()),
  'verification metadata schedules the private object for retention cleanup'
);
select ok(
  not has_table_privilege('authenticated','private.verification_document_cleanup','select')
  and not has_table_privilege('authenticated','private.verification_retention_policy','update')
  and not has_table_privilege('anon','private.verification_document_cleanup','select'),
  'ordinary API roles cannot read or change cleanup queue and policy data'
);
select ok(
  has_function_privilege('service_role','public.claim_verification_document_cleanup(integer)','execute')
  and has_function_privilege('service_role','public.complete_verification_document_cleanup(uuid,uuid)','execute')
  and has_function_privilege('service_role','public.fail_verification_document_cleanup(uuid,uuid,text)','execute')
  and has_function_privilege('service_role','public.schedule_stale_verification_upload_cleanup()','execute')
  and not has_function_privilege('authenticated','public.claim_verification_document_cleanup(integer)','execute')
  and not has_function_privilege('anon','public.claim_verification_document_cleanup(integer)','execute'),
  'only the trusted maintenance service can claim and complete cleanup work'
);
select ok(
  exists(select 1 from public.student_interests where user_id='10000000-0000-4000-8000-000000000001' and interest_id='41000000-0000-4000-8000-000000000001')
  and exists(select 1 from public.student_interests where user_id='10000000-0000-4000-8000-000000000001' and interest_id='41000000-0000-4000-8000-000000000003'),
  'existing students keep their selected interest IDs through the catalog migration'
);
set local request.jwt.claim.role = 'service_role';
select is(public.schedule_stale_verification_upload_cleanup(), 1, 'the maintenance scheduler queues expired upload reservations');
set local request.jwt.claim.role = 'authenticated';
select ok(
  (select count(*)::integer = 1 from private.verification_document_cleanup
   where object_path='10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000006.jpg'
     and bucket_id='student-verification' and status='queued'),
  'an abandoned object path remains in the retryable private cleanup queue'
);
select ok(
  (select submission_token is null and submission_started_at is null and submission_object_path is null
   from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'),
  'stale upload reservations are released after their object is queued'
);
select is(
  (select count(*)::integer from pg_policies where schemaname='storage' and tablename='objects'
    and (coalesce(qual,'') || coalesce(with_check,'')) ~ '(student-verification|organisation-verification)'),
  0,
  'verification objects have no direct user Storage policies'
);
select ok(
  not has_table_privilege('authenticated','public.student_verifications','insert')
  and not has_table_privilege('authenticated','public.student_verifications','update')
  and not has_table_privilege('authenticated','public.organiser_verifications','insert')
  and not has_table_privilege('authenticated','public.organiser_verifications','update'),
  'authenticated users have no direct verification submission or decision grants'
);
select ok(
  has_function_privilege('service_role','public.reserve_student_verification_upload(uuid,uuid,text)','execute')
  and has_function_privilege('service_role','public.record_student_verification_upload(uuid,uuid,text)','execute')
  and has_function_privilege('service_role','public.release_student_verification_upload(uuid,uuid,boolean)','execute')
  and has_function_privilege('service_role','public.reserve_organisation_verification_upload(uuid,uuid,uuid,text)','execute')
  and has_function_privilege('service_role','public.record_organisation_verification_upload(uuid,uuid,uuid,text)','execute')
  and has_function_privilege('service_role','public.release_organisation_verification_upload(uuid,uuid,boolean)','execute')
  and not has_function_privilege('authenticated','public.reserve_student_verification_upload(uuid,uuid,text)','execute')
  and not has_function_privilege('anon','public.reserve_student_verification_upload(uuid,uuid,text)','execute'),
  'only the trusted server role can reserve or persist verification uploads'
);
select is(
  (select count(*)::integer from pg_policies where schemaname='public' and tablename='profiles' and policyname='profile_reviewer_read'),
  1,
  'reviewer access to student display names is explicitly scoped by a reviewer RLS policy'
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
  0,
  'a student cannot retrieve verification files through direct Storage access'
);
select throws_ok(
  $$select document_path from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'$$,
  '42501', null,
  'verification object keys are not exposed through table reads'
);
select throws_ok(
  $$update public.student_verifications set status = 'approved' where user_id = '10000000-0000-4000-8000-000000000002'$$,
  '42501', null,
  'a student cannot approve their own verification'
);
select throws_ok(
  $$select public.review_student_verification('10000000-0000-4000-8000-000000000002','approved',now()+interval '1 year',null)$$,
  '42501', null,
  'a student cannot invoke the reviewer approval RPC'
);
select throws_ok(
  $$select * from public.claim_verification_document_cleanup(1)$$,
  '42501', null,
  'ordinary students cannot claim privileged document cleanup jobs'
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
select throws_ok(
  $$select public.reserve_student_verification_upload('10000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000005.jpg')$$,
  '42501', null,
  'students cannot call the trusted upload persistence function directly'
);
reset role;
select is((select status::text from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'),'pending_review','denied self-approval leaves the verification pending');
select is((select count(*)::integer from public.user_roles where user_id='10000000-0000-4000-8000-000000000002' and role='administrator'),'0'::integer,'denied role escalation leaves no admin role');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.active_opportunities
  where id in ('50000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000006')),
  2,'verified students can discover the expected active organiser and moderated student fixtures');
select is((public.student_profile_completion()->>'complete')::boolean,true,'student profile completion is calculated from validated stored data');
select ok(private.can_discover_opportunities(),'a currently verified student with a complete profile passes the database discovery gate');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select is(
  public.admin_student_profile('10000000-0000-4000-8000-000000000001')->'missing_profile_fields',
  '[]'::jsonb,
  'the administrator profile identifies a fully completed verified profile'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.save_student_profile_details('','','','','',null,array[]::text[],array[]::uuid[],array[]::text[],array[]::uuid[])$$,
  'a student may clear required details while editing a private draft'
);
select is((public.student_profile_completion()->>'complete')::boolean,false,'clearing required profile values immediately recalculates the profile as incomplete');
select is((select count(*)::integer from public.active_opportunities),0,'clearing required profile values immediately removes dashboard feed access');
reset role;
update public.profiles set display_name='Fictional Student One',bio='Synthetic student profile used only for local database security tests.' where user_id='10000000-0000-4000-8000-000000000001';
insert into public.student_profile_skills(user_id,skill_id) select '10000000-0000-4000-8000-000000000001',id from public.skills where name='Python';
insert into public.student_interests(user_id,interest_id) values
  ('10000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000003');
update public.student_social_profiles set linkedin_url='https://linkedin.com/in/fictional-student-one',
  instagram_url='https://instagram.com/fictional_student_one/',github_url='https://github.com/fictional-student-one'
where user_id='10000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.active_opportunities where id in (
  '50000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000006'
)),2,'restoring valid mandatory profile fields restores access to the two eligible baseline fixture listings');
select ok(exists(select 1 from public.search_opportunities(p_opportunity_id=>'50000000-0000-4000-8000-000000000001',p_page_size=>1) s
  where s.id='50000000-0000-4000-8000-000000000001' and s.registration_state='open'),
  'verified students can search and open a currently eligible listing');
select ok(exists(select 1 from public.search_opportunities(p_query=>'Fictional Future Systems',p_page_size=>10) s
  where s.id='50000000-0000-4000-8000-000000000001'),
  'server-side opportunity search matches listing titles');
select is((select count(*)::integer from public.search_opportunities(p_opportunity_id=>'50000000-0000-4000-8000-000000000001',p_paid_only=>true)),0,
  'paid-only filter excludes the free synthetic listing');
select is((select count(*)::integer from public.search_opportunities(p_opportunity_id=>'50000000-0000-4000-8000-000000000001',p_free_only=>true)),1,
  'free-only filter includes the free synthetic listing');
select is((select count(*)::integer from public.search_opportunities(p_opportunity_id=>'50000000-0000-4000-8000-000000000001',
  p_registration_deadline_from=>now()+interval '40 days',p_registration_deadline_to=>now()+interval '50 days')),1,
  'registration deadline range includes a listing inside the requested interval');
select is((select count(*)::integer from public.search_opportunities(p_opportunity_id=>'50000000-0000-4000-8000-000000000001',
  p_registration_deadline_from=>now()+interval '60 days')),0,
  'registration deadline range excludes listings outside the requested interval');
select throws_ok($$select * from public.search_opportunities(p_registration_deadline_from=>now()+interval '5 days',p_registration_deadline_to=>now())$$,
  'P0001','invalid registration deadline range','opportunity search rejects an inverted deadline range');
select is((select count(*)::integer from public.search_opportunities(p_opportunity_id=>'50000000-0000-4000-8000-000000000002',p_page_size=>1)),0,
  'search excludes registration-expired listings without a cleanup job');
select is(
  (select array_agg(d.id order by d.section_position) from public.get_opportunity_dashboard() d where d.section='recommended'),
  (select array_agg(s.id order by s.score desc,s.published_at desc,s.id) from public.search_opportunities(p_sort=>'recommended',p_page_size=>6) s),
  'the combined dashboard Radar section matches the authenticated search result'
);
select is(
  (select array_agg(d.id order by d.section_position) from public.get_opportunity_dashboard() d where d.section='closing'),
  (select array_agg(s.id order by s.registration_deadline,s.published_at desc,s.id) from public.search_opportunities(p_sort=>'closing',p_page_size=>3) s),
  'the combined dashboard closing section matches the authenticated search result'
);
select is(
  (select array_agg(d.id order by d.section_position) from public.get_opportunity_dashboard() d where d.section='recent'),
  (select array_agg(s.id order by s.published_at desc,s.id) from public.search_opportunities(p_sort=>'recent',p_page_size=>3) s),
  'the combined dashboard recent section matches the authenticated search result'
);
select is(
  (select array_agg(d.id order by d.section_position) from public.get_opportunity_dashboard() d where d.section='upcoming'),
  (select array_agg(s.id order by s.starts_at asc nulls last,s.published_at desc,s.id) from public.search_opportunities(p_sort=>'upcoming',p_page_size=>3) s),
  'the combined dashboard upcoming section matches the authenticated search result'
);
select is((select count(*)::integer from public.search_opportunities(p_opportunity_id=>'50000000-0000-4000-8000-000000000003',p_page_size=>1)),0,
  'search excludes cancelled listings');
select throws_ok($$select * from public.search_opportunities(p_page_size=>51)$$,'P0001','invalid pagination limits',
  'opportunity search rejects unbounded page sizes');
select ok(private.is_safe_external_https_url('https://events.example.invalid/register')
  and not private.is_safe_external_https_url('http://events.example.invalid/register'),
  'registration destinations require HTTPS');
set local request.jwt.claim.sub='';
reset role;
insert into public.opportunity_eligibility_groups(id,opportunity_id,criterion,operator)
  values('52000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000001','education_level','include');
insert into public.opportunity_eligibility(id,group_id,opportunity_id,education_level)
  values('53000000-0000-4000-8000-000000000003','52000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000001','undergraduate');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select ok(private.is_student_eligible_for_opportunity('50000000-0000-4000-8000-000000000001'),
  'education-level-only restrictions are valid and match the reviewer-approved academic level');
select throws_ok($$update public.opportunities set status='published' where id='50000000-0000-4000-8000-000000000005'$$,'42501',null,
  'a student cannot publish their own pending opportunity with a direct table update');
select is((select status::text from public.opportunities where id='50000000-0000-4000-8000-000000000005'),'pending_review',
  'denied student publication leaves the opportunity pending moderation');
set local role anon;
select throws_ok($$select * from public.search_opportunities()$$,'42501',null,'anonymous users cannot call the protected search function');
reset role;

set local request.jwt.claim.sub='';
insert into storage.objects(bucket_id,name,owner,owner_id,metadata) values
  ('opportunity-banners','30000000-0000-4000-8000-000000000001/phase4-published-banner.webp','10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000004','{"mimetype":"image/webp","size":24}'::jsonb),
  ('opportunity-banners','10000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000099.webp','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{"mimetype":"image/webp","size":24}'::jsonb)
on conflict do nothing;
update public.opportunities set banner_path='30000000-0000-4000-8000-000000000001/phase4-published-banner.webp'
  where id='50000000-0000-4000-8000-000000000001';
update public.opportunities set banner_path='10000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000099.webp'
  where id='50000000-0000-4000-8000-000000000005';
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is((select count(*)::integer from storage.objects where bucket_id='opportunity-banners' and name='30000000-0000-4000-8000-000000000001/phase4-published-banner.webp'),1,
  'verified eligible students can retrieve a published opportunity banner');
select is((select count(*)::integer from storage.objects where bucket_id='opportunity-banners' and name='10000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000099.webp'),1,
  'a student can retrieve only their own pending submission poster');
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select is((select count(*)::integer from storage.objects where bucket_id='opportunity-banners' and name='10000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000099.webp'),0,
  'another student cannot retrieve a private pending submission poster');
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select is((select count(*)::integer from storage.objects where bucket_id='opportunity-banners' and name='10000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000099.webp'),1,
  'authorised reviewers can inspect pending submission posters');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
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
select throws_ok(
  $$update public.student_profiles set college_id='20000000-0000-4000-8000-000000000002', branch_id='21000000-0000-4000-8000-000000000003' where user_id='10000000-0000-4000-8000-000000000001'$$,
  '42501', null,
  'student academic claims can only change through the validated onboarding function'
);
select is(
  (select count(*)::integer from public.active_opportunities where id='50000000-0000-4000-8000-000000000001'),
  1,
  'denied direct academic edits preserve verified eligibility'
);
select is((select count(*)::integer from public.active_opportunities where id='50000000-0000-4000-8000-000000000001'),1,'eligibility remains based on reviewer-approved attributes after a denied edit');
select is((select count(*)::integer from public.active_opportunities where id='50000000-0000-4000-8000-000000000003'),0,'cancelled opportunities are excluded');
select throws_ok(
  $$update public.profiles set display_name='Attempted Cross-Account Edit' where user_id='10000000-0000-4000-8000-000000000002'$$,
  '42501', null,
  'column privileges reject a cross-account profile update'
);
reset role;
select is((select count(*)::integer from public.profiles where user_id='10000000-0000-4000-8000-000000000002' and display_name='Fictional Student Two'),1,
  'denied cross-account profile update leaves persisted account data unchanged');
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select throws_ok(
  $$insert into public.opportunities(title,description,category_id,created_by,status,participation_format,country_code,registration_deadline,registration_url,source_url)
    values ('Student bypass attempt','Synthetic attempt to bypass review.','40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','published','online','IN',now()+interval '10 days','https://registration.example.invalid','https://source.example.invalid')$$,
  'P0001', 'student submissions require a complete verified student profile, safe source URL, and moderation',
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
select throws_ok(
  $$update public.organiser_verifications set status='pending_review' where organisation_id='30000000-0000-4000-8000-000000000002'$$,
  '42501', null,
  'unverified organisation members cannot submit verification rows directly'
);
select throws_ok(
  $$select public.review_organisation_verification('30000000-0000-4000-8000-000000000002','approved',now()+interval '1 year',null)$$,
  '42501', 'verification reviewer permission required',
  'an unverified organiser cannot invoke the reviewer approval RPC'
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
  $$select public.review_student_verification_v2('10000000-0000-4000-8000-000000000002','approved',now()+interval '1 year',null,null,false,null)$$,
  'moderators can approve a pending student verification'
);
reset role;
select is((select status::text from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'),'approved','moderation persists the decision');
select is((select reviewed_by from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'),'10000000-0000-4000-8000-000000000006'::uuid,'moderation records its reviewer');


set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.submit_college_request('Zevunio Synthetic College Request Test','Karnataka','Mysuru','https://college-request-test.example.invalid')$$,
  'a student can request a missing college for moderation'
);
select is(
  (select count(*)::integer from public.college_requests where requester_id='10000000-0000-4000-8000-000000000001' and status='pending_review'),
  1,
  'college requests remain pending until an authorised review'
);
select throws_ok(
  $$select public.submit_college_request('Another Fictional College','Karnataka','Mysuru',null)$$,
  'P0001', 'a college request was already submitted recently',
  'concurrent and repeated college requests are throttled per account'
);
select throws_ok(
  $$update public.college_requests set status='accepted' where requester_id='10000000-0000-4000-8000-000000000001'$$,
  '42501', null,
  'students cannot accept their own college request'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
select is((select count(*)::integer from public.college_requests),0,'another student cannot read a college request');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.save_student_onboarding('Fictional Student One','20000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000003',2::smallint,2028::smallint,array['41000000-0000-4000-8000-000000000001']::uuid[],true)$$,
  'verified students can submit changed academic claims through onboarding'
);
reset role;
select is(
  (select count(*)::integer from public.student_profiles where user_id='10000000-0000-4000-8000-000000000001'
    and verified_college_id='20000000-0000-4000-8000-000000000001' and academic_reverification_required_at is not null),
  1,
  'changed claims preserve the approved snapshot and require reverification'
);
select is(
  (select count(*)::integer from public.audit_logs where actor_id='10000000-0000-4000-8000-000000000001'
    and action='student.academic_reverification_required' and metadata='{"source":"student_onboarding"}'::jsonb),
  1,
  'academic reverification audit event contains no student academic values'
);
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.active_opportunities),0,'academic changes immediately gate the protected opportunity feed');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.save_student_onboarding('Fictional Student Two Onboarded','20000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000002',2::smallint,2029::smallint,array['41000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000002']::uuid[],true)$$,
  'an unverified student can save onboarding without receiving feed access'
);
select is(
  (select count(*)::integer from public.profiles p join public.student_profiles sp on sp.user_id=p.user_id
    where p.user_id='10000000-0000-4000-8000-000000000002' and p.display_name='Fictional Student Two Onboarded'
      and sp.adult_pilot_attested_at is not null
      and (select count(*) from public.student_interests si where si.user_id=sp.user_id)=2),
  1,
  'student profile and selected interests persist without collecting a date of birth'
);
select lives_ok(
  $$select public.create_organisation_application('Synthetic Onboarding Club','student_club','contact@club.example.invalid','https://club.example.invalid','Synthetic Representative','20000000-0000-4000-8000-000000000001')$$,
  'a student can create a moderation-pending organisation application'
);
select throws_ok(
  $$select public.create_organisation_application('Another Synthetic Club','student_club','contact@club.example.invalid','https://club.example.invalid','Synthetic Representative','20000000-0000-4000-8000-000000000001')$$,
  'P0001', 'an organisation application was already submitted recently',
  'repeat organisation applications are throttled per account'
);
reset role;
select is(
  (select count(*)::integer from public.organisations o join public.organisation_members m on m.organisation_id=o.id
    where o.name='Synthetic Onboarding Club' and m.user_id='10000000-0000-4000-8000-000000000002' and m.permission='owner'),
  1,
  'the applicant receives owner membership only for the new organisation'
);
select is(
  (select count(*)::integer from public.organisations o join public.organiser_verifications v on v.organisation_id=o.id
    where o.name='Synthetic Onboarding Club' and v.status='not_submitted'
      and v.official_email='contact@club.example.invalid' and v.organisation_type='student_club'),
  1,
  'organiser verification metadata is retained privately in a not-submitted state'
);
select is(
  (select count(*)::integer from public.audit_logs a join public.organisations o on o.id=a.entity_id
    where o.name='Synthetic Onboarding Club' and a.action='organisation.application_created'
      and a.actor_id='10000000-0000-4000-8000-000000000002' and a.metadata='{}'::jsonb),
  1,
  'organisation application audit event records only the actor and organisation id'
);
select is(
  (select count(*)::integer from public.user_roles where user_id='10000000-0000-4000-8000-000000000002' and role='organiser'),
  0,
  'organiser onboarding does not escalate the applicant role'
);
set local role anon;
set local request.jwt.claim.sub = '';
select throws_ok(
  $$select public.create_organisation_application('Foreign Organisation','company','contact@foreign.example.invalid','https://foreign.example.invalid','Foreign Representative',null)$$,
  '42501', null,
  'anonymous visitors cannot create organiser applications'
);
reset role;

-- The worker's completion RPC is called only after its Storage API check succeeds.
-- This transaction tests row/queue coordination and is rolled back below.
set local request.jwt.claim.sub = '';
update public.student_verifications set status='pending_review', reviewed_at=null, reviewed_by=null,
  expires_at=null, rejection_reason_code=null where user_id='10000000-0000-4000-8000-000000000002';
update public.student_verifications set retention_delete_at = now() - interval '1 minute'
where user_id='10000000-0000-4000-8000-000000000002';
set local request.jwt.claim.role = 'service_role';
create temporary table claimed_retention_jobs as
select * from public.claim_verification_document_cleanup(100);
set local request.jwt.claim.role = 'authenticated';
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000006';
select throws_ok(
  $$select public.review_student_verification_v2(
    '10000000-0000-4000-8000-000000000002','approved',now()+interval '1 year',null,null,false,null
  )$$,
  '55P03', 'verification document cleanup is in progress',
  'review cannot race an active document deletion lease'
);
set local request.jwt.claim.role = 'service_role';
set local request.jwt.claim.sub = '';
select lives_ok(
  $$select public.complete_verification_document_cleanup(
    (select job_id from claimed_retention_jobs where object_path='10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000004.jpg'),
    (select claim_token from claimed_retention_jobs where object_path='10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000004.jpg')
  )$$,
  'a confirmed cleanup clears only the matching verification reference'
);
select is((select status::text from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'),
  'expired','an unreviewed verification expires after its document is removed');
select is((select document_path from public.student_verifications where user_id='10000000-0000-4000-8000-000000000002'),
  null::text,'completed cleanup clears the stored object reference');

set local role anon;
select throws_ok(
  $$select * from public.search_colleges('Example Fictional Institute',12,0)$$,
  '42501', null,
  'anonymous users cannot execute authenticated directory search'
);
reset role;
select ok(
  not has_table_privilege('authenticated','public.college_aliases','insert')
  and not has_table_privilege('authenticated','public.college_aliases','update')
  and not has_table_privilege('authenticated','public.college_aliases','delete'),
  'students can read verified aliases but cannot modify directory aliases'
);
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select is(
  (select count(*)::integer from public.search_colleges('Example Fictional Institute',12,0) where id='20000000-0000-4000-8000-000000000001'),
  1,
  'an unverified student can find the synthetic institution fixture by name'
);
select is(
  (select count(*)::integer from public.search_colleges('EFI',12,0) where id='20000000-0000-4000-8000-000000000001'),
  1,
  'an unverified student can find the synthetic institution fixture through its seeded alias'
);
select ok(
  exists (select 1 from public.search_colleges('Bengaluru',20,0) where name='Example Fictional Institute' and city='Bengaluru' and state='Karnataka'),
  'directory search matches institution city without loading the full directory'
);
select ok(
  exists (select 1 from public.search_academic_branches('Bachelor of Commerce','20000000-0000-4000-8000-000000000001') where is_general),
  'unverified students can search the labelled general programme directory'
);
select throws_ok(
  $$select public.review_college_request('90000000-0000-4000-8000-000000000009','rejected',null,null,'college',null)$$,
  '42501', null,
  'students cannot approve or reject institution requests'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.submit_college_request('Fictional Approved Directory Entry','Karnataka','Mysuru',null)$$,
  'a student can submit a second distinct institution request'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000006';
select lives_ok(
  $$select public.review_college_request((select id from public.college_requests where proposed_name='Fictional Approved Directory Entry'),'accepted','https://directory.example.invalid/approved',null,'college','synthetic source check')$$,
  'an authorised reviewer can approve a request after supplying an HTTPS source'
);
reset role;
select is(
  (select count(*)::integer from public.colleges where name='Fictional Approved Directory Entry' and source_license_status='permission-review-required'),
  1,
  'reviewed institutions retain provenance and a pending license-review marker'
);
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
select lives_ok(
  $$select public.submit_college_request('Fictional Merge Directory Entry','Karnataka','Bengaluru',null)$$,
  'a separate student can submit an institution request for merging'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000006';
select lives_ok(
  $$select public.review_college_request((select id from public.college_requests where proposed_name='Fictional Merge Directory Entry'),'accepted',null,'20000000-0000-4000-8000-000000000001','college','duplicate of existing synthetic test record')$$,
  'an authorised reviewer can merge a request into an existing institution'
);
reset role;
select is(
  (select merged_into_college_id from public.college_requests where proposed_name='Fictional Merge Directory Entry'),
  '20000000-0000-4000-8000-000000000001'::uuid,
  'the merge decision is persisted against the chosen directory record'
);
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000006';
select lives_ok(
  $$select public.review_college_request((select id from public.college_requests where proposed_name='Zevunio Synthetic College Request Test'),'rejected',null,null,'college','synthetic rejection fixture')$$,
  'an authorised reviewer can reject a pending institution request'
);
reset role;
select is((select status from public.college_requests where proposed_name='Zevunio Synthetic College Request Test'),'rejected','the rejection decision is persisted');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.submit_academic_programme_request('20000000-0000-4000-8000-000000000001','Synthetic Robotics Programme','engineering')$$,
  'an unverified student can request a missing institution programme'
);
select is(
  (select status from public.academic_programme_requests where proposed_name='Synthetic Robotics Programme'),
  'pending_review',
  'a requested programme stays pending and is not automatically added'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
select throws_ok(
  $$select public.submit_academic_programme_request('20000000-0000-4000-8000-000000000001','Synthetic Robotics Programme','engineering')$$,
  'P0001', 'a matching programme request is already under review',
  'another student cannot create a duplicate pending programme request'
);
select is(
  (select count(*)::integer from public.academic_programme_requests where proposed_name='Synthetic Robotics Programme'),
  0,
  'a different student cannot read another account programme request'
);
select throws_ok(
  $$select public.review_academic_programme_request((select id from public.academic_programme_requests where proposed_name='Synthetic Robotics Programme'),'rejected',null,null,null)$$,
  '42501', null,
  'students cannot review programme requests'
);
reset role;
set local role anon;
select throws_ok(
  $$select * from public.academic_programme_requests$$,
  '42501', null,
  'anonymous users cannot read programme requests'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000006';
select lives_ok(
  $$select public.review_academic_programme_request((select id from public.academic_programme_requests where proposed_name='Synthetic Robotics Programme'),'accepted','https://directory.example.invalid/synthetic-robotics',4::smallint,'synthetic source review')$$,
  'an authorised reviewer can approve a programme with a source and duration'
);
reset role;
select is(
  (select b.source_url from public.academic_programme_requests r join public.academic_branches b on b.id=r.resulting_branch_id where r.proposed_name='Synthetic Robotics Programme'),
  'https://directory.example.invalid/synthetic-robotics',
  'approved programme provenance is stored on the institution-specific option'
);
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000006';
select throws_ok(
  $$select public.review_academic_programme_request((select id from public.academic_programme_requests where proposed_name='Synthetic Robotics Programme'),'rejected',null,null,null)$$,
  'P0001', 'programme request is no longer pending',
  'a completed programme request cannot be decided twice'
);
reset role;
select ok(
  not has_table_privilege('authenticated','public.academic_programme_requests','insert')
  and not has_table_privilege('authenticated','public.academic_programme_requests','update')
  and not has_table_privilege('authenticated','public.academic_programme_requests','delete'),
  'programme requests can only be changed through restricted functions'
);

select is((select count(*)::integer from public.indian_states),36,'the searchable state directory contains all 28 states and eight union territories');
select is((select count(*)::integer from public.academic_courses where is_active),89,'the general course and stream directory contains its seeded active options');
select is((select count(*)::integer from public.academic_branches where is_active and course_id is not null and not is_course_legacy_alias),281,'course specialisations remain separately managed from legacy branches, including added general options');
select ok(
  (select count(*)=14 and bool_and(education_level='higher_secondary') from public.academic_courses where course_kind='higher_secondary_stream'),
  'higher-secondary streams use a distinct education level'
);
select ok(
  exists(select 1 from pg_constraint where conrelid='public.student_profiles'::regclass
    and pg_get_constraintdef(oid) ilike '%academic_year <= 8%'),
  'stored academic year support through year eight remains available for accurate legacy records'
);
select ok(
  (select course_kind='professional' and education_level='professional' from public.academic_courses where code='ca'),
  'professional qualifications are distinguished from academic degrees'
);
select ok(
  (select count(*)>=20 from public.academic_branches b join public.academic_courses c on c.id=b.course_id where c.code='btech' and b.is_active and not b.is_course_legacy_alias),
  'B.Tech has a course-specific specialisation directory'
);
select ok(
  exists(select 1 from public.academic_branches b join public.academic_courses c on c.id=b.course_id where c.code='bcom' and b.name='Accounting' and b.is_active)
  and exists(select 1 from public.academic_branches b join public.academic_courses c on c.id=b.course_id where c.code='bcom' and b.name='Taxation' and b.is_active),
  'commerce courses include relevant accounting and taxation choices'
);
select ok(
  not has_column_privilege('authenticated','public.student_profiles','custom_institution_name','UPDATE')
  and not has_column_privilege('authenticated','public.student_profiles','custom_institution_state','UPDATE')
  and not has_column_privilege('authenticated','public.student_profiles','verified_education_level','UPDATE'),
  'student-claimed and reviewer-approved academic fields are not directly writable through the API'
);
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
select lives_ok(
  $$select public.save_student_onboarding_draft_v2(
    p_display_name=>'Fictional Student Three'::text,p_college_id=>null::uuid,
    p_course_id=>(select id from public.academic_courses where code='stream-science'),p_branch_id=>null::uuid,
    p_academic_year=>1::smallint,p_graduation_year=>(extract(year from current_date)::integer+1)::smallint,p_programme_duration_years=>2::smallint,
    p_custom_course_name=>null::text,p_custom_specialisation_name=>null::text,p_custom_institution_name=>'Synthetic Unverified School'::text,
    p_custom_institution_type=>'school'::text,p_custom_institution_state=>'Karnataka'::text,p_custom_institution_city=>'Mangaluru'::text,
    p_custom_institution_website=>null::text,p_interest_ids=>array[]::uuid[])$$,
  'an unverified student can save a custom institution and higher-secondary draft'
);
select throws_ok(
  $$update public.student_profiles set custom_institution_name='Spoofed Canonical College' where user_id=auth.uid()$$,
  '42501', null,
  'a student cannot directly edit institution claims after saving onboarding'
);
select throws_ok(
  $$update public.student_profiles set custom_institution_name='Cross Account Spoof' where user_id='10000000-0000-4000-8000-000000000002'$$,
  '42501', null,
  'a student cannot directly edit another student institution claim'
);
select throws_ok(
  $$select public.review_student_verification_v2(auth.uid(),'approved',statement_timestamp()+interval '1 year',null,null,false,null)$$,
  '42501', null,
  'a student cannot approve their own verification through the reviewer RPC'
);
reset role;
select ok(
  (select custom_institution_name='Synthetic Unverified School' and college_id is null and verified_college_id is null
    and education_level='higher_secondary' and academic_year=1 and verified_education_level is null
   from public.student_profiles where user_id='10000000-0000-4000-8000-000000000003'),
  'custom institution claims stay unverified and Class 11 is not represented as an undergraduate year'
);
select is(
  (select count(*)::integer from public.colleges where lower(name)=lower('Synthetic Unverified School')),
  0,
  'student-entered institutions are not automatically added to the shared directory'
);
select ok(to_regclass('public.college_requests') is not null,'historical institution request records remain available for audit and reviewer history');
update public.student_profiles set education_level='doctoral',course_id=(select id from public.academic_courses where code='phd'),programme_duration_years=8,academic_year=5
where user_id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.save_student_onboarding_draft_v2(
    p_display_name=>'Fictional Student Two Onboarded'::text,p_college_id=>'20000000-0000-4000-8000-000000000001'::uuid,
    p_course_id=>(select id from public.academic_courses where code='phd'),
    p_branch_id=>(select b.id from public.academic_branches b join public.academic_courses c on c.id=b.course_id where c.code='phd' and b.name='General' limit 1),
    p_academic_year=>5::smallint,p_graduation_year=>(extract(year from current_date)::integer+3)::smallint,p_programme_duration_years=>8::smallint,
    p_custom_course_name=>null::text,p_custom_specialisation_name=>null::text,p_custom_institution_name=>null::text,
    p_custom_institution_type=>null::text,p_custom_institution_state=>null::text,p_custom_institution_city=>null::text,
    p_custom_institution_website=>null::text,p_interest_ids=>array[]::uuid[])$$,
  'a long-programme student can preserve an existing academic year beyond the six-choice picker'
);
reset role;
select is((select academic_year::integer from public.student_profiles where user_id='10000000-0000-4000-8000-000000000002'),5,'the existing fifth-year academic claim is preserved without adding a seventh UI choice');

-- Phase 3.3A profile privacy, completion and administrator RPC checks.
select ok(
  (select bool_and(rowsecurity) from pg_tables where schemaname='public' and tablename in ('skills','student_profile_skills','student_social_profiles')),
  'profile skills, custom skills and social links all have Row Level Security enabled'
);
select is((select count(*)::integer from storage.buckets where id='student-profile-photos' and not public and file_size_limit=5242880 and allowed_mime_types=array['image/jpeg']),1,'profile photographs use a dedicated private bucket with a five-megabyte JPEG output limit');
select is((select count(*)::integer from pg_policies where schemaname='storage' and tablename='objects' and coalesce(qual,'')||coalesce(with_check,'') like '%student-profile-photos%'),0,'profile photographs have no direct Storage API policies');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select throws_ok($$select public.complete_student_profile_photo_deletion('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000001.jpg')$$,'42501',null,'ordinary users cannot invoke the service-only photo-deletion completion function');
reset role;
select ok(
  not has_column_privilege('authenticated','public.profiles','avatar_path','SELECT')
  and not has_table_privilege('authenticated','public.student_profile_skills','insert')
  and not has_table_privilege('authenticated','public.student_social_profiles','insert')
  and not has_table_privilege('authenticated','public.skills','insert'),
  'ordinary API roles cannot read photo object paths or directly write profile skill and social records'
);
set local role anon;
select throws_ok($$select public.student_profile_completion()$$,'42501',null,'anonymous users cannot inspect student profile completion');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select is((public.student_profile_completion()->>'complete')::boolean,false,'an unverified student can inspect their own incomplete profile status');
select throws_ok($$select public.admin_student_stats()$$,'42501','administrator permission required','an unverified student cannot retrieve the administrator student statistics');
select throws_ok($$select * from public.admin_student_directory('','','all',25,0)$$,'42501','administrator permission required','an unverified student cannot query the administrator student directory');
select throws_ok($$select public.admin_student_profile('10000000-0000-4000-8000-000000000001')$$,'42501','administrator permission required','an unverified student cannot query an administrator student profile');
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000004';
select throws_ok($$select public.admin_student_profile('10000000-0000-4000-8000-000000000001')$$,'42501','administrator permission required','an organiser cannot query an administrator student profile');
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select is((select count(*)::integer from public.student_social_profiles where user_id='10000000-0000-4000-8000-000000000001'),0,'a student cannot read another student’s private social profile');
select throws_ok($$select public.authorized_student_photo_path('10000000-0000-4000-8000-000000000001')$$,'42501','profile photo permission denied','a student cannot request another student’s private profile photo');
select is((select count(*)::integer from storage.objects where bucket_id='student-profile-photos'),0,'a student cannot retrieve even their own profile photo through direct Storage access');
select throws_ok($$update public.profiles set bio='Changed by a cross-account request' where user_id='10000000-0000-4000-8000-000000000001'$$,'42501',null,'a student cannot modify profile fields through direct table updates');
select throws_ok(
  $$select public.save_student_profile_details('Synthetic Student','A valid synthetic biography for a test account.','https://linkedin.com.evil.invalid/in/user','https://instagram.com/synthetic_student/','https://github.com/synthetic-student',null,array[]::text[],array[]::uuid[],array[]::text[],array[]::uuid[])$$,
  'P0001','invalid LinkedIn profile URL','server-side validation rejects misleading social-link hostnames'
);
select lives_ok(
  $$select public.save_student_profile_details('Fictional Student Two Onboarded',null,null,null,null,null,array[]::text[],array[]::uuid[],array['Synthetic only skill']::text[],array['41000000-0000-4000-8000-000000000001']::uuid[])$$,
  'a student can save a private custom skill without changing the shared taxonomy'
);
reset role;
select ok(
  exists(select 1 from public.student_profile_skills where user_id='10000000-0000-4000-8000-000000000002' and custom_skill_name='Synthetic only skill' and skill_id is null)
  and not exists(select 1 from public.skills where lower(name)=lower('Synthetic only skill')),
  'custom student skills remain private and are not published into the shared skill directory'
);
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000010';
select ok(public.student_current_verification() and not (public.student_profile_completion()->>'complete')::boolean,'an approved but incomplete profile cannot pass the combined dashboard and discovery gate');
select is((select count(*)::integer from public.active_opportunities),0,'an approved student with an incomplete profile cannot access the active opportunity feed');
select is((select count(*)::integer from public.opportunities),0,'direct opportunity-table queries cannot bypass mandatory profile completion');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select ok(
  (public.admin_student_stats()->>'total_students')::integer >= 5
  and exists(select 1 from public.admin_student_directory('Fictional Student One','approved','all',25,0) d where d.user_id='10000000-0000-4000-8000-000000000001'),
  'administrator statistics are database-backed and approved students remain searchable in the directory'
);
select is(
  (select d.photo_available from public.admin_student_directory('Fictional Student One','approved','all',25,0) d
    where d.user_id='10000000-0000-4000-8000-000000000001'),
  true,
  'administrator directory exposes only the synthetic profile-photo presence flag'
);
select is(
  (select d.photo_available from public.admin_student_directory('','approved','all',25,0) d
    where d.user_id='10000000-0000-4000-8000-000000000010'),
  false,
  'administrator directory reports a missing profile photo without requiring a private-image request'
);
select ok(
  (public.admin_student_profile('10000000-0000-4000-8000-000000000001') ? 'account')
  and not (public.admin_student_profile('10000000-0000-4000-8000-000000000001') ? 'password'),
  'administrator profile reads return an account profile without credentials'
);
select ok(
  not (public.admin_student_profile('10000000-0000-4000-8000-000000000001') ? 'document_path'),
  'administrator profile reads exclude identity-document paths'
);
select ok(
  exists(select 1 from public.audit_logs where actor_id='10000000-0000-4000-8000-000000000007' and action='admin.student_profile_viewed' and entity_id='10000000-0000-4000-8000-000000000001'),
  'administrator profile reads emit a redacted audit event'
);
reset role;

select is((select count(*)::integer from public.interest_categories),6,'the expanded catalog has six interest categories');
select is((select count(*)::integer from public.interests where is_active),65,'the catalog includes 65 interests across the expanded taxonomy');
select is((select count(*)::integer from public.opportunity_types where is_active),22,'the discovery catalog includes twenty-two opportunity preferences');
select ok(
  exists(select 1 from public.interests where id='41000000-0000-4000-8000-000000000001' and slug='software-development')
  and exists(select 1 from public.interests where id='41000000-0000-4000-8000-000000000002' and slug='design-and-visual-creativity'),
  'existing interest IDs remain stable while legacy labels map to expanded entries'
);
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select is((select count(*)::integer from public.interest_categories),6,'unverified students may browse interest grouping');
select is((select count(*)::integer from public.interests where is_active),65,'unverified students may browse the interest catalog');
select is((select count(*)::integer from public.opportunity_types where is_active),22,'unverified students may browse preference choices');
select lives_ok(
  $$select public.save_student_discovery_preferences(
    array['41000000-0000-4000-8000-000000000001']::uuid[],array['Quantum ecology']::text[],true,
    array[(select id from public.opportunity_types where slug='hackathons'),(select id from public.opportunity_types where slug='internships')]::uuid[],true
  )$$,
  'a student can save custom interests, Explore Everything and selected types through the owner-scoped RPC'
);
select ok(
  exists(select 1 from public.student_custom_interests where user_id='10000000-0000-4000-8000-000000000002' and name='Quantum ecology')
  and not exists(select 1 from public.interests where lower(name)=lower('Quantum ecology')),
  'custom interests remain private and do not enter the shared catalog'
);
select ok(
  (select explore_everything and not all_opportunity_types from public.student_discovery_preferences where user_id='10000000-0000-4000-8000-000000000002')
  and (select count(*) from public.student_opportunity_preferences where user_id='10000000-0000-4000-8000-000000000002')=2,
  'Explore Everything and preferred opportunity types persist independently'
);
select is((select count(*)::integer from public.student_custom_interests where user_id='10000000-0000-4000-8000-000000000001'),0,
  'students cannot read another account’s custom interests');
select throws_ok(
  $$insert into public.student_custom_interests(user_id,name) values ('10000000-0000-4000-8000-000000000001','Cross-account interest')$$,
  '42501',null,'ordinary students cannot write custom interest records directly'
);
select throws_ok(
  $$select public.save_student_discovery_preferences(array[]::uuid[],array[]::text[],false,array[]::uuid[],true)$$,
  'P0001','choose at least one interest or explore everything','the final interest selection requires an interest or explicit Explore Everything'
);
select throws_ok(
  $$select public.save_student_discovery_preferences(array[]::uuid[],array['Quantum ecology',' quantum ecology ']::text[],false,array[]::uuid[],false)$$,
  'P0001','duplicate custom interests are not allowed','custom interest names are normalized before duplicate validation'
);
select throws_ok(
  $$select public.save_student_discovery_preferences(array[]::uuid[],array['Software Development']::text[],false,array[]::uuid[],false)$$,
  'P0001','use the listed interest instead of adding a duplicate','custom interests cannot duplicate the shared catalog'
);
select throws_ok(
  $$select public.save_student_discovery_preferences(array[]::uuid[],array[]::text[],false,array['11111111-1111-4111-8111-111111111111']::uuid[],false)$$,
  'P0001','one or more opportunity types are unavailable','students cannot save unknown opportunity preference IDs'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000010';
select lives_ok(
  $$select public.save_student_discovery_preferences(array[]::uuid[],array[]::text[],true,array[]::uuid[],true)$$,
  'Explore Everything can satisfy the interest-preference requirement without changing academic data'
);
select ok(not (public.student_profile_completion()->>'complete')::boolean,
  'Explore Everything cannot bypass other mandatory profile requirements');
select is((select count(*)::integer from public.active_opportunities),0,
  'Explore Everything does not bypass verification, eligibility or completion access gates');
reset role;

update public.student_verifications
set status='pending_review', submitted_at=statement_timestamp()-interval '1 day', reviewed_at=null,
  reviewed_by=null, expires_at=null, rejection_reason_code=null,
  document_path='10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000004.jpg',
  retention_delete_at=statement_timestamp()+interval '7 days', updated_at=statement_timestamp()
where user_id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select ok(
  (public.admin_student_profile('10000000-0000-4000-8000-000000000002')->'personal' ? 'custom_interests')
  and (public.admin_student_profile('10000000-0000-4000-8000-000000000002')->'personal' ? 'opportunity_types')
  and (public.admin_student_profile('10000000-0000-4000-8000-000000000002')->'personal'->'discovery'->>'explore_everything')::boolean,
  'administrator profile details include self-reported interests and opportunity preferences'
);
select is(public.admin_student_profile('10000000-0000-4000-8000-000000000002')->'verification'->>'status','pending_review',
  'administrators can inspect a student profile while verification is pending');
select ok(
  not (public.admin_student_profile('10000000-0000-4000-8000-000000000010')->'account'->>'profile_complete')::boolean
  and public.admin_student_profile('10000000-0000-4000-8000-000000000010')->'verification'->>'status'='approved',
  'administrators can inspect an approved student whose mandatory profile is incomplete'
);
select ok((
  select jsonb_typeof(p->'personal'->'skills')='array'
    and jsonb_typeof(p->'personal'->'interests')='array'
    and jsonb_typeof(p->'personal'->'custom_interests')='array'
    and jsonb_typeof(p->'personal'->'opportunity_types')='array'
    and jsonb_typeof(p->'personal'->'social'->'achievements')='array'
    and jsonb_typeof(p->'verification'->'history')='array'
  from (select public.admin_student_profile('10000000-0000-4000-8000-000000000010') as p) profile
), 'empty administrator profile collections are returned as JSON arrays');
select is(
  public.admin_student_profile('10000000-0000-4000-8000-000000000010')->'personal'->'social'->'achievements',
  '[]'::jsonb,
  'a student without a social-profile row receives an empty achievements array'
);
select ok((
  select p->'missing_profile_fields' @> '["profile_photo","bio","skill","linkedin_profile"]'::jsonb
  from (select public.admin_student_profile('10000000-0000-4000-8000-000000000010') as p) profile
), 'the administrator profile lists the mandatory fields missing from an incomplete student');
select is(public.admin_student_profile('10000000-0000-4000-8000-000000000009')->'verification'->>'status','expired',
  'administrator profile details report expired verification accurately');
select is(public.admin_student_profile('10000000-0000-4000-8000-000000000003')->'verification'->>'status','revoked',
  'administrator profile details report revoked verification accurately');
select ok(
  not has_function_privilege('authenticated','private.admin_student_profile_missing_fields(uuid)','execute')
  and not has_function_privilege('anon','private.admin_student_profile_missing_fields(uuid)','execute'),
  'the private missing-profile helper cannot be called directly by API users'
);
reset role;

select ok(not has_table_privilege('authenticated','public.notifications','insert'),
  'ordinary users cannot insert verification notifications');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.notifications where user_id='10000000-0000-4000-8000-000000000002'),0,
  'notification reads remain isolated to the signed-in account');
reset role;

-- Exercise every decision transition through trusted review/maintenance paths.
set local request.jwt.claim.sub='';
update public.student_verifications set status='pending_review',document_path='10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000004.jpg',
  retention_delete_at=now()+interval '1 day',reviewed_at=null,reviewed_by=null,expires_at=null,rejection_reason_code=null
  where user_id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select lives_ok($$select public.review_student_verification_v2('10000000-0000-4000-8000-000000000002','rejected',null,'details_mismatch',null,false,null)$$,
  'trusted reviewer rejection creates a persistent notification');
reset role;
select ok(exists(select 1 from public.notifications where user_id='10000000-0000-4000-8000-000000000002' and kind='verification_update' and title='Student verification needs attention' and source_event_key is not null),
  'rejection notification contains a redacted status message and a dedupe key');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select is(public.admin_student_profile('10000000-0000-4000-8000-000000000002')->'verification'->>'status','rejected',
  'administrator profile details report rejected verification accurately');
reset role;

set local request.jwt.claim.sub='';
update public.student_verifications set status='pending_review',document_path='10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000004.jpg',
  retention_delete_at=now()+interval '1 day',reviewed_at=null,reviewed_by=null,expires_at=null,rejection_reason_code=null
  where user_id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select lives_ok($$select public.review_student_verification_v2('10000000-0000-4000-8000-000000000002','approved',now()+interval '1 year',null,null,false,null)$$,
  'trusted reviewer approval creates an in-app notification');
select lives_ok($$select public.revoke_student_verification('10000000-0000-4000-8000-000000000002','reviewer_revoked')$$,
  'trusted revocation creates an in-app notification');
reset role;
select ok(exists(select 1 from public.notifications where user_id='10000000-0000-4000-8000-000000000002' and title='Student verification approved')
  and exists(select 1 from public.notifications where user_id='10000000-0000-4000-8000-000000000002' and title='Student verification revoked'),
  'approval and revocation each produce private notifications');

set local request.jwt.claim.sub='';
update public.student_verifications set status='approved',expires_at=now()-interval '1 day',updated_at=now()-interval '1 second'
  where user_id='10000000-0000-4000-8000-000000000002';
set local request.jwt.claim.role='service_role';
select is(public.expire_verifications(),1,'the local expiry job transitions the expired student verification');
reset role;
select ok(exists(select 1 from public.notifications where user_id='10000000-0000-4000-8000-000000000002' and title='Student verification expired'),
  'scheduled verification expiry creates a persistent in-app notification');
create temporary table verification_notification_count_before as
  select count(*)::integer as count from public.notifications where user_id='10000000-0000-4000-8000-000000000002' and kind='verification_update';
set local request.jwt.claim.sub='';
update public.student_verifications set updated_at=statement_timestamp() where user_id='10000000-0000-4000-8000-000000000002';
select is((select count(*)::integer from public.notifications where user_id='10000000-0000-4000-8000-000000000002' and kind='verification_update'),
  (select count from verification_notification_count_before),'unchanged verification status updates do not duplicate notifications');

select ok(has_function_privilege('authenticated','private.get_opportunity_recommendation_weights()','EXECUTE'),
  'authenticated discovery can read ranking weights through the restricted helper');
select ok(not has_function_privilege('anon','private.get_opportunity_recommendation_weights()','EXECUTE'),
  'anonymous users cannot execute the ranking-weight helper');
select ok(not has_table_privilege('authenticated','private.opportunity_recommendation_weights','SELECT'),
  'ordinary users cannot read the private ranking configuration table directly');
select is((select interest_match_points from private.get_opportunity_recommendation_weights()),30::smallint,
  'recommendation weights have a stable configurable default');

select * from finish();
rollback;

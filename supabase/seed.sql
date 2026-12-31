-- Fictional development-only fixtures. Every address and institution below is synthetic.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('10000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','student.one@example.invalid','',now(),'{}','{}',now(),now()),
  ('10000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','student.two@example.invalid','',now(),'{}','{}',now(),now()),
  ('10000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','student.three@example.invalid','',now(),'{}','{}',now(),now()),
  ('10000000-0000-4000-8000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','organiser.one@example.invalid','',now(),'{}','{}',now(),now()),
  ('10000000-0000-4000-8000-000000000005','00000000-0000-0000-0000-000000000000','authenticated','authenticated','organiser.two@example.invalid','',now(),'{}','{}',now(),now()),
  ('10000000-0000-4000-8000-000000000006','00000000-0000-0000-0000-000000000000','authenticated','authenticated','moderator.one@example.invalid','',now(),'{}','{}',now(),now()),
  ('10000000-0000-4000-8000-000000000007','00000000-0000-0000-0000-000000000000','authenticated','authenticated','admin.one@example.invalid','',now(),'{}','{}',now(),now()),
  ('10000000-0000-4000-8000-000000000008','00000000-0000-4000-8000-000000000000','authenticated','authenticated','organiser.three@example.invalid','',now(),'{}','{}',now(),now()),
  ('10000000-0000-4000-8000-000000000009','00000000-0000-0000-0000-000000000000','authenticated','authenticated','student.expired@example.invalid','',now(),'{}','{}',now(),now()),
  ('10000000-0000-4000-8000-000000000010','00000000-0000-0000-0000-000000000000','authenticated','authenticated','student.other-college@example.invalid','',now(),'{}','{}',now(),now())
on conflict (id) do nothing;

update public.profiles set display_name = case user_id
  when '10000000-0000-4000-8000-000000000001' then 'Fictional Student One'
  when '10000000-0000-4000-8000-000000000002' then 'Fictional Student Two'
  when '10000000-0000-4000-8000-000000000003' then 'Fictional Student Three'
  when '10000000-0000-4000-8000-000000000004' then 'Fictional Organiser One'
  when '10000000-0000-4000-8000-000000000005' then 'Fictional Organiser Two'
  when '10000000-0000-4000-8000-000000000006' then 'Fictional Moderator One'
  when '10000000-0000-4000-8000-000000000007' then 'Fictional Administrator One'
  when '10000000-0000-4000-8000-000000000008' then 'Fictional Organiser Three'
  when '10000000-0000-4000-8000-000000000009' then 'Fictional Student Expired'
  else 'Fictional Student Other College' end;

insert into public.user_roles(user_id,role,assigned_by) values
 ('10000000-0000-4000-8000-000000000006','moderator','10000000-0000-4000-8000-000000000007'),
 ('10000000-0000-4000-8000-000000000007','administrator',null)
on conflict do nothing;

insert into public.colleges(id,name,country_code,state,city,website_url) values
 ('20000000-0000-4000-8000-000000000001','Example Fictional Institute','IN','Karnataka','Bengaluru','https://college.example.invalid'),
 ('20000000-0000-4000-8000-000000000002','Sample Imaginary College','IN','Maharashtra','Pune','https://sample-college.example.invalid')
on conflict (id) do nothing;
insert into public.college_aliases(college_id,alias,source_name,source_url) values
 ('20000000-0000-4000-8000-000000000001','EFI','Zevunio synthetic QA fixture','https://example.invalid/zevunio-synthetic-institution')
on conflict (college_id,alias) do nothing;
insert into public.academic_branches(id,college_id,name) values
 ('21000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Computer Science'),
 ('21000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Design'),
 ('21000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','Electronics')
on conflict (id) do nothing;
insert into public.student_profiles(user_id,college_id,branch_id,academic_year,graduation_year) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000001',3,2028),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000002',2,2029),
 ('10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000003',4,2027),
 ('10000000-0000-4000-8000-000000000010','20000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000003',2,2029)
on conflict (user_id) do update set college_id=excluded.college_id, branch_id=excluded.branch_id, academic_year=excluded.academic_year, graduation_year=excluded.graduation_year;

update public.student_verifications set status='approved', submitted_at=now()-interval '2 days', reviewed_at=now()-interval '1 day',
  reviewed_by='10000000-0000-4000-8000-000000000006', expires_at=now()+interval '1 year', retention_delete_at=now()-interval '12 hours'
where user_id='10000000-0000-4000-8000-000000000001';
update public.student_verifications set status='pending_review', document_path='10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000004.jpg',
  submitted_at=now()-interval '1 day', retention_delete_at=now()+interval '29 days'
where user_id='10000000-0000-4000-8000-000000000002';
update public.student_verifications set status='revoked', submitted_at=now()-interval '90 days', reviewed_at=now()-interval '1 day',
  reviewed_by='10000000-0000-4000-8000-000000000006', retention_delete_at=now()+interval '6 days'
where user_id='10000000-0000-4000-8000-000000000003';
update public.student_verifications set status='approved', submitted_at=now()-interval '1 year', reviewed_at=now()-interval '1 year',
  reviewed_by='10000000-0000-4000-8000-000000000006', expires_at=now()-interval '1 day', retention_delete_at=now()-interval '1 year'
where user_id='10000000-0000-4000-8000-000000000009';
update public.student_verifications set status='approved', submitted_at=now()-interval '2 days', reviewed_at=now()-interval '1 day',
  reviewed_by='10000000-0000-4000-8000-000000000006', expires_at=now()+interval '1 year', retention_delete_at=now()-interval '12 hours'
where user_id='10000000-0000-4000-8000-000000000010';
update public.student_profiles set verified_college_id=college_id, verified_branch_id=branch_id,
  verified_academic_year=academic_year, verified_graduation_year=graduation_year,
  adult_pilot_attested_at=now()-interval '1 day', adult_pilot_policy_version='adult-only-pilot-v1'
where user_id in ('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000010');
update public.student_profiles set adult_pilot_attested_at=now()-interval '1 day', adult_pilot_policy_version='adult-only-pilot-v1'
where user_id in ('10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003');

insert into public.organisations(id,name,website_url,country_code,created_by) values
 ('30000000-0000-4000-8000-000000000001','Fictional Student Events Collective','https://events.example.invalid','IN','10000000-0000-4000-8000-000000000004'),
 ('30000000-0000-4000-8000-000000000002','Imaginary Campus Labs','https://labs.example.invalid','IN','10000000-0000-4000-8000-000000000005'),
 ('30000000-0000-4000-8000-000000000003','Fictional Other Organiser','https://other.example.invalid','IN','10000000-0000-4000-8000-000000000008')
on conflict (id) do nothing;
insert into public.organiser_verifications(organisation_id,status,submitted_at,reviewed_at,reviewed_by,expires_at,retention_delete_at) values
 ('30000000-0000-4000-8000-000000000001','approved',now()-interval '10 days',now()-interval '9 days','10000000-0000-4000-8000-000000000006',now()+interval '1 year',now()-interval '9 days'),
 ('30000000-0000-4000-8000-000000000002','not_submitted',null,null,null,null,null),
 ('30000000-0000-4000-8000-000000000003','approved',now()-interval '10 days',now()-interval '9 days','10000000-0000-4000-8000-000000000006',now()+interval '1 year',now()-interval '9 days')
on conflict (organisation_id) do nothing;

insert into public.categories(id,slug,name,sort_order) values
 ('40000000-0000-4000-8000-000000000001','hackathon','Hackathon',1),
 ('40000000-0000-4000-8000-000000000002','college-fest','College Fest',2),
 ('40000000-0000-4000-8000-000000000003','internship','Internship',3),
 ('40000000-0000-4000-8000-000000000004','workshop','Workshop',4),
 ('40000000-0000-4000-8000-000000000005','scholarship','Scholarship',5),
 ('40000000-0000-4000-8000-000000000006','fellowship','Fellowship',6),
 ('40000000-0000-4000-8000-000000000007','conference','Conference',7),
 ('40000000-0000-4000-8000-000000000008','competition','Competition',8),
 ('40000000-0000-4000-8000-000000000009','other','Other',9)
on conflict (id) do nothing;
insert into public.interests(id,slug,name,category_id,sort_order) values
 ('41000000-0000-4000-8000-000000000001','software-development','Software Development','42000000-0000-4000-8000-000000000001',1),
 ('41000000-0000-4000-8000-000000000002','design-and-visual-creativity','Design and visual creativity','42000000-0000-4000-8000-000000000003',1),
 ('41000000-0000-4000-8000-000000000003','entrepreneurship','Entrepreneurship','42000000-0000-4000-8000-000000000002',1)
on conflict (id) do nothing;
insert into public.student_interests(user_id,interest_id) values
 ('10000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000003')
on conflict do nothing;

-- Fully synthetic completion fixture keeps the existing eligibility test account
-- valid under the new profile-completion discovery gate. The Storage row is
-- metadata-only and exists solely inside disposable pgTAP transactions.
update public.student_profiles sp set course_id=(select id from public.academic_courses where code='btech' limit 1),
  verified_course_id=(select id from public.academic_courses where code='btech' limit 1),
  verified_education_level=education_level, custom_course_name=null, verified_custom_course_name=null
where sp.user_id='10000000-0000-4000-8000-000000000001';
update public.profiles set bio='Synthetic student profile used only for local database security tests.',
  avatar_path='10000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000001.jpg'
where user_id='10000000-0000-4000-8000-000000000001';
insert into public.student_profile_skills(user_id,skill_id)
select '10000000-0000-4000-8000-000000000001',id from public.skills where name='Python' on conflict do nothing;
insert into public.student_social_profiles(user_id,linkedin_url,instagram_url,github_url)
values('10000000-0000-4000-8000-000000000001','https://linkedin.com/in/fictional-student-one',
  'https://instagram.com/fictional_student_one/','https://github.com/fictional-student-one')
on conflict(user_id) do update set linkedin_url=excluded.linkedin_url,instagram_url=excluded.instagram_url,github_url=excluded.github_url;
insert into storage.objects(bucket_id,name,owner,owner_id,metadata)
values('student-profile-photos','10000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000001.jpg',
  '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
  '{"mimetype":"image/jpeg","size":42}'::jsonb)
on conflict do nothing;

insert into public.opportunities(id,title,description,organisation_id,category_id,created_by,status,participation_format,country_code,state,city,venue,starts_at,ends_at,registration_deadline,registration_url,source_url,registration_fee,currency_code,prize_information,participation_mode,minimum_team_size,maximum_team_size,banner_path,published_at) values
 ('50000000-0000-4000-8000-000000000001','Fictional Future Systems Hackathon','Synthetic event fixture for local database policy tests.','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','published','hybrid','IN','Karnataka','Bengaluru','Example Convention Centre',now()+interval '60 days',now()+interval '62 days',now()+interval '45 days','https://register.example.invalid/future-systems',null,0,'INR','Fictional prize pool of INR 50,000.','team',2,4,'30000000-0000-4000-8000-000000000001/future-systems.webp',now()),
 ('50000000-0000-4000-8000-000000000002','Expired Fictional Workshop','Expired synthetic event retained to prove discovery filtering.','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000004','published','online','IN',null,null,null,now()-interval '30 days',now()-interval '29 days',now()-interval '40 days','https://register.example.invalid/expired',null,0,'INR',null,'individual',null,null,null,now()-interval '60 days'),
 ('50000000-0000-4000-8000-000000000003','Cancelled Fictional Competition','Cancelled synthetic event retained to prove discovery filtering.','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000004','cancelled','offline','IN','Maharashtra','Pune','Sample Hall',now()+interval '70 days',now()+interval '71 days',now()+interval '55 days','https://register.example.invalid/cancelled',null,100,'INR',null,'individual',null,null,null,now()-interval '1 day'),
 ('50000000-0000-4000-8000-000000000004','Unverified Organiser Draft','A synthetic draft owned by an unverified organisation.','30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000005','draft','online','IN',null,null,null,null,null,now()+interval '90 days','https://register.example.invalid/unverified',null,0,'INR',null,'individual',null,null,null,null),
 ('50000000-0000-4000-8000-000000000005','Student Submitted Fictional Internship','A synthetic student submission awaiting moderation.',null,'40000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','pending_review','online','IN','Karnataka','Bengaluru',null,now()+interval '100 days',now()+interval '120 days',now()+interval '80 days','https://register.example.invalid/student-submission','https://source.example.invalid/internship',0,'INR',null,'individual',null,null,null,null),
 ('50000000-0000-4000-8000-000000000006','Approved Fictional Student Opportunity','A synthetic student-submitted opportunity approved by a moderator.',null,'40000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','published','online','IN','Delhi','New Delhi',null,now()+interval '40 days',now()+interval '41 days',now()+interval '30 days','https://register.example.invalid/approved-student-event','https://source.example.invalid/approved-event',0,'INR',null,'individual',null,null,null,now()),
 ('50000000-0000-4000-8000-000000000007','[SYNTHETIC DEMO] Fictional Future Systems Hackathon Annual Edition','A synthetic separate-year event used to test cautious duplicate review.','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','published','hybrid','IN','Karnataka','Bengaluru','Example Convention Centre',now()+interval '120 days',now()+interval '122 days',now()+interval '100 days','https://register.example.invalid/future-systems-annual','https://source.example.invalid/future-systems-annual',0,'INR','Synthetic annual edition with a distinct registration URL.','team',2,4,null,now())
on conflict (id) do nothing;
update public.opportunities set eligibility_mode='restricted' where id='50000000-0000-4000-8000-000000000001';
insert into public.opportunity_eligibility_groups(id,opportunity_id,criterion,operator) values
 ('52000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','college','include'),
 ('52000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000001','branch','include')
on conflict (id) do nothing;
insert into public.opportunity_eligibility(id,group_id,opportunity_id,college_id) values
 ('53000000-0000-4000-8000-000000000001','52000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;
insert into public.opportunity_eligibility(id,group_id,opportunity_id,branch_id) values
 ('53000000-0000-4000-8000-000000000002','52000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;
insert into public.opportunity_submissions(id,opportunity_id,submitter_id,status,reviewed_by,reviewed_at) values
 ('51000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','pending_review',null,null),
 ('51000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','published','10000000-0000-4000-8000-000000000006',now()-interval '1 day')
on conflict (id) do nothing;

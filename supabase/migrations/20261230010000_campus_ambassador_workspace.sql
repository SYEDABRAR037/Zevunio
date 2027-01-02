-- Phase 9D.2: private training, campaigns, task evidence and review workspace.
-- All tables remain outside exposed schemas. No student evidence files are accepted.

alter table private.campus_ambassador_memberships
  add column training_review_status text not null default 'pending'
    check (training_review_status in ('pending','approved','changes_requested')),
  add column training_reviewed_at timestamptz,
  add column training_reviewed_by uuid references auth.users(id) on delete set null;

alter table private.campus_ambassador_feature_flags
  add column campaigns_enabled boolean not null default false;

alter table public.notification_preferences
  add column in_app_campus_ambassador_updates boolean not null default true;

alter table private.campus_ambassador_cohorts
  add constraint campus_ambassador_cohorts_id_programme_key unique (id, programme_id);

create table private.campus_ambassador_training_modules (
  module_key text not null check (module_key ~ '^[a-z0-9-]{3,80}$'),
  version integer not null check (version > 0),
  title text not null check (char_length(btrim(title)) between 3 and 160),
  body text not null check (char_length(btrim(body)) between 20 and 12000),
  required boolean not null default true,
  display_order smallint not null check (display_order between 1 and 100),
  passing_score smallint not null check (passing_score between 1 and 20),
  quiz jsonb not null check (jsonb_typeof(quiz) = 'array' and jsonb_array_length(quiz) between 1 and 20),
  active boolean not null default true,
  created_at timestamptz not null default statement_timestamp(),
  primary key (module_key, version),
  unique (module_key, display_order)
);

create table private.campus_ambassador_training_progress (
  membership_id uuid not null references private.campus_ambassador_memberships(id) on delete restrict,
  module_key text not null,
  module_version integer not null,
  status text not null default 'not_started' check (status in ('not_started','in_progress','completed')),
  attempts smallint not null default 0 check (attempts between 0 and 20),
  best_score smallint not null default 0 check (best_score between 0 and 20),
  completed_at timestamptz,
  updated_at timestamptz not null default statement_timestamp(),
  primary key (membership_id, module_key, module_version),
  foreign key (module_key, module_version)
    references private.campus_ambassador_training_modules(module_key, version) on delete restrict,
  check ((status = 'completed') = (completed_at is not null))
);
create index campus_ambassador_training_progress_member_idx
  on private.campus_ambassador_training_progress(membership_id, status, module_key);

create table private.campus_ambassador_training_review_history (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references private.campus_ambassador_memberships(id) on delete restrict,
  reviewer_user_id uuid not null references auth.users(id) on delete restrict,
  decision text not null check (decision in ('approved','changes_requested')),
  reason text not null check (char_length(btrim(reason)) between 8 and 2000),
  created_at timestamptz not null default statement_timestamp()
);
create index campus_ambassador_training_review_history_idx
  on private.campus_ambassador_training_review_history(membership_id,created_at desc,id);

insert into private.campus_ambassador_training_modules
  (module_key,version,title,body,display_order,passing_score,quiz)
values
('introduction-to-zevunio',1,'Introduction to Zevunio',
 'Zevunio helps students discover opportunities beyond their campus. As an ambassador, describe the service accurately, direct students to official Zevunio pages and never promise selection, rewards or outcomes.',1,2,
 '[{"prompt":"What should an ambassador promise about an opportunity?","options":["Guaranteed selection","Accurate details and a link to the source","A guaranteed reward"],"answer_index":1},{"prompt":"Where should students be directed for current service information?","options":["An unofficial copied page","An official Zevunio page","A private student list"],"answer_index":1}]'::jsonb),
('student-opportunity-discovery',1,'Student opportunity discovery',
 'Explain how students can browse opportunities and review eligibility, deadlines, fees and official registration destinations. Students remain responsible for checking organiser requirements and registering on the organiser website.',2,2,
 '[{"prompt":"Where does Zevunio event registration happen?","options":["On an organiser-controlled destination","Through an ambassador spreadsheet","By sending an ID to an ambassador"],"answer_index":0},{"prompt":"What should a student check before applying?","options":["Only the poster colour","Eligibility, deadline, fees and official destination","An ambassador guarantee"],"answer_index":1}]'::jsonb),
('responsible-campus-promotion',1,'Responsible campus promotion',
 'Promote only approved campaigns and resources. Respect campus rules, do not pressure students, and correct outdated information promptly. Obtain permission before placing materials or speaking for a club.',3,2,
 '[{"prompt":"Which materials may you promote?","options":["Any unreviewed claim","Approved campaign content","A copied private message"],"answer_index":1},{"prompt":"What is appropriate when a campus requires permission?","options":["Ignore the rule","Get permission before promotion","Use a different account"],"answer_index":1}]'::jsonb),
('social-media-marketing',1,'Social media marketing',
 'Share clear, truthful, accessible messages. Follow platform rules, use only approved assets, disclose your ambassador role where required, and do not create misleading urgency or engagement.',4,2,
 '[{"prompt":"How should an ambassador describe a promotion?","options":["Truthfully and with required disclosure","As guaranteed admission","Without mentioning paid or official context"],"answer_index":0},{"prompt":"Which assets should be used?","options":["Approved assets","Unlicensed logos","Private photographs"],"answer_index":0}]'::jsonb),
('brand-and-disclosure',1,'Brand and disclosure guidelines',
 'Use Zevunio names and marks only as authorised. Clearly disclose your ambassador relationship when relevant. Never imply that Zevunio, a college or an organiser endorsed a campaign unless that approval is documented.',5,2,
 '[{"prompt":"Can you imply a college endorsement without written approval?","options":["Yes, if it helps a campaign","No","Only in a private group"],"answer_index":1},{"prompt":"What should be disclosed where relevant?","options":["Your ambassador relationship","Student passwords","Private reviewer notes"],"answer_index":0}]'::jsonb),
('privacy-and-student-safety',1,'Privacy and student safety',
 'Collect no classmates’ identity documents, private contact lists or unredacted attendance sheets. Report safety concerns through the authorised support route and do not investigate or publish personal allegations.',6,2,
 '[{"prompt":"Which attendance evidence is acceptable?","options":["An aggregate count","A photo of student IDs","A private contact sheet"],"answer_index":0},{"prompt":"How should a safety concern be handled?","options":["Post names publicly","Use the authorised support route","Ask an ambassador to investigate"],"answer_index":1}]'::jsonb),
('referral-rules',1,'Referral rules',
 'Use only the official referral features and current programme terms. Never create duplicate accounts, self-refer, promise points or alter referral attribution. Referral tracking is not part of this workspace phase.',7,2,
 '[{"prompt":"May an ambassador promise a referral reward?","options":["Yes, in every case","No, use current official terms","Only to classmates"],"answer_index":1},{"prompt":"Is referral tracking added in this workspace phase?","options":["Yes","No, it is a later phase"],"answer_index":1}]'::jsonb),
('fraud-prevention',1,'Fraud prevention',
 'Submit genuine work only. Do not fabricate attendance, impersonate students, manipulate evidence or resubmit the same work as separate contributions. Report suspected misuse privately to programme staff.',8,2,
 '[{"prompt":"What evidence should be submitted?","options":["Genuine and privacy-safe evidence","Invented attendance","Another student’s private messages"],"answer_index":0},{"prompt":"How should suspected fraud be reported?","options":["Publicly accuse a student","Privately contact programme staff","Ignore it"],"answer_index":1}]'::jsonb),
('campus-partnership-responsibilities',1,'Campus partnership responsibilities',
 'Be transparent when approaching clubs or campus representatives. Do not sign agreements or speak on behalf of Zevunio. Escalate partnership requests to authorised programme staff.',9,2,
 '[{"prompt":"Can an ambassador sign an agreement for Zevunio?","options":["Yes","No, refer it to authorised staff","Only verbally"],"answer_index":1},{"prompt":"How should a campus partnership request be handled?","options":["Promise terms immediately","Escalate it to authorised staff","Collect private student lists"],"answer_index":1}]'::jsonb)
on conflict (module_key,version) do nothing;

create table private.campus_ambassador_campaigns (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references private.campus_ambassador_programmes(id) on delete restrict,
  cohort_id uuid not null references private.campus_ambassador_cohorts(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 3 and 160),
  description text not null check (char_length(btrim(description)) between 20 and 8000),
  objective text not null check (char_length(btrim(objective)) between 10 and 2000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  approved_channels text[] not null default array[]::text[]
    check (approved_channels <@ array['campus','instagram','linkedin','reels','clubs','sessions','other']::text[]),
  instructions text not null check (char_length(btrim(instructions)) between 20 and 8000),
  task_requirements text not null check (char_length(btrim(task_requirements)) between 10 and 4000),
  approval_requirements text not null check (char_length(btrim(approval_requirements)) between 10 and 4000),
  status text not null default 'draft' check (status in ('draft','scheduled','active','paused','completed','archived','cancelled')),
  cancellation_reason text check (cancellation_reason is null or char_length(btrim(cancellation_reason)) between 8 and 1000),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  check (starts_at < ends_at),
  foreign key (cohort_id, programme_id) references private.campus_ambassador_cohorts(id, programme_id) on delete restrict
);
create index campus_ambassador_campaigns_cohort_status_idx
  on private.campus_ambassador_campaigns(cohort_id,status,starts_at,id);

create table private.campus_ambassador_campaign_campuses (
  campaign_id uuid not null references private.campus_ambassador_campaigns(id) on delete restrict,
  college_id uuid not null references public.colleges(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  primary key (campaign_id,college_id)
);

create table private.campus_ambassador_campaign_resources (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references private.campus_ambassador_campaigns(id) on delete restrict,
  label text not null check (char_length(btrim(label)) between 2 and 120),
  resource_url text not null check (resource_url ~ '^https://[^/@[:space:]]+(/|$)' and char_length(resource_url) <= 2048),
  approved_by uuid not null references auth.users(id) on delete restrict,
  approved_at timestamptz not null default statement_timestamp(),
  active boolean not null default true
);
create index campus_ambassador_resources_campaign_idx on private.campus_ambassador_campaign_resources(campaign_id,active,label);

create table private.campus_ambassador_tasks (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references private.campus_ambassador_programmes(id) on delete restrict,
  cohort_id uuid not null references private.campus_ambassador_cohorts(id) on delete restrict,
  campaign_id uuid references private.campus_ambassador_campaigns(id) on delete restrict,
  category text not null check (category in ('campus_promotion','instagram_content','linkedin_content','promotional_reels',
    'poster_distribution','awareness_session','club_outreach','opportunity_promotion','student_feedback','training_completion','campus_partnership')),
  title text not null check (char_length(btrim(title)) between 3 and 160),
  description text not null check (char_length(btrim(description)) between 20 and 8000),
  instructions text not null check (char_length(btrim(instructions)) between 20 and 8000),
  estimated_minutes smallint not null check (estimated_minutes between 5 and 600),
  due_at timestamptz not null,
  eligible_college_id uuid references public.colleges(id) on delete restrict,
  evidence_requirements text not null check (char_length(btrim(evidence_requirements)) between 10 and 3000),
  review_criteria text not null check (char_length(btrim(review_criteria)) between 10 and 3000),
  submission_limit smallint not null default 3 check (submission_limit between 1 and 10),
  status text not null default 'draft' check (status in ('draft','assigned','paused','completed','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  foreign key (cohort_id,programme_id) references private.campus_ambassador_cohorts(id,programme_id) on delete restrict
);
create index campus_ambassador_tasks_queue_idx on private.campus_ambassador_tasks(cohort_id,status,due_at,id);

create table private.campus_ambassador_task_assignments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references private.campus_ambassador_tasks(id) on delete restrict,
  membership_id uuid not null references private.campus_ambassador_memberships(id) on delete restrict,
  status text not null default 'assigned' check (status in ('assigned','in_progress','under_review','approved','changes_requested','rejected','expired','cancelled')),
  current_revision integer not null default 0 check (current_revision between 0 and 100),
  submission_count smallint not null default 0 check (submission_count between 0 and 10),
  assigned_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  unique(task_id,membership_id)
);
create index campus_ambassador_task_assignments_member_idx on private.campus_ambassador_task_assignments(membership_id,status,updated_at desc);
create index campus_ambassador_task_assignments_review_idx on private.campus_ambassador_task_assignments(status,updated_at desc,id);

create table private.campus_ambassador_task_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references private.campus_ambassador_task_assignments(id) on delete restrict,
  revision integer not null check (revision between 1 and 100),
  status text not null default 'draft' check (status in ('draft','under_review','approved','changes_requested','rejected','superseded')),
  public_post_url text check (public_post_url is null or (public_post_url ~ '^https://[^/@[:space:]]+(/|$)' and char_length(public_post_url)<=2048)),
  text_summary text not null default '' check (char_length(text_summary)<=5000),
  attendance_count integer check (attendance_count is null or attendance_count between 0 and 1000000),
  collaboration_summary text not null default '' check (char_length(collaboration_summary)<=4000),
  submitted_at timestamptz,
  updated_at timestamptz not null default statement_timestamp(),
  unique(assignment_id,revision),
  check (status not in ('under_review','approved','changes_requested','rejected') or submitted_at is not null),
  check (status='draft' or public_post_url is not null or char_length(btrim(text_summary)) >= 20 or attendance_count is not null or char_length(btrim(collaboration_summary)) >= 20)
);
create index campus_ambassador_submissions_queue_idx on private.campus_ambassador_task_submissions(status,submitted_at desc,id);

create table private.campus_ambassador_task_review_history (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references private.campus_ambassador_task_submissions(id) on delete restrict,
  reviewer_user_id uuid not null references auth.users(id) on delete restrict,
  decision text not null check (decision in ('approved','changes_requested','rejected')),
  reviewer_reason text not null check (char_length(btrim(reviewer_reason)) between 8 and 2000),
  created_at timestamptz not null default statement_timestamp()
);
create index campus_ambassador_task_review_history_idx on private.campus_ambassador_task_review_history(submission_id,created_at,id);

create or replace function private.campus_ambassador_campaigns_enabled()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((select f.campaigns_enabled from private.campus_ambassador_feature_flags f where f.singleton),false); $$;
revoke all on function private.campus_ambassador_campaigns_enabled() from public,anon,authenticated,service_role;

create or replace function private.campus_ambassador_notifications_enabled(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((select p.in_app_campus_ambassador_updates from public.notification_preferences p where p.user_id=p_user_id),true); $$;
revoke all on function private.campus_ambassador_notifications_enabled(uuid) from public,anon,authenticated,service_role;

create or replace function private.notify_campus_ambassador_training_assignment()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status='training_pending' and private.campus_ambassador_notifications_enabled(new.applicant_user_id) then
    insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(new.applicant_user_id,'submission_update','Campus Ambassador training assigned',
        'Complete the required onboarding modules and knowledge checks before programme review.',
        'ambassador-training-assigned:'||new.id::text,'/ambassadors/training',
        'ambassador-training-assigned:'||new.id::text)
      on conflict(source_event_key) where source_event_key is not null do nothing;
  end if;
  return new;
end; $$;
revoke all on function private.notify_campus_ambassador_training_assignment() from public,anon,authenticated,service_role;
create trigger campus_ambassador_training_assignment_notification
after insert on private.campus_ambassador_memberships
for each row execute function private.notify_campus_ambassador_training_assignment();

create or replace function public.save_campus_ambassador_notification_preference(p_enabled boolean)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_user uuid:=(select auth.uid());
begin
  if v_user is null or p_enabled is null then raise exception 'authenticated preference is required' using errcode='42501'; end if;
  update public.notification_preferences set in_app_campus_ambassador_updates=p_enabled where user_id=v_user;
  if not found then raise exception 'notification preferences are unavailable' using errcode='P0002'; end if;
  return true;
end; $$;
revoke all on function public.save_campus_ambassador_notification_preference(boolean) from public,anon;
grant execute on function public.save_campus_ambassador_notification_preference(boolean) to authenticated;

create or replace function public.admin_campus_ambassador_configuration()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  return jsonb_build_object('applications_enabled',private.campus_ambassador_applications_enabled(),
    'campaigns_enabled',private.campus_ambassador_campaigns_enabled(),
    'enablement','applications, campaigns and tasks remain disabled until separately approved owner operations');
end; $$;
revoke all on function public.admin_campus_ambassador_configuration() from public,anon;
grant execute on function public.admin_campus_ambassador_configuration() to authenticated;

alter table private.campus_ambassador_training_modules enable row level security;
alter table private.campus_ambassador_training_progress enable row level security;
alter table private.campus_ambassador_training_review_history enable row level security;
alter table private.campus_ambassador_campaigns enable row level security;
alter table private.campus_ambassador_campaign_campuses enable row level security;
alter table private.campus_ambassador_campaign_resources enable row level security;
alter table private.campus_ambassador_tasks enable row level security;
alter table private.campus_ambassador_task_assignments enable row level security;
alter table private.campus_ambassador_task_submissions enable row level security;
alter table private.campus_ambassador_task_review_history enable row level security;
revoke all on private.campus_ambassador_training_modules,private.campus_ambassador_training_progress,
  private.campus_ambassador_training_review_history,
  private.campus_ambassador_campaigns,private.campus_ambassador_campaign_campuses,private.campus_ambassador_campaign_resources,
  private.campus_ambassador_tasks,private.campus_ambassador_task_assignments,private.campus_ambassador_task_submissions,
  private.campus_ambassador_task_review_history from public,anon,authenticated,service_role;

create or replace function private.guard_campus_ambassador_training_activation()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.training_completed_at is not null and new.training_review_status <> 'approved' then
    raise exception 'training completion requires an approved training review' using errcode='55000';
  end if;
  if new.status='active' and (new.training_completed_at is null or new.training_review_status <> 'approved'
      or not private.campus_ambassador_student_eligible(new.applicant_user_id)) then
    raise exception 'approved training and current verified-student eligibility are required' using errcode='55000';
  end if;
  return new;
end; $$;
revoke all on function private.guard_campus_ambassador_training_activation() from public,anon,authenticated,service_role;
create trigger campus_ambassador_training_activation_guard
before insert or update of status,training_completed_at,training_review_status,applicant_user_id
on private.campus_ambassador_memberships for each row execute function private.guard_campus_ambassador_training_activation();

create or replace function public.my_campus_ambassador_training(p_membership_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_member private.campus_ambassador_memberships%rowtype;
begin
  if v_user is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(v_user) then
    raise exception 'currently eligible student access required' using errcode='42501';
  end if;
  select * into v_member from private.campus_ambassador_memberships m
    where m.id=p_membership_id and m.applicant_user_id=v_user and m.status in ('training_pending','active') for share;
  if not found then raise exception 'training membership is unavailable' using errcode='42501'; end if;
  return jsonb_build_object('membership_id',v_member.id,'membership_status',v_member.status,
    'training_review_status',v_member.training_review_status,
    'modules',coalesce((select jsonb_agg(jsonb_build_object('module_key',m.module_key,'version',m.version,
      'title',m.title,'body',m.body,'required',m.required,'display_order',m.display_order,
      'passing_score',m.passing_score,'questions',(select jsonb_agg(jsonb_build_object('prompt',q.value->>'prompt','options',q.value->'options') order by q.ordinality)
        from jsonb_array_elements(m.quiz) with ordinality q(value,ordinality)),
      'status',coalesce(pr.status,'not_started'),'best_score',coalesce(pr.best_score,0),'attempts',coalesce(pr.attempts,0))
      order by m.display_order,m.module_key)
      from private.campus_ambassador_training_modules m left join private.campus_ambassador_training_progress pr
        on pr.membership_id=v_member.id and pr.module_key=m.module_key and pr.module_version=m.version
      where m.active),'[]'::jsonb));
end; $$;
revoke all on function public.my_campus_ambassador_training(uuid) from public,anon;
grant execute on function public.my_campus_ambassador_training(uuid) to authenticated;

create or replace function public.complete_campus_ambassador_training_module(p_membership_id uuid,p_module_key text,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_member private.campus_ambassador_memberships%rowtype;
  v_module private.campus_ambassador_training_modules%rowtype; v_total integer; v_score integer; v_attempts integer; v_passed boolean;
begin
  if v_user is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(v_user)
     or coalesce(jsonb_typeof(p_answers),'')<>'array' then raise exception 'valid eligible student answers are required' using errcode='42501'; end if;
  select * into v_member from private.campus_ambassador_memberships m
    where m.id=p_membership_id and m.applicant_user_id=v_user and m.status='training_pending' for update;
  if not found then raise exception 'training membership is unavailable' using errcode='42501'; end if;
  select * into v_module from private.campus_ambassador_training_modules m
    where m.module_key=p_module_key and m.active for share;
  if not found then raise exception 'training module is unavailable' using errcode='P0002'; end if;
  v_total:=jsonb_array_length(v_module.quiz);
  if v_total<>jsonb_array_length(p_answers) or exists(select 1 from jsonb_array_elements(p_answers) a(value)
      where jsonb_typeof(a.value)<>'number' or a.value::text !~ '^[0-9]+$') then
    raise exception 'answer every knowledge-check question' using errcode='22023';
  end if;
  select count(*)::integer into v_score from jsonb_array_elements(v_module.quiz) with ordinality q(value,ordinality)
    where (p_answers->>((q.ordinality-1)::integer))::integer=(q.value->>'answer_index')::integer;
  select coalesce(pr.attempts,0),coalesce(pr.best_score,0) into v_attempts,v_total
    from private.campus_ambassador_training_progress pr
    where pr.membership_id=v_member.id and pr.module_key=v_module.module_key and pr.module_version=v_module.version for update;
  if not found then v_attempts:=0; v_total:=0; end if;
  if v_attempts>=20 then raise exception 'training attempt limit reached' using errcode='54000'; end if;
  v_passed:=v_score>=v_module.passing_score;
  insert into private.campus_ambassador_training_progress(membership_id,module_key,module_version,status,attempts,best_score,completed_at,updated_at)
    values(v_member.id,v_module.module_key,v_module.version,case when v_passed then 'completed' else 'in_progress' end,
      v_attempts+1,greatest(v_total,v_score),case when v_passed then statement_timestamp() else null end,statement_timestamp())
    on conflict(membership_id,module_key,module_version) do update set
      status=case when private.campus_ambassador_training_progress.status='completed' or excluded.status='completed' then 'completed' else 'in_progress' end,
      attempts=excluded.attempts,best_score=greatest(private.campus_ambassador_training_progress.best_score,excluded.best_score),
      completed_at=case when private.campus_ambassador_training_progress.completed_at is not null or excluded.status='completed'
        then coalesce(private.campus_ambassador_training_progress.completed_at,excluded.completed_at) else null end,updated_at=statement_timestamp();
  if v_passed then
    insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
      select v_user,'submission_update','Training module completed',v_module.title||' is marked complete.',
        'ambassador-training:'||v_member.id::text||':'||v_module.module_key,'/ambassadors/training',
        'ambassador-training:'||v_member.id::text||':'||v_module.module_key
      where private.campus_ambassador_notifications_enabled(v_user)
      on conflict(source_event_key) where source_event_key is not null do nothing;
  end if;
  return jsonb_build_object('passed',v_passed,'score',v_score,'passing_score',v_module.passing_score);
end; $$;
revoke all on function public.complete_campus_ambassador_training_module(uuid,text,jsonb) from public,anon;
grant execute on function public.complete_campus_ambassador_training_module(uuid,text,jsonb) to authenticated;

create or replace function public.admin_review_campus_ambassador_training(p_membership_id uuid,p_decision text,p_reason text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_member private.campus_ambassador_memberships%rowtype; v_required integer; v_done integer;
  v_review_id uuid;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if p_decision is null or p_decision not in ('approved','changes_requested') or char_length(btrim(coalesce(p_reason,''))) not between 8 and 2000 then
    raise exception 'valid training decision and reason are required' using errcode='22023'; end if;
  select * into v_member from private.campus_ambassador_memberships m where m.id=p_membership_id for update;
  if not found or v_member.applicant_user_id=v_actor then raise exception 'training review unavailable' using errcode='42501'; end if;
  if v_member.status<>'training_pending' then raise exception 'membership is not awaiting training review' using errcode='55000'; end if;
  select count(*)::integer into v_required from private.campus_ambassador_training_modules m where m.active and m.required;
  select count(*)::integer into v_done from private.campus_ambassador_training_modules m join private.campus_ambassador_training_progress p
    on p.module_key=m.module_key and p.module_version=m.version and p.membership_id=v_member.id and p.status='completed'
    where m.active and m.required;
  if p_decision='approved' and (v_required=0 or v_done<>v_required or not private.campus_ambassador_student_eligible(v_member.applicant_user_id)) then
    raise exception 'all required modules and current student eligibility are required' using errcode='55000'; end if;
  update private.campus_ambassador_memberships set training_review_status=p_decision,
    training_reviewed_at=statement_timestamp(),training_reviewed_by=v_actor,
    training_completed_at=case when p_decision='approved' then statement_timestamp() else null end,updated_at=statement_timestamp()
    where id=v_member.id;
  if p_decision='changes_requested' then
    update private.campus_ambassador_training_progress set status='in_progress',completed_at=null,updated_at=statement_timestamp()
      where membership_id=v_member.id and status='completed';
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.training_reviewed','campus_ambassador_membership',v_member.id,jsonb_build_object('decision',p_decision));
  insert into private.campus_ambassador_training_review_history(membership_id,reviewer_user_id,decision,reason)
    values(v_member.id,v_actor,p_decision,btrim(p_reason)) returning id into v_review_id;
  insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
    select v_member.applicant_user_id,'submission_update','Training review update',
      case when p_decision='approved' then 'Training is approved. Programme staff can now activate your membership.' else btrim(p_reason) end,
      'ambassador-training-review:'||v_review_id::text,'/ambassadors/dashboard','ambassador-training-review:'||v_review_id::text
    where private.campus_ambassador_notifications_enabled(v_member.applicant_user_id)
    on conflict(source_event_key) where source_event_key is not null do nothing;
  return true;
end; $$;
revoke all on function public.admin_review_campus_ambassador_training(uuid,text,text) from public,anon;
grant execute on function public.admin_review_campus_ambassador_training(uuid,text,text) to authenticated;

create or replace function public.admin_create_campus_ambassador_campaign(
 p_cohort_id uuid,p_title text,p_description text,p_objective text,p_starts_at timestamptz,p_ends_at timestamptz,
 p_channels text[],p_instructions text,p_task_requirements text,p_approval_requirements text,p_college_ids uuid[])
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_programme uuid; v_id uuid; v_count integer;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_title,''))) not between 3 and 160 or char_length(btrim(coalesce(p_description,''))) not between 20 and 8000
    or char_length(btrim(coalesce(p_objective,''))) not between 10 and 2000 or p_starts_at is null or p_ends_at is null or p_starts_at>=p_ends_at
    or p_channels is null or not (p_channels <@ array['campus','instagram','linkedin','reels','clubs','sessions','other']::text[])
    or char_length(btrim(coalesce(p_instructions,''))) not between 20 and 8000 or char_length(btrim(coalesce(p_task_requirements,''))) not between 10 and 4000
    or char_length(btrim(coalesce(p_approval_requirements,''))) not between 10 and 4000 or cardinality(coalesce(p_college_ids,array[]::uuid[])) not between 1 and 100 then
    raise exception 'invalid campaign details' using errcode='22023'; end if;
  select c.programme_id into v_programme from private.campus_ambassador_cohorts c where c.id=p_cohort_id and c.lifecycle_status in ('active','scheduled','open');
  if not found then raise exception 'active programme cohort required' using errcode='42501'; end if;
  select count(*) into v_count from unnest(p_college_ids) selected(id)
    join private.campus_ambassador_cohort_campuses cc on cc.cohort_id=p_cohort_id and cc.college_id=selected.id;
  if v_count<>cardinality(p_college_ids) or (select count(distinct id) from unnest(p_college_ids) x(id))<>v_count then
    raise exception 'campaign campuses must be distinct eligible cohort campuses' using errcode='23514'; end if;
  insert into private.campus_ambassador_campaigns(programme_id,cohort_id,title,description,objective,starts_at,ends_at,
    approved_channels,instructions,task_requirements,approval_requirements,created_by,updated_by)
    values(v_programme,p_cohort_id,btrim(p_title),btrim(p_description),btrim(p_objective),p_starts_at,p_ends_at,
      p_channels,btrim(p_instructions),btrim(p_task_requirements),btrim(p_approval_requirements),v_actor,v_actor) returning id into v_id;
  insert into private.campus_ambassador_campaign_campuses(campaign_id,college_id,created_by)
    select v_id,id,v_actor from unnest(p_college_ids) x(id);
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.campaign_created','campus_ambassador_campaign',v_id,jsonb_build_object('cohort_id',p_cohort_id,'campus_count',v_count));
  return v_id;
end; $$;
revoke all on function public.admin_create_campus_ambassador_campaign(uuid,text,text,text,timestamptz,timestamptz,text[],text,text,text,uuid[]) from public,anon;
grant execute on function public.admin_create_campus_ambassador_campaign(uuid,text,text,text,timestamptz,timestamptz,text[],text,text,text,uuid[]) to authenticated;

create or replace function public.admin_transition_campus_ambassador_campaign(p_campaign_id uuid,p_status text,p_reason text default null)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_campaign private.campus_ambassador_campaigns%rowtype; v_allowed boolean:=false; v_event uuid;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  select * into v_campaign from private.campus_ambassador_campaigns c where c.id=p_campaign_id for update;
  if not found then raise exception 'campaign not found' using errcode='P0002'; end if;
  v_allowed:=case v_campaign.status when 'draft' then p_status='scheduled'
    when 'scheduled' then p_status in ('active','cancelled') when 'active' then p_status in ('paused','completed','cancelled')
    when 'paused' then p_status in ('active','cancelled') when 'completed' then p_status='archived' else false end;
  if not v_allowed or (p_status='cancelled' and char_length(btrim(coalesce(p_reason,''))) not between 8 and 1000) then
    raise exception 'invalid campaign lifecycle transition' using errcode='55000'; end if;
  if not private.campus_ambassador_campaigns_enabled() and p_status<>'cancelled' then
    raise exception 'campaigns are disabled until a separately approved programme enablement' using errcode='55000'; end if;
  if p_status='active' and (v_campaign.starts_at>statement_timestamp() or v_campaign.ends_at<=statement_timestamp()
     or not exists(select 1 from private.campus_ambassador_campaign_campuses cc where cc.campaign_id=v_campaign.id)) then
    raise exception 'campaign dates and campus scope do not permit activation' using errcode='55000'; end if;
  update private.campus_ambassador_campaigns set status=p_status,cancellation_reason=case when p_status='cancelled' then btrim(p_reason) else cancellation_reason end,
    updated_by=v_actor,updated_at=statement_timestamp() where id=v_campaign.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.campaign_status_changed','campus_ambassador_campaign',v_campaign.id,
      jsonb_build_object('from',v_campaign.status,'to',p_status,'reason_present',p_status='cancelled')) returning id into v_event;
  if p_status='active' then
    insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
      select m.applicant_user_id,'submission_update','New Campus Ambassador campaign',v_campaign.title,
        'ambassador-campaign:'||v_event::text||':'||m.id::text,'/ambassadors/campaigns',
        'ambassador-campaign:'||v_event::text||':'||m.id::text
      from private.campus_ambassador_memberships m join private.campus_ambassador_campaign_campuses cc
        on cc.campaign_id=v_campaign.id and cc.college_id=m.college_id
      where m.cohort_id=v_campaign.cohort_id and m.status='active'
        and private.is_active_campus_ambassador(m.applicant_user_id,m.cohort_id)
        and private.campus_ambassador_notifications_enabled(m.applicant_user_id)
      on conflict(source_event_key) where source_event_key is not null do nothing;
  end if;
  return true;
end; $$;
revoke all on function public.admin_transition_campus_ambassador_campaign(uuid,text,text) from public,anon;
grant execute on function public.admin_transition_campus_ambassador_campaign(uuid,text,text) to authenticated;

create or replace function public.admin_campus_ambassador_campaigns(p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_limit integer:=least(greatest(coalesce(p_limit,25),1),100); v_offset integer:=least(greatest(coalesce(p_offset,0),0),100000);
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_campaigns),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('campaign_id',q.id,'programme_id',q.programme_id,'cohort_id',q.cohort_id,
      'title',q.title,'description',q.description,'objective',q.objective,'starts_at',q.starts_at,'ends_at',q.ends_at,'status',q.status,
      'approved_channels',q.approved_channels,'instructions',q.instructions,'task_requirements',q.task_requirements,'approval_requirements',q.approval_requirements,
      'programme_name',q.programme_name,'cohort_name',q.cohort_name,'campuses',q.campuses) order by q.updated_at desc,q.id)
      from (select c.*,p.name programme_name,h.name cohort_name,
        coalesce((select jsonb_agg(jsonb_build_object('college_id',cc.college_id,'name',cl.name) order by cl.name,cl.id)
          from private.campus_ambassador_campaign_campuses cc join public.colleges cl on cl.id=cc.college_id where cc.campaign_id=c.id),'[]'::jsonb) campuses
        from private.campus_ambassador_campaigns c join private.campus_ambassador_programmes p on p.id=c.programme_id
          join private.campus_ambassador_cohorts h on h.id=c.cohort_id order by c.updated_at desc,c.id limit v_limit offset v_offset) q),'[]'::jsonb));
end; $$;
revoke all on function public.admin_campus_ambassador_campaigns(integer,integer) from public,anon;
grant execute on function public.admin_campus_ambassador_campaigns(integer,integer) to authenticated;

create or replace function public.admin_campus_ambassador_training_reviews(p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_limit integer:=least(greatest(coalesce(p_limit,25),1),50); v_offset integer:=least(greatest(coalesce(p_offset,0),0),100000);
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_memberships m where m.status='training_pending'),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('membership_id',q.membership_id,'applicant_name',q.applicant_name,
      'programme_name',q.programme_name,'cohort_name',q.cohort_name,'college_name',q.college_name,
      'review_status',q.training_review_status,'required_modules',q.required_modules,'completed_modules',q.completed_modules,
      'updated_at',q.updated_at) order by q.updated_at,q.membership_id)
      from (select m.id membership_id,pr.display_name applicant_name,p.name programme_name,c.name cohort_name,col.name college_name,
        m.training_review_status,m.updated_at,
        (select count(*)::integer from private.campus_ambassador_training_modules tm where tm.active and tm.required) required_modules,
        (select count(*)::integer from private.campus_ambassador_training_modules tm join private.campus_ambassador_training_progress tp
          on tp.module_key=tm.module_key and tp.module_version=tm.version and tp.membership_id=m.id and tp.status='completed'
          where tm.active and tm.required) completed_modules
        from private.campus_ambassador_memberships m join public.profiles pr on pr.user_id=m.applicant_user_id
        join private.campus_ambassador_cohorts c on c.id=m.cohort_id join private.campus_ambassador_programmes p on p.id=c.programme_id
        join public.colleges col on col.id=m.college_id where m.status='training_pending'
        order by m.updated_at,m.id limit v_limit offset v_offset) q),'[]'::jsonb));
end; $$;
revoke all on function public.admin_campus_ambassador_training_reviews(integer,integer) from public,anon;
grant execute on function public.admin_campus_ambassador_training_reviews(integer,integer) to authenticated;

create or replace function public.admin_add_campus_ambassador_campaign_resource(p_campaign_id uuid,p_label text,p_url text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_status text; v_id uuid;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_label,''))) not between 2 and 120 or char_length(coalesce(p_url,''))>2048
     or p_url !~ '^https://[^/@[:space:]]+(/|$)' then raise exception 'approved resource must use a credential-free HTTPS URL' using errcode='22023'; end if;
  select c.status into v_status from private.campus_ambassador_campaigns c where c.id=p_campaign_id for update;
  if not found or v_status in ('archived','cancelled','completed') then raise exception 'campaign resource is not editable' using errcode='55000'; end if;
  insert into private.campus_ambassador_campaign_resources(campaign_id,label,resource_url,approved_by)
    values(p_campaign_id,btrim(p_label),p_url,v_actor) returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.campaign_resource_approved','campus_ambassador_campaign_resource',v_id,jsonb_build_object('campaign_id',p_campaign_id));
  return v_id;
end; $$;
revoke all on function public.admin_add_campus_ambassador_campaign_resource(uuid,text,text) from public,anon;
grant execute on function public.admin_add_campus_ambassador_campaign_resource(uuid,text,text) to authenticated;

create or replace function public.admin_campus_ambassador_campaign_resources(p_campaign_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if not exists(select 1 from private.campus_ambassador_campaigns c where c.id=p_campaign_id) then raise exception 'campaign not found' using errcode='P0002'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'label',r.label,'url',r.resource_url,'active',r.active,'approved_at',r.approved_at)
    order by r.approved_at desc,r.id) from private.campus_ambassador_campaign_resources r where r.campaign_id=p_campaign_id),'[]'::jsonb);
end; $$;
revoke all on function public.admin_campus_ambassador_campaign_resources(uuid) from public,anon;
grant execute on function public.admin_campus_ambassador_campaign_resources(uuid) to authenticated;

create or replace function public.my_campus_ambassador_campaigns(p_membership_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_user uuid:=(select auth.uid()); v_member private.campus_ambassador_memberships%rowtype;
begin
  if v_user is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(v_user) then raise exception 'eligible student required' using errcode='42501'; end if;
  if not private.campus_ambassador_campaigns_enabled() then return '[]'::jsonb; end if;
  select * into v_member from private.campus_ambassador_memberships m where m.id=p_membership_id and m.applicant_user_id=v_user for share;
  if not found or not private.is_active_campus_ambassador(v_user,v_member.cohort_id) then raise exception 'active membership required' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('campaign_id',c.id,'title',c.title,'description',c.description,'objective',c.objective,
    'starts_at',c.starts_at,'ends_at',c.ends_at,'status',c.status,'approved_channels',c.approved_channels,'instructions',c.instructions,
    'task_requirements',c.task_requirements,'approval_requirements',c.approval_requirements,
    'resources',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'label',r.label,'url',r.resource_url) order by r.label,r.id)
      from private.campus_ambassador_campaign_resources r where r.campaign_id=c.id and r.active),'[]'::jsonb)) order by c.starts_at,c.id)
    from private.campus_ambassador_campaigns c join private.campus_ambassador_campaign_campuses cc on cc.campaign_id=c.id and cc.college_id=v_member.college_id
    where c.cohort_id=v_member.cohort_id and c.status in ('scheduled','active','paused')
      and c.ends_at>statement_timestamp()),'[]'::jsonb);
end; $$;
revoke all on function public.my_campus_ambassador_campaigns(uuid) from public,anon;
grant execute on function public.my_campus_ambassador_campaigns(uuid) to authenticated;

create or replace function public.admin_create_campus_ambassador_task(
 p_cohort_id uuid,p_campaign_id uuid,p_category text,p_title text,p_description text,p_instructions text,
 p_estimated_minutes integer,p_due_at timestamptz,p_eligible_college_id uuid,p_evidence_requirements text,
 p_review_criteria text,p_submission_limit integer,p_membership_ids uuid[])
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_programme uuid; v_id uuid; v_assignees integer;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if not private.campus_ambassador_campaigns_enabled() then raise exception 'campaign tasks are disabled until a separately approved programme enablement' using errcode='55000'; end if;
  if p_category not in ('campus_promotion','instagram_content','linkedin_content','promotional_reels','poster_distribution',
    'awareness_session','club_outreach','opportunity_promotion','student_feedback','training_completion','campus_partnership')
    or char_length(btrim(coalesce(p_title,''))) not between 3 and 160 or char_length(btrim(coalesce(p_description,''))) not between 20 and 8000
    or char_length(btrim(coalesce(p_instructions,''))) not between 20 and 8000 or p_estimated_minutes not between 5 and 600
    or p_due_at is null or p_due_at<=statement_timestamp() or char_length(btrim(coalesce(p_evidence_requirements,''))) not between 10 and 3000
    or char_length(btrim(coalesce(p_review_criteria,''))) not between 10 and 3000 or p_submission_limit not between 1 and 10
    or cardinality(coalesce(p_membership_ids,array[]::uuid[])) not between 1 and 250 then raise exception 'invalid task details or assignment list' using errcode='22023'; end if;
  select c.programme_id into v_programme from private.campus_ambassador_cohorts c where c.id=p_cohort_id and c.lifecycle_status='active';
  if not found then raise exception 'active cohort required' using errcode='42501'; end if;
  if p_campaign_id is not null and not exists(select 1 from private.campus_ambassador_campaigns c where c.id=p_campaign_id
      and c.cohort_id=p_cohort_id and c.status='active' and c.starts_at<=statement_timestamp() and c.ends_at>statement_timestamp()) then
    raise exception 'active campaign in selected cohort required' using errcode='23514'; end if;
  if exists(select 1 from unnest(p_membership_ids) x(id) left join private.campus_ambassador_memberships m on m.id=x.id
      where m.id is null or m.cohort_id<>p_cohort_id or m.status<>'active' or (p_eligible_college_id is not null and m.college_id<>p_eligible_college_id))
     or (select count(distinct id) from unnest(p_membership_ids) x(id))<>cardinality(p_membership_ids) then
    raise exception 'all task assignees must be distinct active members in scope' using errcode='42501'; end if;
  insert into private.campus_ambassador_tasks(programme_id,cohort_id,campaign_id,category,title,description,instructions,
    estimated_minutes,due_at,eligible_college_id,evidence_requirements,review_criteria,submission_limit,status,created_by,updated_by)
    values(v_programme,p_cohort_id,p_campaign_id,p_category,btrim(p_title),btrim(p_description),btrim(p_instructions),
      p_estimated_minutes,p_due_at,p_eligible_college_id,btrim(p_evidence_requirements),btrim(p_review_criteria),p_submission_limit,'assigned',v_actor,v_actor)
    returning id into v_id;
  insert into private.campus_ambassador_task_assignments(task_id,membership_id)
    select v_id,id from unnest(p_membership_ids) x(id);
  get diagnostics v_assignees=row_count;
  insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
    select m.applicant_user_id,'submission_update','New Campus Ambassador task',btrim(p_title),
      'ambassador-task:'||v_id::text||':'||m.id::text,'/ambassadors/tasks',
      'ambassador-task:'||v_id::text||':'||m.id::text
    from private.campus_ambassador_task_assignments a join private.campus_ambassador_memberships m on m.id=a.membership_id where a.task_id=v_id
      and private.campus_ambassador_notifications_enabled(m.applicant_user_id)
    on conflict(source_event_key) where source_event_key is not null do nothing;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.task_created','campus_ambassador_task',v_id,jsonb_build_object('assignee_count',v_assignees,'cohort_id',p_cohort_id));
  return v_id;
end; $$;
revoke all on function public.admin_create_campus_ambassador_task(uuid,uuid,text,text,text,text,integer,timestamptz,uuid,text,text,integer,uuid[]) from public,anon;
grant execute on function public.admin_create_campus_ambassador_task(uuid,uuid,text,text,text,text,integer,timestamptz,uuid,text,text,integer,uuid[]) to authenticated;

create or replace function public.my_campus_ambassador_tasks(p_membership_id uuid,p_limit integer default 25,p_offset integer default 0,p_assignment_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_user uuid:=(select auth.uid()); v_member private.campus_ambassador_memberships%rowtype; v_limit integer:=least(greatest(coalesce(p_limit,25),1),50); v_offset integer:=least(greatest(coalesce(p_offset,0),0),100000);
begin
  if v_user is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(v_user) then raise exception 'eligible student required' using errcode='42501'; end if;
  select * into v_member from private.campus_ambassador_memberships m where m.id=p_membership_id and m.applicant_user_id=v_user for share;
  if not found or not private.is_active_campus_ambassador(v_user,v_member.cohort_id) then raise exception 'active membership required' using errcode='42501'; end if;
  if not private.campus_ambassador_campaigns_enabled() then
    return jsonb_build_object('total',0,'rows','[]'::jsonb,
      'counts',jsonb_build_object('assigned',0,'under_review',0,'approved',0,'changes_requested',0,'rejected',0,'expired',0));
  end if;
  return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_task_assignments a join private.campus_ambassador_tasks t on t.id=a.task_id
      where a.membership_id=v_member.id and t.status in ('assigned','paused') and (p_assignment_id is null or a.id=p_assignment_id)),
    'counts',(select jsonb_build_object('assigned',count(*) filter(where a.status in ('assigned','in_progress') and t.due_at>statement_timestamp()),
      'under_review',count(*) filter(where a.status='under_review'),'approved',count(*) filter(where a.status='approved'),
      'changes_requested',count(*) filter(where a.status='changes_requested'),'rejected',count(*) filter(where a.status='rejected'),
      'expired',count(*) filter(where a.status in ('assigned','in_progress','changes_requested') and t.due_at<=statement_timestamp()))
      from private.campus_ambassador_task_assignments a join private.campus_ambassador_tasks t on t.id=a.task_id
      where a.membership_id=v_member.id and (p_assignment_id is null or a.id=p_assignment_id)),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('assignment_id',q.assignment_id,'task_id',q.task_id,'title',q.title,
      'category',q.category,'description',q.description,'instructions',q.instructions,'estimated_minutes',q.estimated_minutes,
      'due_at',q.due_at,'evidence_requirements',q.evidence_requirements,'review_criteria',q.review_criteria,
      'status',case when q.due_at<=statement_timestamp() and q.assignment_status in ('assigned','in_progress','changes_requested') then 'expired' else q.assignment_status end,
      'revision',q.current_revision,'submission_status',q.submission_status,'submission_limit',q.submission_limit,
      'public_post_url',q.public_post_url,'text_summary',q.text_summary,'attendance_count',q.attendance_count,'collaboration_summary',q.collaboration_summary,
      'review_history',q.review_history)
      order by q.due_at,q.assignment_id)
      from (select a.id assignment_id,t.id task_id,t.title,t.category,t.description,t.instructions,t.estimated_minutes,t.due_at,
        t.evidence_requirements,t.review_criteria,t.submission_limit,a.status assignment_status,a.current_revision,
        s.status submission_status,s.public_post_url,s.text_summary,s.attendance_count,s.collaboration_summary,
        coalesce((select jsonb_agg(jsonb_build_object('decision',h.decision,'reason',h.reviewer_reason,'reviewed_at',h.created_at)
          order by h.created_at,h.id) from private.campus_ambassador_task_review_history h where h.submission_id=s.id),'[]'::jsonb) review_history
        from private.campus_ambassador_task_assignments a join private.campus_ambassador_tasks t on t.id=a.task_id
        left join lateral (select x.status,x.public_post_url,x.text_summary,x.attendance_count,x.collaboration_summary
          from private.campus_ambassador_task_submissions x where x.assignment_id=a.id order by x.revision desc limit 1) s on true
        where a.membership_id=v_member.id and t.status in ('assigned','paused') and (p_assignment_id is null or a.id=p_assignment_id)
        order by t.due_at,t.id limit v_limit offset v_offset) q),'[]'::jsonb));
end; $$;
revoke all on function public.my_campus_ambassador_tasks(uuid,integer,integer,uuid) from public,anon;
grant execute on function public.my_campus_ambassador_tasks(uuid,integer,integer,uuid) to authenticated;

create or replace function public.save_campus_ambassador_task_draft(
 p_assignment_id uuid,p_expected_revision integer,p_public_post_url text,p_text_summary text,p_attendance_count integer,p_collaboration_summary text)
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_user uuid:=(select auth.uid()); v_assignment private.campus_ambassador_task_assignments%rowtype; v_task private.campus_ambassador_tasks%rowtype;
  v_member private.campus_ambassador_memberships%rowtype; v_last private.campus_ambassador_task_submissions%rowtype; v_next integer;
begin
  if v_user is null or not private.campus_ambassador_student_eligible(v_user) then raise exception 'eligible student required' using errcode='42501'; end if;
  if p_expected_revision is null or p_expected_revision<0 or char_length(coalesce(p_text_summary,''))>5000
    or char_length(coalesce(p_collaboration_summary,''))>4000 or (p_attendance_count is not null and p_attendance_count not between 0 and 1000000)
    or (p_public_post_url is not null and (char_length(p_public_post_url)>2048 or p_public_post_url !~ '^https://[^/@[:space:]]+(/|$)')) then
    raise exception 'valid privacy-safe evidence is required' using errcode='22023'; end if;
  select * into v_assignment from private.campus_ambassador_task_assignments a where a.id=p_assignment_id for update;
  if not found then raise exception 'task assignment unavailable' using errcode='P0002'; end if;
  select * into v_member from private.campus_ambassador_memberships m where m.id=v_assignment.membership_id and m.applicant_user_id=v_user;
  if not found or not private.is_active_campus_ambassador(v_user,v_member.cohort_id) then raise exception 'active membership required' using errcode='42501'; end if;
  select * into v_task from private.campus_ambassador_tasks t where t.id=v_assignment.task_id and t.status='assigned' for share;
  if not found or v_task.due_at<=statement_timestamp() or v_assignment.status not in ('assigned','in_progress','changes_requested') then raise exception 'task is not open for evidence' using errcode='55000'; end if;
  if v_assignment.current_revision<>p_expected_revision then raise exception 'stale task draft; reload before saving' using errcode='40001'; end if;
  select * into v_last from private.campus_ambassador_task_submissions s where s.assignment_id=v_assignment.id order by s.revision desc limit 1 for update;
  if found and v_last.status='draft' then
    update private.campus_ambassador_task_submissions set public_post_url=nullif(btrim(p_public_post_url),''),text_summary=btrim(coalesce(p_text_summary,'')),
      attendance_count=p_attendance_count,collaboration_summary=btrim(coalesce(p_collaboration_summary,'')),updated_at=statement_timestamp() where id=v_last.id;
    update private.campus_ambassador_task_assignments set status='in_progress',updated_at=statement_timestamp() where id=v_assignment.id;
    return v_last.revision;
  end if;
  if found and v_last.status<>'changes_requested' then raise exception 'a submitted task cannot be edited' using errcode='55000'; end if;
  v_next:=v_assignment.current_revision+1;
  insert into private.campus_ambassador_task_submissions(assignment_id,revision,public_post_url,text_summary,attendance_count,collaboration_summary)
    values(v_assignment.id,v_next,nullif(btrim(p_public_post_url),''),btrim(coalesce(p_text_summary,'')),p_attendance_count,btrim(coalesce(p_collaboration_summary,'')));
  update private.campus_ambassador_task_assignments set current_revision=v_next,status='in_progress',updated_at=statement_timestamp() where id=v_assignment.id;
  return v_next;
end; $$;
revoke all on function public.save_campus_ambassador_task_draft(uuid,integer,text,text,integer,text) from public,anon;
grant execute on function public.save_campus_ambassador_task_draft(uuid,integer,text,text,integer,text) to authenticated;

create or replace function public.submit_campus_ambassador_task(p_assignment_id uuid,p_expected_revision integer)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_user uuid:=(select auth.uid()); v_assignment private.campus_ambassador_task_assignments%rowtype; v_task private.campus_ambassador_tasks%rowtype;
  v_member private.campus_ambassador_memberships%rowtype; v_submission private.campus_ambassador_task_submissions%rowtype;
begin
  if v_user is null or not private.campus_ambassador_student_eligible(v_user) then raise exception 'eligible student required' using errcode='42501'; end if;
  select * into v_assignment from private.campus_ambassador_task_assignments a where a.id=p_assignment_id for update;
  if not found then raise exception 'task assignment unavailable' using errcode='P0002'; end if;
  select * into v_member from private.campus_ambassador_memberships m where m.id=v_assignment.membership_id and m.applicant_user_id=v_user;
  if not found or not private.is_active_campus_ambassador(v_user,v_member.cohort_id) then raise exception 'active membership required' using errcode='42501'; end if;
  select * into v_task from private.campus_ambassador_tasks t where t.id=v_assignment.task_id and t.status='assigned' for share;
  if not found or v_task.due_at<=statement_timestamp() or v_assignment.current_revision<>p_expected_revision
     or v_assignment.submission_count>=v_task.submission_limit then raise exception 'task submission is stale, closed or at its limit' using errcode='55000'; end if;
  select * into v_submission from private.campus_ambassador_task_submissions s where s.assignment_id=v_assignment.id and s.revision=v_assignment.current_revision for update;
  if not found or v_submission.status<>'draft' then raise exception 'save a current draft before submission' using errcode='55000'; end if;
  update private.campus_ambassador_task_submissions set status='under_review',submitted_at=statement_timestamp(),updated_at=statement_timestamp() where id=v_submission.id;
  update private.campus_ambassador_task_assignments set status='under_review',submission_count=submission_count+1,updated_at=statement_timestamp() where id=v_assignment.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_user,'campus_ambassador.task_submitted','campus_ambassador_task_submission',v_submission.id,jsonb_build_object('revision',v_submission.revision));
  insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
    select r.user_id,'submission_update','Ambassador task submitted','A synthetic-safe task submission is ready for review.',
      'ambassador-task-review:'||v_submission.id::text||':'||r.user_id::text,'/admin/ambassadors/reviews',
      'ambassador-task-review:'||v_submission.id::text||':'||r.user_id::text
    from public.user_roles r where r.role='administrator' and private.campus_ambassador_notifications_enabled(r.user_id)
    on conflict(source_event_key) where source_event_key is not null do nothing;
  return true;
end; $$;
revoke all on function public.submit_campus_ambassador_task(uuid,integer) from public,anon;
grant execute on function public.submit_campus_ambassador_task(uuid,integer) to authenticated;

create or replace function public.admin_campus_ambassador_task_reviews(
  p_limit integer default 25,p_offset integer default 0,p_campaign_id uuid default null,p_cohort_id uuid default null,p_college_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_limit integer:=least(greatest(coalesce(p_limit,25),1),50); v_offset integer:=least(greatest(coalesce(p_offset,0),0),100000);
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_task_submissions s
    join private.campus_ambassador_task_assignments a on a.id=s.assignment_id
    join private.campus_ambassador_tasks t on t.id=a.task_id
    where s.status='under_review' and (p_campaign_id is null or t.campaign_id=p_campaign_id)
      and (p_cohort_id is null or t.cohort_id=p_cohort_id) and (p_college_id is null or exists(
        select 1 from private.campus_ambassador_memberships fm where fm.id=a.membership_id and fm.college_id=p_college_id))),
   'rows',coalesce((select jsonb_agg(jsonb_build_object('submission_id',q.submission_id,'assignment_id',q.assignment_id,
    'task_title',q.task_title,'campaign_title',q.campaign_title,'student_name',q.student_name,'college_name',q.college_name,
    'category',q.category,'revision',q.revision,'public_post_url',q.public_post_url,'text_summary',q.text_summary,
    'attendance_count',q.attendance_count,'collaboration_summary',q.collaboration_summary,'submitted_at',q.submitted_at)
    order by q.submitted_at,q.submission_id)
    from (select s.id submission_id,a.id assignment_id,t.title task_title,c.title campaign_title,p.display_name student_name,col.name college_name,
      t.category,s.revision,s.public_post_url,s.text_summary,s.attendance_count,s.collaboration_summary,s.submitted_at
      from private.campus_ambassador_task_submissions s join private.campus_ambassador_task_assignments a on a.id=s.assignment_id
      join private.campus_ambassador_tasks t on t.id=a.task_id join private.campus_ambassador_memberships m on m.id=a.membership_id
      join public.profiles p on p.user_id=m.applicant_user_id join public.colleges col on col.id=m.college_id
      left join private.campus_ambassador_campaigns c on c.id=t.campaign_id where s.status='under_review'
        and (p_campaign_id is null or t.campaign_id=p_campaign_id) and (p_cohort_id is null or t.cohort_id=p_cohort_id)
        and (p_college_id is null or m.college_id=p_college_id)
      order by s.submitted_at,s.id limit v_limit offset v_offset) q),'[]'::jsonb));
end; $$;
revoke all on function public.admin_campus_ambassador_task_reviews(integer,integer,uuid,uuid,uuid) from public,anon;
grant execute on function public.admin_campus_ambassador_task_reviews(integer,integer,uuid,uuid,uuid) to authenticated;

create or replace function public.admin_campus_ambassador_task_assignees(p_limit integer default 100,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_limit integer:=least(greatest(coalesce(p_limit,100),1),250); v_offset integer:=least(greatest(coalesce(p_offset,0),0),100000);
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_memberships m where m.status='active'
      and private.is_active_campus_ambassador(m.applicant_user_id,m.cohort_id)),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('membership_id',q.membership_id,'cohort_id',q.cohort_id,'college_id',q.college_id,
      'programme_name',q.programme_name,'cohort_name',q.cohort_name,'student_name',q.student_name,'college_name',q.college_name)
      order by q.programme_name,q.cohort_name,q.college_name,q.student_name,q.membership_id)
      from (select m.id membership_id,m.cohort_id,m.college_id,p.name programme_name,c.name cohort_name,
        pr.display_name student_name,col.name college_name
        from private.campus_ambassador_memberships m join private.campus_ambassador_cohorts c on c.id=m.cohort_id
        join private.campus_ambassador_programmes p on p.id=c.programme_id join public.profiles pr on pr.user_id=m.applicant_user_id
        join public.colleges col on col.id=m.college_id where m.status='active'
          and private.is_active_campus_ambassador(m.applicant_user_id,m.cohort_id)
        order by p.name,c.name,col.name,pr.display_name,m.id limit v_limit offset v_offset) q),'[]'::jsonb));
end; $$;
revoke all on function public.admin_campus_ambassador_task_assignees(integer,integer) from public,anon;
grant execute on function public.admin_campus_ambassador_task_assignees(integer,integer) to authenticated;

create or replace function public.admin_campus_ambassador_tasks(p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_limit integer:=least(greatest(coalesce(p_limit,25),1),50); v_offset integer:=least(greatest(coalesce(p_offset,0),0),100000);
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_tasks),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('task_id',q.id,'cohort_id',q.cohort_id,'campaign_id',q.campaign_id,
      'title',q.title,'category',q.category,'status',q.status,'due_at',q.due_at,'cohort_name',q.cohort_name,
      'campaign_title',q.campaign_title,'assignee_count',q.assignee_count) order by q.created_at desc,q.id)
      from (select t.id,t.cohort_id,t.campaign_id,t.title,t.category,t.status,t.due_at,t.created_at,c.name cohort_name,ca.title campaign_title,
        (select count(*)::integer from private.campus_ambassador_task_assignments a where a.task_id=t.id) assignee_count
        from private.campus_ambassador_tasks t join private.campus_ambassador_cohorts c on c.id=t.cohort_id
        left join private.campus_ambassador_campaigns ca on ca.id=t.campaign_id
        order by t.created_at desc,t.id limit v_limit offset v_offset) q),'[]'::jsonb));
end; $$;
revoke all on function public.admin_campus_ambassador_tasks(integer,integer) from public,anon;
grant execute on function public.admin_campus_ambassador_tasks(integer,integer) to authenticated;

create or replace function public.admin_set_campus_ambassador_task_status(p_task_id uuid,p_status text,p_reason text default null)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_task private.campus_ambassador_tasks%rowtype; v_allowed boolean:=false;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  select * into v_task from private.campus_ambassador_tasks t where t.id=p_task_id for update;
  if not found then raise exception 'task not found' using errcode='P0002'; end if;
  v_allowed:=case v_task.status when 'assigned' then p_status in ('paused','completed','cancelled')
    when 'paused' then p_status in ('assigned','cancelled') else false end;
  if not v_allowed or (p_status='cancelled' and char_length(btrim(coalesce(p_reason,''))) not between 8 and 1000) then
    raise exception 'invalid task lifecycle transition' using errcode='55000'; end if;
  if p_status='assigned' and not private.campus_ambassador_campaigns_enabled() then
    raise exception 'campaign tasks are disabled until a separately approved programme enablement' using errcode='55000'; end if;
  update private.campus_ambassador_tasks set status=p_status,updated_by=v_actor,updated_at=statement_timestamp() where id=v_task.id;
  if p_status='cancelled' then
    update private.campus_ambassador_task_assignments set status='cancelled',updated_at=statement_timestamp()
      where task_id=v_task.id and status in ('assigned','in_progress','changes_requested');
    insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
      select m.applicant_user_id,'submission_update','Campus Ambassador task cancelled',btrim(p_reason),
        'ambassador-task-cancelled:'||v_task.id::text||':'||m.id::text,'/ambassadors/tasks',
        'ambassador-task-cancelled:'||v_task.id::text||':'||m.id::text
      from private.campus_ambassador_task_assignments a join private.campus_ambassador_memberships m on m.id=a.membership_id
      where a.task_id=v_task.id and private.campus_ambassador_notifications_enabled(m.applicant_user_id)
      on conflict(source_event_key) where source_event_key is not null do nothing;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.task_status_changed','campus_ambassador_task',v_task.id,
      jsonb_build_object('from',v_task.status,'to',p_status,'reason_present',p_status='cancelled'));
  return true;
end; $$;
revoke all on function public.admin_set_campus_ambassador_task_status(uuid,text,text) from public,anon;
grant execute on function public.admin_set_campus_ambassador_task_status(uuid,text,text) to authenticated;

create or replace function public.admin_review_campus_ambassador_task_submission(p_submission_id uuid,p_decision text,p_reason text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_submission private.campus_ambassador_task_submissions%rowtype;
  v_assignment private.campus_ambassador_task_assignments%rowtype; v_member private.campus_ambassador_memberships%rowtype;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if p_decision is null or p_decision not in ('approved','changes_requested','rejected') or char_length(btrim(coalesce(p_reason,''))) not between 8 and 2000 then
    raise exception 'valid review decision and reason required' using errcode='22023'; end if;
  select * into v_submission from private.campus_ambassador_task_submissions s where s.id=p_submission_id for update;
  if not found then raise exception 'submission not found' using errcode='P0002'; end if;
  select * into v_assignment from private.campus_ambassador_task_assignments a where a.id=v_submission.assignment_id for update;
  select * into v_member from private.campus_ambassador_memberships m where m.id=v_assignment.membership_id;
  if v_member.applicant_user_id=v_actor then raise exception 'reviewers cannot review their own contribution' using errcode='42501'; end if;
  if v_submission.status<>'under_review' or v_assignment.current_revision<>v_submission.revision or v_assignment.status<>'under_review' then
    raise exception 'submission is stale or already decided' using errcode='40001'; end if;
  update private.campus_ambassador_task_submissions set status=p_decision,updated_at=statement_timestamp() where id=v_submission.id;
  update private.campus_ambassador_task_assignments set status=p_decision,updated_at=statement_timestamp() where id=v_assignment.id;
  insert into private.campus_ambassador_task_review_history(submission_id,reviewer_user_id,decision,reviewer_reason)
    values(v_submission.id,v_actor,p_decision,btrim(p_reason));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.task_reviewed','campus_ambassador_task_submission',v_submission.id,
      jsonb_build_object('decision',p_decision,'revision',v_submission.revision));
  insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
    select v_member.applicant_user_id,'submission_update','Task review update',btrim(p_reason),
      'ambassador-task-decision:'||v_submission.id::text||':'||p_decision,'/ambassadors/tasks',
      'ambassador-task-decision:'||v_submission.id::text||':'||p_decision
    where private.campus_ambassador_notifications_enabled(v_member.applicant_user_id)
    on conflict(source_event_key) where source_event_key is not null do nothing;
  return true;
end; $$;
revoke all on function public.admin_review_campus_ambassador_task_submission(uuid,text,text) from public,anon;
grant execute on function public.admin_review_campus_ambassador_task_submission(uuid,text,text) to authenticated;

-- Keep the legacy parameter for RPC compatibility, but never let a form claim
-- that training was completed. Completion can only come from the review RPC.
create or replace function public.admin_update_campus_ambassador_membership(
  p_membership_id uuid,p_status text,p_reason text default null,
  p_scoped_permissions text[] default array[]::text[],p_mark_training_complete boolean default false)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_member private.campus_ambassador_memberships%rowtype;
  v_cohort private.campus_ambassador_cohorts%rowtype; v_program private.campus_ambassador_programmes%rowtype; v_event uuid;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if p_mark_training_complete then raise exception 'training completion requires a recorded module review' using errcode='55000'; end if;
  if p_status is null or p_status not in ('training_pending','active','suspended','withdrawn','expired','revoked')
    or p_scoped_permissions is null or not (p_scoped_permissions <@ array['campus_outreach','campaign_reporting','approved_resource_access']::text[])
    or (p_reason is not null and char_length(btrim(p_reason)) not between 8 and 1000)
    or (p_status in ('suspended','withdrawn','expired','revoked') and p_reason is null) then
    raise exception 'valid membership status, scoped permissions and reason are required' using errcode='22023'; end if;
  select * into v_member from private.campus_ambassador_memberships m where m.id=p_membership_id for update;
  if not found then raise exception 'membership not found' using errcode='P0002'; end if;
  if v_member.applicant_user_id=v_actor then raise exception 'administrators cannot activate or review their own membership' using errcode='42501'; end if;
  select * into v_cohort from private.campus_ambassador_cohorts c where c.id=v_member.cohort_id;
  select * into v_program from private.campus_ambassador_programmes p where p.id=v_cohort.programme_id;
  if p_status='active' and (v_member.training_completed_at is null or v_member.training_review_status<>'approved'
      or v_program.lifecycle_status<>'active' or v_cohort.lifecycle_status<>'active'
      or v_cohort.starts_at>statement_timestamp() or v_cohort.ends_at<=statement_timestamp()
      or not private.campus_ambassador_student_eligible(v_member.applicant_user_id)) then
    raise exception 'approved training, active programme dates and current verified-student eligibility are required' using errcode='55000';
  end if;
  if p_status='active' and v_member.status not in ('training_pending','suspended') then
    raise exception 'membership cannot be activated from its current state' using errcode='55000'; end if;
  if p_status='suspended' and v_member.status not in ('training_pending','active') then
    raise exception 'membership cannot be suspended from its current state' using errcode='55000'; end if;
  if not ((v_member.status='training_pending' and p_status in ('training_pending','active','suspended','withdrawn','expired','revoked'))
      or (v_member.status='active' and p_status in ('suspended','withdrawn','expired','revoked'))
      or (v_member.status='suspended' and p_status in ('active','withdrawn','expired','revoked'))) then
    raise exception 'invalid membership lifecycle transition' using errcode='55000'; end if;
  if p_status='expired' and v_cohort.ends_at>statement_timestamp() then
    raise exception 'membership can expire only after the cohort end date' using errcode='55000'; end if;
  update private.campus_ambassador_memberships set status=p_status,
    scoped_permissions=case when p_status='active' then p_scoped_permissions else array[]::text[] end,
    status_reason=p_reason,status_changed_by=v_actor,updated_at=statement_timestamp() where id=v_member.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'campus_ambassador.membership_status_changed','campus_ambassador_membership',v_member.id,
      jsonb_build_object('from',v_member.status,'to',p_status,'training_marked_complete',false)) returning id into v_event;
  if p_status='active' then
    insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
      select v_member.applicant_user_id,'submission_update','Campus Ambassador membership activated',
        'Your reviewed training and current eligibility have been confirmed. The ambassador workspace is available.',
        'ambassador-membership:'||v_event::text,'/ambassadors/dashboard','ambassador-membership:'||v_event::text
      where private.campus_ambassador_notifications_enabled(v_member.applicant_user_id)
      on conflict(source_event_key) where source_event_key is not null do nothing;
  end if;
  return true;
end; $$;
revoke all on function public.admin_update_campus_ambassador_membership(uuid,text,text,text[],boolean) from public,anon;
grant execute on function public.admin_update_campus_ambassador_membership(uuid,text,text,text[],boolean) to authenticated;

create or replace function public.admin_campus_ambassador_memberships(p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_actor uuid:=(select auth.uid()); v_limit integer:=least(greatest(coalesce(p_limit,25),1),100); v_offset integer:=least(greatest(coalesce(p_offset,0),0),100000);
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_memberships),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('membership_id',m.id,'applicant_user_id',m.applicant_user_id,
      'applicant_name',pr.display_name,'programme_name',p.name,'cohort_name',c.name,'college_name',cl.name,
      'status',m.status,'training_completed',m.training_completed_at is not null,'training_review_status',m.training_review_status,
      'permissions',m.scoped_permissions,'status_reason',m.status_reason,'updated_at',m.updated_at)
      order by m.updated_at desc,m.id)
      from (select * from private.campus_ambassador_memberships order by updated_at desc,id limit v_limit offset v_offset) m
      join public.profiles pr on pr.user_id=m.applicant_user_id join private.campus_ambassador_cohorts c on c.id=m.cohort_id
      join private.campus_ambassador_programmes p on p.id=c.programme_id join public.colleges cl on cl.id=m.college_id),'[]'::jsonb));
end; $$;
revoke all on function public.admin_campus_ambassador_memberships(integer,integer) from public,anon;
grant execute on function public.admin_campus_ambassador_memberships(integer,integer) to authenticated;

comment on table private.campus_ambassador_task_submissions is
  'Text and public URL evidence only. File uploads, external URL retrieval, private student records and identity documents are intentionally unsupported.';
comment on table private.campus_ambassador_training_modules is
  'Programme training content and answer keys are private. Student RPCs return prompts and options without correct answers.';

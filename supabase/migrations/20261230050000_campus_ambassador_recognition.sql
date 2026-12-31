-- Phase 9D.4: private recognition, credentials, consented rankings and proposals.
-- Every activation flag is false by default. No live issuance or partnership is implied.

alter table private.campus_ambassador_feature_flags
  add column achievements_enabled boolean not null default false,
  add column certificate_issuance_enabled boolean not null default false,
  add column certificate_public_verification_enabled boolean not null default false,
  add column leaderboard_enabled boolean not null default false,
  add column partnership_proposals_enabled boolean not null default false,
  add column resource_centre_enabled boolean not null default false,
  add column programme_completion_enabled boolean not null default false;

alter table private.campus_ambassador_memberships
  add column programme_completed_at timestamptz,
  add column programme_completed_by uuid references auth.users(id) on delete set null,
  add column programme_completion_policy_version integer,
  add constraint campus_ambassador_completion_fields_consistent check (
    (programme_completed_at is null)=(programme_completed_by is null)
    and (programme_completed_at is null)=(programme_completion_policy_version is null)
  );

create function private.notify_campus_ambassador_administrators(p_event_key text,p_title text,p_body text,p_target_path text)
returns integer language plpgsql volatile security definer set search_path=''
as $$ declare r record; n integer:=0; k text; begin
 if p_event_key is null or char_length(p_event_key)>160 or p_title is null or char_length(p_title)>120
   or p_body is null or char_length(p_body)>500 or p_target_path not in('/admin/ambassadors/recognition','/admin/ambassadors/reviews') then return 0; end if;
 for r in select distinct x.user_id from public.user_roles x where x.role='administrator' loop
  if private.campus_ambassador_notifications_enabled(r.user_id) then
   k:='ambassador-admin:'||p_event_key||':'||r.user_id::text;
   insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
    values(r.user_id,'system',p_title,p_body,k,p_target_path,k)
    on conflict(source_event_key) where source_event_key is not null do nothing;
   n:=n+1;
  end if;
 end loop;
 return n;
end; $$;
revoke all on function private.notify_campus_ambassador_administrators(text,text,text,text) from public,anon,authenticated,service_role;

create table private.campus_ambassador_achievement_definitions(
  achievement_key text not null check(achievement_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(achievement_key) between 3 and 80),
  policy_version integer not null check(policy_version>0),
  title text not null check(char_length(btrim(title)) between 3 and 120),
  description text not null check(char_length(btrim(description)) between 12 and 1000),
  icon_key text not null check(icon_key in('graduation','users','sparkles','handshake','megaphone','award','calendar')),
  rule_type text not null check(rule_type in('training_approved','qualified_referrals','approved_task_categories','manual_review','programme_completion')),
  threshold integer not null default 1 check(threshold between 1 and 10000),
  task_categories text[] not null default array[]::text[],
  effective_at timestamptz not null,
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default statement_timestamp(),
  primary key(achievement_key,policy_version),
  check(expires_at is null or expires_at>effective_at),
  check((rule_type='approved_task_categories')=(cardinality(task_categories)>0)),
  check(task_categories <@ array['campus_promotion','instagram_content','linkedin_content','promotional_reels','poster_distribution','awareness_session','club_outreach','opportunity_promotion','student_feedback','training_completion','campus_partnership']::text[])
);
insert into private.campus_ambassador_achievement_definitions
 (achievement_key,policy_version,title,description,icon_key,rule_type,threshold,task_categories,effective_at)
values
 ('training-graduate',1,'Training Graduate','Completed mandatory ambassador training and received administrator approval.','graduation','training_approved',1,array[]::text[],statement_timestamp()),
 ('first-qualified-referral',1,'First Qualified Referral','Earned through one authoritative referral that reached the qualified state.','users','qualified_referrals',1,array[]::text[],statement_timestamp()),
 ('opportunity-advocate',1,'Opportunity Advocate','Earned through five approved opportunity-awareness contributions.','megaphone','approved_task_categories',5,array['opportunity_promotion'],statement_timestamp()),
 ('creative-contributor',1,'Creative Contributor','Earned through three approved original promotional content contributions.','sparkles','approved_task_categories',3,array['instagram_content','linkedin_content','promotional_reels'],statement_timestamp()),
 ('campus-connector',1,'Campus Connector','Earned through one reviewed campus-club collaboration.','handshake','approved_task_categories',1,array['club_outreach'],statement_timestamp()),
 ('community-builder',1,'Community Builder','Earned through three approved campus-awareness activities.','calendar','approved_task_categories',3,array['awareness_session'],statement_timestamp()),
 ('campus-leadership-recognition',1,'Campus Leadership Recognition','Administrator-reviewed sustained contribution and conduct.','award','manual_review',1,array[]::text[],statement_timestamp()),
 ('programme-graduate',1,'Programme Graduate','Completed reviewed programme requirements.','graduation','programme_completion',1,array[]::text[],statement_timestamp())
on conflict(achievement_key,policy_version) do nothing;

create table private.campus_ambassador_achievement_awards(
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references private.campus_ambassador_memberships(id) on delete restrict,
  achievement_key text not null,
  policy_version integer not null,
  source_type text not null check(source_type in('training','qualified_referral','approved_task_set','manual_review','programme_completion')),
  source_id uuid not null,
  evidence_source_ids uuid[] not null check(cardinality(evidence_source_ids)>0 and cardinality(evidence_source_ids)<=100),
  status text not null default 'issued' check(status in('issued','revoked','superseded')),
  awarded_by uuid references auth.users(id) on delete set null,
  award_reason text check(award_reason is null or char_length(btrim(award_reason)) between 8 and 2000),
  issued_at timestamptz not null default statement_timestamp(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  revocation_reason text check(revocation_reason is null or char_length(btrim(revocation_reason)) between 8 and 2000),
  foreign key(achievement_key,policy_version) references private.campus_ambassador_achievement_definitions(achievement_key,policy_version) on delete restrict,
  unique(membership_id,achievement_key,policy_version,source_type,source_id),
  check((status='revoked' and revoked_at is not null and revoked_by is not null and revocation_reason is not null)
    or (status<>'revoked' and revoked_at is null and revoked_by is null and revocation_reason is null))
);
create index campus_ambassador_achievement_award_member_idx on private.campus_ambassador_achievement_awards(membership_id,issued_at desc,id);
create table private.campus_ambassador_achievement_history(
  id uuid primary key default gen_random_uuid(), award_id uuid not null references private.campus_ambassador_achievement_awards(id) on delete restrict,
  actor_user_id uuid references auth.users(id) on delete set null, event_type text not null check(event_type in('issued','revoked','superseded')),
  reason text not null check(char_length(btrim(reason)) between 8 and 2000), created_at timestamptz not null default statement_timestamp()
);

create table private.campus_ambassador_completion_policies(
  version integer primary key check(version>0), minimum_approved_tasks integer not null check(minimum_approved_tasks between 0 and 1000),
  effective_at timestamptz not null, expires_at timestamptz, created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default statement_timestamp(), check(expires_at is null or expires_at>effective_at)
);
insert into private.campus_ambassador_completion_policies(version,minimum_approved_tasks,effective_at)
values(1,3,statement_timestamp()) on conflict(version) do nothing;
create table private.campus_ambassador_completion_reviews(
  id uuid primary key default gen_random_uuid(), membership_id uuid not null references private.campus_ambassador_memberships(id) on delete restrict,
  policy_version integer not null references private.campus_ambassador_completion_policies(version) on delete restrict,
  status text not null default 'pending' check(status in('pending','approved','changes_requested','declined','withdrawn','superseded')),
  submitted_by uuid not null references auth.users(id) on delete restrict, reviewer_user_id uuid references auth.users(id) on delete set null,
  member_feedback text check(member_feedback is null or char_length(member_feedback)<=2000), internal_note text check(internal_note is null or char_length(internal_note)<=4000),
  submitted_at timestamptz not null default statement_timestamp(), reviewed_at timestamptz, updated_at timestamptz not null default statement_timestamp(),
  check((status in('approved','changes_requested','declined'))=(reviewed_at is not null and reviewer_user_id is not null))
);
create unique index campus_ambassador_completion_one_pending_idx on private.campus_ambassador_completion_reviews(membership_id) where status in('pending','changes_requested');
create table private.campus_ambassador_completion_history(
 id uuid primary key default gen_random_uuid(), completion_id uuid not null references private.campus_ambassador_completion_reviews(id) on delete restrict,
 actor_user_id uuid references auth.users(id) on delete set null, status text not null, member_feedback text, internal_note text,
 created_at timestamptz not null default statement_timestamp()
);

create table private.campus_ambassador_certificate_policies(
 certificate_type text not null check(certificate_type in('appointment','participation','completion','achievement','leadership')),
 version integer not null check(version>0), enabled boolean not null default false,
 minimum_approved_tasks integer not null default 0 check(minimum_approved_tasks between 0 and 1000),
 effective_at timestamptz not null, expires_at timestamptz, created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default statement_timestamp(), primary key(certificate_type,version), check(expires_at is null or expires_at>effective_at)
);
insert into private.campus_ambassador_certificate_policies(certificate_type,version,enabled,minimum_approved_tasks,effective_at)
select t,1,false,case when t='participation' then 1 else 0 end,statement_timestamp()
from unnest(array['appointment','participation','completion','achievement','leadership']::text[]) as t
on conflict(certificate_type,version) do nothing;

create table private.campus_ambassador_certificates(
 id uuid primary key default gen_random_uuid(), certificate_number text unique,
 membership_id uuid not null references private.campus_ambassador_memberships(id) on delete restrict,
 certificate_type text not null check(certificate_type in('appointment','participation','completion','achievement','leadership')),
 achievement_award_id uuid references private.campus_ambassador_achievement_awards(id) on delete restrict,
 completion_review_id uuid references private.campus_ambassador_completion_reviews(id) on delete restrict,
 policy_version integer not null check(policy_version>0), recipient_display_name text not null check(char_length(btrim(recipient_display_name)) between 2 and 100),
 qualifying_evidence jsonb not null default '[]'::jsonb check(jsonb_typeof(qualifying_evidence)='array' and jsonb_array_length(qualifying_evidence)<=1000),
 status text not null default 'pending' check(status in('pending','issued','declined','revoked','superseded')),
 requested_by uuid not null references auth.users(id) on delete restrict, reviewed_by uuid references auth.users(id) on delete set null,
 review_reason text check(review_reason is null or char_length(btrim(review_reason)) between 8 and 2000),
 requested_at timestamptz not null default statement_timestamp(), issued_at timestamptz, revoked_at timestamptz,
 supersedes_id uuid references private.campus_ambassador_certificates(id) on delete restrict,
 created_at timestamptz not null default statement_timestamp(),
 check((certificate_type='achievement' or certificate_type='leadership')=(achievement_award_id is not null)),
 check((certificate_type='completion')=(completion_review_id is not null)),
 check((status in('issued','revoked','superseded'))=(issued_at is not null and certificate_number is not null and reviewed_by is not null)),
 check((status='revoked')=(revoked_at is not null))
);
create unique index campus_ambassador_certificate_active_once_idx on private.campus_ambassador_certificates
 (membership_id,certificate_type,coalesce(achievement_award_id,'00000000-0000-0000-0000-000000000000'::uuid),coalesce(completion_review_id,'00000000-0000-0000-0000-000000000000'::uuid))
 where status in('pending','issued','revoked');
create index campus_ambassador_certificate_member_idx on private.campus_ambassador_certificates(membership_id,requested_at desc,id);
create table private.campus_ambassador_certificate_history(
 id uuid primary key default gen_random_uuid(), certificate_id uuid not null references private.campus_ambassador_certificates(id) on delete restrict,
 actor_user_id uuid references auth.users(id) on delete set null, event_type text not null check(event_type in('requested','issued','declined','revoked','superseded','public_enabled','public_disabled','appeal')),
 reason text not null check(char_length(btrim(reason)) between 8 and 2000), created_at timestamptz not null default statement_timestamp()
);
create table private.campus_ambassador_certificate_verification_tokens(
 certificate_id uuid primary key references private.campus_ambassador_certificates(id) on delete restrict,
 token_hash bytea not null unique, show_recipient boolean not null default false, consent_version text not null,
 consent_at timestamptz not null, active boolean not null default true, created_at timestamptz not null default statement_timestamp(), revoked_at timestamptz
);
-- A keyed caller fingerprint is supplied only by the server-side verifier route.
-- API roles cannot call the rate-limited verifier or read this private table.
create table private.campus_ambassador_certificate_verify_rate_limits(
  rate_key bytea primary key check(octet_length(rate_key)=32),
  window_started_at timestamptz not null,
  request_count integer not null check(request_count between 1 and 1000),
  updated_at timestamptz not null default statement_timestamp()
);
create index campus_ambassador_certificate_verify_rate_cleanup_idx
  on private.campus_ambassador_certificate_verify_rate_limits(updated_at);
create table private.campus_ambassador_certificate_appeals(
 id uuid primary key default gen_random_uuid(), certificate_id uuid not null references private.campus_ambassador_certificates(id) on delete restrict,
 membership_id uuid not null references private.campus_ambassador_memberships(id) on delete restrict,
 category text not null check(category in('incorrect_name','wrong_programme','eligibility','revoked_recognition','duplicate_or_missing','other')),
 member_message text not null check(char_length(btrim(member_message)) between 20 and 2000), status text not null default 'submitted'
 check(status in('submitted','under_review','changes_requested','resolved','declined','withdrawn')),
 member_feedback text check(member_feedback is null or char_length(member_feedback)<=2000), internal_note text check(internal_note is null or char_length(internal_note)<=4000),
 reviewer_user_id uuid references auth.users(id) on delete set null, created_at timestamptz not null default statement_timestamp(), updated_at timestamptz not null default statement_timestamp()
);
create index campus_ambassador_certificate_appeals_queue_idx on private.campus_ambassador_certificate_appeals(status,created_at,id);

create table private.campus_ambassador_leaderboard_consent(
 membership_id uuid primary key references private.campus_ambassador_memberships(id) on delete restrict,
 opted_in boolean not null default false, public_alias text check(public_alias is null or public_alias ~ '^[A-Za-z0-9][A-Za-z0-9 _.-]{2,39}$'),
 show_campus boolean not null default false, consent_version text not null, consent_at timestamptz not null,
 withdrawn_at timestamptz, updated_at timestamptz not null default statement_timestamp(),
 check(not opted_in or public_alias is not null), check(opted_in=(withdrawn_at is null))
);
create table private.campus_ambassador_leaderboard_consent_history(
 id uuid primary key default gen_random_uuid(), membership_id uuid not null references private.campus_ambassador_memberships(id) on delete restrict,
 actor_user_id uuid not null references auth.users(id) on delete restrict, opted_in boolean not null, public_alias text,
 show_campus boolean not null, consent_version text not null, created_at timestamptz not null default statement_timestamp()
);

-- The existing campaign resource catalogue is the resource centre. Old resources without
-- reviewed rights/provenance are not returned by the new ambassador-facing RPC.
alter table private.campus_ambassador_campaign_resources
 add column category text not null default 'general' check(category in('logo','brand_guidelines','instagram_post','instagram_story','reel_brief','linkedin_caption','campus_poster','qr_poster','presentation','onboarding_guide','opportunity_awareness','disclosure_guidance','general')),
 add column description text not null default '' check(char_length(description)<=2000),
 add column source_provenance text,
 add column usage_rights text,
 add column approved_use_instructions text,
 add column accessibility_text text,
 add column effective_at timestamptz not null default statement_timestamp(),
 add column expires_at timestamptz,
 add column version integer not null default 1 check(version>0),
 add column revoked_reason text;
alter table private.campus_ambassador_campaign_resources add constraint campus_ambassador_resource_expiry_check check(expires_at is null or expires_at>effective_at);
create table private.campus_ambassador_resource_history(
 id uuid primary key default gen_random_uuid(), resource_id uuid not null references private.campus_ambassador_campaign_resources(id) on delete restrict,
 actor_user_id uuid not null references auth.users(id) on delete restrict, event_type text not null check(event_type in('approved','updated','revoked','expired')),
 resource_version integer not null check(resource_version>0), resource_snapshot jsonb not null,
 reason text not null check(char_length(btrim(reason)) between 8 and 2000), created_at timestamptz not null default statement_timestamp()
);

create table private.campus_ambassador_partnership_proposals(
 id uuid primary key default gen_random_uuid(), membership_id uuid not null references private.campus_ambassador_memberships(id) on delete restrict,
 programme_id uuid not null references private.campus_ambassador_programmes(id) on delete restrict,
 cohort_id uuid not null references private.campus_ambassador_cohorts(id) on delete restrict,
 college_id uuid not null references public.colleges(id) on delete restrict,
 idempotency_key uuid not null default gen_random_uuid(), category text not null check(category in('student_club','technical_society','entrepreneurship_cell','placement_awareness','college_fest','hackathon','opportunity_workshop','campus_launch')),
 organisation_name text not null check(char_length(btrim(organisation_name)) between 2 and 160), objective text not null check(char_length(btrim(objective)) between 20 and 2000),
 proposed_activities text not null check(char_length(btrim(proposed_activities)) between 20 and 3000), expected_month date, expected_participation integer check(expected_participation is null or expected_participation between 0 and 100000),
 public_website text check(public_website is null or (public_website ~ '^https://[^/@[:space:]]+(/|$)' and char_length(public_website)<=2048)),
 summary text not null default '' check(char_length(summary)<=3000), status text not null default 'draft'
 check(status in('draft','submitted','under_review','changes_requested','approved','declined','withdrawn','archived')),
 member_feedback text check(member_feedback is null or char_length(member_feedback)<=2000), internal_note text check(internal_note is null or char_length(internal_note)<=4000),
 reviewer_user_id uuid references auth.users(id) on delete set null, submitted_at timestamptz, decided_at timestamptz,
 created_at timestamptz not null default statement_timestamp(), updated_at timestamptz not null default statement_timestamp(),
 foreign key(cohort_id,programme_id) references private.campus_ambassador_cohorts(id,programme_id)
);
create unique index campus_ambassador_partnership_idempotency_idx on private.campus_ambassador_partnership_proposals(membership_id,idempotency_key);
create unique index campus_ambassador_partnership_one_open_idx on private.campus_ambassador_partnership_proposals(membership_id,lower(organisation_name),category)
 where status in('draft','submitted','under_review','changes_requested');
create index campus_ambassador_partnership_queue_idx on private.campus_ambassador_partnership_proposals(status,updated_at desc,id);
create table private.campus_ambassador_partnership_history(
 id uuid primary key default gen_random_uuid(), proposal_id uuid not null references private.campus_ambassador_partnership_proposals(id) on delete restrict,
 actor_user_id uuid references auth.users(id) on delete set null, status text not null, member_feedback text, internal_note text,
 created_at timestamptz not null default statement_timestamp()
);
create table private.campus_ambassador_partnership_authorizations(
 id uuid primary key default gen_random_uuid(), proposal_id uuid not null references private.campus_ambassador_partnership_proposals(id) on delete restrict,
 verified_organisation_name text not null check(char_length(btrim(verified_organisation_name)) between 2 and 200),
 permission_reference text not null check(char_length(btrim(permission_reference)) between 4 and 1000), approved_scope text not null check(char_length(btrim(approved_scope)) between 8 and 2000),
 effective_at timestamptz not null, expires_at timestamptz not null, logo_use_allowed boolean not null default false, public_listing_allowed boolean not null default false,
 approved_by uuid not null references auth.users(id) on delete restrict, created_at timestamptz not null default statement_timestamp(), revoked_at timestamptz,
 revoked_by uuid references auth.users(id) on delete set null, revocation_reason text, check(expires_at>effective_at),
 check((revoked_at is null)=(revoked_by is null and revocation_reason is null))
);

do $$ declare t text; begin
 foreach t in array array[
  'campus_ambassador_achievement_definitions','campus_ambassador_achievement_awards','campus_ambassador_achievement_history',
  'campus_ambassador_completion_policies','campus_ambassador_completion_reviews','campus_ambassador_completion_history','campus_ambassador_certificate_policies',
  'campus_ambassador_certificates','campus_ambassador_certificate_history','campus_ambassador_certificate_verification_tokens','campus_ambassador_certificate_appeals',
  'campus_ambassador_certificate_verify_rate_limits',
  'campus_ambassador_leaderboard_consent','campus_ambassador_leaderboard_consent_history','campus_ambassador_resource_history',
  'campus_ambassador_partnership_proposals','campus_ambassador_partnership_history','campus_ambassador_partnership_authorizations'
 ] loop execute format('alter table private.%I enable row level security',t); execute format('revoke all on private.%I from public,anon,authenticated,service_role',t); end loop;
end $$;
revoke all on private.campus_ambassador_campaign_resources from public,anon,authenticated,service_role;
comment on table private.campus_ambassador_certificates is 'Owner-scoped honorary credentials. No public lookup without a separate holder opt-in and default-off public verification gate.';
comment on table private.campus_ambassador_leaderboard_consent is 'Explicit member-managed opt-in. Public aliases are required and opt-out is immediately reflected by the read RPC.';
comment on table private.campus_ambassador_partnership_authorizations is 'Recorded written authorization only. Proposal approval is not a formal partnership.';

-- Admin-configurable definitions are immutable by version. The next version supersedes by effective date.
create or replace function public.admin_create_campus_ambassador_achievement_policy(
 p_key text,p_version integer,p_title text,p_description text,p_icon text,p_rule text,p_threshold integer,p_categories text[],p_effective_at timestamptz,p_reason text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_key is null or p_version is null or p_title is null or p_description is null or p_icon is null or p_rule is null or p_threshold is null or p_effective_at is null
   or p_reason is null or char_length(btrim(p_reason)) not between 8 and 1000 then raise exception 'valid achievement policy required' using errcode='22023'; end if;
 if exists(select 1 from private.campus_ambassador_achievement_definitions d where d.achievement_key=p_key and d.policy_version>=p_version) then raise exception 'achievement policy version must increase' using errcode='23505'; end if;
 insert into private.campus_ambassador_achievement_definitions(achievement_key,policy_version,title,description,icon_key,rule_type,threshold,task_categories,effective_at,created_by)
  values(p_key,p_version,btrim(p_title),btrim(p_description),p_icon,p_rule,p_threshold,coalesce(p_categories,array[]::text[]),p_effective_at,u);
 insert into public.audit_logs(actor_id,action,entity_type,metadata) values(u,'campus_ambassador.achievement_policy_created','campus_ambassador_achievement',jsonb_build_object('key',p_key,'version',p_version,'reason',btrim(p_reason)));
 return true;
end; $$;
revoke all on function public.admin_create_campus_ambassador_achievement_policy(text,integer,text,text,text,text,integer,text[],timestamptz,text) from public,anon;
grant execute on function public.admin_create_campus_ambassador_achievement_policy(text,integer,text,text,text,text,integer,text[],timestamptz,text) to authenticated;

create or replace function public.my_campus_ambassador_recognition(p_membership uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if not exists(select 1 from private.campus_ambassador_memberships m where m.id=p_membership and m.applicant_user_id=u) then raise exception 'membership not found' using errcode='42501'; end if;
 if not coalesce((select f.achievements_enabled or f.certificate_issuance_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then
  return jsonb_build_object('enabled',false,'achievements_enabled',false,'certificates_enabled',false,'public_verification_enabled',false,'achievements','[]'::jsonb,'certificates','[]'::jsonb);
 end if;
 return jsonb_build_object('enabled',true,
  'achievements_enabled',coalesce((select f.achievements_enabled from private.campus_ambassador_feature_flags f where f.singleton),false),
  'certificates_enabled',coalesce((select f.certificate_issuance_enabled from private.campus_ambassador_feature_flags f where f.singleton),false),
  'public_verification_enabled',coalesce((select f.certificate_public_verification_enabled from private.campus_ambassador_feature_flags f where f.singleton),false),
  'achievements',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'key',d.achievement_key,'title',d.title,'description',d.description,'icon',d.icon_key,'status',a.status,'issued_at',a.issued_at,'reason',a.award_reason) order by a.issued_at desc,a.id) from private.campus_ambassador_achievement_awards a join private.campus_ambassador_achievement_definitions d on d.achievement_key=a.achievement_key and d.policy_version=a.policy_version where a.membership_id=p_membership),'[]'::jsonb),
  'certificates',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'certificate_number',c.certificate_number,'type',c.certificate_type,'status',c.status,'issued_at',c.issued_at,'review_feedback',c.review_reason,'show_recipient',t.show_recipient,'public_active',t.active) order by c.requested_at desc,c.id) from private.campus_ambassador_certificates c left join private.campus_ambassador_certificate_verification_tokens t on t.certificate_id=c.id where c.membership_id=p_membership),'[]'::jsonb));
end; $$;
revoke all on function public.my_campus_ambassador_recognition(uuid) from public,anon;
grant execute on function public.my_campus_ambassador_recognition(uuid) to authenticated;

create or replace function public.admin_reconcile_campus_ambassador_achievements(p_membership uuid)
returns integer language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); m private.campus_ambassador_memberships%rowtype; d record; evidence uuid[]; inserted integer:=0; aid uuid;
begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if not coalesce((select f.achievements_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then raise exception 'achievement awards disabled' using errcode='55000'; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=p_membership for update;
 if not found or m.status<>'active' or m.training_review_status<>'approved' or not private.campus_ambassador_student_eligible(m.applicant_user_id) then raise exception 'eligible active ambassador required' using errcode='42501'; end if;
 for d in select x.* from private.campus_ambassador_achievement_definitions x where x.effective_at<=statement_timestamp() and (x.expires_at is null or x.expires_at>statement_timestamp()) and x.rule_type<>'manual_review' order by x.achievement_key loop
  evidence:=array[]::uuid[];
  if d.rule_type='training_approved' and m.training_review_status='approved' and m.training_completed_at is not null then evidence:=array[m.id];
  elsif d.rule_type='qualified_referrals' then
   select coalesce(array_agg(y.id order by y.attributed_at,y.id),'{}'::uuid[]) into evidence from (select r.id,a.attributed_at from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id where a.membership_id=m.id and r.status='qualified' order by a.attributed_at,r.id limit d.threshold) y;
  elsif d.rule_type='approved_task_categories' then
   select coalesce(array_agg(y.id order by y.submitted_at,y.id),'{}'::uuid[]) into evidence from (select s.id,s.submitted_at from private.campus_ambassador_task_submissions s join private.campus_ambassador_task_assignments a on a.id=s.assignment_id join private.campus_ambassador_tasks t on t.id=a.task_id where a.membership_id=m.id and s.status='approved' and t.category=any(d.task_categories) order by s.submitted_at,s.id limit d.threshold) y;
  elsif d.rule_type='programme_completion' and m.programme_completed_at is not null then evidence:=array[m.id]; end if;
  if cardinality(evidence)>=d.threshold or d.rule_type in('training_approved','programme_completion') and cardinality(evidence)>0 then
   insert into private.campus_ambassador_achievement_awards(membership_id,achievement_key,policy_version,source_type,source_id,evidence_source_ids)
    values(m.id,d.achievement_key,d.policy_version,case d.rule_type when 'training_approved' then 'training' when 'qualified_referrals' then 'qualified_referral' when 'approved_task_categories' then 'approved_task_set' else 'programme_completion' end,m.id,evidence)
    on conflict do nothing returning id into aid;
   if aid is not null then inserted:=inserted+1;
    insert into private.campus_ambassador_achievement_history(award_id,actor_user_id,event_type,reason) values(aid,u,'issued','Idempotent award reconciliation from current reviewed programme evidence.');
    if private.campus_ambassador_notifications_enabled(m.applicant_user_id) then insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
      values(m.applicant_user_id,'system','Campus achievement earned','A reviewed Campus Ambassador achievement was added to your recognition history.','ambassador-achievement:'||aid::text,'/ambassadors/achievements','ambassador-achievement:'||aid::text) on conflict(source_event_key) where source_event_key is not null do nothing; end if;
   end if;
  end if;
 end loop;
 return inserted;
end; $$;
revoke all on function public.admin_reconcile_campus_ambassador_achievements(uuid) from public,anon;
grant execute on function public.admin_reconcile_campus_ambassador_achievements(uuid) to authenticated;

create unique index campus_ambassador_certificate_one_open_appeal_idx
 on private.campus_ambassador_certificate_appeals(certificate_id)
 where status in('submitted','under_review','changes_requested');

create or replace function public.request_campus_ambassador_completion_review(p_membership uuid)
returns uuid language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); m private.campus_ambassador_memberships%rowtype; pol private.campus_ambassador_completion_policies%rowtype; n integer; id uuid; prior private.campus_ambassador_completion_reviews%rowtype; begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if not coalesce((select f.programme_completion_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then raise exception 'programme completion disabled' using errcode='55000'; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=p_membership and x.applicant_user_id=u and x.status='active' and x.training_review_status='approved' for update;
 if not found or not private.is_active_campus_ambassador(u,m.cohort_id) or m.programme_completed_at is not null then raise exception 'eligible active membership required' using errcode='42501'; end if;
 if private.user_has_active_restriction(u,'account_access') or private.user_has_active_restriction(u,'student_access') then raise exception 'restricted accounts cannot request programme completion' using errcode='42501'; end if;
 select * into pol from private.campus_ambassador_completion_policies p where p.effective_at<=statement_timestamp() and (p.expires_at is null or p.expires_at>statement_timestamp()) order by p.version desc limit 1;
 if not found then raise exception 'completion policy unavailable' using errcode='55000'; end if;
 select count(distinct a.id) into n from private.campus_ambassador_task_assignments a join private.campus_ambassador_task_submissions s on s.assignment_id=a.id where a.membership_id=m.id and s.status='approved';
 if n<pol.minimum_approved_tasks then raise exception 'required reviewed activities are incomplete' using errcode='42501'; end if;
 select * into prior from private.campus_ambassador_completion_reviews x where x.membership_id=m.id and x.status='changes_requested' order by x.updated_at desc,x.id desc limit 1 for update;
 if found then
  id:=prior.id;
  update private.campus_ambassador_completion_reviews as review set status='pending',policy_version=pol.version,submitted_by=u,reviewer_user_id=null,member_feedback=null,internal_note=null,submitted_at=statement_timestamp(),reviewed_at=null,updated_at=statement_timestamp() where review.id=prior.id;
 else
  insert into private.campus_ambassador_completion_reviews(membership_id,policy_version,submitted_by) values(m.id,pol.version,u) returning campus_ambassador_completion_reviews.id into id;
 end if;
 insert into private.campus_ambassador_completion_history(completion_id,actor_user_id,status,member_feedback,internal_note) values(id,u,'pending',null,null);
 perform private.notify_campus_ambassador_administrators('completion-request:'||id::text||':'||to_char(statement_timestamp(),'YYYYMMDDHH24MISSMS'),'Programme completion review received','A member requested a private programme completion review.','/admin/ambassadors/recognition');
 return id;
end; $$;
revoke all on function public.request_campus_ambassador_completion_review(uuid) from public,anon;
grant execute on function public.request_campus_ambassador_completion_review(uuid) to authenticated;

create or replace function public.submit_campus_ambassador_certificate_appeal(p_certificate uuid,p_category text,p_message text)
returns uuid language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); c private.campus_ambassador_certificates%rowtype; a private.campus_ambassador_certificate_appeals%rowtype; appeal_id uuid; begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if p_category not in('incorrect_name','wrong_programme','eligibility','revoked_recognition','duplicate_or_missing','other') or p_message is null or char_length(btrim(p_message)) not between 20 and 2000 then raise exception 'valid correction request required' using errcode='22023'; end if;
 select x.* into c from private.campus_ambassador_certificates x join private.campus_ambassador_memberships m on m.id=x.membership_id where x.id=p_certificate and m.applicant_user_id=u for update of x;
 if not found then raise exception 'owned credential not found' using errcode='42501'; end if;
 select x.* into a from private.campus_ambassador_certificate_appeals x where x.certificate_id=c.id and x.status='changes_requested' for update;
 if found then
  appeal_id:=a.id;
  update private.campus_ambassador_certificate_appeals set category=p_category,member_message=btrim(p_message),status='submitted',member_feedback=null,internal_note=null,reviewer_user_id=null,updated_at=statement_timestamp() where id=appeal_id;
 else
  select x.* into a from private.campus_ambassador_certificate_appeals x where x.certificate_id=c.id and x.status in('submitted','under_review') for update;
  if found then raise exception 'a certificate appeal is already under review' using errcode='23505'; end if;
  insert into private.campus_ambassador_certificate_appeals(certificate_id,membership_id,category,member_message) values(c.id,c.membership_id,p_category,btrim(p_message)) returning id into appeal_id;
 end if;
 insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason) values(c.id,u,'appeal','Member submitted a private correction or recognition appeal.');
 perform private.notify_campus_ambassador_administrators('certificate-appeal:'||appeal_id::text||':'||to_char(statement_timestamp(),'YYYYMMDDHH24MISSMS'),'Certificate correction request received','A private certificate correction or review request is ready for administrator review.','/admin/ambassadors/recognition');
 return appeal_id;
end; $$;
revoke all on function public.submit_campus_ambassador_certificate_appeal(uuid,text,text) from public,anon;
grant execute on function public.submit_campus_ambassador_certificate_appeal(uuid,text,text) to authenticated;

create or replace function public.admin_award_campus_ambassador_manual_achievement(p_membership uuid,p_key text,p_evidence uuid[],p_reason text)
returns uuid language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); m private.campus_ambassador_memberships%rowtype; d private.campus_ambassador_achievement_definitions%rowtype; a uuid; source uuid;
begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if not coalesce((select f.achievements_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then raise exception 'achievement awards disabled' using errcode='55000'; end if;
 if p_reason is null or char_length(btrim(p_reason)) not between 12 and 2000 or cardinality(coalesce(p_evidence,array[]::uuid[])) not between 1 and 100 then raise exception 'review reason and evidence are required' using errcode='22023'; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=p_membership for update;
 if not found or m.status<>'active' or m.training_review_status<>'approved' or not private.campus_ambassador_student_eligible(m.applicant_user_id) then raise exception 'eligible active ambassador required' using errcode='42501'; end if;
 select * into d from private.campus_ambassador_achievement_definitions x where x.achievement_key=p_key and x.rule_type='manual_review' and x.effective_at<=statement_timestamp() and (x.expires_at is null or x.expires_at>statement_timestamp()) order by x.policy_version desc limit 1;
 if not found then raise exception 'manual achievement policy not found' using errcode='P0002'; end if;
 if exists(select 1 from unnest(p_evidence) e where not exists(select 1 from private.campus_ambassador_task_submissions s join private.campus_ambassador_task_assignments a on a.id=s.assignment_id where s.id=e and a.membership_id=m.id and s.status='approved') and not exists(select 1 from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id where r.id=e and a.membership_id=m.id and r.status='qualified')) then raise exception 'evidence must reference reviewed member contributions' using errcode='42501'; end if;
 source:=p_evidence[1];
 insert into private.campus_ambassador_achievement_awards(membership_id,achievement_key,policy_version,source_type,source_id,evidence_source_ids,awarded_by,award_reason)
  values(m.id,d.achievement_key,d.policy_version,'manual_review',source,p_evidence,u,btrim(p_reason)) on conflict do nothing returning id into a;
 if a is null then select x.id into a from private.campus_ambassador_achievement_awards x where x.membership_id=m.id and x.achievement_key=d.achievement_key and x.policy_version=d.policy_version and x.source_type='manual_review' and x.source_id=source; end if;
 if a is not null and not exists(select 1 from private.campus_ambassador_achievement_history h where h.award_id=a and h.event_type='issued') then insert into private.campus_ambassador_achievement_history(award_id,actor_user_id,event_type,reason) values(a,u,'issued',btrim(p_reason)); end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.manual_achievement_awarded','campus_ambassador_achievement_award',a,jsonb_build_object('key',d.achievement_key,'evidence_count',cardinality(p_evidence)));
 return a;
end; $$;
revoke all on function public.admin_award_campus_ambassador_manual_achievement(uuid,text,uuid[],text) from public,anon;
grant execute on function public.admin_award_campus_ambassador_manual_achievement(uuid,text,uuid[],text) to authenticated;

create or replace function public.admin_revoke_campus_ambassador_achievement(p_award uuid,p_reason text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); a private.campus_ambassador_achievement_awards%rowtype; begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_reason is null or char_length(btrim(p_reason)) not between 8 and 2000 then raise exception 'review reason required' using errcode='22023'; end if;
 select * into a from private.campus_ambassador_achievement_awards x where x.id=p_award for update;
 if not found then raise exception 'achievement not found' using errcode='P0002'; end if;
 if a.status='revoked' then return true; end if;
 update private.campus_ambassador_achievement_awards set status='revoked',revoked_at=statement_timestamp(),revoked_by=u,revocation_reason=btrim(p_reason) where id=a.id;
 insert into private.campus_ambassador_achievement_history(award_id,actor_user_id,event_type,reason) values(a.id,u,'revoked',btrim(p_reason));
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.achievement_revoked','campus_ambassador_achievement_award',a.id,jsonb_build_object('key',a.achievement_key));
 return true;
end; $$;
revoke all on function public.admin_revoke_campus_ambassador_achievement(uuid,text) from public,anon;
grant execute on function public.admin_revoke_campus_ambassador_achievement(uuid,text) to authenticated;

create or replace function public.admin_set_campus_ambassador_certificate_policy(p_type text,p_version integer,p_enabled boolean,p_min_tasks integer,p_effective_at timestamptz,p_reason text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_type not in('appointment','participation','completion','achievement','leadership') or p_version<1 or p_enabled is null or p_min_tasks not between 0 and 1000 or p_effective_at is null or p_reason is null or char_length(btrim(p_reason)) not between 8 and 1000 then raise exception 'valid certificate policy required' using errcode='22023'; end if;
 if exists(select 1 from private.campus_ambassador_certificate_policies x where x.certificate_type=p_type and x.version>=p_version) then raise exception 'certificate policy version must increase' using errcode='23505'; end if;
 insert into private.campus_ambassador_certificate_policies(certificate_type,version,enabled,minimum_approved_tasks,effective_at,created_by) values(p_type,p_version,p_enabled,p_min_tasks,p_effective_at,u);
 insert into public.audit_logs(actor_id,action,entity_type,metadata) values(u,'campus_ambassador.certificate_policy_created','campus_ambassador_certificate_policy',jsonb_build_object('type',p_type,'version',p_version,'enabled',p_enabled,'reason',btrim(p_reason)));
 return true;
end; $$;
revoke all on function public.admin_set_campus_ambassador_certificate_policy(text,integer,boolean,integer,timestamptz,text) from public,anon;
grant execute on function public.admin_set_campus_ambassador_certificate_policy(text,integer,boolean,integer,timestamptz,text) to authenticated;

create or replace function public.request_campus_ambassador_certificate(p_membership uuid,p_type text,p_award uuid default null,p_completion uuid default null)
returns uuid language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); m private.campus_ambassador_memberships%rowtype; p private.campus_ambassador_certificate_policies%rowtype; d text; cert uuid; begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if not coalesce((select f.certificate_issuance_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then raise exception 'certificate issuance disabled' using errcode='55000'; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=p_membership and x.applicant_user_id=u for share;
 if not found or m.training_review_status<>'approved' or m.status not in('active','expired') then raise exception 'approved programme membership required' using errcode='42501'; end if;
 select * into p from private.campus_ambassador_certificate_policies x where x.certificate_type=p_type and x.enabled and x.effective_at<=statement_timestamp() and (x.expires_at is null or x.expires_at>statement_timestamp()) order by x.version desc limit 1;
 if not found then raise exception 'certificate type is not available' using errcode='55000'; end if;
 if p_type in('achievement','leadership') and not exists(select 1 from private.campus_ambassador_achievement_awards a join private.campus_ambassador_achievement_definitions d on d.achievement_key=a.achievement_key and d.policy_version=a.policy_version where a.id=p_award and a.membership_id=m.id and a.status='issued' and (p_type<>'leadership' or d.rule_type='manual_review')) then raise exception 'verified achievement required' using errcode='42501'; end if;
 if p_type='completion' and not exists(select 1 from private.campus_ambassador_completion_reviews c where c.id=p_completion and c.membership_id=m.id and c.status='approved') then raise exception 'approved programme completion required' using errcode='42501'; end if;
 if (select count(distinct a.id) from private.campus_ambassador_task_assignments a join private.campus_ambassador_task_submissions s on s.assignment_id=a.id where a.membership_id=m.id and s.status='approved')<p.minimum_approved_tasks and p_type='participation' then raise exception 'participation policy requirements are not met' using errcode='42501'; end if;
 select nullif(btrim(pr.display_name),'') into d from public.profiles pr where pr.user_id=u;
 if d is null then raise exception 'add a profile display name before requesting a certificate' using errcode='22023'; end if;
 insert into private.campus_ambassador_certificates(membership_id,certificate_type,achievement_award_id,completion_review_id,policy_version,recipient_display_name,requested_by)
 values(m.id,p_type,p_award,p_completion,p.version,d,u) on conflict do nothing returning id into cert;
 if cert is null then select c.id into cert from private.campus_ambassador_certificates c where c.membership_id=m.id and c.certificate_type=p_type and c.achievement_award_id is not distinct from p_award and c.completion_review_id is not distinct from p_completion and c.status in('pending','issued','revoked'); end if;
 if cert is null then raise exception 'certificate request could not be recorded' using errcode='55000'; end if;
 insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason) values(cert,u,'requested','Member requested administrator review under the current certificate policy.') on conflict do nothing;
 perform private.notify_campus_ambassador_administrators('certificate-request:'||cert::text,'Certificate request received','A Campus Ambassador certificate request is ready for administrator review.','/admin/ambassadors/recognition');
 return cert;
end; $$;
revoke all on function public.request_campus_ambassador_certificate(uuid,text,uuid,uuid) from public,anon;
grant execute on function public.request_campus_ambassador_certificate(uuid,text,uuid,uuid) to authenticated;

create or replace function public.admin_review_campus_ambassador_certificate(p_certificate uuid,p_decision text,p_reason text,p_corrected_name text default null)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); c private.campus_ambassador_certificates%rowtype; m private.campus_ambassador_memberships%rowtype; pol private.campus_ambassador_certificate_policies%rowtype; task_count integer; evidence jsonb:='[]'::jsonb; begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_decision not in('issue','decline') or p_reason is null or char_length(btrim(p_reason)) not between 8 and 2000 then raise exception 'valid certificate decision required' using errcode='22023'; end if;
 select * into c from private.campus_ambassador_certificates x where x.id=p_certificate for update;
 if not found or c.status<>'pending' then raise exception 'pending certificate request not found' using errcode='P0002'; end if;
 if c.requested_by=u then raise exception 'self-review is prohibited' using errcode='42501'; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=c.membership_id for share;
 if p_decision='issue' then
  select * into pol from private.campus_ambassador_certificate_policies x where x.certificate_type=c.certificate_type and x.version=c.policy_version and x.enabled and x.effective_at<=statement_timestamp() and (x.expires_at is null or x.expires_at>statement_timestamp());
  if not found or not coalesce((select f.certificate_issuance_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) or m.status not in('active','expired') or m.training_review_status<>'approved' or not private.campus_ambassador_student_eligible(m.applicant_user_id) then raise exception 'current certificate eligibility is not satisfied' using errcode='42501'; end if;
  if c.certificate_type='appointment' and m.status<>'active' then raise exception 'appointment credential requires an active membership' using errcode='42501'; end if;
  if c.certificate_type in('achievement','leadership') and not exists(select 1 from private.campus_ambassador_achievement_awards a join private.campus_ambassador_achievement_definitions d on d.achievement_key=a.achievement_key and d.policy_version=a.policy_version where a.id=c.achievement_award_id and a.membership_id=m.id and a.status='issued' and (c.certificate_type<>'leadership' or d.rule_type='manual_review')) then raise exception 'current verified achievement is required' using errcode='42501'; end if;
  if c.certificate_type='completion' and not exists(select 1 from private.campus_ambassador_completion_reviews x where x.id=c.completion_review_id and x.membership_id=m.id and x.status='approved') then raise exception 'approved completion is required' using errcode='42501'; end if;
  if c.certificate_type='participation' then
   select count(distinct a.id) into task_count from private.campus_ambassador_task_assignments a join private.campus_ambassador_task_submissions s on s.assignment_id=a.id where a.membership_id=m.id and s.status='approved';
   if task_count<greatest(pol.minimum_approved_tasks,1) then raise exception 'participation evidence is no longer eligible' using errcode='42501'; end if;
   select coalesce(jsonb_agg(jsonb_build_object('type','approved_task_submission','id',q.id) order by q.submitted_at,q.id),'[]'::jsonb) into evidence
    from(select distinct on(a.id) s.id,s.submitted_at from private.campus_ambassador_task_assignments a join private.campus_ambassador_task_submissions s on s.assignment_id=a.id where a.membership_id=m.id and s.status='approved' order by a.id,s.submitted_at desc,s.id desc limit greatest(pol.minimum_approved_tasks,1)) q;
  elsif c.certificate_type='appointment' then
   evidence:=jsonb_build_array(jsonb_build_object('type','application','id',m.application_id));
   evidence:=evidence||coalesce((select jsonb_agg(jsonb_build_object('type','training_review','id',q.id)) from(select h.id from private.campus_ambassador_training_review_history h where h.membership_id=m.id and h.decision='approved' order by h.created_at desc,h.id desc limit 1) q),'[]'::jsonb);
  elsif c.certificate_type in('achievement','leadership') then
   evidence:=jsonb_build_array(jsonb_build_object('type','achievement_award','id',c.achievement_award_id));
  elsif c.certificate_type='completion' then
   evidence:=jsonb_build_array(jsonb_build_object('type','programme_completion_review','id',c.completion_review_id));
  end if;
  if jsonb_array_length(evidence)=0 then raise exception 'qualifying certificate evidence is unavailable' using errcode='42501'; end if;
  if p_corrected_name is not null and char_length(btrim(p_corrected_name)) not between 2 and 100 then raise exception 'display name is invalid' using errcode='22023'; end if;
  update private.campus_ambassador_certificates set status='issued',certificate_number='ZEV-'||to_char(statement_timestamp(),'YYYY')||'-'||upper(encode(extensions.gen_random_bytes(9),'hex')),issued_at=statement_timestamp(),reviewed_by=u,review_reason=btrim(p_reason),recipient_display_name=coalesce(nullif(btrim(p_corrected_name),''),recipient_display_name),qualifying_evidence=evidence where id=c.id;
  insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason) values(c.id,u,'issued',btrim(p_reason));
  if private.campus_ambassador_notifications_enabled(m.applicant_user_id) then insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key) values(m.applicant_user_id,'system','Campus Ambassador certificate issued','An administrator issued a certificate available in your recognition workspace.','ambassador-certificate:'||c.id::text,'/ambassadors/certificates','ambassador-certificate:'||c.id::text) on conflict(source_event_key) where source_event_key is not null do nothing; end if;
 else update private.campus_ambassador_certificates set status='declined',reviewed_by=u,review_reason=btrim(p_reason) where id=c.id;
  insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason) values(c.id,u,'declined',btrim(p_reason));
 end if;
 return true;
end; $$;
revoke all on function public.admin_review_campus_ambassador_certificate(uuid,text,text,text) from public,anon;
grant execute on function public.admin_review_campus_ambassador_certificate(uuid,text,text,text) to authenticated;

create or replace function public.admin_revoke_campus_ambassador_certificate(p_certificate uuid,p_reason text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); c private.campus_ambassador_certificates%rowtype; begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_reason is null or char_length(btrim(p_reason)) not between 8 and 2000 then raise exception 'revocation reason required' using errcode='22023'; end if;
 select * into c from private.campus_ambassador_certificates x where x.id=p_certificate for update;
 if not found or c.status<>'issued' then raise exception 'issued certificate not found' using errcode='P0002'; end if;
 update private.campus_ambassador_certificates set status='revoked',revoked_at=statement_timestamp(),reviewed_by=u,review_reason=btrim(p_reason) where id=c.id;
 update private.campus_ambassador_certificate_verification_tokens set active=false,revoked_at=statement_timestamp() where certificate_id=c.id;
 insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason) values(c.id,u,'revoked',btrim(p_reason));
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.certificate_revoked','campus_ambassador_certificate',c.id,jsonb_build_object('certificate_type',c.certificate_type));
 if private.campus_ambassador_notifications_enabled(c.requested_by) then insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key) values(c.requested_by,'system','Campus Ambassador credential status changed','An administrator changed a certificate status. Review the private recognition workspace for details.','ambassador-certificate-revoked:'||c.id::text,'/ambassadors/certificates','ambassador-certificate-revoked:'||c.id::text) on conflict(source_event_key) where source_event_key is not null do nothing; end if;
 return true;
end; $$;
revoke all on function public.admin_revoke_campus_ambassador_certificate(uuid,text) from public,anon;
grant execute on function public.admin_revoke_campus_ambassador_certificate(uuid,text) to authenticated;

create or replace function public.admin_supersede_campus_ambassador_certificate(p_certificate uuid,p_corrected_name text,p_reason text)
returns uuid language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); c private.campus_ambassador_certificates%rowtype; next_id uuid; begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_corrected_name is null or char_length(btrim(p_corrected_name)) not between 2 and 100 or p_reason is null or char_length(btrim(p_reason)) not between 8 and 2000 then raise exception 'corrected display name and reason required' using errcode='22023'; end if;
 select * into c from private.campus_ambassador_certificates x where x.id=p_certificate and x.status='issued' for update;
 if not found then raise exception 'issued certificate not found' using errcode='P0002'; end if;
 insert into private.campus_ambassador_certificates(membership_id,certificate_type,achievement_award_id,completion_review_id,policy_version,recipient_display_name,status,requested_by,supersedes_id)
 values(c.membership_id,c.certificate_type,c.achievement_award_id,c.completion_review_id,c.policy_version,btrim(p_corrected_name),'pending',c.requested_by,c.id) returning id into next_id;
 update private.campus_ambassador_certificates set status='superseded',review_reason=btrim(p_reason) where id=c.id;
 update private.campus_ambassador_certificate_verification_tokens set active=false,revoked_at=statement_timestamp() where certificate_id=c.id and active;
 insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason) values(c.id,u,'superseded',btrim(p_reason));
 insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason) values(next_id,u,'requested','A corrected credential was queued for independent administrator review.');
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.certificate_superseded','campus_ambassador_certificate',c.id,jsonb_build_object('replacement_id',next_id));
 return next_id;
end; $$;
revoke all on function public.admin_supersede_campus_ambassador_certificate(uuid,text,text) from public,anon;
grant execute on function public.admin_supersede_campus_ambassador_certificate(uuid,text,text) to authenticated;

create or replace function public.set_my_campus_ambassador_certificate_publication(p_certificate uuid,p_enabled boolean,p_show_name boolean default false)
returns text language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); c private.campus_ambassador_certificates%rowtype; token text; begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if not coalesce((select f.certificate_public_verification_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then raise exception 'public verification disabled' using errcode='55000'; end if;
 select x.* into c from private.campus_ambassador_certificates x join private.campus_ambassador_memberships m on m.id=x.membership_id where x.id=p_certificate and m.applicant_user_id=u and x.status='issued' for update of x;
 if not found then raise exception 'owned issued certificate not found' using errcode='42501'; end if;
 if not p_enabled then update private.campus_ambassador_certificate_verification_tokens set active=false,revoked_at=statement_timestamp() where certificate_id=c.id and active;
  insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason) values(c.id,u,'public_disabled','Certificate holder withdrew public verification consent.'); return null; end if;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into private.campus_ambassador_certificate_verification_tokens(certificate_id,token_hash,show_recipient,consent_version,consent_at,active,revoked_at)
  values(c.id,extensions.digest(convert_to(token,'UTF8'),'sha256'),coalesce(p_show_name,false),'credential-public-v1',statement_timestamp(),true,null)
  on conflict(certificate_id) do update set token_hash=excluded.token_hash,show_recipient=excluded.show_recipient,consent_version=excluded.consent_version,consent_at=excluded.consent_at,active=true,revoked_at=null,created_at=statement_timestamp();
 insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason) values(c.id,u,'public_enabled','Certificate holder explicitly enabled public status verification.');
 return token;
end; $$;
revoke all on function public.set_my_campus_ambassador_certificate_publication(uuid,boolean,boolean) from public,anon;
grant execute on function public.set_my_campus_ambassador_certificate_publication(uuid,boolean,boolean) to authenticated;

-- Replace the direct public verifier with a narrow server-only operation. The
-- app derives a peppered caller key from its trusted ingress client address.
create function public.verify_campus_ambassador_certificate(p_token text,p_rate_key bytea)
returns jsonb language plpgsql volatile security definer set search_path=''
as $$ declare c private.campus_ambassador_certificates%rowtype; m private.campus_ambassador_memberships%rowtype; t private.campus_ambassador_certificate_verification_tokens%rowtype; hits integer; begin
 if p_rate_key is null or octet_length(p_rate_key)<>32 then raise exception 'verification request is unavailable' using errcode='22023'; end if;
 if not coalesce((select f.certificate_public_verification_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then return jsonb_build_object('valid',false); end if;
 delete from private.campus_ambassador_certificate_verify_rate_limits where updated_at<statement_timestamp()-interval '1 day';
 insert into private.campus_ambassador_certificate_verify_rate_limits(rate_key,window_started_at,request_count,updated_at)
 values(p_rate_key,statement_timestamp(),1,statement_timestamp())
 on conflict(rate_key) do update set
   window_started_at=case when private.campus_ambassador_certificate_verify_rate_limits.window_started_at<=statement_timestamp()-interval '5 minutes' then statement_timestamp() else private.campus_ambassador_certificate_verify_rate_limits.window_started_at end,
   request_count=case when private.campus_ambassador_certificate_verify_rate_limits.window_started_at<=statement_timestamp()-interval '5 minutes' then 1 else least(private.campus_ambassador_certificate_verify_rate_limits.request_count+1,1000) end,
   updated_at=statement_timestamp()
 returning request_count into hits;
 if hits>20 then return jsonb_build_object('valid',false,'rate_limited',true); end if;
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return jsonb_build_object('valid',false); end if;
 select * into t from private.campus_ambassador_certificate_verification_tokens x where x.token_hash=extensions.digest(convert_to(p_token,'UTF8'),'sha256') and x.active;
 if not found then return jsonb_build_object('valid',false); end if;
 select * into c from private.campus_ambassador_certificates x where x.id=t.certificate_id and x.status='issued';
 if not found then return jsonb_build_object('valid',false); end if;
 select * into m from private.campus_ambassador_memberships x where x.id=c.membership_id;
 if not found or private.user_has_active_restriction(m.applicant_user_id,'account_access') then return jsonb_build_object('valid',false); end if;
 return jsonb_build_object('valid',true,'issuer','Zevunio','certificate_type',c.certificate_type,'programme','Zevunio Campus Ambassador Program','issue_date',c.issued_at::date,'recipient',case when t.show_recipient then c.recipient_display_name else null end);
end; $$;
revoke all on function public.verify_campus_ambassador_certificate(text,bytea) from public,anon,authenticated;
grant execute on function public.verify_campus_ambassador_certificate(text,bytea) to service_role;

create or replace function public.my_campus_ambassador_certificate_pdf_data(p_certificate uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 return (select jsonb_build_object('certificate_number',c.certificate_number,'recipient',c.recipient_display_name,'type',c.certificate_type,'issued_at',c.issued_at,'programme',p.name,'cohort',h.name,
    'programme_start',h.starts_at,'programme_end',h.ends_at,
    'description',case c.certificate_type when 'appointment' then 'Appointment to the Zevunio Campus Ambassador Program.' when 'participation' then 'Participation supported by approved programme contributions.' when 'completion' then 'Completion approved through administrator review of programme requirements.' when 'achievement' then coalesce(d.title,'Achievement recognition approved by an administrator.') when 'leadership' then coalesce(d.title,'Campus leadership recognition approved by an administrator.') else 'Reviewed Campus Ambassador programme recognition.' end,
    'issuer','Zevunio','tagline','Discover beyond your campus.')
  from private.campus_ambassador_certificates c join private.campus_ambassador_memberships m on m.id=c.membership_id join private.campus_ambassador_cohorts h on h.id=m.cohort_id join private.campus_ambassador_programmes p on p.id=h.programme_id
  left join private.campus_ambassador_achievement_awards a on a.id=c.achievement_award_id
  left join private.campus_ambassador_achievement_definitions d on d.achievement_key=a.achievement_key and d.policy_version=a.policy_version
  where c.id=p_certificate and m.applicant_user_id=u and c.status='issued');
end; $$;
revoke all on function public.my_campus_ambassador_certificate_pdf_data(uuid) from public,anon;
grant execute on function public.my_campus_ambassador_certificate_pdf_data(uuid) to authenticated;

create or replace function public.set_my_campus_ambassador_leaderboard_consent(p_membership uuid,p_opted_in boolean,p_alias text default null,p_show_campus boolean default false)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); m private.campus_ambassador_memberships%rowtype; alias_value text; begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if not coalesce((select f.leaderboard_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then raise exception 'leaderboard disabled' using errcode='55000'; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=p_membership and x.applicant_user_id=u and x.status='active' and x.training_review_status='approved' for update;
 if not found or not private.is_active_campus_ambassador(u,m.cohort_id) then raise exception 'active eligible ambassador required' using errcode='42501'; end if;
 alias_value:=nullif(btrim(coalesce(p_alias,'')),'');
 if p_opted_in and (alias_value is null or alias_value !~ '^[A-Za-z0-9][A-Za-z0-9 _.-]{2,39}$') then raise exception 'choose a 3 to 40 character public alias' using errcode='22023'; end if;
 insert into private.campus_ambassador_leaderboard_consent(membership_id,opted_in,public_alias,show_campus,consent_version,consent_at,withdrawn_at)
 values(m.id,p_opted_in,case when p_opted_in then alias_value else null end,coalesce(p_show_campus,false),'leaderboard-v1',statement_timestamp(),case when p_opted_in then null else statement_timestamp() end)
 on conflict(membership_id) do update set opted_in=excluded.opted_in,public_alias=excluded.public_alias,show_campus=excluded.show_campus,consent_version=excluded.consent_version,consent_at=excluded.consent_at,withdrawn_at=excluded.withdrawn_at,updated_at=statement_timestamp();
 insert into private.campus_ambassador_leaderboard_consent_history(membership_id,actor_user_id,opted_in,public_alias,show_campus,consent_version) values(m.id,u,p_opted_in,case when p_opted_in then alias_value else null end,coalesce(p_show_campus,false),'leaderboard-v1');
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,case when p_opted_in then 'campus_ambassador.leaderboard_opted_in' else 'campus_ambassador.leaderboard_opted_out' end,'campus_ambassador_membership',m.id,jsonb_build_object('show_campus',coalesce(p_show_campus,false)));
 return true;
end; $$;
revoke all on function public.set_my_campus_ambassador_leaderboard_consent(uuid,boolean,text,boolean) from public,anon;
grant execute on function public.set_my_campus_ambassador_leaderboard_consent(uuid,boolean,text,boolean) to authenticated;

create or replace function public.my_campus_ambassador_leaderboard_scopes()
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if not coalesce((select f.leaderboard_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then return jsonb_build_object('enabled',false,'rows','[]'::jsonb); end if;
 return jsonb_build_object('enabled',true,'rows',coalesce((
  select jsonb_agg(jsonb_build_object('scope',q.scope,'id',q.id,'label',q.label) order by q.scope,q.label,q.id)
  from (
   select distinct 'programme'::text scope,p.id,p.name label
   from private.campus_ambassador_memberships m join private.campus_ambassador_cohorts h on h.id=m.cohort_id join private.campus_ambassador_programmes p on p.id=h.programme_id
   where m.applicant_user_id=u and m.status='active' and m.training_review_status='approved' and private.is_active_campus_ambassador(u,m.cohort_id)
   union all
   select distinct 'cohort'::text,h.id,p.name||' · '||h.name
   from private.campus_ambassador_memberships m join private.campus_ambassador_cohorts h on h.id=m.cohort_id join private.campus_ambassador_programmes p on p.id=h.programme_id
   where m.applicant_user_id=u and m.status='active' and m.training_review_status='approved' and private.is_active_campus_ambassador(u,m.cohort_id)
   union all
   select distinct 'campus'::text,c.id,c.name
   from private.campus_ambassador_memberships m join public.colleges c on c.id=m.college_id
   where m.applicant_user_id=u and m.status='active' and m.training_review_status='approved' and private.is_active_campus_ambassador(u,m.cohort_id)
  ) q),'[]'::jsonb));
end; $$;
revoke all on function public.my_campus_ambassador_leaderboard_scopes() from public,anon;
grant execute on function public.my_campus_ambassador_leaderboard_scopes() to authenticated;

create or replace function public.my_campus_ambassador_leaderboard(p_scope text,p_scope_id uuid,p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); n integer:=least(greatest(coalesce(p_limit,25),1),50); o integer:=least(greatest(coalesce(p_offset,0),0),10000); begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if not coalesce((select f.leaderboard_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then return jsonb_build_object('enabled',false,'suppressed',true,'rows','[]'::jsonb,'total',0); end if;
 if p_scope not in('programme','cohort','campus') or p_scope_id is null then raise exception 'select one supported leaderboard scope' using errcode='22023'; end if;
 if not exists(select 1 from private.campus_ambassador_memberships m join private.campus_ambassador_cohorts h on h.id=m.cohort_id join private.campus_ambassador_programmes p on p.id=h.programme_id where m.applicant_user_id=u and m.status='active' and m.training_review_status='approved' and private.is_active_campus_ambassador(u,m.cohort_id) and ((p_scope='programme' and p.id=p_scope_id) or (p_scope='cohort' and h.id=p_scope_id) or (p_scope='campus' and m.college_id=p_scope_id))) then raise exception 'active member of this leaderboard scope required' using errcode='42501'; end if;
 return (with scores as(select m.id,co.public_alias,co.show_campus,cl.name campus,
  coalesce((select sum(l.points_delta)::integer from private.campus_ambassador_impact_ledger l where l.membership_id=m.id and l.entry_type='award'
    and not exists(select 1 from private.campus_ambassador_impact_ledger reversed where reversed.reverses_entry_id=l.id)),0) score
  from private.campus_ambassador_memberships m join private.campus_ambassador_leaderboard_consent co on co.membership_id=m.id and co.opted_in
  join private.campus_ambassador_cohorts h on h.id=m.cohort_id join private.campus_ambassador_programmes p on p.id=h.programme_id join public.colleges cl on cl.id=m.college_id
  where m.status='active' and m.training_review_status='approved' and private.campus_ambassador_student_eligible(m.applicant_user_id)
    and ((p_scope='programme' and p.id=p_scope_id) or (p_scope='cohort' and h.id=p_scope_id) or (p_scope='campus' and cl.id=p_scope_id))
  ), counts as(select count(*)::integer total from scores),
  ranked as(select s.*,dense_rank() over(order by score desc) as rank,row_number() over(order by score desc,public_alias collate "C",id) as row_no from scores)
 select jsonb_build_object('enabled',true,'suppressed',counts.total<5,'minimum',5,
  'total',case when counts.total<5 then 0 else counts.total end,
  'rows',case when counts.total<5 then '[]'::jsonb else coalesce(jsonb_agg(jsonb_build_object('position',ranked.row_no,'rank',ranked.rank,'alias',ranked.public_alias,'score',ranked.score,'campus',case when ranked.show_campus then ranked.campus else null end,
    'badges',coalesce((select jsonb_agg(d.title order by d.title,d.achievement_key) from private.campus_ambassador_achievement_awards a join private.campus_ambassador_achievement_definitions d on d.achievement_key=a.achievement_key and d.policy_version=a.policy_version where a.membership_id=ranked.id and a.status='issued'),'[]'::jsonb))
   order by ranked.row_no) filter(where ranked.row_no between o+1 and o+n),'[]'::jsonb) end)
 from counts left join ranked on counts.total>=5 group by counts.total);
end; $$;
revoke all on function public.my_campus_ambassador_leaderboard(text,uuid,integer,integer) from public,anon;
grant execute on function public.my_campus_ambassador_leaderboard(text,uuid,integer,integer) to authenticated;

create or replace function public.my_campus_ambassador_marketing_resources(p_membership uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if not coalesce((select f.resource_centre_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then return jsonb_build_object('enabled',false,'rows','[]'::jsonb); end if;
 if not exists(select 1 from private.campus_ambassador_memberships m where m.id=p_membership and m.applicant_user_id=u and m.status='active' and m.training_review_status='approved' and 'approved_resource_access'=any(m.scoped_permissions) and private.is_active_campus_ambassador(u,m.cohort_id)) then raise exception 'approved resource access required' using errcode='42501'; end if;
 return jsonb_build_object('enabled',true,'rows',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'campaign_id',r.campaign_id,'category',r.category,'label',r.label,'description',r.description,'url',r.resource_url,'source_provenance',r.source_provenance,'usage_rights',r.usage_rights,'instructions',r.approved_use_instructions,'accessibility_text',r.accessibility_text,'version',r.version,'expires_at',r.expires_at) order by r.category,r.label,r.id)
  from private.campus_ambassador_campaign_resources r join private.campus_ambassador_campaigns c on c.id=r.campaign_id
  join private.campus_ambassador_campaign_campuses cc on cc.campaign_id=c.id and cc.college_id=(select m.college_id from private.campus_ambassador_memberships m where m.id=p_membership)
  where r.active and r.usage_rights is not null and r.source_provenance is not null and r.effective_at<=statement_timestamp() and (r.expires_at is null or r.expires_at>statement_timestamp()) and c.status='active' and c.starts_at<=statement_timestamp() and c.ends_at>statement_timestamp() and c.cohort_id=(select m.cohort_id from private.campus_ambassador_memberships m where m.id=p_membership)), '[]'::jsonb));
end; $$;
revoke all on function public.my_campus_ambassador_marketing_resources(uuid) from public,anon;
grant execute on function public.my_campus_ambassador_marketing_resources(uuid) to authenticated;

create or replace function public.admin_approve_campus_ambassador_resource(p_resource uuid,p_category text,p_description text,p_provenance text,p_rights text,p_instructions text,p_accessibility text,p_effective_at timestamptz,p_expires_at timestamptz,p_reason text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_category not in('logo','brand_guidelines','instagram_post','instagram_story','reel_brief','linkedin_caption','campus_poster','qr_poster','presentation','onboarding_guide','opportunity_awareness','disclosure_guidance','general') or char_length(btrim(coalesce(p_provenance,''))) not between 8 and 1000 or char_length(btrim(coalesce(p_rights,''))) not between 8 and 1000 or char_length(btrim(coalesce(p_instructions,''))) not between 8 and 2000 or p_effective_at is null or p_expires_at is not null and p_expires_at<=p_effective_at or p_reason is null or char_length(btrim(p_reason)) not between 8 and 1000 then raise exception 'reviewed resource rights and usage details required' using errcode='22023'; end if;
 update private.campus_ambassador_campaign_resources set category=p_category,description=btrim(coalesce(p_description,'')),source_provenance=btrim(p_provenance),usage_rights=btrim(p_rights),approved_use_instructions=btrim(p_instructions),accessibility_text=nullif(btrim(coalesce(p_accessibility,'')),''),effective_at=p_effective_at,expires_at=p_expires_at,version=version+1,active=true,revoked_reason=null,approved_by=u,approved_at=statement_timestamp() where id=p_resource;
 if not found then raise exception 'campaign resource not found' using errcode='P0002'; end if;
 insert into private.campus_ambassador_resource_history(resource_id,actor_user_id,event_type,resource_version,resource_snapshot,reason)
  select r.id,u,'approved',r.version,jsonb_build_object('category',r.category,'label',r.label,'description',r.description,'url',r.resource_url,'source_provenance',r.source_provenance,'usage_rights',r.usage_rights,'approved_use_instructions',r.approved_use_instructions,'accessibility_text',r.accessibility_text,'effective_at',r.effective_at,'expires_at',r.expires_at),btrim(p_reason)
  from private.campus_ambassador_campaign_resources r where r.id=p_resource;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.resource_approved','campus_ambassador_campaign_resource',p_resource,jsonb_build_object('category',p_category,'version',(select version from private.campus_ambassador_campaign_resources where id=p_resource)));
 insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
  select distinct m.applicant_user_id,'system','New approved ambassador resource','An administrator approved a resource for a campaign in your authorized campus scope.','ambassador-resource:'||p_resource::text||':'||r.version||':'||m.applicant_user_id::text,'/ambassadors/resources','ambassador-resource:'||p_resource::text||':'||r.version||':'||m.applicant_user_id::text
  from private.campus_ambassador_campaign_resources r join private.campus_ambassador_campaigns c on c.id=r.campaign_id
   join private.campus_ambassador_campaign_campuses cc on cc.campaign_id=c.id
   join private.campus_ambassador_memberships m on m.cohort_id=c.cohort_id and m.college_id=cc.college_id
  where r.id=p_resource and c.status='active' and c.starts_at<=statement_timestamp() and c.ends_at>statement_timestamp()
   and m.status='active' and m.training_review_status='approved' and 'approved_resource_access'=any(m.scoped_permissions)
   and private.is_active_campus_ambassador(m.applicant_user_id,m.cohort_id) and private.campus_ambassador_notifications_enabled(m.applicant_user_id)
  on conflict(source_event_key) where source_event_key is not null do nothing;
 return true;
end; $$;
revoke all on function public.admin_approve_campus_ambassador_resource(uuid,text,text,text,text,text,text,timestamptz,timestamptz,text) from public,anon;
grant execute on function public.admin_approve_campus_ambassador_resource(uuid,text,text,text,text,text,text,timestamptz,timestamptz,text) to authenticated;

create or replace function public.admin_revoke_campus_ambassador_resource(p_resource uuid,p_reason text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_reason is null or char_length(btrim(p_reason)) not between 8 and 1000 then raise exception 'revocation reason required' using errcode='22023'; end if;
 update private.campus_ambassador_campaign_resources set active=false,revoked_reason=btrim(p_reason) where id=p_resource and active;
 if not found then return false; end if;
 insert into private.campus_ambassador_resource_history(resource_id,actor_user_id,event_type,resource_version,resource_snapshot,reason)
  select r.id,u,'revoked',r.version,jsonb_build_object('category',r.category,'label',r.label,'description',r.description,'url',r.resource_url,'source_provenance',r.source_provenance,'usage_rights',r.usage_rights,'approved_use_instructions',r.approved_use_instructions,'accessibility_text',r.accessibility_text,'effective_at',r.effective_at,'expires_at',r.expires_at),btrim(p_reason)
  from private.campus_ambassador_campaign_resources r where r.id=p_resource; return true;
end; $$;
revoke all on function public.admin_revoke_campus_ambassador_resource(uuid,text) from public,anon;
grant execute on function public.admin_revoke_campus_ambassador_resource(uuid,text) to authenticated;

create or replace function public.save_campus_ambassador_partnership_draft(p_membership uuid,p_id uuid,p_key uuid,p_category text,p_organisation text,p_objective text,p_activities text,p_month date,p_expected integer,p_website text,p_summary text)
returns uuid language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); m private.campus_ambassador_memberships%rowtype; proposal uuid; programme uuid; begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if not coalesce((select f.partnership_proposals_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then raise exception 'partnership proposals disabled' using errcode='55000'; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=p_membership and x.applicant_user_id=u and x.status='active' and x.training_review_status='approved' for share;
 if not found or not private.is_active_campus_ambassador(u,m.cohort_id) or not 'campus_outreach'=any(m.scoped_permissions) then raise exception 'active campus outreach permission required' using errcode='42501'; end if;
 if p_category not in('student_club','technical_society','entrepreneurship_cell','placement_awareness','college_fest','hackathon','opportunity_workshop','campus_launch') or p_organisation is null or p_objective is null or p_activities is null or p_key is null or p_expected is not null and p_expected not between 0 and 100000 then raise exception 'valid proposal details required' using errcode='22023'; end if;
 select c.programme_id into programme from private.campus_ambassador_cohorts c where c.id=m.cohort_id;
 if p_id is null then insert into private.campus_ambassador_partnership_proposals(membership_id,programme_id,cohort_id,college_id,idempotency_key,category,organisation_name,objective,proposed_activities,expected_month,expected_participation,public_website,summary)
  values(m.id,programme,m.cohort_id,m.college_id,p_key,p_category,btrim(p_organisation),btrim(p_objective),btrim(p_activities),p_month,p_expected,nullif(btrim(coalesce(p_website,'')),''),btrim(coalesce(p_summary,''))) returning id into proposal;
 else update private.campus_ambassador_partnership_proposals set category=p_category,organisation_name=btrim(p_organisation),objective=btrim(p_objective),proposed_activities=btrim(p_activities),expected_month=p_month,expected_participation=p_expected,public_website=nullif(btrim(coalesce(p_website,'')),''),summary=btrim(coalesce(p_summary,'')),updated_at=statement_timestamp()
   where id=p_id and membership_id=m.id and status in('draft','changes_requested') returning id into proposal;
 end if;
 if proposal is null then raise exception 'editable proposal not found or duplicate active proposal' using errcode='23505'; end if; return proposal;
end; $$;
revoke all on function public.save_campus_ambassador_partnership_draft(uuid,uuid,uuid,text,text,text,text,date,integer,text,text) from public,anon;
grant execute on function public.save_campus_ambassador_partnership_draft(uuid,uuid,uuid,text,text,text,text,date,integer,text,text) to authenticated;

create or replace function public.submit_campus_ambassador_partnership(p_proposal uuid)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); p private.campus_ambassador_partnership_proposals%rowtype; begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 select x.* into p from private.campus_ambassador_partnership_proposals x join private.campus_ambassador_memberships m on m.id=x.membership_id where x.id=p_proposal and m.applicant_user_id=u for update of x;
 if not found or p.status not in('draft','changes_requested') or not coalesce((select f.partnership_proposals_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then raise exception 'editable proposal not found or proposals disabled' using errcode='42501'; end if;
 if not exists(select 1 from private.campus_ambassador_memberships m where m.id=p.membership_id and m.status='active' and m.training_review_status='approved' and 'campus_outreach'=any(m.scoped_permissions) and private.is_active_campus_ambassador(u,m.cohort_id)) then raise exception 'active campus outreach permission required' using errcode='42501'; end if;
 update private.campus_ambassador_partnership_proposals set status='submitted',submitted_at=statement_timestamp(),updated_at=statement_timestamp() where id=p.id;
 insert into private.campus_ambassador_partnership_history(proposal_id,actor_user_id,status) values(p.id,u,'submitted');
 perform private.notify_campus_ambassador_administrators('partnership-submitted:'||p.id::text||':'||to_char(statement_timestamp(),'YYYYMMDDHH24MISSMS'),'Partnership proposal received','A private campus collaboration proposal is ready for review.','/admin/ambassadors/recognition');
 if private.campus_ambassador_notifications_enabled(u) then insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
  values(u,'system','Proposal submitted','Your private campus collaboration proposal was submitted for administrator review. Approval alone does not establish a formal partnership.','ambassador-proposal-submitted:'||p.id::text||':'||to_char(statement_timestamp(),'YYYYMMDDHH24MISSMS'),'/ambassadors/partnerships','ambassador-proposal-submitted:'||p.id::text||':'||to_char(statement_timestamp(),'YYYYMMDDHH24MISSMS')) on conflict(source_event_key) where source_event_key is not null do nothing; end if;
 return true;
end; $$;
revoke all on function public.submit_campus_ambassador_partnership(uuid) from public,anon;
grant execute on function public.submit_campus_ambassador_partnership(uuid) to authenticated;

create or replace function public.my_campus_ambassador_partnerships(p_membership uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); m private.campus_ambassador_memberships%rowtype; allowed boolean; begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=p_membership and x.applicant_user_id=u;
 if not found then raise exception 'membership not found' using errcode='42501'; end if;
 allowed:=coalesce((select f.partnership_proposals_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) and m.status='active' and m.training_review_status='approved' and 'campus_outreach'=any(m.scoped_permissions) and private.is_active_campus_ambassador(u,m.cohort_id);
 return jsonb_build_object('enabled',allowed,'rows',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'category',p.category,'organisation_name',p.organisation_name,'objective',p.objective,'activities',p.proposed_activities,'expected_month',p.expected_month,'expected_participation',p.expected_participation,'website',p.public_website,'summary',p.summary,'status',p.status,'feedback',p.member_feedback,'created_at',p.created_at,'updated_at',p.updated_at) order by p.updated_at desc,p.id) from private.campus_ambassador_partnership_proposals p where p.membership_id=p_membership),'[]'::jsonb));
end; $$;
revoke all on function public.my_campus_ambassador_partnerships(uuid) from public,anon;
grant execute on function public.my_campus_ambassador_partnerships(uuid) to authenticated;

create or replace function public.withdraw_campus_ambassador_partnership(p_proposal uuid)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); p private.campus_ambassador_partnership_proposals%rowtype; begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 select x.* into p from private.campus_ambassador_partnership_proposals x join private.campus_ambassador_memberships m on m.id=x.membership_id where x.id=p_proposal and m.applicant_user_id=u for update of x;
 if not found or p.status not in('draft','submitted','changes_requested') then return false; end if;
 update private.campus_ambassador_partnership_proposals set status='withdrawn',updated_at=statement_timestamp() where id=p.id;
 insert into private.campus_ambassador_partnership_history(proposal_id,actor_user_id,status) values(p.id,u,'withdrawn'); return true;
end; $$;
revoke all on function public.withdraw_campus_ambassador_partnership(uuid) from public,anon;
grant execute on function public.withdraw_campus_ambassador_partnership(uuid) to authenticated;

create or replace function public.admin_campus_ambassador_partnership_queue(p_status text default null,p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); n integer:=least(greatest(coalesce(p_limit,25),1),50); o integer:=least(greatest(coalesce(p_offset,0),0),10000); begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_status is not null and p_status not in('draft','submitted','under_review','changes_requested','approved','declined','withdrawn','archived') then raise exception 'invalid proposal status' using errcode='22023'; end if;
 return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_partnership_proposals x where p_status is null or x.status=p_status),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'membership_id',x.membership_id,'applicant_name',pr.display_name,'college_name',cl.name,'category',x.category,'organisation_name',x.organisation_name,'objective',x.objective,'activities',x.proposed_activities,'expected_month',x.expected_month,'expected_participation',x.expected_participation,'website',x.public_website,'summary',x.summary,'status',x.status,'member_feedback',x.member_feedback,'internal_note',x.internal_note,'updated_at',x.updated_at) order by x.updated_at desc,x.id) from(select * from private.campus_ambassador_partnership_proposals p where p_status is null or p.status=p_status order by p.updated_at desc,p.id limit n offset o)x join private.campus_ambassador_memberships m on m.id=x.membership_id join public.profiles pr on pr.user_id=m.applicant_user_id join public.colleges cl on cl.id=m.college_id),'[]'::jsonb),'limit',n,'offset',o);
end; $$;
revoke all on function public.admin_campus_ambassador_partnership_queue(text,integer,integer) from public,anon;
grant execute on function public.admin_campus_ambassador_partnership_queue(text,integer,integer) to authenticated;

create or replace function public.admin_decide_campus_ambassador_partnership(p_proposal uuid,p_decision text,p_feedback text,p_internal_note text default null)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); p private.campus_ambassador_partnership_proposals%rowtype; begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_decision not in('under_review','changes_requested','approved','declined') or p_feedback is null or char_length(btrim(p_feedback)) not between 8 and 2000 or p_internal_note is not null and char_length(p_internal_note)>4000 then raise exception 'valid decision and member feedback required' using errcode='22023'; end if;
 select x.* into p from private.campus_ambassador_partnership_proposals x join private.campus_ambassador_memberships m on m.id=x.membership_id where x.id=p_proposal for update of x;
 if not found or p.status not in('submitted','under_review','changes_requested') or p.membership_id is null then raise exception 'reviewable proposal not found' using errcode='P0002'; end if;
 if exists(select 1 from private.campus_ambassador_memberships m where m.id=p.membership_id and m.applicant_user_id=u) then raise exception 'self-review is prohibited' using errcode='42501'; end if;
 update private.campus_ambassador_partnership_proposals set status=p_decision,member_feedback=btrim(p_feedback),internal_note=case when p_internal_note is null then null else btrim(p_internal_note) end,reviewer_user_id=u,decided_at=case when p_decision in('approved','declined') then statement_timestamp() else null end,updated_at=statement_timestamp() where id=p.id;
 insert into private.campus_ambassador_partnership_history(proposal_id,actor_user_id,status,member_feedback,internal_note) values(p.id,u,p_decision,btrim(p_feedback),nullif(btrim(coalesce(p_internal_note,'')),''));
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.partnership_decided','campus_ambassador_partnership_proposal',p.id,jsonb_build_object('decision',p_decision));
 if private.campus_ambassador_notifications_enabled((select m.applicant_user_id from private.campus_ambassador_memberships m where m.id=p.membership_id)) then insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
  select m.applicant_user_id,'system','Partnership proposal updated','An administrator updated your proposal. Open the private ambassador workspace for details.','ambassador-partnership:'||p.id::text||':'||p_decision,'/ambassadors/partnerships','ambassador-partnership:'||p.id::text||':'||p_decision from private.campus_ambassador_memberships m where m.id=p.membership_id
  on conflict(source_event_key) where source_event_key is not null do nothing; end if;
 return true;
end; $$;
revoke all on function public.admin_decide_campus_ambassador_partnership(uuid,text,text,text) from public,anon;
grant execute on function public.admin_decide_campus_ambassador_partnership(uuid,text,text,text) to authenticated;

create or replace function public.admin_record_campus_partnership_authorization(p_proposal uuid,p_org_name text,p_permission_reference text,p_scope text,p_effective_at timestamptz,p_expires_at timestamptz,p_logo_allowed boolean,p_public_listing_allowed boolean)
returns uuid language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); p private.campus_ambassador_partnership_proposals%rowtype; a uuid; begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_org_name is null or char_length(btrim(p_org_name)) not between 2 and 200 or p_permission_reference is null or char_length(btrim(p_permission_reference)) not between 4 and 1000 or p_scope is null or char_length(btrim(p_scope)) not between 8 and 2000 or p_effective_at is null or p_expires_at is null or p_expires_at<=p_effective_at then raise exception 'valid written authorization details required' using errcode='22023'; end if;
 select * into p from private.campus_ambassador_partnership_proposals x where x.id=p_proposal and x.status='approved' for share;
 if not found then raise exception 'internally approved proposal required' using errcode='42501'; end if;
 insert into private.campus_ambassador_partnership_authorizations(proposal_id,verified_organisation_name,permission_reference,approved_scope,effective_at,expires_at,logo_use_allowed,public_listing_allowed,approved_by)
 values(p.id,btrim(p_org_name),btrim(p_permission_reference),btrim(p_scope),p_effective_at,p_expires_at,coalesce(p_logo_allowed,false),coalesce(p_public_listing_allowed,false),u) returning id into a;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.partnership_authorization_recorded','campus_ambassador_partnership_authorization',a,jsonb_build_object('proposal_id',p.id,'logo_use_allowed',p_logo_allowed,'public_listing_allowed',p_public_listing_allowed));
 return a;
end; $$;
revoke all on function public.admin_record_campus_partnership_authorization(uuid,text,text,text,timestamptz,timestamptz,boolean,boolean) from public,anon;
grant execute on function public.admin_record_campus_partnership_authorization(uuid,text,text,text,timestamptz,timestamptz,boolean,boolean) to authenticated;

create or replace function public.admin_revoke_campus_partnership_authorization(p_authorization uuid,p_reason text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_reason is null or char_length(btrim(p_reason)) not between 8 and 2000 then raise exception 'revocation reason required' using errcode='22023'; end if;
 update private.campus_ambassador_partnership_authorizations set revoked_at=statement_timestamp(),revoked_by=u,revocation_reason=btrim(p_reason) where id=p_authorization and revoked_at is null;
 if not found then return false; end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.partnership_authorization_revoked','campus_ambassador_partnership_authorization',p_authorization,jsonb_build_object('reason',btrim(p_reason)));
 return true;
end; $$;
revoke all on function public.admin_revoke_campus_partnership_authorization(uuid,text) from public,anon;
grant execute on function public.admin_revoke_campus_partnership_authorization(uuid,text) to authenticated;

create or replace function public.admin_create_campus_ambassador_completion_policy(p_version integer,p_minimum_tasks integer,p_effective_at timestamptz,p_expires_at timestamptz,p_reason text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_version is null or p_minimum_tasks is null or p_minimum_tasks not between 0 and 1000 or p_effective_at is null or p_expires_at is not null and p_expires_at<=p_effective_at or p_reason is null or char_length(btrim(p_reason)) not between 8 and 1000 then raise exception 'valid completion policy required' using errcode='22023'; end if;
 if exists(select 1 from private.campus_ambassador_completion_policies x where x.version>=p_version) then raise exception 'completion policy version must increase' using errcode='23505'; end if;
 insert into private.campus_ambassador_completion_policies(version,minimum_approved_tasks,effective_at,expires_at,created_by) values(p_version,p_minimum_tasks,p_effective_at,p_expires_at,u);
 insert into public.audit_logs(actor_id,action,entity_type,metadata) values(u,'campus_ambassador.completion_policy_created','campus_ambassador_completion_policy',jsonb_build_object('version',p_version,'minimum_approved_tasks',p_minimum_tasks,'reason',btrim(p_reason)));
 return true;
end; $$;
revoke all on function public.admin_create_campus_ambassador_completion_policy(integer,integer,timestamptz,timestamptz,text) from public,anon;
grant execute on function public.admin_create_campus_ambassador_completion_policy(integer,integer,timestamptz,timestamptz,text) to authenticated;

create or replace function public.request_campus_ambassador_completion_review(p_membership uuid)
returns uuid language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); m private.campus_ambassador_memberships%rowtype; pol private.campus_ambassador_completion_policies%rowtype; n integer; id uuid; begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if not coalesce((select f.programme_completion_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then raise exception 'programme completion disabled' using errcode='55000'; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=p_membership and x.applicant_user_id=u and x.status='active' and x.training_review_status='approved' for update;
 if not found or not private.is_active_campus_ambassador(u,m.cohort_id) or m.programme_completed_at is not null then raise exception 'eligible active membership required' using errcode='42501'; end if;
 if private.user_has_active_restriction(u,'account_access') or private.user_has_active_restriction(u,'student_access') then raise exception 'restricted accounts cannot request programme completion' using errcode='42501'; end if;
 select * into pol from private.campus_ambassador_completion_policies p where p.effective_at<=statement_timestamp() and (p.expires_at is null or p.expires_at>statement_timestamp()) order by p.version desc limit 1;
 if not found then raise exception 'completion policy unavailable' using errcode='55000'; end if;
 select count(distinct a.id) into n from private.campus_ambassador_task_assignments a join private.campus_ambassador_task_submissions s on s.assignment_id=a.id where a.membership_id=m.id and s.status='approved';
 if n<pol.minimum_approved_tasks then raise exception 'required reviewed activities are incomplete' using errcode='42501'; end if;
 insert into private.campus_ambassador_completion_reviews(membership_id,policy_version,submitted_by) values(m.id,pol.version,u) returning id into id;
 insert into private.campus_ambassador_completion_history(completion_id,actor_user_id,status) values(id,u,'pending'); return id;
end; $$;
revoke all on function public.request_campus_ambassador_completion_review(uuid) from public,anon;
grant execute on function public.request_campus_ambassador_completion_review(uuid) to authenticated;

create or replace function public.admin_decide_campus_ambassador_completion(p_review uuid,p_decision text,p_feedback text,p_internal_note text default null)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); c private.campus_ambassador_completion_reviews%rowtype; m private.campus_ambassador_memberships%rowtype; p private.campus_ambassador_completion_policies%rowtype; n integer; begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_decision not in('approved','changes_requested','declined') or p_feedback is null or char_length(btrim(p_feedback)) not between 8 and 2000 then raise exception 'valid completion decision required' using errcode='22023'; end if;
 select * into c from private.campus_ambassador_completion_reviews x where x.id=p_review for update;
 if not found or c.status not in('pending','changes_requested') or c.submitted_by=u then raise exception 'reviewable completion request not found' using errcode='42501'; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=c.membership_id for update;
 select * into p from private.campus_ambassador_completion_policies x where x.version=c.policy_version;
 select count(distinct a.id) into n from private.campus_ambassador_task_assignments a join private.campus_ambassador_task_submissions s on s.assignment_id=a.id where a.membership_id=m.id and s.status='approved';
 if p_decision='approved' and (not coalesce((select f.programme_completion_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) or m.status<>'active' or m.training_review_status<>'approved' or not private.campus_ambassador_student_eligible(m.applicant_user_id) or private.user_has_active_restriction(m.applicant_user_id,'account_access') or private.user_has_active_restriction(m.applicant_user_id,'student_access') or n<p.minimum_approved_tasks) then raise exception 'current programme completion requirements are not met' using errcode='42501'; end if;
 update private.campus_ambassador_completion_reviews set status=p_decision,reviewer_user_id=u,member_feedback=btrim(p_feedback),internal_note=nullif(btrim(coalesce(p_internal_note,'')),''),reviewed_at=statement_timestamp(),updated_at=statement_timestamp() where id=c.id;
 if p_decision='approved' then update private.campus_ambassador_memberships set programme_completed_at=statement_timestamp(),programme_completed_by=u,programme_completion_policy_version=p.version where id=m.id and programme_completed_at is null; end if;
 insert into private.campus_ambassador_completion_history(completion_id,actor_user_id,status,member_feedback,internal_note) values(c.id,u,p_decision,btrim(p_feedback),nullif(btrim(coalesce(p_internal_note,'')),''));
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.completion_review_decided','campus_ambassador_completion_review',c.id,jsonb_build_object('decision',p_decision,'policy_version',p.version));
 if private.campus_ambassador_notifications_enabled(m.applicant_user_id) then insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key) values(m.applicant_user_id,'system','Programme completion review updated','An administrator updated your programme completion review. Open your private recognition workspace for details.','ambassador-completion:'||c.id::text||':'||p_decision,'/ambassadors/achievements','ambassador-completion:'||c.id::text||':'||p_decision) on conflict(source_event_key) where source_event_key is not null do nothing; end if;
 return true;
end; $$;
revoke all on function public.admin_decide_campus_ambassador_completion(uuid,text,text,text) from public,anon;
grant execute on function public.admin_decide_campus_ambassador_completion(uuid,text,text,text) to authenticated;

-- Reconcile badge policy from authoritative database transitions, never browser claims.
create or replace function private.reconcile_campus_ambassador_achievements(p_membership uuid,p_actor uuid default null)
returns integer language plpgsql volatile security definer set search_path=''
as $$ declare m private.campus_ambassador_memberships%rowtype; d record; evidence uuid[]; aid uuid; inserted integer:=0; begin
 if not coalesce((select f.achievements_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then return 0; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=p_membership for update;
 if not found or m.status<>'active' or m.training_review_status<>'approved' or m.training_completed_at is null or not private.campus_ambassador_student_eligible(m.applicant_user_id) or private.user_has_active_restriction(m.applicant_user_id,'account_access') or private.user_has_active_restriction(m.applicant_user_id,'student_access') then return 0; end if;
 for d in select x.* from private.campus_ambassador_achievement_definitions x where x.effective_at<=statement_timestamp() and (x.expires_at is null or x.expires_at>statement_timestamp()) and x.rule_type<>'manual_review' order by x.achievement_key loop
  evidence:=array[]::uuid[];
  if d.rule_type='training_approved' then evidence:=array[m.id];
  elsif d.rule_type='qualified_referrals' then
   select coalesce(array_agg(y.id order by y.attributed_at,y.id),'{}'::uuid[]) into evidence from (select r.id,a.attributed_at from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id where a.membership_id=m.id and r.status='qualified' order by a.attributed_at,r.id limit d.threshold) y;
  elsif d.rule_type='approved_task_categories' then
   select coalesce(array_agg(y.id order by y.submitted_at,y.id),'{}'::uuid[]) into evidence from (select s.id,s.submitted_at from private.campus_ambassador_task_submissions s join private.campus_ambassador_task_assignments a on a.id=s.assignment_id join private.campus_ambassador_tasks t on t.id=a.task_id where a.membership_id=m.id and s.status='approved' and t.category=any(d.task_categories) order by s.submitted_at,s.id limit d.threshold) y;
  elsif d.rule_type='programme_completion' and m.programme_completed_at is not null then evidence:=array[m.id]; end if;
  if cardinality(evidence)>=d.threshold then
   insert into private.campus_ambassador_achievement_awards(membership_id,achievement_key,policy_version,source_type,source_id,evidence_source_ids)
    values(m.id,d.achievement_key,d.policy_version,case d.rule_type when 'training_approved' then 'training' when 'qualified_referrals' then 'qualified_referral' when 'approved_task_categories' then 'approved_task_set' else 'programme_completion' end,m.id,evidence)
    on conflict do nothing returning id into aid;
   if aid is not null then inserted:=inserted+1;
    insert into private.campus_ambassador_achievement_history(award_id,actor_user_id,event_type,reason) values(aid,p_actor,'issued','Idempotent award reconciliation from current reviewer-approved programme evidence.');
    if private.campus_ambassador_notifications_enabled(m.applicant_user_id) then insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
     values(m.applicant_user_id,'system','Campus achievement earned','A reviewed Campus Ambassador achievement was added to your recognition history.','ambassador-achievement:'||aid::text,'/ambassadors/achievements','ambassador-achievement:'||aid::text)
     on conflict(source_event_key) where source_event_key is not null do nothing; end if;
   end if;
  end if;
 end loop;
 return inserted;
end; $$;
revoke all on function private.reconcile_campus_ambassador_achievements(uuid,uuid) from public,anon,authenticated;

create or replace function private.campus_ambassador_membership_recognition_trigger()
returns trigger language plpgsql volatile security definer set search_path=''
as $$ begin perform private.reconcile_campus_ambassador_achievements(new.id,null); return new; end; $$;
create or replace function private.campus_ambassador_task_recognition_trigger()
returns trigger language plpgsql volatile security definer set search_path=''
as $$ declare v_membership uuid; begin
 if new.status<>'approved' then return new; end if;
 if tg_op='UPDATE' then if old.status='approved' then return new; end if; end if;
 select a.membership_id into v_membership from private.campus_ambassador_task_assignments a where a.id=new.assignment_id;
 if v_membership is not null then perform private.reconcile_campus_ambassador_achievements(v_membership,null); end if; return new;
end; $$;
create or replace function private.campus_ambassador_referral_recognition_trigger()
returns trigger language plpgsql volatile security definer set search_path=''
as $$ declare v_membership uuid; begin
 if new.status<>'qualified' then return new; end if;
 if tg_op='UPDATE' then if old.status='qualified' then return new; end if; end if;
 select a.membership_id into v_membership from private.campus_ambassador_referral_attributions a where a.referral_id=new.id;
 if v_membership is not null then perform private.reconcile_campus_ambassador_achievements(v_membership,null); end if; return new;
end; $$;
create or replace function private.campus_ambassador_attribution_recognition_trigger()
returns trigger language plpgsql volatile security definer set search_path=''
as $$ begin
 if exists(select 1 from public.student_referrals r where r.id=new.referral_id and r.status='qualified') then perform private.reconcile_campus_ambassador_achievements(new.membership_id,null); end if; return new;
end; $$;
revoke all on function private.campus_ambassador_membership_recognition_trigger() from public,anon,authenticated;
revoke all on function private.campus_ambassador_task_recognition_trigger() from public,anon,authenticated;
revoke all on function private.campus_ambassador_referral_recognition_trigger() from public,anon,authenticated;
revoke all on function private.campus_ambassador_attribution_recognition_trigger() from public,anon,authenticated;
create trigger campus_ambassador_recognition_membership_sync after insert or update of training_review_status,training_completed_at,programme_completed_at on private.campus_ambassador_memberships for each row execute function private.campus_ambassador_membership_recognition_trigger();
create trigger campus_ambassador_recognition_task_insert after insert on private.campus_ambassador_task_submissions for each row execute function private.campus_ambassador_task_recognition_trigger();
create trigger campus_ambassador_recognition_task_update after update of status on private.campus_ambassador_task_submissions for each row execute function private.campus_ambassador_task_recognition_trigger();
create trigger campus_ambassador_recognition_referral_update after update of status on public.student_referrals for each row execute function private.campus_ambassador_referral_recognition_trigger();
create trigger campus_ambassador_recognition_attribution after insert on private.campus_ambassador_referral_attributions for each row execute function private.campus_ambassador_attribution_recognition_trigger();

create or replace function public.admin_reconcile_campus_ambassador_achievements(p_membership uuid)
returns integer language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if not coalesce((select f.achievements_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then raise exception 'achievement awards disabled' using errcode='55000'; end if;
 return private.reconcile_campus_ambassador_achievements(p_membership,u);
end; $$;
revoke all on function public.admin_reconcile_campus_ambassador_achievements(uuid) from public,anon;
grant execute on function public.admin_reconcile_campus_ambassador_achievements(uuid) to authenticated;

create or replace function public.submit_campus_ambassador_certificate_appeal(p_certificate uuid,p_category text,p_message text)
returns uuid language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); c private.campus_ambassador_certificates%rowtype; a uuid; begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if p_category not in('incorrect_name','wrong_programme','eligibility','revoked_recognition','duplicate_or_missing','other') or p_message is null or char_length(btrim(p_message)) not between 20 and 2000 then raise exception 'valid correction request required' using errcode='22023'; end if;
 select x.* into c from private.campus_ambassador_certificates x join private.campus_ambassador_memberships m on m.id=x.membership_id where x.id=p_certificate and m.applicant_user_id=u;
 if not found then raise exception 'owned credential not found' using errcode='42501'; end if;
 insert into private.campus_ambassador_certificate_appeals(certificate_id,membership_id,category,member_message) values(c.id,c.membership_id,p_category,btrim(p_message)) returning id into a;
 insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason) values(c.id,u,'appeal','Member submitted a private correction or recognition appeal.'); return a;
end; $$;
revoke all on function public.submit_campus_ambassador_certificate_appeal(uuid,text,text) from public,anon;
grant execute on function public.submit_campus_ambassador_certificate_appeal(uuid,text,text) to authenticated;

create or replace function public.admin_campus_ambassador_recognition_queue(p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); n integer:=least(greatest(coalesce(p_limit,25),1),50); o integer:=least(greatest(coalesce(p_offset,0),0),10000); begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 return jsonb_build_object('certificates',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'membership_id',x.membership_id,'type',x.certificate_type,'recipient',x.recipient_display_name,'status',x.status,'requested_at',x.requested_at,'reason',x.review_reason) order by x.requested_at,x.id) from(select * from private.campus_ambassador_certificates c where c.status='pending' order by c.requested_at,c.id limit n offset o)x),'[]'::jsonb),
  'appeals',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'certificate_id',x.certificate_id,'membership_id',x.membership_id,'category',x.category,'message',x.member_message,'status',x.status,'updated_at',x.updated_at) order by x.created_at,x.id) from(select * from private.campus_ambassador_certificate_appeals a where a.status in('submitted','under_review') order by a.created_at,a.id limit n offset o)x),'[]'::jsonb),
  'partnerships',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'membership_id',x.membership_id,'applicant_name',pr.display_name,'college_name',cl.name,'name',x.organisation_name,'category',x.category,'objective',x.objective,'activities',x.proposed_activities,'expected_month',x.expected_month,'expected_participation',x.expected_participation,'website',x.public_website,'summary',x.summary,'status',x.status,'feedback',x.member_feedback,'internal_note',x.internal_note,'updated_at',x.updated_at) order by x.updated_at desc,x.id) from(select * from private.campus_ambassador_partnership_proposals p where p.status in('submitted','under_review','changes_requested') order by p.updated_at desc,p.id limit n offset o)x join private.campus_ambassador_memberships m on m.id=x.membership_id join public.profiles pr on pr.user_id=m.applicant_user_id join public.colleges cl on cl.id=m.college_id),'[]'::jsonb),
  'leaderboards',coalesce((select jsonb_agg(jsonb_build_object('membership_id',q.id,'alias',q.public_alias,'show_campus',q.show_campus,'campus',q.campus,'programme',q.programme,'cohort',q.cohort,'consent_at',q.consent_at,'score',q.score) order by q.consent_at desc,q.id)
   from(select m.id,co.public_alias,co.show_campus,cl.name campus,p.name programme,h.name cohort,co.consent_at,
     coalesce((select sum(l.points_delta)::integer from private.campus_ambassador_impact_ledger l where l.membership_id=m.id and l.entry_type='award' and not exists(select 1 from private.campus_ambassador_impact_ledger reversed where reversed.reverses_entry_id=l.id)),0) score
    from private.campus_ambassador_memberships m join private.campus_ambassador_leaderboard_consent co on co.membership_id=m.id and co.opted_in
    join private.campus_ambassador_cohorts h on h.id=m.cohort_id join private.campus_ambassador_programmes p on p.id=h.programme_id join public.colleges cl on cl.id=m.college_id
    where m.status='active' and m.training_review_status='approved' and private.campus_ambassador_student_eligible(m.applicant_user_id)
      and not private.user_has_active_restriction(m.applicant_user_id,'account_access') and not private.user_has_active_restriction(m.applicant_user_id,'student_access')
      and private.is_active_campus_ambassador(m.applicant_user_id,m.cohort_id)
    order by co.consent_at desc,m.id limit n offset o) q),'[]'::jsonb));
end; $$;
revoke all on function public.admin_campus_ambassador_recognition_queue(integer,integer) from public,anon;
grant execute on function public.admin_campus_ambassador_recognition_queue(integer,integer) to authenticated;

create or replace function public.admin_review_campus_ambassador_appeal(p_appeal uuid,p_status text,p_feedback text,p_internal_note text default null)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); a private.campus_ambassador_certificate_appeals%rowtype; begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_status not in('under_review','changes_requested','resolved','declined') or p_feedback is null or char_length(btrim(p_feedback)) not between 8 and 2000 then raise exception 'valid appeal decision required' using errcode='22023'; end if;
 select * into a from private.campus_ambassador_certificate_appeals x where x.id=p_appeal for update;
 if not found or a.status not in('submitted','under_review','changes_requested') or exists(select 1 from private.campus_ambassador_memberships m where m.id=a.membership_id and m.applicant_user_id=u) then raise exception 'reviewable appeal not found or self-review denied' using errcode='42501'; end if;
 update private.campus_ambassador_certificate_appeals set status=p_status,member_feedback=btrim(p_feedback),internal_note=nullif(btrim(coalesce(p_internal_note,'')),''),reviewer_user_id=u,updated_at=statement_timestamp() where id=a.id;
 insert into private.campus_ambassador_certificate_history(certificate_id,actor_user_id,event_type,reason) values(a.certificate_id,u,'appeal',btrim(p_feedback));
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.certificate_appeal_decided','campus_ambassador_certificate_appeal',a.id,jsonb_build_object('status',p_status)); return true;
end; $$;
revoke all on function public.admin_review_campus_ambassador_appeal(uuid,text,text,text) from public,anon;
grant execute on function public.admin_review_campus_ambassador_appeal(uuid,text,text,text) to authenticated;

-- One audited control updates only this migration's named flags. They remain false on install.
create or replace function public.admin_set_campus_ambassador_recognition_feature(p_feature text,p_enabled boolean,p_reason text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_feature not in('achievements_enabled','certificate_issuance_enabled','certificate_public_verification_enabled','leaderboard_enabled','partnership_proposals_enabled','resource_centre_enabled','programme_completion_enabled') or p_enabled is null or p_reason is null or char_length(btrim(p_reason)) not between 12 and 1000 then raise exception 'valid feature and change reason required' using errcode='22023'; end if;
 update private.campus_ambassador_feature_flags set
  achievements_enabled=case when p_feature='achievements_enabled' then p_enabled else achievements_enabled end,
  certificate_issuance_enabled=case when p_feature='certificate_issuance_enabled' then p_enabled else certificate_issuance_enabled end,
  certificate_public_verification_enabled=case when p_feature='certificate_public_verification_enabled' then p_enabled else certificate_public_verification_enabled end,
  leaderboard_enabled=case when p_feature='leaderboard_enabled' then p_enabled else leaderboard_enabled end,
  partnership_proposals_enabled=case when p_feature='partnership_proposals_enabled' then p_enabled else partnership_proposals_enabled end,
  resource_centre_enabled=case when p_feature='resource_centre_enabled' then p_enabled else resource_centre_enabled end,
  programme_completion_enabled=case when p_feature='programme_completion_enabled' then p_enabled else programme_completion_enabled end
 where singleton;
 if not found then raise exception 'recognition configuration is unavailable' using errcode='55000'; end if;
 insert into public.audit_logs(actor_id,action,entity_type,metadata) values(u,'campus_ambassador.recognition_feature_changed','campus_ambassador_feature_flags',jsonb_build_object('feature',p_feature,'enabled',p_enabled,'reason',btrim(p_reason)));
 return true;
end; $$;
revoke all on function public.admin_set_campus_ambassador_recognition_feature(text,boolean,text) from public,anon;
revoke all on function public.admin_set_campus_ambassador_recognition_feature(text,boolean,text) from authenticated,service_role;

create or replace function public.admin_campus_ambassador_recognition_configuration()
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 return (select jsonb_build_object('features',jsonb_build_object('achievements',f.achievements_enabled,'certificates',f.certificate_issuance_enabled,'public_verification',f.certificate_public_verification_enabled,'leaderboard',f.leaderboard_enabled,'partnership_proposals',f.partnership_proposals_enabled,'resource_centre',f.resource_centre_enabled,'programme_completion',f.programme_completion_enabled),
  'achievement_policies',coalesce((select jsonb_agg(jsonb_build_object('key',d.achievement_key,'version',d.policy_version,'title',d.title,'description',d.description,'icon',d.icon_key,'rule',d.rule_type,'threshold',d.threshold,'categories',d.task_categories,'effective_at',d.effective_at,'expires_at',d.expires_at) order by d.achievement_key,d.policy_version desc) from private.campus_ambassador_achievement_definitions d),'[]'::jsonb),
  'certificate_policies',coalesce((select jsonb_agg(jsonb_build_object('type',p.certificate_type,'version',p.version,'enabled',p.enabled,'minimum_approved_tasks',p.minimum_approved_tasks,'effective_at',p.effective_at,'expires_at',p.expires_at) order by p.certificate_type,p.version desc) from private.campus_ambassador_certificate_policies p),'[]'::jsonb),
  'completion_policy',(select jsonb_build_object('version',p.version,'minimum_approved_tasks',p.minimum_approved_tasks,'effective_at',p.effective_at,'expires_at',p.expires_at) from private.campus_ambassador_completion_policies p where p.effective_at<=statement_timestamp() and (p.expires_at is null or p.expires_at>statement_timestamp()) order by p.version desc limit 1))
  from private.campus_ambassador_feature_flags f where f.singleton);
end; $$;
revoke all on function public.admin_campus_ambassador_recognition_configuration() from public,anon;
grant execute on function public.admin_campus_ambassador_recognition_configuration() to authenticated;

create or replace function public.admin_remove_campus_ambassador_leaderboard_consent(p_membership uuid,p_reason text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); c private.campus_ambassador_leaderboard_consent%rowtype; member_user uuid; history_id uuid; begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_reason is null or char_length(btrim(p_reason)) not between 8 and 1000 then raise exception 'leaderboard moderation reason is required' using errcode='22023'; end if;
 select x.* into c from private.campus_ambassador_leaderboard_consent x where x.membership_id=p_membership and x.opted_in for update;
 if not found then raise exception 'active consent record not found' using errcode='P0002'; end if;
 select m.applicant_user_id into member_user from private.campus_ambassador_memberships m where m.id=p_membership;
 update private.campus_ambassador_leaderboard_consent set opted_in=false,public_alias=null,show_campus=false,withdrawn_at=statement_timestamp(),updated_at=statement_timestamp() where membership_id=p_membership;
 insert into private.campus_ambassador_leaderboard_consent_history(membership_id,actor_user_id,opted_in,public_alias,show_campus,consent_version) values(p_membership,u,false,null,false,c.consent_version) returning id into history_id;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.leaderboard_consent_removed','campus_ambassador_membership',p_membership,jsonb_build_object('reason',btrim(p_reason)));
 if private.campus_ambassador_notifications_enabled(member_user) then
  insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
  values(member_user,'system','Leaderboard consent changed','Your public leaderboard consent was removed after administrator review. Open your recognition settings for details.','ambassador-leaderboard-moderated:'||history_id::text,'/ambassadors/leaderboard','ambassador-leaderboard-moderated:'||history_id::text)
  on conflict(source_event_key) where source_event_key is not null do nothing;
 end if;
 return true;
end; $$;
revoke all on function public.admin_remove_campus_ambassador_leaderboard_consent(uuid,text) from public,anon;
grant execute on function public.admin_remove_campus_ambassador_leaderboard_consent(uuid,text) to authenticated;

create or replace function public.my_campus_ambassador_leaderboard_preferences()
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 return jsonb_build_object('rows',coalesce((select jsonb_agg(jsonb_build_object('membership_id',m.id,'opted_in',coalesce(c.opted_in,false),'public_alias',c.public_alias,'show_campus',coalesce(c.show_campus,false)) order by p.name,h.name,m.id)
  from private.campus_ambassador_memberships m join private.campus_ambassador_cohorts h on h.id=m.cohort_id join private.campus_ambassador_programmes p on p.id=h.programme_id
  left join private.campus_ambassador_leaderboard_consent c on c.membership_id=m.id where m.applicant_user_id=u),'[]'::jsonb));
end; $$;
revoke all on function public.my_campus_ambassador_leaderboard_preferences() from public,anon;
grant execute on function public.my_campus_ambassador_leaderboard_preferences() to authenticated;

create or replace function public.my_campus_ambassador_completion_status(p_membership uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); m private.campus_ambassador_memberships%rowtype; n integer; begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=p_membership and x.applicant_user_id=u;
 if not found then raise exception 'membership not found' using errcode='42501'; end if;
 select count(distinct a.id) into n from private.campus_ambassador_task_assignments a join private.campus_ambassador_task_submissions s on s.assignment_id=a.id where a.membership_id=m.id and s.status='approved';
 return jsonb_build_object('enabled',coalesce((select f.programme_completion_enabled from private.campus_ambassador_feature_flags f where f.singleton),false),
  'completed_at',m.programme_completed_at,'policy_version',m.programme_completion_policy_version,'approved_activities',n,
  'minimum_approved_activities',(select p.minimum_approved_tasks from private.campus_ambassador_completion_policies p where p.effective_at<=statement_timestamp() and (p.expires_at is null or p.expires_at>statement_timestamp()) order by p.version desc limit 1),
  'reviews',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'status',c.status,'submitted_at',c.submitted_at,'updated_at',c.updated_at,'feedback',c.member_feedback) order by c.submitted_at desc,c.id) from private.campus_ambassador_completion_reviews c where c.membership_id=m.id),'[]'::jsonb));
end; $$;
revoke all on function public.my_campus_ambassador_completion_status(uuid) from public,anon;
grant execute on function public.my_campus_ambassador_completion_status(uuid) to authenticated;

create or replace function public.my_campus_ambassador_certificate_appeals(p_membership uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'verified student required' using errcode='42501'; end if;
 if not exists(select 1 from private.campus_ambassador_memberships m where m.id=p_membership and m.applicant_user_id=u) then raise exception 'membership not found' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'certificate_id',a.certificate_id,'category',a.category,'message',a.member_message,'status',a.status,'feedback',a.member_feedback,'created_at',a.created_at,'updated_at',a.updated_at) order by a.created_at desc,a.id)
  from private.campus_ambassador_certificate_appeals a where a.membership_id=p_membership),'[]'::jsonb);
end; $$;
revoke all on function public.my_campus_ambassador_certificate_appeals(uuid) from public,anon;
grant execute on function public.my_campus_ambassador_certificate_appeals(uuid) to authenticated;

create or replace function public.admin_campus_ambassador_completion_queue(p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); n integer:=least(greatest(coalesce(p_limit,25),1),50); o integer:=least(greatest(coalesce(p_offset,0),0),10000); begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_completion_reviews c where c.status in('pending','changes_requested')),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'membership_id',q.membership_id,'applicant_name',pr.display_name,'college_name',cl.name,'programme_name',p.name,'cohort_name',h.name,'status',q.status,'policy_version',q.policy_version,'submitted_at',q.submitted_at,'feedback',q.member_feedback) order by q.submitted_at,q.id)
   from(select * from private.campus_ambassador_completion_reviews c where c.status in('pending','changes_requested') order by c.submitted_at,c.id limit n offset o) q
   join private.campus_ambassador_memberships m on m.id=q.membership_id join private.campus_ambassador_cohorts h on h.id=m.cohort_id join private.campus_ambassador_programmes p on p.id=h.programme_id join public.profiles pr on pr.user_id=m.applicant_user_id join public.colleges cl on cl.id=m.college_id),'[]'::jsonb),'limit',n,'offset',o);
end; $$;
revoke all on function public.admin_campus_ambassador_completion_queue(integer,integer) from public,anon;
grant execute on function public.admin_campus_ambassador_completion_queue(integer,integer) to authenticated;

create or replace function public.admin_decide_campus_ambassador_completion(p_review uuid,p_decision text,p_feedback text,p_internal_note text default null)
returns boolean language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); c private.campus_ambassador_completion_reviews%rowtype; m private.campus_ambassador_memberships%rowtype; p private.campus_ambassador_completion_policies%rowtype; n integer; begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_decision not in('approved','changes_requested','declined') or p_feedback is null or char_length(btrim(p_feedback)) not between 8 and 2000 or p_internal_note is not null and char_length(p_internal_note)>4000 then raise exception 'valid completion decision required' using errcode='22023'; end if;
 select * into c from private.campus_ambassador_completion_reviews x where x.id=p_review for update;
 if not found or c.status<>'pending' or c.submitted_by=u then raise exception 'pending completion request not found' using errcode='42501'; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=c.membership_id for update;
 select * into p from private.campus_ambassador_completion_policies x where x.version=c.policy_version;
 select count(distinct a.id) into n from private.campus_ambassador_task_assignments a join private.campus_ambassador_task_submissions s on s.assignment_id=a.id where a.membership_id=m.id and s.status='approved';
 if not found or p.version is null then raise exception 'completion policy is unavailable' using errcode='55000'; end if;
 if p_decision='approved' and (not coalesce((select f.programme_completion_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) or m.status<>'active' or m.training_review_status<>'approved' or not private.campus_ambassador_student_eligible(m.applicant_user_id) or private.user_has_active_restriction(m.applicant_user_id,'account_access') or private.user_has_active_restriction(m.applicant_user_id,'student_access') or n<p.minimum_approved_tasks) then raise exception 'current programme completion requirements are not met' using errcode='42501'; end if;
 update private.campus_ambassador_completion_reviews set status=p_decision,reviewer_user_id=u,member_feedback=btrim(p_feedback),internal_note=nullif(btrim(coalesce(p_internal_note,'')),''),reviewed_at=statement_timestamp(),updated_at=statement_timestamp() where id=c.id;
 if p_decision='approved' then update private.campus_ambassador_memberships set programme_completed_at=statement_timestamp(),programme_completed_by=u,programme_completion_policy_version=p.version where id=m.id and programme_completed_at is null; end if;
 insert into private.campus_ambassador_completion_history(completion_id,actor_user_id,status,member_feedback,internal_note) values(c.id,u,p_decision,btrim(p_feedback),nullif(btrim(coalesce(p_internal_note,'')),''));
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.completion_review_decided','campus_ambassador_completion_review',c.id,jsonb_build_object('decision',p_decision,'policy_version',p.version));
 if private.campus_ambassador_notifications_enabled(m.applicant_user_id) then insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key) values(m.applicant_user_id,'system','Programme completion review updated','An administrator updated your programme completion review. Open your private recognition workspace for details.','ambassador-completion:'||c.id::text||':'||p_decision,'/ambassadors/achievements','ambassador-completion:'||c.id::text||':'||p_decision) on conflict(source_event_key) where source_event_key is not null do nothing; end if;
 return true;
end; $$;
revoke all on function public.admin_decide_campus_ambassador_completion(uuid,text,text,text) from public,anon;
grant execute on function public.admin_decide_campus_ambassador_completion(uuid,text,text,text) to authenticated;

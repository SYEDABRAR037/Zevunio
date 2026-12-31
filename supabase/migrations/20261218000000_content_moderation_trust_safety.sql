-- Phase 6: content moderation and trust/safety primitives.
-- Existing publication workflows remain authoritative; this migration adds
-- triage, cases, restrictions, appeals, and a separate reversible suspension.

create extension if not exists pg_trgm with schema extensions;

alter table public.opportunities
  add column moderation_state text not null default 'normal'
    check (moderation_state in ('normal', 'suspended', 'withdrawn')),
  add column moderation_state_changed_at timestamptz,
  add column moderation_state_changed_by uuid references auth.users(id) on delete set null;
create index opportunities_moderation_active_idx on public.opportunities(status, moderation_state, registration_deadline)
  where status = 'published';
create index opportunities_registration_url_idx on public.opportunities(registration_url);
create index opportunities_source_url_idx on public.opportunities(source_url) where source_url is not null;
create index opportunities_title_trgm_idx on public.opportunities using gin (lower(title) extensions.gin_trgm_ops);
revoke update (moderation_state, moderation_state_changed_at, moderation_state_changed_by) on public.opportunities from authenticated;

alter table public.reports
  add column priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high', 'critical')),
  add column assigned_to uuid references auth.users(id) on delete set null,
  add column reporter_update text check (reporter_update is null or char_length(reporter_update) <= 2000),
  add column triage_status text not null default 'new'
    check (triage_status in ('new', 'under_investigation', 'awaiting_information', 'escalated', 'resolved', 'dismissed')),
  add column reviewer_feedback text check (reviewer_feedback is null or char_length(reviewer_feedback) <= 2000),
  add column triaged_at timestamptz,
  add column triaged_by uuid references auth.users(id) on delete set null;
create index reports_triage_queue_idx on public.reports(triage_status, priority, created_at desc);
create index reports_assigned_queue_idx on public.reports(assigned_to, triage_status, created_at desc) where assigned_to is not null;
update public.reports set triage_status = case status
  when 'open' then 'new' when 'reviewing' then 'under_investigation'
  when 'resolved' then 'resolved' when 'dismissed' then 'dismissed' end;

-- A distinct enforcement record keeps verification history and organisation
-- membership intact. Restriction scopes are intentionally narrow.
create table public.platform_restrictions (
  id uuid primary key default gen_random_uuid(),
  subject_user_id uuid references auth.users(id) on delete restrict,
  subject_organisation_id uuid references public.organisations(id) on delete restrict,
  scope text not null check (scope in ('student_access', 'account_access', 'organisation_access', 'organisation_publish')),
  reason_code text not null check (reason_code ~ '^[a-z0-9_]{2,60}$'),
  public_reason text not null check (char_length(btrim(public_reason)) between 8 and 500),
  internal_reason text check (internal_reason is null or char_length(internal_reason) <= 2000),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  expires_at timestamptz,
  lifted_by uuid references auth.users(id) on delete set null,
  lifted_at timestamptz,
  lift_reason text check (lift_reason is null or char_length(lift_reason) <= 500),
  check (num_nonnulls(subject_user_id, subject_organisation_id) = 1),
  check ((subject_user_id is not null and scope in ('student_access', 'account_access')) or
         (subject_organisation_id is not null and scope in ('organisation_access', 'organisation_publish'))),
  check (expires_at is null or expires_at > created_at),
  check ((lifted_at is null) = (lifted_by is null))
);
create index platform_restrictions_user_active_idx on public.platform_restrictions(subject_user_id, scope, expires_at)
  where subject_user_id is not null and lifted_at is null;
create index platform_restrictions_org_active_idx on public.platform_restrictions(subject_organisation_id, scope, expires_at)
  where subject_organisation_id is not null and lifted_at is null;
create unique index platform_restrictions_one_user_scope_idx on public.platform_restrictions(subject_user_id, scope)
  where subject_user_id is not null and lifted_at is null and expires_at is null;
create unique index platform_restrictions_one_org_scope_idx on public.platform_restrictions(subject_organisation_id, scope)
  where subject_organisation_id is not null and lifted_at is null and expires_at is null;
alter table public.platform_restrictions enable row level security;
revoke all on public.platform_restrictions from public, anon, authenticated;

create table public.moderation_cases (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique default ('ZV-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  title text not null check (char_length(btrim(title)) between 4 and 180),
  summary text not null default '' check (char_length(summary) <= 4000),
  subject_opportunity_id uuid references public.opportunities(id) on delete restrict,
  subject_organisation_id uuid references public.organisations(id) on delete restrict,
  subject_user_id uuid references auth.users(id) on delete restrict,
  status text not null default 'open' check (status in ('open', 'under_investigation', 'awaiting_information', 'escalated', 'resolved', 'dismissed')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'critical')),
  assigned_to uuid references auth.users(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete restrict,
  resolution_reason text check (resolution_reason is null or char_length(resolution_reason) <= 2000),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  resolved_at timestamptz,
  check (num_nonnulls(subject_opportunity_id, subject_organisation_id, subject_user_id) >= 1)
);
create index moderation_cases_queue_idx on public.moderation_cases(status, priority, created_at desc);
create index moderation_cases_assignee_idx on public.moderation_cases(assigned_to, status, updated_at desc) where assigned_to is not null;
alter table public.moderation_cases enable row level security;
revoke all on public.moderation_cases from public, anon, authenticated;

create table public.moderation_case_reports (
  case_id uuid not null references public.moderation_cases(id) on delete cascade,
  report_id uuid not null references public.reports(id) on delete restrict,
  linked_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  primary key (case_id, report_id),
  unique (report_id)
);
alter table public.moderation_case_reports enable row level security;
revoke all on public.moderation_case_reports from public, anon, authenticated;

create table public.moderation_case_notes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.moderation_cases(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default statement_timestamp()
);
create index moderation_case_notes_case_idx on public.moderation_case_notes(case_id, created_at);
alter table public.moderation_case_notes enable row level security;
revoke all on public.moderation_case_notes from public, anon, authenticated;

create table public.moderation_decisions (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  subject_user_id uuid references auth.users(id) on delete restrict,
  subject_organisation_id uuid references public.organisations(id) on delete restrict,
  opportunity_id uuid references public.opportunities(id) on delete restrict,
  case_id uuid references public.moderation_cases(id) on delete set null,
  target_type text not null check (target_type in ('opportunity', 'submission', 'revision', 'organisation', 'account', 'report', 'case')),
  target_id uuid not null,
  action text not null check (action ~ '^[a-z0-9_]{2,60}$'),
  public_reason text check (public_reason is null or char_length(public_reason) <= 1000),
  internal_reason text check (internal_reason is null or char_length(internal_reason) <= 2000),
  previous_state jsonb not null default '{}'::jsonb check (octet_length(previous_state::text) <= 2000),
  resulting_state jsonb not null default '{}'::jsonb check (octet_length(resulting_state::text) <= 2000),
  created_at timestamptz not null default statement_timestamp()
);
create index moderation_decisions_opportunity_idx on public.moderation_decisions(opportunity_id, created_at desc) where opportunity_id is not null;
create index moderation_decisions_subject_user_idx on public.moderation_decisions(subject_user_id, created_at desc) where subject_user_id is not null;
alter table public.moderation_decisions enable row level security;
revoke all on public.moderation_decisions from public, anon, authenticated;

create table public.moderation_appeals (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid references public.moderation_decisions(id) on delete restrict,
  restriction_id uuid references public.platform_restrictions(id) on delete restrict,
  applicant_id uuid not null references auth.users(id) on delete restrict,
  subject_organisation_id uuid references public.organisations(id) on delete restrict,
  explanation text not null check (char_length(btrim(explanation)) between 20 and 4000),
  status text not null default 'submitted' check (status in ('submitted', 'under_review', 'upheld', 'overturned', 'closed')),
  reviewed_by uuid references auth.users(id) on delete set null,
  public_response text check (public_response is null or char_length(public_response) <= 2000),
  internal_note text check (internal_note is null or char_length(internal_note) <= 2000),
  created_at timestamptz not null default statement_timestamp(),
  reviewed_at timestamptz,
  check (num_nonnulls(decision_id, restriction_id) = 1)
);
create unique index moderation_appeals_one_active_decision_idx on public.moderation_appeals(applicant_id, decision_id)
  where decision_id is not null and status in ('submitted', 'under_review');
create unique index moderation_appeals_one_active_restriction_idx on public.moderation_appeals(applicant_id, restriction_id)
  where restriction_id is not null and status in ('submitted', 'under_review');
create index moderation_appeals_queue_idx on public.moderation_appeals(status, created_at desc);
alter table public.moderation_appeals enable row level security;
revoke all on public.moderation_appeals from public, anon, authenticated;

alter table public.notifications add column dedupe_key text;
create unique index notifications_dedupe_key_idx on public.notifications(dedupe_key) where dedupe_key is not null;

create or replace function private.user_has_active_restriction(p_user_id uuid, p_scope text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from public.platform_restrictions r
    where r.subject_user_id = p_user_id and r.scope = p_scope and r.lifted_at is null
      and (r.expires_at is null or r.expires_at > statement_timestamp()));
$$;
revoke all on function private.user_has_active_restriction(uuid, text) from public, anon, authenticated;

create or replace function private.organisation_has_active_restriction(p_organisation_id uuid, p_scope text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from public.platform_restrictions r
    where r.subject_organisation_id = p_organisation_id and r.scope = p_scope and r.lifted_at is null
      and (r.expires_at is null or r.expires_at > statement_timestamp()));
$$;
revoke all on function private.organisation_has_active_restriction(uuid, text) from public, anon, authenticated;

create or replace function private.can_moderate_content()
returns boolean language sql stable security definer set search_path = ''
as $$ select private.has_role('moderator') or private.has_role('administrator'); $$;
revoke all on function private.can_moderate_content() from public, anon;
grant execute on function private.can_moderate_content() to authenticated;

create or replace function private.is_verified_student()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.student_verifications v
  join public.student_profiles sp on sp.user_id = v.user_id
  where v.user_id = (select auth.uid()) and v.status = 'approved'
    and v.expires_at is not null and v.expires_at > statement_timestamp()
    and sp.adult_pilot_attested_at is not null
    and sp.adult_pilot_policy_version = 'adult-only-pilot-v1'
    and sp.academic_reverification_required_at is null
); $$;
revoke all on function private.is_verified_student() from public, anon;
grant execute on function private.is_verified_student() to authenticated;

create or replace function private.is_verified_organisation(p_organisation_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.organiser_verifications v
  where v.organisation_id = p_organisation_id and v.status = 'approved'
    and v.expires_at is not null and v.expires_at > statement_timestamp()
) and not private.organisation_has_active_restriction(p_organisation_id, 'organisation_publish')
  and not private.organisation_has_active_restriction(p_organisation_id, 'organisation_access'); $$;
revoke all on function private.is_verified_organisation(uuid) from public, anon;
grant execute on function private.is_verified_organisation(uuid) to authenticated;

create or replace function private.is_organisation_member(p_organisation_id uuid,p_permissions public.organisation_permission[])
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
  select 1 from public.organisation_members m where m.organisation_id=p_organisation_id
    and m.user_id=(select auth.uid()) and m.permission=any(p_permissions)
) and not private.user_has_active_restriction((select auth.uid()),'account_access')
  and not private.organisation_has_active_restriction(p_organisation_id,'organisation_access'); $$;
revoke all on function private.is_organisation_member(uuid,public.organisation_permission[]) from public, anon;
grant execute on function private.is_organisation_member(uuid,public.organisation_permission[]) to authenticated;

create or replace function private.can_discover_opportunities()
returns boolean language sql stable security definer set search_path = ''
as $$ select private.is_verified_student() and private.is_student_profile_complete((select auth.uid()))
  and not private.user_has_active_restriction((select auth.uid()),'student_access')
  and not private.user_has_active_restriction((select auth.uid()),'account_access'); $$;
revoke all on function private.can_discover_opportunities() from public, anon;
grant execute on function private.can_discover_opportunities() to authenticated;

create or replace function private.has_role(p_role public.app_role)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role=p_role)
  and not private.user_has_active_restriction((select auth.uid()),'account_access'); $$;
revoke all on function private.has_role(public.app_role) from public, anon;
grant execute on function private.has_role(public.app_role) to authenticated;

-- Moderation suspensions stay separate from event cancellation. The discovery
-- view is the live authorization boundary for search, dashboard and details.
drop policy reports_insert_self on public.reports;
drop view public.active_opportunities;
drop view public.discoverable_opportunities;
create view public.discoverable_opportunities with (security_invoker = true) as
select o.*,
  case when o.registration_opens_at is not null and o.registration_opens_at > statement_timestamp() then 'opening_soon' else 'open' end as registration_state,
  case when o.starts_at is null or o.starts_at > statement_timestamp() then 'upcoming'
       when o.ends_at is null or o.ends_at > statement_timestamp() then 'ongoing' else 'completed' end as event_state,
  exists(select 1 from public.opportunity_eligibility_groups g where g.opportunity_id = o.id and g.criterion = 'custom') as has_self_assessed_eligibility
from public.opportunities o
where (select private.can_discover_opportunities())
  and o.status = 'published' and o.moderation_state = 'normal'
  and o.registration_deadline > statement_timestamp()
  and (o.registration_opens_at is null or o.registration_opens_at <= statement_timestamp() + interval '14 days')
  and (o.ends_at is null or o.ends_at > statement_timestamp())
  and (o.eligibility_mode = 'unrestricted' or private.is_student_eligible_for_opportunity(o.id))
  and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id))
       or (o.organisation_id is null and o.source_url is not null));
create view public.active_opportunities with (security_invoker = true) as
select o.* from public.discoverable_opportunities o where o.registration_state = 'open';
revoke all on public.discoverable_opportunities, public.active_opportunities from public, anon, authenticated;
grant select on public.discoverable_opportunities, public.active_opportunities to authenticated;

-- The underlying tables and related eligibility/media surfaces must enforce the
-- same suspension state as the discovery views, including direct REST access.
drop policy opportunity_read on public.opportunities;
create policy opportunity_read on public.opportunities for select to authenticated using (
  (select private.can_review())
  or (status='published' and moderation_state='normal' and registration_deadline>statement_timestamp()
    and (ends_at is null or ends_at>statement_timestamp()) and (select private.can_discover_opportunities())
    and (eligibility_mode='unrestricted' or private.is_student_eligible_for_opportunity(id))
    and ((organisation_id is not null and private.is_verified_organisation(organisation_id)) or (organisation_id is null and source_url is not null)))
  or (moderation_state='normal' and (select private.can_discover_opportunities()) and status in ('published','cancelled','archived')
    and exists(select 1 from public.saved_opportunities so where so.user_id=(select auth.uid()) and so.opportunity_id=id))
  or (organisation_id is not null and private.is_organisation_member(organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]))
  or (created_by=(select auth.uid()) and organisation_id is null)
);
drop policy eligibility_groups_read on public.opportunity_eligibility_groups;
create policy eligibility_groups_read on public.opportunity_eligibility_groups for select to authenticated using (
  (select private.can_review()) or exists(select 1 from public.opportunities o where o.id=opportunity_id and (
    (o.status='published' and o.moderation_state='normal' and o.registration_deadline>statement_timestamp()
      and (o.ends_at is null or o.ends_at>statement_timestamp()) and (select private.can_discover_opportunities())
      and (o.eligibility_mode='unrestricted' or private.is_student_eligible_for_opportunity(o.id))
      and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id)) or (o.organisation_id is null and o.source_url is not null)))
    or o.created_by=(select auth.uid()) or (o.organisation_id is not null and private.is_organisation_member(o.organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]))))
);
drop policy eligibility_read on public.opportunity_eligibility;
create policy eligibility_read on public.opportunity_eligibility for select to authenticated using (
  (select private.can_review()) or exists(select 1 from public.opportunities o where o.id=opportunity_id and (
    (o.status='published' and o.moderation_state='normal' and o.registration_deadline>statement_timestamp()
      and (o.ends_at is null or o.ends_at>statement_timestamp()) and (select private.can_discover_opportunities())
      and (o.eligibility_mode='unrestricted' or private.is_student_eligible_for_opportunity(o.id))
      and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id)) or (o.organisation_id is null and o.source_url is not null)))
    or o.created_by=(select auth.uid()) or (o.organisation_id is not null and private.is_organisation_member(o.organisation_id,array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]))))
);
drop policy opportunity_banner_read_verified_student on storage.objects;
create policy opportunity_banner_read_verified_student on storage.objects for select to authenticated using (
  bucket_id='opportunity-banners' and (
    (select private.can_review())
    or ((select private.can_discover_opportunities()) and exists(select 1 from public.opportunities o where o.banner_path=name
      and o.status='published' and o.moderation_state='normal' and o.registration_deadline>statement_timestamp()
      and (o.ends_at is null or o.ends_at>statement_timestamp())
      and (o.eligibility_mode='unrestricted' or private.is_student_eligible_for_opportunity(o.id))
      and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id)) or (o.organisation_id is null and o.source_url is not null))))
    or exists(select 1 from public.opportunities o join public.opportunity_submissions s on s.opportunity_id=o.id
      where o.banner_path=name and o.created_by=(select auth.uid()) and s.submitter_id=(select auth.uid())
        and o.status='pending_review' and s.status='pending_review')
  )
);

-- Reporter identity is never part of the reviewer queue projection.
drop policy reports_review_update on public.reports;
drop policy reports_self_read on public.reports;
create policy reports_review_read on public.reports for select to authenticated using (
  reporter_id = (select auth.uid()) or private.can_moderate_content()
);
revoke select, insert, update, delete on public.reports from anon, authenticated;
revoke insert (reporter_id, opportunity_id, reported_organisation_id, reason_code, description) on public.reports from authenticated;
grant select (id, reporter_id, opportunity_id, reported_organisation_id, reason_code, description, reporter_update, status, created_at, reviewed_at)
  on public.reports to authenticated;
revoke insert, update, delete on public.reports from authenticated;

-- Audit history is restricted to platform administrators. Moderators use case
-- summaries and their scoped queue rather than unrestricted platform history.
drop policy audit_reviewer_read on public.audit_logs;
create policy audit_administrator_read on public.audit_logs for select to authenticated
  using (private.has_role('administrator'));

create function public.submit_opportunity_report(p_opportunity_id uuid, p_reason_code text, p_description text default '')
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := auth.uid(); v_existing uuid; v_report uuid; v_description text := btrim(coalesce(p_description, ''));
begin
  if v_user is null or not private.has_role('student') or not private.can_discover_opportunities() then
    raise exception 'a verified student account is required' using errcode = '42501';
  end if;
  if p_reason_code not in ('fake_opportunity','fraudulent_event','suspicious_payment_request','misleading_registration_fees',
      'incorrect_information','broken_registration_link','incorrect_eligibility','expired_opportunity','duplicate_listing','impersonation','inappropriate_content','other')
     or char_length(v_description) > 2000 then raise exception 'report details are invalid'; end if;
  if not exists(select 1 from public.discoverable_opportunities o where o.id = p_opportunity_id) then
    raise exception 'opportunity is not available to report' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 611));
  select r.id into v_existing from public.reports r where r.reporter_id = v_user and r.opportunity_id = p_opportunity_id
    and r.reason_code = p_reason_code and r.triage_status in ('new','under_investigation','awaiting_information','escalated')
    order by r.created_at desc limit 1;
  if v_existing is not null then return jsonb_build_object('report_id',v_existing,'duplicate',true); end if;
  if (select count(*) from public.reports r where r.reporter_id = v_user and r.created_at > statement_timestamp() - interval '1 day') >= 8 then
    raise exception 'reporting limit reached; try again later' using errcode = 'P0001';
  end if;
  insert into public.reports(reporter_id, opportunity_id, reason_code, description)
    values(v_user, p_opportunity_id, p_reason_code, v_description) returning id into v_report;
  insert into public.notifications(user_id, kind, title, body, dedupe_key)
    values(v_user, 'system', 'Report received', 'Your report was sent to the Zevunio review team.', 'report-received:' || v_report::text)
    on conflict (dedupe_key) where dedupe_key is not null do nothing;
  return jsonb_build_object('report_id',v_report,'duplicate',false);
end; $$;
revoke all on function public.submit_opportunity_report(uuid,text,text) from public, anon;
grant execute on function public.submit_opportunity_report(uuid,text,text) to authenticated;

create function public.admin_trust_safety_overview()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_moderate_content() then raise exception 'moderator permission required' using errcode = '42501'; end if;
  return jsonb_build_object(
    'students_total', (select count(*) from public.user_roles where role = 'student'),
    'students_verified', (select count(*) from public.student_verifications where status = 'approved' and expires_at > statement_timestamp()),
    'students_pending_verification', (select count(*) from public.student_verifications where status = 'pending_review'),
    'students_incomplete_profile', (select count(*) from public.student_profiles sp join public.student_verifications sv using (user_id) where sv.status = 'approved' and not private.is_student_profile_complete(sp.user_id)),
    'organisations_total', (select count(*) from public.organisations),
    'organisations_verified', (select count(*) from public.organiser_verifications where status = 'approved' and expires_at > statement_timestamp()),
    'organisations_pending', (select count(*) from public.organiser_verifications where status = 'pending_review'),
    'opportunities_published', (select count(*) from public.opportunities where status = 'published' and moderation_state = 'normal'),
    'opportunities_pending', (select count(*) from public.opportunities where status = 'pending_review'),
    'revisions_pending', (select count(*) from public.opportunity_revisions where status = 'pending_review'),
    'reports_unresolved', (select count(*) from public.reports where triage_status not in ('resolved','dismissed')),
    'cases_escalated', (select count(*) from public.moderation_cases where status = 'escalated'),
    'user_restrictions_active', (select count(*) from public.platform_restrictions where subject_user_id is not null and lifted_at is null and (expires_at is null or expires_at > statement_timestamp())),
    'organisation_restrictions_active', (select count(*) from public.platform_restrictions where subject_organisation_id is not null and lifted_at is null and (expires_at is null or expires_at > statement_timestamp())),
    'appeals_pending', (select count(*) from public.moderation_appeals where status in ('submitted','under_review')),
    'recent_activity', coalesce((select jsonb_agg(jsonb_build_object('action', a.action, 'entity_type', a.entity_type, 'created_at', a.created_at) order by a.created_at desc)
      from (select action, entity_type, created_at from public.audit_logs order by created_at desc limit 8) a), '[]'::jsonb)
  );
end; $$;
revoke all on function public.admin_trust_safety_overview() from public, anon;
grant execute on function public.admin_trust_safety_overview() to authenticated;

create function public.admin_moderation_queue(p_search text default '', p_status text default 'pending', p_limit integer default 25, p_offset integer default 0)
returns table(work_type text, item_id uuid, opportunity_id uuid, title text, host_name text, source text, status text, created_at timestamptz, priority text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_moderate_content() then raise exception 'moderator permission required' using errcode = '42501'; end if;
  return query
  select q.work_type, q.item_id, q.opportunity_id, q.title, q.host_name, q.source, q.status, q.created_at, q.priority
  from (
    select 'student_submission'::text as work_type, s.id as item_id, o.id as opportunity_id, o.title,
      coalesce(o.host_name, 'Student-submitted opportunity') as host_name, 'Student submission'::text as source,
      s.status::text as status, s.created_at, 'medium'::text as priority
      from public.opportunity_submissions s join public.opportunities o on o.id=s.opportunity_id
    where s.submitter_id<>(select auth.uid()) and o.created_by<>(select auth.uid())
      and (p_status='all' or (p_status='pending' and s.status='pending_review') or s.status::text=p_status)
    union all
    select 'organiser_submission', o.id, o.id, o.title, coalesce(org.name, o.host_name, 'Organisation listing'), 'Organisation submission', o.status::text, o.updated_at,
      case when not private.is_verified_organisation(o.organisation_id) then 'high' else 'medium' end
    from public.opportunities o left join public.organisations org on org.id=o.organisation_id
    where o.organisation_id is not null and not exists(select 1 from public.organisation_members m where m.organisation_id=o.organisation_id and m.user_id=(select auth.uid()))
      and (p_status='all' or (p_status='pending' and o.status='pending_review') or o.status::text=p_status)
    union all
    select 'revision', r.id, o.id, o.title, coalesce(org.name, o.host_name, 'Organisation listing'), 'Published revision', r.status,
      r.created_at, 'medium' from public.opportunity_revisions r join public.opportunities o on o.id=r.opportunity_id
      join public.organisations org on org.id=r.organisation_id
    where not exists(select 1 from public.organisation_members m where m.organisation_id=r.organisation_id and m.user_id=(select auth.uid()))
      and (p_status='all' or (p_status='pending' and r.status='pending_review') or r.status=p_status)
  ) q
  where (coalesce(p_search,'')='' or q.title ilike '%' || left(p_search,120) || '%' or q.host_name ilike '%' || left(p_search,120) || '%')
  order by case q.priority when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end, q.created_at asc
  limit greatest(1, least(p_limit, 100)) offset greatest(0, least(p_offset, 10000));
end; $$;
revoke all on function public.admin_moderation_queue(text,text,integer,integer) from public, anon;
grant execute on function public.admin_moderation_queue(text,text,integer,integer) to authenticated;

create function public.admin_report_queue(p_search text default '', p_status text default 'all', p_priority text default 'all', p_limit integer default 25, p_offset integer default 0)
returns table(report_id uuid, reason_code text, description text, reporter_update text, opportunity_id uuid, opportunity_title text, organisation_id uuid, status text, priority text, assigned_to uuid, created_at timestamptz, case_id uuid)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_moderate_content() then raise exception 'moderator permission required' using errcode = '42501'; end if;
  return query
  select r.id, r.reason_code, r.description, r.reporter_update, r.opportunity_id, o.title, coalesce(r.reported_organisation_id,o.organisation_id),
    r.triage_status, r.priority, r.assigned_to, r.created_at, cr.case_id
  from public.reports r left join public.opportunities o on o.id=r.opportunity_id
  left join public.moderation_case_reports cr on cr.report_id=r.id
  where (p_status='all' or r.triage_status=p_status) and (p_priority='all' or r.priority=p_priority)
    and (coalesce(p_search,'')='' or r.reason_code ilike '%'||left(p_search,120)||'%' or o.title ilike '%'||left(p_search,120)||'%')
  order by case r.priority when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end, r.created_at desc
  limit greatest(1,least(p_limit,100)) offset greatest(0,least(p_offset,10000));
end; $$;
revoke all on function public.admin_report_queue(text,text,text,integer,integer) from public, anon;
grant execute on function public.admin_report_queue(text,text,text,integer,integer) to authenticated;

drop function if exists public.triage_report(uuid,text,text,uuid,text);
create function public.triage_report(p_report_id uuid,p_status text,p_priority text,p_assigned_to uuid default null,p_public_response text default null,p_internal_note text default null)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_report public.reports%rowtype;
begin
  if not private.can_moderate_content() or p_status not in ('new','under_investigation','awaiting_information','escalated','resolved','dismissed')
    or p_priority not in ('low','medium','high','critical') or char_length(coalesce(p_public_response,''))>2000
    or char_length(coalesce(p_internal_note,''))>2000 then
    raise exception 'moderator permission and valid triage details required' using errcode='42501';
  end if;
  if p_assigned_to is not null and (not exists(select 1 from public.user_roles ur where ur.user_id=p_assigned_to and ur.role in ('moderator','administrator'))
      or private.user_has_active_restriction(p_assigned_to,'account_access')) then
    raise exception 'assignment must target an authorised platform reviewer';
  end if;
  select * into v_report from public.reports where id=p_report_id for update;
  if not found then raise exception 'report is unavailable'; end if;
  if v_report.reporter_id=auth.uid() then raise exception 'reviewers cannot triage their own report' using errcode='42501'; end if;
  update public.reports set triage_status=p_status, priority=p_priority, assigned_to=p_assigned_to,
    reporter_update=nullif(btrim(p_public_response),''), reviewer_feedback=nullif(btrim(p_internal_note),''),
    triaged_at=statement_timestamp(), triaged_by=auth.uid(),
    status=case when p_status in ('resolved') then 'resolved'::public.report_status when p_status='dismissed' then 'dismissed'::public.report_status
                when p_status='new' then 'open'::public.report_status else 'reviewing'::public.report_status end,
    reviewed_by=auth.uid(), reviewed_at=statement_timestamp()
  where id=p_report_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'report.triaged','report',p_report_id,jsonb_build_object('from',v_report.triage_status,'to',p_status,'priority',p_priority));
  insert into public.moderation_decisions(actor_id,opportunity_id,target_type,target_id,action,public_reason,previous_state,resulting_state)
    values(auth.uid(),v_report.opportunity_id,'report',p_report_id,'report_'||p_status,nullif(btrim(p_public_response),''),
      jsonb_build_object('status',v_report.triage_status),jsonb_build_object('status',p_status,'priority',p_priority,
        'has_internal_note',nullif(btrim(p_internal_note),'') is not null));
  if p_status in ('resolved','dismissed') then
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key)
      values(v_report.reporter_id,v_report.opportunity_id,'system','Report reviewed',
        coalesce(nullif(btrim(p_public_response),''),'Our review team has completed its initial review of your report.'),
        'report-review:'||p_report_id::text||':'||p_status)
      on conflict (dedupe_key) where dedupe_key is not null do nothing;
  end if;
end; $$;
revoke all on function public.triage_report(uuid,text,text,uuid,text,text) from public, anon;
grant execute on function public.triage_report(uuid,text,text,uuid,text,text) to authenticated;

create function public.create_moderation_case(p_title text,p_summary text,p_report_id uuid default null,p_opportunity_id uuid default null,p_organisation_id uuid default null,p_user_id uuid default null,p_priority text default 'medium')
returns uuid language plpgsql security definer set search_path = ''
as $$ declare v_case uuid; v_report public.reports%rowtype;
begin
  if not private.can_moderate_content() or char_length(btrim(coalesce(p_title,''))) not between 4 and 180
    or char_length(coalesce(p_summary,''))>4000 or p_priority not in ('low','medium','high','critical') then
    raise exception 'moderator permission and valid case details required' using errcode='42501';
  end if;
  if p_user_id is not null and not exists(select 1 from public.user_roles ur where ur.user_id=p_user_id and ur.role='student') then
    raise exception 'case user subject must be a student';
  end if;
  if p_report_id is not null then
    select * into v_report from public.reports where id=p_report_id for update;
    if not found then raise exception 'report is unavailable'; end if;
    if v_report.reporter_id=auth.uid() then raise exception 'reviewers cannot open a case from their own report' using errcode='42501'; end if;
    if exists(select 1 from public.moderation_case_reports where report_id=p_report_id) then raise exception 'report is already linked to a case'; end if;
    if p_opportunity_id is not null and p_opportunity_id is distinct from v_report.opportunity_id then raise exception 'case opportunity must match its linked report'; end if;
    if p_organisation_id is not null and p_organisation_id is distinct from coalesce(v_report.reported_organisation_id,
      (select o.organisation_id from public.opportunities o where o.id=v_report.opportunity_id)) then raise exception 'case organisation must match its linked report'; end if;
    p_opportunity_id:=v_report.opportunity_id;
    p_organisation_id:=coalesce(v_report.reported_organisation_id,(select o.organisation_id from public.opportunities o where o.id=v_report.opportunity_id));
  end if;
  insert into public.moderation_cases(title,summary,subject_opportunity_id,subject_organisation_id,subject_user_id,priority,created_by,assigned_to)
    values(btrim(p_title),btrim(coalesce(p_summary,'')),p_opportunity_id,p_organisation_id,p_user_id,p_priority,auth.uid(),auth.uid()) returning id into v_case;
  if p_report_id is not null then insert into public.moderation_case_reports(case_id,report_id,linked_by) values(v_case,p_report_id,auth.uid()); end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'moderation.case_created','moderation_case',v_case,jsonb_build_object('report_id',p_report_id,'opportunity_id',p_opportunity_id,'organisation_id',p_organisation_id));
  return v_case;
end; $$;
revoke all on function public.create_moderation_case(text,text,uuid,uuid,uuid,uuid,text) from public, anon;
grant execute on function public.create_moderation_case(text,text,uuid,uuid,uuid,uuid,text) to authenticated;

create function public.associate_report_with_case(p_case_id uuid,p_report_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_case public.moderation_cases%rowtype; v_report public.reports%rowtype; v_report_organisation uuid; v_existing_case uuid;
begin
  if not private.can_moderate_content() then raise exception 'moderator permission required' using errcode='42501'; end if;
  select * into v_case from public.moderation_cases where id=p_case_id for update;
  if not found then raise exception 'case is unavailable'; end if;
  select * into v_report from public.reports where id=p_report_id for update;
  if not found then raise exception 'report is unavailable'; end if;
  if v_report.reporter_id=(select auth.uid()) then raise exception 'reviewers cannot associate their own report' using errcode='42501'; end if;
  if v_case.subject_opportunity_id is null and v_case.subject_organisation_id is null then
    raise exception 'case is not scoped to an opportunity or organisation';
  end if;
  select coalesce(v_report.reported_organisation_id,o.organisation_id) into v_report_organisation
  from (select 1) x left join public.opportunities o on o.id=v_report.opportunity_id;
  if v_case.subject_opportunity_id is not null and v_report.opportunity_id is distinct from v_case.subject_opportunity_id then
    raise exception 'report does not match the case opportunity';
  end if;
  if v_case.subject_organisation_id is not null and v_report_organisation is distinct from v_case.subject_organisation_id then
    raise exception 'report does not match the case organisation';
  end if;
  select cr.case_id into v_existing_case from public.moderation_case_reports cr where cr.report_id=p_report_id;
  if v_existing_case=p_case_id then return; end if;
  if v_existing_case is not null then
    raise exception 'report is already linked to another case';
  end if;
  insert into public.moderation_case_reports(case_id,report_id,linked_by)
    values(p_case_id,p_report_id,(select auth.uid())) on conflict (report_id) do nothing;
  update public.moderation_cases set updated_at=statement_timestamp() where id=p_case_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values((select auth.uid()),'report.linked_to_case','moderation_case',p_case_id,jsonb_build_object('report_id',p_report_id));
  insert into public.moderation_decisions(actor_id,subject_organisation_id,opportunity_id,target_type,target_id,action,previous_state,resulting_state)
    values((select auth.uid()),v_case.subject_organisation_id,v_case.subject_opportunity_id,'report',p_report_id,'report_associated_with_case',
      '{}'::jsonb,jsonb_build_object('case_id',p_case_id));
end; $$;
revoke all on function public.associate_report_with_case(uuid,uuid) from public, anon;
grant execute on function public.associate_report_with_case(uuid,uuid) to authenticated;

create function public.admin_case_queue(p_search text default '',p_status text default 'all',p_limit integer default 25,p_offset integer default 0)
returns table(case_id uuid,reference_code text,title text,summary text,status text,priority text,assigned_to uuid,created_at timestamptz,opportunity_title text,organisation_name text)
language plpgsql stable security definer set search_path = ''
as $$ begin
  if not private.can_moderate_content() then raise exception 'moderator permission required' using errcode='42501'; end if;
  return query select c.id,c.reference_code,c.title,c.summary,c.status,c.priority,c.assigned_to,c.created_at,o.title,org.name
    from public.moderation_cases c left join public.opportunities o on o.id=c.subject_opportunity_id
    left join public.organisations org on org.id=c.subject_organisation_id
    where (p_status='all' or c.status=p_status) and (coalesce(p_search,'')='' or c.reference_code ilike '%'||left(p_search,120)||'%' or c.title ilike '%'||left(p_search,120)||'%')
    order by case c.priority when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end,c.updated_at desc
    limit greatest(1,least(p_limit,100)) offset greatest(0,least(p_offset,10000));
end; $$;
revoke all on function public.admin_case_queue(text,text,integer,integer) from public, anon;
grant execute on function public.admin_case_queue(text,text,integer,integer) to authenticated;

create function public.admin_case_detail(p_case_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$ declare v_case public.moderation_cases%rowtype; v_reports jsonb; v_notes jsonb;
begin
  if not private.can_moderate_content() then raise exception 'moderator permission required' using errcode='42501'; end if;
  select * into v_case from public.moderation_cases where id=p_case_id;
  if not found then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'reason_code',r.reason_code,'description',r.description,'triage_status',r.triage_status,'priority',r.priority,'created_at',r.created_at) order by r.created_at), '[]'::jsonb)
    into v_reports from public.moderation_case_reports cr join public.reports r on r.id=cr.report_id where cr.case_id=p_case_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',n.id,'author_id',n.author_id,'body',n.body,'created_at',n.created_at) order by n.created_at), '[]'::jsonb)
    into v_notes from public.moderation_case_notes n where n.case_id=p_case_id;
  return jsonb_build_object('id',v_case.id,'reference_code',v_case.reference_code,'title',v_case.title,'summary',v_case.summary,
    'status',v_case.status,'priority',v_case.priority,'assigned_to',v_case.assigned_to,'subject_opportunity_id',v_case.subject_opportunity_id,
    'subject_organisation_id',v_case.subject_organisation_id,'subject_user_id',v_case.subject_user_id,'resolution_reason',v_case.resolution_reason,
    'created_at',v_case.created_at,'updated_at',v_case.updated_at,'reports',v_reports,'notes',v_notes);
end; $$;
revoke all on function public.admin_case_detail(uuid) from public, anon;
grant execute on function public.admin_case_detail(uuid) to authenticated;

create function public.update_moderation_case(p_case_id uuid,p_status text,p_priority text,p_assigned_to uuid default null,p_resolution text default null)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_case public.moderation_cases%rowtype;
begin
  if not private.can_moderate_content() or p_status not in ('open','under_investigation','awaiting_information','escalated','resolved','dismissed')
    or p_priority not in ('low','medium','high','critical') or char_length(coalesce(p_resolution,''))>2000 then raise exception 'valid moderator case update required' using errcode='42501'; end if;
  if p_assigned_to is not null and (not exists(select 1 from public.user_roles ur where ur.user_id=p_assigned_to and ur.role in ('moderator','administrator'))
      or private.user_has_active_restriction(p_assigned_to,'account_access')) then
    raise exception 'assignment must target an authorised platform reviewer';
  end if;
  select * into v_case from public.moderation_cases where id=p_case_id for update;
  if not found then raise exception 'case is unavailable'; end if;
  update public.moderation_cases set status=p_status,priority=p_priority,assigned_to=p_assigned_to,
    resolution_reason=case when p_status in ('resolved','dismissed') then nullif(btrim(p_resolution),'') else null end,
    resolved_at=case when p_status in ('resolved','dismissed') then statement_timestamp() else null end,updated_at=statement_timestamp()
    where id=p_case_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'moderation.case_updated','moderation_case',p_case_id,jsonb_build_object('from',v_case.status,'to',p_status,'priority',p_priority));
end; $$;
revoke all on function public.update_moderation_case(uuid,text,text,uuid,text) from public, anon;
grant execute on function public.update_moderation_case(uuid,text,text,uuid,text) to authenticated;

create function public.add_moderation_case_note(p_case_id uuid,p_body text)
returns uuid language plpgsql security definer set search_path = ''
as $$ declare v_id uuid;
begin
  if not private.can_moderate_content() or char_length(btrim(coalesce(p_body,''))) not between 1 and 4000
    or not exists(select 1 from public.moderation_cases where id=p_case_id) then raise exception 'case note is invalid or unauthorized' using errcode='42501'; end if;
  insert into public.moderation_case_notes(case_id,author_id,body) values(p_case_id,auth.uid(),btrim(p_body)) returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'moderation.case_note_added','moderation_case',p_case_id,'{}'::jsonb);
  return v_id;
end; $$;
revoke all on function public.add_moderation_case_note(uuid,text) from public, anon;
grant execute on function public.add_moderation_case_note(uuid,text) to authenticated;

-- Preserve the baseline reviewer workflow while preventing a reviewer from
-- approving a submission they authored or a listing for their own organisation.
create or replace function public.moderate_opportunity_submission(p_submission_id uuid,p_approve boolean,p_note text default null)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_submission public.opportunity_submissions%rowtype; v_opportunity public.opportunities%rowtype;
begin
  if not private.can_review() then raise exception 'reviewer role required' using errcode='42501'; end if;
  if p_note is not null and char_length(p_note)>2000 then raise exception 'review note is too long'; end if;
  select * into v_submission from public.opportunity_submissions where id=p_submission_id for update;
  if not found or v_submission.status<>'pending_review' then raise exception 'submission is unavailable for review'; end if;
  select * into v_opportunity from public.opportunities where id=v_submission.opportunity_id for update;
  if not found or v_opportunity.status<>'pending_review' then raise exception 'opportunity is unavailable for review'; end if;
  if v_submission.submitter_id=(select auth.uid()) or v_opportunity.created_by=(select auth.uid())
    or (v_opportunity.organisation_id is not null and exists(select 1 from public.organisation_members m where m.organisation_id=v_opportunity.organisation_id and m.user_id=(select auth.uid()))) then
    raise exception 'reviewers cannot decide on their own submission or organisation listing' using errcode='42501';
  end if;
  update public.opportunities set status=case when p_approve then 'published'::public.opportunity_status else 'rejected'::public.opportunity_status end
    where id=v_opportunity.id and status='pending_review';
  if not found then raise exception 'opportunity is no longer pending'; end if;
  update public.opportunity_submissions set status=case when p_approve then 'published'::public.opportunity_status else 'rejected'::public.opportunity_status end,
    reviewed_by=(select auth.uid()),reviewed_at=statement_timestamp(),moderation_note=nullif(btrim(p_note),'') where id=v_submission.id;
end; $$;
revoke all on function public.moderate_opportunity_submission(uuid,boolean,text) from public,anon;
grant execute on function public.moderate_opportunity_submission(uuid,boolean,text) to authenticated;

create or replace function public.review_opportunity_revision(p_revision_id uuid,p_approve boolean,p_feedback text default null)
returns text language plpgsql security definer set search_path = ''
as $$ declare v_revision public.opportunity_revisions%rowtype; v_op public.opportunities%rowtype; v_user_id uuid;
begin
  if not private.can_review() then raise exception 'reviewer role required' using errcode='42501'; end if;
  if p_feedback is not null and char_length(p_feedback)>2000 then raise exception 'review feedback is too long'; end if;
  select * into v_revision from public.opportunity_revisions where id=p_revision_id for update;
  if not found or v_revision.status<>'pending_review' then raise exception 'revision is no longer pending'; end if;
  if v_revision.proposed_by=(select auth.uid()) or exists(select 1 from public.organisation_members m where m.organisation_id=v_revision.organisation_id and m.user_id=(select auth.uid())) then
    raise exception 'organisation members cannot review their own listing revision' using errcode='42501';
  end if;
  select * into v_op from public.opportunities where id=v_revision.opportunity_id for update;
  if not found or v_op.status<>'published' or v_op.updated_at<>v_revision.base_updated_at then
    update public.opportunity_revisions set status='stale',reviewed_by=(select auth.uid()),reviewed_at=statement_timestamp(),reviewer_feedback='The listing changed while this revision was under review.' where id=v_revision.id;
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values((select auth.uid()),'opportunity.revision_stale','opportunity_revision',v_revision.id,'{}'::jsonb);
    return 'stale';
  end if;
  update public.opportunity_revisions set status=case when p_approve then 'approved' else 'rejected' end,
    reviewed_by=(select auth.uid()),reviewed_at=statement_timestamp(),reviewer_feedback=nullif(btrim(p_feedback),'') where id=v_revision.id;
  if p_approve then
    update public.opportunities set title=v_revision.proposed_content->>'title',description=v_revision.proposed_content->>'description',
      category_id=(v_revision.proposed_content->>'category_id')::uuid,opportunity_type_id=(v_revision.proposed_content->>'opportunity_type_id')::uuid,
      registration_url=v_revision.proposed_content->>'registration_url',official_url=v_revision.proposed_content->>'official_url',source_url=v_revision.proposed_content->>'source_url',
      registration_deadline=(v_revision.proposed_content->>'registration_deadline')::timestamptz,
      registration_opens_at=nullif(v_revision.proposed_content->>'registration_opens_at','')::timestamptz,
      starts_at=nullif(v_revision.proposed_content->>'starts_at','')::timestamptz,ends_at=nullif(v_revision.proposed_content->>'ends_at','')::timestamptz,
      participation_format=(v_revision.proposed_content->>'participation_format')::public.participation_format,
      state=v_revision.proposed_content->>'state',district=v_revision.proposed_content->>'district',city=v_revision.proposed_content->>'city',venue=v_revision.proposed_content->>'venue',
      registration_fee=(v_revision.proposed_content->>'registration_fee')::numeric,currency_code=v_revision.proposed_content->>'currency_code',
      prize_information=v_revision.proposed_content->>'prize_information',participation_mode=(v_revision.proposed_content->>'participation_mode')::public.participation_mode,
      minimum_team_size=nullif(v_revision.proposed_content->>'minimum_team_size','')::smallint,maximum_team_size=nullif(v_revision.proposed_content->>'maximum_team_size','')::smallint,
      host_name=v_revision.proposed_content->>'host_name',host_institution_id=nullif(v_revision.proposed_content->>'host_institution_id','')::uuid
    where id=v_op.id and status='published';
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values((select auth.uid()),case when p_approve then 'opportunity.revision_approved' else 'opportunity.revision_rejected' end,'opportunity_revision',v_revision.id,'{}'::jsonb);
  for v_user_id in select m.user_id from public.organisation_members m where m.organisation_id=v_revision.organisation_id and m.permission in ('owner','admin') loop
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key)
      values(v_user_id,v_revision.opportunity_id,'submission_update',case when p_approve then 'Opportunity revision approved' else 'Opportunity revision declined' end,
        coalesce(nullif(btrim(p_feedback),''),'A proposed opportunity change was reviewed.'),
        'revision-review:'||v_user_id::text||':'||v_revision.id::text||':'||case when p_approve then 'approved' else 'rejected' end)
      on conflict (user_id,opportunity_id,kind) where kind='submission_update' and opportunity_id is not null
      do update set title=excluded.title,body=excluded.body,dedupe_key=excluded.dedupe_key,created_at=statement_timestamp(),read_at=null;
  end loop;
  return case when p_approve then 'approved' else 'rejected' end;
end; $$;
revoke all on function public.review_opportunity_revision(uuid,boolean,text) from public,anon;
grant execute on function public.review_opportunity_revision(uuid,boolean,text) to authenticated;

drop function if exists public.apply_platform_restriction(uuid,uuid,text,text,text,text,timestamp with time zone);
create function public.apply_platform_restriction(p_scope text,p_reason_code text,p_public_reason text,p_user_id uuid default null,p_organisation_id uuid default null,p_internal_reason text default null,p_expires_at timestamptz default null)
returns uuid language plpgsql security definer set search_path = ''
as $$ declare v_id uuid; v_previous jsonb;
begin
  if not private.has_role('administrator') or (p_user_id is null)=(p_organisation_id is null)
    or p_scope not in ('student_access','account_access','organisation_access','organisation_publish')
    or char_length(btrim(coalesce(p_public_reason,''))) not between 8 and 500
    or char_length(coalesce(p_internal_reason,''))>2000
    or (p_expires_at is not null and p_expires_at<=statement_timestamp())
    or p_user_id=auth.uid() then raise exception 'administrator and valid restriction details required' using errcode='42501'; end if;
  if p_user_id is not null and p_scope not in ('student_access','account_access') then raise exception 'restriction scope does not apply to this subject'; end if;
  if p_organisation_id is not null and p_scope not in ('organisation_access','organisation_publish') then raise exception 'restriction scope does not apply to this subject'; end if;
  if p_user_id is not null and private.has_role('administrator') and (select count(*) from public.user_roles where role='administrator')<=1 then raise exception 'cannot restrict the last administrator'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(coalesce(p_user_id::text,p_organisation_id::text),612));
  if p_user_id is not null then select jsonb_build_object('active',true) into v_previous where private.user_has_active_restriction(p_user_id,p_scope);
  else select jsonb_build_object('active',true) into v_previous where private.organisation_has_active_restriction(p_organisation_id,p_scope); end if;
  if v_previous is not null then raise exception 'an active restriction for this scope already exists'; end if;
  insert into public.platform_restrictions(subject_user_id,subject_organisation_id,scope,reason_code,public_reason,internal_reason,created_by,expires_at)
    values(p_user_id,p_organisation_id,p_scope,p_reason_code,btrim(p_public_reason),nullif(btrim(p_internal_reason),''),auth.uid(),p_expires_at) returning id into v_id;
  insert into public.moderation_decisions(actor_id,subject_user_id,subject_organisation_id,target_type,target_id,action,public_reason,internal_reason,previous_state,resulting_state)
    values(auth.uid(),p_user_id,p_organisation_id,case when p_user_id is not null then 'account' else 'organisation' end,
      coalesce(p_user_id,p_organisation_id),'restriction_applied',btrim(p_public_reason),nullif(btrim(p_internal_reason),''),'{}'::jsonb,jsonb_build_object('restriction_id',v_id,'scope',p_scope,'expires_at',p_expires_at));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'trust.restriction_applied',case when p_user_id is not null then 'account' else 'organisation' end,coalesce(p_user_id,p_organisation_id),jsonb_build_object('scope',p_scope,'restriction_id',v_id,'expires_at',p_expires_at));
  if p_user_id is not null then
    insert into public.notifications(user_id,kind,title,body,dedupe_key)
      values(p_user_id,'system','Platform access updated',btrim(p_public_reason),'restriction-applied:'||v_id::text)
      on conflict (dedupe_key) where dedupe_key is not null do nothing;
  else
    insert into public.notifications(user_id,kind,title,body,dedupe_key)
      select m.user_id,'system','Organisation access updated',btrim(p_public_reason),'restriction-applied:'||v_id::text||':'||m.user_id::text
      from public.organisation_members m where m.organisation_id=p_organisation_id and m.permission in ('owner','admin')
      on conflict (dedupe_key) where dedupe_key is not null do nothing;
  end if;
  return v_id;
end; $$;
revoke all on function public.apply_platform_restriction(text,text,text,uuid,uuid,text,timestamptz) from public, anon;
grant execute on function public.apply_platform_restriction(text,text,text,uuid,uuid,text,timestamptz) to authenticated;

create function public.lift_platform_restriction(p_restriction_id uuid,p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$ declare v public.platform_restrictions%rowtype;
begin
  if not private.has_role('administrator') or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then raise exception 'administrator and lift reason required' using errcode='42501'; end if;
  select * into v from public.platform_restrictions where id=p_restriction_id for update;
  if not found or v.lifted_at is not null then raise exception 'restriction is no longer active'; end if;
  update public.platform_restrictions set lifted_by=auth.uid(),lifted_at=statement_timestamp(),lift_reason=btrim(p_reason) where id=v.id;
  insert into public.moderation_decisions(actor_id,subject_user_id,subject_organisation_id,target_type,target_id,action,public_reason,previous_state,resulting_state)
    values(auth.uid(),v.subject_user_id,v.subject_organisation_id,case when v.subject_user_id is not null then 'account' else 'organisation' end,
      coalesce(v.subject_user_id,v.subject_organisation_id),'restriction_lifted',btrim(p_reason),jsonb_build_object('restriction_id',v.id,'scope',v.scope),jsonb_build_object('active',false));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'trust.restriction_lifted',case when v.subject_user_id is not null then 'account' else 'organisation' end,coalesce(v.subject_user_id,v.subject_organisation_id),jsonb_build_object('scope',v.scope,'restriction_id',v.id));
  if v.subject_user_id is not null then insert into public.notifications(user_id,kind,title,body,dedupe_key)
    values(v.subject_user_id,'system','Platform restriction updated','An account restriction was removed.','restriction-lifted:'||v.id::text)
    on conflict (dedupe_key) where dedupe_key is not null do nothing;
  else
    insert into public.notifications(user_id,kind,title,body,dedupe_key)
      select m.user_id,'system','Organisation restriction updated','An organisation restriction was removed.','restriction-lifted:'||v.id::text||':'||m.user_id::text
      from public.organisation_members m where m.organisation_id=v.subject_organisation_id and m.permission in ('owner','admin')
      on conflict (dedupe_key) where dedupe_key is not null do nothing;
  end if;
end; $$;
revoke all on function public.lift_platform_restriction(uuid,text) from public, anon;
grant execute on function public.lift_platform_restriction(uuid,text) to authenticated;

create function public.my_active_restrictions()
returns table(id uuid,scope text,public_reason text,created_at timestamptz,expires_at timestamptz,organisation_id uuid)
language sql stable security definer set search_path = ''
as $$
  select r.id,r.scope,r.public_reason,r.created_at,r.expires_at,null::uuid
    from public.platform_restrictions r where r.subject_user_id=(select auth.uid()) and r.lifted_at is null
      and (r.expires_at is null or r.expires_at>statement_timestamp())
  union all
  select r.id,r.scope,r.public_reason,r.created_at,r.expires_at,r.subject_organisation_id
    from public.platform_restrictions r join public.organisation_members m on m.organisation_id=r.subject_organisation_id
    where m.user_id=(select auth.uid()) and m.permission in ('owner','admin') and r.lifted_at is null
      and (r.expires_at is null or r.expires_at>statement_timestamp());
$$;
revoke all on function public.my_active_restrictions() from public, anon;
grant execute on function public.my_active_restrictions() to authenticated;

drop function if exists public.create_moderation_appeal(uuid,uuid,uuid,text);
create function public.create_moderation_appeal(p_explanation text,p_decision_id uuid default null,p_restriction_id uuid default null,p_organisation_id uuid default null)
returns uuid language plpgsql security definer set search_path = ''
as $$ declare v_id uuid;
begin
  if auth.uid() is null or char_length(btrim(coalesce(p_explanation,''))) not between 20 and 4000
    or num_nonnulls(p_decision_id,p_restriction_id)<>1 then raise exception 'appeal details are invalid'; end if;
  if p_organisation_id is null then
    if p_decision_id is not null then perform 1 from public.moderation_decisions where id=p_decision_id and subject_user_id=auth.uid();
    elsif not exists(select 1 from public.platform_restrictions where id=p_restriction_id and subject_user_id=auth.uid()) then raise exception 'appeal subject is unavailable' using errcode='42501'; end if;
  else
    if not private.is_organisation_member(p_organisation_id,array['owner','admin']::public.organisation_permission[]) then raise exception 'organisation owner permission required' using errcode='42501'; end if;
    if p_decision_id is not null then perform 1 from public.moderation_decisions where id=p_decision_id and subject_organisation_id=p_organisation_id;
    elsif not exists(select 1 from public.platform_restrictions where id=p_restriction_id and subject_organisation_id=p_organisation_id) then raise exception 'appeal subject is unavailable' using errcode='42501'; end if;
  end if;
  if p_decision_id is not null and not found then raise exception 'decision is not appealable' using errcode='42501'; end if;
  insert into public.moderation_appeals(decision_id,restriction_id,applicant_id,subject_organisation_id,explanation)
    values(p_decision_id,p_restriction_id,auth.uid(),p_organisation_id,btrim(p_explanation)) returning id into v_id;
  insert into public.notifications(user_id,kind,title,body,dedupe_key) values(auth.uid(),'system','Appeal submitted','Your request for reconsideration was sent for review.','appeal-submitted:'||v_id::text)
    on conflict (dedupe_key) where dedupe_key is not null do nothing;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'trust.appeal_submitted','moderation_appeal',v_id,'{}'::jsonb);
  return v_id;
end; $$;
revoke all on function public.create_moderation_appeal(text,uuid,uuid,uuid) from public, anon;
grant execute on function public.create_moderation_appeal(text,uuid,uuid,uuid) to authenticated;

create function public.admin_appeals_queue(p_status text default 'all',p_limit integer default 25,p_offset integer default 0)
returns table(appeal_id uuid,decision_id uuid,restriction_id uuid,applicant_id uuid,organisation_id uuid,explanation text,status text,created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$ begin
  if not private.has_role('administrator') then raise exception 'administrator permission required' using errcode='42501'; end if;
  return query select a.id,a.decision_id,a.restriction_id,a.applicant_id,a.subject_organisation_id,a.explanation,a.status,a.created_at
    from public.moderation_appeals a where p_status='all' or a.status=p_status order by a.created_at desc
    limit greatest(1,least(p_limit,100)) offset greatest(0,least(p_offset,10000));
end; $$;
revoke all on function public.admin_appeals_queue(text,integer,integer) from public, anon;
grant execute on function public.admin_appeals_queue(text,integer,integer) to authenticated;

create function public.review_moderation_appeal(p_appeal_id uuid,p_decision text,p_public_response text,p_internal_note text default null)
returns void language plpgsql security definer set search_path = ''
as $$ declare v public.moderation_appeals%rowtype; v_actor uuid:=auth.uid();
begin
  if not private.has_role('administrator') or p_decision not in ('upheld','overturned','closed')
    or char_length(btrim(coalesce(p_public_response,''))) not between 8 and 2000 or char_length(coalesce(p_internal_note,''))>2000 then raise exception 'administrator and valid appeal decision required' using errcode='42501'; end if;
  select * into v from public.moderation_appeals where id=p_appeal_id for update;
  if not found or v.status not in ('submitted','under_review') then raise exception 'appeal is no longer pending'; end if;
  if v.applicant_id=v_actor or exists(select 1 from public.moderation_decisions d where d.id=v.decision_id and d.actor_id=v_actor) then raise exception 'appeal must be reviewed by a different administrator'; end if;
  update public.moderation_appeals set status=p_decision,reviewed_by=v_actor,reviewed_at=statement_timestamp(),public_response=btrim(p_public_response),internal_note=nullif(btrim(p_internal_note),'') where id=v.id;
  insert into public.moderation_decisions(actor_id,subject_user_id,subject_organisation_id,target_type,target_id,action,public_reason,internal_reason,previous_state,resulting_state)
    values(v_actor,v.applicant_id,v.subject_organisation_id,'case',v.id,'appeal_'||p_decision,btrim(p_public_response),nullif(btrim(p_internal_note),''),jsonb_build_object('status',v.status),jsonb_build_object('status',p_decision));
  insert into public.notifications(user_id,kind,title,body,dedupe_key) values(v.applicant_id,'system','Appeal reviewed',btrim(p_public_response),'appeal-reviewed:'||v.id::text)
    on conflict (dedupe_key) where dedupe_key is not null do nothing;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(v_actor,'trust.appeal_reviewed','moderation_appeal',v.id,jsonb_build_object('result',p_decision));
end; $$;
revoke all on function public.review_moderation_appeal(uuid,text,text,text) from public, anon;
grant execute on function public.review_moderation_appeal(uuid,text,text,text) to authenticated;

create function public.admin_organisation_directory(p_search text default '',p_limit integer default 25,p_offset integer default 0)
returns table(organisation_id uuid,name text,organisation_type text,verification_status public.verification_status,authority_status public.verification_status,active_members bigint,published_opportunities bigint,pending_opportunities bigint,open_reports bigint,active_restrictions bigint)
language plpgsql stable security definer set search_path = ''
as $$ begin
  if not private.can_moderate_content() then raise exception 'moderator permission required' using errcode='42501'; end if;
  return query select o.id,o.name,ov.organisation_type,ov.status,ov.status,
    (select count(*) from public.organisation_members m where m.organisation_id=o.id),
    (select count(*) from public.opportunities p where p.organisation_id=o.id and p.status='published'),
    (select count(*) from public.opportunities p where p.organisation_id=o.id and p.status='pending_review'),
    (select count(*) from public.reports r where r.reported_organisation_id=o.id and r.triage_status not in ('resolved','dismissed')),
    (select count(*) from public.platform_restrictions pr where pr.subject_organisation_id=o.id and pr.lifted_at is null and (pr.expires_at is null or pr.expires_at>statement_timestamp()))
    from public.organisations o left join public.organiser_verifications ov on ov.organisation_id=o.id
    where coalesce(p_search,'')='' or o.name ilike '%'||left(p_search,120)||'%'
    order by o.created_at desc limit greatest(1,least(p_limit,100)) offset greatest(0,least(p_offset,10000));
end; $$;
revoke all on function public.admin_organisation_directory(text,integer,integer) from public, anon;
grant execute on function public.admin_organisation_directory(text,integer,integer) to authenticated;

create function public.admin_subject_restrictions(p_user_id uuid default null,p_organisation_id uuid default null)
returns table(id uuid,scope text,reason_code text,public_reason text,internal_reason text,created_by uuid,created_at timestamptz,expires_at timestamptz,lifted_by uuid,lifted_at timestamptz,lift_reason text)
language plpgsql stable security definer set search_path = ''
as $$ begin
  if not private.has_role('administrator') or (p_user_id is null)=(p_organisation_id is null) then raise exception 'administrator and one subject are required' using errcode='42501'; end if;
  return query select r.id,r.scope,r.reason_code,r.public_reason,r.internal_reason,r.created_by,r.created_at,r.expires_at,r.lifted_by,r.lifted_at,r.lift_reason
    from public.platform_restrictions r where (p_user_id is not null and r.subject_user_id=p_user_id)
      or (p_organisation_id is not null and r.subject_organisation_id=p_organisation_id) order by r.created_at desc limit 100;
end; $$;
revoke all on function public.admin_subject_restrictions(uuid,uuid) from public, anon;
grant execute on function public.admin_subject_restrictions(uuid,uuid) to authenticated;

create function public.admin_audit_history(p_entity_type text default '',p_limit integer default 50,p_offset integer default 0)
returns table(id uuid,actor_id uuid,action text,entity_type text,entity_id uuid,metadata jsonb,created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$ begin
  if not private.has_role('administrator') then raise exception 'administrator permission required' using errcode='42501'; end if;
  return query select a.id,a.actor_id,a.action,a.entity_type,a.entity_id,a.metadata,a.created_at from public.audit_logs a
    where p_entity_type='' or a.entity_type=p_entity_type order by a.created_at desc
    limit greatest(1,least(p_limit,100)) offset greatest(0,least(p_offset,10000));
end; $$;
revoke all on function public.admin_audit_history(text,integer,integer) from public, anon;
grant execute on function public.admin_audit_history(text,integer,integer) to authenticated;

create function public.opportunity_duplicate_candidates(p_opportunity_id uuid,p_limit integer default 8)
returns table(candidate_id uuid,title text,organisation_name text,registration_url text,source_url text,starts_at timestamptz,similarity_score real,match_reason text)
language plpgsql stable security definer set search_path = ''
as $$ declare v_title text; v_url text; v_source text; v_org uuid;
begin
  if not private.can_moderate_content() then raise exception 'moderator permission required' using errcode='42501'; end if;
  select o.title,o.registration_url,o.source_url,o.organisation_id into v_title,v_url,v_source,v_org from public.opportunities o where o.id=p_opportunity_id;
  if not found then raise exception 'opportunity is unavailable'; end if;
  return query select o.id,o.title,coalesce(org.name,o.host_name),o.registration_url,o.source_url,o.starts_at,
    extensions.similarity(lower(o.title),lower(v_title)),
    case when o.registration_url=v_url then 'Exact registration URL'
         when v_source is not null and o.source_url=v_source then 'Exact official source URL'
         when o.organisation_id=v_org and extensions.similarity(lower(o.title),lower(v_title))>=0.48 then 'Similar title from same organisation'
         else 'Similar opportunity title' end
    from public.opportunities o left join public.organisations org on org.id=o.organisation_id
    where o.id<>p_opportunity_id and o.status in ('pending_review','published','rejected') and o.moderation_state<>'withdrawn'
      and (o.registration_url=v_url or (v_source is not null and o.source_url=v_source) or extensions.similarity(lower(o.title),lower(v_title))>=0.48)
    order by (o.registration_url=v_url) desc,(v_source is not null and o.source_url=v_source) desc,extensions.similarity(lower(o.title),lower(v_title)) desc,o.created_at desc
    limit greatest(1,least(p_limit,20));
end; $$;
revoke all on function public.opportunity_duplicate_candidates(uuid,integer) from public, anon;
grant execute on function public.opportunity_duplicate_candidates(uuid,integer) to authenticated;

create function public.opportunity_risk_indicators(p_opportunity_id uuid)
returns text[] language plpgsql stable security definer set search_path = ''
as $$ declare v public.opportunities%rowtype; v_items text[]:=array[]::text[];
begin
  if not private.can_moderate_content() then raise exception 'moderator permission required' using errcode='42501'; end if;
  select * into v from public.opportunities where id=p_opportunity_id;
  if not found then raise exception 'opportunity is unavailable'; end if;
  if not private.is_safe_external_https_url(v.registration_url) then v_items:=array_append(v_items,'Registration URL failed the HTTPS and credential-free URL check.'); end if;
  if v.source_url is null then v_items:=array_append(v_items,'No official source URL is present.'); end if;
  if v.starts_at is not null and v.ends_at is not null and v.ends_at<=v.starts_at then v_items:=array_append(v_items,'Event end time is not after the start time.'); end if;
  if v.ends_at is not null and v.registration_deadline>v.ends_at then v_items:=array_append(v_items,'Registration deadline is after the event ends.'); end if;
  if v.registration_opens_at is not null and v.registration_opens_at>=v.registration_deadline then v_items:=array_append(v_items,'Registration opening time is not before the deadline.'); end if;
  if v.organisation_id is not null and not private.is_verified_organisation(v.organisation_id) then v_items:=array_append(v_items,'The organisation is not currently approved or has a publishing restriction.'); end if;
  return v_items;
end; $$;
revoke all on function public.opportunity_risk_indicators(uuid) from public, anon;
grant execute on function public.opportunity_risk_indicators(uuid) to authenticated;

create function public.set_opportunity_moderation_state(p_opportunity_id uuid,p_state text,p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$ declare v public.opportunities%rowtype;
begin
  if not private.can_moderate_content() or p_state not in ('suspended','withdrawn','normal') or char_length(btrim(coalesce(p_reason,''))) not between 8 and 1000 then
    raise exception 'moderator and valid moderation action required' using errcode='42501'; end if;
  select * into v from public.opportunities where id=p_opportunity_id for update;
  if not found then raise exception 'opportunity is unavailable'; end if;
  if v.created_by=(select auth.uid()) or (v.organisation_id is not null and exists(select 1 from public.organisation_members m where m.organisation_id=v.organisation_id and m.user_id=(select auth.uid()))) then
    raise exception 'reviewers cannot apply moderation decisions to their own listing' using errcode='42501';
  end if;
  if p_state='normal' and (v.moderation_state<>'suspended' or v.status<>'published'
      or (v.organisation_id is not null and not private.is_verified_organisation(v.organisation_id))) then
    raise exception 'only a currently approved suspended listing can be restored'; end if;
  if p_state='suspended' and v.status<>'published' then raise exception 'only a published opportunity can be suspended'; end if;
  if v.moderation_state=p_state then raise exception 'listing already has this moderation state'; end if;
  update public.opportunities set moderation_state=p_state,moderation_state_changed_at=statement_timestamp(),moderation_state_changed_by=auth.uid() where id=v.id;
  insert into public.moderation_decisions(actor_id,subject_organisation_id,opportunity_id,target_type,target_id,action,public_reason,previous_state,resulting_state)
    values(auth.uid(),v.organisation_id,v.id,'opportunity',v.id,'opportunity_'||p_state,btrim(p_reason),jsonb_build_object('moderation_state',v.moderation_state),jsonb_build_object('moderation_state',p_state));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'opportunity.moderation_state_changed','opportunity',v.id,jsonb_build_object('from',v.moderation_state,'to',p_state));
  if v.organisation_id is not null then
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key)
      select m.user_id,v.id,'submission_update',case p_state when 'normal' then 'Opportunity restored' when 'suspended' then 'Opportunity temporarily unavailable' else 'Opportunity withdrawn' end,
        btrim(p_reason),'opportunity-moderation:'||m.user_id::text||':'||v.id::text||':'||p_state||':'||statement_timestamp()::date::text
      from public.organisation_members m where m.organisation_id=v.organisation_id and m.permission in ('owner','admin')
      on conflict (user_id,opportunity_id,kind) where kind='submission_update' and opportunity_id is not null
      do update set title=excluded.title,body=excluded.body,dedupe_key=excluded.dedupe_key,created_at=statement_timestamp(),read_at=null;
  else
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key)
      values(v.created_by,v.id,'submission_update',case p_state when 'normal' then 'Opportunity restored' when 'suspended' then 'Opportunity temporarily unavailable' else 'Opportunity withdrawn' end,
        btrim(p_reason),'opportunity-moderation:'||v.created_by::text||':'||v.id::text||':'||p_state||':'||statement_timestamp()::date::text)
      on conflict (user_id,opportunity_id,kind) where kind='submission_update' and opportunity_id is not null
      do update set title=excluded.title,body=excluded.body,dedupe_key=excluded.dedupe_key,created_at=statement_timestamp(),read_at=null;
  end if;
end; $$;
revoke all on function public.set_opportunity_moderation_state(uuid,text,text) from public, anon;
grant execute on function public.set_opportunity_moderation_state(uuid,text,text) to authenticated;

comment on table public.platform_restrictions is 'Reversible platform enforcement records, separate from verification and organisation membership; expiry is checked at query time.';
comment on table public.moderation_cases is 'Restricted moderator investigation records; no identity-document paths are stored here.';
comment on table public.moderation_decisions is 'Append-only decision history; database owner access remains a trust boundary and this is not cryptographically immutable.';
comment on column public.opportunities.moderation_state is 'Separate from event lifecycle status; suspended and withdrawn listings are excluded from discovery and registration.';

create function private.record_submission_moderation_decision()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  if old.status is distinct from new.status and new.status in ('published','rejected') then
    insert into public.moderation_decisions(actor_id,subject_user_id,opportunity_id,target_type,target_id,action,public_reason,previous_state,resulting_state)
      values(new.reviewed_by,new.submitter_id,new.opportunity_id,'submission',new.id,
        case when new.status='published' then 'submission_approved' else 'submission_rejected' end,
        new.moderation_note,jsonb_build_object('status',old.status),jsonb_build_object('status',new.status));
    insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key)
      values(new.submitter_id,new.opportunity_id,'submission_update',case when new.status='published' then 'Opportunity submission approved' else 'Opportunity submission reviewed' end,
        coalesce(nullif(btrim(new.moderation_note),''),case when new.status='published' then 'Your submitted opportunity was approved.' else 'Your submitted opportunity was not approved.' end),
        'submission-review:'||new.id::text||':'||new.status::text)
      on conflict (user_id,opportunity_id,kind) where kind='submission_update' and opportunity_id is not null
      do update set title=excluded.title,body=excluded.body,dedupe_key=excluded.dedupe_key,created_at=statement_timestamp(),read_at=null;
  end if;
  return new;
end; $$;
revoke all on function private.record_submission_moderation_decision() from public, anon, authenticated;
create trigger record_submission_moderation_decision after update of status on public.opportunity_submissions
  for each row execute function private.record_submission_moderation_decision();

create function private.record_revision_moderation_decision()
returns trigger language plpgsql security definer set search_path = ''
as $$ declare v_user_id uuid;
begin
  if old.status is distinct from new.status and new.status in ('approved','rejected','stale') then
    insert into public.moderation_decisions(actor_id,subject_organisation_id,opportunity_id,target_type,target_id,action,public_reason,previous_state,resulting_state)
      values(new.reviewed_by,new.organisation_id,new.opportunity_id,'revision',new.id,'revision_'||new.status,
        new.reviewer_feedback,jsonb_build_object('status',old.status,'base_updated_at',new.base_updated_at),jsonb_build_object('status',new.status));
    for v_user_id in select m.user_id from public.organisation_members m where m.organisation_id=new.organisation_id and m.permission in ('owner','admin') loop
      insert into public.notifications(user_id,opportunity_id,kind,title,body,dedupe_key)
        values(v_user_id,new.opportunity_id,'submission_update','Opportunity revision reviewed',
          coalesce(nullif(btrim(new.reviewer_feedback),''),'A proposed opportunity change was reviewed.'),
          'revision-review:'||v_user_id::text||':'||new.id::text||':'||new.status)
        on conflict (user_id,opportunity_id,kind) where kind='submission_update' and opportunity_id is not null
        do update set title=excluded.title,body=excluded.body,dedupe_key=excluded.dedupe_key,created_at=statement_timestamp(),read_at=null;
    end loop;
  end if;
  return new;
end; $$;
revoke all on function private.record_revision_moderation_decision() from public, anon, authenticated;
create trigger record_revision_moderation_decision after update of status on public.opportunity_revisions
  for each row execute function private.record_revision_moderation_decision();

-- Phase 9D.3: private attribution and Campus Impact Score. Both gates are off by default.
alter table private.campus_ambassador_feature_flags add column growth_enabled boolean not null default false, add column impact_awards_enabled boolean not null default false;

create table private.campus_ambassador_tracking_links(
 id uuid primary key default gen_random_uuid(), public_code text not null unique default encode(extensions.gen_random_bytes(18),'hex') check(public_code ~ '^[a-f0-9]{36}$'),
 membership_id uuid not null references private.campus_ambassador_memberships(id) on delete restrict,
 programme_id uuid not null references private.campus_ambassador_programmes(id) on delete restrict,
 cohort_id uuid not null references private.campus_ambassador_cohorts(id) on delete restrict,
 college_id uuid not null references public.colleges(id) on delete restrict,
 campaign_id uuid references private.campus_ambassador_campaigns(id) on delete restrict,
 referral_code_id uuid not null references public.student_referral_codes(id) on delete restrict,
 link_kind text not null check(link_kind in('personal_referral','campaign','opportunity_awareness','campus_awareness')),
 approved_channel text not null check(approved_channel in('campus','instagram','linkedin','reels','clubs','sessions','other')),
 destination_path text not null check(destination_path in('/signup/student','/explore') or destination_path ~ '^/opportunities/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
 status text not null default 'active' check(status in('active','revoked')), created_by uuid not null references auth.users(id) on delete restrict,
 total_visits bigint not null default 0 check(total_visits>=0), window_minute timestamptz, window_visits integer not null default 0 check(window_visits between 0 and 120),
 created_at timestamptz not null default statement_timestamp(), expires_at timestamptz not null, revoked_at timestamptz, revoked_by uuid references auth.users(id) on delete set null,
 check(expires_at>created_at),check((status='revoked')=(revoked_at is not null)),check((status='revoked')=(revoked_by is not null)),check((link_kind='campaign')=(campaign_id is not null))
);
create index campus_ambassador_tracking_links_owner_idx on private.campus_ambassador_tracking_links(membership_id,created_at desc,id);
create index campus_ambassador_tracking_links_campaign_idx on private.campus_ambassador_tracking_links(campaign_id,created_at desc,id) where campaign_id is not null;
create table private.campus_ambassador_tracking_daily(
 link_id uuid not null references private.campus_ambassador_tracking_links(id) on delete restrict, event_day date not null, visits bigint not null default 0 check(visits>=0),
 primary key(link_id,event_day)
);
create index campus_ambassador_tracking_daily_day_idx on private.campus_ambassador_tracking_daily(event_day,link_id);
create table private.campus_ambassador_referral_attributions(
 id uuid primary key default gen_random_uuid(), referral_id uuid not null unique references public.student_referrals(id) on delete restrict,
 link_id uuid not null references private.campus_ambassador_tracking_links(id) on delete restrict,
 membership_id uuid not null references private.campus_ambassador_memberships(id) on delete restrict,
 programme_id uuid not null references private.campus_ambassador_programmes(id) on delete restrict,
 cohort_id uuid not null references private.campus_ambassador_cohorts(id) on delete restrict,
 campaign_id uuid references private.campus_ambassador_campaigns(id) on delete restrict,
 attributed_at timestamptz not null default statement_timestamp()
);
create index campus_ambassador_referrals_member_idx on private.campus_ambassador_referral_attributions(membership_id,attributed_at desc);
create index campus_ambassador_referrals_campaign_idx on private.campus_ambassador_referral_attributions(campaign_id,attributed_at desc) where campaign_id is not null;

create table private.campus_ambassador_impact_policies(
 id uuid primary key default gen_random_uuid(), version integer not null unique check(version>0),
 training_score integer not null check(training_score between 0 and 1000), referral_score integer not null check(referral_score between 0 and 1000),
 promotion_score integer not null check(promotion_score between 0 and 1000), content_score integer not null check(content_score between 0 and 1000),
 feedback_score integer not null check(feedback_score between 0 and 1000), collaboration_score integer not null check(collaboration_score between 0 and 1000),
 session_score integer not null check(session_score between 0 and 1000), effective_at timestamptz not null, created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default statement_timestamp()
);
insert into private.campus_ambassador_impact_policies(version,training_score,referral_score,promotion_score,content_score,feedback_score,collaboration_score,session_score,effective_at)
values(1,20,10,15,20,10,50,75,statement_timestamp()) on conflict(version) do nothing;
create table private.campus_ambassador_impact_ledger(
 id uuid primary key default gen_random_uuid(), membership_id uuid not null references private.campus_ambassador_memberships(id) on delete restrict,
 programme_id uuid not null references private.campus_ambassador_programmes(id) on delete restrict, cohort_id uuid not null references private.campus_ambassador_cohorts(id) on delete restrict,
 policy_id uuid not null references private.campus_ambassador_impact_policies(id) on delete restrict,
 contribution_type text not null check(contribution_type in('training','referral','promotion','original_content','feedback','club_collaboration','awareness_session')),
 source_id uuid not null, entry_type text not null check(entry_type in('award','reversal')), points_delta integer not null,
 idempotency_key text not null unique, reverses_entry_id uuid unique references private.campus_ambassador_impact_ledger(id) on delete restrict,
 actor_user_id uuid references auth.users(id) on delete set null, reason text check(reason is null or char_length(btrim(reason)) between 8 and 1000), created_at timestamptz not null default statement_timestamp(),
 check((entry_type='award' and points_delta>0 and reverses_entry_id is null and actor_user_id is null and reason is null) or (entry_type='reversal' and points_delta<0 and reverses_entry_id is not null and actor_user_id is not null and reason is not null))
);
create unique index campus_ambassador_impact_award_once_idx on private.campus_ambassador_impact_ledger(membership_id,contribution_type,source_id) where entry_type='award';
create index campus_ambassador_impact_member_history_idx on private.campus_ambassador_impact_ledger(membership_id,created_at desc,id desc);

alter table private.campus_ambassador_tracking_links enable row level security;
alter table private.campus_ambassador_tracking_daily enable row level security;
alter table private.campus_ambassador_referral_attributions enable row level security;
alter table private.campus_ambassador_impact_policies enable row level security;
alter table private.campus_ambassador_impact_ledger enable row level security;
revoke all on private.campus_ambassador_tracking_links,private.campus_ambassador_tracking_daily,private.campus_ambassador_referral_attributions,private.campus_ambassador_impact_policies,private.campus_ambassador_impact_ledger from public,anon,authenticated,service_role;
comment on table private.campus_ambassador_tracking_daily is 'One aggregate daily counter per link. No visit-level row, IP, user agent, account, device or visitor identifier is stored.';
comment on table private.campus_ambassador_referral_attributions is 'Campaign association for the existing single-level Phase 7.1 student_referrals row.';
comment on table private.campus_ambassador_impact_ledger is 'Append-oriented non-monetary contribution score. Reversals are compensating entries.';

create or replace function public.create_campus_ambassador_tracking_link(p_membership_id uuid,p_link_kind text,p_campaign_id uuid,p_channel text,p_destination_path text,p_expires_at timestamptz)
returns table(public_code text,referral_code text,expires_at timestamptz) language plpgsql volatile security definer set search_path=''
as $$
declare v_user uuid:=(select auth.uid()); v_member private.campus_ambassador_memberships%rowtype; v_programme uuid; v_ref text; v_code_id uuid; v_code text; v_id uuid; v_try integer:=0;
begin
 if v_user is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(v_user) then raise exception 'eligible student required' using errcode='42501'; end if;
 if not coalesce((select f.growth_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) or not private.campus_ambassador_campaigns_enabled() then raise exception 'growth links disabled' using errcode='55000'; end if;
 if p_link_kind is null or p_link_kind not in('personal_referral','campaign','opportunity_awareness','campus_awareness')
   or p_channel is null or p_channel not in('campus','instagram','linkedin','reels','clubs','sessions','other')
   or p_destination_path is null or not(p_destination_path in('/signup/student','/explore') or p_destination_path ~ '^/opportunities/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
   or p_expires_at is null or (p_link_kind='campaign')<>(p_campaign_id is not null)
   or p_expires_at<=statement_timestamp()+interval '1 hour' or p_expires_at>statement_timestamp()+interval '90 days' then raise exception 'invalid tracking link details' using errcode='22023'; end if;
 select * into v_member from private.campus_ambassador_memberships m where m.id=p_membership_id and m.applicant_user_id=v_user for share;
 if not found or not private.is_active_campus_ambassador(v_user,v_member.cohort_id) then raise exception 'active ambassador membership required' using errcode='42501'; end if;
 select c.programme_id into v_programme from private.campus_ambassador_cohorts c where c.id=v_member.cohort_id;
 if p_campaign_id is not null and not exists(select 1 from private.campus_ambassador_campaigns c join private.campus_ambassador_campaign_campuses cc on cc.campaign_id=c.id where c.id=p_campaign_id and c.programme_id=v_programme and c.cohort_id=v_member.cohort_id and c.status='active' and c.starts_at<=statement_timestamp() and c.ends_at>statement_timestamp() and cc.college_id=v_member.college_id and p_channel=any(c.approved_channels)) then raise exception 'campaign is not active for this campus' using errcode='42501'; end if;
 v_ref:=public.my_referral_code(); select c.id into v_code_id from public.student_referral_codes c where c.code=v_ref and c.owner_user_id=v_user and c.status='active';
 if v_code_id is null then raise exception 'active referral code required' using errcode='55000'; end if;
 loop v_try:=v_try+1; if v_try>5 then raise exception 'tracking link creation failed' using errcode='55000'; end if; v_code:=encode(extensions.gen_random_bytes(18),'hex');
  begin insert into private.campus_ambassador_tracking_links(public_code,membership_id,programme_id,cohort_id,college_id,campaign_id,referral_code_id,link_kind,approved_channel,destination_path,created_by,expires_at)
   values(v_code,v_member.id,v_programme,v_member.cohort_id,v_member.college_id,p_campaign_id,v_code_id,p_link_kind,p_channel,p_destination_path,v_user,p_expires_at) returning id into v_id; exit; exception when unique_violation then null; end;
 end loop;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(v_user,'campus_ambassador.tracking_link_created','campus_ambassador_tracking_link',v_id,jsonb_build_object('kind',p_link_kind,'channel',p_channel,'campaign_id',p_campaign_id));
 return query select v_code,v_ref,p_expires_at;
end; $$;
revoke all on function public.create_campus_ambassador_tracking_link(uuid,text,uuid,text,text,timestamptz) from public,anon;
grant execute on function public.create_campus_ambassador_tracking_link(uuid,text,uuid,text,text,timestamptz) to authenticated;

create or replace function public.resolve_campus_ambassador_tracking_link(p_code text)
returns table(referral_code text,tracking_code text,destination_path text) language plpgsql volatile security definer set search_path=''
as $$
declare l private.campus_ambassador_tracking_links%rowtype; m private.campus_ambassador_memberships%rowtype; v_ref text; v_minute timestamptz:=date_trunc('minute',statement_timestamp()); v_day date:=(statement_timestamp() at time zone 'UTC')::date;
begin
 if p_code is null or p_code !~ '^[a-f0-9]{36}$' or not coalesce((select f.growth_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) or not private.campus_ambassador_campaigns_enabled() then return; end if;
 select * into l from private.campus_ambassador_tracking_links x where x.public_code=p_code and x.status='active' and x.expires_at>statement_timestamp() for update;
 if not found then return; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=l.membership_id and x.status='active' and x.training_review_status='approved' for share;
 if not found or not private.is_active_campus_ambassador(m.applicant_user_id,m.cohort_id) then return; end if;
 if l.campaign_id is not null and not exists(select 1 from private.campus_ambassador_campaigns c where c.id=l.campaign_id and c.status='active' and c.starts_at<=statement_timestamp() and c.ends_at>statement_timestamp()) then return; end if;
 if l.window_minute=v_minute and l.window_visits>=120 then return; end if;
 select c.code into v_ref from public.student_referral_codes c where c.id=l.referral_code_id and c.status='active' and c.owner_user_id=(select m.applicant_user_id from private.campus_ambassador_memberships m where m.id=l.membership_id);
 if v_ref is null then return; end if;
 update private.campus_ambassador_tracking_links set total_visits=total_visits+1,window_minute=v_minute,
   window_visits=case when window_minute=v_minute then window_visits+1 else 1 end where id=l.id;
 insert into private.campus_ambassador_tracking_daily(link_id,event_day,visits) values(l.id,v_day,1)
   on conflict(link_id,event_day) do update set visits=private.campus_ambassador_tracking_daily.visits+1;
 return query select v_ref,l.public_code,l.destination_path;
end; $$;
revoke all on function public.resolve_campus_ambassador_tracking_link(text) from public;
grant execute on function public.resolve_campus_ambassador_tracking_link(text) to anon,authenticated;

create or replace function private.attach_campus_ambassador_attribution(p_user uuid,p_code text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$
declare l private.campus_ambassador_tracking_links%rowtype; m private.campus_ambassador_memberships%rowtype; r public.student_referrals%rowtype;
begin
 if p_user is null or p_code is null or p_code !~ '^[a-f0-9]{36}$' then return false; end if;
 select * into l from private.campus_ambassador_tracking_links x where x.public_code=p_code and x.status='active' and x.expires_at>statement_timestamp() for share;
 if not found or not coalesce((select f.growth_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) or not private.campus_ambassador_campaigns_enabled() then return false; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=l.membership_id and x.applicant_user_id<>p_user and x.status='active' and x.training_review_status='approved' for share;
 if not found or not private.is_active_campus_ambassador(m.applicant_user_id,m.cohort_id) then return false; end if;
 if l.campaign_id is not null and not exists(select 1 from private.campus_ambassador_campaigns c where c.id=l.campaign_id and c.status='active' and c.starts_at<=statement_timestamp() and c.ends_at>statement_timestamp()) then return false; end if;
 select * into r from public.student_referrals x where x.referred_user_id=p_user and x.code_id=l.referral_code_id;
 if not found then return false; end if;
 insert into private.campus_ambassador_referral_attributions(referral_id,link_id,membership_id,programme_id,cohort_id,campaign_id) values(r.id,l.id,l.membership_id,l.programme_id,l.cohort_id,l.campaign_id) on conflict(referral_id) do nothing;
 return found;
end; $$;
revoke all on function private.attach_campus_ambassador_attribution(uuid,text) from public,anon,authenticated,service_role;
create or replace function private.referral_auth_signup_trigger() returns trigger language plpgsql volatile security definer set search_path=''
as $$ begin perform private.attribute_new_referral(new.id,new.raw_user_meta_data->>'zevunio_referral_code'); perform private.attach_campus_ambassador_attribution(new.id,new.raw_user_meta_data->>'zevunio_ambassador_tracking_code'); return new; end; $$;
revoke all on function private.referral_auth_signup_trigger() from public,anon,authenticated,service_role;

create or replace function private.award_campus_ambassador_impact(p_membership uuid,p_type text,p_source uuid)
returns boolean language plpgsql volatile security definer set search_path=''
as $$
declare m private.campus_ambassador_memberships%rowtype; p private.campus_ambassador_impact_policies%rowtype; v_programme uuid; n integer; i uuid;
begin
 if not coalesce((select f.impact_awards_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then return false; end if;
 select * into m from private.campus_ambassador_memberships x where x.id=p_membership for update;
 if not found or m.status<>'active' or m.training_review_status<>'approved' then return false; end if;
 select c.programme_id into v_programme from private.campus_ambassador_cohorts c where c.id=m.cohort_id;
 select * into p from private.campus_ambassador_impact_policies x where x.effective_at<=statement_timestamp() order by x.effective_at desc,x.version desc limit 1;
 if not found then return false; end if;
 n:=case p_type when 'training' then p.training_score when 'referral' then p.referral_score when 'promotion' then p.promotion_score when 'original_content' then p.content_score when 'feedback' then p.feedback_score when 'club_collaboration' then p.collaboration_score when 'awareness_session' then p.session_score else 0 end;
 if n<=0 then return false; end if;
 insert into private.campus_ambassador_impact_ledger(membership_id,programme_id,cohort_id,policy_id,contribution_type,source_id,entry_type,points_delta,idempotency_key)
 values(m.id,v_programme,m.cohort_id,p.id,p_type,p_source,'award',n,'campus-impact:'||m.id::text||':'||p_type||':'||p_source::text) on conflict do nothing returning id into i;
 if i is null then return false; end if;
 insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key) select m.applicant_user_id,'system','Campus contribution recognised','An approved contribution was added to your Campus Impact Score.','campus-impact:'||i::text,'/ambassadors/impact','campus-impact:'||i::text where private.campus_ambassador_notifications_enabled(m.applicant_user_id) on conflict(source_event_key) where source_event_key is not null do nothing;
 return true;
end; $$;
revoke all on function private.award_campus_ambassador_impact(uuid,text,uuid) from public,anon,authenticated,service_role;
create or replace function private.reconcile_campus_ambassador_impact(p_membership uuid) returns integer language plpgsql volatile security definer set search_path=''
as $$
declare m private.campus_ambassador_memberships%rowtype; x record; n integer:=0;
begin
 if not coalesce((select f.impact_awards_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then return 0; end if;
 select * into m from private.campus_ambassador_memberships a where a.id=p_membership and a.status='active' and a.training_review_status='approved' for update;
 if not found then return 0; end if;
 if m.training_completed_at is not null and private.award_campus_ambassador_impact(m.id,'training',m.id) then n:=n+1; end if;
 for x in select s.id source_id,case t.category when 'campus_promotion' then 'promotion' when 'poster_distribution' then 'promotion' when 'opportunity_promotion' then 'promotion' when 'instagram_content' then 'original_content' when 'linkedin_content' then 'original_content' when 'promotional_reels' then 'original_content' when 'student_feedback' then 'feedback' when 'campus_partnership' then 'club_collaboration' when 'club_outreach' then 'club_collaboration' when 'awareness_session' then 'awareness_session' else null end kind from private.campus_ambassador_task_assignments a join private.campus_ambassador_tasks t on t.id=a.task_id join private.campus_ambassador_task_submissions s on s.assignment_id=a.id where a.membership_id=m.id and a.status='approved' and s.status='approved'
 loop if x.kind is not null and private.award_campus_ambassador_impact(m.id,x.kind,x.source_id) then n:=n+1; end if; end loop;
 for x in select a.referral_id source_id from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id where a.membership_id=m.id and r.status='qualified'
 loop if private.award_campus_ambassador_impact(m.id,'referral',x.source_id) then n:=n+1; end if; end loop;
 return n;
end; $$;
revoke all on function private.reconcile_campus_ambassador_impact(uuid) from public,anon,authenticated,service_role;
create or replace function public.reconcile_my_campus_ambassador_impact(p_membership uuid) returns integer language plpgsql volatile security definer set search_path=''
as $$ begin if auth.uid() is null or not exists(select 1 from private.campus_ambassador_memberships m where m.id=p_membership and m.applicant_user_id=auth.uid() and private.is_active_campus_ambassador(auth.uid(),m.cohort_id)) then raise exception 'active ambassador membership required' using errcode='42501'; end if; return private.reconcile_campus_ambassador_impact(p_membership); end; $$;
revoke all on function public.reconcile_my_campus_ambassador_impact(uuid) from public,anon; grant execute on function public.reconcile_my_campus_ambassador_impact(uuid) to authenticated;

create or replace function public.my_campus_ambassador_growth(p_membership uuid,p_since date default null,p_until date default null,p_campaign_id uuid default null,p_referral_status text default null)
returns jsonb language plpgsql volatile security definer set search_path=''
as $$
declare u uuid:=(select auth.uid()); m private.campus_ambassador_memberships%rowtype; a bigint; q bigint; pend bigint; rev bigint; visits bigint; score bigint; zp bigint; confirmed bigint; verified bigint; contributions bigint; v_from timestamptz; v_to timestamptz; v_from_day date; v_to_day date;
begin
 if u is null or not private.has_role('student') then raise exception 'student access required' using errcode='42501'; end if;
 if p_since is not null and p_until is not null and (p_since>p_until or p_until-p_since>365) then raise exception 'growth date range must be ordered and no longer than 366 days' using errcode='22023'; end if;
 if p_referral_status is not null and p_referral_status not in('pending','qualified','rejected','reversed') then raise exception 'invalid referral status filter' using errcode='22023'; end if;
 v_from_day:=coalesce(p_since,(statement_timestamp() at time zone 'UTC')::date-90);
 v_to_day:=coalesce(p_until,(statement_timestamp() at time zone 'UTC')::date);
 if v_from_day>v_to_day or v_to_day-v_from_day>365 then raise exception 'growth date range must be ordered and no longer than 366 days' using errcode='22023'; end if;
 v_from:=v_from_day::timestamp at time zone 'UTC';
 v_to:=(v_to_day+1)::timestamp at time zone 'UTC';
 select * into m from private.campus_ambassador_memberships x where x.id=p_membership and x.applicant_user_id=u for share;
 if not found or not private.is_active_campus_ambassador(u,m.cohort_id) then raise exception 'active ambassador membership required' using errcode='42501'; end if;
 if not coalesce((select f.growth_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then return jsonb_build_object('enabled',false,'message','Growth analytics are disabled pending owner approval.'); end if;
 select coalesce(sum(d.visits),0) into visits from private.campus_ambassador_tracking_daily d join private.campus_ambassador_tracking_links l on l.id=d.link_id where l.membership_id=m.id and (p_campaign_id is null or l.campaign_id=p_campaign_id) and d.event_day between v_from_day and v_to_day;
 select count(*),count(*) filter(where u2.email_confirmed_at is not null),count(*) filter(where exists(select 1 from public.student_verifications v where v.user_id=r.referred_user_id and v.status='approved' and v.expires_at>statement_timestamp())),count(*) filter(where r.status='qualified'),count(*) filter(where r.status='pending'),count(*) filter(where r.status='reversed') into a,confirmed,verified,q,pend,rev from private.campus_ambassador_referral_attributions x join public.student_referrals r on r.id=x.referral_id join auth.users u2 on u2.id=r.referred_user_id where x.membership_id=m.id and (p_campaign_id is null or x.campaign_id=p_campaign_id) and (p_referral_status is null or r.status=p_referral_status) and x.attributed_at>=v_from and x.attributed_at<v_to;
 select coalesce(sum(points_delta),0) into score from private.campus_ambassador_impact_ledger where membership_id=m.id;
 select count(*) into contributions from private.campus_ambassador_impact_ledger l
   where l.membership_id=m.id and l.entry_type='award' and l.contribution_type<>'referral'
     and not exists(select 1 from private.campus_ambassador_impact_ledger reversal where reversal.reverses_entry_id=l.id);
 select coalesce(sum(points_delta),0) into zp from public.z_points_ledger where student_user_id=u;
 return jsonb_build_object('enabled',true,'visits',visits,'attributed_signups',a,'email_confirmed',confirmed,'verified_students',verified,'qualified_referrals',q,'pending_referrals',pend,'reversed_referrals',rev,'approved_contributions',contributions,'impact_score',score,'z_points_balance',zp,
   'campaigns',coalesce((select jsonb_agg(jsonb_build_object('campaign_id',c.id,'title',c.title,'visits',(select coalesce(sum(d.visits),0)::bigint from private.campus_ambassador_tracking_daily d join private.campus_ambassador_tracking_links l on l.id=d.link_id where l.membership_id=m.id and l.campaign_id=c.id and d.event_day between v_from_day and v_to_day),'attributed_signups',(select count(*)::bigint from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id where a.membership_id=m.id and a.campaign_id=c.id and a.attributed_at>=v_from and a.attributed_at<v_to and (p_referral_status is null or r.status=p_referral_status)),'qualified_referrals',(select count(*)::bigint from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id where a.membership_id=m.id and a.campaign_id=c.id and a.attributed_at>=v_from and a.attributed_at<v_to and r.status='qualified' and (p_referral_status is null or r.status=p_referral_status)),'conversion_rate',case when (select coalesce(sum(d.visits),0) from private.campus_ambassador_tracking_daily d join private.campus_ambassador_tracking_links l on l.id=d.link_id where l.membership_id=m.id and l.campaign_id=c.id and d.event_day between v_from_day and v_to_day)=0 then 0 else round((select count(*)::numeric*100 from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id where a.membership_id=m.id and a.campaign_id=c.id and a.attributed_at>=v_from and a.attributed_at<v_to and (p_referral_status is null or r.status=p_referral_status))/(select sum(d.visits) from private.campus_ambassador_tracking_daily d join private.campus_ambassador_tracking_links l on l.id=d.link_id where l.membership_id=m.id and l.campaign_id=c.id and d.event_day between v_from_day and v_to_day),1) end) order by c.title,c.id) from private.campus_ambassador_campaigns c where exists(select 1 from private.campus_ambassador_tracking_links l where l.membership_id=m.id and l.campaign_id=c.id) and (p_campaign_id is null or c.id=p_campaign_id)),'[]'::jsonb),
   'recent_contributions',coalesce((select jsonb_agg(jsonb_build_object('type',h.contribution_type,'points_delta',h.points_delta,'entry_type',h.entry_type,'created_at',h.created_at) order by h.created_at desc,h.id desc) from (select contribution_type,points_delta,entry_type,created_at,id from private.campus_ambassador_impact_ledger where membership_id=m.id order by created_at desc,id desc limit 20) h),'[]'::jsonb));
end; $$;
revoke all on function public.my_campus_ambassador_growth(uuid,date,date,uuid,text) from public,anon; grant execute on function public.my_campus_ambassador_growth(uuid,date,date,uuid,text) to authenticated;

create or replace function public.admin_campus_ambassador_growth(
 p_since date default null,p_until date default null,p_limit integer default 25,p_offset integer default 0,
 p_programme_id uuid default null,p_cohort_id uuid default null,p_college_id uuid default null,p_campaign_id uuid default null
) returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare
 u uuid:=(select auth.uid());
 n integer:=least(greatest(coalesce(p_limit,25),1),50);
 o integer:=least(greatest(coalesce(p_offset,0),0),10000);
 v_from timestamptz; v_to timestamptz; v_from_day date; v_to_day date;
begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_since is not null and p_until is not null and (p_since>p_until or p_until-p_since>365) then
   raise exception 'growth date range must be ordered and no longer than 366 days' using errcode='22023';
 end if;
 v_from_day:=coalesce(p_since,(statement_timestamp() at time zone 'UTC')::date-90);
 v_to_day:=coalesce(p_until,(statement_timestamp() at time zone 'UTC')::date);
 if v_from_day>v_to_day or v_to_day-v_from_day>365 then
   raise exception 'growth date range must be ordered and no longer than 366 days' using errcode='22023';
 end if;
 v_from:=v_from_day::timestamp at time zone 'UTC';
 v_to:=(v_to_day+1)::timestamp at time zone 'UTC';
 if not coalesce((select f.growth_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then
   return jsonb_build_object('enabled',false,'rows','[]'::jsonb,'programmes','[]'::jsonb,'cohorts','[]'::jsonb,'campuses','[]'::jsonb,'total',0);
 end if;
 return jsonb_build_object(
  'enabled',true,
  'summary',(select jsonb_build_object('suppressed',x.signups<5,
    'active_ambassadors',case when x.signups<5 then null else x.active end,
    'visits',case when x.signups<5 then null else x.visits end,
    'attributed_signups',case when x.signups<5 then null else x.signups end,
    'email_confirmed',case when x.signups<5 then null else x.confirmed end,
    'verified_students',case when x.signups<5 then null else x.verified end,
    'qualified_referrals',case when x.signups<5 then null else x.qualified end,
    'impact_score',case when x.signups<5 then null else x.impact end)
    from (select
      (select count(*)::integer from private.campus_ambassador_memberships m
        join private.campus_ambassador_cohorts mc on mc.id=m.cohort_id
        where m.status='active' and m.training_review_status='approved'
          and (p_programme_id is null or mc.programme_id=p_programme_id)
          and (p_cohort_id is null or m.cohort_id=p_cohort_id)
          and (p_college_id is null or m.college_id=p_college_id)
          and (p_campaign_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.membership_id=m.id and tl.campaign_id=p_campaign_id))) active,
      (select coalesce(sum(d.visits),0)::bigint from private.campus_ambassador_tracking_daily d
        join private.campus_ambassador_tracking_links l on l.id=d.link_id
        where d.event_day between v_from_day and v_to_day
          and (p_programme_id is null or l.programme_id=p_programme_id)
          and (p_cohort_id is null or l.cohort_id=p_cohort_id)
          and (p_college_id is null or l.college_id=p_college_id)
          and (p_campaign_id is null or l.campaign_id=p_campaign_id)) visits,
      (select count(*)::bigint from private.campus_ambassador_referral_attributions a
        where a.attributed_at>=v_from and a.attributed_at<v_to
          and (p_programme_id is null or a.programme_id=p_programme_id)
          and (p_cohort_id is null or a.cohort_id=p_cohort_id)
          and (p_college_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.id=a.link_id and tl.college_id=p_college_id))
          and (p_campaign_id is null or a.campaign_id=p_campaign_id)) signups,
      (select count(*)::bigint from private.campus_ambassador_referral_attributions a
        join public.student_referrals r on r.id=a.referral_id join auth.users u2 on u2.id=r.referred_user_id
        where a.attributed_at>=v_from and a.attributed_at<v_to and u2.email_confirmed_at is not null
          and (p_programme_id is null or a.programme_id=p_programme_id)
          and (p_cohort_id is null or a.cohort_id=p_cohort_id)
          and (p_college_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.id=a.link_id and tl.college_id=p_college_id))
          and (p_campaign_id is null or a.campaign_id=p_campaign_id)) confirmed,
      (select count(*)::bigint from private.campus_ambassador_referral_attributions a
        join public.student_referrals r on r.id=a.referral_id
        where a.attributed_at>=v_from and a.attributed_at<v_to
          and exists(select 1 from public.student_verifications v where v.user_id=r.referred_user_id and v.status='approved' and v.expires_at>statement_timestamp())
          and (p_programme_id is null or a.programme_id=p_programme_id)
          and (p_cohort_id is null or a.cohort_id=p_cohort_id)
          and (p_college_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.id=a.link_id and tl.college_id=p_college_id))
          and (p_campaign_id is null or a.campaign_id=p_campaign_id)) verified,
      (select count(*)::bigint from private.campus_ambassador_referral_attributions a
        join public.student_referrals r on r.id=a.referral_id
        where a.attributed_at>=v_from and a.attributed_at<v_to and r.status='qualified'
          and (p_programme_id is null or a.programme_id=p_programme_id)
          and (p_cohort_id is null or a.cohort_id=p_cohort_id)
          and (p_college_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.id=a.link_id and tl.college_id=p_college_id))
          and (p_campaign_id is null or a.campaign_id=p_campaign_id)) qualified,
      (select coalesce(sum(i.points_delta),0)::bigint from private.campus_ambassador_impact_ledger i
        where (p_programme_id is null or i.programme_id=p_programme_id) and (p_cohort_id is null or i.cohort_id=p_cohort_id)) impact) x),
  'programmes',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'suppressed',x.signups<5,
    'active_ambassadors',case when x.signups<5 then null else x.active end,'visits',case when x.signups<5 then null else x.visits end,
    'attributed_signups',case when x.signups<5 then null else x.signups end,'qualified_referrals',case when x.signups<5 then null else x.qualified end,
    'impact_score',case when x.signups<5 then null else x.impact end) order by x.name,x.id) from (
      select p.id,p.name,
       (select count(*)::integer from private.campus_ambassador_memberships m join private.campus_ambassador_cohorts mc on mc.id=m.cohort_id where mc.programme_id=p.id and m.status='active' and m.training_review_status='approved' and (p_cohort_id is null or m.cohort_id=p_cohort_id) and (p_college_id is null or m.college_id=p_college_id) and (p_campaign_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.membership_id=m.id and tl.campaign_id=p_campaign_id))) active,
       (select count(*)::bigint from private.campus_ambassador_referral_attributions a where a.programme_id=p.id and a.attributed_at>=v_from and a.attributed_at<v_to and (p_cohort_id is null or a.cohort_id=p_cohort_id) and (p_college_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.id=a.link_id and tl.college_id=p_college_id)) and (p_campaign_id is null or a.campaign_id=p_campaign_id)) signups,
       (select count(*)::bigint from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id where a.programme_id=p.id and a.attributed_at>=v_from and a.attributed_at<v_to and r.status='qualified' and (p_cohort_id is null or a.cohort_id=p_cohort_id) and (p_college_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.id=a.link_id and tl.college_id=p_college_id)) and (p_campaign_id is null or a.campaign_id=p_campaign_id)) qualified,
       (select coalesce(sum(d.visits),0)::bigint from private.campus_ambassador_tracking_daily d join private.campus_ambassador_tracking_links l on l.id=d.link_id where l.programme_id=p.id and d.event_day between v_from_day and v_to_day and (p_cohort_id is null or l.cohort_id=p_cohort_id) and (p_college_id is null or l.college_id=p_college_id) and (p_campaign_id is null or l.campaign_id=p_campaign_id)) visits,
       (select coalesce(sum(i.points_delta),0)::bigint from private.campus_ambassador_impact_ledger i where i.programme_id=p.id and (p_cohort_id is null or i.cohort_id=p_cohort_id)) impact
      from private.campus_ambassador_programmes p where p_programme_id is null or p.id=p_programme_id order by p.created_at desc,p.id limit 100) x),'[]'::jsonb),
  'cohorts',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'programme_id',x.programme_id,'suppressed',x.signups<5,
    'active_ambassadors',case when x.signups<5 then null else x.active end,'visits',case when x.signups<5 then null else x.visits end,
    'attributed_signups',case when x.signups<5 then null else x.signups end,'qualified_referrals',case when x.signups<5 then null else x.qualified end) order by x.name,x.id) from (
      select c.id,c.name,c.programme_id,
       (select count(*)::integer from private.campus_ambassador_memberships m where m.cohort_id=c.id and m.status='active' and m.training_review_status='approved' and (p_college_id is null or m.college_id=p_college_id) and (p_campaign_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.membership_id=m.id and tl.campaign_id=p_campaign_id))) active,
       (select count(*)::bigint from private.campus_ambassador_referral_attributions a where a.cohort_id=c.id and a.attributed_at>=v_from and a.attributed_at<v_to and (p_college_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.id=a.link_id and tl.college_id=p_college_id)) and (p_campaign_id is null or a.campaign_id=p_campaign_id)) signups,
       (select count(*)::bigint from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id where a.cohort_id=c.id and a.attributed_at>=v_from and a.attributed_at<v_to and r.status='qualified' and (p_college_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.id=a.link_id and tl.college_id=p_college_id)) and (p_campaign_id is null or a.campaign_id=p_campaign_id)) qualified,
       (select coalesce(sum(d.visits),0)::bigint from private.campus_ambassador_tracking_daily d join private.campus_ambassador_tracking_links l on l.id=d.link_id where l.cohort_id=c.id and d.event_day between v_from_day and v_to_day and (p_college_id is null or l.college_id=p_college_id) and (p_campaign_id is null or l.campaign_id=p_campaign_id)) visits
      from private.campus_ambassador_cohorts c where (p_programme_id is null or c.programme_id=p_programme_id) and (p_cohort_id is null or c.id=p_cohort_id) order by c.created_at desc,c.id limit 100) x),'[]'::jsonb),
  'campuses',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'state',x.state,'suppressed',x.signups<5,
    'active_ambassadors',case when x.signups<5 then null else x.active end,'visits',case when x.signups<5 then null else x.visits end,
    'attributed_signups',case when x.signups<5 then null else x.signups end,'qualified_referrals',case when x.signups<5 then null else x.qualified end) order by x.name,x.id) from (
      select c.id,c.name,c.state,
       (select count(*)::integer from private.campus_ambassador_memberships m join private.campus_ambassador_cohorts mc on mc.id=m.cohort_id where m.college_id=c.id and m.status='active' and m.training_review_status='approved' and (p_programme_id is null or mc.programme_id=p_programme_id) and (p_cohort_id is null or m.cohort_id=p_cohort_id) and (p_campaign_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.membership_id=m.id and tl.campaign_id=p_campaign_id))) active,
       (select count(*)::bigint from private.campus_ambassador_referral_attributions a join private.campus_ambassador_tracking_links tl on tl.id=a.link_id where tl.college_id=c.id and a.attributed_at>=v_from and a.attributed_at<v_to and (p_programme_id is null or a.programme_id=p_programme_id) and (p_cohort_id is null or a.cohort_id=p_cohort_id) and (p_campaign_id is null or a.campaign_id=p_campaign_id)) signups,
       (select count(*)::bigint from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id join private.campus_ambassador_tracking_links tl on tl.id=a.link_id where tl.college_id=c.id and a.attributed_at>=v_from and a.attributed_at<v_to and r.status='qualified' and (p_programme_id is null or a.programme_id=p_programme_id) and (p_cohort_id is null or a.cohort_id=p_cohort_id) and (p_campaign_id is null or a.campaign_id=p_campaign_id)) qualified,
       (select coalesce(sum(d.visits),0)::bigint from private.campus_ambassador_tracking_daily d join private.campus_ambassador_tracking_links tl on tl.id=d.link_id where tl.college_id=c.id and d.event_day between v_from_day and v_to_day and (p_programme_id is null or tl.programme_id=p_programme_id) and (p_cohort_id is null or tl.cohort_id=p_cohort_id) and (p_campaign_id is null or tl.campaign_id=p_campaign_id)) visits
      from public.colleges c where exists(select 1 from private.campus_ambassador_tracking_links tl where tl.college_id=c.id) and (p_college_id is null or c.id=p_college_id) order by c.name,c.id limit 100) x),'[]'::jsonb),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('campaign_id',x.id,'title',x.title,'programme_id',x.programme_id,'cohort_id',x.cohort_id,
    'visits',case when x.signups<5 then null else x.visits end,'attributed_signups',case when x.signups<5 then null else x.signups end,
    'email_confirmed',case when x.signups<5 then null else x.confirmed end,'verified_students',case when x.signups<5 then null else x.verified end,
    'qualified_referrals',case when x.signups<5 then null else x.qualified end,'suppressed',x.signups<5) order by x.created_at desc,x.id) from (
      select c.id,c.title,c.programme_id,c.cohort_id,c.created_at,
       (select coalesce(sum(d.visits),0)::bigint from private.campus_ambassador_tracking_daily d join private.campus_ambassador_tracking_links tl on tl.id=d.link_id where tl.campaign_id=c.id and d.event_day between v_from_day and v_to_day and (p_college_id is null or tl.college_id=p_college_id)) visits,
       (select count(*)::bigint from private.campus_ambassador_referral_attributions a where a.campaign_id=c.id and a.attributed_at>=v_from and a.attributed_at<v_to and (p_college_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.id=a.link_id and tl.college_id=p_college_id))) signups,
       (select count(*)::bigint from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id join auth.users u2 on u2.id=r.referred_user_id where a.campaign_id=c.id and a.attributed_at>=v_from and a.attributed_at<v_to and u2.email_confirmed_at is not null and (p_college_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.id=a.link_id and tl.college_id=p_college_id))) confirmed,
       (select count(*)::bigint from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id where a.campaign_id=c.id and a.attributed_at>=v_from and a.attributed_at<v_to and exists(select 1 from public.student_verifications v where v.user_id=r.referred_user_id and v.status='approved' and v.expires_at>statement_timestamp()) and (p_college_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.id=a.link_id and tl.college_id=p_college_id))) verified,
       (select count(*)::bigint from private.campus_ambassador_referral_attributions a join public.student_referrals r on r.id=a.referral_id where a.campaign_id=c.id and a.attributed_at>=v_from and a.attributed_at<v_to and r.status='qualified' and (p_college_id is null or exists(select 1 from private.campus_ambassador_tracking_links tl where tl.id=a.link_id and tl.college_id=p_college_id))) qualified
      from private.campus_ambassador_campaigns c where (p_programme_id is null or c.programme_id=p_programme_id) and (p_cohort_id is null or c.cohort_id=p_cohort_id) and (p_campaign_id is null or c.id=p_campaign_id) and (p_college_id is null or exists(select 1 from private.campus_ambassador_campaign_campuses cc where cc.campaign_id=c.id and cc.college_id=p_college_id)) order by c.created_at desc,c.id limit n offset o) x),'[]'::jsonb),
  'total',(select count(*)::integer from private.campus_ambassador_campaigns c where (p_programme_id is null or c.programme_id=p_programme_id) and (p_cohort_id is null or c.cohort_id=p_cohort_id) and (p_campaign_id is null or c.id=p_campaign_id) and (p_college_id is null or exists(select 1 from private.campus_ambassador_campaign_campuses cc where cc.campaign_id=c.id and cc.college_id=p_college_id))),
  'limit',n,'offset',o);
end; $$;
revoke all on function public.admin_campus_ambassador_growth(date,date,integer,integer,uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.admin_campus_ambassador_growth(date,date,integer,integer,uuid,uuid,uuid,uuid) to authenticated;

create or replace function public.admin_campus_ambassador_memberships_by_status(p_status text default null,p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare u uuid:=(select auth.uid()); n integer:=least(greatest(coalesce(p_limit,25),1),50); o integer:=least(greatest(coalesce(p_offset,0),0),10000);
begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if p_status is not null and p_status not in('training_pending','active','suspended','withdrawn','expired','revoked') then raise exception 'invalid ambassador status filter' using errcode='22023'; end if;
 return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_memberships m where p_status is null or m.status=p_status),
   'rows',coalesce((select jsonb_agg(jsonb_build_object('membership_id',m.id,'applicant_user_id',m.applicant_user_id,
     'applicant_name',pr.display_name,'programme_name',p.name,'cohort_name',c.name,'college_name',cl.name,
     'status',m.status,'training_completed',m.training_completed_at is not null,'training_review_status',m.training_review_status,
     'permissions',m.scoped_permissions,'status_reason',m.status_reason,'updated_at',m.updated_at) order by m.updated_at desc,m.id)
     from(select * from private.campus_ambassador_memberships x where p_status is null or x.status=p_status
       order by x.updated_at desc,x.id limit n offset o) m
     join public.profiles pr on pr.user_id=m.applicant_user_id join private.campus_ambassador_cohorts c on c.id=m.cohort_id
     join private.campus_ambassador_programmes p on p.id=c.programme_id join public.colleges cl on cl.id=m.college_id),'[]'::jsonb),
   'limit',n,'offset',o);
end; $$;
revoke all on function public.admin_campus_ambassador_memberships_by_status(text,integer,integer) from public,anon;
grant execute on function public.admin_campus_ambassador_memberships_by_status(text,integer,integer) to authenticated;

create or replace function private.reverse_campus_ambassador_impact_on_referral()
returns trigger language plpgsql volatile security definer set search_path=''
as $$
declare x private.campus_ambassador_impact_ledger%rowtype; actor uuid; id uuid;
begin
 if new.status<>'reversed' or old.status is not distinct from 'reversed' then return new; end if;
 select l.actor_user_id into actor from public.z_points_ledger l where l.referral_id=new.id and l.transaction_type='reward_reversal' order by l.created_at desc limit 1;
 for x in select * from private.campus_ambassador_impact_ledger l where l.contribution_type='referral' and l.source_id=new.id and l.entry_type='award' for update loop
  if actor is null then raise exception 'referral reversal actor missing' using errcode='23514'; end if;
  insert into private.campus_ambassador_impact_ledger(membership_id,programme_id,cohort_id,policy_id,contribution_type,source_id,entry_type,points_delta,idempotency_key,reverses_entry_id,actor_user_id,reason) values(x.membership_id,x.programme_id,x.cohort_id,x.policy_id,x.contribution_type,x.source_id,'reversal',-x.points_delta,'impact-reversal:'||x.id::text,x.id,actor,'Referral award reversed through the authorized referral workflow.') on conflict do nothing returning id into id;
 end loop; return new;
end; $$;
revoke all on function private.reverse_campus_ambassador_impact_on_referral() from public,anon,authenticated,service_role;
create trigger campus_ambassador_impact_referral_reversal after update of status on public.student_referrals for each row execute function private.reverse_campus_ambassador_impact_on_referral();

-- Score awards are produced only from existing authoritative review and referral state.
create or replace function private.award_campus_ambassador_referral_score_trigger()
returns trigger language plpgsql volatile security definer set search_path=''
as $$ begin
  if new.status='qualified' and old.status is distinct from 'qualified' then
    perform private.award_campus_ambassador_impact(a.membership_id,'referral',new.id)
      from private.campus_ambassador_referral_attributions a where a.referral_id=new.id;
  end if;
  return new;
end; $$;
revoke all on function private.award_campus_ambassador_referral_score_trigger() from public,anon,authenticated,service_role;
create trigger campus_ambassador_referral_qualified_impact after update of status on public.student_referrals
  for each row execute function private.award_campus_ambassador_referral_score_trigger();

create or replace function public.admin_create_campus_ambassador_impact_policy(
  p_training integer,p_referral integer,p_promotion integer,p_content integer,p_feedback integer,p_collaboration integer,p_session integer,
  p_effective_at timestamptz,p_reason text
) returns integer language plpgsql volatile security definer set search_path=''
as $$
declare u uuid:=(select auth.uid()); v integer; i uuid;
begin
  if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if p_training not between 0 and 1000 or p_referral not between 0 and 1000 or p_promotion not between 0 and 1000
    or p_content not between 0 and 1000 or p_feedback not between 0 and 1000 or p_collaboration not between 0 and 1000
    or p_session not between 0 and 1000 or p_effective_at is null or p_effective_at<statement_timestamp()
    or p_reason is null or char_length(btrim(p_reason)) not between 8 and 1000 then raise exception 'valid versioned score policy required' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('campus_ambassador_impact_policy',0));
  select coalesce(max(version),0)+1 into v from private.campus_ambassador_impact_policies;
  insert into private.campus_ambassador_impact_policies(version,training_score,referral_score,promotion_score,content_score,feedback_score,collaboration_score,session_score,effective_at,created_by)
    values(v,p_training,p_referral,p_promotion,p_content,p_feedback,p_collaboration,p_session,p_effective_at,u) returning id into i;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(u,'campus_ambassador.impact_policy_created','campus_ambassador_impact_policy',i,jsonb_build_object('version',v,'reason',btrim(p_reason)));
  return v;
end; $$;
revoke all on function public.admin_create_campus_ambassador_impact_policy(integer,integer,integer,integer,integer,integer,integer,timestamptz,text) from public,anon;
grant execute on function public.admin_create_campus_ambassador_impact_policy(integer,integer,integer,integer,integer,integer,integer,timestamptz,text) to authenticated;

create or replace function public.admin_reverse_campus_ambassador_impact_award(p_award_id uuid,p_reason text,p_idempotency_key text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$
declare u uuid:=(select auth.uid()); a private.campus_ambassador_impact_ledger%rowtype; i uuid;
begin
  if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
  if p_award_id is null or p_reason is null or char_length(btrim(p_reason)) not between 8 and 1000
    or p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9:_-]{8,120}$' then raise exception 'valid reversal details required' using errcode='22023'; end if;
  select * into a from private.campus_ambassador_impact_ledger x where x.id=p_award_id and x.entry_type='award' for update;
  if not found then raise exception 'impact award not found' using errcode='P0002'; end if;
  insert into private.campus_ambassador_impact_ledger(membership_id,programme_id,cohort_id,policy_id,contribution_type,source_id,entry_type,points_delta,idempotency_key,reverses_entry_id,actor_user_id,reason)
    values(a.membership_id,a.programme_id,a.cohort_id,a.policy_id,a.contribution_type,a.source_id,'reversal',-a.points_delta,
      'campus-impact-admin:'||p_idempotency_key,a.id,u,btrim(p_reason)) on conflict do nothing returning id into i;
  if i is null then return exists(select 1 from private.campus_ambassador_impact_ledger x where x.reverses_entry_id=a.id); end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(u,'campus_ambassador.impact_reversed','campus_ambassador_impact_ledger',i,jsonb_build_object('award_id',a.id,'contribution_type',a.contribution_type));
  insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path,source_event_key)
    select m.applicant_user_id,'system','Campus Impact Score updated','An administrator reversed a prior contribution award.',
      'campus-impact-reversed:'||i::text,'/ambassadors/impact','campus-impact-reversed:'||i::text
    from private.campus_ambassador_memberships m where m.id=a.membership_id and private.campus_ambassador_notifications_enabled(m.applicant_user_id)
    on conflict(source_event_key) where source_event_key is not null do nothing;
  return true;
end; $$;
revoke all on function public.admin_reverse_campus_ambassador_impact_award(uuid,text,text) from public,anon;
grant execute on function public.admin_reverse_campus_ambassador_impact_award(uuid,text,text) to authenticated;

create or replace function public.admin_reconcile_campus_ambassador_impact(p_membership uuid)
returns integer language plpgsql volatile security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); n integer; begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if not exists(select 1 from private.campus_ambassador_memberships m where m.id=p_membership) then raise exception 'membership not found' using errcode='P0002'; end if;
 n:=private.reconcile_campus_ambassador_impact(p_membership);
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(u,'campus_ambassador.impact_reconciled','campus_ambassador_membership',p_membership,jsonb_build_object('new_awards',n));
 return n;
end; $$;
revoke all on function public.admin_reconcile_campus_ambassador_impact(uuid) from public,anon; grant execute on function public.admin_reconcile_campus_ambassador_impact(uuid) to authenticated;

create or replace function public.admin_campus_ambassador_impact_ledger(p_membership uuid,p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ declare u uuid:=(select auth.uid()); n integer:=least(greatest(coalesce(p_limit,25),1),50); o integer:=least(greatest(coalesce(p_offset,0),0),10000);
begin
 if u is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode='42501'; end if;
 if not exists(select 1 from private.campus_ambassador_memberships m where m.id=p_membership) then raise exception 'membership not found' using errcode='P0002'; end if;
 return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_impact_ledger l where l.membership_id=p_membership),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'contribution_type',x.contribution_type,'entry_type',x.entry_type,'points_delta',x.points_delta,'source_id',x.source_id,'created_at',x.created_at,'reason',x.reason) order by x.created_at desc,x.id desc) from(select id,contribution_type,entry_type,points_delta,source_id,created_at,reason from private.campus_ambassador_impact_ledger where membership_id=p_membership order by created_at desc,id desc limit n offset o)x),'[]'::jsonb),'limit',n,'offset',o);
end; $$;
revoke all on function public.admin_campus_ambassador_impact_ledger(uuid,integer,integer) from public,anon; grant execute on function public.admin_campus_ambassador_impact_ledger(uuid,integer,integer) to authenticated;

create or replace function public.revoke_campus_ambassador_tracking_link(p_public_code text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$
declare u uuid:=(select auth.uid()); l private.campus_ambassador_tracking_links%rowtype;
begin
 if u is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(u) then raise exception 'eligible student required' using errcode='42501'; end if;
 if p_public_code is null or p_public_code !~ '^[a-f0-9]{36}$' then raise exception 'invalid tracking link code' using errcode='22023'; end if;
 select x.* into l from private.campus_ambassador_tracking_links x join private.campus_ambassador_memberships m on m.id=x.membership_id
   where x.public_code=p_public_code and m.applicant_user_id=u for update of x;
 if not found then return false; end if;
 if l.status='active' then
   update private.campus_ambassador_tracking_links set status='revoked',revoked_at=statement_timestamp(),revoked_by=u where id=l.id;
   insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
     values(u,'campus_ambassador.tracking_link_revoked','campus_ambassador_tracking_link',l.id,'{}'::jsonb);
 end if;
 return true;
end; $$;
revoke all on function public.revoke_campus_ambassador_tracking_link(text) from public,anon;
grant execute on function public.revoke_campus_ambassador_tracking_link(text) to authenticated;

create or replace function public.my_campus_ambassador_tracking_links(p_membership uuid)
returns jsonb language plpgsql volatile security definer set search_path=''
as $$
declare u uuid:=(select auth.uid()); m private.campus_ambassador_memberships%rowtype;
begin
  if u is null or not private.has_role('student') then raise exception 'student access required' using errcode='42501'; end if;
  select * into m from private.campus_ambassador_memberships x where x.id=p_membership and x.applicant_user_id=u for share;
  if not found or not private.is_active_campus_ambassador(u,m.cohort_id) then raise exception 'active ambassador membership required' using errcode='42501'; end if;
  if not coalesce((select f.growth_enabled from private.campus_ambassador_feature_flags f where f.singleton),false) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('public_code',q.public_code,'link_kind',q.link_kind,'channel',q.approved_channel,
    'campaign_title',q.campaign_title,'destination_path',q.destination_path,'status',case when q.status='revoked' then 'revoked' when q.expires_at<=statement_timestamp() then 'expired' else 'active' end,'expires_at',q.expires_at,'visits',q.visits) order by q.created_at desc,q.id)
    from(select l.*,c.title campaign_title,l.total_visits visits
      from private.campus_ambassador_tracking_links l left join private.campus_ambassador_campaigns c on c.id=l.campaign_id
      where l.membership_id=m.id order by l.created_at desc,l.id limit 50) q),'[]'::jsonb);
end; $$;
revoke all on function public.my_campus_ambassador_tracking_links(uuid) from public,anon;
grant execute on function public.my_campus_ambassador_tracking_links(uuid) to authenticated;

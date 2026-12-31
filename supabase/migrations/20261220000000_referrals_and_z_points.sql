-- Phase 7.1: single-level student referrals and an append-oriented Z Points ledger.
-- Attribution begins only for accounts created after this programme is installed.

create table public.referral_reward_policies (
  id uuid primary key default gen_random_uuid(),
  version integer not null unique check (version > 0),
  reward_points integer not null check (reward_points between 1 and 100000),
  effective_at timestamptz not null,
  policy_label text not null check (char_length(btrim(policy_label)) between 4 and 160),
  policy_reason text not null check (char_length(btrim(policy_reason)) between 8 and 1000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default statement_timestamp()
);
create index referral_reward_policies_effective_idx on public.referral_reward_policies(effective_at desc, version desc);

insert into public.referral_reward_policies(version, reward_points, effective_at, policy_label, policy_reason)
values (1, 100, statement_timestamp(), 'Provisional local referral reward',
  'Initial local-only policy. Reward amount is configurable and has no cash or redemption value.')
on conflict (version) do nothing;

create table public.student_referral_codes (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  code text not null unique check (code ~ '^ZEV-[A-F0-9]{16}$'),
  status text not null default 'active' check (status in ('active', 'disabled', 'replaced')),
  created_at timestamptz not null default statement_timestamp(),
  disabled_at timestamptz,
  disabled_by uuid references auth.users(id) on delete set null,
  replaced_by uuid references public.student_referral_codes(id) on delete set null,
  check ((status = 'active' and disabled_at is null and disabled_by is null and replaced_by is null)
      or (status = 'disabled' and disabled_at is not null and disabled_by is not null and replaced_by is null)
      or (status = 'replaced' and disabled_at is not null and disabled_by is not null and replaced_by is not null)),
  check (disabled_by is null or disabled_by <> owner_user_id)
);
create unique index student_referral_codes_one_active_per_owner_idx
  on public.student_referral_codes(owner_user_id) where status = 'active';
create index student_referral_codes_owner_history_idx on public.student_referral_codes(owner_user_id, created_at desc);

create table public.student_referrals (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null references public.student_referral_codes(id) on delete restrict,
  referrer_user_id uuid not null references auth.users(id) on delete restrict,
  referred_user_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending', 'qualified', 'rejected', 'reversed')),
  review_status text not null default 'not_required' check (review_status in ('not_required', 'under_review', 'cleared', 'confirmed_fraud')),
  attributed_at timestamptz not null default statement_timestamp(),
  qualified_at timestamptz,
  rejected_at timestamptz,
  reversed_at timestamptz,
  reward_policy_id uuid references public.referral_reward_policies(id) on delete restrict,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_reason text check (review_reason is null or char_length(btrim(review_reason)) between 8 and 1000),
  check (referrer_user_id <> referred_user_id),
  check ((status in ('qualified', 'reversed')) = (qualified_at is not null)),
  check ((status = 'rejected') = (rejected_at is not null)),
  check ((status = 'reversed') = (reversed_at is not null)),
  check (reviewed_by is null or reviewed_at is not null),
  check ((review_status = 'not_required' and reviewed_by is null and reviewed_at is null and review_reason is null)
      or (review_status <> 'not_required' and reviewed_by is not null and reviewed_at is not null and review_reason is not null))
);
create unique index student_referrals_one_referrer_per_referred_idx on public.student_referrals(referred_user_id);
create index student_referrals_referrer_history_idx on public.student_referrals(referrer_user_id, attributed_at desc, id);
create index student_referrals_status_queue_idx on public.student_referrals(status, review_status, attributed_at desc, id);

create table public.z_points_ledger (
  id uuid primary key default gen_random_uuid(),
  student_user_id uuid not null references auth.users(id) on delete restrict,
  transaction_type text not null check (transaction_type in ('referral_reward', 'reward_reversal', 'admin_adjustment')),
  points_delta integer not null check (points_delta <> 0 and points_delta between -100000 and 100000),
  referral_id uuid references public.student_referrals(id) on delete restrict,
  policy_id uuid references public.referral_reward_policies(id) on delete restrict,
  reversal_of uuid references public.z_points_ledger(id) on delete restrict,
  idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 200),
  actor_user_id uuid references auth.users(id) on delete set null,
  reason text check (reason is null or char_length(btrim(reason)) between 8 and 1000),
  created_at timestamptz not null default statement_timestamp(),
  check ((transaction_type = 'referral_reward' and points_delta > 0 and referral_id is not null and policy_id is not null and reversal_of is null)
      or (transaction_type = 'reward_reversal' and points_delta < 0 and referral_id is not null and policy_id is not null and reversal_of is not null and actor_user_id is not null and reason is not null)
      or (transaction_type = 'admin_adjustment' and referral_id is null and policy_id is null and reversal_of is null and actor_user_id is not null and reason is not null)),
  check (actor_user_id is null or actor_user_id <> student_user_id or transaction_type = 'referral_reward')
);
create unique index z_points_one_referral_award_idx on public.z_points_ledger(referral_id)
  where transaction_type = 'referral_reward';
create unique index z_points_one_award_reversal_idx on public.z_points_ledger(reversal_of)
  where transaction_type = 'reward_reversal';
create index z_points_student_history_idx on public.z_points_ledger(student_user_id, created_at desc, id desc);
create index z_points_referral_idx on public.z_points_ledger(referral_id, created_at desc) where referral_id is not null;

alter table public.referral_reward_policies enable row level security;
alter table public.student_referral_codes enable row level security;
alter table public.student_referrals enable row level security;
alter table public.z_points_ledger enable row level security;
revoke all on public.referral_reward_policies, public.student_referral_codes, public.student_referrals, public.z_points_ledger
  from public, anon, authenticated;

comment on table public.referral_reward_policies is 'Append-only versioned reward amounts. Version 1 is a provisional 100 Z Points local policy with no cash or redemption value.';
comment on table public.student_referral_codes is 'Opaque, non-authenticating codes. Historical codes are retained when disabled or replaced.';
comment on table public.student_referrals is 'Single-level signup attribution; progress is derived from current Auth, verification, profile and restriction state.';
comment on table public.z_points_ledger is 'Append-oriented integer points ledger. Corrections use compensating transactions; it is not cryptographically immutable.';

create or replace function private.referral_account_is_eligible(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_user_id is not null
    and exists (select 1 from auth.users u where u.id = p_user_id and u.email_confirmed_at is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= statement_timestamp()))
    and exists (select 1 from public.user_roles r where r.user_id = p_user_id and r.role = 'student')
    and exists (select 1 from public.student_verifications v where v.user_id = p_user_id and v.status = 'approved'
      and v.expires_at is not null and v.expires_at > statement_timestamp())
    and exists (
      select 1 from public.student_profiles sp
      left join public.academic_courses c on c.id = sp.verified_course_id
      where sp.user_id = p_user_id and sp.verified_college_id is not null and sp.verified_academic_year is not null
        and sp.verified_graduation_year is not null and sp.academic_reverification_required_at is null
        and sp.adult_pilot_attested_at is not null and sp.adult_pilot_policy_version = 'adult-only-pilot-v1'
        and (sp.verified_course_id is not null or nullif(btrim(sp.verified_custom_course_name), '') is not null)
        and (case when coalesce(c.requires_specialisation, false)
          then sp.verified_branch_id is not null or nullif(btrim(sp.verified_custom_specialisation_name), '') is not null
          else true end)
        and (sp.verified_course_id is null or c.id is not null)
    )
    and exists (select 1 from public.profiles p where p.user_id = p_user_id
      and char_length(btrim(p.display_name)) between 2 and 100
      and char_length(btrim(p.bio)) between 20 and 500
      and p.avatar_path ~ ('^' || p_user_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$')
      and exists (select 1 from storage.objects o where o.bucket_id = 'student-profile-photos' and o.name = p.avatar_path))
    and exists (select 1 from public.student_profile_skills s left join public.skills k on k.id = s.skill_id
      where s.user_id = p_user_id and ((s.skill_id is not null and k.is_active)
        or (s.custom_skill_name is not null and char_length(btrim(s.custom_skill_name)) between 2 and 80)))
    and (exists (select 1 from public.student_interests si join public.interests i on i.id = si.interest_id
          where si.user_id = p_user_id and i.is_active)
      or exists (select 1 from public.student_custom_interests ci where ci.user_id = p_user_id
          and char_length(btrim(ci.name)) between 2 and 80)
      or exists (select 1 from public.student_discovery_preferences dp where dp.user_id = p_user_id and dp.explore_everything))
    and exists (select 1 from public.student_social_profiles s where s.user_id = p_user_id
      and private.is_valid_social_profile_url(s.linkedin_url, 'linkedin')
      and private.is_valid_social_profile_url(s.instagram_url, 'instagram')
      and private.is_valid_social_profile_url(s.github_url, 'github'))
    and not private.user_has_active_restriction(p_user_id, 'account_access')
    and not private.user_has_active_restriction(p_user_id, 'student_access')
    and not exists (select 1 from public.student_referrals r where r.review_status = 'confirmed_fraud'
      and (r.referrer_user_id = p_user_id or r.referred_user_id = p_user_id));
$$;
revoke all on function private.referral_account_is_eligible(uuid) from public, anon, authenticated;

create or replace function public.my_referral_code()
returns text language plpgsql volatile security definer set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid()); v_code text; v_attempt smallint := 0;
begin
  if v_user_id is null or not private.referral_account_is_eligible(v_user_id) then
    raise exception 'eligible student account required' using errcode = '42501';
  end if;
  select c.code into v_code from public.student_referral_codes c
    where c.owner_user_id = v_user_id and c.status = 'active';
  if v_code is not null then return v_code; end if;
  loop
    v_attempt := v_attempt + 1;
    if v_attempt > 8 then raise exception 'referral code could not be generated' using errcode = '55000'; end if;
    v_code := 'ZEV-' || upper(encode(extensions.gen_random_bytes(8), 'hex'));
    begin
      insert into public.student_referral_codes(owner_user_id, code) values (v_user_id, v_code);
      insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
        values (v_user_id, 'referral.code_created', 'student_referral_code',
          (select c.id from public.student_referral_codes c where c.code = v_code), '{}'::jsonb);
      return v_code;
    exception when unique_violation then
      select c.code into v_code from public.student_referral_codes c
        where c.owner_user_id = v_user_id and c.status = 'active';
      if v_code is not null then return v_code; end if;
    end;
  end loop;
  return v_code;
end;
$$;
revoke all on function public.my_referral_code() from public, anon;
grant execute on function public.my_referral_code() to authenticated;

create or replace function private.try_qualify_referral(p_referral_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_ref public.student_referrals%rowtype; v_policy public.referral_reward_policies%rowtype;
  v_award_id uuid; v_success_count bigint;
begin
  select * into v_ref from public.student_referrals r where r.id = p_referral_id for update;
  if not found or v_ref.status <> 'pending' or v_ref.review_status not in ('not_required', 'cleared') then return false; end if;
  if not private.referral_account_is_eligible(v_ref.referrer_user_id)
    or not private.referral_account_is_eligible(v_ref.referred_user_id) then return false; end if;
  select * into v_policy from public.referral_reward_policies p
    where p.effective_at <= statement_timestamp() order by p.effective_at desc, p.version desc limit 1;
  if not found then return false; end if;

  insert into public.z_points_ledger(student_user_id, transaction_type, points_delta, referral_id, policy_id,
      idempotency_key, reason)
    values (v_ref.referrer_user_id, 'referral_reward', v_policy.reward_points, v_ref.id, v_policy.id,
      'referral-award:' || v_ref.id::text, 'Provisional reward for a verified and completed student referral')
    on conflict do nothing returning id into v_award_id;
  if v_award_id is null then return false; end if;

  update public.student_referrals set status = 'qualified', qualified_at = statement_timestamp(), reward_policy_id = v_policy.id
    where id = v_ref.id and status = 'pending';
  if not found then raise exception 'referral qualification state changed' using errcode = '40001'; end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (null, 'referral.qualified', 'student_referral', v_ref.id,
      jsonb_build_object('policy_version', v_policy.version, 'points', v_policy.reward_points));
  insert into public.notifications(user_id, kind, title, body, source_event_key, dedupe_key)
    values (v_ref.referrer_user_id, 'system', 'A referral qualified',
      'A student you invited met the programme requirements. Your provisional Z Points reward was credited.',
      'referral-qualified:' || v_ref.id::text, 'referral-reward:' || v_ref.id::text)
    on conflict do nothing;
  select count(*) into v_success_count from public.student_referrals r
    where r.referrer_user_id = v_ref.referrer_user_id and r.status = 'qualified';
  if v_success_count in (1, 10, 25, 50, 100) then
    insert into public.notifications(user_id, kind, title, body, source_event_key, dedupe_key)
      values (v_ref.referrer_user_id, 'system', 'Referral milestone reached',
        'You reached ' || v_success_count::text || ' successful referrals. Milestones show progress and do not add points or promise prizes.',
        'referral-milestone:' || v_ref.referrer_user_id::text || ':' || v_success_count::text,
        'referral-milestone:' || v_ref.referrer_user_id::text || ':' || v_success_count::text)
      on conflict do nothing;
  end if;
  return true;
end;
$$;
revoke all on function private.try_qualify_referral(uuid) from public, anon, authenticated;

create or replace function public.admin_rotate_referral_code(p_code_id uuid, p_reason text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_old public.student_referral_codes%rowtype;
  v_new_id uuid; v_new_code text; v_attempt smallint := 0;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 8 and 1000 then raise exception 'reason required' using errcode = '22023'; end if;
  select * into v_old from public.student_referral_codes where id = p_code_id for update;
  if not found or v_old.status <> 'active' then raise exception 'active referral code not found' using errcode = 'P0002'; end if;
  if v_actor = v_old.owner_user_id then raise exception 'conflicted code control is not permitted' using errcode = '42501'; end if;
  update public.student_referral_codes set status = 'disabled', disabled_at = statement_timestamp(), disabled_by = v_actor where id = p_code_id;
  loop
    v_attempt := v_attempt + 1;
    if v_attempt > 8 then raise exception 'replacement code could not be generated' using errcode = '55000'; end if;
    v_new_code := 'ZEV-' || upper(encode(extensions.gen_random_bytes(8), 'hex'));
    begin
      insert into public.student_referral_codes(owner_user_id, code) values (v_old.owner_user_id, v_new_code) returning id into v_new_id;
      exit;
    exception when unique_violation then
      if exists(select 1 from public.student_referral_codes c where c.owner_user_id = v_old.owner_user_id and c.status = 'active') then
        raise exception 'another active code already exists' using errcode = '23505';
      end if;
    end;
  end loop;
  update public.student_referral_codes set status = 'replaced', replaced_by = v_new_id where id = p_code_id;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (v_actor, 'referral.code_rotated', 'student_referral_code', p_code_id,
      jsonb_build_object('replacement_code_id', v_new_id, 'reason', btrim(p_reason)));
  return v_new_code;
end;
$$;
revoke all on function public.admin_rotate_referral_code(uuid, text) from public, anon;
grant execute on function public.admin_rotate_referral_code(uuid, text) to authenticated;

create or replace function public.admin_referral_ledger(p_limit integer default 25, p_offset integer default 0)
returns table(transaction_id uuid, transaction_type text, student_user_id uuid, student_name text,
  points_delta integer, referral_id uuid, actor_user_id uuid, reason text, transaction_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_role('administrator') then raise exception 'administrator access required' using errcode = '42501'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 or p_offset is null or p_offset < 0 or p_offset > 10000 then
    raise exception 'invalid pagination' using errcode = '22023';
  end if;
  return query select l.id, l.transaction_type, l.student_user_id, coalesce(p.display_name, 'Student account'),
    l.points_delta, l.referral_id, l.actor_user_id, l.reason, l.created_at
    from public.z_points_ledger l left join public.profiles p on p.user_id = l.student_user_id
    order by l.created_at desc, l.id desc limit p_limit offset p_offset;
end;
$$;
revoke all on function public.admin_referral_ledger(integer, integer) from public, anon;
grant execute on function public.admin_referral_ledger(integer, integer) to authenticated;


create or replace function private.referral_qualification_trigger()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_payload jsonb; v_user_id uuid;
begin
  if tg_op = 'DELETE' then v_payload := to_jsonb(old); else v_payload := to_jsonb(new); end if;
  v_user_id := coalesce((v_payload ->> 'user_id')::uuid,
    nullif(v_payload ->> 'subject_user_id', '')::uuid, (v_payload ->> 'id')::uuid);
  if v_user_id is not null then
    perform private.try_qualify_referral(r.id) from public.student_referrals r
      where r.referred_user_id = v_user_id and r.status = 'pending';
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;
revoke all on function private.referral_qualification_trigger() from public, anon, authenticated;

create trigger referral_qualify_auth_user after update of email_confirmed_at, deleted_at, banned_until on auth.users
  for each row execute function private.referral_qualification_trigger();
create trigger referral_qualify_verification after insert or update or delete on public.student_verifications
  for each row execute function private.referral_qualification_trigger();
create trigger referral_qualify_profile after insert or update or delete on public.profiles
  for each row execute function private.referral_qualification_trigger();
create trigger referral_qualify_student_profile after insert or update or delete on public.student_profiles
  for each row execute function private.referral_qualification_trigger();
create trigger referral_qualify_profile_skills after insert or update or delete on public.student_profile_skills
  for each row execute function private.referral_qualification_trigger();
create trigger referral_qualify_interests after insert or update or delete on public.student_interests
  for each row execute function private.referral_qualification_trigger();
create trigger referral_qualify_custom_interests after insert or update or delete on public.student_custom_interests
  for each row execute function private.referral_qualification_trigger();
create trigger referral_qualify_preferences after insert or update or delete on public.student_discovery_preferences
  for each row execute function private.referral_qualification_trigger();
create trigger referral_qualify_social_profiles after insert or update or delete on public.student_social_profiles
  for each row execute function private.referral_qualification_trigger();
create trigger referral_qualify_restrictions after insert or update or delete on public.platform_restrictions
  for each row execute function private.referral_qualification_trigger();
create trigger referral_qualify_user_roles after insert or update or delete on public.user_roles
  for each row execute function private.referral_qualification_trigger();

create or replace function private.reconcile_user_referrals(p_user_id uuid, p_limit integer)
returns integer language plpgsql volatile security definer set search_path = ''
as $$
declare v_referral record; v_processed integer := 0;
begin
  if p_user_id is null or p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'invalid referral reconciliation request' using errcode = '22023';
  end if;
  for v_referral in
    select r.id from public.student_referrals r
    where r.status = 'pending' and (r.referrer_user_id = p_user_id or r.referred_user_id = p_user_id)
    order by r.attributed_at, r.id limit p_limit
  loop
    if private.try_qualify_referral(v_referral.id) then v_processed := v_processed + 1; end if;
  end loop;
  return v_processed;
end;
$$;
revoke all on function private.reconcile_user_referrals(uuid, integer) from public, anon, authenticated;

create or replace function public.reconcile_my_referrals(p_limit integer default 50)
returns integer language plpgsql volatile security definer set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null or not private.referral_account_is_eligible(v_user_id) then
    raise exception 'eligible student account required' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'invalid referral reconciliation limit' using errcode = '22023';
  end if;
  return private.reconcile_user_referrals(v_user_id, p_limit);
end;
$$;
revoke all on function public.reconcile_my_referrals(integer) from public, anon;
grant execute on function public.reconcile_my_referrals(integer) to authenticated;

create or replace function public.my_referral_summary()
returns table(referral_code text, points_balance bigint, attributed_count bigint, pending_count bigint,
  successful_count bigint, rejected_count bigint, reversed_count bigint, milestone_progress jsonb)
language plpgsql volatile security definer set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid()); v_code text; v_balance bigint; v_attributed bigint;
  v_pending bigint; v_successful bigint; v_rejected bigint; v_reversed bigint;
begin
  if v_user_id is null or not private.referral_account_is_eligible(v_user_id) then
    raise exception 'eligible student account required' using errcode = '42501';
  end if;
  select c.code into v_code from public.student_referral_codes c where c.owner_user_id = v_user_id and c.status = 'active';
  if v_code is null then v_code := public.my_referral_code(); end if;
  select count(*), count(*) filter (where status = 'pending'),
    count(*) filter (where status = 'qualified'), count(*) filter (where status = 'rejected'), count(*) filter (where status = 'reversed')
    into v_attributed, v_pending, v_successful, v_rejected, v_reversed
    from public.student_referrals where referrer_user_id = v_user_id;
  select coalesce(sum(l.points_delta), 0) into v_balance from public.z_points_ledger l where l.student_user_id = v_user_id;
  return query select v_code, v_balance, v_attributed, v_pending, v_successful, v_rejected, v_reversed,
    jsonb_build_array(jsonb_build_object('target', 1, 'completed', least(v_successful, 1)),
      jsonb_build_object('target', 10, 'completed', least(v_successful, 10)),
      jsonb_build_object('target', 25, 'completed', least(v_successful, 25)),
      jsonb_build_object('target', 50, 'completed', least(v_successful, 50)),
      jsonb_build_object('target', 100, 'completed', least(v_successful, 100)));
end;
$$;
revoke all on function public.my_referral_summary() from public, anon;
grant execute on function public.my_referral_summary() to authenticated;

create or replace function public.my_referrals(p_limit integer default 25, p_offset integer default 0)
returns table(referral_id uuid, status text, progress text, attributed_at timestamptz, qualified_at timestamptz,
  points_awarded bigint)
language plpgsql stable security definer set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null or not private.referral_account_is_eligible(v_user_id) then
    raise exception 'eligible student account required' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 50 or p_offset is null or p_offset < 0 or p_offset > 10000 then
    raise exception 'invalid pagination' using errcode = '22023';
  end if;
  return query select r.id, r.status,
    case when r.review_status = 'under_review' then 'under_review'
      when r.status = 'qualified' then 'qualified' when r.status = 'rejected' then 'rejected'
      when r.status = 'reversed' then 'reversed'
      when not exists(select 1 from auth.users u where u.id = r.referred_user_id and u.email_confirmed_at is not null) then 'awaiting_email_confirmation'
      when not exists(select 1 from public.student_verifications v where v.user_id = r.referred_user_id and v.status = 'approved'
        and v.expires_at > statement_timestamp()) then 'awaiting_student_verification'
      when not private.referral_account_is_eligible(r.referred_user_id) then 'awaiting_profile_completion'
      else 'awaiting_processing' end,
    r.attributed_at, r.qualified_at,
    coalesce((select sum(l.points_delta) from public.z_points_ledger l
      where l.referral_id = r.id and l.transaction_type in ('referral_reward', 'reward_reversal')), 0)
    from public.student_referrals r where r.referrer_user_id = v_user_id
    order by r.attributed_at desc, r.id desc limit p_limit offset p_offset;
end;
$$;
revoke all on function public.my_referrals(integer, integer) from public, anon;
grant execute on function public.my_referrals(integer, integer) to authenticated;

create or replace function public.my_z_points_history(p_limit integer default 25, p_offset integer default 0, p_type text default null)
returns table(transaction_id uuid, transaction_type text, points_delta integer, referral_reference text,
  description text, transaction_at timestamptz, running_balance bigint)
language plpgsql stable security definer set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null or not private.referral_account_is_eligible(v_user_id) then
    raise exception 'eligible student account required' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 50 or p_offset is null or p_offset < 0 or p_offset > 10000
    or (p_type is not null and p_type not in ('referral_reward', 'reward_reversal', 'admin_adjustment')) then
    raise exception 'invalid history filters' using errcode = '22023';
  end if;
  return query with ordered as (
    select l.id, l.transaction_type, l.points_delta, l.referral_id, l.reason, l.created_at,
      sum(l.points_delta) over (order by l.created_at, l.id) as balance
    from public.z_points_ledger l where l.student_user_id = v_user_id
  ) select o.id, o.transaction_type, o.points_delta,
      case when o.referral_id is null then null else 'Referral ' || upper(substr(replace(o.referral_id::text, '-', ''), 1, 8)) end,
      case when o.transaction_type = 'referral_reward' then 'Z Points for a qualifying student referral'
        when o.transaction_type = 'reward_reversal' then 'Reversal of a referral reward'
        else coalesce(o.reason, 'Administrator adjustment') end,
      o.created_at, o.balance
    from ordered o where p_type is null or o.transaction_type = p_type
    order by o.created_at desc, o.id desc limit p_limit offset p_offset;
end;
$$;
revoke all on function public.my_z_points_history(integer, integer, text) from public, anon;
grant execute on function public.my_z_points_history(integer, integer, text) to authenticated;

create or replace function public.admin_referral_summary()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_result jsonb;
begin
  if not private.has_role('administrator') then raise exception 'administrator access required' using errcode = '42501'; end if;
  select jsonb_build_object(
    'attributed', (select count(*) from public.student_referrals),
    'pending', (select count(*) from public.student_referrals where status = 'pending'),
    'successful', (select count(*) from public.student_referrals where status = 'qualified'),
    'rejected', (select count(*) from public.student_referrals where status = 'rejected'),
    'reversed', (select count(*) from public.student_referrals where status = 'reversed'),
    'under_review', (select count(*) from public.student_referrals where review_status = 'under_review'),
    'points_issued', (select coalesce(sum(points_delta), 0) from public.z_points_ledger where transaction_type in ('referral_reward', 'admin_adjustment') and points_delta > 0),
    'points_reversed', (select coalesce(-sum(points_delta), 0) from public.z_points_ledger where transaction_type = 'reward_reversal'),
    'outstanding_balance', (select coalesce(sum(points_delta), 0) from public.z_points_ledger)) into v_result;
  return v_result;
end;
$$;
revoke all on function public.admin_referral_summary() from public, anon;
grant execute on function public.admin_referral_summary() to authenticated;

create or replace function public.admin_referrals(p_search text default null, p_status text default null,
  p_from timestamptz default null, p_to timestamptz default null, p_limit integer default 25, p_offset integer default 0)
returns table(referral_id uuid, code_id uuid, code text, code_status text, referrer_user_id uuid, referrer_name text,
  referred_user_id uuid, referred_name text, status text, review_status text, attributed_at timestamptz,
  qualified_at timestamptz, reward_points integer, points_reversed bigint)
language plpgsql stable security definer set search_path = ''
as $$
declare v_search text := nullif(btrim(left(coalesce(p_search, ''), 120)), '');
begin
  if not private.has_role('administrator') then raise exception 'administrator access required' using errcode = '42501'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 or p_offset is null or p_offset < 0 or p_offset > 10000
    or (p_from is not null and p_to is not null and p_from > p_to)
    or (p_status is not null and p_status not in ('pending', 'qualified', 'rejected', 'reversed', 'under_review')) then
    raise exception 'invalid admin referral filters' using errcode = '22023';
  end if;
  return query select r.id, c.id, c.code, c.status, r.referrer_user_id, coalesce(p1.display_name, 'Student account'),
      r.referred_user_id, coalesce(p2.display_name, 'Student account'), r.status, r.review_status,
      r.attributed_at, r.qualified_at, rp.reward_points,
      coalesce((select -sum(l.points_delta) from public.z_points_ledger l
        where l.referral_id = r.id and l.transaction_type = 'reward_reversal'), 0)
    from public.student_referrals r join public.student_referral_codes c on c.id = r.code_id
      left join public.profiles p1 on p1.user_id = r.referrer_user_id
      left join public.profiles p2 on p2.user_id = r.referred_user_id
      left join public.referral_reward_policies rp on rp.id = r.reward_policy_id
    where (p_status is null or r.status = p_status or (p_status = 'under_review' and r.review_status = 'under_review'))
      and (p_from is null or r.attributed_at >= p_from) and (p_to is null or r.attributed_at < p_to)
      and (v_search is null or r.id::text ilike '%' || v_search || '%' or c.code ilike '%' || v_search || '%'
        or p1.display_name ilike '%' || v_search || '%' or p2.display_name ilike '%' || v_search || '%')
    order by r.attributed_at desc, r.id desc limit p_limit offset p_offset;
end;
$$;
revoke all on function public.admin_referrals(text, text, timestamptz, timestamptz, integer, integer) from public, anon;
grant execute on function public.admin_referrals(text, text, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_review_referral(p_referral_id uuid, p_decision text, p_reason text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_ref public.student_referrals%rowtype; v_award public.z_points_ledger%rowtype;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode = '42501'; end if;
  if p_decision not in ('under_review', 'clear', 'confirm_fraud') or char_length(btrim(coalesce(p_reason, ''))) not between 8 and 1000 then
    raise exception 'invalid review decision' using errcode = '22023'; end if;
  select * into v_ref from public.student_referrals r where r.id = p_referral_id for update;
  if not found then raise exception 'referral not found' using errcode = 'P0002'; end if;
  if v_actor in (v_ref.referrer_user_id, v_ref.referred_user_id) then raise exception 'conflicted review is not permitted' using errcode = '42501'; end if;
  if v_ref.status = 'reversed' and p_decision <> 'confirm_fraud' then raise exception 'reversed referral is final' using errcode = '55000'; end if;
  if v_ref.review_status = 'confirmed_fraud' and p_decision = 'confirm_fraud' then return false; end if;
  update public.student_referrals set
    review_status = case p_decision when 'under_review' then 'under_review' when 'clear' then 'cleared' else 'confirmed_fraud' end,
    status = case when p_decision = 'confirm_fraud' and status = 'pending' then 'rejected'
      when p_decision = 'confirm_fraud' and status = 'qualified' then 'reversed' else status end,
    rejected_at = case when p_decision = 'confirm_fraud' and status = 'pending' then statement_timestamp() else rejected_at end,
    reversed_at = case when p_decision = 'confirm_fraud' and status = 'qualified' then statement_timestamp() else reversed_at end,
    reviewed_by = v_actor, reviewed_at = statement_timestamp(), review_reason = btrim(p_reason)
    where id = p_referral_id;
  if p_decision = 'confirm_fraud' then
    select * into v_award from public.z_points_ledger l where l.referral_id = p_referral_id and l.transaction_type = 'referral_reward' for update;
    if found then
      insert into public.z_points_ledger(student_user_id, transaction_type, points_delta, referral_id, policy_id,
        reversal_of, idempotency_key, actor_user_id, reason)
        values (v_award.student_user_id, 'reward_reversal', -v_award.points_delta, p_referral_id, v_award.policy_id,
          v_award.id, 'referral-reversal:' || p_referral_id::text, v_actor, btrim(p_reason))
        on conflict do nothing;
      insert into public.notifications(user_id, kind, title, body, source_event_key, dedupe_key)
        values (v_award.student_user_id, 'system', 'A referral reward was reversed',
          'An administrator reviewed a referral and reversed its reward. Contact support if you need more information.',
          'referral-reversed:' || p_referral_id::text, 'referral-reversed:' || p_referral_id::text)
        on conflict do nothing;
    end if;
  elsif p_decision = 'clear' then
    perform private.try_qualify_referral(p_referral_id);
  end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (v_actor, 'referral.reviewed', 'student_referral', p_referral_id,
      jsonb_build_object('decision', p_decision, 'reason', btrim(p_reason)));
  return true;
end;
$$;
revoke all on function public.admin_review_referral(uuid, text, text) from public, anon;
grant execute on function public.admin_review_referral(uuid, text, text) to authenticated;

create or replace function public.admin_disable_referral_code(p_code_id uuid, p_reason text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_code public.student_referral_codes%rowtype;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 8 and 1000 then raise exception 'reason required' using errcode = '22023'; end if;
  select * into v_code from public.student_referral_codes where id = p_code_id for update;
  if not found then raise exception 'referral code not found' using errcode = 'P0002'; end if;
  if v_actor = v_code.owner_user_id then raise exception 'conflicted code control is not permitted' using errcode = '42501'; end if;
  if v_code.status <> 'active' then return false; end if;
  update public.student_referral_codes set status = 'disabled', disabled_at = statement_timestamp(), disabled_by = v_actor where id = p_code_id;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (v_actor, 'referral.code_disabled', 'student_referral_code', p_code_id, jsonb_build_object('reason', btrim(p_reason)));
  return true;
end;
$$;
revoke all on function public.admin_disable_referral_code(uuid, text) from public, anon;
grant execute on function public.admin_disable_referral_code(uuid, text) to authenticated;

create or replace function public.admin_adjust_z_points(p_student_user_id uuid, p_points integer, p_reason text, p_idempotency_key text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_id uuid; v_existing public.z_points_ledger%rowtype;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode = '42501'; end if;
  if p_student_user_id is null or v_actor = p_student_user_id then raise exception 'self-benefiting adjustment is not permitted' using errcode = '42501'; end if;
  if p_points is null or p_points = 0 or abs(p_points) > 10000 or char_length(btrim(coalesce(p_reason, ''))) not between 8 and 1000
    or p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9._:-]{8,120}$' then
    raise exception 'invalid adjustment' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users u join public.user_roles r on r.user_id = u.id
      where u.id = p_student_user_id and u.deleted_at is null and r.role = 'student') then
    raise exception 'student account required' using errcode = '23503';
  end if;
  insert into public.z_points_ledger(student_user_id, transaction_type, points_delta, idempotency_key, actor_user_id, reason)
    values (p_student_user_id, 'admin_adjustment', p_points, 'admin-adjustment:' || p_idempotency_key, v_actor, btrim(p_reason))
    on conflict (idempotency_key) do nothing returning id into v_id;
  if v_id is null then
    select * into v_existing from public.z_points_ledger l where l.idempotency_key = 'admin-adjustment:' || p_idempotency_key;
    if v_existing.student_user_id <> p_student_user_id or v_existing.points_delta <> p_points or v_existing.actor_user_id <> v_actor then
      raise exception 'idempotency key already used' using errcode = '23505';
    end if;
    return v_existing.id;
  end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (v_actor, 'z_points.adjusted', 'z_points_ledger', v_id,
      jsonb_build_object('student_user_id', p_student_user_id, 'points_delta', p_points, 'reason', btrim(p_reason)));
  return v_id;
end;
$$;
revoke all on function public.admin_adjust_z_points(uuid, integer, text, text) from public, anon;
grant execute on function public.admin_adjust_z_points(uuid, integer, text, text) to authenticated;

create or replace function public.admin_create_referral_reward_policy(p_reward_points integer, p_effective_at timestamptz,
  p_label text, p_reason text)
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := (select auth.uid()); v_version integer;
begin
  if v_actor is null or not private.has_role('administrator') then raise exception 'administrator access required' using errcode = '42501'; end if;
  if p_reward_points is null or p_reward_points not between 1 and 100000 or p_effective_at is null
    or p_effective_at <= statement_timestamp() or char_length(btrim(coalesce(p_label, ''))) not between 4 and 160
    or char_length(btrim(coalesce(p_reason, ''))) not between 8 and 1000 then raise exception 'invalid future policy' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(731548, 71);
  select coalesce(max(version), 0) + 1 into v_version from public.referral_reward_policies;
  insert into public.referral_reward_policies(version, reward_points, effective_at, policy_label, policy_reason, created_by)
    values (v_version, p_reward_points, p_effective_at, btrim(p_label), btrim(p_reason), v_actor);
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (v_actor, 'referral.policy_created', 'referral_reward_policy',
      (select p.id from public.referral_reward_policies p where p.version = v_version),
      jsonb_build_object('version', v_version, 'points', p_reward_points, 'effective_at', p_effective_at, 'reason', btrim(p_reason)));
  return v_version;
end;
$$;
revoke all on function public.admin_create_referral_reward_policy(integer, timestamptz, text, text) from public, anon;
grant execute on function public.admin_create_referral_reward_policy(integer, timestamptz, text, text) to authenticated;

-- The Auth insert trigger makes attribution atomic with account creation. The
-- submitted code is an untrusted hint; this function resolves it to a live code
-- and writes only an immutable, single-level association.
create or replace function private.attribute_new_referral(p_referred_user_id uuid, p_code text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_code public.student_referral_codes%rowtype; v_program_start timestamptz; v_referral_id uuid;
begin
  if p_referred_user_id is null or p_code is null or length(p_code) > 40
    or upper(btrim(p_code)) !~ '^ZEV-[A-F0-9]{16}$' then return false; end if;
  select min(p.effective_at) into v_program_start from public.referral_reward_policies p;
  if v_program_start is null then return false; end if;
  select c.* into v_code from public.student_referral_codes c
    where c.code = upper(btrim(p_code)) and c.status = 'active' for share;
  if not found or not private.referral_account_is_eligible(v_code.owner_user_id) then return false; end if;
  if v_code.owner_user_id = p_referred_user_id then return false; end if;
  if not exists (select 1 from auth.users u where u.id = p_referred_user_id
      and u.created_at >= greatest(v_program_start, statement_timestamp() - interval '10 minutes')
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= statement_timestamp()))
    or not exists (select 1 from public.user_roles r where r.user_id = p_referred_user_id and r.role = 'student') then return false; end if;
  if exists (select 1 from public.student_referrals r where r.referred_user_id = p_referred_user_id) then return false; end if;
  if exists (
    with recursive descendants(user_id) as (
      select r.referred_user_id from public.student_referrals r where r.referrer_user_id = p_referred_user_id
      union all
      select r.referred_user_id from public.student_referrals r join descendants d on d.user_id = r.referrer_user_id
    ) select 1 from descendants d where d.user_id = v_code.owner_user_id
  ) then return false; end if;

  insert into public.student_referrals(code_id, referrer_user_id, referred_user_id)
    values (v_code.id, v_code.owner_user_id, p_referred_user_id)
    on conflict (referred_user_id) do nothing
    returning id into v_referral_id;
  if v_referral_id is null then return false; end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (null, 'referral.attributed', 'student_referral', v_referral_id, '{}'::jsonb);
  insert into public.notifications(user_id, kind, title, body, source_event_key, dedupe_key)
    values (v_code.owner_user_id, 'system', 'A student used your referral code',
      'A new referral is pending. Progress updates will appear as programme requirements are completed.',
      'referral-attributed:' || p_referred_user_id::text, 'referral-attributed:' || p_referred_user_id::text)
    on conflict do nothing;
  perform private.try_qualify_referral(v_referral_id);
  return true;
end;
$$;
revoke all on function private.attribute_new_referral(uuid, text) from public, anon, authenticated;

create or replace function private.referral_auth_signup_trigger()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.attribute_new_referral(new.id, new.raw_user_meta_data ->> 'zevunio_referral_code');
  return new;
end;
$$;
revoke all on function private.referral_auth_signup_trigger() from public, anon, authenticated;
create trigger referral_attribute_on_auth_signup after insert on auth.users
  for each row execute function private.referral_auth_signup_trigger();

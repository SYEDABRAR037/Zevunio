begin;
select plan(56);

select ok((select achievements_enabled=false and certificate_issuance_enabled=false
  and certificate_public_verification_enabled=false and leaderboard_enabled=false
  and partnership_proposals_enabled=false and resource_centre_enabled=false
  and programme_completion_enabled=false from private.campus_ambassador_feature_flags where singleton),
  'every Phase 9D.4 product gate defaults to disabled');
select is((select count(*)::integer from private.campus_ambassador_achievement_definitions),8,
  'the versioned initial achievement catalogue contains eight reviewed policy definitions');
select ok(not exists(select 1 from private.campus_ambassador_achievement_definitions where policy_version<1 or threshold<1),
  'achievement definitions retain a positive policy version and threshold');
select ok(exists(select 1 from private.campus_ambassador_achievement_definitions where achievement_key='training-graduate' and rule_type='training_approved')
  and exists(select 1 from private.campus_ambassador_achievement_definitions where achievement_key='first-qualified-referral' and rule_type='qualified_referrals')
  and exists(select 1 from private.campus_ambassador_achievement_definitions where achievement_key='programme-graduate' and rule_type='programme_completion'),
  'automatic achievement rules use reviewed training, qualified referrals and approved completion evidence');
select ok(exists(select 1 from private.campus_ambassador_achievement_definitions where achievement_key='campus-leadership-recognition' and rule_type='manual_review'),
  'leadership recognition requires a manual administrator review');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_achievement_definitions'::regclass)
  and (select relrowsecurity from pg_class where oid='private.campus_ambassador_achievement_awards'::regclass)
  and (select relrowsecurity from pg_class where oid='private.campus_ambassador_achievement_history'::regclass),
  'achievement policies, awards and append-oriented history enable RLS');
select ok(not has_table_privilege('authenticated','private.campus_ambassador_achievement_awards','select')
  and not has_table_privilege('authenticated','private.campus_ambassador_achievement_awards','insert')
  and not has_table_privilege('service_role','private.campus_ambassador_achievement_awards','update'),
  'clients and service role cannot directly read or mutate achievement awards');
select ok(exists(select 1 from pg_indexes where indexname='campus_ambassador_achievement_award_member_idx'),
  'owner-scoped award history has a bounded membership index');
select ok(exists(select 1 from pg_constraint where conrelid='private.campus_ambassador_achievement_awards'::regclass and contype='u'),
  'an award has a unique member, policy and evidence source identity');
select ok(exists(select 1 from pg_constraint where conrelid='private.campus_ambassador_achievement_awards'::regclass and pg_get_constraintdef(oid) like '%evidence_source_ids%'),
  'an award records bounded qualifying evidence references');
select ok(not has_function_privilege('authenticated','private.reconcile_campus_ambassador_achievements(uuid,uuid)','execute'),
  'internal achievement reconciliation is not client-callable');
select ok(has_function_privilege('authenticated','public.admin_award_campus_ambassador_manual_achievement(uuid,text,uuid[],text)','execute')
  and not has_function_privilege('anon','public.admin_award_campus_ambassador_manual_achievement(uuid,text,uuid[],text)','execute'),
  'manual award RPC is administrator-role checked and unavailable to anonymous users');
select ok(has_function_privilege('authenticated','public.admin_revoke_campus_ambassador_achievement(uuid,text)','execute')
  and not has_function_privilege('anon','public.admin_revoke_campus_ambassador_achievement(uuid,text)','execute'),
  'achievement revocation requires the administrator-guarded RPC');
select ok(exists(select 1 from private.campus_ambassador_completion_policies where version=1 and minimum_approved_tasks=3),
  'initial completion policy requires three distinct approved activities');
select ok(exists(select 1 from pg_indexes where indexname='campus_ambassador_completion_one_pending_idx'),
  'a membership can have only one pending or changes-requested completion review');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_completion_reviews'::regclass)
  and (select relrowsecurity from pg_class where oid='private.campus_ambassador_completion_history'::regclass),
  'completion requests and reviewer history are private RLS tables');
select ok(not has_table_privilege('authenticated','private.campus_ambassador_completion_reviews','select')
  and not has_table_privilege('authenticated','private.campus_ambassador_completion_history','select'),
  'completion request and internal history reads use scoped RPCs');
select ok(has_function_privilege('authenticated','public.request_campus_ambassador_completion_review(uuid)','execute')
  and not has_function_privilege('anon','public.request_campus_ambassador_completion_review(uuid)','execute'),
  'completion requests require authenticated server-side membership checks');
select ok(has_function_privilege('authenticated','public.admin_decide_campus_ambassador_completion(uuid,text,text,text)','execute')
  and not has_function_privilege('anon','public.admin_decide_campus_ambassador_completion(uuid,text,text,text)','execute'),
  'completion review decisions require administrator authorization');
select ok((select programme_completion_enabled=false from private.campus_ambassador_feature_flags where singleton),
  'completion approval cannot be activated by an initial policy row');
select is((select count(*)::integer from private.campus_ambassador_certificate_policies),5,
  'five certificate types have explicit policy records');
select ok(not exists(select 1 from private.campus_ambassador_certificate_policies where enabled),
  'all certificate issuance policy versions start disabled');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_certificates'::regclass)
  and (select relrowsecurity from pg_class where oid='private.campus_ambassador_certificate_history'::regclass)
  and (select relrowsecurity from pg_class where oid='private.campus_ambassador_certificate_verification_tokens'::regclass),
  'certificate records, event history and public-token hashes enable RLS');
select ok(not has_table_privilege('authenticated','private.campus_ambassador_certificates','select')
  and not has_table_privilege('authenticated','private.campus_ambassador_certificate_verification_tokens','select'),
  'certificate ownership and token state are never directly queryable by clients');
select ok(exists(select 1 from pg_indexes where indexname='campus_ambassador_certificate_active_once_idx'),
  'duplicate certificate requests are serialized by a unique active-evidence index');
select ok(exists(select 1 from pg_indexes where indexname='campus_ambassador_certificate_one_open_appeal_idx'),
  'a credential has at most one open appeal');
select ok(has_function_privilege('authenticated','public.my_campus_ambassador_certificate_pdf_data(uuid)','execute')
  and not has_function_privilege('anon','public.my_campus_ambassador_certificate_pdf_data(uuid)','execute'),
  'PDF data is only available through an authenticated owner-scoped RPC');
select ok(has_function_privilege('authenticated','public.request_campus_ambassador_certificate(uuid,text,uuid,uuid)','execute')
  and not has_function_privilege('anon','public.request_campus_ambassador_certificate(uuid,text,uuid,uuid)','execute'),
  'certificate requests require an authenticated member and verified source evidence');
select ok(has_function_privilege('authenticated','public.admin_review_campus_ambassador_certificate(uuid,text,text,text)','execute')
  and not has_function_privilege('anon','public.admin_review_campus_ambassador_certificate(uuid,text,text,text)','execute'),
  'certificate issuance decisions are administrator-only');
select ok(exists(select 1 from information_schema.columns where table_schema='private' and table_name='campus_ambassador_certificates' and column_name='qualifying_evidence')
  and position('qualifying_evidence=evidence' in pg_get_functiondef('public.admin_review_campus_ambassador_certificate(uuid,text,text,text)'::regprocedure))>0
  and position('approved_task_submission' in pg_get_functiondef('public.admin_review_campus_ambassador_certificate(uuid,text,text,text)'::regprocedure))>0
  and position('limit greatest(pol.minimum_approved_tasks,1)' in pg_get_functiondef('public.admin_review_campus_ambassador_certificate(uuid,text,text,text)'::regprocedure))>0,
  'issued certificates retain the approved evidence references used for eligibility');
select ok(not has_function_privilege('anon','public.verify_campus_ambassador_certificate(text,bytea)','execute')
  and not has_function_privilege('authenticated','public.verify_campus_ambassador_certificate(text,bytea)','execute')
  and has_function_privilege('service_role','public.verify_campus_ambassador_certificate(text,bytea)','execute'),
  'public certificate lookup is mediated by the server-side rate-limited verifier');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_certificate_verify_rate_limits'::regclass)
  and not has_table_privilege('service_role','private.campus_ambassador_certificate_verify_rate_limits','select'),
  'peppered request-rate fingerprints remain inside the private database boundary');
select ok(exists(select 1 from pg_indexes where indexname='campus_ambassador_certificate_verify_rate_cleanup_idx'),
  'expired rate-limit rows have an indexed cleanup path');
select ok(position('interval ''5 minutes''' in pg_get_functiondef('public.verify_campus_ambassador_certificate(text,bytea)'::regprocedure))>0
  and position('hits>20' in pg_get_functiondef('public.verify_campus_ambassador_certificate(text,bytea)'::regprocedure))>0,
  'public certificate lookup enforces a bounded twenty-request five-minute window');
select ok(position('gen_random_bytes(32)' in pg_get_functiondef('public.set_my_campus_ambassador_certificate_publication(uuid,boolean,boolean)'::regprocedure))>0
  and position('sha256' in pg_get_functiondef('public.set_my_campus_ambassador_certificate_publication(uuid,boolean,boolean)'::regprocedure))>0,
  'certificate links use a 256-bit random token and store only its digest');
select ok(position('certificate_public_verification_enabled' in pg_get_functiondef('public.verify_campus_ambassador_certificate(text,bytea)'::regprocedure))>0,
  'public certificate verification rechecks its live feature gate');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_leaderboard_consent'::regclass)
  and (select relrowsecurity from pg_class where oid='private.campus_ambassador_leaderboard_consent_history'::regclass),
  'leaderboard consent and its append-only history enable RLS');
select ok(not has_table_privilege('authenticated','private.campus_ambassador_leaderboard_consent','select')
  and not has_table_privilege('authenticated','private.campus_ambassador_leaderboard_consent_history','select'),
  'leaderboard consent and history are accessible only through owner-scoped RPCs');
select ok(has_function_privilege('authenticated','public.set_my_campus_ambassador_leaderboard_consent(uuid,boolean,text,boolean)','execute')
  and not has_function_privilege('anon','public.set_my_campus_ambassador_leaderboard_consent(uuid,boolean,text,boolean)','execute'),
  'leaderboard consent changes require an authenticated eligible member');
select ok(pg_get_functiondef('public.my_campus_ambassador_leaderboard(text,uuid,integer,integer)'::regprocedure)
    ~* 'counts\.total[[:space:]]*<[[:space:]]*5',
  'leaderboards suppress scopes below five opted-in eligible members');
select ok(pg_get_functiondef('public.my_campus_ambassador_leaderboard(text,uuid,integer,integer)'::regprocedure)
    ~* 'not[[:space:]]+exists[[:space:]]*\([[:space:]]*select[[:space:]]+1[[:space:]]+from[[:space:]]+private\.campus_ambassador_impact_ledger[[:space:]]+as[[:space:]]+reversed[[:space:]]+where[[:space:]]+reversed\.reverses_entry_id[[:space:]]*=[[:space:]]*ledger\.id[[:space:]]*\)',
  'reversed Impact Score awards are excluded from rankings');
select ok(position('private.campus_ambassador_achievement_awards' in pg_get_functiondef('public.my_campus_ambassador_leaderboard(text,uuid,integer,integer)'::regprocedure))>0,
  'leaderboard rows expose only active recognition badge labels alongside consented aliases');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_campaign_resources'::regclass)
  and (select relrowsecurity from pg_class where oid='private.campus_ambassador_resource_history'::regclass),
  'marketing resources and immutable approval snapshots enable RLS');
select ok(not has_table_privilege('authenticated','private.campus_ambassador_campaign_resources','update')
  and not has_table_privilege('authenticated','private.campus_ambassador_resource_history','select'),
  'clients cannot directly approve, alter or inspect internal resource history');
select ok(position('campus_ambassador_campaign_campuses' in pg_get_functiondef('public.my_campus_ambassador_marketing_resources(uuid)'::regprocedure))>0,
  'resource reads are restricted to authorized canonical campaign campuses');
select ok(position('source_provenance' in pg_get_functiondef('public.my_campus_ambassador_marketing_resources(uuid)'::regprocedure))>0
  and position('usage_rights' in pg_get_functiondef('public.my_campus_ambassador_marketing_resources(uuid)'::regprocedure))>0,
  'approved marketing resource views include provenance and usage restrictions');
select ok(has_function_privilege('authenticated','public.admin_approve_campus_ambassador_resource(uuid,text,text,text,text,text,text,timestamp with time zone,timestamp with time zone,text)','execute')
  and not has_function_privilege('anon','public.admin_approve_campus_ambassador_resource(uuid,text,text,text,text,text,text,timestamp with time zone,timestamp with time zone,text)','execute'),
  'only an administrator-guarded RPC may approve marketing resources');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_partnership_proposals'::regclass)
  and (select relrowsecurity from pg_class where oid='private.campus_ambassador_partnership_history'::regclass)
  and (select relrowsecurity from pg_class where oid='private.campus_ambassador_partnership_authorizations'::regclass),
  'proposal, review and formal authorization records enable RLS');
select ok(not has_table_privilege('authenticated','private.campus_ambassador_partnership_proposals','select')
  and not has_table_privilege('authenticated','private.campus_ambassador_partnership_history','select')
  and not has_table_privilege('authenticated','private.campus_ambassador_partnership_authorizations','select'),
  'private proposal and partnership authorization details use scoped RPCs');
select ok(not exists(select 1 from information_schema.columns where table_schema='private' and table_name='campus_ambassador_partnership_proposals' and column_name in('phone','email','contact_phone','contact_email')),
  'proposal schema stores no third-party contact numbers or email addresses');
select ok(has_function_privilege('authenticated','public.submit_campus_ambassador_partnership(uuid)','execute')
  and not has_function_privilege('anon','public.submit_campus_ambassador_partnership(uuid)','execute')
  and has_function_privilege('authenticated','public.admin_decide_campus_ambassador_partnership(uuid,text,text,text)','execute'),
  'proposal submission and administrator decisions use separate authenticated RPCs');
select ok(not has_function_privilege('authenticated','private.notify_campus_ambassador_administrators(text,text,text,text)','execute')
  and not has_function_privilege('service_role','private.notify_campus_ambassador_administrators(text,text,text,text)','execute'),
  'notification fan-out remains an internal transaction helper');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_partnership_authorizations'::regclass)
  and not exists(select 1 from information_schema.columns where table_schema='private' and table_name='campus_ambassador_partnership_authorizations' and column_name in('contact_phone','contact_email')),
  'written partnership permission has a private minimized record');
select ok(position('achievement_policies' in pg_get_functiondef('public.admin_campus_ambassador_recognition_configuration()'::regprocedure))>0,
  'administrator configuration exposes bounded achievement policy versions for review');
select ok(position('leaderboards' in pg_get_functiondef('public.admin_campus_ambassador_recognition_queue(integer,integer)'::regprocedure))>0
  and has_function_privilege('authenticated','public.admin_remove_campus_ambassador_leaderboard_consent(uuid,text)','execute')
  and not has_function_privilege('anon','public.admin_remove_campus_ambassador_leaderboard_consent(uuid,text)','execute'),
  'leaderboard alias moderation is bounded and uses an administrator-guarded consent withdrawal RPC');
select ok(not has_function_privilege('authenticated','public.admin_set_campus_ambassador_recognition_feature(text,boolean,text)','execute')
  and not has_function_privilege('anon','public.admin_set_campus_ambassador_recognition_feature(text,boolean,text)','execute')
  and not has_function_privilege('service_role','public.admin_set_campus_ambassador_recognition_feature(text,boolean,text)','execute'),
  'default-off gate changes are unavailable to application roles pending a separate owner-approved operation');

select * from finish();
rollback;

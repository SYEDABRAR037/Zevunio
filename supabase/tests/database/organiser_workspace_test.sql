begin;
select plan(46);

select ok(
  has_function_privilege('authenticated','public.get_organisation_opportunity_summary(uuid)','execute')
  and not has_function_privilege('anon','public.get_organisation_opportunity_summary(uuid)','execute'),
  'only authenticated clients may call the organisation summary RPC'
);
select ok(
  (select prosecdef and proconfig @> array['search_path=""']
   from pg_proc where oid='public.get_organisation_opportunity_summary(uuid)'::regprocedure),
  'organisation summary uses a pinned search path and explicit membership authorization'
);

set local role anon;
select throws_ok(
  $$select * from public.get_organisation_opportunity_summary('30000000-0000-4000-8000-000000000001')$$,
  '42501', null,
  'anonymous users cannot read organisation summary data'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000004';
select ok(
  (select position('public.organisations' in pg_get_functiondef('private.is_verified_organisation(uuid)'::regprocedure)) > 0
     and position('public.organiser_verifications' in pg_get_functiondef('private.is_verified_organisation(uuid)'::regprocedure)) > 0),
  'verified organisation status is joined to its canonical organisation row'
);
select ok(
  private.is_verified_organisation('30000000-0000-4000-8000-000000000001'),
  'an approved canonical synthetic organisation remains verified'
);
select ok(
  not private.is_verified_organisation('30000000-0000-4000-8000-000000000099'),
  'a missing canonical organisation cannot receive verified status'
);
select ok(
  position('public.organisations' in pg_get_functiondef('private.notify_organiser_verification_transition()'::regprocedure)) > 0
  and position('if v_name is null then return new; end if;' in pg_get_functiondef('private.notify_organiser_verification_transition()'::regprocedure)) > 0
  and position('from public.organisation_members m' in pg_get_functiondef('private.notify_organiser_verification_transition()'::regprocedure)) > 0
  and position('m.organisation_id=new.organisation_id' in pg_get_functiondef('private.notify_organiser_verification_transition()'::regprocedure)) > 0,
  'an orphan verification cannot send an organisation status notice without a canonical organisation and current members'
);
select ok(
  not private.is_organisation_member('30000000-0000-4000-8000-000000000099',array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]),
  'a missing organisation cannot create membership or ownership capability'
);
select throws_ok(
  $$select * from public.get_organisation_opportunity_summary('30000000-0000-4000-8000-000000000099')$$,
  '42501', 'organisation membership required',
  'a missing organisation cannot expose private analytics'
);
select throws_ok(
  $$select * from public.create_organisation_invitation('30000000-0000-4000-8000-000000000099','qa-invite@example.invalid','viewer'::public.organisation_permission)$$,
  '42501', 'organisation owner or administrator required',
  'a missing organisation cannot create invitations'
);
select throws_ok(
  $$select public.update_organisation_profile('30000000-0000-4000-8000-000000000099','Synthetic missing organisation',null,'','Maharashtra','Pune')$$,
  '42501', 'organisation owner or administrator required',
  'a missing organisation cannot be managed or owned through the profile RPC'
);
select throws_ok(
  $$select public.save_organiser_opportunity_draft_v2('30000000-0000-4000-8000-000000000099',null,'{"title":"Synthetic draft"}'::jsonb)$$,
  '42501', 'opportunity editor permission required',
  'a missing organisation cannot create an opportunity draft'
);
select is(
  (select count(*)::integer from public.organisation_members where organisation_id='30000000-0000-4000-8000-000000000099'),
  0,
  'denied missing-organisation operations persist no membership or ownership'
);
select is(
  (select count(*)::integer from public.opportunities where organisation_id='30000000-0000-4000-8000-000000000099'),
  0,
  'denied missing-organisation operations persist no listings'
);
select ok(
  (select total_count > 0 and published_count > 0
   from public.get_organisation_opportunity_summary('30000000-0000-4000-8000-000000000001')),
  'an organisation member receives actual aggregate counts for their own listings'
);
select throws_ok(
  $$select * from public.get_organisation_opportunity_summary('30000000-0000-4000-8000-000000000003')$$,
  '42501', 'organisation membership required',
  'a member cannot read another organisation summary'
);
select ok(
  not has_function_privilege('authenticated','public.save_organiser_opportunity_draft(uuid,uuid,jsonb,boolean)','execute'),
  'the legacy boolean publication RPC is not callable by authenticated clients'
);
select is(
  (select pronargdefaults from pg_proc where oid='public.save_organiser_opportunity_draft_v2(uuid,uuid,jsonb)'::regprocedure),
  2::smallint,
  'new draft RPC permits an omitted opportunity ID but still validates a payload'
);
reset role;

-- Model a pre-existing approved orphan in this rollback-only synthetic test.
-- Replica mode is limited to the fixture insert so its normal FK is not weakened.
set local session_replication_role = replica;
insert into public.organiser_verifications(organisation_id,status,submitted_at,reviewed_at,expires_at)
values('30000000-0000-4000-8000-000000000099','approved',statement_timestamp(),statement_timestamp(),
       statement_timestamp()+interval '1 year');
set local session_replication_role = origin;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000004';
select ok(
  not private.is_verified_organisation('30000000-0000-4000-8000-000000000099'),
  'an approved orphan verification cannot grant verified organisation access'
);
select ok(
  not private.is_organisation_member('30000000-0000-4000-8000-000000000099',array['owner','admin','publisher','editor','viewer']::public.organisation_permission[]),
  'an approved orphan verification cannot grant membership or ownership'
);
select throws_ok(
  $$select * from public.get_organisation_opportunity_summary('30000000-0000-4000-8000-000000000099')$$,
  '42501', 'organisation membership required',
  'an approved orphan verification cannot expose private organisation analytics'
);
select throws_ok(
  $$select * from public.create_organisation_invitation('30000000-0000-4000-8000-000000000099','qa-invite@example.invalid','viewer'::public.organisation_permission)$$,
  '42501', 'organisation owner or administrator required',
  'an approved orphan verification cannot manage invitations'
);
select throws_ok(
  $$select public.update_organisation_profile('30000000-0000-4000-8000-000000000099','Synthetic orphan organisation',null,'','Maharashtra','Pune')$$,
  '42501', 'organisation owner or administrator required',
  'an approved orphan verification cannot access organisation management'
);
select throws_ok(
  $$select public.save_organiser_opportunity_draft_v2('30000000-0000-4000-8000-000000000099',null,'{"title":"Synthetic orphan draft"}'::jsonb)$$,
  '42501', 'opportunity editor permission required',
  'an approved orphan verification cannot publish or draft opportunities'
);
reset role;
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000007';
select throws_ok(
  $$select public.revoke_organisation_verification('30000000-0000-4000-8000-000000000099','synthetic_orphan_test')$$,
  '23503', null,
  'an orphan verification cannot be updated through the reviewer RPC while the canonical foreign key is unresolved'
);
reset role;
select ok(
  (select status='approved' from public.organiser_verifications where organisation_id='30000000-0000-4000-8000-000000000099')
  and not exists(select 1 from public.notifications
    where dedupe_key like 'organisation-verification:30000000-0000-4000-8000-000000000099:%'),
  'the failed orphan transition preserves its status and emits no confidential organisation notification'
);

select ok(
  has_column_privilege('authenticated','public.organiser_verifications','official_email','select')
  and has_column_privilege('authenticated','public.organiser_verifications','representative_name','select')
  and has_column_privilege('authenticated','public.organiser_verifications','representative_role','select'),
  'organisation contact fields have narrow column grants for RLS-scoped member reads'
);
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000004';
select is(
  (select count(*)::integer from public.organiser_verifications where organisation_id='30000000-0000-4000-8000-000000000001'),
  1,
  'an organisation owner can read their own verification details'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000008';
select is(
  (select count(*)::integer from public.organiser_verifications where organisation_id='30000000-0000-4000-8000-000000000001'),
  0,
  'another organisation owner cannot read those verification details'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000008';
select lives_ok(
  $$select public.get_organisation_opportunity_summary('30000000-0000-4000-8000-000000000003')$$,
  'another organisation owner can read their own aggregate summary'
);
reset role;

select ok(
  not has_table_privilege('authenticated','private.organisation_analytics_event_receipts','select')
  and not has_table_privilege('authenticated','private.organisation_analytics_event_receipts','insert'),
  'analytics idempotency and rate-limit receipts stay inaccessible to API users'
);
select throws_ok(
  $$insert into private.organisation_analytics_event_receipts(event_id,actor_id,opportunity_id,metric,bucket_start)
    values('70000000-0000-4000-8000-000000000113','10000000-0000-4000-8000-000000000001',
      '50000000-0000-4000-8000-000000000001',null,statement_timestamp())$$,
  '23514', null,
  'analytics deduplication receipts require a supported non-null metric'
);
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select throws_ok(
  $$select public.record_opportunity_analytics('50000000-0000-4000-8000-000000000001',null,'70000000-0000-4000-8000-000000000114')$$,
  '42501', 'eligible student access required',
  'analytics RPC rejects a null metric before attempting to insert a receipt'
);
select ok(public.record_opportunity_analytics(
  '50000000-0000-4000-8000-000000000001','detail_view','70000000-0000-4000-8000-000000000111'),
  'an eligible verified student records an aggregate opportunity view'
);
select is(public.record_opportunity_analytics(
  '50000000-0000-4000-8000-000000000001','detail_view','70000000-0000-4000-8000-000000000112'),
  false,
  'a second view by the same account in one ten-minute window is deduplicated'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000006';
select lives_ok(
  $$select public.moderate_opportunity_submission('51000000-0000-4000-8000-000000000001',true,'Synthetic reviewer approval')$$,
  'an authorised reviewer can approve a pending student-submitted opportunity without an organisation'
);
select is(
  (select status::text from public.opportunities where id='50000000-0000-4000-8000-000000000005'),
  'published',
  'approved student-submitted opportunity is persisted as published'
);
select is(
  (select status::text from public.opportunity_submissions where id='51000000-0000-4000-8000-000000000001'),
  'published',
  'student submission and opportunity publication are persisted together'
);
reset role;

select ok(
  has_function_privilege('authenticated','public.attach_organiser_opportunity_banner(uuid,text,text)','execute')
  and not has_function_privilege('anon','public.attach_organiser_opportunity_banner(uuid,text,text)','execute'),
  'only authenticated organisation members may attach a draft banner'
);
select ok(
  (select prosecdef and proconfig @> array['search_path=""']
   from pg_proc where oid='public.attach_organiser_opportunity_banner(uuid,text,text)'::regprocedure),
  'banner attachment is a restricted definer routine with a pinned search path'
);
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000004';
insert into public.opportunities(
  id,title,description,organisation_id,category_id,created_by,status,participation_format,country_code,
  registration_deadline,registration_url,participation_mode
) values (
  '50000000-0000-4000-8000-000000000010','Synthetic private banner draft','A disposable draft for organisation media authorization tests.',
  '30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000004','draft','online','IN',now()+interval '30 days',
  'https://registration.example.invalid/banner-test','individual'
);
insert into storage.objects(bucket_id,name,owner,owner_id,metadata)
values('opportunity-banners','30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000120.webp',
  '10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000004','{"mimetype":"image/webp","size":42}'::jsonb);
insert into storage.objects(bucket_id,name,owner,owner_id,metadata)
values('opportunity-banners','30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000121.webp',
  '10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000004','{"mimetype":"image/webp","size":"unknown"}'::jsonb);
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000004';
select is(
  public.attach_organiser_opportunity_banner(
    '50000000-0000-4000-8000-000000000010',
    '30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000120.webp',
    'Synthetic event poster with purple geometric shapes'
  ),
  null::text,
  'a current organisation editor can attach a processed image to its own draft'
);
select is(
  (select banner_alt_text from public.opportunities where id='50000000-0000-4000-8000-000000000010'),
  'Synthetic event poster with purple geometric shapes',
  'the accessible image description is persisted with the banner'
);
select is(
  public.attach_organiser_opportunity_banner(
    '50000000-0000-4000-8000-000000000010','',''
  ),
  '30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000120.webp',
  'an organisation editor can detach a banner from its own draft'
);
select throws_ok(
  $$select public.attach_organiser_opportunity_banner(
    '50000000-0000-4000-8000-000000000010',
    '30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000121.webp',
    'Malformed storage metadata test'
  )$$,
  'P0001', 'processed banner object is unavailable',
  'malformed Storage metadata fails closed without a cast error'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000008';
select throws_ok(
  $$select public.attach_organiser_opportunity_banner(
    '50000000-0000-4000-8000-000000000010',
    '30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000120.webp',
    'Cross organisation access attempt'
  )$$,
  '42501', 'an editable organisation draft is required',
  'another organisation member cannot attach media to a foreign draft'
);
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000004';
select throws_ok(
  $$select public.attach_organiser_opportunity_banner(
    '50000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000120.webp',
    'Published listing cannot change media'
  )$$,
  '42501', 'an editable organisation draft is required',
  'published media cannot be altered outside a reviewed revision'
);
reset role;
select * from finish();
rollback;

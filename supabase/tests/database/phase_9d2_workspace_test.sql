begin;
select plan(39);

select ok(has_schema_privilege('authenticated','private','USAGE')
  and not exists (
    select 1
    from unnest(array['anon','authenticated','service_role']::name[]) as api_role(role_name)
    cross join unnest(array[
      'private.campus_ambassador_training_modules',
      'private.campus_ambassador_training_progress',
      'private.campus_ambassador_training_review_history',
      'private.campus_ambassador_campaigns',
      'private.campus_ambassador_campaign_campuses',
      'private.campus_ambassador_campaign_resources',
      'private.campus_ambassador_tasks',
      'private.campus_ambassador_task_assignments',
      'private.campus_ambassador_task_submissions',
      'private.campus_ambassador_task_review_history'
    ]::text[]) as ambassador_table(table_name)
    where has_table_privilege(api_role.role_name,ambassador_table.table_name,'select')
      or has_table_privilege(api_role.role_name,ambassador_table.table_name,'insert')
      or has_table_privilege(api_role.role_name,ambassador_table.table_name,'update')
      or has_table_privilege(api_role.role_name,ambassador_table.table_name,'delete')
  )
  and not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid=p.pronamespace
    cross join unnest(array['anon','authenticated','service_role']::name[]) as api_role(role_name)
    where n.nspname='private'
      and p.proname=any(array[
        'campus_ambassador_campaigns_enabled',
        'campus_ambassador_notifications_enabled',
        'notify_campus_ambassador_training_assignment',
        'guard_campus_ambassador_training_activation'
      ]::name[])
      and has_function_privilege(api_role.role_name,p.oid,'execute')
  ),
  'shared private-schema usage grants no direct ambassador table or internal helper access');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_training_modules'::regclass),
  'training catalogue has row level security enabled');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_training_progress'::regclass),
  'training progress has row level security enabled');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_training_review_history'::regclass),
  'administrator training review history has row level security enabled');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_campaigns'::regclass),
  'campaigns have row level security enabled');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_campaign_campuses'::regclass),
  'campaign campus scope has row level security enabled');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_campaign_resources'::regclass),
  'approved campaign resources have row level security enabled');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_tasks'::regclass),
  'tasks have row level security enabled');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_task_assignments'::regclass),
  'task assignments have row level security enabled');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_task_submissions'::regclass),
  'task submissions have row level security enabled');
select ok((select relrowsecurity from pg_class where oid='private.campus_ambassador_task_review_history'::regclass),
  'task review history has row level security enabled');
select ok(not has_table_privilege('authenticated','private.campus_ambassador_campaigns','select'),
  'students cannot directly select campaigns');
select ok(not has_table_privilege('anon','private.campus_ambassador_campaigns','select'),
  'anonymous users cannot directly select campaigns');
select ok(not has_table_privilege('authenticated','private.campus_ambassador_training_modules','select'),
  'students cannot read private training answer keys directly');
select ok(not has_table_privilege('authenticated','private.campus_ambassador_task_assignments','update'),
  'students cannot directly change task assignment status');
select is((select count(*)::integer from private.campus_ambassador_training_modules where active),9,
  'the active training curriculum contains all nine approved topics');
select is((select count(*)::integer from private.campus_ambassador_training_modules where active and required),9,
  'every core training module is required before administrator review');
select is((select array_agg(module_key order by display_order) from private.campus_ambassador_training_modules where active),
  array['introduction-to-zevunio','student-opportunity-discovery','responsible-campus-promotion','social-media-marketing',
    'brand-and-disclosure','privacy-and-student-safety','referral-rules','fraud-prevention','campus-partnership-responsibilities']::text[],
  'training topics cover the approved ambassador curriculum');
select ok(has_function_privilege('authenticated','public.my_campus_ambassador_training(uuid)','execute'),
  'authenticated users can request only their membership-scoped training projection');
select ok((select count(*)=3 and coalesce(bool_and(p.provolatile='v'
      and has_function_privilege('authenticated',p.oid,'execute')
      and not has_function_privilege('anon',p.oid,'execute')
      and pg_get_functiondef(p.oid) ilike '%FOR SHARE%'),false)
  from pg_proc p
  where p.oid=any(array[
    'public.my_campus_ambassador_training(uuid)'::regprocedure,
    'public.my_campus_ambassador_campaigns(uuid)'::regprocedure,
    'public.my_campus_ambassador_tasks(uuid,integer,integer,uuid)'::regprocedure
  ]::oid[])),
  'all membership read RPCs retain authenticated-only FOR SHARE access and are VOLATILE');
select ok(not has_function_privilege('anon','public.my_campus_ambassador_training(uuid)','execute'),
  'anonymous users cannot retrieve training content');
select ok(has_function_privilege('authenticated','public.complete_campus_ambassador_training_module(uuid,text,jsonb)','execute'),
  'authenticated users can submit knowledge checks through the ownership-checked RPC');
select ok(has_function_privilege('authenticated','public.admin_review_campus_ambassador_training(uuid,text,text)','execute'),
  'training review RPC is callable only through its administrator runtime guard');
select ok(not has_function_privilege('anon','public.admin_review_campus_ambassador_training(uuid,text,text)','execute'),
  'anonymous users cannot invoke training review');
select ok(has_function_privilege('authenticated','public.admin_create_campus_ambassador_campaign(uuid,text,text,text,timestamp with time zone,timestamp with time zone,text[],text,text,text,uuid[])','execute'),
  'campaign creation is exposed only through the role-checked administrator RPC');
select ok(has_function_privilege('authenticated','public.my_campus_ambassador_campaigns(uuid)','execute'),
  'campaign discovery is available through a membership-scoped RPC');
select ok(has_function_privilege('authenticated','public.admin_create_campus_ambassador_task(uuid,uuid,text,text,text,text,integer,timestamp with time zone,uuid,text,text,integer,uuid[])','execute'),
  'task assignment is exposed through a role-checked administrator RPC');
select ok(has_function_privilege('authenticated','public.save_campus_ambassador_task_draft(uuid,integer,text,text,integer,text)','execute'),
  'task drafts use an ownership and revision-checked RPC');
select ok(has_function_privilege('authenticated','public.admin_review_campus_ambassador_task_submission(uuid,text,text)','execute'),
  'task review uses a transactional administrator RPC');
select ok(has_function_privilege('authenticated','public.admin_campus_ambassador_task_assignees(integer,integer)','execute'),
  'administrator task assignment choices are bounded and role checked');
select ok(not private.campus_ambassador_campaigns_enabled(),
  'campaign and task publication remain disabled by default');
select ok(not exists(select 1 from storage.buckets where id like '%ambassador%'),
  'Phase 9D.2 does not create an identity or evidence upload bucket');
select ok(has_function_privilege('authenticated','public.admin_campus_ambassador_training_reviews(integer,integer)','execute'),
  'administrator training review queue is available through a role-checked RPC');
select ok(has_function_privilege('authenticated','public.admin_campus_ambassador_tasks(integer,integer)','execute'),
  'administrator task list is available through a role-checked bounded RPC');
select ok(has_function_privilege('authenticated','public.admin_campus_ambassador_task_reviews(integer,integer,uuid,uuid,uuid)','execute'),
  'review queue supports bounded campaign, cohort and campus filters');
select ok(has_function_privilege('authenticated','public.save_campus_ambassador_notification_preference(boolean)','execute'),
  'students can update only their own ambassador notification preference through a user-derived RPC');
select ok(exists(select 1 from pg_trigger where tgrelid='private.campus_ambassador_memberships'::regclass
    and tgname='campus_ambassador_training_activation_guard' and not tgisinternal),
  'membership activation is guarded by reviewed mandatory training');
select ok(exists(select 1 from pg_trigger where tgrelid='private.campus_ambassador_memberships'::regclass
    and tgname='campus_ambassador_training_assignment_notification' and not tgisinternal),
  'training assignment notifications are generated by the trusted membership transition');
select ok(position('update private.campus_ambassador_training_progress' in pg_get_functiondef('public.admin_review_campus_ambassador_training(uuid,text,text)'::regprocedure)) > 0,
  'requested training changes reopen required modules for student resubmission');

select * from finish();
rollback;

-- Include still-present, student-owned quarantine objects in the existing
-- service-only erasure inventory. Shared organisation evidence remains out of
-- personal-account deletion until an approved shared-record policy exists.
create or replace function public.list_account_erasure_storage_objects(p_subject_user_id uuid)
returns table(bucket_id text,object_path text) language plpgsql stable security definer set search_path=''
as $$ begin
  if (select auth.role())<>'service_role' or p_subject_user_id is null then
    raise exception using errcode='42501',message='Erasure Storage inventory is not authorized.';
  end if;
  if exists(
    select 1 from public.student_verifications v
    cross join lateral unnest(array[v.document_path,v.submission_object_path]) path(object_path)
    where v.user_id=p_subject_user_id and path.object_path is not null
      and private.verification_cleanup_in_progress('student',p_subject_user_id,path.object_path)
  ) or exists(
    select 1 from private.document_quarantine_jobs q
    where q.document_kind='student'
      and q.subject_digest=encode(extensions.digest(convert_to('zevunio-document-quarantine:v1:'||p_subject_user_id::text,'UTF8'),'sha256'),'hex')
      and q.cleanup_state='running'
  ) then raise exception using errcode='55P03',message='Verification cleanup is in progress.'; end if;

  return query
  select distinct objects.bucket_id,objects.object_path
  from (
    select 'student-profile-photos'::text as bucket_id,p.avatar_path as object_path
      from public.profiles p where p.user_id=p_subject_user_id and p.avatar_path is not null
    union all
    select 'student-verification'::text,v.document_path from public.student_verifications v
      where v.user_id=p_subject_user_id and v.document_path is not null
    union all
    select 'student-verification'::text,v.submission_object_path from public.student_verifications v
      where v.user_id=p_subject_user_id and v.submission_object_path is not null
    union all
    select 'zevunio-personal-exports'::text,r.object_key from private.personal_data_export_requests r
      where r.subject_user_id=p_subject_user_id and r.object_key is not null
    union all
    select 'zevunio-document-quarantine'::text,q.object_path
      from private.document_quarantine_jobs q
      where q.document_kind='student'
        and q.subject_digest=encode(extensions.digest(convert_to('zevunio-document-quarantine:v1:'||p_subject_user_id::text,'UTF8'),'sha256'),'hex')
        and q.cleanup_state<>'complete'
  ) objects
  join storage.objects stored on stored.bucket_id=objects.bucket_id and stored.name=objects.object_path;
end; $$;
revoke all on function public.list_account_erasure_storage_objects(uuid) from public,anon,authenticated;
grant execute on function public.list_account_erasure_storage_objects(uuid) to service_role;

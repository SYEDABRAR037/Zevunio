-- Student posters are uploaded through a trusted server after image decoding
-- and re-encoding. The private bucket remains unwritable through the public
-- Storage API for students.
drop policy opportunity_banner_read_verified_student on storage.objects;
create policy opportunity_banner_read_verified_student on storage.objects for select to authenticated using(
  bucket_id='opportunity-banners' and (
    private.can_review()
    or (private.can_discover_opportunities() and exists(
      select 1 from public.opportunities o where o.banner_path=name and o.status='published'
        and o.registration_deadline>statement_timestamp() and (o.ends_at is null or o.ends_at>statement_timestamp())
        and private.is_student_eligible_for_opportunity(o.id)
        and ((o.organisation_id is not null and private.is_verified_organisation(o.organisation_id))
          or (o.organisation_id is null and o.source_url is not null))
    ))
    or exists(
      select 1 from public.opportunities o join public.opportunity_submissions s on s.opportunity_id=o.id
      where o.banner_path=name and o.created_by=(select auth.uid()) and s.submitter_id=(select auth.uid())
        and o.status='pending_review' and s.status='pending_review'
    )
  )
);

create or replace function public.attach_student_submission_banner(p_opportunity_id uuid,p_banner_path text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_user_id uuid:=(select auth.uid());
begin
  if v_user_id is null or not private.can_discover_opportunities()
    or p_banner_path !~ ('^'||v_user_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$') then
    raise exception 'student poster attachment is not authorized' using errcode='42501';
  end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='opportunity-banners' and o.name=p_banner_path
      and o.metadata->>'mimetype'='image/webp') then
    raise exception 'processed poster object is unavailable';
  end if;
  update public.opportunities o set banner_path=p_banner_path
    from public.opportunity_submissions s
    where o.id=p_opportunity_id and s.opportunity_id=o.id and s.submitter_id=v_user_id
      and o.created_by=v_user_id and o.organisation_id is null and o.status='pending_review'
      and s.status='pending_review' and o.banner_path is null;
  if not found then raise exception 'pending student submission is unavailable'; end if;
end; $$;
revoke all on function public.attach_student_submission_banner(uuid,text) from public,anon;
grant execute on function public.attach_student_submission_banner(uuid,text) to authenticated;

comment on function public.attach_student_submission_banner(uuid,text) is
  'Attaches a server-sanitized private banner only to the current student’s own pending submission.';

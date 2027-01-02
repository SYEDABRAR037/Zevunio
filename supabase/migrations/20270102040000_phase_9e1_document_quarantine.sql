-- Durable private quarantine metadata for server-validated verification images.
-- Object bytes remain in private Storage. Browser/API roles have no table or RPC access.

do $$
begin
  if exists(select 1 from storage.buckets where id='zevunio-document-quarantine'
    and (public or file_size_limit<>5242880 or allowed_mime_types is distinct from array['image/jpeg']::text[])) then
    raise exception 'The document quarantine bucket configuration does not match the required private JPEG policy';
  end if;
  insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('zevunio-document-quarantine','zevunio-document-quarantine',false,5242880,array['image/jpeg'])
  on conflict(id) do nothing;
end;
$$;

create table private.document_quarantine_jobs (
  id uuid primary key,
  subject_digest text not null check(subject_digest ~ '^[a-f0-9]{64}$'),
  document_kind text not null check(document_kind in ('student','organisation')),
  object_path text not null unique check(object_path ~ '^pending/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$'),
  state text not null default 'uploading' check(state in ('uploading','quarantined','scanning','promoted','rejected')),
  created_at timestamptz not null default statement_timestamp(),
  cleanup_after timestamptz not null default statement_timestamp()+interval '24 hours',
  cleanup_state text not null default 'pending' check(cleanup_state in ('pending','running','retryable','complete')),
  cleanup_attempts integer not null default 0 check(cleanup_attempts between 0 and 1000),
  cleanup_next_attempt_at timestamptz not null default statement_timestamp(),
  cleanup_lease_token uuid,
  cleanup_lease_until timestamptz,
  check(cleanup_after >= created_at),
  check((cleanup_state='running')=(cleanup_lease_token is not null and cleanup_lease_until is not null))
);
create index document_quarantine_cleanup_idx
  on private.document_quarantine_jobs(cleanup_next_attempt_at,cleanup_after,id)
  where cleanup_state in ('pending','retryable','running');
alter table private.document_quarantine_jobs enable row level security;
revoke all on private.document_quarantine_jobs from public,anon,authenticated,service_role;

create or replace function public.begin_document_quarantine(
  p_id uuid,p_subject_digest text,p_document_kind text,p_object_path text
) returns boolean language plpgsql volatile security definer set search_path=''
as $$
begin
  if (select auth.role())<>'service_role' or p_id is null
    or p_subject_digest !~ '^[a-f0-9]{64}$'
    or p_document_kind not in ('student','organisation')
    or p_object_path <> 'pending/'||p_id::text||'.jpg' then
    raise exception using errcode='42501',message='Document quarantine request is not authorized.';
  end if;
  insert into private.document_quarantine_jobs(id,subject_digest,document_kind,object_path)
    values(p_id,p_subject_digest,p_document_kind,p_object_path)
    on conflict(id) do nothing;
  return found;
end;
$$;
revoke all on function public.begin_document_quarantine(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.begin_document_quarantine(uuid,text,text,text) to service_role;

create or replace function public.advance_document_quarantine(p_id uuid,p_state text)
returns boolean language plpgsql volatile security definer set search_path=''
as $$
declare current_state text;
begin
  if (select auth.role())<>'service_role' or p_id is null then
    raise exception using errcode='42501',message='Document quarantine request is not authorized.';
  end if;
  select j.state into current_state from private.document_quarantine_jobs j where j.id=p_id for update;
  if not found then return false; end if;
  if (current_state='uploading' and p_state='quarantined')
    or (current_state='quarantined' and p_state='scanning')
    or (current_state='scanning' and p_state in ('promoted','rejected')) then
    update private.document_quarantine_jobs set state=p_state where id=p_id;
    return true;
  end if;
  return current_state=p_state;
end;
$$;
revoke all on function public.advance_document_quarantine(uuid,text) from public,anon,authenticated;
grant execute on function public.advance_document_quarantine(uuid,text) to service_role;

create or replace function public.claim_document_quarantine_cleanup(p_limit integer)
returns table(item_id uuid,object_path text,claim_token uuid)
language plpgsql volatile security definer set search_path=''
as $$
begin
  if (select auth.role())<>'service_role' or p_limit is null or p_limit<1 or p_limit>100 then
    raise exception using errcode='42501',message='Document quarantine cleanup is not authorized.';
  end if;
  return query
  with due as (
    select j.id from private.document_quarantine_jobs j
    where j.cleanup_state in ('pending','retryable','running')
      and j.cleanup_next_attempt_at<=statement_timestamp()
      and (j.cleanup_state<>'running' or j.cleanup_lease_until<=statement_timestamp())
      and ((j.state in ('promoted','rejected')) or j.cleanup_after<=statement_timestamp())
    order by j.cleanup_next_attempt_at,j.cleanup_after,j.id
    for update skip locked limit p_limit
  ), claimed as (
    update private.document_quarantine_jobs j
    set cleanup_state='running',cleanup_lease_token=gen_random_uuid(),
      cleanup_lease_until=statement_timestamp()+interval '5 minutes'
    from due where j.id=due.id
    returning j.id,j.object_path,j.cleanup_lease_token
  ) select c.id,c.object_path,c.cleanup_lease_token from claimed c;
end;
$$;
revoke all on function public.claim_document_quarantine_cleanup(integer) from public,anon,authenticated;
grant execute on function public.claim_document_quarantine_cleanup(integer) to service_role;

create or replace function public.finish_document_quarantine_cleanup(p_id uuid,p_claim_token uuid,p_success boolean)
returns boolean language plpgsql volatile security definer set search_path=''
as $$
declare changed integer;
begin
  if (select auth.role())<>'service_role' or p_id is null or p_claim_token is null then
    raise exception using errcode='42501',message='Document quarantine cleanup is not authorized.';
  end if;
  if p_success is true then
    update private.document_quarantine_jobs set cleanup_state='complete',cleanup_attempts=least(cleanup_attempts+1,1000),
      cleanup_lease_token=null,cleanup_lease_until=null
      where id=p_id and cleanup_state='running' and cleanup_lease_token=p_claim_token
        and cleanup_lease_until>statement_timestamp();
  else
    update private.document_quarantine_jobs set cleanup_state='retryable',cleanup_attempts=least(cleanup_attempts+1,1000),
      cleanup_next_attempt_at=statement_timestamp()+make_interval(secs=>least(86400,60*(2^least(cleanup_attempts,10))::integer)),
      cleanup_lease_token=null,cleanup_lease_until=null
      where id=p_id and cleanup_state='running' and cleanup_lease_token=p_claim_token
        and cleanup_lease_until>statement_timestamp();
  end if;
  get diagnostics changed=row_count;
  return changed=1;
end;
$$;
revoke all on function public.finish_document_quarantine_cleanup(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.finish_document_quarantine_cleanup(uuid,uuid,boolean) to service_role;

-- Preserve existing FK cascades for already-authorized, trusted deletions.
-- Before DELETE, NEW is NULL. Returning it suppresses the child-row delete
-- and can leave orphan verification records that pg_restore rejects (23503).
-- No changes to RLS, grants, foreign keys, review decisions or production gates.
-- No data repair or deletion is performed by this migration.

create or replace function private.guard_student_verification()
returns trigger language plpgsql set search_path = ''
as $$ begin
  if auth.uid() is null then
    -- DELETE has no NEW tuple. Returning it silently cancels FK cascades.
    if tg_op = 'DELETE' then
      if current_user not in ('postgres', 'supabase_admin', 'service_role', 'supabase_auth_admin') then
        raise exception 'verification rows cannot be deleted by application users' using errcode = '42501';
      end if;
      return old;
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.user_id <> (select auth.uid()) or new.status <> 'pending_review' or new.reviewed_at is not null
       or new.reviewed_by is not null or new.expires_at is not null then
      raise exception 'verification submissions must be pending and self-owned';
    end if;
    new.submitted_at := statement_timestamp();
    new.retention_delete_at := statement_timestamp() + interval '30 days';
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if private.can_review() and ((old.status = 'pending_review' and new.status in ('approved','rejected')) or (old.status = 'approved' and new.status = 'revoked')) then
      return new;
    end if;
    if new.status is distinct from old.status
       and not (old.status in ('not_submitted','rejected','expired') and new.status = 'pending_review') then
      raise exception 'verification decisions and expiry are reviewer-managed';
    end if;
    if new.user_id <> old.user_id or new.reviewed_at is distinct from old.reviewed_at or new.reviewed_by is distinct from old.reviewed_by
       or new.expires_at is distinct from old.expires_at or new.rejection_reason_code is distinct from old.rejection_reason_code then
      raise exception 'verification decisions and expiry are reviewer-managed';
    end if;
    if old.status in ('not_submitted','rejected','expired') and new.status = 'pending_review'
       and new.document_path is not null and new.document_path like old.user_id::text || '/%' then
      new.submitted_at := statement_timestamp();
      new.retention_delete_at := statement_timestamp() + interval '30 days';
    elsif old.status = 'pending_review' and new.status = old.status
       and new.document_path is not null and new.document_path like old.user_id::text || '/%' then
      null;
    else
      raise exception 'only a new or pending verification can be submitted';
    end if;
    new.submitted_at := coalesce(new.submitted_at, old.submitted_at);
    new.retention_delete_at := coalesce(new.retention_delete_at, old.retention_delete_at);
    new.updated_at := statement_timestamp();
    return new;
  end if;
  raise exception 'verification rows cannot be deleted by application users';
end; $$;

create or replace function private.guard_organiser_verification()
returns trigger language plpgsql set search_path = ''
as $$ begin
  if auth.uid() is null then
    -- DELETE has no NEW tuple. Returning it silently cancels FK cascades.
    if tg_op = 'DELETE' then
      if current_user not in ('postgres', 'supabase_admin', 'service_role', 'supabase_auth_admin') then
        raise exception 'verification rows cannot be deleted by application users' using errcode = '42501';
      end if;
      return old;
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status = 'not_submitted' and new.document_path is null and new.submitted_at is null
       and new.reviewed_at is null and new.reviewed_by is null and new.expires_at is null
       and current_user not in ('anon', 'authenticated')
       and private.is_organisation_member(new.organisation_id, array['owner','admin']::public.organisation_permission[]) then
      return new;
    end if;
    if new.status <> 'pending_review' or new.reviewed_at is not null or new.reviewed_by is not null or new.expires_at is not null
       or not private.is_organisation_member(new.organisation_id, array['owner','admin']::public.organisation_permission[]) then
      raise exception 'only organisation owners or admins may submit pending verification';
    end if;
    new.submitted_at := statement_timestamp();
    new.retention_delete_at := statement_timestamp() + interval '30 days';
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if private.can_review() and ((old.status = 'pending_review' and new.status in ('approved','rejected')) or (old.status = 'approved' and new.status = 'revoked')) then
      return new;
    end if;
    if new.organisation_id <> old.organisation_id
       or new.reviewed_at is distinct from old.reviewed_at or new.reviewed_by is distinct from old.reviewed_by
       or new.expires_at is distinct from old.expires_at or new.rejection_reason_code is distinct from old.rejection_reason_code
       then
      raise exception 'verification decisions and expiry are reviewer-managed';
    end if;
    if old.status in ('not_submitted','rejected','expired') and new.status = 'pending_review'
       and new.document_path is not null and new.document_path like old.organisation_id::text || '/%'
       and private.is_organisation_member(old.organisation_id, array['owner','admin']::public.organisation_permission[]) then
      new.submitted_at := statement_timestamp();
      new.retention_delete_at := statement_timestamp() + interval '30 days';
    elsif old.status = 'pending_review' and new.status = old.status
       and new.document_path is not null and new.document_path like old.organisation_id::text || '/%'
       and private.is_organisation_member(old.organisation_id, array['owner','admin']::public.organisation_permission[]) then
      null;
    else
      raise exception 'only a new or pending verification can be submitted';
    end if;
    new.submitted_at := coalesce(new.submitted_at, old.submitted_at);
    new.retention_delete_at := coalesce(new.retention_delete_at, old.retention_delete_at);
    new.updated_at := statement_timestamp();
    return new;
  end if;
  raise exception 'verification rows cannot be deleted by application users';
end; $$;

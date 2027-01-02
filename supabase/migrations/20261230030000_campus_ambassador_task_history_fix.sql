-- Phase 9D.3 prerequisite: expose the current submission ID to review-history aggregation.
-- Retains the VOLATILE declaration, security-definer search path, authorization, row lock and grants.

create or replace function public.my_campus_ambassador_tasks(p_membership_id uuid,p_limit integer default 25,p_offset integer default 0,p_assignment_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare v_user uuid:=(select auth.uid()); v_member private.campus_ambassador_memberships%rowtype; v_limit integer:=least(greatest(coalesce(p_limit,25),1),50); v_offset integer:=least(greatest(coalesce(p_offset,0),0),100000);
begin
  if v_user is null or not private.has_role('student') or not private.campus_ambassador_student_eligible(v_user) then raise exception 'eligible student required' using errcode='42501'; end if;
  select * into v_member from private.campus_ambassador_memberships m where m.id=p_membership_id and m.applicant_user_id=v_user for share;
  if not found or not private.is_active_campus_ambassador(v_user,v_member.cohort_id) then raise exception 'active membership required' using errcode='42501'; end if;
  if not private.campus_ambassador_campaigns_enabled() then
    return jsonb_build_object('total',0,'rows','[]'::jsonb,
      'counts',jsonb_build_object('assigned',0,'under_review',0,'approved',0,'changes_requested',0,'rejected',0,'expired',0));
  end if;
  return jsonb_build_object('total',(select count(*)::integer from private.campus_ambassador_task_assignments a join private.campus_ambassador_tasks t on t.id=a.task_id
      where a.membership_id=v_member.id and t.status in ('assigned','paused') and (p_assignment_id is null or a.id=p_assignment_id)),
    'counts',(select jsonb_build_object('assigned',count(*) filter(where a.status in ('assigned','in_progress') and t.due_at>statement_timestamp()),
      'under_review',count(*) filter(where a.status='under_review'),'approved',count(*) filter(where a.status='approved'),
      'changes_requested',count(*) filter(where a.status='changes_requested'),'rejected',count(*) filter(where a.status='rejected'),
      'expired',count(*) filter(where a.status in ('assigned','in_progress','changes_requested') and t.due_at<=statement_timestamp()))
      from private.campus_ambassador_task_assignments a join private.campus_ambassador_tasks t on t.id=a.task_id
      where a.membership_id=v_member.id and (p_assignment_id is null or a.id=p_assignment_id)),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('assignment_id',q.assignment_id,'task_id',q.task_id,'title',q.title,
      'category',q.category,'description',q.description,'instructions',q.instructions,'estimated_minutes',q.estimated_minutes,
      'due_at',q.due_at,'evidence_requirements',q.evidence_requirements,'review_criteria',q.review_criteria,
      'status',case when q.due_at<=statement_timestamp() and q.assignment_status in ('assigned','in_progress','changes_requested') then 'expired' else q.assignment_status end,
      'revision',q.current_revision,'submission_status',q.submission_status,'submission_limit',q.submission_limit,
      'public_post_url',q.public_post_url,'text_summary',q.text_summary,'attendance_count',q.attendance_count,'collaboration_summary',q.collaboration_summary,
      'review_history',q.review_history)
      order by q.due_at,q.assignment_id)
      from (select a.id assignment_id,t.id task_id,t.title,t.category,t.description,t.instructions,t.estimated_minutes,t.due_at,
        t.evidence_requirements,t.review_criteria,t.submission_limit,a.status assignment_status,a.current_revision,
        s.status submission_status,s.public_post_url,s.text_summary,s.attendance_count,s.collaboration_summary,
        coalesce((select jsonb_agg(jsonb_build_object('decision',h.decision,'reason',h.reviewer_reason,'reviewed_at',h.created_at)
          order by h.created_at,h.id) from private.campus_ambassador_task_review_history h where h.submission_id=s.id),'[]'::jsonb) review_history
        from private.campus_ambassador_task_assignments a join private.campus_ambassador_tasks t on t.id=a.task_id
        left join lateral (select x.id,x.status,x.public_post_url,x.text_summary,x.attendance_count,x.collaboration_summary
          from private.campus_ambassador_task_submissions x where x.assignment_id=a.id order by x.revision desc limit 1) s on true
        where a.membership_id=v_member.id and t.status in ('assigned','paused') and (p_assignment_id is null or a.id=p_assignment_id)
        order by t.due_at,t.id limit v_limit offset v_offset) q),'[]'::jsonb));
end; $$;
revoke all on function public.my_campus_ambassador_tasks(uuid,integer,integer,uuid) from public,anon;
grant execute on function public.my_campus_ambassador_tasks(uuid,integer,integer,uuid) to authenticated;

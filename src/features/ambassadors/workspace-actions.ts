"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdministrator, requireStudentUser } from "@/features/auth/server/access";

type RpcClient = { rpc(name: string, args?: Record<string, unknown>): Promise<{ error: { message: string } | null; data: unknown }> };
const invoke = (client: unknown, name: string, args: Record<string, unknown>) => (client as RpcClient).rpc(name, args);
const text = (form: FormData, name: string) => { const value = form.get(name); return typeof value === "string" ? value.trim() : ""; };
const uuid = z.string().uuid();
function notice(path: string, message: string): never { redirect(`${path}?notice=${encodeURIComponent(message)}`); }
function istDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}:00+05:30`);
  return Number.isNaN(parsed.valueOf()) ? null : parsed.toISOString();
}

export async function completeAmbassadorTrainingModuleAction(form: FormData) {
  const { supabase } = await requireStudentUser("/ambassadors/dashboard");
  const membership = uuid.safeParse(text(form, "membership_id"));
  const moduleKey = z.string().regex(/^[a-z0-9-]{3,80}$/).safeParse(text(form, "module_key"));
  const count = z.coerce.number().int().min(1).max(20).safeParse(text(form, "question_count"));
  const rawAnswers = count.success ? Array.from({ length: count.data }, (_, index) => form.get(`answer_${index}`)) : [];
  const answers = z.array(z.coerce.number().int().min(0).max(20)).min(1).max(20).safeParse(rawAnswers);
  if (!membership.success || !moduleKey.success || !count.success || !answers.success) notice("/ambassadors/training", "Answer each training question before submitting.");
  const result = await invoke(supabase, "complete_campus_ambassador_training_module", {
    p_membership_id: membership.data, p_module_key: moduleKey.data, p_answers: answers.data,
  });
  if (result.error) notice(`/ambassadors/training?membership=${membership.data}`, "The knowledge check was not saved. Reload the module and try again.");
  revalidatePath("/ambassadors/training");
  revalidatePath("/ambassadors/dashboard");
  notice(`/ambassadors/training?membership=${membership.data}`, "Your training progress was updated.");
}

export async function reviewAmbassadorTrainingAction(form: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors");
  const membership = uuid.safeParse(text(form, "membership_id"));
  const decision = z.enum(["approved", "changes_requested"]).safeParse(text(form, "decision"));
  const reason = z.string().trim().min(8).max(2000).safeParse(text(form, "reason"));
  if (!membership.success || !decision.success || !reason.success) notice("/admin/ambassadors", "Enter a valid training decision and review reason.");
  const result = await invoke(supabase, "admin_review_campus_ambassador_training", {
    p_membership_id: membership.data, p_decision: decision.data, p_reason: reason.data,
  });
  if (result.error) notice("/admin/ambassadors", "Training review requires every mandatory module and current student eligibility.");
  revalidatePath("/admin/ambassadors");
  revalidatePath("/ambassadors/dashboard");
  notice("/admin/ambassadors", "Training review decision recorded.");
}

export async function createAmbassadorCampaignAction(form: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors/campaigns");
  const cohort = uuid.safeParse(text(form, "cohort_id"));
  const title = z.string().trim().min(3).max(160).safeParse(text(form, "title"));
  const description = z.string().trim().min(20).max(8000).safeParse(text(form, "description"));
  const objective = z.string().trim().min(10).max(2000).safeParse(text(form, "objective"));
  const starts = istDate(text(form, "starts_at"));
  const ends = istDate(text(form, "ends_at"));
  const channels = z.array(z.enum(["campus", "instagram", "linkedin", "reels", "clubs", "sessions", "other"])).min(1).max(7)
    .safeParse(form.getAll("channel").filter((item): item is string => typeof item === "string"));
  const instructions = z.string().trim().min(20).max(8000).safeParse(text(form, "instructions"));
  const requirements = z.string().trim().min(10).max(4000).safeParse(text(form, "task_requirements"));
  const approval = z.string().trim().min(10).max(4000).safeParse(text(form, "approval_requirements"));
  const campuses = z.array(uuid).min(1).max(100).safeParse(form.getAll("college_id").filter((item): item is string => typeof item === "string"));
  if (!cohort.success || !title.success || !description.success || !objective.success || !starts || !ends || starts >= ends
      || !channels.success || !instructions.success || !requirements.success || !approval.success || !campuses.success) {
    notice("/admin/ambassadors/campaigns", "Check the campaign dates, campus scope and required details.");
  }
  const result = await invoke(supabase, "admin_create_campus_ambassador_campaign", {
    p_cohort_id: cohort.data, p_title: title.data, p_description: description.data, p_objective: objective.data,
    p_starts_at: starts, p_ends_at: ends, p_channels: channels.data, p_instructions: instructions.data,
    p_task_requirements: requirements.data, p_approval_requirements: approval.data, p_college_ids: campuses.data,
  });
  if (result.error) notice("/admin/ambassadors/campaigns", "Campaign draft could not be created. Confirm the cohort and selected campuses.");
  revalidatePath("/admin/ambassadors/campaigns");
  notice("/admin/ambassadors/campaigns", "Campaign created as a private draft. Publishing remains disabled until owner approval.");
}

export async function transitionAmbassadorCampaignAction(form: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors/campaigns");
  const campaign = uuid.safeParse(text(form, "campaign_id"));
  const status = z.enum(["scheduled", "active", "paused", "completed", "archived", "cancelled"]).safeParse(text(form, "status"));
  const reason = z.string().trim().max(1000).safeParse(text(form, "reason"));
  if (!campaign.success || !status.success || !reason.success || (status.data === "cancelled" && reason.data.length < 8)) notice("/admin/ambassadors/campaigns", "Provide a valid campaign transition and cancellation reason when required.");
  const result = await invoke(supabase, "admin_transition_campus_ambassador_campaign", {
    p_campaign_id: campaign.data, p_status: status.data, p_reason: reason.data || null,
  });
  if (result.error) notice("/admin/ambassadors/campaigns", "The campaign transition was declined by its current state or the disabled feature gate.");
  revalidatePath("/admin/ambassadors/campaigns");
  revalidatePath("/ambassadors/campaigns");
  notice("/admin/ambassadors/campaigns", "Campaign transition recorded.");
}

export async function addAmbassadorCampaignResourceAction(form: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors/campaigns");
  const campaign = uuid.safeParse(text(form, "campaign_id"));
  const label = z.string().trim().min(2).max(120).safeParse(text(form, "label"));
  const rawUrl = z.string().trim().min(8).max(2048).safeParse(text(form, "url"));
  let url: string | null = null;
  if (rawUrl.success) {
    try { const parsed = new URL(rawUrl.data); if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error(); url = parsed.toString(); }
    catch { notice("/admin/ambassadors/campaigns", "Approved resources must use a credential-free HTTPS URL."); }
  }
  if (!campaign.success || !label.success || !url) notice("/admin/ambassadors/campaigns", "Provide a campaign, resource label and safe HTTPS destination.");
  const result = await invoke(supabase, "admin_add_campus_ambassador_campaign_resource", {
    p_campaign_id: campaign.data, p_label: label.data, p_url: url,
  });
  if (result.error) notice("/admin/ambassadors/campaigns", "Resource was not approved. Check the campaign state and URL.");
  revalidatePath("/admin/ambassadors/campaigns");
  revalidatePath("/ambassadors/campaigns");
  notice("/admin/ambassadors/campaigns", "Approved campaign resource added.");
}

export async function createAmbassadorTaskAction(form: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors/tasks");
  const cohort = uuid.safeParse(text(form, "cohort_id"));
  const campaignText = text(form, "campaign_id");
  const campaign = campaignText ? uuid.safeParse(campaignText) : null;
  const category = z.enum(["campus_promotion", "instagram_content", "linkedin_content", "promotional_reels", "poster_distribution",
    "awareness_session", "club_outreach", "opportunity_promotion", "student_feedback", "training_completion", "campus_partnership"])
    .safeParse(text(form, "category"));
  const title = z.string().trim().min(3).max(160).safeParse(text(form, "title"));
  const description = z.string().trim().min(20).max(8000).safeParse(text(form, "description"));
  const instructions = z.string().trim().min(20).max(8000).safeParse(text(form, "instructions"));
  const minutes = z.coerce.number().int().min(5).max(600).safeParse(text(form, "estimated_minutes"));
  const due = istDate(text(form, "due_at"));
  const collegeText = text(form, "college_id");
  const college = collegeText ? uuid.safeParse(collegeText) : null;
  const evidence = z.string().trim().min(10).max(3000).safeParse(text(form, "evidence_requirements"));
  const criteria = z.string().trim().min(10).max(3000).safeParse(text(form, "review_criteria"));
  const limit = z.coerce.number().int().min(1).max(10).safeParse(text(form, "submission_limit"));
  const memberships = z.array(uuid).min(1).max(250).safeParse(form.getAll("membership_id").filter((item): item is string => typeof item === "string"));
  if (!cohort.success || (campaign && !campaign.success) || !category.success || !title.success || !description.success
      || !instructions.success || !minutes.success || !due || (college && !college.success) || !evidence.success || !criteria.success
      || !limit.success || !memberships.success) notice("/admin/ambassadors/tasks", "Check task details and select one or more active members.");
  const result = await invoke(supabase, "admin_create_campus_ambassador_task", {
    p_cohort_id: cohort.data, p_campaign_id: campaign?.success ? campaign.data : null, p_category: category.data,
    p_title: title.data, p_description: description.data, p_instructions: instructions.data, p_estimated_minutes: minutes.data,
    p_due_at: due, p_eligible_college_id: college?.success ? college.data : null, p_evidence_requirements: evidence.data,
    p_review_criteria: criteria.data, p_submission_limit: limit.data, p_membership_ids: memberships.data,
  });
  if (result.error) notice("/admin/ambassadors/tasks", "Task creation was declined. Confirm the programme gate, campaign and active assignees.");
  revalidatePath("/admin/ambassadors/tasks");
  revalidatePath("/ambassadors/tasks");
  notice("/admin/ambassadors/tasks", "Task assigned to the selected active ambassadors.");
}

export async function saveAmbassadorTaskDraftAction(form: FormData) {
  const { supabase } = await requireStudentUser("/ambassadors/tasks");
  const assignment = uuid.safeParse(text(form, "assignment_id"));
  const revision = z.coerce.number().int().min(0).max(100).safeParse(text(form, "revision"));
  const url = z.string().trim().max(2048).safeParse(text(form, "public_post_url"));
  const summary = z.string().max(5000).safeParse(text(form, "text_summary"));
  const attendanceText = text(form, "attendance_count");
  const attendance = attendanceText ? z.coerce.number().int().min(0).max(1000000).safeParse(attendanceText) : null;
  const collaboration = z.string().max(4000).safeParse(text(form, "collaboration_summary"));
  if (!assignment.success || !revision.success || !url.success || !summary.success || (attendance && !attendance.success) || !collaboration.success) {
    notice("/ambassadors/tasks", "Check the evidence fields and try again.");
  }
  if (url.data) { try { const parsed = new URL(url.data); if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error(); } catch { notice("/ambassadors/tasks", "Use a credential-free HTTPS public post link."); } }
  const result = await invoke(supabase, "save_campus_ambassador_task_draft", {
    p_assignment_id: assignment.data, p_expected_revision: revision.data, p_public_post_url: url.data || null,
    p_text_summary: summary.data, p_attendance_count: attendance?.success ? attendance.data : null,
    p_collaboration_summary: collaboration.data,
  });
  if (result.error) notice("/ambassadors/tasks", "Draft save was declined. Reload the assignment and confirm its current status.");
  revalidatePath("/ambassadors/tasks");
  notice("/ambassadors/tasks", "Privacy-safe draft saved.");
}

export async function submitAmbassadorTaskAction(form: FormData) {
  const { supabase } = await requireStudentUser("/ambassadors/tasks");
  const assignment = uuid.safeParse(text(form, "assignment_id"));
  const revision = z.coerce.number().int().min(1).max(100).safeParse(text(form, "revision"));
  if (!assignment.success || !revision.success) notice("/ambassadors/tasks", "Reload the draft before submitting.");
  const result = await invoke(supabase, "submit_campus_ambassador_task", { p_assignment_id: assignment.data, p_expected_revision: revision.data });
  if (result.error) notice("/ambassadors/tasks", "Submission was declined. Save non-empty privacy-safe evidence and check the current deadline.");
  revalidatePath("/ambassadors/tasks");
  revalidatePath("/admin/ambassadors/reviews");
  notice("/ambassadors/tasks", "Contribution submitted for administrator review.");
}

export async function reviewAmbassadorTaskSubmissionAction(form: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors/reviews");
  const submission = uuid.safeParse(text(form, "submission_id"));
  const decision = z.enum(["approved", "changes_requested", "rejected"]).safeParse(text(form, "decision"));
  const reason = z.string().trim().min(8).max(2000).safeParse(text(form, "reason"));
  if (!submission.success || !decision.success || !reason.success) notice("/admin/ambassadors/reviews", "Enter a valid decision and student-facing reason.");
  const result = await invoke(supabase, "admin_review_campus_ambassador_task_submission", {
    p_submission_id: submission.data, p_decision: decision.data, p_reason: reason.data,
  });
  if (result.error) notice("/admin/ambassadors/reviews", "Review was declined because the submission may be stale or assigned to this reviewer.");
  revalidatePath("/admin/ambassadors/reviews");
  revalidatePath("/ambassadors/tasks");
  notice("/admin/ambassadors/reviews", "Task review decision recorded.");
}

export async function setAmbassadorTaskStatusAction(form: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors/tasks");
  const task = uuid.safeParse(text(form, "task_id"));
  const status = z.enum(["assigned", "paused", "completed", "cancelled"]).safeParse(text(form, "status"));
  const reason = z.string().trim().max(1000).safeParse(text(form, "reason"));
  if (!task.success || !status.success || !reason.success || (status.data === "cancelled" && reason.data.length < 8)) {
    notice("/admin/ambassadors/tasks", "Choose a valid task transition and provide a cancellation reason when required.");
  }
  const result = await invoke(supabase, "admin_set_campus_ambassador_task_status", {
    p_task_id: task.data, p_status: status.data, p_reason: reason.data || null,
  });
  if (result.error) notice("/admin/ambassadors/tasks", "The task transition was declined by its current state or feature gate.");
  revalidatePath("/admin/ambassadors/tasks");
  revalidatePath("/ambassadors/tasks");
  notice("/admin/ambassadors/tasks", "Task status updated.");
}

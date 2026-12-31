"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdministrator, requireAuthenticatedUser } from "@/features/auth/server/access";
import { requireOpportunityReviewer } from "@/features/opportunities/access";

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function uuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function reportReturnPath(value: string) {
  try {
    const url = new URL(value, "https://zevunio.local");
    if (url.origin !== "https://zevunio.local" || url.pathname !== "/admin/reports" || url.search.length > 2048) {
      return "/admin/reports";
    }
    return `${url.pathname}${url.search}`;
  } catch {
    return "/admin/reports";
  }
}

function reportOutcomePath(returnPath: string, key: "error" | "updated", value: string) {
  const url = new URL(returnPath, "https://zevunio.local");
  url.searchParams.set(key, value);
  return `${url.pathname}${url.search}`;
}

export async function setOpportunityModerationStateAction(formData: FormData) {
  const { supabase } = await requireOpportunityReviewer("/admin/moderation");
  const id = text(formData, "opportunity_id");
  const state = text(formData, "state");
  const reason = text(formData, "reason");
  if (!uuid(id) || !["suspended", "withdrawn", "normal"].includes(state) || reason.length < 8 || reason.length > 1000) {
    redirect(`/admin/moderation/${id}?error=invalid`);
  }
  const { error } = await supabase.rpc("set_opportunity_moderation_state", { p_opportunity_id: id, p_state: state, p_reason: reason });
  if (error) redirect(`/admin/moderation/${id}?error=action`);
  revalidatePath("/admin/moderation");
  revalidatePath("/opportunities");
  revalidatePath("/dashboard");
  redirect(`/admin/moderation/${id}?updated=1`);
}

export async function reviewOpportunityWorkflowAction(formData: FormData) {
  const { supabase } = await requireOpportunityReviewer("/admin/moderation");
  const id = text(formData, "item_id");
  const kind = text(formData, "kind");
  const decision = text(formData, "decision");
  const feedback = text(formData, "feedback");
  if (!uuid(id) || !["student_submission", "organiser_submission", "revision"].includes(kind)
      || !["approve", "request_changes", "reject"].includes(decision) || feedback.length > 2000
      || (decision !== "approve" && feedback.length < 8) || (kind === "student_submission" && decision === "request_changes")) redirect("/admin/moderation?error=invalid");
  let error: { message: string } | null = null;
  if (kind === "student_submission") {
    const result = await supabase.rpc("moderate_opportunity_submission", { p_submission_id: id, p_approve: decision === "approve", p_note: feedback || undefined });
    error = result.error;
  } else if (kind === "organiser_submission") {
    const result = await supabase.rpc("review_organiser_opportunity_decision", { p_opportunity_id: id, p_decision: decision, p_feedback: feedback || undefined });
    error = result.error;
  } else {
    const result = await supabase.rpc("review_opportunity_revision_decision", { p_revision_id: id, p_decision: decision, p_feedback: feedback || undefined });
    error = result.error;
  }
  revalidatePath("/admin/moderation");
  revalidatePath("/admin/opportunity-submissions");
  revalidatePath("/admin/organiser-opportunities");
  redirect(error ? "/admin/moderation?error=review" : "/admin/moderation?reviewed=1");
}

export async function triageReportAction(formData: FormData) {
  const { supabase } = await requireOpportunityReviewer("/admin/reports");
  const returnPath = reportReturnPath(text(formData, "return_to"));
  const id = text(formData, "report_id");
  const status = text(formData, "status");
  const priority = text(formData, "priority");
  const assigned = text(formData, "assigned_to");
  const publicResponse = text(formData, "public_response");
  const internalNote = text(formData, "internal_note");
  if (!uuid(id) || !["new", "under_investigation", "awaiting_information", "escalated", "resolved", "dismissed"].includes(status)
      || !["low", "medium", "high", "critical"].includes(priority) || (assigned && !uuid(assigned))
      || publicResponse.length > 2000 || internalNote.length > 2000) {
    redirect(reportOutcomePath(returnPath, "error", "invalid"));
  }
  const { error } = await supabase.rpc("triage_report", {
    p_report_id: id,
    p_status: status,
    p_priority: priority,
    p_assigned_to: assigned || undefined,
    p_public_response: publicResponse || undefined,
    p_internal_note: internalNote || undefined,
  });
  revalidatePath("/admin/reports");
  redirect(reportOutcomePath(returnPath, error ? "error" : "updated", error ? "save" : "1"));
}

export async function reviewOpportunityDuplicateAction(formData: FormData) {
  const { supabase } = await requireOpportunityReviewer("/admin/moderation");
  const opportunityId = text(formData, "opportunity_id");
  const candidateId = text(formData, "candidate_id");
  const decision = text(formData, "decision");
  const canonicalId = text(formData, "canonical_opportunity_id");
  const note = text(formData, "note");
  if (!uuid(opportunityId) || !uuid(candidateId) || opportunityId === candidateId
    || !["dismissed", "confirmed_duplicate", "related_listing", "corrections_requested"].includes(decision)
    || (canonicalId && ![opportunityId, candidateId].includes(canonicalId))
    || (decision === "confirmed_duplicate" && !canonicalId) || note.length > 2000) {
    redirect(`/admin/moderation/${opportunityId}?error=duplicate`);
  }
  const { error } = await supabase.rpc("review_opportunity_duplicate", {
    p_opportunity_id: opportunityId,
    p_candidate_id: candidateId,
    p_action: decision,
    p_canonical_opportunity_id: canonicalId || undefined,
    p_note: note || undefined,
  });
  if (error) redirect(`/admin/moderation/${opportunityId}?error=duplicate`);
  revalidatePath(`/admin/moderation/${opportunityId}`);
  revalidatePath("/admin/moderation");
  redirect(`/admin/moderation/${opportunityId}?duplicate=1`);
}

export async function createCaseFromReportAction(formData: FormData) {
  const { supabase } = await requireOpportunityReviewer("/admin/reports");
  const reportId = text(formData, "report_id");
  const title = text(formData, "title");
  const summary = text(formData, "summary");
  const priority = text(formData, "priority");
  if (!uuid(reportId) || title.length < 4 || title.length > 180 || summary.length > 4000
      || !["low", "medium", "high", "critical"].includes(priority)) redirect("/admin/reports?error=invalid");
  const { data, error } = await supabase.rpc("create_moderation_case", {
    p_title: title,
    p_summary: summary,
    p_report_id: reportId,
    p_priority: priority,
  });
  if (error || !data) redirect("/admin/reports?error=case");
  revalidatePath("/admin/cases");
  redirect(`/admin/cases/${data}`);
}

export async function associateReportWithCaseAction(formData: FormData) {
  const { supabase } = await requireOpportunityReviewer("/admin/cases");
  const caseId = text(formData, "case_id");
  const reportId = text(formData, "report_id");
  if (!uuid(caseId) || !uuid(reportId)) redirect(`/admin/cases/${caseId}?error=invalid`);
  const { error } = await supabase.rpc("associate_report_with_case", { p_case_id: caseId, p_report_id: reportId });
  revalidatePath(`/admin/cases/${caseId}`);
  redirect(error ? `/admin/cases/${caseId}?error=associate` : `/admin/cases/${caseId}?associated=1`);
}

export async function updateModerationCaseAction(formData: FormData) {
  const { supabase } = await requireOpportunityReviewer("/admin/cases");
  const id = text(formData, "case_id");
  const status = text(formData, "status");
  const priority = text(formData, "priority");
  const assigned = text(formData, "assigned_to");
  const resolution = text(formData, "resolution");
  if (!uuid(id) || !["open", "under_investigation", "awaiting_information", "escalated", "resolved", "dismissed"].includes(status)
      || !["low", "medium", "high", "critical"].includes(priority) || (assigned && !uuid(assigned)) || resolution.length > 2000) {
    redirect(`/admin/cases/${id}?error=invalid`);
  }
  const { error } = await supabase.rpc("update_moderation_case", {
    p_case_id: id,
    p_status: status,
    p_priority: priority,
    p_assigned_to: assigned || undefined,
    p_resolution: resolution || undefined,
  });
  redirect(error ? `/admin/cases/${id}?error=save` : `/admin/cases/${id}?updated=1`);
}

export async function addCaseNoteAction(formData: FormData) {
  const { supabase } = await requireOpportunityReviewer("/admin/cases");
  const id = text(formData, "case_id");
  const body = text(formData, "body");
  if (!uuid(id) || body.length < 1 || body.length > 4000) redirect(`/admin/cases/${id}?error=invalid`);
  const { error } = await supabase.rpc("add_moderation_case_note", { p_case_id: id, p_body: body });
  redirect(error ? `/admin/cases/${id}?error=note` : `/admin/cases/${id}?noted=1`);
}

export async function applyPlatformRestrictionAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin");
  const userId = text(formData, "user_id");
  const organisationId = text(formData, "organisation_id");
  const scope = text(formData, "scope");
  const reasonCode = text(formData, "reason_code");
  const publicReason = text(formData, "public_reason");
  const internalReason = text(formData, "internal_reason");
  const expiresAtInput = text(formData, "expires_at");
  const parsedExpiry = expiresAtInput ? new Date(expiresAtInput) : null;
  const expiresAt = parsedExpiry && Number.isFinite(parsedExpiry.getTime()) ? parsedExpiry.toISOString() : null;
  if (expiresAtInput && !expiresAt) redirect("/admin?error=restriction");
  if ((userId && !uuid(userId)) || (organisationId && !uuid(organisationId)) || Boolean(userId) === Boolean(organisationId)
      || !["student_access", "account_access", "organisation_access", "organisation_publish"].includes(scope)
      || !/^[a-z0-9_]{2,60}$/.test(reasonCode) || publicReason.length < 8 || publicReason.length > 500 || internalReason.length > 2000) {
    redirect("/admin?error=restriction");
  }
  const { error } = await supabase.rpc("apply_platform_restriction", {
    p_scope: scope,
    p_reason_code: reasonCode,
    p_public_reason: publicReason,
    ...(userId ? { p_user_id: userId } : { p_organisation_id: organisationId }),
    p_internal_reason: internalReason || undefined,
    p_expires_at: expiresAt || undefined,
  });
  if (error) redirect("/admin?error=restriction");
  revalidatePath("/admin");
  redirect("/admin?restricted=1");
}

export async function liftPlatformRestrictionAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin");
  const restrictionId = text(formData, "restriction_id");
  const reason = text(formData, "reason");
  if (!uuid(restrictionId) || reason.length < 8 || reason.length > 500) redirect("/admin?error=restriction");
  const { error } = await supabase.rpc("lift_platform_restriction", { p_restriction_id: restrictionId, p_reason: reason });
  redirect(error ? "/admin?error=restriction" : "/admin?restriction_lifted=1");
}

export async function reviewAppealAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/appeals");
  const appealId = text(formData, "appeal_id");
  const decision = text(formData, "decision");
  const response = text(formData, "public_response");
  const note = text(formData, "internal_note");
  if (!uuid(appealId) || !["upheld", "overturned", "closed"].includes(decision) || response.length < 8 || response.length > 2000 || note.length > 2000) {
    redirect("/admin/appeals?error=invalid");
  }
  const { error } = await supabase.rpc("review_moderation_appeal", {
    p_appeal_id: appealId,
    p_decision: decision,
    p_public_response: response,
    p_internal_note: note || undefined,
  });
  redirect(error ? "/admin/appeals?error=review" : "/admin/appeals?reviewed=1");
}

export async function submitRestrictionAppealAction(formData: FormData) {
  const { supabase } = await requireAuthenticatedUser("/account/restricted");
  const restrictionId = text(formData, "restriction_id");
  const organisationId = text(formData, "organisation_id");
  const explanation = text(formData, "explanation");
  if (!uuid(restrictionId) || (organisationId && !uuid(organisationId)) || explanation.length < 20 || explanation.length > 4000) redirect("/account/restricted?error=invalid");
  const { error } = await supabase.rpc("create_moderation_appeal", {
    p_explanation: explanation,
    p_restriction_id: restrictionId,
    ...(organisationId ? { p_organisation_id: organisationId } : {}),
  });
  redirect(error ? "/account/restricted?error=appeal" : "/account/restricted?appealed=1");
}

export async function setVerificationReviewerCapabilityAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/verifications/reviewers");
  const userId = text(formData, "user_id");
  const enabled = text(formData, "enabled") === "true";
  if (!uuid(userId)) redirect("/admin/verifications/reviewers?error=invalid");
  const { error } = await supabase.rpc("set_verification_reviewer_capability", { p_user_id: userId, p_enabled: enabled });
  if (error) redirect("/admin/verifications/reviewers?error=save");
  revalidatePath("/admin/verifications/reviewers");
  revalidatePath("/admin/verifications");
  redirect("/admin/verifications/reviewers?updated=1");
}

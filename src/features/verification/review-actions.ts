"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getReviewerContext } from "@/features/verification/reviewer-access";
import type { Database } from "@/types/database.types";

type VerificationDecision = Extract<Database["public"]["Enums"]["verification_status"], "approved" | "rejected">;
const REJECTION_CODES = new Set(["unreadable_document", "details_mismatch", "affiliation_unclear", "duplicate_application"]);
const REVOKE_REASON = "affiliation_or_policy_change";

function uuid(value: FormDataEntryValue | null) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    ? value
    : null;
}

function oneYearFromNow() {
  const expiresAt = new Date();
  expiresAt.setUTCFullYear(expiresAt.getUTCFullYear() + 1);
  return expiresAt.toISOString();
}

async function requireDecision(data: FormData, kind: "student" | "organisation") {
  const reviewer = await getReviewerContext();
  if (!reviewer) return null;
  const rawDecision = data.get("decision");
  if (rawDecision !== "approved" && rawDecision !== "rejected") return null;
  const decision = rawDecision as VerificationDecision;
  const reason = data.get("reasonCode");
  if (decision === "rejected" && (typeof reason !== "string" || !REJECTION_CODES.has(reason))) return null;
  if (decision === "approved" && kind === "student" && data.get("academicDetailsConfirmed") !== "on") return null;
  return { ...reviewer, decision, reason: decision === "rejected" ? String(reason) : null };
}

export async function decideStudentVerification(data: FormData) {
  const userId = uuid(data.get("userId"));
  const decision = await requireDecision(data, "student");
  if (!userId || !decision) redirect("/admin/verifications?error=decision");
  const canonicalCollegeId = uuid(data.get("canonicalCollegeId"));
  const createInstitution = data.get("createInstitution") === "on";
  const rawSourceUrl = data.get("sourceUrl");
  const sourceUrl = typeof rawSourceUrl === "string" ? rawSourceUrl.trim() : "";
  if ((rawSourceUrl && (typeof rawSourceUrl !== "string" || !/^https:\/\/[^\s]+$/i.test(rawSourceUrl)))
    || (createInstitution && (!sourceUrl || canonicalCollegeId))
    || (canonicalCollegeId && createInstitution)) redirect("/admin/verifications?error=decision");

  const { error } = await decision.supabase.rpc("review_student_verification_v2", {
    p_user_id: userId,
    p_decision: decision.decision,
    ...(decision.decision === "approved" ? { p_expires_at: oneYearFromNow() } : {}),
    ...(decision.reason ? { p_reason_code: decision.reason } : {}),
    ...(canonicalCollegeId ? { p_canonical_college_id: canonicalCollegeId } : {}),
    p_create_institution: createInstitution,
    ...(sourceUrl ? { p_source_url: sourceUrl } : {}),
  });
  if (error) redirect("/admin/verifications?error=decision");
  revalidatePath("/admin/verifications");
  revalidatePath("/verification/status");
  redirect("/admin/verifications?updated=student");
}

export async function decideOrganisationVerification(data: FormData) {
  const organisationId = uuid(data.get("organisationId"));
  const decision = await requireDecision(data, "organisation");
  if (!organisationId || !decision) redirect("/admin/verifications?error=decision");
  const { error } = await decision.supabase.rpc("review_organisation_verification", {
    p_organisation_id: organisationId,
    p_decision: decision.decision,
    ...(decision.decision === "approved" ? { p_expires_at: oneYearFromNow() } : {}),
    ...(decision.reason ? { p_reason_code: decision.reason } : {}),
  });
  if (error) redirect("/admin/verifications?error=decision");
  revalidatePath("/admin/verifications");
  revalidatePath("/verification/status");
  revalidatePath("/organiser/dashboard");
  redirect("/admin/verifications?updated=organisation");
}

export async function revokeStudentVerification(data: FormData) {
  const userId = uuid(data.get("userId"));
  const reviewer = await getReviewerContext();
  if (!userId || !reviewer) redirect("/admin/verifications?error=decision");
  const { error } = await reviewer.supabase.rpc("revoke_student_verification", { p_user_id: userId, p_reason_code: REVOKE_REASON });
  if (error) redirect("/admin/verifications?error=decision");
  revalidatePath("/admin/verifications");
  revalidatePath("/verification/status");
  redirect("/admin/verifications?updated=revoked");
}

export async function revokeOrganisationVerification(data: FormData) {
  const organisationId = uuid(data.get("organisationId"));
  const reviewer = await getReviewerContext();
  if (!organisationId || !reviewer) redirect("/admin/verifications?error=decision");
  const { error } = await reviewer.supabase.rpc("revoke_organisation_verification", { p_organisation_id: organisationId, p_reason_code: REVOKE_REASON });
  if (error) redirect("/admin/verifications?error=decision");
  revalidatePath("/admin/verifications");
  revalidatePath("/organiser/dashboard");
  revalidatePath("/verification/status");
  redirect("/admin/verifications?updated=revoked");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getReviewerContext } from "@/features/verification/reviewer-access";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const institutionTypes = new Set(["college", "university", "institute", "standalone", "other"]);

export async function reviewCollegeRequest(formData: FormData) {
  const requestId = formData.get("requestId");
  const decision = formData.get("decision");
  const mergeId = formData.get("merge_into_college_id");
  const sourceUrl = formData.get("sourceUrl");
  const institutionType = formData.get("institutionType");
  const note = formData.get("decisionNote");
  const reviewer = await getReviewerContext();

  if (!reviewer || typeof requestId !== "string" || !uuidPattern.test(requestId)
    || !["accepted", "rejected"].includes(String(decision))) {
    redirect("/admin/college-requests?error=review");
  }
  if (decision === "accepted") {
    const mergeIsValid = typeof mergeId === "string" && uuidPattern.test(mergeId);
    const sourceIsValid = typeof sourceUrl === "string" && isHttpsUrl(sourceUrl);
    if ((mergeIsValid && sourceIsValid) || (!mergeIsValid && !sourceIsValid)
      || (typeof institutionType !== "string" || !institutionTypes.has(institutionType))) {
      redirect("/admin/college-requests?error=details");
    }
  }
  if (typeof note === "string" && note.length > 500) redirect("/admin/college-requests?error=details");

  const { error } = await reviewer.supabase.rpc("review_college_request", {
    p_request_id: requestId,
    p_decision: String(decision),
    ...(typeof sourceUrl === "string" && sourceUrl ? { p_source_url: sourceUrl } : {}),
    ...(typeof mergeId === "string" && uuidPattern.test(mergeId) ? { p_merge_into_college_id: mergeId } : {}),
    ...(typeof institutionType === "string" && institutionTypes.has(institutionType) ? { p_institution_type: institutionType } : {}),
    ...(typeof note === "string" && note.trim() ? { p_decision_note: note.trim() } : {}),
  });

  if (error) redirect("/admin/college-requests?error=review");
  revalidatePath("/admin/college-requests");
  revalidatePath("/onboarding/student");
  redirect("/admin/college-requests?updated=1");
}

export async function reviewAcademicProgrammeRequest(formData: FormData) {
  const requestId = formData.get("requestId");
  const decision = formData.get("decision");
  const sourceUrl = formData.get("sourceUrl");
  const duration = Number(formData.get("durationYears"));
  const note = formData.get("decisionNote");
  const reviewer = await getReviewerContext();

  if (!reviewer || typeof requestId !== "string" || !uuidPattern.test(requestId)
    || !["accepted", "rejected"].includes(String(decision))) {
    redirect("/admin/college-requests?error=programme");
  }
  if (decision === "accepted" && (typeof sourceUrl !== "string" || !isHttpsUrl(sourceUrl)
    || !Number.isInteger(duration) || duration < 1 || duration > 8)) {
    redirect("/admin/college-requests?error=programme-details");
  }
  if (typeof note === "string" && note.length > 500) redirect("/admin/college-requests?error=programme-details");

  const { error } = await reviewer.supabase.rpc("review_academic_programme_request", {
    p_request_id: requestId,
    p_decision: String(decision),
    ...(typeof sourceUrl === "string" && sourceUrl ? { p_source_url: sourceUrl } : {}),
    ...(Number.isInteger(duration) && duration >= 1 && duration <= 8 ? { p_duration_years: duration } : {}),
    ...(typeof note === "string" && note.trim() ? { p_decision_note: note.trim() } : {}),
  });

  if (error) redirect("/admin/college-requests?error=programme");
  revalidatePath("/admin/college-requests");
  revalidatePath("/onboarding/student");
  redirect("/admin/college-requests?programmeUpdated=1");
}

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

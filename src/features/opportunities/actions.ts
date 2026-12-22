"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireOpportunityReviewer, requireOpportunityStudent } from "./access";
import { OpportunityPosterError, sanitizeOpportunityPoster } from "./poster-validation";
import { safeExternalHostname } from "./types";

export type OpportunityFormState = { error?: string; message?: string };

function value(formData: FormData, name: string) {
  const item = formData.get(name);
  return typeof item === "string" ? item.trim() : "";
}

function parseIndiaDateTime(input: string) {
  if (!input) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) return null;
  const parsed = new Date(`${input}:00+05:30`);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
}

function isUuid(input: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input);
}

export async function toggleSavedOpportunity(opportunityId: string, shouldSave: boolean) {
  if (!isUuid(opportunityId)) return { ok: false as const, saved: false, message: "This opportunity could not be updated." };
  const { supabase, userId } = await requireOpportunityStudent("/saved");
  if (shouldSave) {
    const { data: visible } = await supabase.rpc("search_opportunities", { p_opportunity_id: opportunityId, p_page_size: 1 });
    if (!visible?.length) return { ok: false as const, saved: false, message: "This opportunity is no longer available to save." };
    const { data: savedRecord, error } = await supabase.from("saved_opportunities").upsert(
      { user_id: userId, opportunity_id: opportunityId },
      { onConflict: "user_id,opportunity_id", ignoreDuplicates: true },
    ).select("opportunity_id").maybeSingle();
    if (error) return { ok: false as const, saved: false, message: "Your saved list could not be updated. Please try again." };
    if (savedRecord) await supabase.rpc("record_opportunity_analytics", { p_opportunity_id: opportunityId, p_metric: "bookmark", p_event_id: randomUUID() });
    revalidatePath("/saved");
    return { ok: true as const, saved: true };
  }
  const { error } = await supabase.from("saved_opportunities").delete().eq("user_id", userId).eq("opportunity_id", opportunityId);
  if (error) return { ok: false as const, saved: true, message: "Your saved list could not be updated. Please try again." };
  revalidatePath("/saved");
  return { ok: true as const, saved: false };
}

export async function submitOpportunityAction(_previous: OpportunityFormState, formData: FormData): Promise<OpportunityFormState> {
  const { supabase, userId } = await requireOpportunityStudent("/opportunities/submit");
  const title = value(formData, "title");
  const description = value(formData, "description");
  const categoryId = value(formData, "category_id");
  const typeId = value(formData, "opportunity_type_id");
  const registrationUrl = value(formData, "registration_url");
  const sourceUrl = value(formData, "source_url");
  const deadline = parseIndiaDateTime(value(formData, "registration_deadline"));
  const opensAt = parseIndiaDateTime(value(formData, "registration_opens_at"));
  const startsAt = parseIndiaDateTime(value(formData, "starts_at"));
  const endsAt = parseIndiaDateTime(value(formData, "ends_at"));
  const mode = value(formData, "participation_mode");
  const format = value(formData, "participation_format");
  const fee = Number(value(formData, "registration_fee") || "0");
  const minimum = value(formData, "minimum_team_size");
  const maximum = value(formData, "maximum_team_size");
  const selectedInterests = formData.getAll("interest_ids").filter((entry): entry is string => typeof entry === "string" && isUuid(entry));
  const selectedSkills = formData.getAll("skill_ids").filter((entry): entry is string => typeof entry === "string" && isUuid(entry));
  const posterEntry = formData.get("poster");

  if (title.length < 5 || title.length > 240 || description.length < 20 || description.length > 30000) {
    return { error: "Add a title between 5 and 240 characters and a description between 20 and 30,000 characters." };
  }
  if (!isUuid(categoryId) || !isUuid(typeId)) return { error: "Choose an opportunity category and type." };
  if (!deadline || new Date(deadline).getTime() <= Date.now()) return { error: "Choose a future registration deadline in India time." };
  if (value(formData, "registration_opens_at") && !opensAt) return { error: "Enter a valid registration opening date and time." };
  if (value(formData, "starts_at") && !startsAt) return { error: "Enter a valid event start date and time." };
  if (value(formData, "ends_at") && !endsAt) return { error: "Enter a valid event end date and time." };
  if (!safeExternalHostname(registrationUrl) || !safeExternalHostname(sourceUrl)) return { error: "Use valid HTTPS links to the official event and registration pages." };
  if (!(format === "online" || format === "offline" || format === "hybrid")) return { error: "Choose how students can participate." };
  if (!(mode === "individual" || mode === "team" || mode === "either")) return { error: "Choose individual or team participation." };
  if (!Number.isFinite(fee) || fee < 0 || fee > 100000000) return { error: "Enter a valid registration fee." };
  const minimumSize = mode === "individual" ? null : Number(minimum);
  const maximumSize = mode === "individual" ? null : Number(maximum);
  if (mode !== "individual" && (!Number.isInteger(minimumSize) || !Number.isInteger(maximumSize) || (minimumSize ?? 0) < 1 || (maximumSize ?? 0) < (minimumSize ?? 0) || (maximumSize ?? 101) > 100)) {
    return { error: "Enter a valid minimum and maximum team size." };
  }
  if (selectedInterests.length > 20 || selectedSkills.length > 20) return { error: "Select no more than 20 interests and 20 skills." };
  let posterBytes: Buffer | null = null;
  if (posterEntry && typeof posterEntry !== "string" && posterEntry.size > 0) {
    try {
      posterBytes = await sanitizeOpportunityPoster(new Uint8Array(await posterEntry.arrayBuffer()));
    } catch (error) {
      return { error: error instanceof OpportunityPosterError ? error.message : "The poster could not be validated." };
    }
  }
  const payload = {
    title, description, category_id: categoryId, opportunity_type_id: typeId,
    registration_url: registrationUrl, source_url: sourceUrl, registration_deadline: deadline,
    registration_opens_at: opensAt, starts_at: startsAt, ends_at: endsAt, participation_format: format,
    country_code: "IN", state: value(formData, "state"), district: value(formData, "district"),
    city: value(formData, "city"), venue: value(formData, "venue"),
    host_name: value(formData, "host_name"),
    registration_fee: fee, currency_code: "INR", prize_information: value(formData, "prize_information"),
    participation_mode: mode, minimum_team_size: minimumSize, maximum_team_size: maximumSize,
    host_institution_id: value(formData, "host_institution_id") || null,
    eligibility_instructions: value(formData, "eligibility_instructions"),
    interest_ids: [...new Set(selectedInterests)], skill_ids: [...new Set(selectedSkills)],
  };
  let posterPath: string | null = null;
  let admin: ReturnType<typeof createSupabaseAdminClient> | null = null;
  if (posterBytes) {
    posterPath = `${userId}/${randomUUID()}.webp`;
    admin = createSupabaseAdminClient();
    const { error } = await admin.storage.from("opportunity-banners").upload(posterPath, posterBytes, {
      contentType: "image/webp", upsert: false, cacheControl: "3600",
    });
    if (error) return { error: "The poster upload failed. Please retry or submit without a poster." };
  }

  const { data: opportunityId, error } = await supabase.rpc("submit_student_opportunity_json", { p_payload: payload });
  if (error || !opportunityId) {
    if (posterPath && admin) await admin.storage.from("opportunity-banners").remove([posterPath]);
    return { error: "We couldn’t submit this opportunity. Review the details and try again." };
  }
  if (posterPath) {
    const { error: attachError } = await supabase.rpc("attach_student_submission_banner", {
      p_opportunity_id: opportunityId,
      p_banner_path: posterPath,
    });
    if (attachError && admin) {
      await admin.storage.from("opportunity-banners").remove([posterPath]);
      redirect("/submissions?submitted=1&poster=failed");
    }
  }
  revalidatePath("/submissions");
  redirect("/submissions?submitted=1");
}

export async function reportOpportunityAction(_previous: OpportunityFormState, formData: FormData): Promise<OpportunityFormState> {
  const { supabase } = await requireOpportunityStudent("/dashboard");
  const opportunityId = value(formData, "opportunity_id");
  const reason = value(formData, "reason_code");
  const description = value(formData, "description");
  const allowedReasons = new Set(["fake_opportunity", "fraudulent_event", "suspicious_payment_request", "misleading_registration_fees", "incorrect_information", "broken_registration_link", "incorrect_eligibility", "expired_opportunity", "duplicate_listing", "impersonation", "inappropriate_content", "other"]);
  if (!isUuid(opportunityId) || !allowedReasons.has(reason) || description.length > 2000) return { error: "Choose a reason and keep the note under 2,000 characters." };
  const { data: visible } = await supabase.rpc("search_opportunities", { p_opportunity_id: opportunityId, p_page_size: 1 });
  if (!visible?.length) return { error: "This opportunity is no longer available to report." };
  const { data, error } = await supabase.rpc("submit_opportunity_report", {
    p_opportunity_id: opportunityId,
    p_reason_code: reason,
    p_description: description,
  });
  if (error?.message?.includes("reporting limit")) return { error: "You’ve reached the reporting limit for today. Please try again later." };
  if (error) return { error: "Your report could not be sent. Please try again." };
  revalidatePath(`/opportunities/${opportunityId}`);
  if (data && typeof data === "object" && !Array.isArray(data) && data.duplicate === true) return { message: "You already reported this concern. A reviewer can see the existing report." };
  return { message: "Thank you. Your report was recorded. Submitting a report does not change the listing’s status." };
}

export async function moderateOpportunityAction(formData: FormData) {
  const { supabase } = await requireOpportunityReviewer();
  const submissionId = value(formData, "submission_id");
  const decision = value(formData, "decision");
  const note = value(formData, "note");
  if (!isUuid(submissionId) || !(decision === "approve" || decision === "reject") || note.length > 2000) redirect("/admin/opportunity-submissions?error=invalid");
  const { error } = await supabase.rpc("moderate_opportunity_submission", {
    p_submission_id: submissionId,
    p_approve: decision === "approve",
    p_note: note || undefined,
  });
  if (error) redirect("/admin/opportunity-submissions?error=review");
  revalidatePath("/admin/opportunity-submissions");
  revalidatePath("/submissions");
  redirect("/admin/opportunity-submissions?reviewed=1");
}

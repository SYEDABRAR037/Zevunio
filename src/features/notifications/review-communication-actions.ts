"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdministrator, requireAuthenticatedUser } from "@/features/auth/server/access";
import { isIsolatedQaSupabaseUrl } from "@/features/notifications/review-communication-config";

function checked(formData: FormData, key: string) { return formData.get(key) === "on"; }
function route(formData: FormData) {
  const value = formData.get("return_path");
  return value === "/admin/settings/notifications" ? value : "/organiser/settings/notifications";
}

export async function saveReviewCommunicationPreferences(formData: FormData) {
  const returnPath = route(formData);
  const { supabase } = await requireAuthenticatedUser(returnPath);
  const rawPhone = formData.get("whatsapp_e164");
  const clearPhone = checked(formData, "clear_whatsapp_destination");
  const phone = clearPhone ? "" : typeof rawPhone === "string" && rawPhone.trim() ? rawPhone.trim() : null;
  if (phone && !/^\+[1-9][0-9]{7,14}$/.test(phone)) redirect(`${returnPath}?error=phone`);
  const consent = checked(formData, "whatsapp_consent");
  const result = await supabase.rpc("save_review_communication_preferences", {
    p_email_admin_alerts: checked(formData, "email_admin_alerts"),
    p_email_organiser_updates: checked(formData, "email_organiser_updates"),
    p_whatsapp_admin_alerts: checked(formData, "whatsapp_admin_alerts"),
    p_whatsapp_organiser_updates: checked(formData, "whatsapp_organiser_updates"),
    p_whatsapp_e164: phone,
    p_whatsapp_consent: consent,
    p_receive_resubmissions: checked(formData, "receive_resubmissions"),
    p_receive_revisions: checked(formData, "receive_revisions"),
    p_receive_cancellations: checked(formData, "receive_cancellations"),
    p_daily_pending_summary: checked(formData, "daily_pending_summary"),
  });
  if (result.error) redirect(`${returnPath}?error=save`);
  revalidatePath(returnPath);
  redirect(`${returnPath}?saved=1`);
}

export async function queueSyntheticReviewCommunicationTest() {
  const { supabase } = await requireAdministrator("/admin/settings/notifications");
  if (!isIsolatedQaSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) || process.env.NEXT_PUBLIC_APP_URL !== "http://127.0.0.1:3300") {
    redirect("/admin/settings/notifications?error=qa_only");
  }
  const { data: opportunity, error: opportunityError } = await supabase.from("opportunities").select("id")
    .not("organisation_id", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (opportunityError || !opportunity) redirect("/admin/settings/notifications?error=no_fixture");
  const { error } = await supabase.rpc("create_review_communication_test", { p_opportunity_id: opportunity.id });
  if (error) redirect("/admin/settings/notifications?error=test");
  revalidatePath("/notifications");
  revalidatePath("/admin/settings/notifications/delivery");
  redirect("/admin/settings/notifications?test=queued");
}

export async function retryReviewCommunicationAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/settings/notifications/delivery");
  const value = formData.get("job_id");
  const id = typeof value === "string" ? value : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    redirect("/admin/settings/notifications/delivery?error=invalid");
  }
  const { data, error } = await supabase.rpc("retry_review_communication", { p_job_id: id });
  if (error || !data) redirect("/admin/settings/notifications/delivery?error=retry");
  revalidatePath("/admin/settings/notifications/delivery");
  redirect("/admin/settings/notifications/delivery?retried=1");
}

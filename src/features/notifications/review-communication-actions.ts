"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdministrator, requireAuthenticatedUser } from "@/features/auth/server/access";
import { isIsolatedQaAppOrigin, isIsolatedQaSupabaseUrl, isTelegramLinkingConfigured } from "@/features/notifications/review-communication-config";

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
    // PostgreSQL treats SQL NULL as "keep the saved destination". The Supabase
    // generator models this text RPC argument as non-null, so keep the SQL
    // contract explicit at this boundary rather than converting NULL to empty.
    p_whatsapp_e164: phone as string,
    p_whatsapp_consent: consent,
    p_receive_resubmissions: checked(formData, "receive_resubmissions"),
    p_receive_revisions: checked(formData, "receive_revisions"),
    p_receive_cancellations: checked(formData, "receive_cancellations"),
    p_daily_pending_summary: checked(formData, "daily_pending_summary"),
  });
  if (result.error) redirect(`${returnPath}?error=save`);
  const telegram = await supabase.rpc("save_telegram_notification_preferences", {
    p_admin_alerts: checked(formData, "telegram_admin_alerts"),
    p_organiser_updates: checked(formData, "telegram_organiser_updates"),
  });
  if (telegram.error) redirect(`${returnPath}?error=save`);
  revalidatePath(returnPath);
  redirect(`${returnPath}?saved=1`);
}

export async function startTelegramLinkAction() {
  const { supabase } = await requireAuthenticatedUser("/admin/settings/notifications");
  if (!isTelegramLinkingConfigured()) {
    return { ok: false as const, error: "configuration_required" as const };
  }
  const configuredUsername = process.env.TELEGRAM_BOT_USERNAME!.replace(/^@/, "");
  const { data, error } = await supabase.rpc("start_telegram_link");
  const record = data && typeof data === "object" ? data as { token?: unknown; expires_at?: unknown } : null;
  if (error || typeof record?.token !== "string" || typeof record.expires_at !== "string" || !/^[a-f0-9]{64}$/.test(record.token)) {
    return { ok: false as const, error: "link_unavailable" as const };
  }
  return { ok: true as const, url: `https://t.me/${configuredUsername}?start=${record.token}`, expiresAt: record.expires_at };
}

export async function queueTelegramTestNotificationAction(returnPath: string) {
  const safePath = returnPath === "/organiser/settings/notifications" ? returnPath : "/admin/settings/notifications";
  const { supabase } = await requireAuthenticatedUser(safePath);
  const { error } = await supabase.rpc("create_telegram_test_notification");
  if (error) return { ok: false as const };
  revalidatePath(safePath);
  revalidatePath("/admin/settings/notifications/delivery");
  return { ok: true as const };
}

export async function confirmTelegramLinkAction() {
  const { supabase } = await requireAuthenticatedUser("/admin/settings/notifications");
  const { error } = await supabase.rpc("confirm_telegram_link", { p_opt_in: true });
  if (error) return { ok: false as const };
  revalidatePath("/admin/settings/notifications");
  revalidatePath("/organiser/settings/notifications");
  return { ok: true as const };
}

export async function disconnectTelegramAction() {
  const { supabase } = await requireAuthenticatedUser("/admin/settings/notifications");
  const { error } = await supabase.rpc("disconnect_telegram");
  if (error) return { ok: false as const };
  revalidatePath("/admin/settings/notifications");
  revalidatePath("/organiser/settings/notifications");
  return { ok: true as const };
}

export async function queueSyntheticReviewCommunicationTest() {
  const { supabase } = await requireAdministrator("/admin/settings/notifications");
  if (!isIsolatedQaSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) || !isIsolatedQaAppOrigin(process.env.NEXT_PUBLIC_APP_URL)) {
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

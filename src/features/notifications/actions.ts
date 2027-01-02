"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/features/auth/server/access";

export async function markNotificationRead(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireAuthenticatedUser("/notifications");
  const id = String(formData.get("notificationId") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) redirect("/notifications?error=invalid");
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() })
    .eq("id", id).eq("user_id", userId).is("read_at", null);
  if (error) redirect("/notifications?error=save");
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
  redirect("/notifications?updated=1");
}

export async function markAllNotificationsRead(): Promise<void> {
  const { supabase, userId } = await requireAuthenticatedUser("/notifications");
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() })
    .eq("user_id", userId).is("read_at", null).is("archived_at", null);
  if (error) redirect("/notifications?error=save");
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
  redirect("/notifications?updated=1");
}

export async function archiveNotification(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireAuthenticatedUser("/notifications");
  const id = String(formData.get("notificationId") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) redirect("/notifications?error=invalid");
  const { error } = await supabase.from("notifications").update({ archived_at: new Date().toISOString() })
    .eq("id", id).eq("user_id", userId);
  if (error) redirect("/notifications?error=save");
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
  redirect("/notifications?archived=1");
}

export async function markMyVerificationNotificationsRead(): Promise<void> {
  const { supabase, userId } = await requireAuthenticatedUser("/verification/status");
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() })
    .eq("user_id", userId).eq("kind", "verification_update").is("read_at", null);
  if (error) redirect("/verification/status?notifications=error");
  revalidatePath("/verification/status");
  revalidatePath("/", "layout");
  redirect("/verification/status?notifications=read");
}

export async function saveNotificationPreferences(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireAuthenticatedUser("/settings/notifications");
  const digest = String(formData.get("digestFrequency") ?? "off");
  const timezone = String(formData.get("timezone") ?? "Asia/Kolkata");
  const quietStart = String(formData.get("quietHoursStart") ?? "");
  const quietEnd = String(formData.get("quietHoursEnd") ?? "");
  const leads = formData.getAll("leadHours").map((value) => Number(value));
  const allowedLeads = new Set([168, 24, 1]);
  if (!["off", "daily", "weekly"].includes(digest) ||
    !["Asia/Kolkata", "UTC", "Asia/Dubai", "Europe/London", "America/New_York", "America/Los_Angeles"].includes(timezone) ||
    ![quietStart, quietEnd].every((value) => value === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(value)) ||
    (quietStart === "") !== (quietEnd === "") || (quietStart !== "" && quietStart === quietEnd) ||
    leads.some((hour) => !allowedLeads.has(hour)) || new Set(leads).size !== leads.length) redirect("/settings/notifications?error=invalid");
  const { error } = await supabase.from("notification_preferences").update({
    in_app_opportunity_alerts: formData.has("in_app_opportunity_alerts"),
    deadline_reminders_enabled: formData.has("deadline_reminders_enabled"),
    in_app_deadline_reminders: formData.has("in_app_deadline_reminders"),
    in_app_event_reminders: formData.has("in_app_event_reminders"),
    in_app_material_updates: formData.has("in_app_material_updates"),
    email_enabled: formData.has("email_enabled"),
    email_deadline_reminders: formData.has("email_deadline_reminders"),
    email_event_reminders: formData.has("email_event_reminders"),
    email_opportunity_alerts: formData.has("email_opportunity_alerts"),
    email_digests: formData.has("email_digests"),
    digest_frequency: digest,
    timezone,
    quiet_hours_start: quietStart || null,
    quiet_hours_end: quietEnd || null,
    reminder_lead_hours: leads.sort((a, b) => b - a),
  }).eq("user_id", userId);
  if (error) redirect("/settings/notifications?error=save");
  revalidatePath("/settings/notifications");
  redirect("/settings/notifications?saved=1");
}

export async function saveCampusAmbassadorNotificationPreference(formData: FormData): Promise<void> {
  const { supabase } = await requireAuthenticatedUser("/settings/notifications");
  const rpc = supabase as unknown as {
    rpc(name: string, args: Record<string, unknown>): Promise<{ error: { message: string } | null }>;
  };
  const { error } = await rpc.rpc("save_campus_ambassador_notification_preference", {
    p_enabled: formData.has("in_app_campus_ambassador_updates"),
  });
  if (error) redirect("/settings/notifications?error=save");
  revalidatePath("/settings/notifications");
  redirect("/settings/notifications?saved=1");
}

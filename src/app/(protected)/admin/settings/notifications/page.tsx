import { requireAdministrator } from "@/features/auth/server/access";
import { isIsolatedQaSupabaseUrl } from "@/features/notifications/review-communication-config";
import { ReviewCommunicationSettingsForm, type RecentReviewDelivery, type ReviewCommunicationSettings } from "@/features/notifications/review-communication-settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review notification settings" };

const defaults: ReviewCommunicationSettings = {
  email_admin_alerts: false, email_organiser_updates: false, whatsapp_admin_alerts: false, whatsapp_organiser_updates: false,
  receive_resubmissions: true, receive_revisions: true, receive_cancellations: true, daily_pending_summary: false,
  email_verified: false, email_masked: null, whatsapp_masked: null, whatsapp_verified: false, whatsapp_consented: false,
  whatsapp_provider_state: "mock_only_unavailable_for_live_delivery",
};

export default async function AdminReviewNotificationSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; test?: string; error?: string }> }) {
  const { supabase } = await requireAdministrator("/admin/settings/notifications");
  const [result, deliveries, params] = await Promise.all([
    supabase.rpc("get_review_communication_preferences"),
    supabase.rpc("review_communication_delivery_history", { p_limit: 5 }),
    searchParams,
  ]);
  if (result.error || deliveries.error) throw new Error("Review communication settings are temporarily unavailable.");
  const settings = result.data ? { ...defaults, ...(result.data as unknown as ReviewCommunicationSettings) } : defaults;
  return <ReviewCommunicationSettingsForm settings={settings} returnPath="/admin/settings/notifications" isAdministrator qaAvailable={
    isIsolatedQaSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) && process.env.NEXT_PUBLIC_APP_URL === "http://127.0.0.1:3300"
  } recentDelivery={(deliveries.data ?? []) as RecentReviewDelivery[]} notice={params.saved ? "saved" : params.test === "queued" ? "queued" : params.error ? `error-${params.error}` : undefined} />;
}

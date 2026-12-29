import { requireAdministrator } from "@/features/auth/server/access";
import { getReviewProviderStatus, isIsolatedQaAppOrigin, isIsolatedQaSupabaseUrl, isTelegramDeliveryConfigured, isTelegramLinkingConfigured } from "@/features/notifications/review-communication-config";
import { ReviewCommunicationSettingsForm, type RecentReviewDelivery, type ReviewCommunicationSettings } from "@/features/notifications/review-communication-settings";
import type { TelegramLinkStatus } from "@/features/notifications/telegram-link-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review notification settings" };

const defaults: ReviewCommunicationSettings = {
  email_admin_alerts: false, email_organiser_updates: false, whatsapp_admin_alerts: false, whatsapp_organiser_updates: false,
  receive_resubmissions: true, receive_revisions: true, receive_cancellations: true, daily_pending_summary: false,
  email_verified: false, email_masked: null, whatsapp_masked: null, whatsapp_verified: false, whatsapp_consented: false,
  whatsapp_provider_state: "mock_only_unavailable_for_live_delivery",
  telegram_admin_alerts: false, telegram_organiser_updates: false, telegram_connected: false, telegram_linked_at: null, telegram_opted_in: false,
};
const telegramDefaults: TelegramLinkStatus = { connected: false, linked_at: null, link_status: "not_started", expires_at: null };

export default async function AdminReviewNotificationSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; test?: string; error?: string }> }) {
  const { supabase } = await requireAdministrator("/admin/settings/notifications");
  const [result, deliveries, telegram, budget, params] = await Promise.all([
    supabase.rpc("get_review_communication_preferences"),
    supabase.rpc("review_communication_delivery_history", { p_limit: 5 }),
    supabase.rpc("get_telegram_link_status"),
    supabase.rpc("get_notification_email_budget_status"),
    searchParams,
  ]);
  if (result.error || deliveries.error || telegram.error || budget.error) throw new Error("Review communication settings are temporarily unavailable.");
  const settings = result.data ? { ...defaults, ...(result.data as unknown as ReviewCommunicationSettings) } : defaults;
  const telegramStatus = telegram.data ? { ...telegramDefaults, ...(telegram.data as unknown as TelegramLinkStatus) } : telegramDefaults;
  return <ReviewCommunicationSettingsForm settings={settings} telegramStatus={telegramStatus} providerStatus={getReviewProviderStatus()} telegramLinkingConfigured={isTelegramLinkingConfigured()} telegramTestConfigured={isTelegramDeliveryConfigured()} emailBudget={(budget.data?.[0] ?? null) as Parameters<typeof ReviewCommunicationSettingsForm>[0]["emailBudget"]} returnPath="/admin/settings/notifications" isAdministrator qaAvailable={
    isIsolatedQaSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) && isIsolatedQaAppOrigin(process.env.NEXT_PUBLIC_APP_URL)
  } recentDelivery={(deliveries.data ?? []) as RecentReviewDelivery[]} notice={params.saved ? "saved" : params.test === "queued" ? "queued" : params.error ? `error-${params.error}` : undefined} />;
}

import { requireOrganisationWorkspace } from "@/features/organiser/access";
import { ReviewCommunicationSettingsForm, type ReviewCommunicationSettings } from "@/features/notifications/review-communication-settings";
import type { TelegramLinkStatus } from "@/features/notifications/telegram-link-panel";
import { getReviewProviderStatus, isTelegramDeliveryConfigured, isTelegramLinkingConfigured } from "@/features/notifications/review-communication-config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Organisation notification settings" };

const defaults: ReviewCommunicationSettings = {
  email_admin_alerts: false, email_organiser_updates: false, whatsapp_admin_alerts: false, whatsapp_organiser_updates: false,
  receive_resubmissions: true, receive_revisions: true, receive_cancellations: true, daily_pending_summary: false,
  email_verified: false, email_masked: null, whatsapp_masked: null, whatsapp_verified: false, whatsapp_consented: false,
  whatsapp_provider_state: "mock_only_unavailable_for_live_delivery",
  telegram_admin_alerts: false, telegram_organiser_updates: false, telegram_connected: false, telegram_linked_at: null, telegram_opted_in: false,
};
const telegramDefaults: TelegramLinkStatus = { connected: false, linked_at: null, link_status: "not_started", expires_at: null };

export default async function OrganiserReviewNotificationSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase } = await requireOrganisationWorkspace(undefined, ["owner", "admin", "publisher", "editor"], "/organiser/settings/notifications");
  const [result, telegram, params] = await Promise.all([supabase.rpc("get_review_communication_preferences"), supabase.rpc("get_telegram_link_status"), searchParams]);
  if (result.error || telegram.error) throw new Error("Organisation communication settings are temporarily unavailable.");
  const settings = result.data ? { ...defaults, ...(result.data as unknown as ReviewCommunicationSettings) } : defaults;
  const telegramStatus = telegram.data ? { ...telegramDefaults, ...(telegram.data as unknown as TelegramLinkStatus) } : telegramDefaults;
  return <ReviewCommunicationSettingsForm settings={settings} telegramStatus={telegramStatus} providerStatus={getReviewProviderStatus()} telegramLinkingConfigured={isTelegramLinkingConfigured()} telegramTestConfigured={isTelegramDeliveryConfigured()} returnPath="/organiser/settings/notifications" isAdministrator={false} qaAvailable={false}
    notice={params.saved ? "saved" : params.error ? `error-${params.error}` : undefined} />;
}

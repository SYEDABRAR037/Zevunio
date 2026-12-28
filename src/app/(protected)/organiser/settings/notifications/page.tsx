import { requireOrganisationWorkspace } from "@/features/organiser/access";
import { ReviewCommunicationSettingsForm, type ReviewCommunicationSettings } from "@/features/notifications/review-communication-settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Organisation notification settings" };

const defaults: ReviewCommunicationSettings = {
  email_admin_alerts: false, email_organiser_updates: false, whatsapp_admin_alerts: false, whatsapp_organiser_updates: false,
  receive_resubmissions: true, receive_revisions: true, receive_cancellations: true, daily_pending_summary: false,
  email_verified: false, email_masked: null, whatsapp_masked: null, whatsapp_verified: false, whatsapp_consented: false,
  whatsapp_provider_state: "mock_only_unavailable_for_live_delivery",
};

export default async function OrganiserReviewNotificationSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase } = await requireOrganisationWorkspace(undefined, ["owner", "admin", "publisher", "editor"], "/organiser/settings/notifications");
  const [result, params] = await Promise.all([supabase.rpc("get_review_communication_preferences"), searchParams]);
  if (result.error) throw new Error("Organisation communication settings are temporarily unavailable.");
  const settings = result.data ? { ...defaults, ...(result.data as unknown as ReviewCommunicationSettings) } : defaults;
  return <ReviewCommunicationSettingsForm settings={settings} returnPath="/organiser/settings/notifications" isAdministrator={false} qaAvailable={false}
    notice={params.saved ? "saved" : params.error ? `error-${params.error}` : undefined} />;
}

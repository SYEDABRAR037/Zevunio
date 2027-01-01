import Link from "next/link";
import { BellRing, Mail, MessageCircle, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { queueSyntheticReviewCommunicationTest, saveReviewCommunicationPreferences } from "@/features/notifications/review-communication-actions";
import { TelegramLinkPanel, type TelegramLinkStatus } from "@/features/notifications/telegram-link-panel";
import type { ReviewProviderStatus } from "@/features/notifications/review-communication-config";

export type ReviewCommunicationSettings = {
  email_admin_alerts: boolean;
  email_organiser_updates: boolean;
  whatsapp_admin_alerts: boolean;
  whatsapp_organiser_updates: boolean;
  receive_resubmissions: boolean;
  receive_revisions: boolean;
  receive_cancellations: boolean;
  daily_pending_summary: boolean;
  email_verified: boolean;
  email_masked: string | null;
  whatsapp_masked: string | null;
  whatsapp_verified: boolean;
  whatsapp_consented: boolean;
  whatsapp_provider_state: string;
  telegram_admin_alerts: boolean;
  telegram_organiser_updates: boolean;
  telegram_connected: boolean;
  telegram_linked_at: string | null;
  telegram_opted_in: boolean;
};
export type RecentReviewDelivery = { id: string; title: string; channel: string; state: string; provider_status: string; attempts: number; created_at: string; recipient_masked: string };

function Toggle({ name, title, description, checked = false, disabled = false }: {
  name: string; title: string; description: string; checked?: boolean; disabled?: boolean;
}) {
  return <label className={`flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 ${disabled ? "opacity-60" : ""}`}>
    <input aria-label={title} className="mt-1 size-4 accent-brand-primary" defaultChecked={checked} disabled={disabled} name={name} type="checkbox" />
    <span><span className="block text-sm font-semibold text-brand-ink">{title}</span><span className="mt-1 block text-sm leading-5 text-slate-600">{description}</span></span>
  </label>;
}

export function ReviewCommunicationSettingsForm({ settings, telegramStatus, emailBudget, returnPath, isAdministrator, qaAvailable, notice, recentDelivery,
  providerStatus, telegramLinkingConfigured, telegramTestConfigured }: {
  settings: ReviewCommunicationSettings; returnPath: "/admin/settings/notifications" | "/organiser/settings/notifications";
  telegramStatus: TelegramLinkStatus; emailBudget?: { daily_limit: number; safety_headroom: number; submission_attempts: number; provider_accepted: number; estimated_remaining: number; queued: number; failed_or_retrying: number } | null;
  providerStatus: ReviewProviderStatus; telegramLinkingConfigured: boolean; telegramTestConfigured: boolean;
  isAdministrator: boolean; qaAvailable: boolean; notice?: string; recentDelivery?: RecentReviewDelivery[];
}) {
  const emailState = settings.email_verified ? `Verified account email ${settings.email_masked ?? ""}` : "Email confirmation is required before email delivery.";
  const whatsappState = settings.whatsapp_verified && settings.whatsapp_consented
    ? `Verified destination ${settings.whatsapp_masked ?? ""}`
    : "Unavailable for live delivery. A destination must be independently verified before this channel can be enabled.";
  return <div className="mx-auto max-w-3xl">
    <Link className="text-sm font-semibold text-brand-primary-contrast hover:underline" href={isAdministrator ? "/admin/verifications" : "/organiser/dashboard"}>← Back to workspace</Link>
    <p className="mt-7 text-sm font-semibold text-brand-primary-contrast">Transactional communications</p>
    <h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-ink">Review notification settings</h1>
    <p className="mt-2 text-sm leading-6 text-slate-600">In-app review and decision records remain available in Zevunio. Email, Telegram and manual WhatsApp are separate optional channels. No marketing consent is required to submit or review an event.</p>
    {notice === "saved" && <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">Your communication preferences were saved.</p>}
    {notice === "queued" && <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">A synthetic QA notification was queued. Check local Mailpit and the delivery history after running the isolated worker.</p>}
    {notice && notice.startsWith("error") && <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900" role="alert">The request could not be completed. Check the input, role and local QA service status, then try again.</p>}
    <form action={saveReviewCommunicationPreferences} className="mt-7 space-y-7">
      <input name="return_path" type="hidden" value={returnPath} />
      {!isAdministrator && <>
        <input name="email_admin_alerts" type="hidden" value={settings.email_admin_alerts ? "on" : "off"} />
        <input name="whatsapp_admin_alerts" type="hidden" value={settings.whatsapp_admin_alerts ? "on" : "off"} />
        <input name="daily_pending_summary" type="hidden" value={settings.daily_pending_summary ? "on" : "off"} />
      </>}
      <Card className="rounded-2xl p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-brand-ink"><BellRing aria-hidden="true" className="size-5 text-brand-primary-contrast" />In-app notifications</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Submission, revision and decision notifications are written to the authenticated account inbox as part of the database transaction. They cannot be disabled here.</p>
      </Card>
      <section aria-labelledby="email-settings-heading">
        <h2 id="email-settings-heading" className="flex items-center gap-2 text-lg font-semibold text-brand-ink"><Mail aria-hidden="true" className="size-5 text-brand-primary-contrast" />Email</h2>
        <p className="mt-2 text-sm text-slate-600">{emailState} {providerStatus.email} In local QA, sends are restricted to synthetic `.example.invalid` accounts.</p>
        <div className="mt-3 grid gap-3">
          {isAdministrator && <Toggle name="email_admin_alerts" title="Platform review alerts by email" description="New submissions, resubmissions, revisions and cancellations." checked={settings.email_admin_alerts} disabled={!settings.email_verified} />}
          <Toggle name="email_organiser_updates" title="Organisation submission and decision emails" description="Receipts, approval, requested changes, rejection, revision and cancellation updates." checked={settings.email_organiser_updates} disabled={!settings.email_verified} />
        </div>
        {isAdministrator && emailBudget && <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4" aria-label="Email quota status">
          <h3 className="text-sm font-semibold text-brand-ink">Daily email budget estimate</h3>
          <p className="mt-1 text-sm text-slate-600">{emailBudget.submission_attempts} tracked provider attempts of {emailBudget.daily_limit} configured daily sends · {emailBudget.provider_accepted} accepted · about {emailBudget.estimated_remaining} application sends remaining after {emailBudget.safety_headroom} reserved for essential traffic.</p>
          <p className="mt-1 text-xs text-slate-500">Estimate only. Other account traffic, including authentication email, is not reconciled by this ledger. {emailBudget.queued} queued and {emailBudget.failed_or_retrying} failed or retrying review messages.</p>
        </div>}
      </section>
      <section aria-labelledby="telegram-settings-heading">
        <h2 id="telegram-settings-heading" className="flex items-center gap-2 text-lg font-semibold text-brand-ink">Telegram</h2>
        <TelegramLinkPanel status={telegramStatus} linkingConfigured={telegramLinkingConfigured} testConfigured={telegramTestConfigured} returnPath={returnPath} />
        <p className="mt-2 text-sm text-slate-600">{providerStatus.telegram}</p>
        {!isAdministrator && <input name="telegram_admin_alerts" type="hidden" value={settings.telegram_admin_alerts ? "on" : "off"} />}
        <div className="mt-3 grid gap-3">
          {isAdministrator && <Toggle name="telegram_admin_alerts" title="Platform review alerts by Telegram" description="Private-chat messages for new submissions, revisions and cancellations." checked={settings.telegram_admin_alerts} disabled={!settings.telegram_connected || !settings.telegram_opted_in} />}
          <Toggle name="telegram_organiser_updates" title="Organisation decision updates by Telegram" description="Private-chat receipts, approvals, requested changes, rejections and cancellations." checked={settings.telegram_organiser_updates} disabled={!settings.telegram_connected || !settings.telegram_opted_in} />
        </div>
        <p className="mt-2 text-xs text-slate-500">Telegram confirms that the Bot API accepted a message. Zevunio does not receive read receipts or claim that a person saw it.</p>
      </section>
      <section aria-labelledby="whatsapp-settings-heading">
        <h2 id="whatsapp-settings-heading" className="flex items-center gap-2 text-lg font-semibold text-brand-ink"><MessageCircle aria-hidden="true" className="size-5 text-brand-primary-contrast" />WhatsApp</h2>
        <p className="mt-2 text-sm text-slate-600">{whatsappState} {providerStatus.whatsapp}</p>
        <label className="mt-3 grid gap-1 text-sm font-medium text-slate-700">E.164 destination, such as +91 followed by the number
          <input autoComplete="tel" className="min-h-11 rounded-xl border border-slate-300 bg-white px-3" inputMode="tel" name="whatsapp_e164" placeholder="Leave blank to keep the saved destination" />
        </label>
        <label className="mt-3 flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
          <input className="mt-1 size-4 accent-brand-primary" defaultChecked={settings.whatsapp_consented} name="whatsapp_consent" type="checkbox" />
          <span>I consent to receive transactional event-review updates on this destination. This does not enable marketing messages.</span>
        </label>
        <div className="mt-3 grid gap-3">
          {isAdministrator && <Toggle name="whatsapp_admin_alerts" title="Platform review alerts by WhatsApp" description="Enabled only after destination verification and consent." checked={settings.whatsapp_admin_alerts} disabled={!settings.whatsapp_verified || !settings.whatsapp_consented} />}
          <Toggle name="whatsapp_organiser_updates" title="Organisation decision updates by WhatsApp" description="Enabled only after destination verification and consent." checked={settings.whatsapp_organiser_updates} disabled={!settings.whatsapp_verified || !settings.whatsapp_consented} />
        </div>
        <label className="mt-3 flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
          <input className="mt-1 size-4 accent-rose-600" name="clear_whatsapp_destination" type="checkbox" />
          <span>Remove the saved WhatsApp destination and consent.</span>
        </label>
      </section>
      <section aria-labelledby="event-types-heading">
        <h2 id="event-types-heading" className="text-lg font-semibold text-brand-ink">Event categories</h2>
        <div className="mt-3 grid gap-3">
          <Toggle name="receive_resubmissions" title="Resubmissions" description="Send a new alert when an organiser responds to requested changes." checked={settings.receive_resubmissions} />
          <Toggle name="receive_revisions" title="Published-event revisions" description="Notify when an organisation submits a proposed edit to a live listing." checked={settings.receive_revisions} />
          <Toggle name="receive_cancellations" title="Cancellations" description="Notify when a published event is cancelled." checked={settings.receive_cancellations} />
          {isAdministrator && <Toggle name="daily_pending_summary" title="Daily pending-review summary" description="One email around 9:00 AM India time when at least one organisation submission is pending." checked={settings.daily_pending_summary} disabled={!settings.email_verified} />}
        </div>
      </section>
      <button className="inline-flex min-h-11 items-center rounded-xl bg-brand-primary px-5 text-sm font-semibold text-white hover:bg-brand-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary" type="submit">Save communication settings</button>
    </form>
    {isAdministrator && <section className="mt-10 border-t border-slate-200 pt-7">
      <h2 className="text-lg font-semibold text-brand-ink">Local synthetic QA</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">This control is available only when the application is connected to the explicitly selected, marker-verified local QA profile. The worker sends Mailpit messages only to fictional accounts.</p>
      {qaAvailable ? <form action={queueSyntheticReviewCommunicationTest} className="mt-3"><button className="min-h-10 rounded-xl border border-brand-primary px-4 text-sm font-semibold text-brand-primary-contrast hover:bg-brand-pale" type="submit">Queue a synthetic test notification</button></form>
        : <p className="mt-3 text-sm text-slate-600"><ShieldCheck aria-hidden="true" className="mr-1 inline size-4" />The synthetic test control is unavailable outside the isolated QA application.</p>}
    </section>}
    {isAdministrator && <section className="mt-10 border-t border-slate-200 pt-7" aria-labelledby="recent-delivery-heading">
      <h2 id="recent-delivery-heading" className="text-lg font-semibold text-brand-ink">Recent delivery status</h2>
      {!recentDelivery?.length ? <p className="mt-2 text-sm text-slate-600">No external review messages have been queued.</p> : <ul className="mt-3 space-y-2">{recentDelivery.slice(0, 5).map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm"><span className="min-w-0"><span className="block truncate font-medium text-brand-ink">{item.title}</span><span className="text-xs text-slate-500">{item.channel} · {item.recipient_masked} · {item.attempts} attempts</span></span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{item.state} / {item.provider_status}</span></li>)}</ul>}
      <p className="mt-3 text-sm"><Link className="font-semibold text-brand-primary-contrast hover:underline" href="/admin/settings/notifications/delivery">Open full delivery history</Link></p>
    </section>}
  </div>;
}

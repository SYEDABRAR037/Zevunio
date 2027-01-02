import Link from "next/link";
import { BellRing, Save } from "lucide-react";
import { requireAuthenticatedUser } from "@/features/auth/server/access";
import { saveCampusAmbassadorNotificationPreference, saveNotificationPreferences } from "@/features/notifications/actions";

export const dynamic = "force-dynamic";
const reminderOptions: ReadonlyArray<{ hours: number; label: string }> = [
  { hours: 168, label: "7 days before" },
  { hours: 24, label: "24 hours before" },
  { hours: 1, label: "1 hour before" },
];

export default async function NotificationPreferencesPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, userId } = await requireAuthenticatedUser("/settings/notifications");
  const [{ data, error }, params] = await Promise.all([
    supabase.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle(),
    searchParams,
  ]);
  if (error) throw new Error("Notification preferences are temporarily unavailable.");
  const ambassadorPreference = (data as (typeof data & { in_app_campus_ambassador_updates?: boolean }) | null)
    ?.in_app_campus_ambassador_updates ?? true;
  const p = data ?? {
    in_app_opportunity_alerts: false,
    deadline_reminders_enabled: true,
    in_app_deadline_reminders: true,
    in_app_event_reminders: true,
    in_app_material_updates: true,
    email_enabled: false,
    email_deadline_reminders: false,
    email_event_reminders: false,
    email_opportunity_alerts: false,
    email_digests: false,
    digest_frequency: "off",
    timezone: "Asia/Kolkata",
    quiet_hours_start: null,
    quiet_hours_end: null,
    reminder_lead_hours: [168, 24],
  };
  const check = (name: keyof typeof p, label: string, description: string) => <label key={String(name)} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
    <input type="checkbox" name={String(name)} defaultChecked={Boolean(p[name])} className="mt-1 size-4 accent-brand-primary" /><span><span className="block text-sm font-semibold text-brand-ink">{label}</span><span className="mt-1 block text-sm leading-5 text-slate-600">{description}</span></span>
  </label>;
  return <div className="mx-auto max-w-3xl">
    <Link className="text-sm font-semibold text-brand-primary-contrast hover:underline" href="/settings">← Settings</Link>
    <p className="mt-7 text-sm font-semibold text-brand-primary-contrast">Account settings</p><h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-ink">Notification preferences</h1>
    <p className="mt-2 text-sm leading-6 text-slate-600">Choose optional discovery updates. Verification, account restriction and essential safety notices remain available regardless of these settings.</p>
    {params.saved && <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">Preferences saved.</p>}
    {params.error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">We couldn’t save these preferences. Check your selections and try again.</p>}
    <form action={saveNotificationPreferences} className="mt-7 space-y-7">
      <section><h2 className="text-lg font-semibold text-brand-ink">In-app notifications</h2><div className="mt-3 grid gap-3">
        {check("in_app_opportunity_alerts","Matching opportunities","Notify me when newly approved opportunities match my preferences and academic eligibility.")}
        {check("deadline_reminders_enabled","Saved opportunity reminders","Allow deadline reminders for opportunities I bookmark.")}
        {check("in_app_deadline_reminders","Deadline reminders in Zevunio","Show scheduled registration deadline reminders in your notification centre.")}
        {check("in_app_event_reminders","Upcoming saved events","Remind me about an upcoming saved event. A bookmark is not registration.")}
        {check("in_app_material_updates","Material saved-opportunity updates","Tell me about approved deadline, event date, venue or fee changes.")}
      </div></section>
      <section><h2 className="text-lg font-semibold text-brand-ink">Deadline timing</h2><p className="mt-1 text-sm text-slate-600">Select which future reminders to schedule. Past reminders are skipped.</p><div className="mt-3 flex flex-wrap gap-3">{reminderOptions.map(({ hours, label }) => <label key={hours} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm"><input type="checkbox" name="leadHours" value={hours} defaultChecked={p.reminder_lead_hours.includes(hours)} className="size-4 accent-brand-primary" />{label}</label>)}</div></section>
      <section><h2 className="text-lg font-semibold text-brand-ink">Optional local email</h2><p className="mt-1 text-sm text-slate-600">Email is off by default. Local development delivery goes to Mailpit only; production email is not configured.</p><div className="mt-3 grid gap-3">
        {check("email_enabled","Enable optional email","Allow the selected reminder and opportunity email categories below.")}
        {check("email_deadline_reminders","Deadline reminders by email","Send selected saved-opportunity registration reminders by email.")}
        {check("email_event_reminders","Event reminders by email","Send an upcoming saved-event reminder by email.")}
        {check("email_opportunity_alerts","Opportunity alerts and updates by email","Send matching new opportunity and approved saved-listing updates.")}
        {check("email_digests","Opportunity digest emails","Allow a non-empty daily or weekly summary email.")}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm font-medium text-slate-700">Digest frequency<select name="digestFrequency" defaultValue={p.digest_frequency} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3"><option value="off">Off</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label><label className="grid gap-1 text-sm font-medium text-slate-700">Timezone<select name="timezone" defaultValue={p.timezone} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3">{["Asia/Kolkata","UTC","Asia/Dubai","Europe/London","America/New_York","America/Los_Angeles"].map((zone)=><option key={zone}>{zone}</option>)}</select></label></div><p className="mt-2 text-xs text-slate-500">Digest delivery is prepared for 8:00 AM local time; weekly digests use Monday. An empty digest is never sent.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm font-medium text-slate-700">Quiet hours begin<input type="time" name="quietHoursStart" defaultValue={p.quiet_hours_start ?? ""} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3" /></label><label className="grid gap-1 text-sm font-medium text-slate-700">Quiet hours end<input type="time" name="quietHoursEnd" defaultValue={p.quiet_hours_end ?? ""} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3" /></label></div><p className="mt-2 text-xs text-slate-500">Optional email is deferred during quiet hours. Security, verification and account notices are not delayed by this preference.</p>
      </section>
      <button className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-primary px-5 text-sm font-semibold text-white hover:bg-brand-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"><Save aria-hidden="true" className="size-4" />Save preferences</button>
      <p className="text-xs text-slate-500"><BellRing aria-hidden="true" className="mr-1 inline size-3.5" />Essential account and safety updates cannot be disabled here.</p>
    </form>
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-brand-ink">Campus Ambassador programme updates</h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">Optional in-app updates for training, assigned campaigns, tasks and review decisions. Account safety notices remain available.</p>
      <form action={saveCampusAmbassadorNotificationPreference} className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-brand-ink">
          <input type="checkbox" name="in_app_campus_ambassador_updates" defaultChecked={ambassadorPreference} className="size-4 accent-brand-primary" />
          Show Campus Ambassador updates in Zevunio
        </label>
        <button className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-primary px-4 text-sm font-semibold text-brand-primary-contrast hover:bg-brand-pale focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary">Save programme preference</button>
      </form>
    </section>
  </div>;
}

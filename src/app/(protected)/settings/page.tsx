import { BellRing, KeyRound, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { requireAuthenticatedUser } from "@/features/auth/server/access";
import { LogoutButton } from "@/features/auth/logout-button";

export const metadata = { title: "Account settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { email } = await requireAuthenticatedUser("/settings");

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Account</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink">Settings</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">Manage your sign-in and account access.</p>
      <div className="mt-8 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-start gap-4 p-5 sm:p-6">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-pale text-brand-primary-contrast"><ShieldCheck aria-hidden="true" className="size-5" /></span>
          <div className="min-w-0">
            <h2 className="font-semibold text-brand-ink">Signed-in email</h2>
            <p className="mt-1 break-all text-sm text-slate-600">{email}</p>
            <p className="mt-2 text-xs leading-5 text-slate-500">Email changes require confirmation through Supabase Auth.</p>
          </div>
        </div>
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-4">
            <span className="grid size-10 place-items-center rounded-xl bg-slate-100 text-slate-700"><KeyRound aria-hidden="true" className="size-5" /></span>
            <div>
              <h2 className="font-semibold text-brand-ink">Password</h2>
              <p className="mt-1 text-sm text-slate-500">Use the recovery flow to choose a new password.</p>
            </div>
          </div>
          <Link className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-brand-ink hover:bg-slate-50" href="/forgot-password">Reset password</Link>
        </div>
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-4">
            <span className="grid size-10 place-items-center rounded-xl bg-brand-pale text-brand-primary-contrast"><BellRing aria-hidden="true" className="size-5" /></span>
            <div><h2 className="font-semibold text-brand-ink">Notification preferences</h2><p className="mt-1 text-sm text-slate-500">Choose optional alerts, reminders and local email settings.</p></div>
          </div>
          <Link className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-brand-ink hover:bg-slate-50" href="/settings/notifications">Manage notifications</Link>
        </div>
        <div className="p-5 sm:hidden"><LogoutButton /></div>
      </div>
    </div>
  );
}

import Link from "next/link";
import type { Metadata } from "next";
import { Building2, ClipboardCheck, Compass, Gift, Settings2, ShieldCheck, UserRound, UsersRound } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { LogoutButton } from "@/features/auth/logout-button";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { requireAuthenticatedUser } from "@/features/auth/server/access";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  robots: { index: false, follow: false, noarchive: true },
};

export default async function ProtectedLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { supabase, userId } = await requireAuthenticatedUser();
  const [{ data: roles }, { data: restrictions, error: restrictionError }] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", userId),
    supabase.rpc("my_active_restrictions"),
  ]);
  const accountRestricted = restrictionError || Boolean(restrictions?.some(({ scope }) => scope === "account_access"));
  const isReviewer = !accountRestricted && (roles ?? []).some(({ role }) => role === "moderator" || role === "administrator");
  const isAdministrator = !accountRestricted && (roles ?? []).some(({ role }) => role === "administrator");
  const isStudent = !accountRestricted && (roles ?? []).some(({ role }) => role === "student");

  return (
    <div className="min-h-screen bg-brand-background">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[72px] max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-8 lg:px-12">
          <BrandMark />
          <nav aria-label="Account navigation" className="flex flex-wrap items-center justify-end gap-0.5 sm:gap-1">
            <NotificationBell />
            <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink sm:px-3" href="/dashboard">
              <Compass aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Overview</span>
            </Link>
            <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink sm:px-3" href="/profile">
              <UserRound aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Profile</span>
            </Link>
            <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink sm:px-3" href="/verification/status">
              <ShieldCheck aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Verification</span>
            </Link>
            {isStudent && <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink sm:px-3" href="/referrals">
              <Gift aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Referrals</span>
            </Link>}
            <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink sm:px-3" href="/organiser/dashboard">
              <Building2 aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Organiser</span>
            </Link>
            {isReviewer && <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink sm:px-3" href="/admin">
              <ShieldCheck aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Trust and safety</span>
            </Link>}
            {isReviewer && <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink sm:px-3" href="/admin/opportunity-submissions">
              <ClipboardCheck aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Opportunity review</span>
            </Link>}
            {isReviewer && <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink sm:px-3" href="/admin/organiser-opportunities">
              <Building2 aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Organisation review</span>
            </Link>}
            {isAdministrator && <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink sm:px-3" href="/admin/students">
              <UsersRound aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Students</span>
            </Link>}
            {isAdministrator && <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink sm:px-3" href="/admin/referrals">
              <Gift aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Referral administration</span>
            </Link>}
            <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink sm:px-3" href="/settings">
              <Settings2 aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Settings</span>
            </Link>
            <span className="hidden h-6 w-px bg-slate-200 sm:block" />
            <LogoutButton compact />
          </nav>
        </div>
      </header>
      <main className="mx-auto min-h-[calc(100vh-72px)] max-w-7xl px-4 py-8 sm:px-8 sm:py-12 lg:px-12">
        {children}
      </main>
    </div>
  );
}

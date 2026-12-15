import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Bookmark, Building2, Compass, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireStudentUser } from "@/features/auth/server/access";

export const metadata = { title: "Your space" };
export const dynamic = "force-dynamic";

type CompletionResult = { complete?: boolean; percentage?: number; missing_fields?: string[] };

export default async function DashboardPage() {
  const { email, supabase, userId } = await requireStudentUser("/dashboard");
  const [{ data: currentApproval }, { data: profile }, { data: completionData }] = await Promise.all([
    supabase.rpc("student_current_verification"),
    supabase.from("profiles").select("display_name").eq("user_id", userId).maybeSingle(),
    supabase.rpc("student_profile_completion"),
  ]);
  if (!currentApproval) redirect("/verification/status");
  const completion = (completionData ?? {}) as CompletionResult;
  if (!completion.complete) redirect("/profile/complete");

  const greeting = profile?.display_name?.trim().split(/\s+/)[0] || "there";
  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">Your Zevunio</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">Welcome, {greeting}.</h1>
          <p className="mt-3 text-sm text-slate-600">Your campus is just the beginning. Signed in as <span className="font-medium text-brand-ink">{email}</span></p>
        </div>
        <StatusBadge label="Student profile · Complete" tone="success" />
      </div>
      <Card className="mt-8 overflow-hidden rounded-[28px] border-violet-100">
        <div className="grid gap-8 p-6 sm:p-9 md:grid-cols-[1fr_auto] md:items-center">
          <div className="max-w-2xl">
            <span className="grid size-11 place-items-center rounded-2xl bg-violet-100 text-brand-primary"><Sparkles aria-hidden="true" className="size-5" /></span>
            <h2 className="mt-5 text-xl font-semibold tracking-tight text-brand-ink">You’re ready to explore.</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Your current student verification and required profile details are complete. Zevunio’s opportunity discovery experience is being prepared.</p>
          </div>
          <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">Verified affiliation · Current</div>
        </div>
        <div className="border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:px-9">
          <Link className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-ink hover:bg-slate-50" href="/profile">View your profile<ArrowRight aria-hidden="true" className="size-4" /></Link>
        </div>
      </Card>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card className="rounded-2xl p-5">
          <span className="grid size-9 place-items-center rounded-xl bg-violet-100 text-brand-primary"><Compass aria-hidden="true" className="size-4" /></span>
          <h2 className="mt-4 text-sm font-semibold text-brand-ink">Discover opportunities</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">The opportunity discovery experience is coming soon. Your access will be available here as it is introduced.</p>
        </Card>
        <Card className="rounded-2xl p-5">
          <span className="grid size-9 place-items-center rounded-xl bg-slate-100 text-slate-700"><Bookmark aria-hidden="true" className="size-4" /></span>
          <h2 className="mt-4 text-sm font-semibold text-brand-ink">Saved for later</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">Save opportunities and track important deadlines when discovery launches.</p>
        </Card>
        <Card className="rounded-2xl p-5 sm:col-span-2">
          <span className="grid size-9 place-items-center rounded-xl bg-slate-100 text-slate-700"><Building2 aria-hidden="true" className="size-4" /></span>
          <h2 className="mt-4 text-sm font-semibold text-brand-ink">Represent an organisation?</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">Start an application for your college, club or organisation. Publishing remains disabled until review is complete.</p>
          <Link className="mt-4 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-primary hover:text-violet-800" href="/onboarding/organiser">Start organiser setup<ArrowRight aria-hidden="true" className="size-4" /></Link>
        </Card>
      </div>
    </div>
  );
}

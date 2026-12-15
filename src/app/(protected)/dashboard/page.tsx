import Link from "next/link";
import { ArrowRight, Bookmark, Building2, Clock3, Compass, LockKeyhole, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireAuthenticatedUser } from "@/features/auth/server/access";

export const metadata = { title: "Your space" };
export const dynamic = "force-dynamic";

const statusLabel: Record<string, string> = {
  not_submitted: "Not started",
  pending_review: "Under review",
  approved: "Verified",
  rejected: "Action needed",
  expired: "Reverification needed",
  revoked: "Access restricted",
};

function hasExpired(expiresAt: string | null | undefined) {
  return Boolean(expiresAt && Date.parse(expiresAt) <= Date.now());
}

export default async function DashboardPage() {
  const { email, supabase, userId } = await requireAuthenticatedUser();
  const [{ data: verification }, { data: profile }, { data: studentProfile }] = await Promise.all([
    supabase.from("student_verifications").select("status, expires_at").eq("user_id", userId).maybeSingle(),
    supabase.from("profiles").select("display_name").eq("user_id", userId).maybeSingle(),
    supabase.from("student_profiles").select("college_id, academic_reverification_required_at").eq("user_id", userId).maybeSingle(),
  ]);
  const expired = verification?.status === "approved" && hasExpired(verification.expires_at);
  const needsReverification = Boolean(studentProfile?.academic_reverification_required_at) || expired;
  const status = needsReverification ? "expired" : verification?.status ?? "not_submitted";
  const profileComplete = Boolean(profile?.display_name && studentProfile?.college_id);
  const greeting = profile?.display_name?.trim().split(/\s+/)[0] || "there";

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">Your Zevunio</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">Welcome, {greeting}.</h1>
          <p className="mt-3 text-sm text-slate-600">Your campus is just the beginning. Signed in as <span className="font-medium text-brand-ink">{email}</span></p>
        </div>
        <StatusBadge label={`College verification · ${needsReverification ? "Reverification needed" : statusLabel[status] ?? "Not started"}`} tone={status === "approved" ? "success" : status === "revoked" ? "danger" : "warning"} />
      </div>

      <Card aria-labelledby="welcome-heading" className="mt-8 overflow-hidden rounded-[28px] border-violet-100">
        <div className="grid gap-8 p-6 sm:p-9 md:grid-cols-[1fr_auto] md:items-center">
          <div className="max-w-2xl">
            <span className="grid size-11 place-items-center rounded-2xl bg-violet-100 text-brand-primary"><Sparkles aria-hidden="true" className="size-5" /></span>
            <h2 className="mt-5 text-xl font-semibold tracking-tight text-brand-ink" id="welcome-heading">{profileComplete ? "Your profile is ready for review." : "Your profile comes first."}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{needsReverification ? "Your academic details changed after review. Protected discovery stays paused until the updated affiliation is checked." : profileComplete ? "Your academic details and interests help reviewers and, after verification, guide relevant discovery." : "Add your college, programme and interests. Opportunity discovery stays protected until your college affiliation is reviewed."}</p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
            {status === "pending_review" ? <Clock3 aria-hidden="true" className="size-4 text-amber-600" /> : <LockKeyhole aria-hidden="true" className="size-4 text-brand-primary" />}
            <span>{status === "approved" && !needsReverification ? "Your affiliation is verified." : "Opportunity access is protected."}</span>
          </div>
        </div>
        <div className="border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:px-9">
          <div className="flex flex-wrap items-center gap-3">
            <Link className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700" href="/onboarding/student">{profileComplete ? "Review profile" : "Complete student profile"}<ArrowRight aria-hidden="true" className="size-4" /></Link>
            <Link className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-ink hover:bg-slate-50" href="/verification/status">Verification status</Link>
          </div>
        </div>
      </Card>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card className="rounded-2xl p-5">
          <span className="grid size-9 place-items-center rounded-xl bg-violet-100 text-brand-primary"><Compass aria-hidden="true" className="size-4" /></span>
          <p className="mt-4 text-sm font-semibold text-brand-ink">Discover</p>
          <p className="mt-2 text-sm leading-6 text-slate-500">Opportunity discovery will appear here after your profile and college affiliation are reviewed.</p>
        </Card>
        <Card className="rounded-2xl p-5">
          <span className="grid size-9 place-items-center rounded-xl bg-slate-100 text-slate-700"><Bookmark aria-hidden="true" className="size-4" /></span>
          <p className="mt-4 text-sm font-semibold text-brand-ink">Saved for later</p>
          <p className="mt-2 text-sm leading-6 text-slate-500">Saved opportunities will be available with the discovery experience.</p>
        </Card>
        <Card className="rounded-2xl p-5 sm:col-span-2">
          <span className="grid size-9 place-items-center rounded-xl bg-slate-100 text-slate-700"><Building2 aria-hidden="true" className="size-4" /></span>
          <p className="mt-4 text-sm font-semibold text-brand-ink">Represent an organisation?</p>
          <p className="mt-2 text-sm leading-6 text-slate-500">Start an application for your college, club or organisation. Publishing remains disabled until review is complete.</p>
          <Link className="mt-4 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-primary hover:text-violet-800" href="/onboarding/organiser">Start organiser setup<ArrowRight aria-hidden="true" className="size-4" /></Link>
        </Card>
      </div>
    </div>
  );
}

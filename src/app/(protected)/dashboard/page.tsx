import { ArrowRight, Clock3, LockKeyhole, Sparkles } from "lucide-react";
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

export default async function DashboardPage() {
  const { email, supabase, userId } = await requireAuthenticatedUser();
  const { data: verification } = await supabase
    .from("student_verifications")
    .select("status")
    .eq("user_id", userId)
    .maybeSingle();
  const status = verification?.status ?? "not_submitted";

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">Your Zevunio</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">A place for what’s next.</h1>
          <p className="mt-3 text-sm text-slate-600">Signed in as <span className="font-medium text-brand-ink">{email}</span></p>
        </div>
        <StatusBadge label={`College verification · ${statusLabel[status] ?? "Not started"}`} tone={status === "approved" ? "success" : status === "revoked" ? "danger" : "warning"} />
      </div>

      <Card aria-labelledby="welcome-heading" className="mt-8 overflow-hidden rounded-[28px] border-violet-100">
        <div className="grid gap-8 p-6 sm:p-9 md:grid-cols-[1fr_auto] md:items-center">
          <div className="max-w-2xl">
            <span className="grid size-11 place-items-center rounded-2xl bg-violet-100 text-brand-primary"><Sparkles aria-hidden="true" className="size-5" /></span>
            <h2 className="mt-5 text-xl font-semibold tracking-tight text-brand-ink" id="welcome-heading">Your profile comes first.</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Add your college and interests to begin. Student opportunities become available after your college affiliation is reviewed.</p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
            {status === "pending_review" ? <Clock3 aria-hidden="true" className="size-4 text-amber-600" /> : <LockKeyhole aria-hidden="true" className="size-4 text-brand-primary" />}
            <span>{status === "approved" ? "Your feed is ready after onboarding." : "Opportunity access is protected."}</span>
          </div>
        </div>
        <div className="border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:px-9">
          <p className="flex items-center gap-2 text-xs leading-5 text-slate-500"><ArrowRight aria-hidden="true" className="size-3.5 text-brand-primary" /> Continue with your profile setup to personalise the experience.</p>
        </div>
      </Card>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card className="rounded-2xl p-5">
          <p className="text-sm font-semibold text-brand-ink">Discover</p>
          <p className="mt-2 text-sm leading-6 text-slate-500">Your opportunity feed will appear here after onboarding and verification.</p>
        </Card>
        <Card className="rounded-2xl p-5">
          <p className="text-sm font-semibold text-brand-ink">Saved for later</p>
          <p className="mt-2 text-sm leading-6 text-slate-500">Keep track of opportunities you want to revisit.</p>
        </Card>
      </div>
    </div>
  );
}

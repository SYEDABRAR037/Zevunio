import Link from "next/link";
import { ArrowUpRight, Clock3, FileCheck2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireOpportunityStudent } from "@/features/opportunities/access";
import { DiscoveryShell } from "@/features/opportunities/discovery-shell";
import { toIndiaDate } from "@/features/opportunities/types";

export const metadata = { title: "My submissions" };
export const dynamic = "force-dynamic";

export default async function MySubmissionsPage({ searchParams }: { searchParams: Promise<{ submitted?: string; poster?: string }> }) {
  const { submitted, poster } = await searchParams;
  const { supabase, userId } = await requireOpportunityStudent("/submissions");
  const { data: submissions, error } = await supabase.from("opportunity_submissions")
    .select("id,opportunity_id,status,created_at,moderation_note")
    .eq("submitter_id", userId).order("created_at", { ascending: false }).limit(50);
  const ids = (submissions ?? []).map((submission) => submission.opportunity_id);
  const { data: opportunities } = ids.length ? await supabase.from("opportunities")
    .select("id,title,status,registration_deadline,starts_at,updated_at")
    .in("id", ids) : { data: [] };
  const titleById = new Map((opportunities ?? []).map((opportunity) => [opportunity.id, opportunity]));

  return <DiscoveryShell active="/submissions"><div className="mx-auto max-w-4xl">
    <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary-contrast">Your activity</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">My submissions</h1><p className="mt-2 text-sm text-slate-600">Track listings you shared for moderation.</p>
    {submitted === "1" && <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">Your listing was sent for review. It will appear here while it is being checked.</p>}
    {poster === "failed" && <p role="status" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">The listing was submitted, but its poster could not be attached. It remains in review without an image.</p>}
    {error ? <p role="alert" className="mt-6 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">Your submission list is unavailable. Reload to try again.</p>
      : (submissions ?? []).length === 0 ? <div className="mt-7 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><FileCheck2 aria-hidden="true" className="mx-auto size-7 text-slate-400" /><h2 className="mt-3 font-semibold text-brand-ink">Nothing submitted yet</h2><p className="mt-2 text-sm text-slate-600">Share an opportunity you find and follow its review status here.</p><Link className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-brand-primary-contrast px-4 text-sm font-semibold text-white hover:bg-brand-primary" href="/opportunities/submit">Submit an opportunity <ArrowUpRight aria-hidden="true" className="size-4" /></Link></div>
        : <ul className="mt-6 space-y-4">{(submissions ?? []).map((submission) => {
          const opportunity = titleById.get(submission.opportunity_id);
          const label = submission.status === "published" ? "Approved and published" : submission.status === "rejected" ? "Needs attention" : "Pending review";
          const tone = submission.status === "published" ? "success" : submission.status === "rejected" ? "danger" : "warning";
          return <li key={submission.id}><Card className="rounded-2xl p-5"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div><StatusBadge label={label} tone={tone} /><h2 className="mt-3 text-lg font-semibold text-brand-ink">{opportunity?.title ?? "Submitted opportunity"}</h2><p className="mt-1 flex items-center gap-2 text-xs text-slate-500"><Clock3 aria-hidden="true" className="size-3.5" />Sent {toIndiaDate(submission.created_at)} IST</p>{submission.moderation_note && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm leading-6 text-slate-700">Reviewer feedback: {submission.moderation_note}</p>}{submission.status === "pending_review" && <p className="mt-2 text-xs text-slate-500">No fixed review time is promised. You will receive an in-app update when there is a decision.</p>}</div>{opportunity?.status === "published" && <Link href={`/opportunities/${opportunity.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-brand-ink hover:bg-slate-50">View listing <ArrowUpRight aria-hidden="true" className="size-4" /></Link>}</div></Card></li>;
        })}</ul>}
  </div></DiscoveryShell>;
}

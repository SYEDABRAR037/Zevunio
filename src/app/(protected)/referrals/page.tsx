import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Gift, Milestone, Sparkles, UsersRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireOpportunityStudent } from "@/features/opportunities/access";
import { ReferralShareActions } from "@/features/referrals/referral-share-actions";
import { getTrustedSiteOrigin } from "@/lib/auth/redirects";

export const dynamic = "force-dynamic";
export const metadata = { title: "Referrals and Z Points | Zevunio" };

const progressLabels: Record<string, string> = {
  awaiting_email_confirmation: "Awaiting email confirmation",
  awaiting_student_verification: "Awaiting student verification",
  awaiting_profile_completion: "Awaiting profile completion",
  awaiting_processing: "Awaiting qualification check",
  under_review: "Under review",
  qualified: "Qualified",
  rejected: "Not eligible",
  reversed: "Reward reversed",
};

export default async function ReferralsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase } = await requireOpportunityStudent("/referrals");
  const params = await searchParams;
  const pageValue = typeof params.page === "string" ? params.page : "0";
  const page = Math.max(0, Math.min(100, Number.parseInt(pageValue, 10) || 0));
  const reconcileResult = await supabase.rpc("reconcile_my_referrals", { p_limit: 50 });
  if (reconcileResult.error) throw new Error("Referral information is temporarily unavailable.");
  const [summaryResult, referralsResult, historyResult] = await Promise.all([
    supabase.rpc("my_referral_summary"),
    supabase.rpc("my_referrals", { p_limit: 10, p_offset: page * 10 }),
    supabase.rpc("my_z_points_history", { p_limit: 10, p_offset: page * 10 }),
  ]);
  if (summaryResult.error || referralsResult.error || historyResult.error) {
    throw new Error("Referral information is temporarily unavailable.");
  }
  const summary = summaryResult.data?.[0];
  if (!summary) throw new Error("Referral information is temporarily unavailable.");
  const link = `${getTrustedSiteOrigin()}/signup/student?ref=${encodeURIComponent(summary.referral_code)}`;
  const milestones = Array.isArray(summary.milestone_progress) ? summary.milestone_progress as Array<{ target?: number; completed?: number }> : [];
  const referralRows = referralsResult.data ?? [];
  const history = historyResult.data ?? [];

  return <div className="mx-auto max-w-5xl space-y-7">
    <header>
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Community growth</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-brand-ink sm:text-4xl">Referrals and Z Points</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Invite another student to discover opportunities across India. A referral counts only after the new student confirms email, receives current student approval and completes the required profile.</p>
    </header>

    <section aria-label="Referral overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card className="p-5"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Available balance</p><p className="mt-2 flex items-baseline gap-2 text-3xl font-bold text-brand-ink"><Sparkles aria-hidden="true" className="size-6 text-brand-primary-contrast" />{summary.points_balance.toLocaleString("en-IN")}</p><p className="mt-1 text-xs text-slate-500">Z Points · provisional programme</p></Card>
      <Card className="p-5"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Attributed registrations</p><p className="mt-2 text-3xl font-bold text-brand-ink">{summary.attributed_count}</p><p className="mt-1 text-xs text-slate-500">Code submitted at new account creation</p></Card>
      <Card className="p-5"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pending referrals</p><p className="mt-2 text-3xl font-bold text-brand-ink">{summary.pending_count}</p><p className="mt-1 text-xs text-slate-500">Progress is shown without private account details</p></Card>
      <Card className="p-5"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Successful referrals</p><p className="mt-2 text-3xl font-bold text-brand-ink">{summary.successful_count}</p><p className="mt-1 text-xs text-slate-500">Awards are issued once after all checks pass</p></Card>
    </section>

    <Card className="overflow-hidden rounded-[28px]">
      <div className="bg-brand-ink p-5 text-white sm:p-7">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-aqua">Your referral code</p>
        <p className="mt-2 font-mono text-2xl font-bold tracking-widest" data-testid="referral-code">{summary.referral_code}</p>
        <div className="mt-4 rounded-xl border border-white/15 bg-white/5 p-3">
          <label className="text-xs font-semibold text-brand-aqua" htmlFor="referral-link">Shareable link</label>
          <input id="referral-link" readOnly value={link} className="mt-1 min-h-11 w-full rounded-lg border border-white/20 bg-white px-3 text-xs text-brand-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-aqua" />
        </div>
        <ReferralShareActions code={summary.referral_code} link={link} />
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-3 sm:p-7">
        <div className="flex gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-pale text-brand-primary-contrast"><UsersRound aria-hidden="true" className="size-4" /></span><div><h2 className="text-sm font-semibold text-brand-ink">1. Share your link</h2><p className="mt-1 text-xs leading-5 text-slate-600">A new student can use or change your code before signup.</p></div></div>
        <div className="flex gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-pale text-brand-primary-contrast"><ArrowDownLeft aria-hidden="true" className="size-4" /></span><div><h2 className="text-sm font-semibold text-brand-ink">2. They complete Zevunio</h2><p className="mt-1 text-xs leading-5 text-slate-600">Email confirmation, current student verification and profile completion are required.</p></div></div>
        <div className="flex gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Gift aria-hidden="true" className="size-4" /></span><div><h2 className="text-sm font-semibold text-brand-ink">3. Points are credited</h2><p className="mt-1 text-xs leading-5 text-slate-600">The provisional local policy awards 100 Z Points for a qualifying referral.</p></div></div>
      </div>
    </Card>

    <section aria-labelledby="milestones-heading">
      <div className="mb-3 flex items-center gap-2"><Milestone aria-hidden="true" className="size-5 text-brand-primary-contrast" /><h2 id="milestones-heading" className="text-lg font-semibold text-brand-ink">Community milestones</h2></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{milestones.map((milestone) => {
        const target = Number(milestone.target ?? 0);
        const completed = Number(milestone.completed ?? 0);
        const progress = target > 0 ? Math.min(100, Math.round((completed / target) * 100)) : 0;
        return <Card key={target} className="p-4"><p className="text-sm font-semibold text-brand-ink">{target} successful</p><p className="mt-1 text-xs text-slate-600">{completed} of {target}</p><div role="progressbar" aria-label={`${target} referral milestone`} aria-valuemin={0} aria-valuemax={target} aria-valuenow={completed} className="mt-3 h-2 rounded-full bg-slate-100"><span className="block h-full rounded-full bg-brand-primary" style={{ width: `${progress}%` }} /></div></Card>;
      })}</div>
      <p className="mt-2 text-xs text-slate-500">Milestones show progress only. They do not add points or promise prizes.</p>
    </section>

    <section aria-labelledby="referral-history-heading">
      <div className="mb-3 flex items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Privacy-safe progress</p><h2 id="referral-history-heading" className="mt-1 text-lg font-semibold text-brand-ink">Referral history</h2></div><span className="text-xs text-slate-500">No referred student profile details are shown</span></div>
      {referralRows.length === 0 ? <Card className="border-dashed p-8 text-center"><UsersRound aria-hidden="true" className="mx-auto size-7 text-slate-400" /><p className="mt-3 text-sm font-semibold text-brand-ink">Your first referral will appear here</p><p className="mt-1 text-sm text-slate-600">Share your code when you are ready. Link visits are not counted as referrals.</p></Card> : <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Referral</th><th className="px-4 py-3">Progress</th><th className="px-4 py-3">Date</th><th className="px-4 py-3 text-right">Points</th></tr></thead><tbody>{referralRows.map((row) => <tr key={row.referral_id} className="border-t border-slate-100"><td className="px-4 py-3 font-mono text-xs">{row.referral_id.slice(0, 8).toUpperCase()}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{progressLabels[row.progress] ?? "In progress"}</span></td><td className="px-4 py-3 text-xs text-slate-600">{new Date(row.attributed_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}</td><td className="px-4 py-3 text-right font-semibold">{row.points_awarded > 0 ? `+${row.points_awarded}` : row.points_awarded < 0 ? `${row.points_awarded}` : "—"}</td></tr>)}</tbody></table></div>}
      <div className="mt-3 flex justify-end gap-2">{page > 0 && <Link href={`/referrals?page=${page - 1}`} className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold">Previous</Link>}{referralRows.length === 10 && <Link href={`/referrals?page=${page + 1}`} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm font-semibold">More <ArrowUpRight aria-hidden="true" className="size-4" /></Link>}</div>
    </section>

    <section aria-labelledby="points-history-heading">
      <div className="mb-3 flex items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Append-oriented account history</p><h2 id="points-history-heading" className="mt-1 text-lg font-semibold text-brand-ink">Z Points activity</h2></div><span className="text-xs text-slate-500">Pending referrals are excluded from balance</span></div>
      {history.length === 0 ? <Card className="border-dashed p-6 text-sm text-slate-600">No Z Points transactions yet. A pending referral is not an earned award.</Card> : <div className="space-y-2">{history.map((item) => <Card key={item.transaction_id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"><div><p className="text-sm font-semibold text-brand-ink">{item.description}</p><p className="mt-1 text-xs text-slate-500">{new Date(item.transaction_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}{item.referral_reference ? ` · ${item.referral_reference}` : ""}</p></div><div className="text-right"><p className={`text-sm font-bold ${item.points_delta < 0 ? "text-rose-700" : "text-emerald-700"}`}>{item.points_delta > 0 ? "+" : ""}{item.points_delta} Z Points</p><p className="text-xs text-slate-500">Balance {item.running_balance}</p></div></Card>)}</div>}
      <div className="mt-3 flex justify-end gap-2">{page > 0 && <Link href={`/referrals?page=${page - 1}`} className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold">Previous</Link>}{history.length === 10 && <Link href={`/referrals?page=${page + 1}`} className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold">More transactions</Link>}</div>
    </section>

    <Card className="bg-brand-pale/60 p-5"><h2 className="text-sm font-semibold text-brand-ink">About this provisional programme</h2><p className="mt-2 text-sm leading-6 text-slate-700">Z Points currently have no established monetary value, cash withdrawal, transfer or redemption option. Qualification checks use current records and may require human review. Ordinary verification expiry does not reverse a previously earned reward.</p><Link href="/settings" className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-brand-aqua bg-white px-3 text-sm font-semibold text-brand-ink">Account settings</Link></Card>
  </div>;
}

import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Gift, ShieldAlert, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { AdminNavigation } from "@/features/moderation/admin-navigation";
import { requireAdministrator } from "@/features/auth/server/access";
import { adjustZPointsAction, createReferralPolicyAction, disableReferralCodeAction, reviewReferralAction, rotateReferralCodeAction } from "@/features/referrals/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Referral management | Zevunio" };

type Summary = {
  attributed?: number;
  pending?: number;
  successful?: number;
  rejected?: number;
  reversed?: number;
  under_review?: number;
  points_issued?: number;
  points_reversed?: number;
  outstanding_balance?: number;
};

export default async function AdminReferralsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { supabase } = await requireAdministrator("/admin/referrals");
  const search = (typeof params.q === "string" ? params.q : "").slice(0, 120);
  const status = typeof params.status === "string" && ["pending", "qualified", "rejected", "reversed", "under_review"].includes(params.status) ? params.status : null;
  const fromValue = typeof params.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.from) ? Date.parse(`${params.from}T00:00:00.000Z`) : Number.NaN;
  const toValue = typeof params.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.to) ? Date.parse(`${params.to}T00:00:00.000Z`) : Number.NaN;
  const from = Number.isFinite(fromValue) ? new Date(fromValue).toISOString() : null;
  const to = Number.isFinite(toValue) ? new Date(toValue + 86400000).toISOString() : null;
  const offset = Math.max(0, Math.min(10000, Number.parseInt(typeof params.offset === "string" ? params.offset : "0", 10) || 0));
  const [summaryResult, referralsResult, ledgerResult] = await Promise.all([
    supabase.rpc("admin_referral_summary"),
    supabase.rpc("admin_referrals", {
      p_search: search || undefined,
      p_status: status ?? undefined,
      p_from: from ?? undefined,
      p_to: to ?? undefined,
      p_limit: 25,
      p_offset: offset,
    }),
    supabase.rpc("admin_referral_ledger", { p_limit: 10, p_offset: 0 }),
  ]);
  if (summaryResult.error || referralsResult.error || ledgerResult.error) throw new Error("Administrator referral records are temporarily unavailable.");
  const summary = (summaryResult.data ?? {}) as Summary;
  const rows = referralsResult.data ?? [];
  const ledger = ledgerResult.data ?? [];
  const notice = typeof params.notice === "string" ? params.notice.slice(0, 180) : "";
  const nextOffset = offset + 25;
  const nextQuery = new URLSearchParams({ ...(search ? { q: search } : {}), ...(status ? { status } : {}), ...(typeof params.from === "string" ? { from: params.from } : {}), ...(typeof params.to === "string" ? { to: params.to } : {}), offset: String(nextOffset) });
  const prevQuery = new URLSearchParams({ ...(search ? { q: search } : {}), ...(status ? { status } : {}), ...(typeof params.from === "string" ? { from: params.from } : {}), ...(typeof params.to === "string" ? { to: params.to } : {}), offset: String(Math.max(0, offset - 25)) });

  return <div className="mx-auto max-w-6xl space-y-7">
    <header><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Administrator controls</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-brand-ink sm:text-4xl">Referrals and Z Points</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">Review referral progress, record fraud decisions, disable compromised codes and inspect the append-oriented points ledger. Content moderators and verification reviewers do not receive this access.</p></header>
    <AdminNavigation administrator />
    {notice && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">{notice}</p>}

    <section aria-label="Referral totals" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {[["Attributed registrations", summary.attributed], ["Pending", summary.pending], ["Successful", summary.successful], ["Under review", summary.under_review], ["Rejected", summary.rejected], ["Reversed", summary.reversed], ["Points issued", summary.points_issued], ["Outstanding balance", summary.outstanding_balance]].map(([label, amount]) => <Card key={String(label)} className="p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 flex items-center gap-2 text-2xl font-bold text-brand-ink"><Sparkles aria-hidden="true" className="size-4 text-brand-primary-contrast" />{Number(amount ?? 0).toLocaleString("en-IN")}</p></Card>)}
      <Card className="p-4 sm:col-span-2 lg:col-span-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Points reversed</p><p className="mt-2 text-xl font-bold text-brand-ink">{Number(summary.points_reversed ?? 0).toLocaleString("en-IN")}</p></Card>
    </section>

    <form method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
      <label className="text-xs font-semibold text-slate-600 lg:col-span-2">Search referral, code or student name<input name="q" maxLength={120} defaultValue={search} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal" /></label>
      <label className="text-xs font-semibold text-slate-600">Status<select name="status" defaultValue={status ?? ""} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal"><option value="">All statuses</option><option value="pending">Pending</option><option value="under_review">Under review</option><option value="qualified">Qualified</option><option value="rejected">Rejected</option><option value="reversed">Reversed</option></select></label>
      <label className="text-xs font-semibold text-slate-600">From<input name="from" type="date" defaultValue={typeof params.from === "string" ? params.from : ""} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal" /></label>
      <label className="text-xs font-semibold text-slate-600">To<input name="to" type="date" defaultValue={typeof params.to === "string" ? params.to : ""} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal" /></label>
      <div className="flex items-end gap-2 lg:col-span-5"><button className="min-h-10 rounded-xl bg-brand-ink px-4 text-sm font-semibold text-white">Apply filters</button><Link href="/admin/referrals" className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold">Clear</Link></div>
    </form>

    <section aria-labelledby="queue-heading"><h2 id="queue-heading" className="mb-3 text-xl font-semibold text-brand-ink">Referral queue</h2>
      {rows.length === 0 ? <Card className="border-dashed p-9 text-center"><ArrowDownLeft aria-hidden="true" className="mx-auto size-7 text-slate-400" /><p className="mt-3 text-sm font-semibold text-brand-ink">No matching referrals</p><p className="mt-1 text-sm text-slate-600">Try a different search or date range.</p></Card> : <div className="space-y-3">{rows.map((row) => <Card key={row.referral_id} className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-base font-semibold text-brand-ink">{row.referrer_name} invited {row.referred_name}</h3><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold">{row.review_status === "under_review" ? "Under review" : row.status.replaceAll("_", " ")}</span></div><p className="mt-2 break-all font-mono text-xs text-slate-600">{row.code} · Referral {row.referral_id.slice(0, 8).toUpperCase()}</p><p className="mt-2 text-xs text-slate-500">Attributed {new Date(row.attributed_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}{row.qualified_at ? ` · Qualified ${new Date(row.qualified_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}` : ""}</p><p className="mt-2 text-xs text-slate-600">Award policy · {row.reward_points ? `${row.reward_points} Z Points` : "Not awarded"} · Reversed {row.points_reversed}</p><p className="mt-1 break-all text-[11px] text-slate-500">Referrer {row.referrer_user_id} · Referred {row.referred_user_id}</p></div>
        <div className="grid gap-2 sm:grid-cols-2 xl:w-[420px]">
          <details className="rounded-xl border border-slate-200 p-3 sm:col-span-2"><summary className="cursor-pointer text-sm font-semibold text-brand-ink">Review referral</summary><div className="mt-3 grid gap-2"><p className="text-xs leading-5 text-slate-600">Confirming fraud rejects a pending referral or reverses its original award. It does not rewrite past ledger rows.</p><form action={reviewReferralAction} className="grid gap-2"><input type="hidden" name="referral_id" value={row.referral_id} /><label className="text-xs font-semibold text-slate-600">Decision<select name="decision" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm font-normal"><option value="under_review">Place under review</option><option value="clear">Clear review</option><option value="confirm_fraud">Confirm fraud (may reverse award)</option></select></label><label className="text-xs font-semibold text-slate-600">Reason<textarea required minLength={8} maxLength={1000} name="reason" rows={2} className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600">Type REVERSE to confirm a fraud decision<input name="confirmation" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 px-2 text-sm font-normal" /></label><button className="min-h-10 rounded-lg bg-brand-ink px-3 text-sm font-semibold text-white">Save review</button></form></div></details>
          {row.code_status === "active" && <><form action={disableReferralCodeAction} className="grid gap-2 rounded-xl border border-slate-200 p-3"><input type="hidden" name="code_id" value={row.code_id} /><label className="text-xs font-semibold text-slate-600">Reason to disable code<textarea required minLength={8} maxLength={1000} name="reason" rows={2} className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" /></label><button className="min-h-10 rounded-lg border border-rose-200 px-3 text-sm font-semibold text-rose-800">Disable code</button></form><form action={rotateReferralCodeAction} className="grid gap-2 rounded-xl border border-slate-200 p-3"><input type="hidden" name="code_id" value={row.code_id} /><label className="text-xs font-semibold text-slate-600">Reason to rotate code<textarea required minLength={8} maxLength={1000} name="reason" rows={2} className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" /></label><button className="min-h-10 rounded-lg border border-slate-200 px-3 text-sm font-semibold">Rotate code</button></form></>}
        </div></div>
      </Card>)}</div>}
      <div className="mt-3 flex justify-end gap-2">{offset > 0 && <Link href={`/admin/referrals?${prevQuery}`} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm font-semibold"><ArrowDownLeft aria-hidden="true" className="size-4" />Previous</Link>}{rows.length === 25 && <Link href={`/admin/referrals?${nextQuery}`} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm font-semibold">Next<ArrowUpRight aria-hidden="true" className="size-4" /></Link>}</div>
    </section>

    <section className="grid gap-5 lg:grid-cols-2">
      <Card className="p-5"><div className="flex items-center gap-2"><ShieldAlert aria-hidden="true" className="size-5 text-brand-primary-contrast" /><h2 className="text-lg font-semibold text-brand-ink">Record a points adjustment</h2></div><p className="mt-2 text-xs leading-5 text-slate-600">Only administrators may record reasoned integer adjustments. The database blocks adjustments to the acting administrator’s own account and prevents duplicate keys.</p><form action={adjustZPointsAction} className="mt-4 grid gap-3"><label className="text-xs font-semibold text-slate-600">Student account UUID<input required name="student_user_id" pattern="[0-9a-fA-F-]{36}" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 px-2 font-mono text-xs font-normal" /></label><label className="text-xs font-semibold text-slate-600">Points change<input required name="points" type="number" min={-10000} max={10000} step={1} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 px-2 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600">Reason<textarea required name="reason" minLength={8} maxLength={1000} rows={2} className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600">Idempotency key<input required name="idempotency_key" minLength={8} maxLength={120} pattern="[A-Za-z0-9._:-]{8,120}" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 px-2 font-mono text-xs font-normal" /></label><label className="text-xs font-semibold text-slate-600">Type ADJUST to confirm<input required name="confirmation" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 px-2 text-sm font-normal" /></label><button className="min-h-10 rounded-xl bg-brand-ink px-4 text-sm font-semibold text-white">Record adjustment</button></form></Card>
      <Card className="p-5"><div className="flex items-center gap-2"><Gift aria-hidden="true" className="size-5 text-brand-primary-contrast" /><h2 className="text-lg font-semibold text-brand-ink">Schedule a future policy version</h2></div><p className="mt-2 text-xs leading-5 text-slate-600">Policy changes affect future qualifications according to their UTC effective timestamp. Historical awards retain the policy version used.</p><form action={createReferralPolicyAction} className="mt-4 grid gap-3"><label className="text-xs font-semibold text-slate-600">Reward points<input required name="reward_points" type="number" min={1} max={100000} step={1} defaultValue={100} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 px-2 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600">Effective timestamp (UTC ISO 8601)<input required name="effective_at" placeholder="2027-01-01T00:00:00Z" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 px-2 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600">Policy label<input required name="label" minLength={4} maxLength={160} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 px-2 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600">Reason<textarea required name="reason" minLength={8} maxLength={1000} rows={2} className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-600">Type CREATE to confirm<input required name="confirmation" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 px-2 text-sm font-normal" /></label><button className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold">Create future policy</button></form></Card>
    </section>

    <section aria-labelledby="ledger-heading"><h2 id="ledger-heading" className="mb-3 text-xl font-semibold text-brand-ink">Recent ledger transactions</h2>{ledger.length === 0 ? <Card className="p-5 text-sm text-slate-600">No point transactions have been recorded.</Card> : <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Referral</th><th className="px-4 py-3">Reason</th><th className="px-4 py-3 text-right">Points</th></tr></thead><tbody>{ledger.map((entry) => <tr key={entry.transaction_id} className="border-t border-slate-100"><td className="px-4 py-3"><span className="font-medium">{entry.student_name}</span><span className="block break-all font-mono text-[10px] text-slate-500">{entry.student_user_id}</span></td><td className="px-4 py-3">{entry.transaction_type.replaceAll("_", " ")}</td><td className="px-4 py-3 font-mono text-xs">{entry.referral_id?.slice(0, 8) ?? "—"}</td><td className="max-w-xs px-4 py-3 text-xs text-slate-600">{entry.reason ?? "Referral award"}</td><td className="px-4 py-3 text-right font-semibold">{entry.points_delta > 0 ? "+" : ""}{entry.points_delta}</td></tr>)}</tbody></table></div>}</section>
    <p className="text-xs leading-5 text-slate-500">Referral and ledger records are application-protected, append-oriented, and not cryptographically immutable against privileged database owners.</p>
  </div>;
}

import Link from "next/link";
import { ArrowLeft, Award, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireStudentUser } from "@/features/auth/server/access";
import { getMyAmbassadorMemberships } from "@/features/ambassadors/server/data";
import { getAmbassadorGrowth } from "@/features/ambassadors/server/growth-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Campus Impact Score | Zevunio" };

export default async function AmbassadorImpactPage(props: PageProps<"/ambassadors/impact">) {
  const { supabase } = await requireStudentUser("/ambassadors/impact");
  const params = await props.searchParams;
  const memberships = await getMyAmbassadorMemberships(supabase);
  const requested = typeof params.membership === "string" ? params.membership : "";
  const membership = memberships.find((item) => item.membership_id === requested) ?? memberships.find((item) => item.currently_authorized);
  if (!membership?.currently_authorized) return <main className="mx-auto max-w-4xl px-4 py-8"><Card className="p-6"><h1 className="text-2xl font-semibold">Impact history unavailable</h1><p className="mt-2 text-sm text-slate-600">Only a currently authorized ambassador can view this score.</p></Card></main>;
  let growth;
  try { growth = await getAmbassadorGrowth(supabase, membership.membership_id, null, null, null); }
  catch { return <main className="mx-auto max-w-4xl space-y-4 px-4 py-8"><Link href={`/ambassadors/dashboard?membership=${membership.membership_id}`} className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft aria-hidden="true" className="size-4"/>Workspace</Link><Card role="alert" className="p-6"><h1 className="text-xl font-semibold">Impact history could not be loaded</h1><p className="mt-2 text-sm text-slate-600">No local score estimate was substituted. Refresh to retry.</p></Card></main>; }
  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
    <Link href={`/ambassadors/dashboard?membership=${membership.membership_id}`} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft aria-hidden="true" className="size-4"/>Workspace</Link>
    <header><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-forest">Programme contributions</p><h1 className="mt-2 text-3xl font-semibold text-brand-ink">Campus Impact Score</h1><p className="mt-2 text-sm text-slate-600">{membership.programme_name} · {membership.cohort_name}</p></header>
    {!growth.enabled ? <Card className="border-amber-200 bg-amber-50 p-5"><p className="flex items-center gap-2 font-semibold text-amber-950"><ShieldCheck aria-hidden="true" className="size-5"/>Impact awards are disabled</p><p className="mt-2 text-sm text-amber-900">{growth.message ?? "Approved contribution scoring remains disabled pending owner approval."}</p></Card> : <>
      <Card className="border-brand-pale bg-brand-pale p-6"><div className="flex items-start gap-4"><span className="rounded-xl bg-white p-3 text-brand-forest"><Award aria-hidden="true" className="size-6"/></span><div><p className="text-sm font-semibold text-brand-deep">Current score</p><p className="mt-1 text-4xl font-bold tabular-nums text-brand-ink">{(growth.impact_score ?? 0).toLocaleString("en-IN")}</p><p className="mt-2 max-w-2xl text-sm leading-6 text-brand-deep">Scores are created from approved training, reviewed task contributions and qualified referrals using the current versioned programme policy. The score is not money and cannot be redeemed.</p></div></div></Card>
      <section aria-labelledby="impact-history"><h2 id="impact-history" className="text-xl font-semibold text-brand-ink">Recent ledger entries</h2>{!growth.recent_contributions?.length?<Card className="mt-3 border-dashed p-5 text-sm text-slate-600">No approved score entries are recorded yet.</Card>:<ol className="mt-3 space-y-2">{growth.recent_contributions.map((entry,index)=><li key={`${entry.created_at}-${index}`}><Card className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold capitalize text-brand-ink">{entry.type.replaceAll("_"," ")}</p><p className="mt-1 text-xs text-slate-500">{new Date(entry.created_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"})} IST · {entry.entry_type}</p></div><p className={entry.points_delta<0?"font-semibold text-rose-700":"font-semibold text-emerald-800"}>{entry.points_delta>0?"+":""}{entry.points_delta} impact</p></Card></li>)}</ol>}</section>
      <Card className="p-4"><p className="text-sm leading-6 text-slate-600">Z Points are governed by the separate student referral ledger and its provisional reward policy. Current balance {(growth.z_points_balance ?? 0).toLocaleString("en-IN")} Z Points. Neither system provides cash value or redemption.</p><Link href="/referrals" className="mt-3 inline-flex min-h-9 items-center font-semibold text-brand-forest">Open referral and Z Points history</Link></Card>
    </>}
  </main>;
}

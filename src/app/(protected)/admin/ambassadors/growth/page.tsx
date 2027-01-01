import Link from "next/link";
import { ArrowLeft, Download, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { AdminNavigation } from "@/features/moderation/admin-navigation";
import { requireAdministrator } from "@/features/auth/server/access";
import { getAdminAmbassadorMemberships, getAdminAmbassadorProgrammes } from "@/features/ambassadors/server/data";
import { getAdminAmbassadorGrowth, getAdminImpactLedger } from "@/features/ambassadors/server/growth-data";
import { reconcileAmbassadorImpactAction, reverseAmbassadorImpactAction } from "@/features/ambassadors/growth-actions";
import { GrowthChart } from "@/features/ambassadors/components/growth-chart";

export const dynamic = "force-dynamic";
export const metadata = { title: "Campus growth analytics | Zevunio" };
const uuid = (value: string | undefined) => value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : null;
const validDate = (value: string | undefined) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value ? null : value;
};
const shown = (value: number | null | undefined) => value === null || value === undefined ? "Suppressed" : value.toLocaleString("en-IN");

export default async function AdminAmbassadorGrowthPage(props: PageProps<"/admin/ambassadors/growth">) {
  const { supabase } = await requireAdministrator("/admin/ambassadors/growth");
  const query = await props.searchParams;
  const value = (key: string) => typeof query[key] === "string" ? query[key] as string : undefined;
  const since = validDate(value("since"));
  const until = validDate(value("until"));
  const programmeId = uuid(value("programme_id"));
  const cohortId = uuid(value("cohort_id"));
  const collegeId = uuid(value("college_id"));
  const campaignId = uuid(value("campaign_id"));
  const selectedMembership = uuid(value("membership_id"));
  const membershipStatuses = ["training_pending", "active", "suspended", "withdrawn", "expired", "revoked"];
  const membershipStatus = membershipStatuses.includes(value("membership_status") ?? "") ? value("membership_status")! : null;
  const [programmes, memberships, data] = await Promise.all([
    getAdminAmbassadorProgrammes(supabase),
    getAdminAmbassadorMemberships(supabase, 0, membershipStatus),
    getAdminAmbassadorGrowth(supabase, { since, until, programmeId, cohortId, collegeId, campaignId }),
  ]);
  const membership = memberships.rows.find((item) => item.membership_id === selectedMembership);
  let ledger = null;
  if (membership) {
    try { ledger = await getAdminImpactLedger(supabase, membership.membership_id); } catch { ledger = null; }
  }
  const notice = typeof query.notice === "string" ? query.notice.slice(0, 180) : "";
  const cohorts = programmes.flatMap((programme) => programme.cohorts.map((cohort) => ({ ...cohort, programme_id: programme.programme_id, programme_name: programme.name })));
  const campuses = cohorts.flatMap((cohort) => cohort.campuses.map((campus) => ({ ...campus, cohort_id: cohort.cohort_id, cohort_name: cohort.name })));
  const groupSections = [
    { label: "Programmes", rows: data.programmes ?? [] },
    { label: "Cohorts", rows: data.cohorts ?? [] },
    { label: "Campuses", rows: data.campuses ?? [] },
  ];
  const csvQuery = new URLSearchParams();
  if (since) csvQuery.set("since", since);
  if (until) csvQuery.set("until", until);
  if (programmeId) csvQuery.set("programme_id", programmeId);
  if (cohortId) csvQuery.set("cohort_id", cohortId);
  if (collegeId) csvQuery.set("college_id", collegeId);
  if (campaignId) csvQuery.set("campaign_id", campaignId);

  return <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
    <Link href="/admin/ambassadors" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft aria-hidden="true" className="size-4"/>Ambassador administration</Link>
    <AdminNavigation administrator/>
    <header><p className="text-xs font-bold uppercase tracking-[0.15em] text-brand-forest">Administrator workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">Campus growth and impact review</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Aggregate programme, cohort, campus and campaign measures. Small acquisition groups are suppressed. Reconciliation uses approved task, training and referral state and never changes a student’s academic eligibility.</p></header>
    {notice && <p role="status" className="rounded-xl border border-brand-aqua bg-brand-pale px-4 py-3 text-sm text-brand-deep">{notice}</p>}
    {!data.enabled ? <Card className="border-amber-200 bg-amber-50 p-5"><p className="flex items-center gap-2 font-semibold text-amber-950"><ShieldCheck aria-hidden="true" className="size-5"/>Growth reporting is disabled</p><p className="mt-2 text-sm leading-6 text-amber-900">The private default-off flag remains controlled by a separately approved owner operation. No administrator UI enables it.</p></Card> : <>
      <section aria-label="Aggregate growth summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[["Active ambassadors",data.summary?.active_ambassadors],["Campaign visits",data.summary?.visits],["Attributed signups",data.summary?.attributed_signups],["Email confirmed",data.summary?.email_confirmed],["Verified students",data.summary?.verified_students],["Qualified referrals",data.summary?.qualified_referrals],["Campus Impact Score",data.summary?.impact_score]].map(([label,value])=><Card key={String(label)} className="p-4"><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums text-brand-ink">{shown(typeof value === "number" || value === null ? value : undefined)}</p>{data.summary?.suppressed && <p className="mt-1 text-xs text-slate-500">Values under the five-referral privacy threshold are withheld.</p>}</Card>)}
      </section>
      <Card className="p-5"><h2 className="font-semibold text-brand-ink">Scope and date filters</h2><p className="mt-1 text-sm text-slate-600">Date queries are limited to 366 days and use UTC boundaries.</p><form method="get" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="text-sm font-semibold">From<input type="date" name="since" defaultValue={since??""} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 font-normal"/></label><label className="text-sm font-semibold">Through<input type="date" name="until" defaultValue={until??""} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 font-normal"/></label><label className="text-sm font-semibold">Programme<select name="programme_id" defaultValue={programmeId??""} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-normal"><option value="">All programmes</option>{programmes.map((item)=><option key={item.programme_id} value={item.programme_id}>{item.name}</option>)}</select></label><label className="text-sm font-semibold">Cohort<select name="cohort_id" defaultValue={cohortId??""} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-normal"><option value="">All cohorts</option>{cohorts.map((item)=><option key={item.cohort_id} value={item.cohort_id}>{item.programme_name} · {item.name}</option>)}</select></label><label className="text-sm font-semibold">Campus<select name="college_id" defaultValue={collegeId??""} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-normal"><option value="">All campuses</option>{campuses.map((item)=><option key={`${item.cohort_id}-${item.college_id}`} value={item.college_id}>{item.college_name} · {item.cohort_name}</option>)}</select></label><label className="text-sm font-semibold">Campaign<select name="campaign_id" defaultValue={campaignId??""} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-normal"><option value="">All campaigns</option>{(data.rows??[]).map((item)=><option key={item.campaign_id} value={item.campaign_id}>{item.title}</option>)}</select></label><div className="flex items-end gap-2"><button className="min-h-10 rounded-lg bg-brand-ink px-4 text-sm font-semibold text-white">Apply</button><Link href="/admin/ambassadors/growth" className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-3 text-sm font-semibold">Clear</Link></div><a href={`/api/admin/ambassadors/growth-export${csvQuery.size?`?${csvQuery}`:""}`} className="inline-flex min-h-10 items-center justify-center gap-2 self-end rounded-lg border border-slate-300 px-3 text-sm font-semibold text-brand-ink"><Download aria-hidden="true" className="size-4"/>Download aggregate CSV</a></form></Card>
      <GrowthChart title="Attributed signups by campaign" description="Campaign-level records under the privacy threshold are suppressed in the table below." rows={(data.rows??[]).filter((row)=>!row.suppressed).map((row)=>({label:row.title,value:row.attributed_signups??0}))}/>
      <section aria-labelledby="campaign-aggregate-heading"><h2 id="campaign-aggregate-heading" className="text-xl font-semibold text-brand-ink">Campaign performance</h2>{!data.rows?.length?<Card className="mt-3 border-dashed p-5 text-sm text-slate-600">No campaign records match this filter.</Card>:<div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="min-w-full text-left text-sm"><caption className="sr-only">Aggregate campaign results with small groups suppressed</caption><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600"><tr>{["Campaign","Visits","Signups","Email confirmed","Verified","Qualified"].map((label)=><th key={label} scope="col" className="px-4 py-3">{label}</th>)}</tr></thead><tbody>{data.rows.map((row)=><tr key={row.campaign_id} className="border-t border-slate-100"><th scope="row" className="px-4 py-3 font-semibold text-brand-ink">{row.title}</th><td className="px-4 py-3">{shown(row.visits)}</td><td className="px-4 py-3">{shown(row.attributed_signups)}</td><td className="px-4 py-3">{shown(row.email_confirmed)}</td><td className="px-4 py-3">{shown(row.verified_students)}</td><td className="px-4 py-3">{shown(row.qualified_referrals)}</td></tr>)}</tbody></table></div>}</section>
      <div className="grid gap-4 lg:grid-cols-3">{groupSections.map(({ label, rows })=><Card key={label} className="p-5"><h2 className="font-semibold text-brand-ink">{label}</h2>{rows.length===0?<p className="mt-3 text-sm text-slate-600">No matching aggregate records.</p>:<ul className="mt-3 space-y-3">{rows.map((row)=><li key={row.id} className="border-t border-slate-100 pt-3"><p className="text-sm font-semibold">{row.name}{row.state?` · ${row.state}`:""}</p><p className="mt-1 text-xs text-slate-600">{row.suppressed?"Metrics withheld below the five-signup threshold.":`${shown(row.active_ambassadors)} active ambassadors · ${shown(row.visits)} visits · ${shown(row.attributed_signups)} signups · ${shown(row.qualified_referrals)} qualified`}</p></li>)}</ul>}</Card>)}</div>
      <Card className="p-5"><h2 className="text-lg font-semibold text-brand-ink">Score reconciliation and review</h2><p className="mt-1 text-sm leading-6 text-slate-600">Reconciliation is idempotent and reads only reviewer-approved training, task and referral state. Any reversal writes a compensating ledger entry and audit event. Referral-fraud review remains in its existing restricted queue.</p><Link href="/admin/referrals" className="mt-3 inline-flex min-h-9 font-semibold text-brand-forest">Review referral risk cases</Link>
        <form method="get" className="mt-4 flex flex-wrap items-end gap-2"><label className="text-sm font-semibold">Ambassador status<select name="membership_status" defaultValue={membershipStatus??""} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-normal"><option value="">All statuses</option><option value="training_pending">Training pending</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="withdrawn">Withdrawn</option><option value="expired">Expired</option><option value="revoked">Revoked</option></select></label><label className="min-w-64 flex-1 text-sm font-semibold">Membership<select name="membership_id" defaultValue={selectedMembership??""} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-normal"><option value="">Select a member from the first page</option>{memberships.rows.map((item)=><option key={item.membership_id} value={item.membership_id}>{item.applicant_name} · {item.college_name} · {item.status}</option>)}</select></label><button className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold">Load impact ledger</button></form>
        {membership && <><p className="mt-4 text-sm font-semibold text-brand-ink">{membership.applicant_name} · {membership.college_name}</p><form action={reconcileAmbassadorImpactAction} className="mt-2"><input type="hidden" name="membership_id" value={membership.membership_id}/><button className="min-h-10 rounded-lg bg-brand-ink px-3 text-sm font-semibold text-white">Reconcile eligible source records</button></form>{!ledger?<p role="alert" className="mt-3 text-sm text-rose-800">The ledger could not be read. Reload before taking any review action.</p>:ledger.rows.length===0?<p className="mt-3 text-sm text-slate-600">No score entries exist for this membership.</p>:<ol className="mt-4 space-y-3">{ledger.rows.map((entry)=><li key={entry.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold capitalize text-brand-ink">{entry.contribution_type.replaceAll("_"," ")} · {entry.entry_type}</p><p className="font-semibold tabular-nums">{entry.points_delta>0?"+":""}{entry.points_delta}</p></div><p className="mt-1 text-xs text-slate-500">{new Date(entry.created_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"})} IST · source {entry.source_id.slice(0,8)}</p>{entry.reason&&<p className="mt-2 text-sm text-slate-600">{entry.reason}</p>}{entry.entry_type==="award"&&<form action={reverseAmbassadorImpactAction} className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]"><input type="hidden" name="award_id" value={entry.id}/><input type="hidden" name="idempotency_key" value={`campus-impact:${entry.id}:admin-v1`}/><label className="text-xs font-semibold">Review reason<textarea required minLength={8} maxLength={1000} name="reason" rows={2} className="mt-1 block w-full rounded-lg border border-slate-300 p-2 text-sm font-normal" placeholder="Explain the authorized correction"/></label><button className="min-h-10 self-end rounded-lg border border-rose-200 px-3 text-sm font-semibold text-rose-800">Record compensating reversal</button></form>}</li>)}</ol>}</>}
      </Card>
    </>}
  </main>;
}

import Link from "next/link";
import { ArrowLeft, BarChart3 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireOrganisationWorkspace } from "@/features/organiser/access";

export const metadata = { title: "Organisation analytics" };
export const dynamic = "force-dynamic";

function indiaDay(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function subtractDays(date: Date, days: number) {
  return new Date(date.getTime() - days * 24 * 60 * 60 * 1000);
}

export default async function OrganisationAnalyticsPage({ searchParams }: { searchParams: Promise<{ organisation?: string; days?: string }> }) {
  const { organisation, days: rawDays } = await searchParams;
  const days = [7, 30, 90].includes(Number(rawDays)) ? Number(rawDays) : 30;
  const { supabase, workspace } = await requireOrganisationWorkspace(organisation, undefined, "/organiser/analytics");
  const from = indiaDay(subtractDays(new Date(), days - 1));
  const to = indiaDay(new Date());
  const [{ data: metrics, error: metricError }, { data: opportunities, error: opportunityError }] = await Promise.all([
    supabase.from("organisation_opportunity_analytics_daily").select("opportunity_id,event_date,metric,event_count")
      .eq("organisation_id", workspace.id).gte("event_date", from).lte("event_date", to).order("event_date", { ascending: false }).limit(1000),
    supabase.from("opportunities").select("id,title").eq("organisation_id", workspace.id).limit(500),
  ]);
  if (metricError || opportunityError) throw new Error("Organisation analytics could not be loaded.");
  const titles = new Map((opportunities ?? []).map((item) => [item.id, item.title]));
  const metricLabels: Record<string, string> = { detail_view: "Listing views", bookmark: "Bookmarks", registration_click: "External registration clicks" };
  return (
    <div className="mx-auto max-w-5xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-primary-contrast" href="/organiser/dashboard"><ArrowLeft aria-hidden="true" className="size-4" />Organisation workspace</Link>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">{workspace.name}</p><h1 className="mt-2 flex items-center gap-2 text-3xl font-semibold tracking-tight text-brand-ink"><BarChart3 aria-hidden="true" className="size-7 text-brand-primary-contrast" />Opportunity analytics</h1><p className="mt-2 text-sm text-slate-600">Aggregate engagement from {from} through {to} (IST).</p></div>
        <nav aria-label="Analytics date range" className="flex gap-2">{[7, 30, 90].map((range) => <Link aria-current={days === range ? "page" : undefined} className={`rounded-xl px-3 py-2 text-sm font-semibold ${days === range ? "bg-brand-ink text-white" : "bg-white text-brand-ink ring-1 ring-slate-200"}`} href={`/organiser/analytics?organisation=${workspace.id}&days=${range}`} key={range}>{range} days</Link>)}</nav>
      </div>
      <Card className="mt-7 overflow-hidden rounded-[28px]">
        {!metrics?.length ? <div className="p-8 text-center"><h2 className="font-semibold text-brand-ink">No aggregate activity yet</h2><p className="mt-2 text-sm text-slate-600">Listing views, saved-list additions and external registration clicks appear after eligible students use active listings.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[680px] border-collapse text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-4">Opportunity</th><th className="px-5 py-4">Date (IST)</th><th className="px-5 py-4">Metric</th><th className="px-5 py-4 text-right">Count</th></tr></thead><tbody>{metrics.map((row) => <tr key={`${row.opportunity_id}-${row.event_date}-${row.metric}`} className="border-t border-slate-100"><td className="max-w-md px-5 py-4 font-medium text-brand-ink">{titles.get(row.opportunity_id) ?? "Opportunity"}</td><td className="px-5 py-4 text-slate-600">{row.event_date}</td><td className="px-5 py-4 text-slate-600">{metricLabels[row.metric] ?? "Activity"}</td><td className="px-5 py-4 text-right font-semibold text-brand-ink">{row.event_count < 5 ? "Fewer than 5" : row.event_count.toLocaleString("en-IN")}</td></tr>)}</tbody></table></div>}
      </Card>
      <p className="mt-5 rounded-xl bg-slate-100 p-4 text-xs leading-5 text-slate-600">Counts are aggregate events, not unique students, leads, completed registrations, revenue or guarantees. Zevunio does not expose student identities, bookmarks, email addresses, social links, IP addresses or device identifiers. Counts below five are grouped as “Fewer than 5”.</p>
    </div>
  );
}

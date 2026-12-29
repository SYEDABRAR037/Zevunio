import Link from "next/link";
import { Bookmark, CalendarClock, ExternalLink, MapPin } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireOpportunityStudent } from "@/features/opportunities/access";
import { DiscoveryShell } from "@/features/opportunities/discovery-shell";
import { SaveOpportunityButton } from "@/features/opportunities/save-button";
import { formatRegistrationFee, toIndiaDate } from "@/features/opportunities/types";

export const metadata = { title: "Saved opportunities" };
export const dynamic = "force-dynamic";

type Filter = "all" | "open" | "opening_soon" | "closed" | "cancelled";

export default async function SavedPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const params = await searchParams;
  const filter: Filter = params.status === "open" || params.status === "opening_soon" || params.status === "closed" || params.status === "cancelled" ? params.status : "all";
  const { supabase } = await requireOpportunityStudent("/saved");
  const { data: savedRows, error } = await supabase.from("saved_opportunity_details")
    .select("id,title,description,status,registration_deadline,registration_opens_at,starts_at,ends_at,state,city,participation_format,registration_fee,currency_code,participation_mode,minimum_team_size,maximum_team_size,saved_at,saved_status")
    .order("saved_at", { ascending: false }).limit(200);
  const items = (savedRows ?? []).filter((item) => filter === "all" || item.saved_status === filter);

  return <DiscoveryShell active="/saved"><div className="mx-auto max-w-4xl">
    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-primary-contrast"><Bookmark aria-hidden="true" className="size-4" />Your list</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">Saved opportunities</h1><p className="mt-2 text-sm text-slate-600">Keep track of listings and their current registration status.</p>
    <form action="/saved" method="get" className="mt-5 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4"><label className="text-xs font-semibold text-slate-600">Status<select name="status" defaultValue={filter} className="mt-1 block min-h-10 min-w-48 rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-brand-ink"><option value="all">All saved</option><option value="open">Registration open</option><option value="opening_soon">Opening soon</option><option value="closed">Closed</option><option value="cancelled">Cancelled or archived</option></select></label><button className="min-h-10 rounded-xl bg-brand-primary-contrast px-4 text-sm font-semibold text-white" type="submit">Filter</button><a href="/saved" className="min-h-10 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Reset</a></form>
    {error ? <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">Your saved list could not be loaded. Reload to retry.</p>
      : items.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><Bookmark aria-hidden="true" className="mx-auto size-7 text-slate-400" /><h2 className="mt-3 font-semibold text-brand-ink">No saved opportunities here</h2><p className="mt-2 text-sm text-slate-600">Save a listing from your discovery feed or try another status filter.</p><Link className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-brand-primary-contrast px-4 text-sm font-semibold text-white" href="/explore">Explore opportunities</Link></div>
        : <ul className="mt-6 space-y-4">{items.map((item) => <li key={item.id}><Card className="rounded-2xl p-5"><div className="flex flex-col justify-between gap-4 sm:flex-row"><div className="min-w-0"><div className="flex flex-wrap gap-2"><StatusBadge label={item.saved_status === "open" ? "Registration open" : item.saved_status === "opening_soon" ? "Opening soon" : item.saved_status === "cancelled" ? "Cancelled or archived" : "Registration closed"} tone={item.saved_status === "open" ? "success" : item.saved_status === "opening_soon" ? "neutral" : "warning"} /></div><h2 className="mt-3 text-lg font-semibold text-brand-ink"><Link href={`/opportunities/${item.id}`} className="hover:text-brand-primary-contrast">{item.title}</Link></h2><p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-600">{item.description}</p><div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600"><span className="inline-flex items-center gap-1"><CalendarClock aria-hidden="true" className="size-3.5" />Deadline {toIndiaDate(item.registration_deadline)} IST</span><span className="inline-flex items-center gap-1"><MapPin aria-hidden="true" className="size-3.5" />{item.participation_format === "online" ? "Online" : [item.city,item.state].filter(Boolean).join(", ") || "Location pending"}</span><span>{formatRegistrationFee(item.registration_fee,item.currency_code)}</span></div><p className="mt-2 text-xs text-slate-500">Saved {toIndiaDate(item.saved_at)} IST</p></div><div className="flex shrink-0 items-start gap-2"><Link href={`/opportunities/${item.id}`} aria-label={`View ${item.title}`} className="grid size-10 place-items-center rounded-xl border border-slate-200 hover:bg-slate-50"><ExternalLink aria-hidden="true" className="size-4" /></Link><SaveOpportunityButton opportunityId={item.id} initialSaved /></div></div></Card></li>)}</ul>}
    {(savedRows?.length ?? 0) >= 200 && <p className="mt-4 text-xs text-slate-500">Showing your 200 most recently saved listings.</p>}
  </div></DiscoveryShell>;
}

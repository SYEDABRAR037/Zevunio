import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, CalendarClock, MapPin, Monitor, ShieldCheck, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireOpportunityStudent } from "@/features/opportunities/access";
import { DeadlineCountdown } from "@/features/opportunities/deadline-countdown";
import { DetailViewAnalytics } from "@/features/opportunities/detail-view-analytics";
import { DiscoveryShell } from "@/features/opportunities/discovery-shell";
import { ReportOpportunityForm } from "@/features/opportunities/report-form";
import { SaveOpportunityButton } from "@/features/opportunities/save-button";
import { searchOpportunities } from "@/features/opportunities/queries";
import { formatRegistrationFee, safeExternalHostname, toIndiaDate } from "@/features/opportunities/types";
import type { OpportunitySearchRow } from "@/features/opportunities/types";

export const metadata = { title: "Opportunity details" };
export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function location(row: OpportunitySearchRow) {
  if (row.participation_format === "online") return "Online";
  const value = [row.venue, row.city, row.district, row.state].filter(Boolean).join(", ");
  return value || "Location to be announced";
}

export default async function OpportunityDetailPage({ params }: { params: Params }) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();
  const { supabase, userId } = await requireOpportunityStudent(`/opportunities/${id}`);
  const [{ rows }, { data: savedListing }] = await Promise.all([
    searchOpportunities(supabase, { opportunityId: id, pageSize: 1 }),
    supabase.from("saved_opportunities").select("opportunity_id").eq("user_id", userId).eq("opportunity_id", id).maybeSingle(),
  ]);
  const opportunity = rows[0];

  if (!opportunity) {
    const { data: saved } = await supabase.from("saved_opportunities").select("opportunity_id").eq("user_id", userId).eq("opportunity_id", id).maybeSingle();
    if (!saved) notFound();
    const { data: historical } = await supabase.from("opportunities")
      .select("id,title,description,status,registration_deadline,updated_at")
      .eq("id", id).maybeSingle();
    if (!historical) notFound();
    return <DiscoveryShell active="/saved"><div className="mx-auto max-w-3xl"><Link className="inline-flex items-center gap-2 text-sm font-semibold text-brand-primary-contrast hover:underline" href="/saved"><ArrowLeft aria-hidden="true" className="size-4" />Back to saved</Link><Card className="mt-5 rounded-3xl p-6 sm:p-9"><StatusBadge label={historical.status === "cancelled" ? "Cancelled" : historical.status === "archived" ? "Archived" : "Registration closed"} tone="warning" /><h1 className="mt-4 text-3xl font-semibold text-brand-ink">{historical.title}</h1><p className="mt-4 whitespace-pre-line text-sm leading-7 text-slate-700">{historical.description}</p><p className="mt-5 text-sm text-slate-600">This saved listing is no longer available for registration. Deadline was {toIndiaDate(historical.registration_deadline)} IST.</p><p className="mt-4 text-xs text-slate-500">Status updated {toIndiaDate(historical.updated_at)} IST.</p></Card></div></DiscoveryShell>;
  }

  const host = safeExternalHostname(opportunity.registration_url);
  const demoDestination = host?.endsWith(".invalid") ?? false;
  const registerable = opportunity.status === "published" && opportunity.registration_state === "open"
    && Boolean(host) && !demoDestination;
  const officialHost = opportunity.official_url ? safeExternalHostname(opportunity.official_url) : null;
  const mode = opportunity.participation_mode === "team"
    ? `Team participation, ${opportunity.minimum_team_size} to ${opportunity.maximum_team_size} members`
    : opportunity.participation_mode === "either" ? "Individual or team participation" : "Individual participation";

  return (
    <DiscoveryShell active="/explore">
      <article className="mx-auto max-w-4xl">
        <DetailViewAnalytics opportunityId={opportunity.id} />
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-brand-primary-contrast hover:underline" href="/explore"><ArrowLeft aria-hidden="true" className="size-4" />Back to opportunities</Link>
        <div className="relative mt-5 grid min-h-48 place-items-center overflow-hidden rounded-3xl bg-[radial-gradient(ellipse_at_top_left,_#DDF4ED,_#F5FAF8_60%,_#E9F7F3)] px-6 py-8 text-center sm:min-h-60">
          {opportunity.banner_url ? <Image src={opportunity.banner_url} unoptimized fill sizes="(max-width: 1024px) 100vw, 900px" className="object-cover" alt={opportunity.banner_alt_text || `Event poster for ${opportunity.title}`} />
            : <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-primary-contrast">{opportunity.category_name} · {opportunity.opportunity_type_name}</p>}
        </div>
        <header className="mt-6 flex flex-col justify-between gap-5 border-b border-slate-200 pb-6 sm:flex-row sm:items-start">
          <div><div className="flex flex-wrap gap-2"><StatusBadge label={opportunity.registration_state === "opening_soon" ? "Registration opens soon" : "Registration open"} tone={opportunity.registration_state === "open" ? "success" : "neutral"} />{opportunity.host_is_verified && <StatusBadge label="Verified organiser" />}</div><h1 className="mt-3 text-3xl font-semibold tracking-tight text-brand-ink">{opportunity.title}</h1><p className="mt-2 text-base text-slate-600">Hosted by <strong className="font-semibold text-brand-ink">{opportunity.host_name ?? "Independent opportunity submission"}</strong></p><p className="mt-2 text-xs text-slate-600">{opportunity.host_is_verified ? "The organiser account is verified. Zevunio does not operate or guarantee its external registration site." : "This listing was submitted by a verified student. Review the official source carefully before taking action."}</p></div>
          <SaveOpportunityButton opportunityId={opportunity.id} initialSaved={Boolean(savedListing)} />
        </header>

        <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-6">
            <section aria-labelledby="about-heading"><h2 id="about-heading" className="text-lg font-semibold text-brand-ink">About this opportunity</h2><p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-700">{opportunity.description}</p></section>
            <section aria-labelledby="eligibility-heading" className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-start gap-3"><span className="grid size-9 place-items-center rounded-xl bg-brand-pale text-brand-primary-contrast"><ShieldCheck aria-hidden="true" className="size-4" /></span><div><h2 id="eligibility-heading" className="font-semibold text-brand-ink">Eligibility and requirements</h2><p className="mt-2 text-sm leading-6 text-slate-600">{opportunity.eligibility_mode === "unrestricted" ? "No additional academic restrictions are listed. Your current verified profile passed the supported eligibility checks." : "Your current verified academic profile passed the supported structured eligibility checks."}</p>{opportunity.has_self_assessed_eligibility && <div className="mt-3 space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950"><p className="font-semibold">Please check these additional requirements yourself</p>{opportunity.eligibility_instructions.map((item, index) => <p key={`${index}-${item}`}>{item}</p>)}</div>}<p className="mt-3 text-xs leading-5 text-slate-500">Interests and listed skills are recommendation preferences. They are not proof of qualification or verified skills. Confirm complete requirements with the host.</p></div></div></section>
            <section aria-labelledby="source-heading"><h2 id="source-heading" className="text-lg font-semibold text-brand-ink">Official information</h2><div className="mt-3 flex flex-wrap gap-3">{officialHost && <a href={opportunity.official_url ?? undefined} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-brand-ink hover:border-brand-aqua">Official opportunity page <ArrowUpRight aria-hidden="true" className="size-4" /></a>}{safeExternalHostname(opportunity.source_url) && <a href={opportunity.source_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-brand-ink hover:border-brand-aqua">View source <ArrowUpRight aria-hidden="true" className="size-4" /></a>}</div></section>
            <details className="rounded-2xl border border-slate-200 bg-white p-5"><summary className="cursor-pointer text-sm font-semibold text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary">Report this opportunity</summary><div className="mt-4"><ReportOpportunityForm opportunityId={opportunity.id} /></div></details>
          </div>

          <aside className="space-y-4">
            <Card className="rounded-2xl p-5"><div className="flex items-center gap-2 text-sm font-semibold text-brand-ink"><CalendarClock aria-hidden="true" className="size-4 text-brand-primary-contrast" />Registration deadline</div><p className="mt-3 text-sm text-slate-700">{toIndiaDate(opportunity.registration_deadline)} IST</p><p className="mt-2 text-sm font-semibold text-amber-800"><DeadlineCountdown deadline={opportunity.registration_deadline} /></p><hr className="my-4 border-slate-100" /><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Event</p><p className="mt-2 text-sm text-slate-700">{toIndiaDate(opportunity.starts_at, { timeStyle: "short" })} IST{opportunity.ends_at ? ` – ${toIndiaDate(opportunity.ends_at, { timeStyle: "short" })} IST` : ""}</p></Card>
            <Card className="space-y-4 rounded-2xl p-5"><h2 className="font-semibold text-brand-ink">At a glance</h2><p className="flex items-start gap-2 text-sm text-slate-700"><MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-400" />{location(opportunity)}</p><p className="flex items-start gap-2 text-sm text-slate-700"><Monitor aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-400" />{opportunity.participation_format}</p><p className="flex items-start gap-2 text-sm text-slate-700"><Users aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-400" />{mode}</p><p className="text-sm text-slate-700">Registration fee <strong className="font-semibold">{formatRegistrationFee(opportunity.registration_fee, opportunity.currency_code)}</strong></p>{opportunity.prize_information && <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Prizes or benefits</p><p className="mt-1 whitespace-pre-line text-sm leading-6 text-slate-700">{opportunity.prize_information}</p></div>}</Card>
            <Card className="rounded-2xl border-brand-aqua bg-brand-pale/60 p-5"><h2 className="font-semibold text-brand-ink">Register with the host</h2><p className="mt-2 break-all text-xs text-slate-600">{host ?? "Registration link unavailable"}</p><p className="mt-2 text-xs leading-5 text-slate-600">Registration happens on the host’s website. Check the destination before continuing. Zevunio does not collect payments or confirm your registration.</p>{demoDestination && <p className="mt-2 text-xs font-medium text-amber-800">This synthetic demo listing uses a reserved placeholder domain and cannot be opened.</p>}{registerable ? <a href={`/api/opportunities/${opportunity.id}/register`} target="_blank" rel="noopener noreferrer nofollow" className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-primary-contrast px-4 text-sm font-semibold text-white hover:bg-brand-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary">Register now <ArrowUpRight aria-hidden="true" className="size-4" /></a> : <button disabled className="mt-4 min-h-11 w-full rounded-xl bg-slate-200 px-4 text-sm font-semibold text-slate-500">{opportunity.registration_state === "opening_soon" ? "Registration not open yet" : "Registration unavailable"}</button>}</Card>
          </aside>
        </div>
      </article>
    </DiscoveryShell>
  );
}

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, CalendarClock, MapPin, Monitor, Users } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatRegistrationFee, toIndiaDate } from "./types";
import type { OpportunityCardData } from "./types";
import { SaveOpportunityButton } from "./save-button";

export function OpportunityCard({ opportunity, saved = false }: { opportunity: OpportunityCardData; saved?: boolean }) {
  const location = opportunity.participation_format === "online"
    ? "Online"
    : [opportunity.city, opportunity.state].filter(Boolean).join(", ") || "Location to be announced";
  const mode = opportunity.participation_mode === "team"
    ? `Teams · ${opportunity.minimum_team_size}–${opportunity.maximum_team_size}`
    : opportunity.participation_mode === "either" ? "Individual or team" : "Individual";

  return (
    <Card className="flex h-full flex-col overflow-hidden rounded-2xl transition-shadow hover:shadow-md">
      <div className="relative grid min-h-36 place-items-center overflow-hidden bg-[radial-gradient(ellipse_at_top_left,_#eeeaff,_#f7f8fc_60%,_#e9e7ff)] px-5 py-6">
        {opportunity.banner_url ? <Image src={opportunity.banner_url} unoptimized fill sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw" className="object-cover" alt={opportunity.banner_alt_text || `Event poster for ${opportunity.title}`} />
          : <><span aria-hidden="true" className="absolute -right-5 -top-12 size-36 rounded-full border-[18px] border-white/60" />
            <div className="relative z-10 max-w-full text-center"><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">{opportunity.category_name}</p><p className="mt-2 line-clamp-1 text-sm font-semibold text-brand-ink">{opportunity.opportunity_type_name}</p></div></>}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge label={opportunity.registration_state === "opening_soon" ? "Opening soon" : "Registration open"}
            tone={opportunity.registration_state === "opening_soon" ? "neutral" : "success"} />
          {opportunity.host_is_verified && <StatusBadge label="Verified organiser" tone="neutral" />}
        </div>
        <h3 className="mt-3 text-lg font-semibold leading-6 text-brand-ink">
          <Link className="rounded-sm hover:text-brand-primary-contrast focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary" href={`/opportunities/${opportunity.id}`}>
            {opportunity.title}
          </Link>
        </h3>
        <p className="mt-1 text-sm text-slate-600">{opportunity.host_name ?? "Independent opportunity submission"}</p>
        <div className="mt-4 space-y-2 text-xs text-slate-600">
          <p className="flex items-center gap-2"><MapPin aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />{location}</p>
          <p className="flex items-center gap-2"><CalendarClock aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />Deadline {toIndiaDate(opportunity.registration_deadline, { timeStyle: "short" })} IST</p>
          <p className="flex items-center gap-2">{opportunity.participation_format === "online" ? <Monitor aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" /> : <Users aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />}{mode} <span aria-hidden="true">·</span>{formatRegistrationFee(opportunity.registration_fee, opportunity.currency_code)}</p>
        </div>
        {opportunity.has_self_assessed_eligibility && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">Additional requirements need your own review.</p>}
        {opportunity.reasons.length > 0 && <p className="mt-3 text-xs font-medium leading-5 text-brand-primary-contrast">{opportunity.reasons.slice(0, 2).join(" · ")}</p>}
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <Link className={buttonClassName({ variant: "secondary", className: "min-h-10 px-3" })} href={`/opportunities/${opportunity.id}`}>View details <ArrowUpRight aria-hidden="true" className="size-4" /></Link>
          <SaveOpportunityButton opportunityId={opportunity.id} initialSaved={saved} />
        </div>
      </div>
    </Card>
  );
}

export function OpportunityGrid({ rows, savedIds = new Set<string>() }: { rows: OpportunityCardData[]; savedIds?: Set<string> }) {
  if (rows.length === 0) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <p className="text-lg font-semibold text-brand-ink">No opportunities found</p>
      <p className="mt-2 text-sm text-slate-600">Try another search or adjust your filters. New listings will appear here when they match your verified profile.</p>
    </div>;
  }
  return <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{rows.map((row) => <OpportunityCard key={row.id} opportunity={row} saved={savedIds.has(row.id)} />)}</div>;
}

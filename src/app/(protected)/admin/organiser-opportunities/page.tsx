import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { reviewOpportunityRevisionAction, reviewOrganiserOpportunityAction } from "@/features/organiser/actions";
import { requireOpportunityReviewer } from "@/features/opportunities/access";
import { safeExternalHostname, toIndiaDate } from "@/features/opportunities/types";

export const metadata = { title: "Organisation listing review" };
export const dynamic = "force-dynamic";

export default async function OrganiserOpportunityReviewPage({ searchParams }: { searchParams: Promise<{ reviewed?: string; error?: string }> }) {
  const params = await searchParams;
  const { supabase } = await requireOpportunityReviewer("/admin/organiser-opportunities");
  const [{ data: pending, error: pendingError }, { data: revisions, error: revisionError }] = await Promise.all([
    supabase.from("opportunities").select("id,title,description,organisation_id,created_by,registration_url,registration_deadline,registration_fee,currency_code,participation_format,city,state,created_at")
      .not("organisation_id", "is", null).eq("status", "pending_review").order("created_at", { ascending: true }).limit(50),
    supabase.from("opportunity_revisions").select("id,opportunity_id,organisation_id,proposed_by,proposed_content,created_at")
      .eq("status", "pending_review").order("created_at", { ascending: true }).limit(50),
  ]);
  if (pendingError || revisionError) throw new Error("The organisation listing review queue could not be loaded.");

  const organisationIds = [...new Set([...(pending ?? []), ...(revisions ?? [])].flatMap((item) => item.organisation_id ? [item.organisation_id] : []))];
  const opportunityIds = [...new Set((revisions ?? []).map((item) => item.opportunity_id))];
  const [{ data: organisations, error: organisationsError }, { data: currentListings, error: currentError }] = await Promise.all([
    organisationIds.length ? supabase.from("organisations").select("id,name").in("id", organisationIds) : Promise.resolve({ data: [], error: null }),
    opportunityIds.length ? supabase.from("opportunities").select("id,title,description,registration_url,registration_deadline").in("id", opportunityIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (organisationsError || currentError) throw new Error("The review queue context could not be loaded.");
  const organisationName = new Map((organisations ?? []).map(({ id, name }) => [id, name]));
  const listingById = new Map((currentListings ?? []).map((item) => [item.id, item]));

  return <div className="mx-auto max-w-5xl">
    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-primary-contrast"><ClipboardCheck aria-hidden="true" className="size-4" />Restricted reviewer workflow</p>
    <h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">Organisation opportunity review</h1>
    <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Review the listing and its official destinations. Approval publishes only the reviewed version to eligible students; it does not independently certify the event.</p>
    {params.reviewed === "1" && <p className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900" role="status">The review decision was recorded.</p>}
    {params.error && <p className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-900" role="alert">The review could not be completed. Refresh the queue; another reviewer may have decided first.</p>}

    <section className="mt-8" aria-labelledby="initial-review-heading">
      <h2 id="initial-review-heading" className="text-xl font-semibold text-brand-ink">New listings ({pending?.length ?? 0})</h2>
      {!pending?.length ? <Card className="mt-4 rounded-2xl border-dashed p-7 text-sm text-slate-600">No organisation listings are waiting for review.</Card> : <ul className="mt-4 space-y-4">{pending.map((item) => {
        const registrationHost = safeExternalHostname(item.registration_url);
        return <li key={item.id}><Card className="rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><StatusBadge label="Pending review" tone="warning" /><h3 className="mt-3 text-xl font-semibold text-brand-ink">{item.title}</h3><p className="mt-1 text-sm text-slate-600">{(item.organisation_id && organisationName.get(item.organisation_id)) ?? "Organisation"} · submitted {toIndiaDate(item.created_at)} IST</p></div><span className="text-sm text-slate-600">Deadline · {toIndiaDate(item.registration_deadline)} IST</span></div>
          <p className="mt-4 whitespace-pre-line text-sm leading-6 text-slate-700">{item.description}</p>
          <dl className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3"><div><dt className="text-xs text-slate-500">Participation</dt><dd className="mt-1 text-brand-ink">{item.participation_format}</dd></div><div><dt className="text-xs text-slate-500">Location</dt><dd className="mt-1 text-brand-ink">{[item.city,item.state].filter(Boolean).join(", ") || "Online or not specified"}</dd></div><div><dt className="text-xs text-slate-500">Fee</dt><dd className="mt-1 text-brand-ink">{Number(item.registration_fee) === 0 ? "Free" : `${item.currency_code} ${item.registration_fee}`}</dd></div></dl>
          <p className="mt-3 text-sm text-slate-600">Registration destination: {registrationHost ?? "Unsafe or invalid URL"}</p>
          <form action={reviewOrganiserOpportunityAction} className="mt-5 border-t border-slate-100 pt-4"><input name="opportunity_id" type="hidden" value={item.id} /><label className="block text-sm font-medium text-slate-700">Organiser-visible feedback <span className="font-normal text-slate-500">(required for requested changes or rejection)</span><textarea className="mt-2 min-h-20 w-full rounded-xl border border-slate-300 px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary" maxLength={2000} name="feedback" rows={3} /></label><div className="mt-4 flex flex-wrap gap-3"><button className="min-h-10 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800" name="decision" value="approve" type="submit">Approve and publish</button><button className="min-h-10 rounded-xl border border-amber-300 px-4 text-sm font-semibold text-amber-800 hover:bg-amber-50" name="decision" value="request_changes" type="submit">Request changes</button><button className="min-h-10 rounded-xl border border-rose-300 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-50" name="decision" value="reject" type="submit">Reject</button></div></form>
        </Card></li>;
      })}</ul>}
    </section>

    <section className="mt-10" aria-labelledby="revision-review-heading">
      <h2 id="revision-review-heading" className="text-xl font-semibold text-brand-ink">Published listing revisions ({revisions?.length ?? 0})</h2>
      {!revisions?.length ? <Card className="mt-4 rounded-2xl border-dashed p-7 text-sm text-slate-600">No published listing revisions are waiting for review.</Card> : <ul className="mt-4 space-y-4">{revisions.map((revision) => {
        const listing = listingById.get(revision.opportunity_id);
        const proposed = revision.proposed_content as Record<string, unknown>;
      return <li key={revision.id}><Card className="rounded-2xl p-5 sm:p-6"><StatusBadge label="Revision pending" tone="warning" /><h3 className="mt-3 text-lg font-semibold text-brand-ink">{listing?.title ?? "Published opportunity"} · {organisationName.get(revision.organisation_id) ?? "Organisation"}</h3><p className="mt-1 text-xs text-slate-500">Submitted {toIndiaDate(revision.created_at)} IST</p><dl className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2"><div><dt className="text-xs font-semibold text-slate-500">Current title</dt><dd className="mt-1 text-sm text-brand-ink">{listing?.title ?? "Unavailable"}</dd></div><div><dt className="text-xs font-semibold text-slate-500">Proposed title</dt><dd className="mt-1 text-sm text-brand-ink">{String(proposed.title ?? "Not supplied")}</dd></div><div className="sm:col-span-2"><dt className="text-xs font-semibold text-slate-500">Proposed description</dt><dd className="mt-1 whitespace-pre-line text-sm leading-6 text-slate-700">{String(proposed.description ?? "Not supplied")}</dd></div><div><dt className="text-xs font-semibold text-slate-500">Registration destination</dt><dd className="mt-1 break-all text-sm text-brand-ink">{safeExternalHostname(String(proposed.registration_url ?? "")) ?? "Unsafe or invalid URL"}</dd></div><div><dt className="text-xs font-semibold text-slate-500">Registration deadline</dt><dd className="mt-1 text-sm text-brand-ink">{proposed.registration_deadline ? toIndiaDate(String(proposed.registration_deadline)) : "Not supplied"} IST</dd></div></dl><form action={reviewOpportunityRevisionAction} className="mt-5 border-t border-slate-100 pt-4"><input name="revision_id" type="hidden" value={revision.id} /><label className="block text-sm font-medium text-slate-700">Organiser-visible feedback <span className="font-normal text-slate-500">(required for requested changes or rejection)</span><textarea className="mt-2 min-h-20 w-full rounded-xl border border-slate-300 px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary" maxLength={2000} name="feedback" rows={3} /></label><div className="mt-4 flex flex-wrap gap-3"><button className="min-h-10 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800" name="decision" value="approve" type="submit">Approve update</button><button className="min-h-10 rounded-xl border border-amber-300 px-4 text-sm font-semibold text-amber-800 hover:bg-amber-50" name="decision" value="request_changes" type="submit">Request changes</button><button className="min-h-10 rounded-xl border border-rose-300 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-50" name="decision" value="reject" type="submit">Reject update</button></div></form></Card></li>;
      })}</ul>}
    </section>
    <Link className="mt-8 inline-flex min-h-10 items-center text-sm font-semibold text-brand-primary-contrast hover:underline" href="/admin/opportunity-submissions">Review student-submitted opportunities</Link>
  </div>;
}

import Image from "next/image";
import Link from "next/link";
import { ClipboardCheck, ExternalLink, MapPin } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { moderateOpportunityAction } from "@/features/opportunities/actions";
import { requireOpportunityReviewer } from "@/features/opportunities/access";
import { safeExternalHostname, toIndiaDate } from "@/features/opportunities/types";

export const metadata = { title: "Opportunity submissions review" };
export const dynamic = "force-dynamic";

export default async function OpportunitySubmissionsReviewPage({ searchParams }: { searchParams: Promise<{ reviewed?: string; error?: string }> }) {
  const params = await searchParams;
  const { supabase } = await requireOpportunityReviewer();
  const { data: submissions, error } = await supabase.from("opportunity_submissions")
    .select("id,opportunity_id,submitter_id,created_at,status")
    .eq("status", "pending_review").order("created_at", { ascending: true }).limit(50);
  const ids = (submissions ?? []).map((submission) => submission.opportunity_id);
  const { data: opportunities } = ids.length ? await supabase.from("opportunities")
    .select("id,title,description,source_url,registration_url,registration_deadline,registration_fee,currency_code,participation_format,state,city,host_name,banner_path")
    .in("id", ids) : { data: [] };
  const pendingBannerPaths = [...new Set((opportunities ?? []).map((listing) => listing.banner_path).filter((path): path is string => Boolean(path)))];
  const { data: signedBanners } = pendingBannerPaths.length
    ? await supabase.storage.from("opportunity-banners").createSignedUrls(pendingBannerPaths, 60)
    : { data: [] };
  const signedBannerByPath = new Map((signedBanners ?? []).flatMap((item) => item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : []));
  const listingById = new Map((opportunities ?? []).map((listing) => [listing.id, {
    ...listing,
    bannerUrl: listing.banner_path ? signedBannerByPath.get(listing.banner_path) ?? null : null,
  }]));

  return <div className="mx-auto max-w-5xl">
    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-primary-contrast"><ClipboardCheck aria-hidden="true" className="size-4" />Restricted reviewer workflow</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">Student-submitted opportunities</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Check the official source, listing details, registration window and eligibility wording before approving. Approval publishes the submitted listing only and does not verify the event host.</p>
    {params.reviewed === "1" && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">The review decision was recorded.</p>}{params.error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">That review could not be completed. The queue has been refreshed to protect against conflicting decisions.</p>}
    {error ? <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">The moderation queue is unavailable. Reload to retry.</p>
      : (submissions ?? []).length === 0 ? <div className="mt-7 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><h2 className="font-semibold text-brand-ink">No pending submissions</h2><p className="mt-2 text-sm text-slate-600">New student listings will appear here for review.</p></div>
        : <ul className="mt-6 space-y-5">{(submissions ?? []).map((submission) => {
          const listing = listingById.get(submission.opportunity_id);
          if (!listing) return null;
          const sourceHost = listing.source_url ? safeExternalHostname(listing.source_url) : null;
          const registrationHost = safeExternalHostname(listing.registration_url);
          return <li key={submission.id}><Card className="rounded-2xl p-5 sm:p-6">{listing.bannerUrl && <div className="relative mb-4 h-56 overflow-hidden rounded-xl bg-slate-100"><Image src={listing.bannerUrl} unoptimized fill sizes="(max-width: 768px) 100vw, 800px" className="object-contain" alt={`Submitted poster for ${listing.title}`} /></div>}<div className="flex flex-wrap items-start justify-between gap-3"><div><StatusBadge label="Pending review" tone="warning" /><h2 className="mt-3 text-xl font-semibold text-brand-ink">{listing.title}</h2><p className="mt-2 text-xs text-slate-500">Submitted {toIndiaDate(submission.created_at)} IST · host: {listing.host_name || "Not provided"}</p></div><span className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Student submission</span></div><p className="mt-4 whitespace-pre-line text-sm leading-6 text-slate-700">{listing.description}</p><div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 text-xs text-slate-600 sm:grid-cols-2"><p>Deadline · {toIndiaDate(listing.registration_deadline)} IST</p><p>Fee · {listing.registration_fee===0 ? "Free" : `${listing.currency_code} ${listing.registration_fee}`}</p><p>Location · {listing.participation_format === "online" ? "Online" : [listing.city,listing.state].filter(Boolean).join(", ") || "Not provided"}</p><p>Registration host · {registrationHost ?? "Unsafe or invalid URL"}</p></div><div className="mt-4 flex flex-wrap gap-3">{sourceHost && <a href={listing.source_url ?? undefined} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-brand-ink">Official source ({sourceHost}) <ExternalLink aria-hidden="true" className="size-3.5" /></a>}{registrationHost && <a href={listing.registration_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-brand-ink">Registration page ({registrationHost}) <ExternalLink aria-hidden="true" className="size-3.5" /></a>}</div><form action={moderateOpportunityAction} className="mt-5 border-t border-slate-100 pt-5"><input type="hidden" name="submission_id" value={submission.id} /><label className="block text-xs font-semibold text-slate-600">Feedback for the submitter (optional)<textarea name="note" maxLength={2000} rows={2} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-violet-100" /></label><div className="mt-4 flex flex-wrap gap-3"><button name="decision" value="approve" className="min-h-10 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800">Approve and publish</button><button name="decision" value="reject" className="min-h-10 rounded-xl border border-rose-300 bg-white px-4 text-sm font-semibold text-rose-700 hover:bg-rose-50">Reject</button></div><p className="mt-3 inline-flex items-center gap-1 text-xs text-slate-500"><MapPin aria-hidden="true" className="size-3.5" />The submitter&apos;s claimed host and source are not independent event verification.</p></form></Card></li>;
        })}</ul>}
    <p className="mt-6 text-xs text-slate-500">Decisions use a row lock and are accepted only while the submission remains pending. Full report triage and organiser publishing remain later-phase work.</p>
    <Link href="/admin/verifications" className="mt-5 inline-flex text-sm font-semibold text-brand-primary-contrast hover:underline">Return to verification review</Link>
  </div>;
}

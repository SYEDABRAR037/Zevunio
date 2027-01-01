import Link from "next/link";
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, Copy, Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { buttonClassName } from "@/components/ui/button";
import { requireOrganisationWorkspace } from "@/features/organiser/access";
import { archiveOrganiserOpportunityAction, cancelOrganiserOpportunityAction, duplicateOrganiserOpportunityAction, withdrawOrganiserOpportunityAction } from "@/features/organiser/actions";
import { toIndiaDate } from "@/features/opportunities/types";
import type { Database } from "@/types/database.types";

export const metadata = { title: "Organisation opportunities" };
export const dynamic = "force-dynamic";

const filters = ["all", "draft", "pending_review", "published", "rejected", "cancelled", "archived"] as const;
type OpportunityStatus = Database["public"]["Enums"]["opportunity_status"];
const statusTone = (status: string) => status === "published" ? "success" as const : status === "rejected" || status === "cancelled" || status === "archived" ? "danger" as const : status === "draft" ? "neutral" as const : "warning" as const;

export default async function OrganiserOpportunitiesPage({ searchParams }: { searchParams: Promise<{ organisation?: string; cancelled?: string; withdrawn?: string; archived?: string; duplicated?: string; submitted?: string; revisionSubmitted?: string; error?: string; status?: string; q?: string; page?: string }> }) {
  const params = await searchParams;
  const status = filters.includes(params.status as typeof filters[number]) ? params.status! : "all";
  const search = (params.q ?? "").trim().slice(0, 80);
  const requestedPage = Number(params.page);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const pageSize = 25;
  const { supabase, workspace } = await requireOrganisationWorkspace(params.organisation, undefined, "/organiser/opportunities");
  let listingQuery = supabase.from("opportunities").select("id,title,status,category_id,opportunity_type_id,registration_deadline,created_at,updated_at", { count: "exact" })
    .eq("organisation_id", workspace.id).order("updated_at", { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);
  if (status !== "all") listingQuery = listingQuery.eq("status", status as OpportunityStatus);
  if (search) listingQuery = listingQuery.ilike("title", `%${search.replaceAll("%", "\\%").replaceAll("_", "\\_")}%`);
  const [{ data: opportunities, error: opportunitiesError, count }, { data: categories, error: categoriesError }, { data: types, error: typesError }] = await Promise.all([
    listingQuery,
    supabase.from("categories").select("id,name"),
    supabase.from("opportunity_types").select("id,name"),
  ]);
  if (opportunitiesError || categoriesError || typesError) throw new Error("Organisation opportunities could not be loaded.");
  const ids = (opportunities ?? []).map(({ id }) => id);
  const { data: decisions, error: decisionsError } = ids.length
    ? await supabase.from("opportunity_moderation_history").select("opportunity_id,decision,feedback,created_at").in("opportunity_id", ids).order("created_at", { ascending: false })
    : { data: [], error: null };
  if (decisionsError) throw new Error("Opportunity review feedback could not be loaded.");
  const latestDecision = new Map<string, NonNullable<typeof decisions>[number]>();
  for (const decision of decisions ?? []) if (!latestDecision.has(decision.opportunity_id)) latestDecision.set(decision.opportunity_id, decision);
  const categoriesById = new Map((categories ?? []).map(({ id, name }) => [id, name]));
  const typesById = new Map((types ?? []).map(({ id, name }) => [id, name]));
  const canEdit = ["owner", "admin", "publisher", "editor"].includes(workspace.permission);
  const canPublish = ["owner", "admin", "publisher"].includes(workspace.permission) && workspace.verificationStatus === "approved";
  const canCancel = canPublish;
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / pageSize));
  const href = (nextPage: number, nextStatus = status) => {
    const query = new URLSearchParams({ organisation: workspace.id });
    if (nextStatus !== "all") query.set("status", nextStatus);
    if (search) query.set("q", search);
    if (nextPage > 1) query.set("page", String(nextPage));
    return `/organiser/opportunities?${query.toString()}`;
  };

  return (
    <div className="mx-auto max-w-5xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-primary-contrast" href="/organiser/dashboard"><ArrowLeft aria-hidden="true" className="size-4" />Organisation workspace</Link>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">{workspace.name}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">Opportunities</h1><p className="mt-2 text-sm text-slate-600">Manage drafts, review submissions, published listings and history.</p></div>
        {canEdit && <Link className={buttonClassName()} href={`/organiser/opportunities/new?organisation=${workspace.id}`}><Plus aria-hidden="true" className="size-4" />Create opportunity</Link>}
      </div>
      {(params.cancelled || params.withdrawn || params.archived || params.duplicated) && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{params.cancelled ? "The listing was cancelled and is no longer discoverable or registrable." : params.withdrawn ? "The pending review was withdrawn and returned to a private draft." : params.archived ? "The listing was archived." : "A private draft copy was created; previous activity was not copied."}</p>}
      {(params.submitted || params.revisionSubmitted) && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{params.revisionSubmitted ? "Your published listing update was sent for independent review. The current version remains live until a reviewer decides." : "Your opportunity was sent for independent review. It will appear in student discovery only after approval."}</p>}
      {params.error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-900">That action could not be completed. Refresh and try again.</p>}
      {workspace.verificationStatus !== "approved" && <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">Organisation verification is {workspace.verificationStatus.replaceAll("_", " ")}. You can prepare private drafts; current approval and a publisher-level permission are required to submit listings for review.</p>}

      <form className="mt-6 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px_auto]" method="get">
        <input name="organisation" type="hidden" value={workspace.id} />
        <label className="sr-only" htmlFor="opportunity-search">Search opportunities</label><input className="min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm" id="opportunity-search" maxLength={80} name="q" placeholder="Search your listings" defaultValue={search} />
        <label className="sr-only" htmlFor="opportunity-status">Filter by status</label><select className="min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm" id="opportunity-status" name="status" defaultValue={status}>{filters.map((filter) => <option key={filter} value={filter}>{filter === "all" ? "All statuses" : filter.replaceAll("_", " ")}</option>)}</select>
        <button className={buttonClassName({ variant: "secondary" })} type="submit">Apply filters</button>
      </form>

      {!opportunities?.length ? <Card className="mt-6 rounded-[28px] border-dashed p-8 text-center"><h2 className="font-semibold text-brand-ink">{count === 0 ? "No opportunities yet" : "No matching listings"}</h2><p className="mt-2 text-sm text-slate-600">Save a private draft to begin. Organiser listings appear to students only after independent review.</p></Card> : <ul className="mt-6 grid gap-4">{opportunities.map((item) => {
        const decision = latestDecision.get(item.id);
        return <li key={item.id}><Card className="rounded-2xl p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><StatusBadge label={item.status.replaceAll("_", " ")} tone={statusTone(item.status)} /><h2 className="mt-3 text-lg font-semibold text-brand-ink">{item.title}</h2><p className="mt-1 text-sm text-slate-600">{categoriesById.get(item.category_id) ?? "Opportunity"}{item.opportunity_type_id && typesById.has(item.opportunity_type_id) ? ` · ${typesById.get(item.opportunity_type_id)}` : ""}</p></div><p className="text-xs text-slate-500">Deadline · {toIndiaDate(item.registration_deadline)} IST</p></div>
          {item.status === "rejected" && decision?.feedback && <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950"><strong>Reviewer feedback:</strong> {decision.feedback}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {canEdit && ["draft", "rejected"].includes(item.status) && <Link className={buttonClassName({ variant: "secondary", className: "min-h-10 px-3" })} href={`/organiser/opportunities/${item.id}/edit?organisation=${workspace.id}`}>Edit draft</Link>}
            {item.status === "pending_review" && canEdit && <form action={withdrawOrganiserOpportunityAction}><input name="organisation_id" type="hidden" value={workspace.id} /><input name="opportunity_id" type="hidden" value={item.id} /><button className="min-h-10 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50" type="submit">Withdraw review</button></form>}
            {item.status === "published" && <Link className={buttonClassName({ variant: "secondary", className: "min-h-10 px-3" })} href={`/organiser/opportunities/${item.id}/edit?organisation=${workspace.id}`}>Propose update</Link>}
            {item.status === "published" && <Link className="inline-flex min-h-10 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-brand-primary-contrast hover:bg-brand-pale" href={`/opportunities/${item.id}`}>View listing <ArrowUpRight aria-hidden="true" className="size-4" /></Link>}
            {canEdit && <form action={duplicateOrganiserOpportunityAction}><input name="organisation_id" type="hidden" value={workspace.id} /><input name="opportunity_id" type="hidden" value={item.id} /><button className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50" type="submit"><Copy aria-hidden="true" className="size-4" />Duplicate</button></form>}
            {canCancel && item.status === "published" && <form action={cancelOrganiserOpportunityAction}><input name="organisation_id" type="hidden" value={workspace.id} /><input name="opportunity_id" type="hidden" value={item.id} /><button className="min-h-10 rounded-xl px-3 text-sm font-semibold text-rose-700 hover:bg-rose-50" type="submit">Cancel listing</button></form>}
            {canCancel && item.status === "published" && <form action={archiveOrganiserOpportunityAction}><input name="organisation_id" type="hidden" value={workspace.id} /><input name="opportunity_id" type="hidden" value={item.id} /><button className="min-h-10 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50" type="submit">Archive</button></form>}
          </div></Card></li>;
      })}</ul>}
      <nav aria-label="Opportunity pages" className="mt-6 flex items-center justify-between"><span className="text-xs text-slate-500">{count ?? 0} listings · page {page} of {pageCount}</span><div className="flex gap-2">{page > 1 && <Link className={buttonClassName({ variant: "secondary", className: "min-h-10 px-3" })} href={href(page - 1)}><ChevronLeft aria-hidden="true" className="size-4" />Previous</Link>}{page < pageCount && <Link className={buttonClassName({ variant: "secondary", className: "min-h-10 px-3" })} href={href(page + 1)}><ChevronRight aria-hidden="true" className="size-4" />Next</Link>}</div></nav>
      <p className="mt-5 text-xs leading-5 text-slate-500">Expired registrations are not active in student discovery even if their historical status remains published. Revoked or expired organisation verification archives affected live listings and does not restore them automatically.</p>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { Compass, Filter } from "lucide-react";
import { AccessDataUnavailableError } from "@/features/auth/server/access";
import { requireOpportunityStudent } from "@/features/opportunities/access";
import { DiscoveryShell } from "@/features/opportunities/discovery-shell";
import { OpportunityGrid } from "@/features/opportunities/opportunity-card";
import { getDiscoveryTaxonomy, getSavedOpportunityIds, searchOpportunities } from "@/features/opportunities/queries";
import { SearchFilters } from "@/features/opportunities/search-filters";

export const metadata = { title: "Explore opportunities" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function first(params: Record<string, string | string[] | undefined>, key: string, limit = 120) {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.slice(0, limit) ?? "";
}

function dateParam(value: string, end = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return undefined;
  return `${value}T${end ? "23:59:59" : "00:00:00"}+05:30`;
}

function pageLink(params: Record<string, string | string[] | undefined>, page: number) {
  const search = new URLSearchParams();
  for (const [key, raw] of Object.entries(params)) {
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (key !== "page" && value) search.set(key, value);
  }
  if (page > 1) search.set("page", String(page));
  return `/explore${search.size ? `?${search.toString()}` : ""}`;
}

export default async function ExplorePage({ searchParams }: { searchParams: SearchParams }) {
  const values = await searchParams;
  let context: Awaited<ReturnType<typeof requireOpportunityStudent>>;
  try {
    context = await requireOpportunityStudent("/explore");
  } catch (error) {
    if (!(error instanceof AccessDataUnavailableError)) throw error;
    return <section role="alert" aria-live="assertive" className="mx-auto max-w-3xl rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
      <h1 className="text-lg font-semibold">Search is temporarily unavailable.</h1>
      <p className="mt-2">We could not check your current access or load opportunities. Your account remains protected. Try again when the service is available.</p>
      <Link href={pageLink(values, Math.max(1, Math.min(101, Number.parseInt(first(values, "page", 4) || "1", 10) || 1)))} className="mt-4 inline-flex min-h-10 items-center rounded-lg font-semibold underline">Retry</Link>
    </section>;
  }
  const { supabase, userId } = context;
  const category = first(values, "category", 64);
  const type = first(values, "type", 64);
  const format = first(values, "format", 16);
  const registration = first(values, "registration", 20);
  const requestedPricing = first(values, "pricing", 8);
  const pricing = requestedPricing === "free" || requestedPricing === "paid"
    ? requestedPricing
    : first(values, "free", 2) === "1" ? "free" : "all";
  const sort = first(values, "sort", 20);
  const page = Math.max(1, Math.min(101, Number.parseInt(first(values, "page", 4) || "1", 10) || 1));
  if ((category && !uuidPattern.test(category)) || (type && !uuidPattern.test(type))) notFound();
  const validFormat = format === "online" || format === "offline" || format === "hybrid" ? format : undefined;
  const validRegistration = registration === "open" || registration === "opening_soon" ? registration : "all";
  const validSort = sort === "recent" || sort === "closing" || sort === "upcoming" ? sort : "recommended";
  const [taxonomy, result, savedIds] = await Promise.all([
    getDiscoveryTaxonomy(supabase),
    searchOpportunities(supabase, {
      query: first(values, "q"),
      categoryId: category || undefined,
      typeId: type || undefined,
      format: validFormat,
      state: first(values, "state", 80) || undefined,
      city: first(values, "city", 100) || undefined,
      pricing,
      registrationStatus: validRegistration,
      eventFrom: dateParam(first(values, "from", 10)),
      eventTo: dateParam(first(values, "to", 10), true),
      registrationDeadlineFrom: dateParam(first(values, "deadline_from", 10)),
      registrationDeadlineTo: dateParam(first(values, "deadline_to", 10), true),
      participationMode: first(values, "mode", 20) === "individual" || first(values, "mode", 20) === "team" || first(values, "mode", 20) === "either"
        ? first(values, "mode", 20) as "individual" | "team" | "either"
        : undefined,
      sort: validSort,
      pageSize: 12,
      offset: (page - 1) * 12,
    }),
    getSavedOpportunityIds(supabase, userId),
  ]);
  const rows = result.rows;
  const total = rows[0]?.total_count ?? 0;

  return (
    <DiscoveryShell active="/explore">
      <div>
        <div className="mb-6 flex items-end justify-between gap-3">
          <div><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-primary-contrast"><Compass aria-hidden="true" className="size-4" />Discover beyond your campus</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">Explore opportunities</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Search listings that pass your current verified academic eligibility. Rankings are explainable preferences, not an eligibility decision.</p></div>
        </div>
        <SearchFilters taxonomy={taxonomy} values={{
          q: first(values, "q"), category, type, format: validFormat ?? "", state: first(values, "state", 80), city: first(values, "city", 100),
          mode: first(values, "mode", 20), from: first(values, "from", 10), to: first(values, "to", 10),
          deadlineFrom: first(values, "deadline_from", 10), deadlineTo: first(values, "deadline_to", 10),
          sort: validSort, pricing, registration: validRegistration,
        }} />
        <div className="my-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600"><Filter aria-hidden="true" className="mr-1 inline size-4" />{total.toLocaleString("en-IN")} {total === 1 ? "opportunity" : "opportunities"}{rows.length ? ` · page ${page}` : ""}</p>
          <div className="flex gap-3 text-sm font-semibold">
            {page > 1 && <Link className="rounded-lg px-3 py-2 text-brand-primary-contrast hover:bg-brand-pale" href={pageLink(values, page - 1)}>Previous</Link>}
            {rows.length === 12 && <Link className="rounded-lg px-3 py-2 text-brand-primary-contrast hover:bg-brand-pale" href={pageLink(values, page + 1)}>Next</Link>}
          </div>
        </div>
        {result.error ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">Search is temporarily unavailable. <Link href={pageLink(values, page)} className="font-semibold underline">Retry</Link>.</div>
          : taxonomy.error ? <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">Opportunity filters could not be loaded. Reload this page to retry.</p>
            : <OpportunityGrid rows={rows} savedIds={savedIds} />}
      </div>
    </DiscoveryShell>
  );
}

import Link from "next/link";
import { AdminNavigation } from "@/features/moderation/admin-navigation";
import { createCaseFromReportAction, triageReportAction } from "@/features/moderation/actions";
import { requireOpportunityReviewer } from "@/features/opportunities/access";

export const metadata = { title: "Opportunity reports | Zevunio" };
export const dynamic = "force-dynamic";

const statuses = ["all", "new", "under_investigation", "awaiting_information", "escalated", "resolved", "dismissed"] as const;
const priorities = ["all", "critical", "high", "medium", "low"] as const;
const reasons = ["all", "fake_opportunity", "fraudulent_event", "suspicious_payment_request", "misleading_registration_fees", "incorrect_information", "broken_registration_link", "incorrect_eligibility", "expired_opportunity", "duplicate_listing", "impersonation", "inappropriate_content", "other"] as const;
const reviewerIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ReportItem = {
  report_id: string;
  reason_code: string;
  description: string;
  reporter_update: string | null;
  opportunity_title: string | null;
  status: string;
  priority: string;
  assigned_to: string | null;
  assigned_name: string | null;
  created_at: string;
  case_id: string | null;
};
type Reviewer = { reviewer_id: string; display_name: string; roles: string[]; open_assigned_reports: number; open_assigned_cases: number };
type ReportReviewer = Reviewer & { report_id: string };
type ReportPageData = { total_count: number; items: ReportItem[] };

function validDay(value: string | undefined) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) ? value : undefined;
}

function pageHref(values: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value) query.set(key, value);
  const suffix = query.toString();
  return suffix ? `/admin/reports?${suffix}` : "/admin/reports";
}

function filterLabel(value: string) {
  return value.replaceAll("_", " ");
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const { supabase } = await requireOpportunityReviewer("/admin/reports");
  const status = statuses.includes(params.status as (typeof statuses)[number]) ? params.status! : "all";
  const priority = priorities.includes(params.priority as (typeof priorities)[number]) ? params.priority! : "all";
  const reason = reasons.includes(params.reason as (typeof reasons)[number]) ? params.reason! : "all";
  const assigned = params.assigned === "unassigned" ? "unassigned" : params.assigned && reviewerIdPattern.test(params.assigned) ? params.assigned : "all";
  const sort = ["priority", "newest", "oldest"].includes(params.sort ?? "") ? params.sort! : "priority";
  const from = validDay(params.from);
  const until = validDay(params.until);
  const pageNumber = Math.max(1, Math.min(400, Number.parseInt(params.page ?? "1", 10) || 1));
  const limit = 25;
  const pageResult = await supabase.rpc("admin_report_queue", {
    p_search: (params.q ?? "").slice(0, 120),
    p_status: status,
    p_priority: priority,
    p_reason: reason,
    p_assigned_to: assigned !== "all" && assigned !== "unassigned" ? assigned : undefined,
    p_unassigned: assigned === "unassigned",
    p_from: from,
    p_until: until,
    p_sort: sort,
    p_limit: limit,
    p_offset: (pageNumber - 1) * limit,
  });
  const [reviewerResult] = await Promise.all([
    supabase.rpc("admin_content_reviewers"),
  ]);
  const payload = pageResult.data as unknown as ReportPageData | null;
  const hasValidPayload = Boolean(payload && Number.isInteger(payload.total_count) && Array.isArray(payload.items));
  const reports = hasValidPayload ? payload!.items : [];
  const reviewers = (reviewerResult.data ?? []) as Reviewer[];
  const eligibleReviewerResult = reports.length ? await supabase.rpc("admin_report_reviewer_options", { p_report_ids: reports.map((report) => report.report_id) }) : { data: [], error: null };
  const eligibleReviewers = (eligibleReviewerResult.data ?? []) as ReportReviewer[];
  const eligibleByReport = new Map<string, ReportReviewer[]>();
  for (const reviewer of eligibleReviewers) eligibleByReport.set(reviewer.report_id, [...(eligibleByReport.get(reviewer.report_id) ?? []), reviewer]);
  const total = hasValidPayload ? payload!.total_count : 0;
  const queryFailed = Boolean(pageResult.error || reviewerResult.error || eligibleReviewerResult.error || !hasValidPayload);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const common = { q: params.q, status: status === "all" ? undefined : status, priority: priority === "all" ? undefined : priority,
    reason: reason === "all" ? undefined : reason, assigned: assigned === "all" ? undefined : assigned,
    from, until, sort: sort === "priority" ? undefined : sort };
  const returnTo = pageHref({ ...common, page: pageNumber > 1 ? String(pageNumber) : undefined });

  return <div className="mx-auto max-w-6xl">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Restricted reviewer workspace</p>
    <h1 className="mt-2 text-3xl font-semibold text-brand-ink">Opportunity reports</h1>
    <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Reporter identity is not included in this queue or disclosed to an organisation. Reports guide human review and never remove a listing on their own.</p>
    <AdminNavigation />
    {params.updated && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Report triage and reviewer assignment were saved and audited.</p>}
    {params.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">The report action could not be completed. The current report state was preserved.</p>}

    <form method="get" className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-xs font-semibold text-slate-600 lg:col-span-2">Search report, listing or host<input name="q" defaultValue={params.q} maxLength={120} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal" /></label>
      <label className="text-xs font-semibold text-slate-600">Status<select name="status" defaultValue={status} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal">{statuses.map((item) => <option key={item} value={item}>{filterLabel(item)}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-600">Priority<select name="priority" defaultValue={priority} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal">{priorities.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-600">Report category<select name="reason" defaultValue={reason} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal">{reasons.map((item) => <option key={item} value={item}>{filterLabel(item)}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-600">Assigned reviewer<select name="assigned" defaultValue={assigned} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal"><option value="all">All reviewers</option><option value="unassigned">Unassigned</option>{reviewers.map((reviewer) => <option key={reviewer.reviewer_id} value={reviewer.reviewer_id}>{reviewer.display_name} · {reviewer.open_assigned_reports} open reports</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-600">From (IST)<input type="date" name="from" defaultValue={from} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal" /></label>
      <label className="text-xs font-semibold text-slate-600">Through (IST)<input type="date" name="until" defaultValue={until} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal" /></label>
      <label className="text-xs font-semibold text-slate-600">Sort by<select name="sort" defaultValue={sort} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal"><option value="priority">Priority, then newest</option><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label>
      <div className="flex items-end gap-2 lg:col-span-4"><button className="min-h-11 rounded-xl bg-brand-ink px-4 text-sm font-semibold text-white">Apply filters</button><Link href="/admin/reports" className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700">Clear</Link></div>
    </form>

    {queryFailed ? <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">Reports or eligible reviewer options are unavailable. Reload to retry; access and query errors are not treated as empty results.</p>
      : <><p className="mb-3 text-sm text-slate-600" aria-live="polite">{total.toLocaleString("en-IN")} matching {total === 1 ? "report" : "reports"} · page {pageNumber} of {totalPages}</p>
      {!reports.length ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><h2 className="font-semibold">No matching reports</h2><p className="mt-2 text-sm text-slate-600">No report matches the selected filters.</p></div>
      : <div className="space-y-4">{reports.map((report) => <article key={report.report_id} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Report {report.report_id.slice(0, 8).toUpperCase()}</p><h2 className="mt-1 text-lg font-semibold text-brand-ink">{report.opportunity_title || "Opportunity no longer available"}</h2><p className="mt-1 text-xs capitalize text-slate-500">{filterLabel(report.reason_code)} · {new Date(report.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST · {report.priority} priority</p><p className="mt-1 text-xs text-slate-500">Assigned to: {report.assigned_name ?? "No reviewer assigned"}</p></div><span className="h-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize">{filterLabel(report.status)}</span></div>
        <p className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-700">{report.description || "No additional explanation was supplied."}</p>
        {report.reporter_update && <p className="mt-3 rounded-lg border border-brand-pale bg-brand-pale p-3 text-sm text-brand-deep"><span className="font-semibold">Last public update: </span>{report.reporter_update}</p>}
        {report.case_id && <p className="mt-3 text-xs text-slate-600">Linked to investigation case <Link className="underline" href={`/admin/cases/${report.case_id}`}>{report.case_id.slice(0, 8)}</Link>.</p>}
        <div className="mt-4 grid gap-4 lg:grid-cols-2"><form action={triageReportAction} className="space-y-3 rounded-xl border border-slate-100 p-3"><input type="hidden" name="report_id" value={report.report_id} /><input type="hidden" name="return_to" value={returnTo} /><h3 className="text-sm font-semibold">Triage and assignment</h3>
          <div className="grid gap-2 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Status<select name="status" defaultValue={report.status} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm font-normal">{statuses.filter((item) => item !== "all").map((item) => <option key={item} value={item}>{filterLabel(item)}</option>)}</select></label><label className="text-xs font-semibold text-slate-600">Priority<select name="priority" defaultValue={report.priority} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm font-normal">{priorities.filter((item) => item !== "all").map((item) => <option key={item} value={item}>{item}</option>)}</select></label></div>
          <label className="block text-xs font-semibold text-slate-600">Assigned reviewer<select name="assigned_to" defaultValue={report.assigned_to ?? ""} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm font-normal"><option value="">Unassigned</option>{(eligibleByReport.get(report.report_id) ?? []).map((reviewer) => <option key={reviewer.reviewer_id} value={reviewer.reviewer_id}>{reviewer.display_name} · {reviewer.roles.join(", ")} · {reviewer.open_assigned_reports} reports / {reviewer.open_assigned_cases} cases</option>)}</select></label>
          <label className="block text-xs font-semibold text-slate-600">Update visible to the reporter<textarea name="public_response" maxLength={2000} rows={2} defaultValue={report.reporter_update ?? ""} className="mt-1 block w-full rounded-lg border border-slate-200 px-2 py-2 text-sm font-normal" /></label><label className="block text-xs font-semibold text-slate-600">Confidential reviewer note<textarea name="internal_note" maxLength={2000} rows={2} className="mt-1 block w-full rounded-lg border border-slate-200 px-2 py-2 text-sm font-normal" /></label><button className="min-h-10 rounded-lg bg-brand-ink px-3 text-sm font-semibold text-white">Save triage</button>
        </form>{!report.case_id && <form action={createCaseFromReportAction} className="space-y-3 rounded-xl border border-slate-100 p-3"><input type="hidden" name="report_id" value={report.report_id} /><h3 className="text-sm font-semibold">Open investigation case</h3><label className="block text-xs font-semibold text-slate-600">Case title<input required minLength={4} maxLength={180} name="title" defaultValue={`Review: ${report.opportunity_title || filterLabel(report.reason_code)}`} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 px-2 text-sm font-normal" /></label><label className="block text-xs font-semibold text-slate-600">Priority<select name="priority" defaultValue={report.priority} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm font-normal">{priorities.filter((item) => item !== "all").map((item) => <option key={item}>{item}</option>)}</select></label><button className="min-h-10 rounded-lg border border-brand-aqua px-3 text-sm font-semibold text-brand-deep">Create case and associate report</button></form>}</div>
      </article>)}</div>}
      {totalPages > 1 && <nav aria-label="Report result pages" className="mt-5 flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3"><span className="text-sm text-slate-600">Page {pageNumber} of {totalPages}</span><div className="flex gap-2">{pageNumber > 1 && <Link className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold" href={pageHref({ ...common, page: String(pageNumber - 1) })}>Previous</Link>}{pageNumber < totalPages && <Link className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold" href={pageHref({ ...common, page: String(pageNumber + 1) })}>Next</Link>}</div></nav>}</>}
  </div>;
}

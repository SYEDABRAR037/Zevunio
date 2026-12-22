import Link from "next/link";
import { AdminNavigation } from "@/features/moderation/admin-navigation";
import { requireOpportunityReviewer } from "@/features/opportunities/access";

export const metadata = { title: "Moderation queue | Zevunio" };
export const dynamic = "force-dynamic";

export default async function ModerationQueuePage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; offset?: string; error?: string; reviewed?: string }> }) {
  const params = await searchParams;
  const { supabase } = await requireOpportunityReviewer("/admin/moderation");
  const query = (params.q ?? "").slice(0, 120);
  const status = params.status && ["pending", "all", "published", "rejected", "approved", "stale"].includes(params.status) ? params.status : "pending";
  const offset = Number.isInteger(Number(params.offset)) ? Math.max(0, Math.min(10000, Number(params.offset))) : 0;
  const { data: queue, error } = await supabase.rpc("admin_moderation_queue", { p_search: query, p_status: status, p_limit: 30, p_offset: offset });
  return <div className="mx-auto max-w-6xl">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Content review</p><h1 className="mt-2 text-3xl font-semibold text-brand-ink">Moderation queue</h1>
    <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Student submissions, organiser listings and published revisions remain separate records with their own review safeguards.</p>
    <AdminNavigation />
    <form method="get" className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-[1fr_12rem_auto]">
      <label className="text-xs font-semibold text-slate-600">Search listings or hosts<input name="q" defaultValue={query} maxLength={120} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal text-slate-800 focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-violet-100" /></label>
      <label className="text-xs font-semibold text-slate-600">Review state<select name="status" defaultValue={status} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800"><option value="pending">Needs review</option><option value="all">All decisions</option><option value="published">Published</option><option value="rejected">Rejected</option><option value="stale">Stale revisions</option></select></label>
      <button className="self-end rounded-xl bg-brand-midnight px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800">Filter</button>
    </form>
    {params.reviewed && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">The review decision was recorded.</p>}
    {params.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">The requested review could not be completed. The current row state was preserved.</p>}
    {error ? <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">The queue is unavailable. Reload to retry.</p> : !queue?.length ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><h2 className="font-semibold text-brand-ink">Nothing to review</h2><p className="mt-2 text-sm text-slate-600">No records match this queue filter.</p></div> : <div className="space-y-3">{queue.map((row) => <article key={`${row.work_type}:${row.item_id}`} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize text-slate-700">{row.source}</span><h2 className="mt-2 text-lg font-semibold text-brand-ink">{row.title}</h2><p className="mt-1 text-xs text-slate-500">{row.host_name} · {new Date(row.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p></div><span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold capitalize text-amber-900">{row.status.replaceAll("_", " ")} · {row.priority}</span></div>
      <div className="mt-4 flex flex-wrap gap-2"><Link href={`/admin/moderation/${row.opportunity_id}`} className="inline-flex min-h-10 items-center rounded-xl bg-brand-midnight px-4 text-sm font-semibold text-white hover:bg-slate-800">Review details</Link>{row.work_type === "student_submission" && <Link href="/admin/opportunity-submissions" className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700">Existing student review queue</Link>}{row.work_type !== "student_submission" && <Link href="/admin/organiser-opportunities" className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700">Existing organiser review queue</Link>}</div>
    </article>)}</div>}
    {queue?.length === 30 && <div className="mt-5 flex justify-end"><Link href={`/admin/moderation?status=${status}&q=${encodeURIComponent(query)}&offset=${offset + 30}`} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold">Next 30 records</Link></div>}
  </div>;
}

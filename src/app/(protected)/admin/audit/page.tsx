import { AdminNavigation } from "@/features/moderation/admin-navigation";
import { requireAdministrator } from "@/features/auth/server/access";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit history | Zevunio" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ entity?: string }> }) {
  const params = await searchParams;
  const { supabase } = await requireAdministrator("/admin/audit");
  const { data: events, error } = await supabase.rpc("admin_audit_history", { p_entity_type: (params.entity ?? "").slice(0, 60), p_limit: 50, p_offset: 0 });
  return <div className="mx-auto max-w-6xl"><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Administrator only</p><h1 className="mt-2 text-3xl font-semibold text-brand-ink">Audit history</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Read-only application event records. They are not cryptographically immutable; privileged database owners remain a trust boundary.</p><AdminNavigation administrator />
    <form method="get" className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end"><label className="text-xs font-semibold text-slate-600">Entity type<input name="entity" defaultValue={params.entity} maxLength={60} placeholder="opportunity, report, account…" className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal sm:w-80" /></label><button className="rounded-xl bg-brand-midnight px-4 py-3 text-sm font-semibold text-white">Filter</button></form>
    {error ? <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">Audit history is unavailable.</p> : !events?.length ? <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">No audit events match this filter.</p> : <div className="space-y-3">{events.map((event) => <article key={event.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-4"><div className="flex flex-wrap justify-between gap-2"><h2 className="text-sm font-semibold text-brand-ink">{event.action.replaceAll("_", " ")}</h2><time className="text-xs text-slate-500">{new Date(event.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</time></div><p className="mt-1 text-xs text-slate-600">{event.entity_type} · {event.entity_id ?? "No entity ID"} · actor {event.actor_id?.slice(0, 8) ?? "system"}</p><pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-xs text-slate-700">{JSON.stringify(event.metadata, null, 2)}</pre></article>)}</div>}
  </div>;
}

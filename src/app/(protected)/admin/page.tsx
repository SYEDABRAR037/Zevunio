import Link from "next/link";
import { requireOpportunityReviewer } from "@/features/opportunities/access";
import { AdminNavigation } from "@/features/moderation/admin-navigation";

export const metadata = { title: "Trust and Safety | Zevunio" };
export const dynamic = "force-dynamic";

const metrics = [
  ["students_total", "Registered students", "/admin/students"],
  ["students_verified", "Currently verified students", "/admin/students"],
  ["students_pending_verification", "Awaiting student verification", "/admin/verifications"],
  ["students_incomplete_profile", "Approved, profile incomplete", "/admin/students"],
  ["organisations_total", "Organisations", "/admin/organisations"],
  ["organisations_verified", "Currently verified organisations", "/admin/organisations"],
  ["organisations_pending", "Awaiting organisation verification", "/admin/verifications"],
  ["opportunities_published", "Active published opportunities", "/admin/moderation"],
  ["opportunities_pending", "Listings awaiting moderation", "/admin/moderation"],
  ["revisions_pending", "Published revisions awaiting review", "/admin/moderation"],
  ["reports_unresolved", "Unresolved reports", "/admin/reports"],
  ["cases_escalated", "Escalated cases", "/admin/cases"],
  ["user_restrictions_active", "Active student restrictions", "/admin/students"],
  ["organisation_restrictions_active", "Active organisation restrictions", "/admin/organisations"],
  ["appeals_pending", "Appeals awaiting decision", "/admin/appeals"],
] as const;

export default async function TrustSafetyOverviewPage() {
  const { supabase, userId } = await requireOpportunityReviewer("/admin");
  const { data, error } = await supabase.rpc("admin_trust_safety_overview");
  const overview = data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : {};
  const administrator = await supabase.from("user_roles").select("role").eq("user_id", userId).eq("role", "administrator").maybeSingle();
  const isAdministrator = Boolean(administrator.data);
  return <div className="mx-auto max-w-6xl">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Platform operations</p>
    <h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink sm:text-4xl">Trust and Safety</h1>
    <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">Review reports and listings, track investigation work, and apply proportionate platform restrictions. Counts are live database totals, not reputation scores.</p>
    <AdminNavigation administrator={isAdministrator} />
    {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Trust and Safety counts could not be loaded. Reload to retry.</p> : <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.filter(([key]) => key !== "appeals_pending" || isAdministrator).map(([key, label, href]) => <Link key={key} href={href} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-violet-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
          <p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums text-brand-ink">{Number(overview[key] ?? 0).toLocaleString("en-IN")}</p>
        </Link>)}
      </div>
      <div className="mt-7 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-brand-ink">Recent moderation activity</h2>
          <p className="mt-1 text-xs text-slate-500">Redacted activity summaries. Detailed audit records are administrator-only.</p>
          {Array.isArray(overview.recent_activity) && overview.recent_activity.length ? <ul className="mt-4 divide-y divide-slate-100">{(overview.recent_activity as Array<Record<string, unknown>>).map((activity, index) => <li key={`${String(activity.action)}-${index}`} className="py-3"><p className="text-sm font-medium text-slate-800">{String(activity.action).replaceAll("_", " ")}</p><p className="mt-1 text-xs text-slate-500">{String(activity.entity_type)} · {new Date(String(activity.created_at)).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p></li>)}</ul> : <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No recent moderation events are recorded.</p>}
        </section>
        <section className="rounded-2xl border border-violet-100 bg-violet-50/70 p-5">
          <h2 className="text-lg font-semibold text-brand-ink">Triage priorities</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">Priority labels help reviewers order work. They are not findings of fraud or wrongdoing. Review each signal against its source and preserve a reason for consequential decisions.</p>
          <Link href="/admin/moderation" className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-brand-midnight px-4 text-sm font-semibold text-white hover:bg-slate-800">Open moderation queue</Link>
        </section>
      </div>
    </>}
  </div>;
}

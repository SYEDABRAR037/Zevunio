import { AdminNavigation } from "@/features/moderation/admin-navigation";
import { requireAdministrator } from "@/features/auth/server/access";
import { reviewPrivacyRequestAction } from "@/features/privacy/privacy-actions";
export const metadata = { title: "Privacy requests" };
export const dynamic = "force-dynamic";
type RequestRow = { id: string; subject_user_id: string; request_type: string; state: string; created_at: string };
type Rpc = { rpc(name: string): Promise<{ data: unknown; error: { message: string } | null }> };
function parseRows(value: unknown): RequestRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const row = entry as Partial<RequestRow>;
    return typeof row.id === "string" && typeof row.subject_user_id === "string" && typeof row.request_type === "string" && typeof row.state === "string" && typeof row.created_at === "string"
      ? [{ id: row.id, subject_user_id: row.subject_user_id, request_type: row.request_type, state: row.state, created_at: row.created_at }] : [];
  });
}
export default async function AdminPrivacyRequestsPage() {
  const { supabase } = await requireAdministrator("/admin/privacy-requests");
  const result = await (supabase as unknown as Rpc).rpc("admin_list_account_privacy_requests");
  if (result.error) throw new Error("Privacy request queue is unavailable.");
  const requests = parseRows(result.data);
  return <main className="mx-auto max-w-6xl"><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Administrator only</p><h1 className="mt-2 text-3xl font-semibold text-brand-ink">Privacy request review</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">This queue supports request intake and status review only. It has no account-erasure executor or personal-data export. Do not mark a request completed based on this screen.</p><AdminNavigation administrator/><section aria-label="Open privacy requests" className="grid gap-3">{requests.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-600">No requests require review.</div> : requests.map((request) => <article key={request.id} className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-brand-ink">{request.request_type === "account_deletion" ? "Account deletion request" : "Personal-data access request"}</h2><p className="mt-1 text-xs text-slate-500">Request ID {request.id} · Account reference {request.subject_user_id}</p><p className="mt-1 text-xs text-slate-500">{request.state.replaceAll("_", " ")} · {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(request.created_at))}</p></div><form action={reviewPrivacyRequestAction} className="flex flex-wrap items-center gap-2"><input type="hidden" name="request_id" value={request.id}/><label className="sr-only" htmlFor={`decision-${request.id}`}>Decline reason code</label><select id={`decision-${request.id}`} name="decision_code" className="min-h-10 rounded-lg border border-slate-300 px-2 text-xs"><option value="policy_review_required">Needs policy review</option><option value="needs_identity_confirmation">Identity confirmation needed</option><option value="duplicate_request">Duplicate request</option><option value="not_actionable">Not actionable</option></select><button name="decision" value="under_review" className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold">Start review</button><button name="decision" value="declined" className="min-h-10 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-900">Decline</button></form></div></article>)}</section></main>;
}

import Link from "next/link";
import { requireAdministrator } from "@/features/auth/server/access";
import { Card } from "@/components/ui/card";
import { retryReviewCommunicationAction } from "@/features/notifications/review-communication-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review communication delivery history" };

type DeliveryRow = {
  id: string; opportunity_id: string; event_kind: string; channel: string; state: string; provider_status: string;
  attempts: number; last_error_code: string | null; created_at: string; recipient_masked: string; title: string;
};

export default async function ReviewDeliveryHistoryPage({ searchParams }: { searchParams: Promise<{ retried?: string; error?: string }> }) {
  const { supabase } = await requireAdministrator("/admin/settings/notifications/delivery");
  const [result, params] = await Promise.all([supabase.rpc("review_communication_delivery_history", { p_limit: 100 }), searchParams]);
  if (result.error) throw new Error("Notification delivery history is temporarily unavailable.");
  const rows = (result.data ?? []) as DeliveryRow[];
  return <div className="mx-auto max-w-5xl">
    <Link className="text-sm font-semibold text-brand-primary-contrast hover:underline" href="/admin/settings/notifications">← Communication settings</Link>
    <h1 className="mt-6 text-3xl font-bold tracking-tight text-brand-ink">Review delivery history</h1>
    <p className="mt-2 text-sm leading-6 text-slate-600">Recipients are masked. Provider payloads and credentials are never shown. “Accepted” means a provider acknowledged a message, not that a recipient received it.</p>
    {params.retried && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900" role="status">The failed delivery was queued for a controlled retry.</p>}
    {params.error && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-900" role="alert">The retry could not be queued. Refresh the history and check that the job is still failed.</p>}
    {!rows.length ? <Card className="mt-6 rounded-2xl border-dashed p-7 text-sm text-slate-600">No review communication deliveries yet.</Card> : <div className="mt-6 space-y-3">
      {rows.map((row) => <Card key={row.id} className="rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-brand-ink">{row.title}</h2><p className="mt-1 text-sm text-slate-600">{row.event_kind.replaceAll("_", " ")} · {row.channel} · {row.recipient_masked}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{row.state} / {row.provider_status}</span></div>
        <p className="mt-3 text-xs text-slate-500">Queued {new Date(row.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST · attempts {row.attempts}{row.last_error_code ? ` · ${row.last_error_code}` : ""}</p>
        {row.channel !== "in_app" && <Link className="mt-3 inline-flex text-sm font-semibold text-brand-primary-contrast hover:underline" href={`/admin/settings/notifications/delivery/${row.id}/whatsapp`}>Review manual WhatsApp option</Link>}
        {row.state === "failed" && <form action={retryReviewCommunicationAction} className="mt-3"><input name="job_id" type="hidden" value={row.id} /><button className="min-h-9 rounded-lg border border-brand-primary px-3 text-sm font-semibold text-brand-primary-contrast hover:bg-brand-pale" type="submit">Retry failed delivery</button></form>}
      </Card>)}
    </div>}
  </div>;
}

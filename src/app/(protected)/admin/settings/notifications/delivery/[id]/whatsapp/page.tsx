import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdministrator } from "@/features/auth/server/access";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const metadata = { title: "Prepare manual WhatsApp message" };

export default async function ManualWhatsAppPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const { supabase } = await requireAdministrator(`/admin/settings/notifications/delivery/${id}/whatsapp`);
  const { data, error } = await supabase.rpc("get_manual_whatsapp_review_preview", { p_job_id: id });
  if (error) throw new Error("The manual WhatsApp preview is temporarily unavailable.");
  const preview = data && typeof data === "object" ? data as { available?: boolean; reason?: string; recipient_masked?: string; contact_status?: string; message?: string } : null;
  return <div className="mx-auto max-w-2xl">
    <Link className="text-sm font-semibold text-brand-primary-contrast hover:underline" href="/admin/settings/notifications/delivery">← Back to delivery history</Link>
    <h1 className="mt-6 text-3xl font-bold tracking-tight text-brand-ink">Manual WhatsApp preview</h1>
    <p className="mt-2 text-sm leading-6 text-slate-600">Zevunio will prepare a click-to-chat link only. WhatsApp opens for your review, and you must press Send there. Zevunio records the link as prepared and does not mark it sent or delivered.</p>
    <Card className="mt-6 rounded-2xl p-5 sm:p-6">
      {!preview?.available ? <div><h2 className="font-semibold text-brand-ink">No eligible contact</h2><p className="mt-2 text-sm leading-6 text-slate-600">A direct action is available only for a current organisation owner or admin contact with an independently verified number and explicit WhatsApp consent. {preview?.reason === "no_verified_consented_owner_contact" ? "No qualifying contact is available for this review message." : "This message is not associated with an eligible organisation contact."}</p></div> : <>
        <h2 className="font-semibold text-brand-ink">Review the message before opening WhatsApp</h2>
        <dl className="mt-4 grid gap-3 text-sm"><div><dt className="font-medium text-slate-700">Contact</dt><dd className="text-slate-600">{preview.recipient_masked} · verified with transactional consent</dd></div><div><dt className="font-medium text-slate-700">Message</dt><dd className="mt-1 rounded-xl bg-slate-50 p-3 leading-6 text-slate-700">{preview.message}</dd></div></dl>
        <form action="/api/admin/review-communications/whatsapp" className="mt-5" method="post" target="_blank">
          <input name="job_id" type="hidden" value={id} />
          <button className="min-h-11 rounded-xl bg-brand-primary px-5 text-sm font-semibold text-white hover:bg-brand-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary" type="submit">Open WhatsApp with this preview</button>
        </form>
      </>}
    </Card>
  </div>;
}

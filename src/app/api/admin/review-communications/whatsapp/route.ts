import { requireAdministrator } from "@/features/auth/server/access";
import { buildManualWhatsAppUrl } from "../../../../../../scripts/lib/manual-whatsapp-link.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const expectedOrigin = process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL).origin : new URL(request.url).origin;
  if (request.headers.get("origin") !== expectedOrigin) return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/x-www-form-urlencoded") && !contentType.toLowerCase().startsWith("multipart/form-data")) {
    return new Response("Unsupported request", { status: 415, headers: { "Cache-Control": "no-store" } });
  }
  const form = await request.formData();
  const jobId = form.get("job_id");
  if (typeof jobId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId)) {
    return new Response("Invalid request", { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const { supabase } = await requireAdministrator("/admin/settings/notifications/delivery");
  const { data, error } = await supabase.rpc("prepare_manual_whatsapp_review", { p_job_id: jobId });
  const recipient = data?.[0]?.phone_e164;
  const message = data?.[0]?.message;
  if (error || typeof recipient !== "string" || typeof message !== "string") {
    return new Response("No verified, consented organisation contact is available.", { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  let destination: string;
  try { destination = buildManualWhatsAppUrl(recipient, message); }
  catch { return new Response("Contact destination is invalid.", { status: 409, headers: { "Cache-Control": "no-store" } }); }
  return new Response(null, { status: 303, headers: { Location: destination, "Cache-Control": "no-store, private", "Referrer-Policy": "no-referrer" } });
}

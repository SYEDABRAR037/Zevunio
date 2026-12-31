import { createHash, timingSafeEqual } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getBrevoWebhookEvent } from "../../../../../scripts/lib/brevo-webhook-status.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_WEBHOOK_BYTES = 32_768;

function configuredSecret() {
  const secret = process.env.BREVO_WEBHOOK_BEARER_TOKEN ?? "";
  return process.env.ZEVUNIO_BREVO_WEBHOOK_ENABLED === "true" && /^[A-Za-z0-9_-]{32,256}$/.test(secret) ? secret : null;
}

function constantTimeMatches(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const expected = configuredSecret();
  if (!expected) return Response.json({ error: "not_configured" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const authorization = request.headers.get("authorization") ?? "";
  if (!constantTimeMatches(authorization, `Bearer ${expected}`)) return Response.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_WEBHOOK_BYTES) return Response.json({ error: "payload_too_large" }, { status: 413, headers: { "Cache-Control": "no-store" } });
  if (!request.body) return Response.json({ error: "invalid_payload" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_WEBHOOK_BYTES) {
        await reader.cancel();
        return Response.json({ error: "payload_too_large" }, { status: 413, headers: { "Cache-Control": "no-store" } });
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  let payload: unknown;
  try { payload = JSON.parse(Buffer.from(body).toString("utf8")); }
  catch { return Response.json({ error: "invalid_payload" }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
  if (!payload || typeof payload !== "object") return Response.json({ error: "invalid_payload" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const event = getBrevoWebhookEvent(payload);
  if (!event) {
    return Response.json({ error: "unsupported_event" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const eventKey = createHash("sha256").update(`${event.providerMessageId}\0${event.status}\0${event.timestamp}`).digest("hex");
  const service = createSupabaseAdminClient();
  const { error } = await service.rpc("notification_worker_apply_brevo_status", {
    p_event_key: eventKey, p_provider_message_id: event.providerMessageId, p_status: event.status,
  });
  if (error) return Response.json({ error: "webhook_processing_failed" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

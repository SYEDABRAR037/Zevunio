import { createHash, timingSafeEqual } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyMetaSignature } from "../../../../../scripts/lib/whatsapp-signature.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_WEBHOOK_BYTES = 65_536;

function enabled() {
  return process.env.ZEVUNIO_WHATSAPP_WEBHOOK_ENABLED === "true"
    && Boolean(process.env.WHATSAPP_APP_SECRET) && Boolean(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN);
}

function constantTimeMatches(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function readBoundedBody(request: Request): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_WEBHOOK_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export async function GET(request: Request) {
  if (!enabled()) return new Response("WhatsApp webhook is not configured.", { status: 404, headers: { "Cache-Control": "no-store" } });
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode") ?? "";
  const token = url.searchParams.get("hub.verify_token") ?? "";
  const challenge = url.searchParams.get("hub.challenge") ?? "";
  if (mode !== "subscribe" || !challenge || challenge.length > 1024 || !constantTimeMatches(token, process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? "")) {
    return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!enabled()) return Response.json({ error: "not_configured" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_WEBHOOK_BYTES) return Response.json({ error: "payload_too_large" }, { status: 413, headers: { "Cache-Control": "no-store" } });
  const rawBody = await readBoundedBody(request);
  if (!rawBody) return Response.json({ error: "payload_too_large" }, { status: 413, headers: { "Cache-Control": "no-store" } });
  if (!verifyMetaSignature(rawBody, request.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET)) {
    return Response.json({ error: "invalid_signature" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  let payload: unknown;
  try { payload = JSON.parse(Buffer.from(rawBody).toString("utf8")); }
  catch { return Response.json({ error: "invalid_payload" }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
  const statuses: Array<{ id: string; status: "delivered" | "read" | "failed"; timestamp: string }> = [];
  if (payload && typeof payload === "object" && "entry" in payload && Array.isArray(payload.entry)) {
    for (const entry of payload.entry) {
      if (!entry || typeof entry !== "object" || !("changes" in entry) || !Array.isArray(entry.changes)) continue;
      for (const change of entry.changes) {
        const value = change && typeof change === "object" && "value" in change ? change.value : null;
        const records = value && typeof value === "object" && "statuses" in value && Array.isArray(value.statuses) ? value.statuses : [];
        for (const status of records) {
          if (!status || typeof status !== "object" || !("id" in status) || !("status" in status) || !("timestamp" in status)) continue;
          const id = typeof status.id === "string" ? status.id.slice(0, 200) : "";
          const state = status.status;
          const timestamp = typeof status.timestamp === "string" ? status.timestamp.slice(0, 32) : "";
          if (id && timestamp && (state === "delivered" || state === "read" || state === "failed")) statuses.push({ id, status: state, timestamp });
        }
      }
    }
  }
  try {
    const service = createSupabaseAdminClient();
    for (const event of statuses) {
      const eventKey = createHash("sha256").update(`${event.id}|${event.status}|${event.timestamp}`).digest("hex");
      const { error } = await service.rpc("notification_worker_apply_whatsapp_status", {
        p_event_key: eventKey, p_provider_message_id: event.id, p_status: event.status,
      });
      if (error) return Response.json({ error: "status_processing_failed" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  } catch {
    return Response.json({ error: "status_processing_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return Response.json({ received: statuses.length }, { status: 200, headers: { "Cache-Control": "no-store" } });
}

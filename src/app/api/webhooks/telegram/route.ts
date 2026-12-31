import { timingSafeEqual } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateTelegramWebhookStart } from "../../../../../scripts/lib/telegram-provider.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_WEBHOOK_BYTES = 32_768;

function webhookSecret() {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET_TOKEN ?? "";
  return process.env.ZEVUNIO_TELEGRAM_WEBHOOK_ENABLED === "true" && /^[A-Za-z0-9_-]{32,256}$/.test(secret) ? secret : null;
}

function matches(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const expected = webhookSecret();
  if (!expected) return Response.json({ error: "not_configured" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const supplied = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!matches(supplied, expected)) return Response.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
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
  let update: unknown;
  try { update = JSON.parse(Buffer.from(body).toString("utf8")); }
  catch { return Response.json({ error: "invalid_payload" }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
  if (!update || typeof update !== "object" || !Number.isSafeInteger((update as { update_id?: unknown }).update_id)) {
    return Response.json({ error: "invalid_payload" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const service = createSupabaseAdminClient();
  const start = validateTelegramWebhookStart(update);
  const result = start
    ? await service.rpc("capture_telegram_link_start", { p_update_id: start.updateId, p_token: start.token, p_private_chat_id: start.chatId, p_is_private: true })
    : await service.rpc("notification_telegram_record_ignored_update", { p_update_id: (update as { update_id: number }).update_id });
  if (result.error) return Response.json({ error: "webhook_processing_failed" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

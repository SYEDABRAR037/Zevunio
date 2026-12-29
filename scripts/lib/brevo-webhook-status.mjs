const eventMap = new Map([
  ["sent", "request"],
  ["request", "request"],
  ["delivered", "delivered"],
  ["deferred", "deferred"],
  ["soft_bounce", "soft_bounce"],
  ["softBounce", "soft_bounce"],
  ["hard_bounce", "hard_bounce"],
  ["hardBounce", "hard_bounce"],
  ["blocked", "blocked"],
  ["spam", "spam"],
  ["invalid", "invalid"],
]);

export function normalizeBrevoEmailEvent(value) {
  return typeof value === "string" ? eventMap.get(value) ?? null : null;
}

export function getBrevoWebhookEvent(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const record = payload;
  const providerMessageId = typeof record["message-id"] === "string" ? record["message-id"]
    : typeof record.messageId === "string" ? record.messageId : "";
  const status = normalizeBrevoEmailEvent(record.event);
  const rawTimestamp = typeof record.ts_event === "number" || typeof record.ts_event === "string" ? String(record.ts_event) : "";
  if (!providerMessageId || providerMessageId.length > 200 || /[\r\n\u0000-\u001f\u007f]/.test(providerMessageId)
    || !status || !rawTimestamp || rawTimestamp.length > 32 || !/^[0-9]+(?:\.[0-9]+)?$/.test(rawTimestamp)) return null;
  return { providerMessageId, status, timestamp: rawTimestamp };
}

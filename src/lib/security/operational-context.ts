/**
 * Build log metadata from an allowlist. Never pass arbitrary account, request,
 * database, provider, or Storage objects to operational logs.
 */
const SAFE_FIELDS = new Set([
  "event", "component", "code", "status", "attempt", "retryable",
  "durationMs", "count", "queueAgeSeconds", "httpStatus", "workerName",
]);

function safeScalar(key: string, value: unknown): string | number | boolean | null | undefined {
  if (!SAFE_FIELDS.has(key)) return undefined;
  if (typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 1_000_000_000) return value;
  if (value === null) return null;
  if (typeof value === "string" && /^[a-zA-Z0-9_.:-]{1,80}$/.test(value)) return value;
  return undefined;
}

export function safeOperationalContext(input: unknown): Record<string, string | number | boolean | null> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const result: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    const safe = safeScalar(key, value);
    if (safe !== undefined) result[key] = safe;
  }
  return result;
}

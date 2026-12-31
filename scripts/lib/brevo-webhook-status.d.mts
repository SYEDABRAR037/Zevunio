export function normalizeBrevoEmailEvent(value: unknown): string | null;
export function getBrevoWebhookEvent(payload: unknown): { providerMessageId: string; status: string; timestamp: string } | null;

import { randomUUID } from "node:crypto";

const templates = new Set([
  "admin_new_submission", "organiser_submission_received", "organiser_approved", "organiser_changes_requested",
  "organiser_rejected", "admin_resubmission", "admin_revision", "organiser_cancellation", "admin_cancellation",
  "admin_daily_summary",
]);

export function createTelegramProvider({ mode = "disabled", botToken, enabled = false, isolatedQaVerified = false, fetchImpl = fetch, timeoutMs = 8_000 } = {}) {
  if (mode === "mock") {
    if (!isolatedQaVerified) return disabled("telegram_mock_requires_isolated_qa");
    return {
      name: "synthetic-telegram-mock",
      async sendMessage({ chatId, templateKey, text }) {
        validateMessage({ chatId, templateKey, text });
        return { status: "accepted", providerMessageId: `telegram-mock-${randomUUID()}`, provider: "synthetic-telegram-mock" };
      },
    };
  }

  if (mode !== "bot_api" || enabled !== true || !botToken || !/^[0-9]+:[A-Za-z0-9_-]{20,}$/.test(botToken)) {
    return disabled("telegram_provider_disabled_or_incomplete");
  }
  const boundedTimeout = Number.isInteger(timeoutMs) && timeoutMs >= 250 && timeoutMs <= 15_000 ? timeoutMs : 8_000;

  return {
    name: "telegram-bot-api",
    async sendMessage({ chatId, templateKey, text }) {
      validateMessage({ chatId, templateKey, text });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), boundedTimeout);
      try {
        const response = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
          signal: controller.signal,
          redirect: "error",
        });
        const payload = await response.json().catch(() => null);
        if (response.status === 429) {
          const seconds = payload?.parameters?.retry_after;
          throw providerError("telegram_rate_limited", true, Number.isInteger(seconds) ? Math.min(3_600, Math.max(1, seconds)) : 60);
        }
        if (!response.ok || payload?.ok !== true || !Number.isInteger(payload?.result?.message_id)) {
          const retryable = response.status >= 500 || response.status === 408 || (response.ok && payload?.ok !== true);
          throw providerError(response.status === 403 ? "telegram_chat_unavailable" : "telegram_send_failed", retryable);
        }
        return { status: "accepted", providerMessageId: String(payload.result.message_id), provider: "telegram-bot-api" };
      } catch (error) {
        if (error?.code) throw error;
        throw providerError(error?.name === "AbortError" ? "telegram_provider_timeout" : "telegram_network_failure", true);
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}

export function validateTelegramWebhookStart(update) {
  if (!update || typeof update !== "object" || !Number.isSafeInteger(update.update_id) || update.update_id < 0) return null;
  const message = update.message;
  if (!message || message.chat?.type !== "private" || message.from?.is_bot === true) return null;
  const chatId = message.chat.id;
  const text = message.text;
  if (!Number.isSafeInteger(chatId) || !Number.isSafeInteger(message.from?.id) || message.from.id !== chatId
    || typeof text !== "string" || text.length > 128) return null;
  const match = /^\/start ([a-f0-9]{64})$/.exec(text.trim());
  if (!match) return null;
  return { updateId: update.update_id, chatId: String(chatId), token: match[1] };
}

export function validateTelegramBotUsername(value) {
  const username = typeof value === "string" ? value.replace(/^@/, "") : "";
  return /^[A-Za-z0-9_]{5,32}$/.test(username) ? username : null;
}

function validateMessage({ chatId, templateKey, text }) {
  if ((typeof chatId !== "string" && typeof chatId !== "number") || !/^-?[0-9]{1,20}$/.test(String(chatId))
    || !templates.has(templateKey) || typeof text !== "string" || text.length < 1 || text.length > 4_000
    || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) {
    throw providerError("telegram_message_invalid", false);
  }
}

function disabled(code) {
  return { name: "disabled", async sendMessage() { throw providerError(code, false); } };
}

function providerError(code, retryable, retryAfterSeconds = null) {
  const error = new Error(code);
  error.code = code;
  error.retryable = retryable;
  error.retryAfterSeconds = retryAfterSeconds;
  throw error;
}

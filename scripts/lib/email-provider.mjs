import { randomUUID } from "node:crypto";

const MAX_TIMEOUT_MS = 15_000;

function sanitizedMessageId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 200 && !/[\r\n\u0000-\u001f\u007f]/.test(value)
    ? value
    : null;
}

export function createEmailProvider({
  mode = "disabled",
  apiKey,
  senderEmail,
  senderName = "Zevunio",
  enabled = false,
  isolatedQaVerified = false,
  fetchImpl = fetch,
  sendMailpit,
  timeoutMs = 8_000,
} = {}) {
  if (mode === "mailpit") {
    if (!isolatedQaVerified || typeof sendMailpit !== "function") return disabled("mailpit_requires_isolated_qa");
    return {
      name: "mailpit",
      async send(message) {
        validateEmailMessage(message);
        if (!message.to.toLowerCase().endsWith("@example.invalid")) throw providerError("recipient_not_synthetic", false);
        await sendMailpit(message);
        return { status: "accepted", providerMessageId: `mailpit-${randomUUID()}`, provider: "mailpit" };
      },
    };
  }

  if (mode === "mock") {
    if (!isolatedQaVerified) return disabled("mock_requires_isolated_qa");
    return {
      name: "synthetic-mock",
      async send(message) {
        validateEmailMessage(message);
        return { status: "accepted", providerMessageId: `mock-email-${randomUUID()}`, provider: "synthetic-mock" };
      },
    };
  }

  if (mode !== "brevo" || enabled !== true || !apiKey || !senderEmail || !/^\S+@\S+\.\S+$/.test(senderEmail)
    || typeof senderName !== "string" || senderName.length > 120 || /[\r\n\u0000-\u001f\u007f]/.test(senderName)) {
    return disabled("email_provider_disabled_or_incomplete");
  }
  if (typeof fetchImpl !== "function") return disabled("email_transport_unavailable");

  const boundedTimeout = Number.isInteger(timeoutMs) && timeoutMs >= 250 && timeoutMs <= MAX_TIMEOUT_MS ? timeoutMs : 8_000;
  return {
    name: "brevo-transactional",
    async send(message) {
      validateEmailMessage(message);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), boundedTimeout);
      try {
        const response = await fetchImpl("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: { accept: "application/json", "content-type": "application/json", "api-key": apiKey },
          body: JSON.stringify({
            sender: { email: senderEmail, name: senderName },
            to: [{ email: message.to }],
            subject: message.subject,
            textContent: message.text,
            htmlContent: message.html,
          }),
          signal: controller.signal,
          redirect: "error",
        });
        if (response.status === 429) {
          const retryAfter = boundedRetryAfter(response.headers.get("retry-after"));
          throw providerError("email_rate_limited", true, retryAfter);
        }
        if (response.status === 408 || response.status >= 500) throw providerError("email_provider_temporary_failure", true);
        if (!response.ok) throw providerError("email_provider_rejected", false);
        let payload;
        try { payload = await response.json(); } catch { throw providerError("email_provider_invalid_response", true); }
        const messageId = sanitizedMessageId(payload?.messageId);
        if (!messageId) throw providerError("email_provider_invalid_response", true);
        return { status: "accepted", providerMessageId: messageId, provider: "brevo-transactional" };
      } catch (error) {
        if (error?.code) throw error;
        throw providerError(error?.name === "AbortError" ? "email_provider_timeout" : "email_provider_network_failure", true);
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}

function disabled(code) {
  return { name: "disabled", async send() { throw providerError(code, false); } };
}

function validateEmailMessage(message) {
  if (!message || typeof message.to !== "string" || !/^\S+@\S+\.\S+$/.test(message.to)
    || typeof message.subject !== "string" || !message.subject.trim() || /[\r\n\u0000-\u001f\u007f]/.test(message.subject)
    || typeof message.text !== "string" || typeof message.html !== "string") {
    throw providerError("email_message_invalid", false);
  }
}

function boundedRetryAfter(value) {
  const seconds = Number(value);
  return Number.isFinite(seconds) ? Math.min(3_600, Math.max(1, Math.ceil(seconds))) : 60;
}

export function providerError(code, retryable, retryAfterSeconds = null) {
  const error = new Error(code);
  error.code = code;
  error.retryable = retryable;
  error.retryAfterSeconds = retryAfterSeconds;
  return error;
}

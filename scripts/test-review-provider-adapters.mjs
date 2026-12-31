import test from "node:test";
import assert from "node:assert/strict";
import { createEmailProvider } from "./lib/email-provider.mjs";
import { getBrevoWebhookEvent, normalizeBrevoEmailEvent } from "./lib/brevo-webhook-status.mjs";
import { buildManualWhatsAppUrl, normalizeManualWhatsAppPhone } from "./lib/manual-whatsapp-link.mjs";
import { createTelegramProvider, validateTelegramBotUsername, validateTelegramWebhookStart } from "./lib/telegram-provider.mjs";

const message = { to: "recipient@example.invalid", subject: "Review update", text: "Plain text", html: "<p>Plain</p>" };

test("Mailpit and mock email adapters require isolated QA and return accepted", async () => {
  let calls = 0;
  const disabled = createEmailProvider({ mode: "mailpit", sendMailpit: async () => { calls += 1; } });
  await assert.rejects(disabled.send(message), /mailpit_requires_isolated_qa/);
  const mailpit = createEmailProvider({ mode: "mailpit", isolatedQaVerified: true, sendMailpit: async () => { calls += 1; } });
  const result = await mailpit.send(message);
  assert.equal(result.status, "accepted");
  assert.match(result.providerMessageId, /^mailpit-/);
  await assert.rejects(mailpit.send({ ...message, to: "recipient@example.com" }), /recipient_not_synthetic/);
  const mock = createEmailProvider({ mode: "mock", isolatedQaVerified: true });
  assert.equal((await mock.send(message)).status, "accepted");
  assert.equal(calls, 1);
});

test("Brevo API request uses expected endpoint, JSON fields and returns acceptance only", async () => {
  let captured;
  const provider = createEmailProvider({ mode: "brevo", enabled: true, apiKey: "synthetic-api-key", senderEmail: "sender@example.invalid",
    senderName: "Zevunio Test", timeoutMs: 1_000, fetchImpl: async (url, init) => {
      captured = { url, init };
      return new Response(JSON.stringify({ messageId: "brevo-synthetic-1" }), { status: 201 });
    } });
  const result = await provider.send(message);
  assert.equal(captured.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(captured.init.headers["api-key"], "synthetic-api-key");
  assert.equal(JSON.parse(captured.init.body).to[0].email, message.to);
  assert.deepEqual(result, { status: "accepted", providerMessageId: "brevo-synthetic-1", provider: "brevo-transactional" });
});

test("Brevo adapter fails closed and classifies 429 versus permanent 4xx", async () => {
  const disabled = createEmailProvider({ mode: "brevo", enabled: false, apiKey: "synthetic", senderEmail: "sender@example.invalid" });
  await assert.rejects(disabled.send(message), /email_provider_disabled_or_incomplete/);
  const limited = createEmailProvider({ mode: "brevo", enabled: true, apiKey: "synthetic", senderEmail: "sender@example.invalid",
    fetchImpl: async () => new Response("", { status: 429, headers: { "retry-after": "12" } }) });
  await assert.rejects(limited.send(message), (error) => error.code === "email_rate_limited" && error.retryable && error.retryAfterSeconds === 12);
  const invalid = createEmailProvider({ mode: "brevo", enabled: true, apiKey: "synthetic", senderEmail: "sender@example.invalid",
    fetchImpl: async () => new Response("rejected", { status: 422 }) });
  await assert.rejects(invalid.send(message), (error) => error.code === "email_provider_rejected" && !error.retryable);
  const header = createEmailProvider({ mode: "brevo", enabled: true, apiKey: "synthetic", senderEmail: "sender@example.invalid", senderName: "Zevunio\r\nBcc:evil" });
  await assert.rejects(header.send(message), (error) => error.code === "email_provider_disabled_or_incomplete");
});

test("Brevo bounds network calls with an abort deadline and never follows redirects", async () => {
  let redirectMode;
  const provider = createEmailProvider({ mode: "brevo", enabled: true, apiKey: "synthetic", senderEmail: "sender@example.invalid",
    timeoutMs: 250, fetchImpl: async (_url, init) => {
      redirectMode = init.redirect;
      return await new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => {
        const error = new Error("aborted"); error.name = "AbortError"; reject(error);
      }, { once: true }));
    } });
  await assert.rejects(provider.send(message), (error) => error.code === "email_provider_timeout" && error.retryable);
  assert.equal(redirectMode, "error");
});

test("Brevo callback parser normalizes documented request and bounce event names", () => {
  assert.equal(normalizeBrevoEmailEvent("sent"), "request");
  assert.equal(normalizeBrevoEmailEvent("soft_bounce"), "soft_bounce");
  assert.equal(normalizeBrevoEmailEvent("hard_bounce"), "hard_bounce");
  assert.equal(normalizeBrevoEmailEvent("opened"), null);
  assert.deepEqual(getBrevoWebhookEvent({ "message-id": "msg-1", event: "delivered", ts_event: 1730000000 }),
    { providerMessageId: "msg-1", status: "delivered", timestamp: "1730000000" });
  assert.equal(getBrevoWebhookEvent({ "message-id": "msg-1", event: "opened", ts_event: 1730000000 }), null);
  assert.equal(getBrevoWebhookEvent({ "message-id": "msg-1\r\nBcc:x", event: "delivered", ts_event: 1 }), null);
});

test("Telegram mock has no network path and requires the isolated marker", async () => {
  const disabled = createTelegramProvider({ mode: "mock" });
  await assert.rejects(disabled.sendMessage({ chatId: "123", templateKey: "admin_new_submission", text: "Safe" }), /telegram_mock_requires_isolated_qa/);
  const mock = createTelegramProvider({ mode: "mock", isolatedQaVerified: true });
  const result = await mock.sendMessage({ chatId: "123", templateKey: "admin_new_submission", text: "Safe" });
  assert.equal(result.status, "accepted");
  assert.match(result.providerMessageId, /^telegram-mock-/);
  await assert.rejects(mock.sendMessage({ chatId: "123", templateKey: "unknown", text: "Safe" }), /telegram_message_invalid/);
});

test("Telegram Bot API adapter sends plain text and defers rate-limited requests", async () => {
  let captured;
  const botToken = "123456:abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLM";
  const provider = createTelegramProvider({ mode: "bot_api", enabled: true, botToken, fetchImpl: async (url, init) => {
    captured = { url, init };
    return new Response(JSON.stringify({ ok: true, result: { message_id: 77 } }), { status: 200 });
  } });
  const accepted = await provider.sendMessage({ chatId: "345", templateKey: "admin_daily_summary", text: "Plain text" });
  assert.match(captured.url, /^https:\/\/api\.telegram\.org\/bot[0-9]+:[A-Za-z0-9_-]+\/sendMessage$/);
  assert.equal(JSON.parse(captured.init.body).text, "Plain text");
  assert.equal("parse_mode" in JSON.parse(captured.init.body), false);
  assert.equal(accepted.providerMessageId, "77");
  const limited = createTelegramProvider({ mode: "bot_api", enabled: true, botToken, fetchImpl: async () =>
    new Response(JSON.stringify({ ok: false, parameters: { retry_after: 9 } }), { status: 429 }) });
  await assert.rejects(limited.sendMessage({ chatId: "345", templateKey: "admin_new_submission", text: "Safe" }),
    (error) => error.code === "telegram_rate_limited" && error.retryAfterSeconds === 9);
});

test("Telegram blocked-chat response is classified for recipient suppression", async () => {
  const botToken = "123456:abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLM";
  const provider = createTelegramProvider({ mode: "bot_api", enabled: true, botToken, fetchImpl: async () =>
    new Response(JSON.stringify({ ok: false, description: "Forbidden: bot was blocked" }), { status: 403 }) });
  await assert.rejects(provider.sendMessage({ chatId: "345", templateKey: "admin_new_submission", text: "Safe" }),
    (error) => error.code === "telegram_chat_unavailable" && !error.retryable);
});

test("Telegram /start validation rejects group chats and malformed link tokens", () => {
  const update = { update_id: 15, message: { chat: { id: 345, type: "private" }, from: { id: 345 }, text: `/start ${"a".repeat(64)}` } };
  assert.deepEqual(validateTelegramWebhookStart(update), { updateId: 15, chatId: "345", token: "a".repeat(64) });
  assert.equal(validateTelegramWebhookStart({ ...update, message: { ...update.message, chat: { id: 345, type: "group" } } }), null);
  assert.equal(validateTelegramWebhookStart({ ...update, message: { ...update.message, from: { id: 346 } } }), null);
  assert.equal(validateTelegramWebhookStart({ ...update, message: { ...update.message, text: "/start bad" } }), null);
  assert.equal(validateTelegramBotUsername("@ZevunioBot"), "ZevunioBot");
  assert.equal(validateTelegramBotUsername("https://t.me/ZevunioBot"), null);
});

test("manual WhatsApp action normalizes and encodes only official click-to-chat destinations", () => {
  assert.equal(normalizeManualWhatsAppPhone(" +91 (98765) 43210 "), "+919876543210");
  assert.equal(normalizeManualWhatsAppPhone("00919876543210"), null);
  const url = new URL(buildManualWhatsAppUrl("+919876543210", "Review update: event & status"));
  assert.equal(url.origin, "https://wa.me");
  assert.equal(url.pathname, "/919876543210");
  assert.equal(url.searchParams.get("text"), "Review update: event & status");
  assert.throws(() => buildManualWhatsAppUrl("+919876543210", "bad\nheader"), /manual_whatsapp_input_invalid/);
});

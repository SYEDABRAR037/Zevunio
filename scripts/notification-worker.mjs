import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { connect } from "node:net";
import { createInterface } from "node:readline";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";
import { buildReviewEmail } from "./lib/review-email-templates.mjs";
import { createWhatsAppProvider } from "./lib/whatsapp-provider.mjs";

const qaProjectRoot = process.env.ZEVUNIO_QA_PROJECT_ROOT ?? join(process.cwd(), ".qa", "phase-4.1-isolated", "project");
nextEnv.loadEnvConfig(qaProjectRoot, true);
assertIsolatedQaEnvironment({ projectRoot: qaProjectRoot, requireServices: true });
const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!apiUrl || !secretKey?.startsWith("sb_secret_")) throw new Error("Local QA service credentials are unavailable.");
const api = new URL(apiUrl);
if (api.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(api.hostname) || api.port !== "56321") {
  throw new Error("Notification worker refused a non-QA API target.");
}
const appUrl = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://127.0.0.1:3300");
if (appUrl.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(appUrl.hostname) || appUrl.port !== "3300") {
  throw new Error("Notification worker refused a non-QA application origin.");
}
const client = createClient(apiUrl, secretKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });

function escapeHtml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

async function smtpSend({ to, subject, text, html, path }) {
  if (!to.toLowerCase().endsWith("@example.invalid")) throw new Error("recipient_not_synthetic");
  const smtpHost = "127.0.0.1";
  const smtpPort = Number(process.env.ZEVUNIO_QA_SMTP_PORT ?? "56325");
  if (smtpPort !== 56325) throw new Error("smtp_port_not_qa");
  const socket = connect({ host: smtpHost, port: smtpPort });
  socket.setEncoding("utf8");
  const reader = createInterface({ input: socket });
  const lines = [];
  const waiters = [];
  reader.on("line", (line) => {
    const waiter = waiters.shift();
    if (waiter) waiter(line); else lines.push(line);
  });
  const readLine = () => lines.length ? Promise.resolve(lines.shift()) : new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("smtp_timeout")), 8000);
    waiters.push((line) => { clearTimeout(timer); resolve(line); });
    socket.once("error", (error) => { clearTimeout(timer); reject(error); });
  });
  const reply = async () => {
    const rows = [];
    let line;
    do {
      line = await readLine();
      rows.push(line);
    } while (!/^\d{3} /.test(line));
    const code = Number(rows.at(-1).slice(0, 3));
    if (code < 200 || code >= 400) throw new Error("smtp_rejected");
    return code;
  };
  const command = async (value, expected) => {
    socket.write(value + "\r\n");
    const code = await reply();
    if (!expected.includes(code)) throw new Error("smtp_unexpected_reply");
  };
  try {
    await reply();
    await command("EHLO zevunio-local.invalid", [250]);
    await command("MAIL FROM:<notifications@example.invalid>", [250]);
    await command(`RCPT TO:<${to}>`, [250, 251]);
    await command("DATA", [354]);
    const absolutePath = new URL(path ?? "/explore", appUrl).toString();
    const safeSubject = String(subject).replace(/[\r\n\u0000-\u001f\u007f]/g, " ").slice(0, 160);
    const plain = html ? text : `${text}\n\nOpen Zevunio: ${absolutePath}`;
    const htmlContent = html ?? `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;color:#111322"><main style="max-width:560px;margin:32px auto;padding:24px"><p style="color:#7165E8;font-weight:700">Zevunio</p><h1>${escapeHtml(safeSubject)}</h1><p>${escapeHtml(text).replaceAll("\n", "<br>")}</p><p><a href="${escapeHtml(absolutePath)}">Open in Zevunio</a></p></main></body></html>`;
    const boundary = `zevunio-${randomUUID()}`;
    const body = [
      "From: Zevunio <notifications@example.invalid>",
      `To: <${to}>`,
      `Subject: ${safeSubject}`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      'Content-Type: text/plain; charset="utf-8"',
      "Content-Transfer-Encoding: 8bit",
      "",
      plain,
      `--${boundary}`,
      'Content-Type: text/html; charset="utf-8"',
      "Content-Transfer-Encoding: 8bit",
      "",
      htmlContent,
      `--${boundary}--`,
    ].map((line) => line.startsWith(".") ? `.${line}` : line).join("\r\n");
    socket.write(body + "\r\n.\r\n");
    const code = await reply();
    if (code !== 250) throw new Error("smtp_delivery_rejected");
    await command("QUIT", [221]);
  } finally {
    reader.close();
    socket.end();
  }
}

async function processCycle({ reviewOnly = false } = {}) {
  const totals = { inApp: 0, alertEvents: 0, emailDelivered: 0, emailRetried: 0, emailFailed: 0, emailCancelled: 0,
    reviewEmailDelivered: 0, reviewEmailRetried: 0, reviewEmailFailed: 0,
    whatsappMockDelivered: 0, whatsappRetried: 0, whatsappFailed: 0, whatsappSuppressed: 0, reviewSummaries: 0 };
  if (!reviewOnly) {
  const inApp = await client.rpc("notification_worker_process_in_app", { p_limit: 100 });
  if (inApp.error) throw new Error("in_app_delivery_rpc_failed");
  totals.inApp = inApp.data ?? 0;

  const events = await client.rpc("notification_worker_process_alerts", { p_event_limit: 10, p_candidate_limit: 100 });
  if (events.error) throw new Error("alert_fanout_failed");
  totals.alertEvents = events.data ?? 0;
  const digests = await client.rpc("notification_worker_queue_digests", { p_limit: 100 });
  if (digests.error) throw new Error("digest_schedule_failed");
  const reviewSummaries = await client.rpc("notification_worker_queue_review_summaries");
  if (reviewSummaries.error) throw new Error("review_summary_queue_failed");
  totals.reviewSummaries = reviewSummaries.data ?? 0;

  const claimed = await client.rpc("notification_worker_claim_email", { p_limit: 25 });
  if (claimed.error) throw new Error("email_claim_failed");
  for (const job of claimed.data ?? []) {
    try {
      const deferred = await client.rpc("notification_worker_defer_email_job", { p_job_id: job.job_id, p_claim_token: job.claim_token });
      if (deferred.error) throw new Error("email_quiet_hours_check_failed");
      if (deferred.data === true) continue;
      await smtpSend({ to: job.recipient_email, subject: job.title, text: job.body, path: job.target_path });
      const result = await client.rpc("notification_worker_finish_email", {
        p_job_id: job.job_id, p_claim_token: job.claim_token, p_success: true, p_error_code: null,
      });
      if (result.error) throw new Error("email_completion_failed");
      totals.emailDelivered += 1;
    } catch (error) {
      const code = error?.message === "recipient_not_synthetic" ? "recipient_not_synthetic" : "local_smtp_failed";
      const result = await client.rpc("notification_worker_finish_email", {
        p_job_id: job.job_id, p_claim_token: job.claim_token, p_success: false, p_error_code: code,
      });
      if (result.error) totals.emailFailed += 1;
      else if (result.data === "failed") totals.emailFailed += 1;
      else totals.emailRetried += 1;
    }
  }
  }

  const reviewEmail = await client.rpc("notification_worker_claim_review_communications", { p_channel: "review_email", p_limit: 25 });
  if (reviewEmail.error) throw new Error("review_email_claim_failed");
  for (const job of reviewEmail.data ?? []) {
    try {
      const rendered = buildReviewEmail({ subject: job.title, body: job.body, targetPath: job.target_path, appOrigin: appUrl.toString(), templateKey: job.template_key });
      await smtpSend({ to: job.recipient_email, ...rendered });
      const result = await client.rpc("notification_worker_finish_review_communication", {
        p_job_id: job.job_id, p_claim_token: job.claim_token, p_result: "delivered", p_provider_message_id: `mailpit-${job.job_id}`, p_error_code: null,
      });
      if (result.error) throw new Error("review_email_completion_failed");
      totals.reviewEmailDelivered += 1;
    } catch (error) {
      const permanent = ["review_email_template_invalid", "review_email_origin_not_qa", "review_email_target_invalid", "recipient_not_synthetic"].includes(error?.message);
      const code = permanent ? (error?.message === "recipient_not_synthetic" ? "recipient_not_synthetic" : "review_email_configuration_invalid") : "local_smtp_failed";
      const result = await client.rpc("notification_worker_finish_review_communication", {
        p_job_id: job.job_id, p_claim_token: job.claim_token, p_result: permanent ? "permanent_failure" : "retryable_failure", p_error_code: code,
      });
      if (result.error) totals.reviewEmailFailed += 1;
      else if (result.data === "failed") totals.reviewEmailFailed += 1;
      else totals.reviewEmailRetried += 1;
    }
  }

  const whatsapp = await client.rpc("notification_worker_claim_review_communications", { p_channel: "whatsapp", p_limit: 25 });
  if (whatsapp.error) throw new Error("whatsapp_claim_failed");
  const provider = createWhatsAppProvider({ mode: process.env.ZEVUNIO_QA_WHATSAPP_PROVIDER ?? "disabled", isolatedQaVerified: true });
  for (const job of whatsapp.data ?? []) {
    try {
      const result = await provider.sendTemplate({ recipientPhone: job.recipient_phone, templateKey: job.template_key, language: "en" });
      const outcome = result.status === "delivered" ? "delivered" : result.status === "accepted" ? "accepted" : "configuration_required";
      const completion = await client.rpc("notification_worker_finish_review_communication", {
        p_job_id: job.job_id, p_claim_token: job.claim_token, p_result: outcome, p_provider_message_id: result.providerMessageId ?? null,
        p_error_code: null,
      });
      if (completion.error) throw new Error("whatsapp_completion_failed");
      if (completion.data === "delivered") totals.whatsappMockDelivered += 1;
      else totals.whatsappSuppressed += 1;
    } catch {
      const completion = await client.rpc("notification_worker_finish_review_communication", {
        p_job_id: job.job_id, p_claim_token: job.claim_token, p_result: "retryable_failure", p_error_code: "whatsapp_provider_temporary_failure",
      });
      if (completion.error || completion.data === "failed") totals.whatsappFailed += 1;
      else totals.whatsappRetried += 1;
    }
  }
  return totals;
}

async function main() {
  if (process.argv.includes("--status")) {
    const { data, error } = await client.rpc("notification_worker_status");
    if (error) throw new Error("worker_status_failed");
    process.stdout.write(JSON.stringify(data) + "\n");
    return;
  }
  if (process.argv.includes("--watch")) {
    const raw = Number(process.env.ZEVUNIO_NOTIFICATION_WORKER_INTERVAL_SECONDS ?? "60");
    const interval = Number.isInteger(raw) && raw >= 15 && raw <= 3600 ? raw * 1000 : 60_000;
    process.stdout.write("Notification worker started for the isolated synthetic QA project.\n");
    for (;;) {
      try { process.stdout.write(JSON.stringify(await processCycle()) + "\n"); }
      catch { process.stderr.write("Notification worker cycle failed; private content was not logged.\n"); }
      await new Promise((resolve) => setTimeout(resolve, interval));
    }
  }
  process.stdout.write(JSON.stringify(await processCycle({ reviewOnly: process.argv.includes("--review-only") })) + "\n");
}

main().catch((error) => {
  const safeCodes = new Set([
    "worker_status_failed", "in_app_delivery_rpc_failed", "alert_fanout_failed", "digest_schedule_failed",
    "email_claim_failed", "email_quiet_hours_check_failed", "email_completion_failed", "notification_worker_refused",
    "review_summary_queue_failed", "review_email_claim_failed", "review_email_completion_failed", "whatsapp_claim_failed", "whatsapp_completion_failed",
  ]);
  const failureCode = safeCodes.has(error?.message) ? error.message : "unexpected_worker_failure";
  process.stderr.write(`Notification worker refused or failed its isolated local operation (${failureCode}). Check the QA marker and Mailpit service.\n`);
  process.exitCode = 1;
});

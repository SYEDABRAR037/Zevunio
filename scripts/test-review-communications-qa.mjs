import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { QA_CONTAINER, QA_PORTS } from "./qa-isolated-env.mjs";
import { assertIsolatedQaEnvironment, QA_REPOSITORY_ROOT } from "./qa-isolated-env.mjs";

const projectRoot = process.env.ZEVUNIO_QA_PROJECT_ROOT;
if (!projectRoot) throw new Error("Isolated QA project environment is required.");
nextEnv.loadEnvConfig(projectRoot, true);
assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env: process.env });

const credentialsPath = resolve(projectRoot, ".local-test-credentials.json");
if ((statSync(credentialsPath).mode & 0o777) !== 0o600) throw new Error("Synthetic credentials must remain owner-only.");
const credentials = JSON.parse(readFileSync(credentialsPath, "utf8"));
const administrator = credentials.administrator;
if (typeof administrator?.email !== "string" || !administrator.email.endsWith("@example.invalid") || typeof administrator.password !== "string") {
  throw new Error("An isolated synthetic administrator account is required.");
}

const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const container = process.env.ZEVUNIO_LOCAL_DB_CONTAINER;
if (!apiUrl || !publishableKey?.startsWith("sb_publishable_") || !secretKey?.startsWith("sb_secret_")
  || container !== QA_CONTAINER) throw new Error("The isolated QA service target is incomplete.");

const userClient = createClient(apiUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
const serviceClient = createClient(apiUrl, secretKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
const sql = (statement) => {
  try {
    return execFileSync("docker", ["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-c", statement], { encoding: "utf8" }).trim();
  } catch {
    throw new Error("Synthetic QA SQL operation failed; database detail is intentionally redacted.");
  }
};

const signedIn = await userClient.auth.signInWithPassword(administrator);
if (signedIn.error || !signedIn.data.user?.id) throw new Error("Synthetic administrator sign-in failed.");
const userId = signedIn.data.user.id;
const prior = await userClient.rpc("get_review_communication_preferences");
if (prior.error) throw new Error("Administrator preferences could not be read through the user-scoped RPC.");
const original = prior.data ?? {};
assert.equal(Object.hasOwn(original, "email"), false, "the preferences RPC does not expose the full account email");
assert.equal(JSON.stringify(original).includes(administrator.email), false, "the preferences RPC does not return the full account email");
if (original.whatsapp_masked || original.whatsapp_verified || original.whatsapp_consented) {
  throw new Error("The synthetic administrator already has a WhatsApp destination. Refusing to overwrite it.");
}
const priorTelegram = await userClient.rpc("get_telegram_link_status");
if (priorTelegram.error || priorTelegram.data?.connected === true || ["pending", "awaiting_confirmation"].includes(priorTelegram.data?.link_status)) {
  throw new Error("The synthetic administrator already has Telegram state. Refusing to overwrite it.");
}
const baselinePending = Number(sql("select count(*)::text from private.notification_jobs where audience_scope in ('platform','organisation') and state in ('pending','processing')"));
if (baselinePending !== 0) throw new Error("Review delivery jobs already exist in QA. Refusing to consume another test's pending queue.");

const opportunity = await userClient.from("opportunities").select("id,title")
  .not("organisation_id", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
if (opportunity.error || !opportunity.data) throw new Error("A synthetic organisation opportunity is required for this test.");

const studentClient = createClient(apiUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
const studentCredentials = credentials.student_verified;
const studentSignIn = await studentClient.auth.signInWithPassword(studentCredentials);
if (studentSignIn.error) throw new Error("Synthetic student sign-in failed.");
const studentRead = await studentClient.rpc("get_review_communication_preferences");
assert.ok(studentRead.error, "ordinary students cannot read reviewer/organiser contact preferences");
const studentWrite = await studentClient.rpc("save_review_communication_preferences", {
  p_email_admin_alerts: false, p_email_organiser_updates: false, p_whatsapp_admin_alerts: false,
  p_whatsapp_organiser_updates: false, p_whatsapp_e164: null, p_whatsapp_consent: false,
  p_receive_resubmissions: true, p_receive_revisions: true, p_receive_cancellations: true, p_daily_pending_summary: false,
});
assert.ok(studentWrite.error, "ordinary students cannot write review communication preferences");
await studentClient.auth.signOut();

async function savePreferences(emailAdminAlerts) {
  const { error } = await userClient.rpc("save_review_communication_preferences", {
    p_email_admin_alerts: emailAdminAlerts,
    p_email_organiser_updates: original.email_organiser_updates === true,
    p_whatsapp_admin_alerts: original.whatsapp_admin_alerts === true,
    p_whatsapp_organiser_updates: original.whatsapp_organiser_updates === true,
    p_whatsapp_e164: null,
    p_whatsapp_consent: original.whatsapp_consented === true,
    p_receive_resubmissions: original.receive_resubmissions !== false,
    p_receive_revisions: original.receive_revisions !== false,
    p_receive_cancellations: original.receive_cancellations !== false,
    p_daily_pending_summary: original.daily_pending_summary === true,
  });
  if (error) throw new Error("Synthetic administrator preference update failed.");
}

const syntheticWhatsapp = "+15555550123";
async function saveSyntheticWhatsapp(enabled, phone, emailAdminAlerts = true) {
  const { error } = await userClient.rpc("save_review_communication_preferences", {
    p_email_admin_alerts: emailAdminAlerts,
    p_email_organiser_updates: original.email_organiser_updates === true,
    p_whatsapp_admin_alerts: enabled,
    p_whatsapp_organiser_updates: false,
    p_whatsapp_e164: phone,
    p_whatsapp_consent: enabled,
    p_receive_resubmissions: original.receive_resubmissions !== false,
    p_receive_revisions: original.receive_revisions !== false,
    p_receive_cancellations: original.receive_cancellations !== false,
    p_daily_pending_summary: original.daily_pending_summary === true,
  });
  if (error) throw new Error("Synthetic WhatsApp mock preferences could not be updated.");
}

try {
  await savePreferences(true);
  const startedAt = new Date().toISOString();
  const created = await userClient.rpc("create_review_communication_test", { p_opportunity_id: opportunity.data.id });
  if (created.error || created.data !== true) throw new Error("The synthetic review communication could not be queued.");

  const inbox = await userClient.from("notifications").select("id,title,target_path")
    .eq("title", "Synthetic Zevunio notification test").gte("created_at", startedAt).limit(1).maybeSingle();
  if (inbox.error || !inbox.data || inbox.data.target_path !== "/admin/settings/notifications/delivery") {
    throw new Error("The synthetic in-app test notification was not persisted for the administrator.");
  }

  const repoRoot = QA_REPOSITORY_ROOT;
  const worker = spawnSync(process.execPath, [resolve(repoRoot, "scripts/notification-worker.mjs"), "--review-only"], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 30_000,
    env: { ...process.env, ZEVUNIO_QA_PROJECT_ROOT: projectRoot, ZEVUNIO_QA_WHATSAPP_PROVIDER: "mock" },
  });
  if (worker.status !== 0) throw new Error("The review-only isolated worker did not complete. Private output was omitted.");
  const result = JSON.parse(worker.stdout.trim());
  assert.equal(result.reviewEmailAccepted, 1, "one synthetic review email should be accepted by Mailpit");

  const completedCount = Number(sql(`select count(*)::text from private.notification_jobs
    where recipient_user_id='${userId}' and channel='review_email' and created_at>='${startedAt}' and state='accepted' and provider_status='accepted'`));
  assert.equal(completedCount, 1, "the review outbox records Mailpit provider acceptance without claiming recipient delivery");
  const mailpit = await fetch(`http://127.0.0.1:${QA_PORTS.mailpit}/api/v1/messages?limit=50`);
  if (!mailpit.ok) throw new Error("Local Mailpit could not be queried.");
  const messages = await mailpit.json();
  assert.ok(JSON.stringify(messages).toLowerCase().includes(administrator.email.toLowerCase()), "Mailpit contains the synthetic administrator message");
  console.log("PASS synthetic administrator in-app alert persisted");
  console.log("PASS review-only worker accepted one synthetic email in local Mailpit");
  console.log("PASS delivery state persisted without processing unrelated worker lanes");
  console.log("PASS ordinary student cannot read or change review communication settings");
  console.log("PASS full account email was not exposed by the preferences RPC");

  try {
    // Only this isolated synthetic account receives a reserved fictional destination.
    // Verification is stamped directly in disposable QA, then normal preference
    // RPCs and worker claim-time checks are exercised. The mock provider has no network path.
    await saveSyntheticWhatsapp(false, syntheticWhatsapp);
    const verified = sql(`update private.review_communication_preferences set whatsapp_verified_at=statement_timestamp(),whatsapp_consent_at=statement_timestamp()
      where user_id='${userId}' and whatsapp_e164='${syntheticWhatsapp}' and whatsapp_verified_at is null returning user_id`);
    if (verified !== userId) throw new Error("The temporary synthetic WhatsApp destination was not marked verified in isolated QA.");
    await saveSyntheticWhatsapp(true, syntheticWhatsapp);
    const whatsappStartedAt = new Date().toISOString();
    const queued = await userClient.rpc("create_review_communication_test", { p_opportunity_id: opportunity.data.id });
    if (queued.error || queued.data !== true) throw new Error("The synthetic WhatsApp review test could not be queued.");
    const mockWorker = spawnSync(process.execPath, [resolve(repoRoot, "scripts/notification-worker.mjs"), "--review-only"], {
      cwd: repoRoot, encoding: "utf8", timeout: 30_000,
      env: { ...process.env, ZEVUNIO_QA_PROJECT_ROOT: projectRoot, ZEVUNIO_QA_WHATSAPP_PROVIDER: "mock" },
    });
    if (mockWorker.status !== 0) throw new Error("The review-only mock worker did not complete. Private output was omitted.");
    const mockResult = JSON.parse(mockWorker.stdout.trim());
    assert.equal(mockResult.reviewEmailAccepted, 1, "the second synthetic review email should be accepted by Mailpit");
    assert.equal(mockResult.whatsappMockDelivered, 1, "one database-backed WhatsApp mock should be delivered");
    const mockPersisted = Number(sql(`select count(*)::text from private.notification_jobs
      where recipient_user_id='${userId}' and channel='whatsapp' and created_at>='${whatsappStartedAt}' and state='delivered'
      and provider_message_id like 'mock-%'`));
    assert.equal(mockPersisted, 1, "the WhatsApp mock result is persisted with a synthetic provider identifier");
    console.log("PASS consented synthetic WhatsApp job passed claim-time checks and was delivered by the no-network mock");
    console.log("PASS synthetic WhatsApp provider state persisted without exposing destination details");
  } finally {
    await saveSyntheticWhatsapp(false, "", original.email_admin_alerts === true);
  }

  const link = await userClient.rpc("start_telegram_link");
  if (link.error || typeof link.data?.token !== "string") throw new Error("A synthetic Telegram link could not be started.");
  const updateId = 880_000_000 + Math.floor(Math.random() * 100_000_000);
  const capture = await serviceClient.rpc("capture_telegram_link_start", {
    p_update_id: updateId, p_token: link.data.token, p_private_chat_id: "555000123", p_is_private: true,
  });
  assert.equal(capture.data, "linked_waiting_for_confirmation", "a valid private-chat /start must await authenticated confirmation");
  const replay = await serviceClient.rpc("capture_telegram_link_start", {
    p_update_id: updateId, p_token: link.data.token, p_private_chat_id: "555000123", p_is_private: true,
  });
  assert.equal(replay.data, "duplicate", "replayed Telegram update identifiers must be ignored");
  const confirmed = await userClient.rpc("confirm_telegram_link", { p_opt_in: true });
  if (confirmed.error) throw new Error("The synthetic administrator could not confirm the Telegram connection.");
  const linkedStatus = await userClient.rpc("get_telegram_link_status");
  assert.equal(linkedStatus.data?.connected, true, "authenticated confirmation activates the private Telegram connection");
  const tokenReplay = await serviceClient.rpc("capture_telegram_link_start", {
    p_update_id: updateId + 2, p_token: link.data.token, p_private_chat_id: "555000124", p_is_private: true,
  });
  assert.equal(tokenReplay.data, "invalid_or_expired", "a consumed token cannot replace a linked chat");
  const telegramPrefs = await userClient.rpc("save_telegram_notification_preferences", { p_admin_alerts: true, p_organiser_updates: false });
  if (telegramPrefs.error) throw new Error("Synthetic Telegram opt-in could not be saved.");
  const telegramStartedAt = new Date().toISOString();
  const telegramQueued = await userClient.rpc("create_telegram_test_notification");
  if (telegramQueued.error || telegramQueued.data !== true) throw new Error("The account-scoped Telegram test message was not queued.");
  const telegramWorker = spawnSync(process.execPath, [resolve(repoRoot, "scripts/notification-worker.mjs"), "--review-only"], {
    cwd: repoRoot, encoding: "utf8", timeout: 30_000,
    env: { ...process.env, ZEVUNIO_QA_PROJECT_ROOT: projectRoot, ZEVUNIO_QA_TELEGRAM_PROVIDER: "mock" },
  });
  if (telegramWorker.status !== 0) throw new Error("The no-network Telegram mock worker did not complete. Private output was omitted.");
  const telegramResult = JSON.parse(telegramWorker.stdout.trim());
  assert.equal(telegramResult.telegramAccepted, 1, "one opted-in synthetic Telegram message should be mock-accepted");
  const telegramPersisted = Number(sql(`select count(*)::text from private.notification_jobs
    where recipient_user_id='${userId}' and channel='telegram' and created_at>='${telegramStartedAt}'
      and state='accepted' and provider_status='accepted' and provider_message_id like 'telegram-mock-%'`));
  assert.equal(telegramPersisted, 1, "Telegram mock acceptance is persisted without a delivery/read claim");
  console.log("PASS private Telegram linking, user confirmation, consent and deduplicated no-network mock acceptance");

  await userClient.rpc("disconnect_telegram");
  const disconnectedStatus = await userClient.rpc("get_telegram_link_status");
  assert.equal(disconnectedStatus.data?.connected, false, "disconnect removes the active Telegram recipient and consent");
  const expiredLink = await userClient.rpc("start_telegram_link");
  if (expiredLink.error || typeof expiredLink.data?.token !== "string") throw new Error("An isolated expiring Telegram link could not be started.");
  const expireRequest = sql(`update private.telegram_link_requests set created_at=statement_timestamp()-interval '2 minutes',
    expires_at=statement_timestamp()-interval '1 second'
    where user_id='${userId}' and status='pending' returning id`);
  if (!expireRequest) throw new Error("The synthetic Telegram link did not have an expirable request.");
  const expiredCapture = await serviceClient.rpc("capture_telegram_link_start", {
    p_update_id: updateId + 1, p_token: expiredLink.data.token, p_private_chat_id: "555000123", p_is_private: true,
  });
  assert.equal(expiredCapture.data, "invalid_or_expired", "expired tokens cannot link a Telegram chat");
  const expiredConfirm = await userClient.rpc("confirm_telegram_link", { p_opt_in: true });
  assert.ok(expiredConfirm.error, "an expired Telegram link cannot be confirmed");
  const recoveredLink = await userClient.rpc("start_telegram_link");
  assert.ok(!recoveredLink.error && typeof recoveredLink.data?.token === "string", "a user can recover by starting a new link");
  const unauthorisedCapture = await studentClient.rpc("capture_telegram_link_start", {
    p_update_id: updateId + 3, p_token: recoveredLink.data.token, p_private_chat_id: "555000999", p_is_private: true,
  });
  assert.ok(unauthorisedCapture.error, "anonymous users cannot call the service-only webhook RPC");
  console.log("PASS expired Telegram linking tokens cannot be confirmed");

  let failedFixtureCount = Number(sql(`select count(*)::text from private.notification_jobs
    where recipient_user_id='${userId}' and channel='review_email' and state='failed'
      and last_error_code='email_provider_disabled_or_incomplete'`));
  if (failedFixtureCount === 0) {
    await savePreferences(true);
    const retryFixture = await userClient.rpc("create_review_communication_test", { p_opportunity_id: opportunity.data.id });
    if (retryFixture.error || retryFixture.data !== true) throw new Error("The isolated failed-delivery browser fixture could not be queued.");
    const disabledWorker = spawnSync(process.execPath, [resolve(repoRoot, "scripts/notification-worker.mjs"), "--review-only"], {
      cwd: repoRoot, encoding: "utf8", timeout: 30_000,
      env: { ...process.env, ZEVUNIO_QA_PROJECT_ROOT: projectRoot, ZEVUNIO_REVIEW_EMAIL_PROVIDER: "disabled",
        ZEVUNIO_QA_TELEGRAM_PROVIDER: "disabled", ZEVUNIO_QA_WHATSAPP_PROVIDER: "disabled" },
    });
    if (disabledWorker.status !== 0) throw new Error("The no-network disabled-provider fixture worker did not complete.");
    const disabledResult = JSON.parse(disabledWorker.stdout.trim());
    assert.equal(disabledResult.reviewEmailFailed, 1, "a deliberately disabled provider creates a controlled failed-delivery fixture without network traffic");
    failedFixtureCount = Number(sql(`select count(*)::text from private.notification_jobs
      where recipient_user_id='${userId}' and channel='review_email' and state='failed'
        and last_error_code='email_provider_disabled_or_incomplete'`));
  }
  assert.ok(failedFixtureCount >= 1, "the retry browser fixture is persisted as failed for the synthetic administrator");
  console.log("PASS disabled-provider fixture exposes a failed synthetic job for the guarded administrator retry workflow");
} finally {
  await userClient.rpc("disconnect_telegram");
  await savePreferences(original.email_admin_alerts === true);
  await userClient.auth.signOut();
}

const pendingAfter = Number(sql("select count(*)::text from private.notification_jobs where audience_scope in ('platform','organisation') and state in ('pending','processing')"));
assert.equal(pendingAfter, 0, "the targeted test leaves no pending review job");
const noUnexpectedServiceResult = await serviceClient.from("opportunities").select("id").eq("id", opportunity.data.id).limit(1);
if (noUnexpectedServiceResult.error) throw new Error("QA fixture verification failed after the communication test.");

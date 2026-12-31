import { reportQaCheckpoint, reportQaFailure } from "./qa-diagnostics.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { QA_CONTAINER, QA_PORTS } from "./qa-isolated-env.mjs";
import { assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";
import { hasMailpitReceiptForExactRecipient } from "./lib/mailpit-message.mjs";

const projectRoot = process.env.ZEVUNIO_QA_PROJECT_ROOT;
if (!projectRoot) throw new Error("QA project environment is required.");
nextEnv.loadEnvConfig(projectRoot, true);
assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env: process.env });
const credentialsPath = resolve(projectRoot, ".local-test-credentials.json");
if ((statSync(credentialsPath).mode & 0o777) !== 0o600) throw new Error("Synthetic test credentials must remain owner-only.");
const credentials = JSON.parse(readFileSync(credentialsPath, "utf8"));
const studentCredentials = credentials.student_verified;
const email = studentCredentials?.email;
if (typeof email !== "string" || !email.endsWith("@example.invalid") || typeof studentCredentials?.password !== "string") {
  throw new Error("A synthetic verified test account is required.");
}
const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!apiUrl || !secretKey?.startsWith("sb_secret_") || !publishableKey?.startsWith("sb_publishable_")) {
  throw new Error("Isolated local service credentials are unavailable.");
}
const accountClient = createClient(apiUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
const client = createClient(apiUrl, secretKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
const container = process.env.ZEVUNIO_LOCAL_DB_CONTAINER;
if (container !== QA_CONTAINER) throw new Error("Refusing a non-QA database container.");
const sql = (statement) => execFileSync("docker", ["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-c", statement], { encoding: "utf8" }).trim();
// Resolve the account through the local synthetic sign-in fixture instead of
// enumerating Auth users. This keeps the worker test scoped to the one test
// account and avoids dependency on the local Auth admin list endpoint.
const signedIn = await accountClient.auth.signInWithPassword(studentCredentials);
if (signedIn.error || !signedIn.data.user?.id) throw new Error("Could not authenticate the isolated synthetic account.");
const userId = signedIn.data.user.id;
const opportunityId = "50000000-0000-4000-8000-000000000001";
const prefsResult = await client.from("notification_preferences").select("*").eq("user_id", userId).single();
const opportunityResult = await client.from("opportunities").select("registration_deadline,registration_opens_at,starts_at,ends_at,status,moderation_state")
  .eq("id", opportunityId).single();
if (prefsResult.error || opportunityResult.error || opportunityResult.data.status !== "published" || opportunityResult.data.moderation_state !== "normal") {
  throw new Error("Expected isolated synthetic opportunity fixture is unavailable.");
}
const originalPreferences = prefsResult.data;
const originalOpportunity = opportunityResult.data;
const priorSaved = await client.from("saved_opportunities").select("user_id").eq("user_id", userId).eq("opportunity_id", opportunityId).maybeSingle();
if (priorSaved.error) throw new Error("Could not inspect synthetic bookmark fixture.");
const runStartedAt = new Date().toISOString();

try {
  await client.from("saved_opportunities").delete().eq("user_id", userId).eq("opportunity_id", opportunityId);
  const now = Date.now();
  const deadline = new Date(now + 25 * 60 * 60 * 1000).toISOString();
  const startsAt = new Date(now + 49 * 60 * 60 * 1000).toISOString();
  sql(`update public.opportunities set registration_deadline='${deadline}',starts_at='${startsAt}',updated_at=statement_timestamp()
    where id='${opportunityId}' and title like '[SYNTHETIC DEMO]%';`);
  const updatePreferences = await client.from("notification_preferences").update({
    deadline_reminders_enabled: true, in_app_deadline_reminders: true, in_app_event_reminders: true,
    email_enabled: true, email_deadline_reminders: true, email_event_reminders: true,
    email_opportunity_alerts: false, email_digests: false, reminder_lead_hours: [24], digest_frequency: "off",
    quiet_hours_start: null, quiet_hours_end: null,
  }).eq("user_id", userId);
  if (updatePreferences.error) throw new Error("Could not opt the synthetic account into the local email test.");
  const save = await client.from("saved_opportunities").insert({ user_id: userId, opportunity_id: opportunityId });
  if (save.error) throw new Error("Could not create the isolated synthetic bookmark.");

  const scheduled = sql(`select channel||':'||kind||':'||count(*)::text from private.notification_jobs
    where recipient_user_id='${userId}' and opportunity_id='${opportunityId}' and state='pending'
    group by channel,kind order by channel,kind;`);
  assert.match(scheduled, /in_app:deadline_reminder:1/);
  assert.match(scheduled, /in_app:event_reminder:1/);
  assert.match(scheduled, /email:deadline_reminder:1/);
  assert.match(scheduled, /email:event_reminder:1/);
  reportQaCheckpoint("NOTIFY-001");

  sql(`update private.notification_jobs set scheduled_for=statement_timestamp()-interval '2 seconds'
    where recipient_user_id='${userId}' and opportunity_id='${opportunityId}' and kind='deadline_reminder' and state='pending';`);
  const inApp = await client.rpc("notification_worker_process_in_app", { p_limit: 100 });
  if (inApp.error) throw new Error(/^[0-9A-Z]{5}$/.test(inApp.error.code ?? "") ? `SQLSTATE ${inApp.error.code}` : "QA_DATABASE_ERROR");
  assert.ok(Number(inApp.data) >= 1, "at least one due in-app reminder should dispatch");
  const deliveredInApp = await client.from("notifications").select("id,dedupe_key").eq("user_id", userId)
    .eq("opportunity_id", opportunityId).eq("kind", "deadline_reminder").gte("created_at", runStartedAt);
  if (deliveredInApp.error) throw new Error("Could not verify persisted in-app delivery.");
  assert.equal(deliveredInApp.data.length, 1, "unique idempotency key prevents duplicate in-app reminders");
  const again = await client.rpc("notification_worker_process_in_app", { p_limit: 100 });
  if (again.error) throw new Error("Idempotent in-app re-run failed.");
  assert.equal(Number(again.data), 0, "restarting the in-app worker does not redeliver an already completed job");
  reportQaCheckpoint("NOTIFY-002");

  await client.from("notification_preferences").update({ in_app_opportunity_alerts: false }).eq("user_id", userId);
  const mutedJobId = sql(`insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for)
    values('${userId}','${opportunityId}','opportunity_alert','in_app','Synthetic muted alert','Synthetic QA only','/explore',
    'phase7-muted-alert-${runStartedAt.replace(/[^0-9]/g, "")}',statement_timestamp()-interval '2 seconds') returning id;`);
  assert.match(mutedJobId, /^[0-9a-f-]{36}$/i);
  const muted = await client.rpc("notification_worker_process_in_app", { p_limit: 100 });
  if (muted.error) throw new Error(/^[0-9A-Z]{5}$/.test(muted.error.code ?? "") ? `SQLSTATE ${muted.error.code}` : "QA_DATABASE_ERROR");
  assert.equal(Number(muted.data), 0, "a disabled opportunity-alert preference does not deliver an in-app item");
  assert.equal(sql(`select state from private.notification_jobs where id='${mutedJobId}';`), "cancelled");
  assert.equal(Number(sql(`select count(*)::text from public.notifications where user_id='${userId}' and dedupe_key like 'phase7-muted-alert-%';`)), 0);
  reportQaCheckpoint("NOTIFY-003");

  sql(`update private.notification_jobs set scheduled_for=statement_timestamp()-interval '2 seconds'
    where recipient_user_id='${userId}' and opportunity_id='${opportunityId}' and channel='email' and state='pending';`);
  let previouslySeenMailpitIds;
  try {
    const before = await fetch(`http://127.0.0.1:${QA_PORTS.mailpit}/api/v1/messages?limit=50`);
    if (!before.ok) throw new Error("Mailpit is unavailable.");
    const beforeData = await before.json();
    previouslySeenMailpitIds = new Set(Array.isArray(beforeData?.messages)
      ? beforeData.messages.map((message) => message?.ID).filter((id) => typeof id === "string" && id.trim() !== "")
      : []);
  } catch {
    reportQaFailure("NOTIFY-004-MAILPIT-API", "network_error");
    throw new Error("Could not establish the isolated Mailpit receipt baseline.");
  }
  const repoRoot = resolve(projectRoot, "../../..");
  const worker = spawnSync(process.execPath, [resolve(repoRoot, "scripts/notification-worker.mjs"), "--once"], {
    cwd: repoRoot, encoding: "utf8", env: { ...process.env, ZEVUNIO_QA_PROJECT_ROOT: projectRoot }, timeout: 30_000,
  });
  if (worker.error || worker.status !== 0) {
    reportQaFailure("NOTIFY-004-WORKER", worker.error?.code === "ETIMEDOUT" ? "timeout" : "subprocess_error");
    throw new Error("Isolated Mailpit notification worker did not complete successfully.");
  }
  let mailpit;
  try {
    mailpit = await fetch(`http://127.0.0.1:${QA_PORTS.mailpit}/api/v1/messages?limit=50`);
  } catch {
    reportQaFailure("NOTIFY-004-MAILPIT-API", "network_error");
    throw new Error("Could not read the isolated Mailpit message inbox.");
  }
  if (!mailpit.ok) {
    reportQaFailure("NOTIFY-004-MAILPIT-API", "assertion_mismatch");
    throw new Error(`QA_HTTP expected=2xx actual=${mailpit.status}`);
  }
  let mailData;
  try {
    mailData = await mailpit.json();
  } catch {
    reportQaFailure("NOTIFY-004-MAILPIT-RECEIPT", "assertion_mismatch");
    throw new Error("Mailpit returned an unreadable synthetic message response.");
  }
  if (!hasMailpitReceiptForExactRecipient(mailData, email, previouslySeenMailpitIds)) {
    reportQaFailure("NOTIFY-004-MAILPIT-RECEIPT", "assertion_mismatch");
    throw new Error("Mailpit did not capture a new message addressed to the opted-in synthetic account.");
  }
  let acceptedEmailCount;
  try {
    acceptedEmailCount = Number(sql(`select count(*)::text from private.notification_jobs where recipient_user_id='${userId}'
      and opportunity_id='${opportunityId}' and kind='deadline_reminder' and channel='email'
      and state='accepted' and provider_status='accepted' and nullif(btrim(provider_message_id),'') is not null
      and provider_accepted_at is not null and created_at >= '${runStartedAt}';`));
  } catch {
    reportQaFailure("NOTIFY-004-PERSISTED-STATE", "database_error");
    throw new Error("Could not verify the isolated accepted email provider state.");
  }
  if (acceptedEmailCount !== 1) {
    reportQaFailure("NOTIFY-004-PERSISTED-STATE", "assertion_mismatch");
    throw new Error("The worker must persist exactly one accepted provider result with an ID and acceptance timestamp.");
  }
  reportQaCheckpoint("NOTIFY-004");

  await client.from("saved_opportunities").delete().eq("user_id", userId).eq("opportunity_id", opportunityId);
  const pendingAfterUnsave = Number(sql(`select count(*)::text from private.notification_jobs where recipient_user_id='${userId}'
    and opportunity_id='${opportunityId}' and kind in('deadline_reminder','event_reminder') and state in('pending','processing');`));
  assert.equal(pendingAfterUnsave, 0, "unsaving cancels outstanding reminder jobs");
  reportQaCheckpoint("NOTIFY-005");
} finally {
  await client.from("saved_opportunities").delete().eq("user_id", userId).eq("opportunity_id", opportunityId);
  await client.from("notification_preferences").update({
    email_enabled: originalPreferences.email_enabled, email_deadline_reminders: originalPreferences.email_deadline_reminders,
    email_event_reminders: originalPreferences.email_event_reminders, email_opportunity_alerts: originalPreferences.email_opportunity_alerts,
    email_digests: originalPreferences.email_digests, digest_frequency: originalPreferences.digest_frequency,
    deadline_reminders_enabled: originalPreferences.deadline_reminders_enabled,
    in_app_deadline_reminders: originalPreferences.in_app_deadline_reminders,
    in_app_event_reminders: originalPreferences.in_app_event_reminders,
    in_app_opportunity_alerts: originalPreferences.in_app_opportunity_alerts,
    in_app_material_updates: originalPreferences.in_app_material_updates,
    reminder_lead_hours: originalPreferences.reminder_lead_hours,
    timezone: originalPreferences.timezone, quiet_hours_start: originalPreferences.quiet_hours_start,
    quiet_hours_end: originalPreferences.quiet_hours_end,
  }).eq("user_id", userId);
  sql(`update public.opportunities set registration_deadline=${originalOpportunity.registration_deadline ? `'${originalOpportunity.registration_deadline}'` : "null"},
    registration_opens_at=${originalOpportunity.registration_opens_at ? `'${originalOpportunity.registration_opens_at}'` : "null"},
    starts_at=${originalOpportunity.starts_at ? `'${originalOpportunity.starts_at}'` : "null"},
    ends_at=${originalOpportunity.ends_at ? `'${originalOpportunity.ends_at}'` : "null"},updated_at=statement_timestamp()
    where id='${opportunityId}' and title like '[SYNTHETIC DEMO]%';`);
  sql(`delete from private.notification_jobs where recipient_user_id='${userId}' and opportunity_id='${opportunityId}';`);
  await client.from("notifications").delete().eq("user_id", userId).eq("opportunity_id", opportunityId)
    .in("kind", ["deadline_reminder", "event_reminder"]).gte("created_at", runStartedAt);
  if (priorSaved.data) await client.from("saved_opportunities").insert({ user_id: userId, opportunity_id: opportunityId });
}

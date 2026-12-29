import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { QA_CONTAINER, QA_PROJECT_ID } from "./qa-isolated-env.mjs";
import { assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";

const projectRoot = process.env.ZEVUNIO_QA_PROJECT_ROOT;
if (!projectRoot) throw new Error("QA project environment is required.");
nextEnv.loadEnvConfig(projectRoot, true);
assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env: process.env });
const credentialPath = resolve(projectRoot, ".local-test-credentials.json");
if ((statSync(credentialPath).mode & 0o777) !== 0o600) throw new Error("Synthetic credentials must remain owner-only.");
const credentials = JSON.parse(readFileSync(credentialPath, "utf8"));
const student = credentials.student_verified;
if (!student?.email?.endsWith("@example.invalid") || typeof student.password !== "string") throw new Error("Synthetic verified student is unavailable.");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !publishable?.startsWith("sb_publishable_") || !secret?.startsWith("sb_secret_")) throw new Error("Isolated local keys are unavailable.");
const userClient = createClient(url, publishable, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
const service = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
const container = process.env.ZEVUNIO_LOCAL_DB_CONTAINER;
if (container !== QA_CONTAINER) throw new Error("Refusing a non-QA database container.");
const sql = (statement) => execFileSync("docker", ["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-c", statement], { encoding: "utf8" }).trim();
const literal = (value) => `'${String(value).replaceAll("'", "''")}'`;
const pctl = (numbers, quantile) => numbers[Math.max(0, Math.ceil(numbers.length * quantile) - 1)];
const summarize = (values) => {
  const ordered = [...values].sort((a, b) => a - b);
  return { samples: ordered.length, median_ms: Number(pctl(ordered, 0.5).toFixed(2)), p95_ms: Number(pctl(ordered, 0.95).toFixed(2)) };
};
async function timed(operation) {
  const started = performance.now();
  await operation();
  return performance.now() - started;
}
async function measure(name, operation, cleanup = async () => {}) {
  await operation();
  await cleanup();
  const values = [];
  for (let index = 0; index < 7; index += 1) {
    values.push(await timed(operation));
    await cleanup();
  }
  const summary = summarize(values);
  console.log(`${name}: n=${summary.samples}, median=${summary.median_ms}ms, p95=${summary.p95_ms}ms`);
  return summary;
}

const signedIn = await userClient.auth.signInWithPassword(student);
if (signedIn.error || !signedIn.data.user?.id) throw new Error("Could not authenticate the synthetic verified student.");
const userId = signedIn.data.user.id;
const runId = `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
const prefix = `phase7-perf:${runId}`;
const preferencesResult = await service.from("notification_preferences").select("*").eq("user_id", userId).single();
let discoveryResult = await service.from("student_discovery_preferences").select("*").eq("user_id", userId).maybeSingle();
if (preferencesResult.error) throw new Error(`Synthetic notification preferences are unavailable (${preferencesResult.error.code ?? "query_error"}).`);
if (discoveryResult.error) throw new Error(`Synthetic discovery preferences are unavailable (${discoveryResult.error.code ?? "query_error"}).`);
const discoveryWasPresent = Boolean(discoveryResult.data);
const originalPreferences = preferencesResult.data;
const originalDiscovery = discoveryResult.data;
const discovered = await userClient.from("discoverable_opportunities").select("id,title,registration_deadline,starts_at")
  .order("registration_deadline", { ascending: true }).limit(100);
if (discovered.error) throw new Error("Could not select currently eligible synthetic opportunities.");
const now = Date.now();
let opportunity = null;
for (const item of discovered.data ?? []) {
  if (item.title?.startsWith("[SYNTHETIC DEMO]") && new Date(item.registration_deadline).getTime() > now + 25 * 60 * 60 * 1000) {
    const bookmark = await service.from("saved_opportunities").select("user_id").eq("user_id", userId).eq("opportunity_id", item.id).maybeSingle();
    const jobCount = Number(sql(`select count(*)::text from private.notification_jobs where recipient_user_id=${literal(userId)} and opportunity_id=${literal(item.id)};`));
    if (!bookmark.error && !bookmark.data && jobCount === 0) { opportunity = item; break; }
  }
}
if (!opportunity) throw new Error("No unused, future synthetic opportunity is available for isolated notification benchmarks.");
if (!discoveryWasPresent) {
  discoveryResult = await service.from("student_discovery_preferences").insert({ user_id: userId, explore_everything: false, all_opportunity_types: true }).select("*").single();
  if (discoveryResult.error || !discoveryResult.data) throw new Error(`Could not create an isolated synthetic discovery preference row (${discoveryResult.error?.code ?? "insert_error"}).`);
}

const startAt = new Date().toISOString();
const timing = {};
const inboxPattern = `${prefix}:inbox:%`;
const cleanupInbox = async () => {
  const { error } = await service.from("notifications").delete().eq("user_id", userId).like("dedupe_key", `${prefix}:inbox:%`);
  if (error) throw new Error("Could not clean synthetic benchmark inbox rows.");
};
const resetUnread = () => sql(`update public.notifications set read_at=null where user_id=${literal(userId)} and dedupe_key like ${literal(inboxPattern)};`);
const markAll = async () => {
  const { error } = await userClient.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId)
    .like("dedupe_key", `${prefix}:inbox:%`).is("read_at", null);
  if (error) throw new Error("Synthetic mark-all-read update failed.");
};
const deleteJob = (dedupeKey) => sql(`delete from private.notification_jobs where recipient_user_id=${literal(userId)} and dedupe_key=${literal(dedupeKey)};`);
const deleteAlertArtifacts = (eventKey) => {
  sql(`delete from public.notifications where user_id=${literal(userId)} and dedupe_key like ${literal(`opportunity-alert:${eventKey}:%`)};`);
  sql(`delete from private.notification_jobs where recipient_user_id=${literal(userId)} and dedupe_key like ${literal(`opportunity-alert-email:${eventKey}:%`)};`);
  sql(`delete from private.notification_alert_events where event_key=${literal(eventKey)};`);
};

try {
  const insertInbox = sql(`insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path)
    select ${literal(userId)},'system','Synthetic performance notice','Synthetic-only QA benchmark row',${literal(`${prefix}:inbox:`)}||n::text,'/notifications'
    from generate_series(1,120) n returning id;`);
  assert.equal(insertInbox.split(/\r?\n/).filter(Boolean).length, 120, "expected 120 isolated synthetic inbox rows");
  timing.inbox_list = await measure("notification_inbox_list_20", async () => {
    const { data, error } = await userClient.from("notifications").select("id,kind,title,body,created_at,read_at,target_path")
      .eq("user_id", userId).is("archived_at", null).like("dedupe_key", `${prefix}:inbox:%`)
      .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(20);
    if (error || data?.length !== 20) throw new Error("Inbox benchmark query returned unexpected rows.");
  });
  timing.unread_count = await measure("notification_unread_count", async () => {
    const { count, error } = await userClient.from("notifications").select("id", { count: "exact", head: true })
      .eq("user_id", userId).is("read_at", null).is("archived_at", null).like("dedupe_key", `${prefix}:inbox:%`);
    if (error || count !== 120) throw new Error("Unread benchmark count returned an unexpected result.");
  });
  timing.mark_all_read = await measure("notification_mark_all_read_120", async () => { await markAll(); }, resetUnread);
  await cleanupInbox();

  const changedPrefs = await service.from("notification_preferences").update({
    deadline_reminders_enabled: true, in_app_deadline_reminders: true, in_app_event_reminders: true,
    in_app_opportunity_alerts: true, email_enabled: true, email_deadline_reminders: false,
    email_event_reminders: false, email_opportunity_alerts: false, email_digests: true,
    digest_frequency: "daily", reminder_lead_hours: [24], quiet_hours_start: null, quiet_hours_end: null,
  }).eq("user_id", userId);
  if (changedPrefs.error) throw new Error("Could not configure the isolated synthetic benchmark preferences.");
  const changedDiscovery = await service.from("student_discovery_preferences").update({ explore_everything: true }).eq("user_id", userId);
  if (changedDiscovery.error) throw new Error("Could not configure synthetic Explore Everything benchmark signal.");

  timing.reminder_enqueue = await measure("saved_opportunity_reminder_enqueue", async () => {
    const { error } = await userClient.from("saved_opportunities").insert({ user_id: userId, opportunity_id: opportunity.id });
    if (error) throw new Error("Synthetic bookmark trigger failed to enqueue reminders.");
  }, async () => {
    const { error } = await service.from("saved_opportunities").delete().eq("user_id", userId).eq("opportunity_id", opportunity.id);
    if (error) throw new Error("Could not remove synthetic benchmark bookmark.");
    sql(`delete from private.notification_jobs where recipient_user_id=${literal(userId)} and opportunity_id=${literal(opportunity.id)};`);
  });

  timing.in_app_dispatch = await measure("in_app_job_processing", async () => {
    const key = `${prefix}:inapp:${Math.random().toString(16).slice(2)}`;
    sql(`insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for)
      values(${literal(userId)},${literal(opportunity.id)},'opportunity_alert','in_app','Synthetic alert','Synthetic QA only','/explore',${literal(key)},statement_timestamp()-interval '2 seconds');`);
    const { data, error } = await service.rpc("notification_worker_process_in_app", { p_limit: 100 });
    if (error || Number(data) < 1) throw new Error("In-app worker did not dispatch the synthetic due job.");
    sql(`delete from public.notifications where user_id=${literal(userId)} and dedupe_key=${literal(key)};`);
    deleteJob(key);
  });

  timing.email_claim_digest_compose = await measure("email_claim_and_digest_composition", async () => {
    const key = `${prefix}:digest-claim:${Math.random().toString(16).slice(2)}`;
    const jobId = sql(`insert into private.notification_jobs(recipient_user_id,opportunity_id,kind,channel,title,body,target_path,dedupe_key,scheduled_for)
      values(${literal(userId)},${literal(opportunity.id)},'opportunity_digest','email','Synthetic digest','Synthetic QA only','/explore',${literal(key)},statement_timestamp()-interval '2 seconds') returning id;`);
    const { data, error } = await service.rpc("notification_worker_claim_email", { p_limit: 25 });
    const claimed = (data ?? []).find((job) => job.job_id === jobId);
    if (error || !claimed || !claimed.body?.includes("registration closes")) {
      const safeShape = (data ?? []).map((job) => ({ kind: job.kind, title: job.title, job_match: job.job_id === jobId, body_length: job.body?.length ?? 0 }));
      throw new Error(`Digest claim/composition failed (code=${error?.code ?? "none"}; target=${sql(`select state from private.notification_jobs where id=${literal(jobId)};`)}; returned=${JSON.stringify(safeShape)}).`);
    }
    const finished = await service.rpc("notification_worker_finish_email", {
      p_job_id: claimed.job_id, p_claim_token: claimed.claim_token, p_success: false, p_error_code: "qa_benchmark_cleanup",
    });
    if (finished.error) throw new Error("Could not release the synthetic digest claim for cleanup.");
    deleteJob(key);
  });

  timing.alert_fanout = await measure("personalized_alert_fanout_one_event", async () => {
    const eventKey = `${prefix}:alert:${Math.random().toString(16).slice(2)}`;
    const eventId = sql(`insert into private.notification_alert_events(opportunity_id,event_key) values(${literal(opportunity.id)},${literal(eventKey)}) returning id;`);
    assert.match(eventId, /^[0-9a-f-]{36}$/i);
    const output = sql(`begin; select set_config('request.jwt.claim.role','service_role',true);
      select private.process_notification_alert_batch(${literal(eventId)}::uuid,100); commit;`);
    const processed = Number(output.split(/\r?\n/).at(-1));
    if (!Number.isFinite(processed) || processed < 1) throw new Error("Personalized fan-out did not match the eligible synthetic student.");
    deleteAlertArtifacts(eventKey);
  });

  const eligibleTz = sql(`select coalesce((select tz from unnest(array['Asia/Kolkata','UTC','Asia/Dubai','Europe/London','America/New_York','America/Los_Angeles']) tz
    where extract(hour from statement_timestamp() at time zone tz)=8 limit 1),'');`);
  let digestScheduleMode = "off-window scan; no digest queued";
  if (eligibleTz) {
    const setTz = await service.from("notification_preferences").update({ timezone: eligibleTz, digest_frequency: "daily", email_enabled: true, email_digests: true }).eq("user_id", userId);
    if (setTz.error) throw new Error("Could not configure the synthetic local digest window.");
    timing.digest_scheduler = await measure("digest_scheduler_daily_window", async () => {
      await service.from("notification_preferences").update({ digest_last_checked_on: null }).eq("user_id", userId);
      const { data, error } = await service.rpc("notification_worker_queue_digests", { p_limit: 100 });
      if (error || Number(data) < 0) throw new Error("Digest scheduler scan failed.");
      digestScheduleMode = Number(data) > 0 ? "eligible daily digest queued" : "daily window scanned; no matching candidate";
      sql(`delete from private.notification_jobs where recipient_user_id=${literal(userId)} and kind='opportunity_digest' and created_at>=${literal(startAt)}::timestamptz;`);
    });
  } else {
    const samples = [];
    for (let index = 0; index < 7; index += 1) samples.push(await timed(async () => {
      const { error } = await service.rpc("notification_worker_queue_digests", { p_limit: 100 });
      if (error) throw new Error("Off-window digest scheduler scan failed.");
    }));
    timing.digest_scheduler = summarize(samples);
    console.log(`digest_scheduler_off_window: n=${timing.digest_scheduler.samples}, median=${timing.digest_scheduler.median_ms}ms, p95=${timing.digest_scheduler.p95_ms}ms`);
  }
  console.log(`digest_scheduler_mode: ${digestScheduleMode}`);
} finally {
  await cleanupInbox();
  await service.from("saved_opportunities").delete().eq("user_id", userId).eq("opportunity_id", opportunity.id);
  sql(`delete from private.notification_jobs where recipient_user_id=${literal(userId)} and (dedupe_key like ${literal(`${prefix}%`)} or (kind='opportunity_digest' and created_at>=${literal(startAt)}::timestamptz));`);
  sql(`delete from public.notifications where user_id=${literal(userId)} and dedupe_key like ${literal(`${prefix}%`)};`);
  sql(`delete from private.notification_alert_events where event_key like ${literal(`${prefix}%`)};`);
  await service.from("notification_preferences").update({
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
    quiet_hours_end: originalPreferences.quiet_hours_end, digest_last_checked_on: originalPreferences.digest_last_checked_on,
  }).eq("user_id", userId);
  if (discoveryWasPresent) await service.from("student_discovery_preferences").update({ explore_everything: originalDiscovery.explore_everything }).eq("user_id", userId);
  else await service.from("student_discovery_preferences").delete().eq("user_id", userId);
}

assert.equal(Object.keys(timing).length, 8, "all notification operation measurements should be recorded");
const reportPath = resolve(projectRoot, "notification-performance.json");
mkdirSync(projectRoot, { recursive: true });
writeFileSync(reportPath, `${JSON.stringify({ generated_at: new Date().toISOString(), project: QA_PROJECT_ID, rows_per_inbox_sample: 120,
  measured_samples_each: 7, opportunity_id_is_synthetic: true, measurements: timing }, null, 2)}\n`, { mode: 0o600 });
chmodSync(reportPath, 0o600);
console.log(`Saved synthetic notification performance results to ignored QA path: ${reportPath}`);

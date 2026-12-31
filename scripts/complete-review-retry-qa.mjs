import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { QA_CONTAINER } from "./qa-isolated-env.mjs";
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
  throw new Error("A synthetic administrator account is required.");
}

const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const container = process.env.ZEVUNIO_LOCAL_DB_CONTAINER;
if (!apiUrl || !publishableKey?.startsWith("sb_publishable_") || container !== QA_CONTAINER) {
  throw new Error("The isolated QA target is incomplete.");
}
const client = createClient(apiUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
const sql = (statement) => execFileSync("docker", ["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-c", statement], { encoding: "utf8" }).trim();
const signedIn = await client.auth.signInWithPassword(administrator);
if (signedIn.error || !signedIn.data.user?.id || !/^[0-9a-f-]{36}$/i.test(signedIn.data.user.id)) throw new Error("Synthetic administrator sign-in failed.");
const userId = signedIn.data.user.id;
const queuedForAdmin = Number(sql(`select count(*)::text from private.notification_jobs where recipient_user_id='${userId}' and audience_scope='platform' and channel='review_email' and state='pending'`));
const otherPending = Number(sql(`select count(*)::text from private.notification_jobs where audience_scope in ('platform','organisation') and state in ('pending','processing')`));
if (queuedForAdmin !== 1 || otherPending !== 1) throw new Error("Expected exactly the one synthetic administrator retry job and no unrelated pending review deliveries.");
const retryJobId = sql(`select id::text from private.notification_jobs where recipient_user_id='${userId}' and audience_scope='platform' and channel='review_email' and state='pending' order by updated_at desc limit 1`);
if (!/^[0-9a-f-]{36}$/i.test(retryJobId)) throw new Error("The synthetic retry job identifier is invalid.");
const settings = await client.rpc("get_review_communication_preferences");
if (settings.error) throw new Error("Synthetic administrator preferences could not be read.");
const original = settings.data ?? {};
const save = async (emailAdminAlerts) => {
  const { error } = await client.rpc("save_review_communication_preferences", {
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
  if (error) throw new Error("Synthetic administrator preferences could not be updated.");
};

try {
  await save(true);
  const worker = spawnSync(process.execPath, [resolve(QA_REPOSITORY_ROOT, "scripts/notification-worker.mjs"), "--review-only"], {
    cwd: QA_REPOSITORY_ROOT, encoding: "utf8", timeout: 30_000,
    env: { ...process.env, ZEVUNIO_QA_PROJECT_ROOT: projectRoot, ZEVUNIO_QA_WHATSAPP_PROVIDER: "disabled" },
  });
  if (worker.status !== 0) throw new Error("The synthetic retry delivery worker did not complete. Private output was omitted.");
  const result = JSON.parse(worker.stdout.trim());
  assert.equal(result.reviewEmailDelivered, 1, "the retried synthetic email should reach local Mailpit");
  assert.equal(Number(sql(`select count(*)::text from private.notification_jobs where id='${retryJobId}' and state='delivered' and provider_message_id='mailpit-${retryJobId}'`)), 1);
  console.log("PASS administrator retry completed through the review-only worker and local Mailpit");
} finally {
  await save(original.email_admin_alerts === true);
  await client.auth.signOut();
}

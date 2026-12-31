import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { QA_CONTAINER } from "./qa-isolated-env.mjs";
import { assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";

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
const secretKey = process.env.SUPABASE_SECRET_KEY;
const container = process.env.ZEVUNIO_LOCAL_DB_CONTAINER;
if (!apiUrl || !publishableKey?.startsWith("sb_publishable_") || !secretKey?.startsWith("sb_secret_")
  || container !== QA_CONTAINER) throw new Error("The isolated QA target is incomplete.");

const userClient = createClient(apiUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
const serviceClient = createClient(apiUrl, secretKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
const sql = (statement) => execFileSync("docker", ["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-c", statement], { encoding: "utf8" }).trim();
const pending = Number(sql("select count(*)::text from private.notification_jobs where audience_scope in ('platform','organisation') and state in ('pending','processing')"));
if (pending !== 0) throw new Error("Existing review delivery jobs are pending. Refusing to claim unrelated QA work.");

const signedIn = await userClient.auth.signInWithPassword(administrator);
if (signedIn.error || !signedIn.data.user?.id) throw new Error("Synthetic administrator sign-in failed.");
const userId = signedIn.data.user.id;
const settings = await userClient.rpc("get_review_communication_preferences");
if (settings.error) throw new Error("Synthetic administrator preferences could not be read.");
const original = settings.data ?? {};
if (original.whatsapp_masked || original.whatsapp_verified || original.whatsapp_consented) {
  throw new Error("The synthetic administrator has an existing WhatsApp destination. Refusing to change it.");
}
const save = async (emailAdminAlerts) => {
  const { error } = await userClient.rpc("save_review_communication_preferences", {
    p_email_admin_alerts: emailAdminAlerts,
    p_email_organiser_updates: original.email_organiser_updates === true,
    p_whatsapp_admin_alerts: false,
    p_whatsapp_organiser_updates: false,
    p_whatsapp_e164: null,
    p_whatsapp_consent: false,
    p_receive_resubmissions: original.receive_resubmissions !== false,
    p_receive_revisions: original.receive_revisions !== false,
    p_receive_cancellations: original.receive_cancellations !== false,
    p_daily_pending_summary: original.daily_pending_summary === true,
  });
  if (error) throw new Error("Synthetic administrator preferences could not be updated.");
};

try {
  await save(true);
  const opportunity = await userClient.from("opportunities").select("id").not("organisation_id", "is", null)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (opportunity.error || !opportunity.data) throw new Error("A synthetic organisation opportunity is required.");
  const created = await userClient.rpc("create_review_communication_test", { p_opportunity_id: opportunity.data.id });
  if (created.error || created.data !== true) throw new Error("The synthetic review communication could not be queued.");

  const claimed = await serviceClient.rpc("notification_worker_claim_review_communications", { p_channel: "review_email", p_limit: 1 });
  if (claimed.error || claimed.data?.length !== 1 || claimed.data[0].recipient_user_id !== userId) {
    throw new Error("The isolated worker could not claim exactly the synthetic administrator email fixture.");
  }
  const job = claimed.data[0];
  const failed = await serviceClient.rpc("notification_worker_finish_review_communication", {
    p_job_id: job.job_id,
    p_claim_token: job.claim_token,
    p_result: "permanent_failure",
    p_provider_message_id: null,
    p_error_code: "qa_retry_fixture_failure",
  });
  assert.equal(failed.error, null, "the service-only transition should create a synthetic failed fixture");
  assert.equal(failed.data, "failed");
  console.log("PASS prepared one synthetic failed review-email job without contacting an email provider");
} finally {
  await save(original.email_admin_alerts === true);
  await userClient.auth.signOut();
}

const pendingAfter = Number(sql("select count(*)::text from private.notification_jobs where audience_scope in ('platform','organisation') and state in ('pending','processing')"));
if (pendingAfter !== 0) throw new Error("The retry fixture unexpectedly left pending review jobs.");

import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import type { APIRequestContext } from "@playwright/test";
import type { Database } from "@/types/database.types";

const mailpitUrl = process.env.ZEVUNIO_LOCAL_MAILPIT_URL ?? "http://127.0.0.1:54324";
const qaProfiles = {
  phase41: { projectId: "ZevunioPhase41QA", markerVersion: 1, rootName: "phase-4.1-isolated", databasePort: 56322, apiPort: 56321, appPort: 3300, loopbackOnly: false },
  phase81: { projectId: "ZevunioPhase81QA", markerVersion: 2, rootName: "phase-8.1-isolated", databasePort: 57322, apiPort: 57321, appPort: 3400, loopbackOnly: true, networkName: "zevunio_phase81_qa_loopback", excludedServices: ["imgproxy", "postgres-meta", "studio", "edge-runtime", "logflare", "vector", "supavisor"] },
  phase9e1: { projectId: "ZevunioPhase9E1QA", markerVersion: 1, rootName: "phase-9e1-isolated", databasePort: 58322, apiPort: 58321, appPort: 3500, loopbackOnly: true, networkName: "zevunio_phase9e1_qa_loopback", excludedServices: ["imgproxy", "postgres-meta", "studio", "edge-runtime", "logflare", "vector", "supavisor"] },
} as const;
type QaProfileName = keyof typeof qaProfiles;
type QaPortName = "apiPort" | "databasePort" | "appPort";

function getQaProfile() {
  const profileName = process.env.ZEVUNIO_QA_PROFILE ?? "phase41";
  if (!(profileName in qaProfiles)) throw new Error("Browser tests refuse an unallowlisted isolated QA profile.");
  return qaProfiles[profileName as QaProfileName];
}

export function getQaPort(name: QaPortName) {
  if (process.env.ZEVUNIO_QA_MODE !== "1") return name === "apiPort" ? 54321 : name === "databasePort" ? 54322 : 3000;
  return getQaProfile()[name];
}

export function getQaDatabaseContainer() {
  return `supabase_db_${getQaProfile().projectId}`;
}

export function getQaProjectId() {
  return getQaProfile().projectId;
}

export function getQaAppOrigin() {
  return `http://127.0.0.1:${getQaPort("appPort")}`;
}

type LocalTestCredential = { email: string; password: string };
type LocalTestCredentialLabel = "student_verified" | "student_other_verified" | "student_unverified" | "student_rejected" | "student_expired" | "student_revoked" | "organiser_verified" | "organiser_unverified" | "moderator" | "content_moderator" | "administrator";

export function getLocalTestCredential(label: LocalTestCredentialLabel): LocalTestCredential {
  assertQaMarkerWhenEnabled();
  const credentialsPath = resolve(getQaProjectRoot(), ".local-test-credentials.json");
  if ((statSync(credentialsPath).mode & 0o777) !== 0o600) throw new Error("Local role-test credentials must have owner-only file permissions.");
  const credentials = JSON.parse(readFileSync(credentialsPath, "utf8")) as Record<string, Partial<LocalTestCredential>>;
  const credential = credentials[label];
  if (typeof credential?.email !== "string" || typeof credential.password !== "string") {
    throw new Error("The local synthetic reviewer account is unavailable.");
  }
  return { email: credential.email, password: credential.password };
}

function getLocalSupabaseUrl() {
  assertQaMarkerWhenEnabled();
  const configured = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configured) throw new Error("Local Supabase URL is missing from the test environment.");

  const url = new URL(configured);
  const expectedPort = String(getQaPort("apiPort"));
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname) || url.port !== expectedPort) {
    throw new Error("Browser tests refuse to use a non-local Supabase project.");
  }

  return configured;
}

function assertQaMarkerWhenEnabled() {
  const profile = getQaProfile();
  const root = getQaProjectRoot();
  const expectedMarker = resolve(root, "..", ".zevunio-disposable.json");
  if (process.env.ZEVUNIO_QA_PROJECT_ROOT !== root || process.env.ZEVUNIO_QA_PROJECT_ID !== profile.projectId
    || process.env.ZEVUNIO_QA_MARKER_PATH !== expectedMarker || !existsSync(expectedMarker)) {
    throw new Error("Browser tests refuse to run without the independent isolated QA marker.");
  }
  const marker = JSON.parse(readFileSync(expectedMarker, "utf8")) as { disposable?: boolean; markerVersion?: number; profile?: string; projectId?: string; markerId?: string; databaseContainer?: string; networkName?: string | null; networkId?: string | null; excludedServices?: string[]; ports?: { api?: number; database?: number; app?: number } };
  if (marker.disposable !== true || marker.markerVersion !== profile.markerVersion || (marker.profile ?? "phase41") !== (process.env.ZEVUNIO_QA_PROFILE ?? "phase41") || marker.projectId !== profile.projectId
    || marker.markerId !== process.env.ZEVUNIO_QA_MARKER_ID
    || marker.databaseContainer !== `supabase_db_${profile.projectId}`
    || marker.ports?.api !== profile.apiPort || marker.ports?.database !== profile.databasePort || marker.ports?.app !== profile.appPort) {
    throw new Error("The isolated browser test marker failed validation.");
  }
  if (profile.loopbackOnly) {
    if (marker.networkName !== profile.networkName || !marker.networkId
      || JSON.stringify(marker.excludedServices) !== JSON.stringify(profile.excludedServices)) {
      throw new Error("The Phase 8.1 browser test marker is missing its network identity or service policy.");
    }
    const network = execFileSync("docker", ["network", "inspect", profile.networkName, "--format",
      '{{.Id}}|{{index .Options "com.docker.network.bridge.host_binding_ipv4"}}|{{index .Labels "com.zevunio.qa.profile"}}|{{index .Labels "com.zevunio.qa.marker-id"}}'],
    { encoding: "utf8" }).trim().split("|");
    if (network[0] !== marker.networkId || network[1] !== "127.0.0.1" || network[2] !== (process.env.ZEVUNIO_QA_PROFILE ?? "phase41") || network[3] !== marker.markerId) {
      throw new Error("The browser test network is not the marked loopback-only network.");
    }
    const containers = execFileSync("docker", ["ps", "--filter", `label=com.docker.compose.project=${profile.projectId}`, "--format", "{{.Names}}"],
      { encoding: "utf8" }).trim().split(/\r?\n/).filter(Boolean);
    if (!containers.includes(`supabase_db_${profile.projectId}`) || !containers.includes(`supabase_kong_${profile.projectId}`)) {
      throw new Error("The Phase 8.1 browser test database/API containers are not running.");
    }
    for (const name of containers) {
      const published = execFileSync("docker", ["port", name], { encoding: "utf8" }).trim();
      if (published && published.split(/\r?\n/).some((line) => !/->\s*127\.0\.0\.1:\d+$/.test(line))) {
        throw new Error("The Phase 8.1 browser test refuses a service published beyond IPv4 loopback.");
      }
    }
  }
}

function getQaProjectRoot() {
  if (process.env.ZEVUNIO_QA_MODE !== "1") return resolve(process.cwd());
  const configuredRoot = process.env.ZEVUNIO_QA_PROJECT_ROOT;
  if (!configuredRoot) throw new Error("Browser tests refuse to run without an isolated QA project root.");
  const root = resolve(configuredRoot);
  const profile = getQaProfile();
  const external = process.env.ZEVUNIO_QA_EXTERNAL_ROOT === "1";
  if (external) {
    const expectedSuffix = `${sep}.qa${sep}${profile.rootName}${sep}project`;
    if (!root.endsWith(expectedSuffix) || !existsSync(root) || realpathSync(root) !== root) {
      throw new Error("Browser tests refuse an unchecked or symlinked external QA root.");
    }
  } else if (root !== resolve(process.cwd())) {
    throw new Error("Browser tests refuse a QA project outside the current checkout without explicit external-root authorization.");
  }
  return root;
}

function createLocalAdminClient() {
  const url = getLocalSupabaseUrl();
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) throw new Error("The local Supabase secret key is required for test cleanup only.");

  return createClient<Database>(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

function getSyntheticUserId(email: string, required = true) {
  if (!/^zevunio-\d+-\d+@example\.invalid$/.test(email)
    && !/^zevunio\.local\.(student|student-other|student-pending|student-rejected|student-expired|student-revoked|organiser|organiser-pending|moderator|content-moderator|admin)@example\.invalid$/.test(email)) {
    throw new Error("Database-backed test helpers accept synthetic example.invalid addresses only.");
  }

  const query = `select id from auth.users where email = '${email}' limit 1`;
  const container = process.env.ZEVUNIO_LOCAL_DB_CONTAINER;
  if (container !== getQaDatabaseContainer()) throw new Error("Synthetic browser tests refuse a database without the isolated QA container marker.");
  const userId = execFileSync("docker", [
    "exec", container, "psql", "-U", "postgres", "-d", "postgres", "-Atq",
    "-c", query,
  ], { encoding: "utf8" }).trim();

  if (!userId && !required) return null;
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    throw new Error("Could not find the synthetic local test account.");
  }

  return userId;
}

export function getSyntheticUserIdForTest(email: string) {
  return getSyntheticUserId(email);
}

export function getSyntheticOrganisationIdForTest(email: string) {
  const userId = getSyntheticUserId(email);
  const query = `select o.id from public.organisations o join public.organisation_members m on m.organisation_id=o.id where m.user_id='${userId}' and m.permission in ('owner','admin') order by o.name limit 1`;
  const container = process.env.ZEVUNIO_LOCAL_DB_CONTAINER;
  if (container !== getQaDatabaseContainer()) throw new Error("Synthetic browser tests refuse a database without the isolated QA container marker.");
  const organisationId = execFileSync("docker", [
    "exec", container, "psql", "-U", "postgres", "-d", "postgres", "-Atq",
    "-c", query,
  ], { encoding: "utf8" }).trim();

  if (!/^[0-9a-f-]{36}$/i.test(organisationId)) {
    throw new Error("Could not find an authorised synthetic organisation membership.");
  }
  return organisationId;
}

export function getSyntheticOrganisationDocumentPathForTest(organisationId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(organisationId)) throw new Error("A synthetic organisation identifier is required.");
  const container = process.env.ZEVUNIO_LOCAL_DB_CONTAINER;
  if (container !== getQaDatabaseContainer()) throw new Error("Synthetic browser tests refuse a database without the isolated QA container marker.");
  const query = `select document_path from public.organiser_verifications where organisation_id='${organisationId}' limit 1`;
  const documentPath = execFileSync("docker", [
    "exec", container, "psql", "-U", "postgres", "-d", "postgres", "-Atq",
    "-c", query,
  ], { encoding: "utf8" }).trim();
  return documentPath || null;
}

export async function waitForAuthLink(
  request: APIRequestContext,
  email: string,
  expectedType: "signup" | "recovery",
  receivedAfter = 0,
) {
  const deadline = Date.now() + 20_000;

  while (Date.now() < deadline) {
    const listResponse = await request.get(`${mailpitUrl}/api/v1/messages?limit=50`);
    if (!listResponse.ok()) throw new Error("Local Mailpit did not return its message list.");

    const list = await listResponse.json() as {
      messages?: Array<{ ID?: string; To?: unknown; Created?: string }>;
    };
    const matchingMessages = (list.messages ?? [])
      .filter((message) =>
        JSON.stringify(message.To ?? "").toLowerCase().includes(email.toLowerCase())
        && (message.Created ? Date.parse(message.Created) >= receivedAfter : true),
      )
      .sort((first, second) => Date.parse(second.Created ?? "") - Date.parse(first.Created ?? ""));

    for (const message of matchingMessages) {
      if (!message.ID) continue;

      const detailResponse = await request.get(`${mailpitUrl}/api/v1/message/${encodeURIComponent(message.ID)}`);
      if (!detailResponse.ok()) continue;

      const detail = await detailResponse.json() as { HTML?: string; Text?: string };
      const content = `${detail.HTML ?? ""}\n${detail.Text ?? ""}`;
      const links = content.match(/https?:\/\/[^\s"'<>]+/g) ?? [];
      const authLink = links
        .map((link) => link.replaceAll("&amp;", "&").replace(/[),.]$/, ""))
        .find((link) => link.includes("/auth/v1/verify"));

      if (authLink && new URL(authLink).searchParams.get("type") === expectedType) {
        return authLink;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  throw new Error(`No local ${expectedType} email arrived in Mailpit before the timeout.`);
}

export async function deleteSyntheticAccount(email: string) {
  const userId = getSyntheticUserId(email, false);
  if (!userId) return;
  const supabase = createLocalAdminClient();
  const { data: profilePhoto, error: profilePhotoError } = await supabase.from("profiles").select("avatar_path").eq("user_id", userId).maybeSingle();
  if (profilePhotoError) throw new Error("Could not inspect the synthetic profile photo fixture.");
  if (profilePhoto?.avatar_path) {
    const { error } = await supabase.storage.from("student-profile-photos").remove([profilePhoto.avatar_path]);
    if (error) throw new Error("Could not clean up the synthetic profile photo.");
  }
  const { data: studentVerification, error: studentVerificationError } = await supabase.from("student_verifications")
    .select("document_path").eq("user_id", userId).maybeSingle();
  if (studentVerificationError) throw new Error("Could not inspect the synthetic student verification fixture.");
  if (studentVerification?.document_path) {
    const { error } = await supabase.storage.from("student-verification").remove([studentVerification.document_path]);
    if (error) throw new Error("Could not clean up the synthetic student evidence image.");
  }
  const { data: memberships, error: membershipsError } = await supabase.from("organisation_members")
    .select("organisation_id").eq("user_id", userId);
  if (membershipsError) throw new Error("Could not inspect synthetic organisation memberships.");
  const organisationIds = (memberships ?? []).map(({ organisation_id }) => organisation_id);
  if (organisationIds.length) {
    const { data: verifications, error: organisationVerificationError } = await supabase.from("organiser_verifications")
      .select("document_path, organisation_id").in("organisation_id", organisationIds);
    if (organisationVerificationError) throw new Error("Could not inspect synthetic organisation verification fixtures.");
    for (const verification of verifications ?? []) {
      if (!verification.document_path) continue;
      const { error } = await supabase.storage.from("organisation-verification").remove([verification.document_path]);
      if (error) throw new Error("Could not clean up the synthetic organisation evidence image.");
    }
  }
  const { error: organisationDeleteError } = await supabase.from("organisations").delete().eq("created_by", userId);
  if (organisationDeleteError) throw new Error("Could not remove the synthetic local organisation application.");
  const { error: deleteError } = await supabase.auth.admin.deleteUser(userId);
  if (deleteError) throw new Error("Could not remove the synthetic local test account.");
}

export async function getSyntheticAccountRoles(email: string) {
  const userId = getSyntheticUserId(email);
  if (!userId) throw new Error("Synthetic test account was not created.");
  const supabase = createLocalAdminClient();
  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error("Could not inspect the synthetic local account role.");

  return data.map(({ role }) => role);
}

export async function getSyntheticProfileName(email: string) {
  const userId = getSyntheticUserId(email);
  if (!userId) throw new Error("Synthetic test account was not created.");
  const supabase = createLocalAdminClient();
  const { data, error } = await supabase.from("profiles").select("display_name").eq("user_id", userId).single();
  if (error) throw new Error("Could not inspect the synthetic local profile.");
  return data.display_name;
}

export async function getSyntheticStudentDocumentPath(email: string) {
  const userId = getSyntheticUserId(email);
  if (!userId) throw new Error("Synthetic student account was not created.");
  const supabase = createLocalAdminClient();
  const { data, error } = await supabase.from("student_verifications").select("document_path").eq("user_id", userId).single();
  if (error) throw new Error("Could not inspect the synthetic verification fixture.");
  return data.document_path;
}

export async function getSyntheticProfilePhotoPath(email: string) {
  const userId = getSyntheticUserId(email);
  if (!userId) throw new Error("Synthetic student account was not created.");
  const supabase = createLocalAdminClient();
  const { data, error } = await supabase.from("profiles").select("avatar_path").eq("user_id", userId).single();
  if (error) throw new Error("Could not inspect the synthetic profile photo path.");
  return data.avatar_path;
}

export async function syntheticStorageObjectExists(bucket: "student-verification" | "organisation-verification" | "student-profile-photos", path: string) {
  const supabase = createLocalAdminClient();
  const { data, error } = await supabase.storage.from(bucket).download(path);
  return data !== null && error === null;
}

export async function countSyntheticOpportunityReports(email: string, opportunityTitle: string, reasonCode: string) {
  const userId = getSyntheticUserId(email);
  if (!userId) throw new Error("Synthetic reporter account was not created.");
  const supabase = createLocalAdminClient();
  const { data: opportunity, error: opportunityError } = await supabase.from("opportunities")
    .select("id").eq("title", opportunityTitle).single();
  if (opportunityError || !opportunity) throw new Error("Could not locate the isolated synthetic report fixture.");
  const { count, error } = await supabase.from("reports").select("id", { count: "exact", head: true })
    .eq("reporter_id", userId).eq("opportunity_id", opportunity.id).eq("reason_code", reasonCode);
  if (error) throw new Error("Could not inspect the isolated synthetic report result.");
  return count ?? 0;
}

export async function readSyntheticOpportunityReportsAs(label: LocalTestCredentialLabel, opportunityTitle: string) {
  const credential = getLocalTestCredential(label);
  const admin = createLocalAdminClient();
  const { data: opportunity, error: opportunityError } = await admin.from("opportunities")
    .select("id").eq("title", opportunityTitle).single();
  if (opportunityError || !opportunity) throw new Error("Could not locate the isolated synthetic report fixture.");

  const url = getLocalSupabaseUrl();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!publishableKey) throw new Error("The local publishable key is missing from the isolated QA environment.");
  const viewer = createClient<Database>(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { error: signInError } = await viewer.auth.signInWithPassword(credential);
  if (signInError) throw new Error("Could not authenticate the synthetic report viewer.");
  const { data, error } = await viewer.from("reports")
    .select("id,reporter_id,opportunity_id,reason_code,status")
    .eq("opportunity_id", opportunity.id);
  if (error) throw new Error("Could not inspect reports with the synthetic viewer's current database permissions.");
  return data;
}

export async function auditCrossAccountBookmarkApi(viewerLabel: LocalTestCredentialLabel, ownerEmail: string, opportunityTitle: string) {
  const ownerId = getSyntheticUserId(ownerEmail);
  if (!ownerId) throw new Error("The isolated synthetic bookmark owner was not found.");
  const credential = getLocalTestCredential(viewerLabel);
  const admin = createLocalAdminClient();
  const { data: opportunity, error: opportunityError } = await admin.from("opportunities")
    .select("id").eq("title", opportunityTitle).single();
  if (opportunityError || !opportunity) throw new Error("Could not locate the isolated synthetic bookmark fixture.");

  const url = getLocalSupabaseUrl();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!publishableKey) throw new Error("The local publishable key is missing from the isolated QA environment.");
  const viewer = createClient<Database>(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { error: signInError } = await viewer.auth.signInWithPassword(credential);
  if (signInError) throw new Error("Could not authenticate the synthetic bookmark viewer.");

  const { error: insertError } = await viewer.from("saved_opportunities").insert({ user_id: ownerId, opportunity_id: opportunity.id });
  const { data: visibleRows, error: readError } = await viewer.from("saved_opportunities")
    .select("opportunity_id").eq("user_id", ownerId).eq("opportunity_id", opportunity.id);
  if (readError) throw new Error("The cross-account bookmark read check failed unexpectedly.");
  const { error: deleteError } = await viewer.from("saved_opportunities")
    .delete().eq("user_id", ownerId).eq("opportunity_id", opportunity.id);
  if (deleteError) throw new Error("The cross-account bookmark delete check failed unexpectedly.");
  const { count: ownerCount, error: ownerCountError } = await admin.from("saved_opportunities")
    .select("opportunity_id", { count: "exact", head: true }).eq("user_id", ownerId).eq("opportunity_id", opportunity.id);
  if (ownerCountError) throw new Error("Could not confirm the synthetic bookmark owner's persisted record.");
  return {
    insertDenied: insertError?.code === "42501",
    insertErrorCode: insertError?.code ?? null,
    visibleRows: visibleRows.length,
    ownerRowsAfterDeleteAttempt: ownerCount ?? 0,
  };
}

async function createSyntheticReviewer(label: "moderator" | "administrator") {
  const credential = getLocalTestCredential(label);
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!publishableKey) throw new Error("The local publishable key is missing from the isolated QA environment.");
  const client = createClient<Database>(getLocalSupabaseUrl(), publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { error } = await client.auth.signInWithPassword(credential);
  if (error) throw new Error("Could not authenticate the synthetic reviewer.");
  return client;
}

export async function decideSyntheticSubmissionConcurrently(opportunityTitle: string) {
  const admin = createLocalAdminClient();
  const { data: opportunity, error: opportunityError } = await admin.from("opportunities")
    .select("id,status").eq("title", opportunityTitle).single();
  if (opportunityError || !opportunity) throw new Error("Could not locate the synthetic moderation fixture.");
  const { data: submission, error: submissionError } = await admin.from("opportunity_submissions")
    .select("id,status").eq("opportunity_id", opportunity.id).single();
  if (submissionError || !submission) throw new Error("Could not locate the synthetic moderation request.");

  const [moderator, administrator] = await Promise.all([
    createSyntheticReviewer("moderator"),
    createSyntheticReviewer("administrator"),
  ]);
  const studentCredential = getLocalTestCredential("student_verified");
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!publishableKey) throw new Error("The local publishable key is missing from the isolated QA environment.");
  const student = createClient<Database>(getLocalSupabaseUrl(), publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { error: studentAuthError } = await student.auth.signInWithPassword(studentCredential);
  if (studentAuthError) throw new Error("Could not authenticate the synthetic student for an unauthorized review attempt.");
  const unauthorizedDecision = await student.rpc("moderate_opportunity_submission", {
    p_submission_id: submission.id,
    p_approve: true,
    p_note: "Unauthorized synthetic attempt.",
  });
  const { data: statusAfterUnauthorized, error: statusAfterUnauthorizedError } = await admin.from("opportunity_submissions")
    .select("status").eq("id", submission.id).single();
  if (statusAfterUnauthorizedError || !statusAfterUnauthorized) throw new Error("Could not verify state after the unauthorized review attempt.");
  const decisions = await Promise.all([
    moderator.rpc("moderate_opportunity_submission", {
      p_submission_id: submission.id,
      p_approve: true,
      p_note: "Synthetic concurrent review test.",
    }),
    administrator.rpc("moderate_opportunity_submission", {
      p_submission_id: submission.id,
      p_approve: false,
      p_note: "Synthetic competing review test.",
    }),
  ]);
  const { data: finalOpportunity, error: finalOpportunityError } = await admin.from("opportunities")
    .select("id,status").eq("id", opportunity.id).single();
  const { data: finalSubmission, error: finalSubmissionError } = await admin.from("opportunity_submissions")
    .select("id,status,moderation_note").eq("id", submission.id).single();
  if (finalOpportunityError || !finalOpportunity || finalSubmissionError || !finalSubmission) {
    throw new Error("Could not verify the final persisted moderation decision.");
  }
  const { count: matchingListings, error: duplicateError } = await admin.from("opportunities")
    .select("id", { count: "exact", head: true }).eq("title", opportunityTitle);
  if (duplicateError || matchingListings !== 1) throw new Error("A concurrent decision created duplicate synthetic listings.");

  const staleRetry = await moderator.rpc("moderate_opportunity_submission", {
    p_submission_id: submission.id,
    p_approve: true,
    p_note: "Stale synthetic retry.",
  });
  const { data: afterRetry, error: afterRetryError } = await admin.from("opportunity_submissions")
    .select("status,moderation_note").eq("id", submission.id).single();
  if (afterRetryError || !afterRetry) throw new Error("Could not verify the stale-review retry state.");

  return {
    winnerCount: decisions.filter(({ error }) => !error).length,
    loserCount: decisions.filter(({ error }) => Boolean(error)).length,
    loserCodes: decisions.filter(({ error }) => Boolean(error)).map(({ error }) => error?.code ?? "unknown"),
    unauthorizedReviewDenied: unauthorizedDecision.error?.code === "42501",
    statusPreservedAfterUnauthorized: statusAfterUnauthorized.status === "pending_review",
    opportunityStatus: finalOpportunity.status,
    submissionStatus: finalSubmission.status,
    matchingListings,
    staleRetryRejected: Boolean(staleRetry.error),
    statusPreservedAfterRetry: afterRetry.status === finalSubmission.status && afterRetry.moderation_note === finalSubmission.moderation_note,
  };
}

/** Read-only, QA-only view of one synthetic student's verification and trusted snapshot. */
export async function getSyntheticStudentReviewStateForTest(email: string) {
  const userId = getSyntheticUserId(email);
  if (!userId) throw new Error("Synthetic student identity is unavailable.");
  const supabase = createLocalAdminClient();
  const [{ data: profile, error: profileError }, { data: verification, error: verificationError }] = await Promise.all([
    supabase.from("student_profiles").select("college_id, course_id, branch_id, education_level, academic_year, verified_college_id, verified_course_id, verified_branch_id, verified_education_level, verified_academic_year").eq("user_id", userId).maybeSingle(),
    supabase.from("student_verifications").select("status, expires_at").eq("user_id", userId).maybeSingle(),
  ]);
  if (profileError || verificationError) throw new Error("Could not inspect the synthetic student's review state.");
  return { profile, verification };
}

/** Read-only ledger evidence for a referral created by a synthetic QA journey. */
export async function getSyntheticReferralStateForTest(referredEmail: string) {
  const referredUserId = getSyntheticUserId(referredEmail);
  if (!referredUserId) throw new Error("Synthetic referred-student identity is unavailable.");
  const supabase = createLocalAdminClient();
  const { data: referral, error: referralError } = await supabase.from("student_referrals")
    .select("id, status, review_status, referrer_user_id, referred_user_id")
    .eq("referred_user_id", referredUserId).maybeSingle();
  if (referralError) throw new Error("Could not inspect the synthetic referral attribution.");
  if (!referral) return null;

  const { data: ledger, error: ledgerError } = await supabase.from("z_points_ledger")
    .select("transaction_type, points_delta")
    .eq("referral_id", referral.id)
    .order("created_at", { ascending: true });
  if (ledgerError) throw new Error("Could not inspect the synthetic referral ledger.");
  return {
    status: referral.status,
    reviewStatus: referral.review_status,
    referrerUserId: referral.referrer_user_id,
    referredUserId: referral.referred_user_id,
    ledger: (ledger ?? []).map(({ transaction_type, points_delta }) => ({ type: transaction_type, points: points_delta })),
  };
}

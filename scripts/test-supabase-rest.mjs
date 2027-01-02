import { reportQaCheckpoint, reportQaFailure } from "./qa-diagnostics.mjs";
import { createHmac, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

function readLocalSupabaseStatus() {
  let status;

  try {
    status = execFileSync("npx", ["supabase", "status", "--workdir", process.cwd(), "--output-format", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    reportQaFailure("REST-001-STATUS", "setup_error");
    throw new Error("Could not read local Supabase status. Start the local stack first.");
  }

  try {
    const payload = JSON.parse(status);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("invalid status payload");
    const values = payload.env && typeof payload.env === "object" && !Array.isArray(payload.env) ? payload.env : payload;
    return { ...values, linked_project: payload.linked_project };
  } catch {
    reportQaFailure("REST-001-STATUS", "setup_error");
    throw new Error("Local Supabase status did not return the expected JSON format.");
  }
}

const localStatus = readLocalSupabaseStatus();
let apiUrl;
try {
  if (typeof localStatus.API_URL !== "string") throw new Error("missing API URL");
  apiUrl = new URL(localStatus.API_URL);
} catch {
  reportQaFailure("REST-001-STATUS", "setup_error");
  throw new Error("Local Supabase status is missing a valid API URL.");
}
let expectedApiPort = "54321";
if (process.env.ZEVUNIO_QA_MODE === "1") {
  const { QA_PORTS, assertIsolatedQaEnvironment } = await import("./qa-isolated-env.mjs");
  expectedApiPort = String(QA_PORTS.api);
  assertIsolatedQaEnvironment({ projectRoot: process.cwd(), requireServices: true });
}

if (
  apiUrl.protocol !== "http:" ||
  !["127.0.0.1", "localhost"].includes(apiUrl.hostname) ||
  apiUrl.port !== expectedApiPort
) {
  reportQaFailure("REST-001-STATUS", "setup_error");
  throw new Error("Refusing to run API security tests against a non-local Supabase URL.");
}
if (localStatus.linked_project != null || localStatus.linked_project_ref || existsSync(join(process.cwd(), "supabase", ".temp", "project-ref"))) {
  reportQaFailure("REST-001-STATUS", "setup_error");
  throw new Error("Refusing to run local REST authorization tests while a hosted Supabase project is linked.");
}

if (!localStatus.ANON_KEY || !localStatus.JWT_SECRET || !localStatus.SECRET_KEY) {
  reportQaFailure("REST-001-STATUS", "setup_error");
  throw new Error("Local Supabase status is missing synthetic test credentials.");
}

function createSyntheticToken(userId) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "HS256", typ: "JWT" });
  const claims = encode({
    aud: "authenticated",
    exp: now + 120,
    iat: now,
    iss: "supabase",
    role: "authenticated",
    sub: userId,
  });
  const payload = `${header}.${claims}`;
  const signature = createHmac("sha256", localStatus.JWT_SECRET)
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

async function apiRequest(path, userId, options = {}) {
  const headers = new Headers(options.headers);
  headers.set("apikey", localStatus.ANON_KEY);

  if (userId) {
    headers.set("authorization", `Bearer ${createSyntheticToken(userId)}`);
  }

  return fetch(new URL(path, apiUrl), { ...options, headers });
}

async function trustedStorageRequest(path, options = {}) {
  const headers = new Headers(options.headers);
  headers.set("apikey", localStatus.SECRET_KEY);
  headers.set("authorization", `Bearer ${localStatus.SECRET_KEY}`);
  return fetch(new URL(path, apiUrl), { ...options, headers });
}

async function readRows(response) {
  if (!response.ok) {
    throw new Error(`QA_HTTP expected=2xx actual=${response.status}`);
  }

  return response.json();
}

async function main() {
  const feedPath = "/rest/v1/active_opportunities?select=id,title";
  const anonymousResponse = await apiRequest(feedPath);
  const anonymousRows = anonymousResponse.ok ? await readRows(anonymousResponse) : [];

  if (anonymousRows.length !== 0) {
    throw new Error("Anonymous REST request returned protected opportunities.");
  }

  reportQaCheckpoint("REST-001");

  const unverifiedId = "10000000-0000-4000-8000-000000000002";
  const unverifiedRows = await readRows(await apiRequest(feedPath, unverifiedId));

  if (unverifiedRows.length !== 0) {
    throw new Error("Unverified REST request returned opportunities.");
  }

  reportQaCheckpoint("REST-002");

  const verifiedId = "10000000-0000-4000-8000-000000000001";
  const verifiedRows = (await readRows(await apiRequest(feedPath, verifiedId)))
    .filter((row) => !String(row.title).startsWith("[SYNTHETIC DEMO] "));

  const baselineFixtureIds = new Set([
    "50000000-0000-4000-8000-000000000001",
    "50000000-0000-4000-8000-000000000006",
  ]);
  if (![...baselineFixtureIds].every((id) => verifiedRows.some((row) => row.id === id))) {
    throw new Error("Verified student REST feed did not return its two expected active baseline fixtures.");
  }

  reportQaCheckpoint("REST-003");

  const anonymousDiscovery = await apiRequest("/rest/v1/rpc/search_opportunities", null, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_page_size: 10 }),
  });
  if (anonymousDiscovery.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${anonymousDiscovery.status}`);
  reportQaCheckpoint("REST-004");

  const anonymousDashboard = await apiRequest("/rest/v1/rpc/get_opportunity_dashboard", null, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  if (anonymousDashboard.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${anonymousDashboard.status}`);
  reportQaCheckpoint("REST-005");

  const unverifiedDashboard = await apiRequest("/rest/v1/rpc/get_opportunity_dashboard", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  if (unverifiedDashboard.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${unverifiedDashboard.status}`);
  reportQaCheckpoint("REST-006");

  const dashboardRows = await readRows(await apiRequest("/rest/v1/rpc/get_opportunity_dashboard", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  }));
  const dashboardSections = new Set(dashboardRows.map((row) => row.section));
  if (!["recommended", "closing", "recent", "upcoming"].every((section) => dashboardSections.has(section))) {
    throw new Error("The verified dashboard RPC did not return all four synthetic opportunity sections.");
  }
  reportQaCheckpoint("REST-007");

  const eligibleSearch = await readRows(await apiRequest("/rest/v1/rpc/search_opportunities", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_query: "Fictional Future Systems", p_page_size: 10 }),
  }));
  if (!eligibleSearch.some((row) => row.id === "50000000-0000-4000-8000-000000000001")) {
    throw new Error("Verified student REST search did not return its eligible synthetic fixture.");
  }
  reportQaCheckpoint("REST-008");

  const freeListing = "50000000-0000-4000-8000-000000000001";
  const reportReason = "other";
  const reportInsert = await apiRequest("/rest/v1/rpc/submit_opportunity_report", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_opportunity_id: freeListing, p_reason_code: reportReason, p_description: "Synthetic report visibility and privacy check." }),
  });
  const reportResult = await readRows(reportInsert);
  if (typeof reportResult.report_id !== "string" || typeof reportResult.duplicate !== "boolean") {
    throw new Error("A verified synthetic student could not submit a report through the protected RPC.");
  }
  const syntheticReportId = reportResult.report_id;
  reportQaCheckpoint("REST-009");

  const ownReportRows = await readRows(await apiRequest(
    `/rest/v1/reports?select=id,reporter_id,status&id=eq.${encodeURIComponent(syntheticReportId)}`,
    verifiedId,
  ));
  if (ownReportRows.length !== 1) throw new Error("The reporting student could not read their own report.");
  reportQaCheckpoint("REST-010");

  const crossAccountReportRows = await readRows(await apiRequest(
    `/rest/v1/reports?select=id&id=eq.${encodeURIComponent(syntheticReportId)}`,
    unverifiedId,
  ));
  if (crossAccountReportRows.length !== 0) throw new Error("Another student could read a private report.");
  reportQaCheckpoint("REST-011");

  const reviewerReportRows = await readRows(await apiRequest(
    `/rest/v1/reports?select=id,reporter_id,opportunity_id,status,reason_code&id=eq.${encodeURIComponent(syntheticReportId)}`,
    "10000000-0000-4000-8000-000000000006",
  ));
  if (reviewerReportRows.length !== 1 || reviewerReportRows[0].reporter_id !== verifiedId) {
    throw new Error("The synthetic moderator could not inspect a report through the reviewer RLS policy.");
  }
  reportQaCheckpoint("REST-012");

  const duplicateReport = await apiRequest("/rest/v1/rpc/submit_opportunity_report", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_opportunity_id: freeListing, p_reason_code: reportReason, p_description: "Duplicate synthetic report." }),
  });
  const duplicateResult = await readRows(duplicateReport);
  if (duplicateResult.report_id !== syntheticReportId || duplicateResult.duplicate !== true) throw new Error("Duplicate active report submission was not idempotent.");
  const duplicateReportRows = await readRows(await apiRequest(
    `/rest/v1/reports?select=id&id=eq.${encodeURIComponent(syntheticReportId)}`,
    verifiedId,
  ));
  if (duplicateReportRows.length !== 1) throw new Error("Duplicate report submission changed the persisted report count.");
  reportQaCheckpoint("REST-013");

  const directReportInsert = await apiRequest("/rest/v1/reports?select=id", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json", prefer: "return=minimal" },
    body: JSON.stringify({ reporter_id: verifiedId, opportunity_id: freeListing, reason_code: reportReason, description: "Direct insert bypass attempt." }),
  });
  if (directReportInsert.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${directReportInsert.status}`);
  reportQaCheckpoint("REST-014");

  const privateTriageFields = await apiRequest(
    `/rest/v1/reports?select=triage_status,reviewer_feedback,assigned_to,triaged_by&id=eq.${encodeURIComponent(syntheticReportId)}`,
    verifiedId,
  );
  if (privateTriageFields.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${privateTriageFields.status}`);
  reportQaCheckpoint("REST-015");

  const unauthorizedReportUpdate = await apiRequest(`/rest/v1/reports?id=eq.${encodeURIComponent(syntheticReportId)}`, unverifiedId, {
    method: "PATCH",
    headers: { "content-type": "application/json", prefer: "return=minimal" },
    body: JSON.stringify({ status: "reviewing" }),
  });
  if (unauthorizedReportUpdate.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${unauthorizedReportUpdate.status}`);
  const persistedReportRows = await readRows(await apiRequest(
    `/rest/v1/reports?select=status&id=eq.${encodeURIComponent(syntheticReportId)}`,
    verifiedId,
  ));
  if (persistedReportRows.length !== 1 || persistedReportRows[0].status !== "open") {
    throw new Error("A denied cross-account report update changed persisted review state.");
  }
  reportQaCheckpoint("REST-016");

  const listingAfterReport = await readRows(await apiRequest(
    `/rest/v1/active_opportunities?select=id&id=eq.${freeListing}`,
    verifiedId,
  ));
  if (!listingAfterReport.some((row) => row.id === freeListing)) throw new Error("Submitting a report unexpectedly removed the opportunity.");
  reportQaCheckpoint("REST-017");

  const paidOnlySearch = await readRows(await apiRequest("/rest/v1/rpc/search_opportunities", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_opportunity_id: freeListing, p_paid_only: true, p_page_size: 1 }),
  }));
  if (paidOnlySearch.length) throw new Error("Paid-only REST search returned a free listing.");
  reportQaCheckpoint("REST-018");

  const deadlineFrom = (days) => new Date(Date.now() + days * 86_400_000).toISOString();
  const deadlineRangeSearch = await readRows(await apiRequest("/rest/v1/rpc/search_opportunities", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_opportunity_id: freeListing, p_registration_deadline_from: deadlineFrom(40), p_registration_deadline_to: deadlineFrom(50), p_page_size: 1 }),
  }));
  if (!deadlineRangeSearch.some((row) => row.id === freeListing)) throw new Error("REST registration-deadline range omitted an in-range listing.");
  reportQaCheckpoint("REST-019");

  const outsideDeadlineRange = await readRows(await apiRequest("/rest/v1/rpc/search_opportunities", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_opportunity_id: freeListing, p_registration_deadline_from: deadlineFrom(60), p_page_size: 1 }),
  }));
  if (outsideDeadlineRange.length) throw new Error("REST registration-deadline range returned an out-of-range listing.");
  reportQaCheckpoint("REST-020");

  const invertedDeadlineRange = await apiRequest("/rest/v1/rpc/search_opportunities", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_registration_deadline_from: deadlineFrom(10), p_registration_deadline_to: deadlineFrom(5), p_page_size: 1 }),
  });
  if (invertedDeadlineRange.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${invertedDeadlineRange.status}`);
  reportQaCheckpoint("REST-021");

  const expiredSearch = await readRows(await apiRequest("/rest/v1/rpc/search_opportunities", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_opportunity_id: "50000000-0000-4000-8000-000000000002", p_page_size: 1 }),
  }));
  const cancelledSearch = await readRows(await apiRequest("/rest/v1/rpc/search_opportunities", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_opportunity_id: "50000000-0000-4000-8000-000000000003", p_page_size: 1 }),
  }));
  if (expiredSearch.length || cancelledSearch.length) throw new Error("Expired or cancelled listings leaked through the opportunity search RPC.");
  reportQaCheckpoint("REST-022");

  const unverifiedCompletion = await apiRequest("/rest/v1/rpc/student_profile_completion", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  const completionData = await readRows(unverifiedCompletion);
  if (completionData.complete !== false) throw new Error("An unverified student's completion response was not incomplete.");
  reportQaCheckpoint("REST-023");

  const studentAdminStats = await apiRequest("/rest/v1/rpc/admin_student_stats", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  if (studentAdminStats.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${studentAdminStats.status}`);
  reportQaCheckpoint("REST-024");

  const studentSocial = await readRows(await apiRequest(
    "/rest/v1/student_social_profiles?select=user_id,linkedin_url,instagram_url,github_url&user_id=eq.10000000-0000-4000-8000-000000000001",
    unverifiedId,
  ));
  if (studentSocial.length !== 0) throw new Error("A student retrieved another account's private social URLs.");
  reportQaCheckpoint("REST-025");

  const crossAccountPhotoPath = await apiRequest("/rest/v1/rpc/authorized_student_photo_path", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_user_id: "10000000-0000-4000-8000-000000000001" }),
  });
  if (crossAccountPhotoPath.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${crossAccountPhotoPath.status}`);
  reportQaCheckpoint("REST-026");

  const protectedColumnResponse = await apiRequest(
    "/rest/v1/profiles?select=avatar_path,bio&user_id=eq.10000000-0000-4000-8000-000000000002",
    unverifiedId,
  );
  if (protectedColumnResponse.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${protectedColumnResponse.status}`);
  reportQaCheckpoint("REST-027");

  const anonymousDirectorySearch = await apiRequest("/rest/v1/rpc/search_colleges", null, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_query: "Example Fictional Institute", p_limit: 12, p_offset: 0 }),
  });
  if (anonymousDirectorySearch.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${anonymousDirectorySearch.status}`);
  reportQaCheckpoint("REST-028");

  const nameSearch = await readRows(await apiRequest("/rest/v1/rpc/search_colleges", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_query: "Example Fictional Institute", p_limit: 12, p_offset: 0 }),
  }));
  if (!nameSearch.some((row) => row.name === "Example Fictional Institute" && row.id === "20000000-0000-4000-8000-000000000001")) {
    throw new Error("Unverified student could not find the synthetic institution fixture by name.");
  }
  reportQaCheckpoint("REST-029");

  const aliasSearch = await readRows(await apiRequest("/rest/v1/rpc/search_colleges", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_query: "EFI", p_limit: 12, p_offset: 0 }),
  }));
  if (!aliasSearch.some((row) => row.name === "Example Fictional Institute")) {
    throw new Error("Unverified student could not find the synthetic institution through its seeded alias.");
  }
  reportQaCheckpoint("REST-030");

  const locationSearch = await readRows(await apiRequest("/rest/v1/rpc/search_colleges", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_query: "Bengaluru", p_limit: 20, p_offset: 0 }),
  }));
  if (!locationSearch.some((row) => row.name === "Example Fictional Institute" && row.state === "Karnataka")) {
    throw new Error("Synthetic institution search did not match the seeded city and state.");
  }
  reportQaCheckpoint("REST-031");

  const verificationBefore = await readRows(await apiRequest(
    "/rest/v1/student_verifications?select=status&user_id=eq.10000000-0000-4000-8000-000000000002",
    unverifiedId,
  ));
  if (verificationBefore.length !== 1) {
    throw new Error("The synthetic student verification fixture is unavailable.");
  }

  await apiRequest(
    "/rest/v1/student_verifications?user_id=eq.10000000-0000-4000-8000-000000000002",
    unverifiedId,
    {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        prefer: "return=minimal",
      },
      body: JSON.stringify({ status: "approved" }),
    },
  );

  const verificationRows = await readRows(
    await apiRequest(
      "/rest/v1/student_verifications?select=status&user_id=eq.10000000-0000-4000-8000-000000000002",
      unverifiedId,
    ),
  );

  if (verificationRows.length !== 1 || verificationRows[0].status !== verificationBefore[0].status) {
    throw new Error("Direct REST self-approval changed the synthetic student's persisted verification status.");
  }

  reportQaCheckpoint("REST-032");

  const crossAccountPatch = await apiRequest(
    "/rest/v1/profiles?user_id=eq.10000000-0000-4000-8000-000000000002",
    verifiedId,
    {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        prefer: "return=minimal",
      },
      body: JSON.stringify({ display_name: "Blocked cross-account API edit" }),
    },
  );

  if (crossAccountPatch.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${crossAccountPatch.status}`);

  const profileRows = await readRows(
    await apiRequest(
      "/rest/v1/profiles?select=display_name&user_id=eq.10000000-0000-4000-8000-000000000002",
      unverifiedId,
    ),
  );

  if (profileRows.length !== 1 || profileRows[0].display_name !== "Fictional Student Two") {
    throw new Error("Cross-account REST update changed persisted profile data.");
  }

  reportQaCheckpoint("REST-033");

  const adminId = "10000000-0000-4000-8000-000000000007";
  const adminStats = await readRows(await apiRequest("/rest/v1/rpc/admin_student_stats", adminId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  }));
  if (typeof adminStats.total_students !== "number" || adminStats.total_students < 5) {
    throw new Error("Administrator statistics did not return actual local student counts.");
  }
  reportQaCheckpoint("REST-034");

  const adminDirectory = await readRows(await apiRequest("/rest/v1/rpc/admin_student_directory", adminId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_search: "Fictional Student One", p_status: "approved", p_completion: "all", p_limit: 25, p_offset: 0 }),
  }));
  if (!adminDirectory.some((row) => row.user_id === verifiedId && row.verification_status === "approved")) {
    throw new Error("Administrator directory did not include the approved synthetic student.");
  }
  reportQaCheckpoint("REST-035");

  const adminProfile = await readRows(await apiRequest("/rest/v1/rpc/admin_student_profile", adminId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_user_id: verifiedId }),
  }));
  if (adminProfile.account?.email !== "student.one@example.invalid"
    || "password" in adminProfile || "document_path" in adminProfile
    || JSON.stringify(adminProfile).includes("avatar_path")) {
    throw new Error("Administrator profile did not return the authorised redacted profile shape.");
  }
  reportQaCheckpoint("REST-036");

  const documentPath = `${unverifiedId}/synthetic-${randomUUID()}.png`;
  const storagePath = `/storage/v1/object/student-verification/${documentPath}`;
  const syntheticPng = await sharp({ create: { width: 16, height: 16, channels: 3, background: "#0C6B5B" } }).png().toBuffer();

  const directBannerPath = `/storage/v1/object/opportunity-banners/${verifiedId}/${randomUUID()}.webp`;
  const directBannerUpload = await apiRequest(directBannerPath, verifiedId, {
    method: "POST",
    headers: { "content-type": "image/webp" },
    body: await sharp(syntheticPng).webp().toBuffer(),
  });
  if (directBannerUpload.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${directBannerUpload.status}`);
  reportQaCheckpoint("REST-037");

  const profilePhotoPath = `10000000-0000-4000-8000-000000000001/${randomUUID()}.jpg`;
  const profileDirectUpload = await apiRequest(`/storage/v1/object/student-profile-photos/${profilePhotoPath}`, verifiedId, {
    method: "POST",
    headers: { "content-type": "image/jpeg" },
    body: await sharp({ create: { width: 16, height: 16, channels: 3, background: "#0C6B5B" } }).jpeg().toBuffer(),
  });
  if (profileDirectUpload.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${profileDirectUpload.status}`);
  reportQaCheckpoint("REST-038");

  const profileDirectRead = await apiRequest(`/storage/v1/object/student-profile-photos/${profilePhotoPath}`, unverifiedId);
  if (profileDirectRead.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${profileDirectRead.status}`);
  reportQaCheckpoint("REST-039");

  const trustedUpload = await trustedStorageRequest(storagePath, {
    method: "POST",
    headers: { "content-type": "image/png" },
    body: syntheticPng,
  });
  if (!trustedUpload.ok) throw new Error(`QA_HTTP expected=2xx actual=${trustedUpload.status}`);

  try {
    const directUploadPath = `/storage/v1/object/student-verification/${unverifiedId}/direct-bypass-${randomUUID()}.png`;
    const directUpload = await apiRequest(directUploadPath, unverifiedId, {
      method: "POST",
      headers: { "content-type": "image/png" },
      body: syntheticPng,
    });
    if (directUpload.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${directUpload.status}`);
    reportQaCheckpoint("REST-040");

    const ownerDownload = await apiRequest(storagePath, unverifiedId);
    if (ownerDownload.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${ownerDownload.status}`);
    reportQaCheckpoint("REST-041");

    const crossAccountDownload = await apiRequest(storagePath, verifiedId);

    if (crossAccountDownload.ok) {
      throw new Error(`QA_HTTP expected=non-2xx actual=${crossAccountDownload.status}`);
    }

    reportQaCheckpoint("REST-042");

    const anonymousDownload = await apiRequest(storagePath);

    if (anonymousDownload.ok) {
      throw new Error(`QA_HTTP expected=non-2xx actual=${anonymousDownload.status}`);
    }

    reportQaCheckpoint("REST-043");

    const signedUrlResponse = await apiRequest(`/storage/v1/object/sign/student-verification/${documentPath}`, unverifiedId, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expiresIn: 60 }),
    });
    if (signedUrlResponse.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${signedUrlResponse.status}`);
    reportQaCheckpoint("REST-044");

    const deleteResponse = await apiRequest(storagePath, unverifiedId, { method: "DELETE" });
    if (deleteResponse.ok) throw new Error(`QA_HTTP expected=non-2xx actual=${deleteResponse.status}`);
    reportQaCheckpoint("REST-045");
  } finally {
    const cleanupResponse = await trustedStorageRequest(storagePath, { method: "DELETE" });
    if (!cleanupResponse.ok) throw new Error(`QA_HTTP expected=2xx actual=${cleanupResponse.status}`);
  }

  const removedObjectResponse = await apiRequest(storagePath, unverifiedId);

  if (removedObjectResponse.ok) {
    throw new Error(`QA_HTTP expected=non-2xx actual=${removedObjectResponse.status}`);
  }

  reportQaCheckpoint("REST-046");
}

main().catch((error) => {
  console.error("REST and Storage authorization test group failed.");
  process.exitCode = 1;
});

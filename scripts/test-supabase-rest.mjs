import { createHmac, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import sharp from "sharp";

function readLocalSupabaseStatus() {
  let status;

  try {
    status = execFileSync("npx", ["supabase", "status"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw new Error("Could not read local Supabase status. Start the local stack first.");
  }

  try {
    return JSON.parse(status);
  } catch {
    throw new Error("Local Supabase status did not return the expected JSON format.");
  }
}

const localStatus = readLocalSupabaseStatus();
const apiUrl = new URL(localStatus.API_URL);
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
  throw new Error("Refusing to run API security tests against a non-local Supabase URL.");
}
if (localStatus.linked_project !== null) {
  throw new Error("Refusing to run local REST authorization tests while a hosted Supabase project is linked.");
}

if (!localStatus.ANON_KEY || !localStatus.JWT_SECRET || !localStatus.SECRET_KEY) {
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
    throw new Error(`Local REST request failed with HTTP ${response.status}.`);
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

  console.log("PASS anonymous REST feed returns no rows");

  const unverifiedId = "10000000-0000-4000-8000-000000000002";
  const unverifiedRows = await readRows(await apiRequest(feedPath, unverifiedId));

  if (unverifiedRows.length !== 0) {
    throw new Error("Unverified REST request returned opportunities.");
  }

  console.log("PASS unverified student REST feed returns no rows");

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

  console.log("PASS verified student REST feed returns expected active baseline rows");

  const anonymousDiscovery = await apiRequest("/rest/v1/rpc/search_opportunities", null, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_page_size: 10 }),
  });
  if (anonymousDiscovery.ok) throw new Error("Anonymous REST request invoked the protected opportunity search RPC.");
  console.log("PASS anonymous REST opportunity search is denied");

  const anonymousDashboard = await apiRequest("/rest/v1/rpc/get_opportunity_dashboard", null, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  if (anonymousDashboard.ok) throw new Error("Anonymous REST request invoked the protected dashboard sections RPC.");
  console.log("PASS anonymous REST dashboard sections RPC is denied");

  const unverifiedDashboard = await apiRequest("/rest/v1/rpc/get_opportunity_dashboard", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  if (unverifiedDashboard.ok) throw new Error("An unverified REST user invoked the protected dashboard sections RPC.");
  console.log("PASS unverified student dashboard sections RPC is denied");

  const dashboardRows = await readRows(await apiRequest("/rest/v1/rpc/get_opportunity_dashboard", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  }));
  const dashboardSections = new Set(dashboardRows.map((row) => row.section));
  if (!["recommended", "closing", "recent", "upcoming"].every((section) => dashboardSections.has(section))) {
    throw new Error("The verified dashboard RPC did not return all four synthetic opportunity sections.");
  }
  console.log("PASS verified REST dashboard RPC returns all four bounded sections");

  const eligibleSearch = await readRows(await apiRequest("/rest/v1/rpc/search_opportunities", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_query: "Fictional Future Systems", p_page_size: 10 }),
  }));
  if (!eligibleSearch.some((row) => row.id === "50000000-0000-4000-8000-000000000001")) {
    throw new Error("Verified student REST search did not return its eligible synthetic fixture.");
  }
  console.log("PASS verified REST search returns the eligible synthetic listing");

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
  console.log("PASS verified student can submit an account-owned opportunity report through the protected RPC");

  const ownReportRows = await readRows(await apiRequest(
    `/rest/v1/reports?select=id,reporter_id,status&id=eq.${encodeURIComponent(syntheticReportId)}`,
    verifiedId,
  ));
  if (ownReportRows.length !== 1) throw new Error("The reporting student could not read their own report.");
  console.log("PASS reporter can read their own report status");

  const crossAccountReportRows = await readRows(await apiRequest(
    `/rest/v1/reports?select=id&id=eq.${encodeURIComponent(syntheticReportId)}`,
    unverifiedId,
  ));
  if (crossAccountReportRows.length !== 0) throw new Error("Another student could read a private report.");
  console.log("PASS cross-account report details remain private");

  const reviewerReportRows = await readRows(await apiRequest(
    `/rest/v1/reports?select=id,reporter_id,opportunity_id,status,reason_code&id=eq.${encodeURIComponent(syntheticReportId)}`,
    "10000000-0000-4000-8000-000000000006",
  ));
  if (reviewerReportRows.length !== 1 || reviewerReportRows[0].reporter_id !== verifiedId) {
    throw new Error("The synthetic moderator could not inspect a report through the reviewer RLS policy.");
  }
  console.log("PASS authorized moderator can inspect report details");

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
  console.log("PASS duplicate active report submissions reuse the original persisted report");

  const directReportInsert = await apiRequest("/rest/v1/reports?select=id", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json", prefer: "return=minimal" },
    body: JSON.stringify({ reporter_id: verifiedId, opportunity_id: freeListing, reason_code: reportReason, description: "Direct insert bypass attempt." }),
  });
  if (directReportInsert.ok) throw new Error("A direct REST report insert bypassed report validation and rate limiting.");
  console.log("PASS direct REST report inserts cannot bypass the protected submission RPC");

  const privateTriageFields = await apiRequest(
    `/rest/v1/reports?select=triage_status,reviewer_feedback,assigned_to,triaged_by&id=eq.${encodeURIComponent(syntheticReportId)}`,
    verifiedId,
  );
  if (privateTriageFields.ok) throw new Error("The reporter could read private reviewer assignment or triage metadata.");
  console.log("PASS private reviewer metadata is excluded by report column grants");

  const unauthorizedReportUpdate = await apiRequest(`/rest/v1/reports?id=eq.${encodeURIComponent(syntheticReportId)}`, unverifiedId, {
    method: "PATCH",
    headers: { "content-type": "application/json", prefer: "return=minimal" },
    body: JSON.stringify({ status: "reviewing" }),
  });
  if (unauthorizedReportUpdate.ok) throw new Error("An ordinary student changed a report review status.");
  const persistedReportRows = await readRows(await apiRequest(
    `/rest/v1/reports?select=status&id=eq.${encodeURIComponent(syntheticReportId)}`,
    verifiedId,
  ));
  if (persistedReportRows.length !== 1 || persistedReportRows[0].status !== "open") {
    throw new Error("A denied cross-account report update changed persisted review state.");
  }
  console.log("PASS ordinary users cannot modify report review state and denied updates leave it unchanged");

  const listingAfterReport = await readRows(await apiRequest(
    `/rest/v1/active_opportunities?select=id&id=eq.${freeListing}`,
    verifiedId,
  ));
  if (!listingAfterReport.some((row) => row.id === freeListing)) throw new Error("Submitting a report unexpectedly removed the opportunity.");
  console.log("PASS submitting a report does not automatically hide its opportunity");

  const paidOnlySearch = await readRows(await apiRequest("/rest/v1/rpc/search_opportunities", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_opportunity_id: freeListing, p_paid_only: true, p_page_size: 1 }),
  }));
  if (paidOnlySearch.length) throw new Error("Paid-only REST search returned a free listing.");
  console.log("PASS REST paid-only filter excludes free listings");

  const deadlineFrom = (days) => new Date(Date.now() + days * 86_400_000).toISOString();
  const deadlineRangeSearch = await readRows(await apiRequest("/rest/v1/rpc/search_opportunities", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_opportunity_id: freeListing, p_registration_deadline_from: deadlineFrom(40), p_registration_deadline_to: deadlineFrom(50), p_page_size: 1 }),
  }));
  if (!deadlineRangeSearch.some((row) => row.id === freeListing)) throw new Error("REST registration-deadline range omitted an in-range listing.");
  console.log("PASS REST registration-deadline range includes an in-range listing");

  const outsideDeadlineRange = await readRows(await apiRequest("/rest/v1/rpc/search_opportunities", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_opportunity_id: freeListing, p_registration_deadline_from: deadlineFrom(60), p_page_size: 1 }),
  }));
  if (outsideDeadlineRange.length) throw new Error("REST registration-deadline range returned an out-of-range listing.");
  console.log("PASS REST registration-deadline range excludes an out-of-range listing");

  const invertedDeadlineRange = await apiRequest("/rest/v1/rpc/search_opportunities", verifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_registration_deadline_from: deadlineFrom(10), p_registration_deadline_to: deadlineFrom(5), p_page_size: 1 }),
  });
  if (invertedDeadlineRange.ok) throw new Error("REST search accepted an inverted registration-deadline range.");
  console.log("PASS REST search rejects an inverted registration-deadline range");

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
  console.log("PASS expired and cancelled listings are excluded from REST search");

  const unverifiedCompletion = await apiRequest("/rest/v1/rpc/student_profile_completion", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  const completionData = await readRows(unverifiedCompletion);
  if (completionData.complete !== false) throw new Error("An unverified student's completion response was not incomplete.");
  console.log("PASS unverified student can inspect only their own incomplete profile status");

  const studentAdminStats = await apiRequest("/rest/v1/rpc/admin_student_stats", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  if (studentAdminStats.ok) throw new Error("An ordinary student invoked the administrator statistics RPC.");
  console.log("PASS administrator statistics RPC rejects ordinary students");

  const studentSocial = await readRows(await apiRequest(
    "/rest/v1/student_social_profiles?select=user_id,linkedin_url,instagram_url,github_url&user_id=eq.10000000-0000-4000-8000-000000000001",
    unverifiedId,
  ));
  if (studentSocial.length !== 0) throw new Error("A student retrieved another account's private social URLs.");
  console.log("PASS another student's social links remain private through REST");

  const crossAccountPhotoPath = await apiRequest("/rest/v1/rpc/authorized_student_photo_path", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_user_id: "10000000-0000-4000-8000-000000000001" }),
  });
  if (crossAccountPhotoPath.ok) throw new Error("A student requested another account's private photo path.");
  console.log("PASS cross-account private photo path request is denied");

  const protectedColumnResponse = await apiRequest(
    "/rest/v1/profiles?select=avatar_path,bio&user_id=eq.10000000-0000-4000-8000-000000000002",
    unverifiedId,
  );
  if (protectedColumnResponse.ok) throw new Error("A student read a protected avatar path through the profiles table.");
  console.log("PASS protected profile columns are unavailable through the direct REST table");

  const anonymousDirectorySearch = await apiRequest("/rest/v1/rpc/search_colleges", null, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_query: "Army Institute of Technology", p_limit: 12, p_offset: 0 }),
  });
  if (anonymousDirectorySearch.ok) throw new Error("Anonymous REST call executed authenticated institution search.");
  console.log("PASS anonymous REST directory search is denied");

  const nameSearch = await readRows(await apiRequest("/rest/v1/rpc/search_colleges", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_query: "Army Institute of Technology", p_limit: 12, p_offset: 0 }),
  }));
  if (!nameSearch.some((row) => row.name === "Army Institute of Technology" && row.aishe_code === "C-42054")) {
    throw new Error("Unverified student could not find the sourced Army Institute of Technology record by name.");
  }
  console.log("PASS unverified student REST directory search matches the institution name");

  const aliasSearch = await readRows(await apiRequest("/rest/v1/rpc/search_colleges", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_query: "AIT", p_limit: 12, p_offset: 0 }),
  }));
  if (!aliasSearch.some((row) => row.name === "Army Institute of Technology")) {
    throw new Error("Unverified student could not find the institute through its verified alias.");
  }
  console.log("PASS unverified student REST directory search matches the verified alias");

  const locationSearch = await readRows(await apiRequest("/rest/v1/rpc/search_colleges", unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_query: "Pune", p_limit: 20, p_offset: 0 }),
  }));
  if (!locationSearch.some((row) => row.name === "Army Institute of Technology" && row.state === "Maharashtra")) {
    throw new Error("Institution directory location search did not match Army Institute of Technology in Pune.");
  }
  console.log("PASS unverified student REST directory search matches the city and state");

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

  console.log("PASS direct REST self-approval leaves the persisted verification status unchanged");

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

  if (crossAccountPatch.ok) throw new Error("A cross-account profile update was accepted by direct REST.");

  const profileRows = await readRows(
    await apiRequest(
      "/rest/v1/profiles?select=display_name&user_id=eq.10000000-0000-4000-8000-000000000002",
      unverifiedId,
    ),
  );

  if (profileRows.length !== 1 || profileRows[0].display_name !== "Fictional Student Two") {
    throw new Error("Cross-account REST update changed persisted profile data.");
  }

  console.log("PASS cross-account REST update leaves the other profile unchanged");

  const adminId = "10000000-0000-4000-8000-000000000007";
  const adminStats = await readRows(await apiRequest("/rest/v1/rpc/admin_student_stats", adminId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  }));
  if (typeof adminStats.total_students !== "number" || adminStats.total_students < 5) {
    throw new Error("Administrator statistics did not return actual local student counts.");
  }
  console.log("PASS administrator statistics return actual local account counts");

  const adminDirectory = await readRows(await apiRequest("/rest/v1/rpc/admin_student_directory", adminId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_search: "Fictional Student One", p_status: "approved", p_completion: "all", p_limit: 25, p_offset: 0 }),
  }));
  if (!adminDirectory.some((row) => row.user_id === verifiedId && row.verification_status === "approved")) {
    throw new Error("Administrator directory did not include the approved synthetic student.");
  }
  console.log("PASS administrator directory returns approved students and filters");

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
  console.log("PASS administrator profile RPC returns authorised details without secrets or object paths");

  const documentPath = `${unverifiedId}/synthetic-${randomUUID()}.png`;
  const storagePath = `/storage/v1/object/student-verification/${documentPath}`;
  const syntheticPng = await sharp({ create: { width: 16, height: 16, channels: 3, background: "#7165e8" } }).png().toBuffer();

  const directBannerPath = `/storage/v1/object/opportunity-banners/${verifiedId}/${randomUUID()}.webp`;
  const directBannerUpload = await apiRequest(directBannerPath, verifiedId, {
    method: "POST",
    headers: { "content-type": "image/webp" },
    body: await sharp(syntheticPng).webp().toBuffer(),
  });
  if (directBannerUpload.ok) throw new Error("A verified student directly uploaded a banner and bypassed the server-side validation path.");
  console.log("PASS direct student Storage writes to the private opportunity banner bucket are denied");

  const profilePhotoPath = `10000000-0000-4000-8000-000000000001/${randomUUID()}.jpg`;
  const profileDirectUpload = await apiRequest(`/storage/v1/object/student-profile-photos/${profilePhotoPath}`, verifiedId, {
    method: "POST",
    headers: { "content-type": "image/jpeg" },
    body: await sharp({ create: { width: 16, height: 16, channels: 3, background: "#7165e8" } }).jpeg().toBuffer(),
  });
  if (profileDirectUpload.ok) throw new Error("Direct profile photo upload bypassed server image validation.");
  console.log("PASS direct Storage upload to the private profile-photo bucket is denied");

  const profileDirectRead = await apiRequest(`/storage/v1/object/student-profile-photos/${profilePhotoPath}`, unverifiedId);
  if (profileDirectRead.ok) throw new Error("An unverified student retrieved a private profile photo through Storage.");
  console.log("PASS direct Storage read of private profile photos is denied");

  const trustedUpload = await trustedStorageRequest(storagePath, {
    method: "POST",
    headers: { "content-type": "image/png" },
    body: syntheticPng,
  });
  if (!trustedUpload.ok) throw new Error("Could not create a synthetic private Storage fixture through the local trusted test client.");

  try {
    const directUploadPath = `/storage/v1/object/student-verification/${unverifiedId}/direct-bypass-${randomUUID()}.png`;
    const directUpload = await apiRequest(directUploadPath, unverifiedId, {
      method: "POST",
      headers: { "content-type": "image/png" },
      body: syntheticPng,
    });
    if (directUpload.ok) throw new Error("An unverified student bypassed server-side upload validation through direct Storage API.");
    console.log("PASS direct authenticated Storage uploads are denied");

    const ownerDownload = await apiRequest(storagePath, unverifiedId);
    if (ownerDownload.ok) throw new Error("The document owner bypassed authenticated reviewer retrieval through direct Storage API.");
    console.log("PASS student cannot retrieve verification files through direct Storage API");

    const crossAccountDownload = await apiRequest(storagePath, verifiedId);

    if (crossAccountDownload.ok) {
      throw new Error("Another verified student retrieved the private Storage fixture.");
    }

    console.log("PASS another student cannot retrieve a private verification image");

    const anonymousDownload = await apiRequest(storagePath);

    if (anonymousDownload.ok) {
      throw new Error("Anonymous request retrieved the private Storage fixture.");
    }

    console.log("PASS anonymous direct Storage download is denied");

    const signedUrlResponse = await apiRequest(`/storage/v1/object/sign/student-verification/${documentPath}`, unverifiedId, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expiresIn: 60 }),
    });
    if (signedUrlResponse.ok) throw new Error("A student created a private reviewer document signed URL.");
    console.log("PASS students cannot mint verification document signed URLs");

    const deleteResponse = await apiRequest(storagePath, unverifiedId, { method: "DELETE" });
    if (deleteResponse.ok) throw new Error("A student deleted a verification document through the direct Storage API.");
    console.log("PASS students cannot delete verification files through direct Storage API");
  } finally {
    const cleanupResponse = await trustedStorageRequest(storagePath, { method: "DELETE" });
    if (!cleanupResponse.ok) throw new Error("Could not remove the synthetic private Storage fixture after the test.");
  }

  const removedObjectResponse = await apiRequest(storagePath, unverifiedId);

  if (removedObjectResponse.ok) {
    throw new Error("Synthetic Storage fixture remained available after cleanup.");
  }

  console.log("PASS synthetic private image is removed after the test");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Local REST security test failed.");
  process.exitCode = 1;
});

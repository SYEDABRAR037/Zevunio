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

if (
  apiUrl.protocol !== "http:" ||
  !["127.0.0.1", "localhost"].includes(apiUrl.hostname) ||
  apiUrl.port !== "54321"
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
  const feedPath = "/rest/v1/active_opportunities?select=id";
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
  const verifiedRows = await readRows(await apiRequest(feedPath, verifiedId));

  if (verifiedRows.length !== 2) {
    throw new Error("Verified student REST feed did not return the two expected active fixtures.");
  }

  console.log("PASS verified student REST feed returns two active rows");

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

  if (verificationRows.length !== 1 || verificationRows[0].status !== "pending_review") {
    throw new Error("Direct REST self-approval changed persisted verification status.");
  }

  console.log("PASS direct REST self-approval leaves verification pending");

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

  if (!crossAccountPatch.ok) {
    throw new Error(`Cross-account REST update failed with HTTP ${crossAccountPatch.status}.`);
  }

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

  const documentPath = `${unverifiedId}/synthetic-${randomUUID()}.png`;
  const storagePath = `/storage/v1/object/student-verification/${documentPath}`;
  const syntheticPng = await sharp({ create: { width: 16, height: 16, channels: 3, background: "#7165e8" } }).png().toBuffer();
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

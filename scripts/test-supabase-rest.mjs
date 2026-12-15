import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";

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

if (!localStatus.ANON_KEY || !localStatus.JWT_SECRET) {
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

  const documentPath = `${unverifiedId}/synthetic-test-document.pdf`;
  const storagePath = `/storage/v1/object/student-verification/${documentPath}`;
  const syntheticPdf = Buffer.from(
    "%PDF-1.4\n% Zevunio synthetic security fixture. Not an identity document.\n%%EOF\n",
  );
  const uploadResponse = await apiRequest(storagePath, unverifiedId, {
    method: "POST",
    headers: { "content-type": "application/pdf" },
    body: syntheticPdf,
  });

  if (!uploadResponse.ok) {
    throw new Error(`Synthetic private Storage upload failed with HTTP ${uploadResponse.status}.`);
  }

  console.log("PASS pending student uploads only the synthetic fixture tied to their verification row");

  try {
    const ownerDownload = await apiRequest(storagePath, unverifiedId);
    const ownerBytes = Buffer.from(await ownerDownload.arrayBuffer());

    if (!ownerDownload.ok || !ownerBytes.equals(syntheticPdf)) {
      throw new Error("Document owner could not retrieve the exact synthetic Storage fixture.");
    }

    console.log("PASS document owner can retrieve their own private Storage object");

    const crossAccountDownload = await apiRequest(storagePath, verifiedId);

    if (crossAccountDownload.ok) {
      throw new Error("Another verified student retrieved the private Storage fixture.");
    }

    console.log("PASS another student cannot download the private Storage object");

    const anonymousDownload = await apiRequest(storagePath);

    if (anonymousDownload.ok) {
      throw new Error("Anonymous request retrieved the private Storage fixture.");
    }

    console.log("PASS anonymous request cannot download the private Storage object");
  } finally {
    const deleteResponse = await apiRequest(storagePath, unverifiedId, { method: "DELETE" });

    if (!deleteResponse.ok) {
      throw new Error(`Could not remove the synthetic Storage fixture, HTTP ${deleteResponse.status}.`);
    }
  }

  const removedObjectResponse = await apiRequest(storagePath, unverifiedId);

  if (removedObjectResponse.ok) {
    throw new Error("Synthetic Storage fixture remained available after cleanup.");
  }

  console.log("PASS synthetic Storage object is removed after the test");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Local REST security test failed.");
  process.exitCode = 1;
});

import { createClient } from "@supabase/supabase-js";
import { expect, test } from "./qa-test";
import {
  getLocalTestCredential,
  getQaAppOrigin,
  getSyntheticOrganisationDocumentPathForTest,
  getSyntheticOrganisationIdForTest,
  getSyntheticStudentDocumentPath,
} from "./helpers";

const appOrigin = getQaAppOrigin();
const invalidSyntheticImage = {
  name: "synthetic-invalid-image.png",
  mimeType: "image/png",
  buffer: Buffer.from("SYNTHETIC INVALID IMAGE FOR AUTHORIZATION TESTS"),
};

async function signInStudent(page: import("@playwright/test").Page) {
  const student = getLocalTestCredential("student_verified");
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function signInRole(page: import("@playwright/test").Page, role: "student_verified" | "organiser_verified") {
  const credentials = getLocalTestCredential(role);
  const loginPath = role === "organiser_verified" ? "/login?next=%2Forganiser%2Fdashboard" : "/login";
  await page.goto(loginPath);
  await page.getByLabel("Email address").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(role === "student_verified" ? /\/dashboard$/ : /\/organiser\/dashboard$/);
  return credentials;
}

async function signInBearer(credentials: { email: string; password: string }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || key.startsWith("sb_secret_")) throw new Error("The isolated QA public Supabase configuration is unavailable.");
  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.auth.signInWithPassword(credentials);
  if (error || !data.session?.access_token) throw new Error("Synthetic mobile-contract authentication failed.");
  return { accessToken: data.session.access_token, supabase };
}

test("public pages include conservative browser security headers", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  const headers = response?.headers();
  expect(headers?.["x-content-type-options"]).toBe("nosniff");
  expect(headers?.["x-frame-options"]).toBe("DENY");
  expect(headers?.["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers?.["permissions-policy"]).toBe("camera=(), microphone=(), geolocation=()");
});

test("private profile, notification and referral pages return no-store responses", async ({ page }) => {
  await signInStudent(page);
  for (const route of ["/profile", "/profile/complete", "/notifications", "/referrals"]) {
    const response = await page.goto(route);
    expect(response?.status(), `${route} should resolve for a current verified synthetic student`).toBe(200);
    expect(response?.headers()["cache-control"], `${route} should not be stored`).toContain("no-store");
  }
});

test("cookie-authenticated student and organisation uploads reject cross-origin requests before reading images", async ({ page }) => {
  await signInStudent(page);
  for (const endpoint of [
    "/api/verification/student",
    "/api/verification/organisations/00000000-0000-4000-8000-000000000001",
  ]) {
    const response = await page.request.post(endpoint, {
      headers: { origin: "https://attacker.example" },
      multipart: {
        document: {
          name: "synthetic-invalid-image.png",
          mimeType: "image/png",
          buffer: Buffer.from("SYNTHETIC INVALID FILE - ORIGIN CHECK TEST"),
        },
      },
    });
    expect(response.status(), endpoint).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ message: "Request origin was not accepted." });
  }
});

test("student upload distinguishes cookie, empty/malformed Authorization, invalid bearer, and valid bearer modes", async ({ page }) => {
  const credentials = await signInRole(page, "student_verified");
  const originalDocumentPath = await getSyntheticStudentDocumentPath(credentials.email);
  const endpoint = "/api/verification/student";
  const postInvalidImage = (headers: Record<string, string> = {}) => page.request.post(endpoint, {
    headers,
    multipart: { document: invalidSyntheticImage },
  });

  expect((await postInvalidImage()).status()).toBe(403);
  expect((await postInvalidImage({ origin: "https://attacker.example" })).status()).toBe(403);
  expect((await postInvalidImage({ origin: appOrigin })).status()).toBe(400);
  expect((await postInvalidImage({ authorization: "", origin: "https://attacker.example" })).status()).toBe(403);
  expect((await postInvalidImage({ authorization: "", origin: appOrigin })).status()).toBe(401);
  expect((await postInvalidImage({ authorization: "Bearer", origin: appOrigin })).status()).toBe(401);
  expect((await postInvalidImage({ authorization: "Basic malformed", origin: appOrigin })).status()).toBe(401);
  expect((await postInvalidImage({ authorization: "Bearer not-a-real-access-token" })).status()).toBe(401);

  const mobile = await signInBearer(credentials);
  try {
    // The malformed image is rejected only after Supabase Auth validates the
    // real bearer token, without reserving or writing a Storage object.
    expect((await postInvalidImage({ authorization: `Bearer ${mobile.accessToken}` })).status()).toBe(400);
  } finally {
    await mobile.supabase.auth.signOut();
  }

  expect(await getSyntheticStudentDocumentPath(credentials.email)).toBe(originalDocumentPath);
});

test("authorised organiser cookie uploads require the trusted origin and do not mutate evidence on rejection", async ({ page }) => {
  const credentials = await signInRole(page, "organiser_verified");
  const organisationId = getSyntheticOrganisationIdForTest(credentials.email);
  const endpoint = `/api/verification/organisations/${organisationId}`;
  const originalDocumentPath = getSyntheticOrganisationDocumentPathForTest(organisationId);
  const postInvalidImage = (headers: Record<string, string> = {}) => page.request.post(endpoint, {
    headers,
    multipart: { document: invalidSyntheticImage },
  });

  expect((await postInvalidImage()).status()).toBe(403);
  expect((await postInvalidImage({ origin: "https://attacker.example" })).status()).toBe(403);
  // The synthetic file cannot be decoded, so an authorized request reaches
  // validation and returns 400 before Storage reservation or object writes.
  expect((await postInvalidImage({ origin: appOrigin })).status()).toBe(400);
  expect((await postInvalidImage({ authorization: "", origin: appOrigin })).status()).toBe(401);
  expect(getSyntheticOrganisationDocumentPathForTest(organisationId)).toBe(originalDocumentPath);
});

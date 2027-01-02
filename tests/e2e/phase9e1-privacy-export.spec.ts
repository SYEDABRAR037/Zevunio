import { expect, test } from "./qa-test";
import { getLocalTestCredential, getQaAppOrigin } from "./helpers";

async function signIn(page: import("@playwright/test").Page, role: "student_verified" | "student_other_verified") {
  const credentials = getLocalTestCredential(role);
  await page.goto("/login?next=%2Fsettings%2Fprivacy");
  await page.getByLabel("Email address").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/);
  await expect(page.getByRole("heading", { name: "Privacy and account" })).toBeVisible();
}

test("synthetic personal export is private, owner-bound and consumed once", async ({ page, browser }) => {
  test.skip(process.env.ZEVUNIO_QA_PROFILE !== "phase9e1", "The export gate is enabled only in the isolated Phase 9E.1 hosted profile.");
  const unauthorizedCleanup = await page.request.post(`${getQaAppOrigin()}/api/privacy/export-cleanup`);
  expect(unauthorizedCleanup.status()).toBe(401);
  await signIn(page, "student_verified");

  const idempotencyKey = crypto.randomUUID();
  const preparedResult = await page.evaluate(async (key) => {
    const response = await fetch("/api/privacy/export", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idempotency_key: key }),
      cache: "no-store",
    });
    return { status: response.status, headers: { cacheControl: response.headers.get("cache-control") }, body: await response.json() };
  }, idempotencyKey);
  expect(preparedResult.status).toBe(201);
  expect(preparedResult.headers.cacheControl).toContain("no-store");
  expect(preparedResult.body.status).toBe("ready");
  expect(preparedResult.body.downloadCapability).toMatch(/^[A-Za-z0-9_-]{43}$/);

  const duplicate = await page.evaluate(async (key) => {
    const response = await fetch("/api/privacy/export", {
      method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idempotency_key: key }), cache: "no-store",
    });
    return { status: response.status, body: await response.json() };
  }, idempotencyKey);
  expect(duplicate.status).toBe(200);
  expect(duplicate.body.duplicate).toBe(true);
  expect(duplicate.body.downloadCapability).toBeNull();

  const otherContext = await browser.newContext({ baseURL: getQaAppOrigin() });
  const otherPage = await otherContext.newPage();
  try {
    await signIn(otherPage, "student_other_verified");
    const crossAccount = await otherPage.evaluate(async ({ requestId, capability }) => {
      const response = await fetch(`/api/privacy/export/${encodeURIComponent(requestId)}/download`, {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ capability }), cache: "no-store",
      });
      return response.status;
    }, { requestId: preparedResult.body.requestId, capability: preparedResult.body.downloadCapability });
    expect(crossAccount).toBe(404);
  } finally {
    await otherContext.close();
  }

  const downloaded = await page.evaluate(async ({ requestId, capability }) => {
    const response = await fetch(`/api/privacy/export/${encodeURIComponent(requestId)}/download`, {
      method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ capability }), cache: "no-store",
    });
    return { status: response.status, cacheControl: response.headers.get("cache-control"), payload: await response.json() };
  }, { requestId: preparedResult.body.requestId, capability: preparedResult.body.downloadCapability });
  expect(downloaded.status).toBe(200);
  expect(downloaded.cacheControl).toContain("no-store");
  expect(downloaded.payload.schemaVersion).toBe("1.0");
  expect(downloaded.payload.data.account.id).toBeTruthy();
  expect(downloaded.payload.data.account.role).toBeUndefined();
  expect(downloaded.payload.data.profile.avatar_path).toBeUndefined();

  const replay = await page.evaluate(async ({ requestId, capability }) => {
    const response = await fetch(`/api/privacy/export/${encodeURIComponent(requestId)}/download`, {
      method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ capability }), cache: "no-store",
    });
    return response.status;
  }, { requestId: preparedResult.body.requestId, capability: preparedResult.body.downloadCapability });
  expect(replay).toBe(404);
});

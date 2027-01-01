import { expect, test } from "./qa-test";
import { getLocalTestCredential } from "./helpers";

async function annotatePageState(
  page: import("@playwright/test").Page,
  testInfo: import("@playwright/test").TestInfo,
  expectedState: "student_recognition" | "recognition_review" | "access_denied",
) {
  const route = new URL(page.url()).pathname;
  const headings = (await page.locator("h1").allTextContents()).map((heading) => heading.trim().toLowerCase());
  let actualState = "other";
  if (route === "/login") actualState = "login";
  else if (expectedState === "access_denied" && route !== "/admin/ambassadors/recognition") actualState = "access_denied";
  else if (route === "/admin/ambassadors/recognition") {
    actualState = headings.includes("recognition, resources, and partnership review") ? "recognition_review" : "recognition_unavailable";
  } else if (route.startsWith("/ambassadors/") && headings.length) actualState = "student_recognition";
  else if (await page.getByRole("alert").count()) actualState = "error_state";
  testInfo.annotations.push({ type: "zevunio-route", description: route });
  testInfo.annotations.push({ type: "zevunio-expected-page-state", description: expectedState });
  testInfo.annotations.push({ type: "zevunio-actual-page-state", description: actualState });
}

async function signIn(
  page: import("@playwright/test").Page,
  role: "student_verified" | "administrator",
  testInfo: import("@playwright/test").TestInfo,
) {
  const credentials = getLocalTestCredential(role);
  const next = role === "administrator" ? "/admin/ambassadors/recognition" : "/ambassadors/achievements";
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await annotatePageState(page, testInfo, role === "administrator" ? "recognition_review" : "student_recognition");
  await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/);
  await expect(page).toHaveURL(`${new URL(page.url()).origin}${next}`);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

test("invalid public credential links disclose no identity and unsigned proxy headers cannot invoke verification", async ({ page }) => {
  await page.goto("/credentials/verify/not-a-valid-token");
  await expect(page).toHaveURL(/\/credentials\/verify\/not-a-valid-token$/);
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  await page.setExtraHTTPHeaders({ "x-real-ip": "127.0.0.1" });
  await page.goto(`/credentials/verify/${"0".repeat(64)}`);
  await expect(page.getByRole("heading", { name: "Certificate status is unavailable" })).toBeVisible();
  await expect(page.getByText(/email|phone|college|student id/i)).toHaveCount(0);
});

test("verified student recognition pages show scoped empty states with gates disabled", async ({ page }, testInfo) => {
  await signIn(page, "student_verified", testInfo);
  for (const [path, heading] of [
    ["/ambassadors/achievements", "Achievements and programme completion"],
    ["/ambassadors/certificates", "Certificates"],
    ["/ambassadors/leaderboard", "Campus Ambassador leaderboard"],
    ["/ambassadors/resources", "Marketing resources"],
    ["/ambassadors/partnerships", "Collaboration proposals"],
  ]) {
    await page.goto(path);
    await annotatePageState(page, testInfo, "student_recognition");
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    if (path === "/ambassadors/achievements") {
      await expect(page.getByText("No ambassador membership yet", { exact: true })).toBeVisible();
    }
  }
});

test("administrator recognition review is role-gated and reports every gate disabled", async ({ page, browser }, testInfo) => {
  await page.goto("/admin/ambassadors/recognition");
  await expect(page).toHaveURL(/\/login/);
  await signIn(page, "student_verified", testInfo);
  await page.goto("/admin/ambassadors/recognition");
  await annotatePageState(page, testInfo, "access_denied");
  await expect(page).not.toHaveURL(/\/admin\/ambassadors\/recognition/);

  const administratorContext = await browser.newContext();
  const administratorPage = await administratorContext.newPage();
  try {
    await signIn(administratorPage, "administrator", testInfo);
    await expect(administratorPage.getByRole("heading", { name: "Recognition, resources, and partnership review" })).toBeVisible();
    await expect(administratorPage.getByText("Disabled", { exact: true })).toHaveCount(7);
    await expect(administratorPage.getByText("This status view does not activate product features.", { exact: false })).toBeVisible();
  } finally {
    await administratorContext.close();
  }
});

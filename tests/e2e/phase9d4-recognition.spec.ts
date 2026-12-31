import { expect, test } from "./qa-test";
import { getLocalTestCredential } from "./helpers";

async function signIn(page: import("@playwright/test").Page, role: "student_verified" | "administrator") {
  const credentials = getLocalTestCredential(role);
  const next = role === "administrator" ? "/admin/ambassadors/recognition" : "/ambassadors/achievements";
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

test("invalid public credential links disclose no identity and a disabled verifier remains unavailable", async ({ page }) => {
  await page.goto("/credentials/verify/not-a-valid-token");
  await expect(page).toHaveURL(/\/credentials\/verify\/not-a-valid-token$/);
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  await page.setExtraHTTPHeaders({ "x-real-ip": "127.0.0.1" });
  await page.goto(`/credentials/verify/${"0".repeat(64)}`);
  await expect(page.getByText("This certificate could not be verified", { exact: true })).toBeVisible();
  await expect(page.getByText(/email|phone|college|student id/i)).toHaveCount(0);
});

test("verified student recognition pages show scoped empty states with gates disabled", async ({ page }) => {
  await signIn(page, "student_verified");
  for (const [path, heading] of [
    ["/ambassadors/achievements", "Achievements and programme completion"],
    ["/ambassadors/certificates", "Certificates"],
    ["/ambassadors/leaderboard", "Campus Ambassador leaderboard"],
    ["/ambassadors/resources", "Marketing resources"],
    ["/ambassadors/partnerships", "Campus collaboration proposals"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    if (path === "/ambassadors/achievements") {
      await expect(page.getByText("No ambassador membership yet", { exact: true })).toBeVisible();
    }
  }
});

test("administrator recognition review is role-gated and reports every gate disabled", async ({ page, browser }) => {
  await page.goto("/admin/ambassadors/recognition");
  await expect(page).toHaveURL(/\/login/);
  await signIn(page, "student_verified");
  await page.goto("/admin/ambassadors/recognition");
  await expect(page).not.toHaveURL(/\/admin\/ambassadors\/recognition/);

  const administratorContext = await browser.newContext();
  const administratorPage = await administratorContext.newPage();
  try {
    await signIn(administratorPage, "administrator");
    await expect(administratorPage.getByRole("heading", { name: "Recognition, resources, and partnership review" })).toBeVisible();
    await expect(administratorPage.getByText("Disabled", { exact: true })).toHaveCount(7);
    await expect(administratorPage.getByText("This status view does not activate product features.", { exact: false })).toBeVisible();
  } finally {
    await administratorContext.close();
  }
});

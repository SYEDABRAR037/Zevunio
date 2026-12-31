import { expect, test } from "./qa-test";
import { getLocalTestCredential } from "./helpers";

async function signIn(page: import("@playwright/test").Page, role: "administrator" | "organiser_verified" | "student_verified") {
  const credential = getLocalTestCredential(role);
  await page.goto("/login");
  await page.getByLabel("Email address").fill(credential.email);
  await page.getByLabel("Password", { exact: true }).fill(credential.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/);
  return credential;
}

test("administrator can inspect communication settings and masked delivery history", async ({ page }) => {
  const administrator = await signIn(page, "administrator");
  await page.goto("/admin/settings/notifications");
  await expect(page.getByRole("heading", { name: "Review notification settings" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local synthetic QA" })).toBeVisible();
  await expect(page.getByText(/Brevo delivery is disabled/)).toBeVisible();
  await expect(page.getByText(/Telegram Bot API delivery is disabled by default/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect Telegram" })).toBeDisabled();
  await expect(page.getByText(/Configuration required\. Telegram linking and delivery are disabled/)).toBeVisible();
  await expect(page.getByText(/Manual click-to-chat is available only for verified, consented organisation contacts/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Open full delivery history" })).toBeVisible();
  expect(await page.locator("body").innerText()).not.toContain(administrator.email);

  await page.getByRole("link", { name: "Open full delivery history" }).click();
  await expect(page.getByRole("heading", { name: "Review delivery history" })).toBeVisible();
  await expect(page.getByText(/Recipients are masked\./)).toBeVisible();
  expect(await page.locator("body").innerText()).not.toContain(administrator.email);
});

test("organiser settings remain scoped and students cannot access review communication administration", async ({ page }) => {
  await signIn(page, "organiser_verified");
  await page.goto("/organiser/settings/notifications");
  await expect(page.getByRole("heading", { name: "Review notification settings" })).toBeVisible();
  await expect(page.getByLabel("Organisation submission and decision emails")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local synthetic QA" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open full delivery history" })).toHaveCount(0);

  await page.goto("/admin/settings/notifications/delivery");
  await expect(page).not.toHaveURL(/\/admin\/settings\/notifications\/delivery(?:[?#]|$)/);
});

test("ordinary students cannot access review communication administration", async ({ page }) => {
  await signIn(page, "student_verified");
  await page.goto("/admin/settings/notifications");
  await expect(page).not.toHaveURL(/\/admin\/settings\/notifications(?:[?#]|$)/);
});

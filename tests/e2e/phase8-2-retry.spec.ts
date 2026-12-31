import { expect, test } from "./qa-test";
import { getLocalTestCredential } from "./helpers";

async function signIn(page: import("@playwright/test").Page, role: "administrator" | "student_verified") {
  const credential = getLocalTestCredential(role);
  await page.goto("/login?next=%2Fadmin%2Fsettings%2Fnotifications%2Fdelivery");
  await page.getByLabel("Email address").fill(credential.email);
  await page.getByLabel("Password", { exact: true }).fill(credential.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/);
}

test("administrator can retry a failed synthetic review email through the guarded UI", async ({ page }) => {
  await signIn(page, "administrator");
  await page.goto("/admin/settings/notifications/delivery");
  await expect(page.getByRole("heading", { name: "Review delivery history" })).toBeVisible();
  const retry = page.getByRole("button", { name: "Retry failed delivery" }).first();
  await expect(retry).toBeVisible();
  const retryForm = retry.locator("xpath=ancestor::form");
  const retriedJobId = await retryForm.locator('input[name="job_id"]').inputValue();
  await retry.click();
  await expect(page).toHaveURL(/\/admin\/settings\/notifications\/delivery\?retried=1$/);
  await expect(page.getByRole("status").filter({ hasText: "The failed delivery was queued for a controlled retry." })).toBeVisible();
  await expect(page.getByText("pending / queued", { exact: true }).first()).toBeVisible();
  await expect(page.locator(`form:has(input[name="job_id"][value="${retriedJobId}"])`)).toHaveCount(0);
});

test("ordinary student cannot access delivery history or invoke retry controls", async ({ page }) => {
  await signIn(page, "student_verified");
  await page.goto("/admin/settings/notifications/delivery");
  await expect(page).not.toHaveURL(/\/admin\/settings\/notifications\/delivery(?:[?#]|$)/);
  await expect(page.getByRole("button", { name: "Retry failed delivery" })).toHaveCount(0);
});

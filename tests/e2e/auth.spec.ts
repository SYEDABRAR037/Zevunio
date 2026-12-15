import { expect, test } from "@playwright/test";
import { deleteSyntheticAccount, getSyntheticAccountRoles, getSyntheticProfileName, waitForAuthLink } from "./helpers";

const password = "ZevunioLocalTest2026!";
const syntheticEmail = () => `zevunio-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.invalid`;

async function registerAndConfirm(page: import("@playwright/test").Page, request: import("@playwright/test").APIRequestContext, email: string, route: string) {
  await page.goto(route);
  await page.getByLabel("Full name").fill("Synthetic Zevunio Tester");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/signup\/check-email$/);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  const confirmationUrl = await waitForAuthLink(request, email, "signup");
  await page.goto(confirmationUrl);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText(email)).toBeVisible();
}

test("public landing is responsive and keeps listings illustrative", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Your campus is just the beginning." })).toBeVisible();
  await expect(page.getByText("Illustrative interface preview. No public listings are shown here.")).toBeVisible();
  await page.screenshot({ path: "test-results/phase3a-mobile-landing.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.getByLabel("Open navigation menu").click();
  await expect(page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Opportunities" })).toBeVisible();
});

test("student confirms email, logs in, gets protected access, and recovers a password", async ({ page, request }) => {
  const email = syntheticEmail();

  try {
    await registerAndConfirm(page, request, email, "/signup/student");
    await expect(page.getByText("College verification · Not started")).toBeVisible();
    await page.screenshot({ path: "test-results/phase3a-student-dashboard.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await expect.poll(() => getSyntheticAccountRoles(email)).toEqual(["student"]);
    await expect.poll(() => getSyntheticProfileName(email)).toBe("Synthetic Zevunio Tester");

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=/);

    await page.goto("/login?next=https%3A%2F%2Fevil.invalid%2F");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page).not.toHaveURL(/evil\.invalid/);

    await page.getByRole("button", { name: "Sign out" }).click();
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Send reset instructions" }).click();
    await expect(page.getByRole("status")).toContainText("If an account uses this address");

    const recoveryUrl = await waitForAuthLink(request, email, "recovery");
    await page.goto(recoveryUrl);
    await expect(page).toHaveURL(/\/reset-password$/);
    await page.getByLabel("New password", { exact: true }).fill("ZevunioRecovered2026!");
    await page.getByLabel("Confirm new password", { exact: true }).fill("ZevunioRecovered2026!");
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(page).toHaveURL(/\/login\?passwordUpdated=1$/);

    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("ZevunioRecovered2026!");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  } finally {
    await deleteSyntheticAccount(email);
  }
});

test("organiser registration does not grant an organiser role from the account selector", async ({ page, request }) => {
  const email = syntheticEmail();

  try {
    await registerAndConfirm(page, request, email, "/signup/organiser");
    await expect.poll(() => getSyntheticAccountRoles(email)).toEqual(["student"]);
  } finally {
    await deleteSyntheticAccount(email);
  }
});

test("resend confirmation uses a generic response", async ({ page, request }) => {
  const email = syntheticEmail();

  try {
    await page.goto("/signup/student");
    await page.getByLabel("Full name").fill("Synthetic Resend Tester");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/signup\/check-email$/);

    await page.goto("/signup/resend");
    await page.getByLabel("Email address").fill(email);
    await page.waitForTimeout(1_100);
    const resendRequestedAfter = Date.now();
    await page.getByRole("button", { name: "Resend confirmation" }).click();
    await expect(page.getByRole("status")).toContainText("If a confirmation is available");

    const confirmationUrl = await waitForAuthLink(request, email, "signup", resendRequestedAfter);
    await page.goto(confirmationUrl);
    await expect(page).toHaveURL(/\/dashboard$/);
  } finally {
    await deleteSyntheticAccount(email);
  }
});

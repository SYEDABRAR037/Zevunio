import { expect, test } from "@playwright/test";
import { deleteSyntheticAccount, getSyntheticAccountRoles, getSyntheticProfileName, waitForAuthLink } from "./helpers";

const password = "ZevunioLocalTest2026!";
const syntheticEmail = () => `zevunio-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.invalid`;

async function registerAndConfirm(page: import("@playwright/test").Page, request: import("@playwright/test").APIRequestContext, email: string, route: string, expectedRoute: string) {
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
  await expect(page).toHaveURL(new RegExp(`${expectedRoute.replaceAll("/", "\\/")}$`));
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
    await registerAndConfirm(page, request, email, "/signup/student", "/onboarding/student");
    await expect(page.getByRole("heading", { name: "Start with your campus." })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "test-results/phase3b-student-onboarding.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.getByLabel("Full name").fill("Synthetic Zevunio Tester");
    await page.getByLabel("Find your college").fill("Example Fictional");
    await page.getByLabel("College", { exact: true }).selectOption("20000000-0000-4000-8000-000000000001");
    await page.getByLabel("Find your programme or branch").fill("Computer");
    await page.getByLabel("Programme or branch", { exact: true }).selectOption("21000000-0000-4000-8000-000000000001");
    await page.getByLabel("Current academic year").selectOption("3");
    await page.getByLabel("Expected graduation year").selectOption("2028");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Software", { exact: true }).check();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel(/I confirm that I am 18 or older/).check();
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page).toHaveURL(/\/verification\/status\?onboarding=complete$/);
    await expect(page.getByRole("heading", { name: "Verification status" })).toBeVisible();
    await expect(page.getByText("Not submitted", { exact: true })).toBeVisible();
    await page.goto("/onboarding/student");
    await page.getByLabel("College name").fill("Fictional Northstar College");
    await page.getByLabel("Official website").fill("https://northstar.example.invalid");
    await page.getByLabel("State or union territory").fill("Karnataka");
    await page.getByLabel("City").fill("Mysuru");
    await page.getByRole("button", { name: "Request a college listing" }).click();
    await expect(page.getByRole("status")).toContainText("won’t be added automatically");

    await page.goto("/dashboard");
    await expect(page.getByText("College verification · Not started")).toBeVisible();
    await page.screenshot({ path: "test-results/phase3b-student-dashboard.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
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
    await registerAndConfirm(page, request, email, "/signup/organiser", "/onboarding/organiser");
    await expect(page.getByRole("heading", { name: "Introduce your organisation." })).toBeVisible();
    await page.getByLabel("Organisation name").fill("Synthetic Campus Society");
    await page.getByLabel("Organisation type").selectOption("student_club");
    await page.getByLabel("Official email").fill("society@example.invalid");
    await page.getByLabel("Official website").fill("https://society.example.invalid");
    await page.getByLabel("College affiliation").selectOption("20000000-0000-4000-8000-000000000001");
    await page.getByLabel("Authorised representative").fill("Synthetic Zevunio Tester");
    await page.getByRole("button", { name: "Create organisation application" }).click();
    await expect(page).toHaveURL(/\/organiser\/dashboard\?application=created$/);
    await expect(page.getByRole("heading", { name: "Your organisation workspace." })).toBeVisible();
    await expect(page.getByText("Evidence not submitted")).toBeVisible();
    await page.screenshot({ path: "test-results/phase3b-organiser-dashboard.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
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

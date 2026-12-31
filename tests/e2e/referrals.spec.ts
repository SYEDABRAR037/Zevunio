import { expect, test } from "./qa-test";
import { getLocalTestCredential } from "./helpers";

async function signIn(page: import("@playwright/test").Page, label: Parameters<typeof getLocalTestCredential>[0]) {
  const account = getLocalTestCredential(label);
  await page.goto("/login");
  await page.getByLabel("Email address").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/);
}

test("verified student sees a private referral code, progress and share link", async ({ page }) => {
  await signIn(page, "student_verified");
  await page.goto("/referrals");
  await expect(page.getByRole("heading", { name: "Referrals and Z Points" })).toBeVisible();
  const code = (await page.getByTestId("referral-code").innerText()).trim();
  expect(code).toMatch(/^ZEV-[A-F0-9]{16}$/);
  const shareableLink = await page.getByLabel("Shareable link").inputValue();
  const parsedLink = new URL(shareableLink);
  expect(parsedLink.pathname).toBe("/signup/student");
  expect(parsedLink.searchParams.get("ref")).toBe(code);
  await page.screenshot({ path: "test-results/phase71-student-referrals.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy referral link" }).click();
  await expect(page.getByText("Referral link copied.", { exact: true })).toBeVisible();
  for (const width of [375, 390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(documentWidth, `referral page should not overflow at ${width}px`).toBeLessThanOrEqual(width);
  }

  await page.goto(shareableLink);
  await expect(page.getByLabel(/Referral code/)).toHaveValue(code);
  await expect(page.getByText("A student invited you to Zevunio. Review or change the optional referral code before creating your account.")).toBeVisible();
  await page.screenshot({ path: "test-results/phase71-signup-invitation.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
});

test("administrator can inspect referral controls while ordinary students cannot", async ({ page, browser }) => {
  await signIn(page, "administrator");
  await page.goto("/admin/referrals");
  await expect(page.getByRole("heading", { name: "Referrals and Z Points" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Referral queue" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase71-admin-referrals.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  const context = await browser.newContext();
  const studentPage = await context.newPage();
  try {
    await signIn(studentPage, "student_verified");
    await studentPage.goto("/admin/referrals");
    await expect(studentPage).not.toHaveURL(/\/admin\/referrals(?:[?#]|$)/);
    await expect(studentPage.getByRole("heading", { name: "Referral queue" })).toHaveCount(0);
  } finally {
    await context.close();
  }

  await page.goto("/admin/referrals");
  await page.getByLabel("Search referral, code or student name").fill("synthetic-no-match");
  await page.getByLabel("Status").selectOption("qualified");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/q=synthetic-no-match/);
  await expect(page).toHaveURL(/status=qualified/);
  await expect(page.getByText("No matching referrals")).toBeVisible();
});

import { expect, test } from "./qa-test";
import { getLocalTestCredential } from "./helpers";

async function signIn(page: import("@playwright/test").Page, role: "moderator" | "administrator" | "student_verified" | "organiser_verified") {
  const credentials = getLocalTestCredential(role);
  await page.goto("/login");
  await page.getByLabel("Email address").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Log in" }).click();
}

test("moderator reviews a listing, triages a report, creates a case and opens organisation oversight", async ({ page }) => {
  await signIn(page, "moderator");
  await expect(page).toHaveURL(/\/admin\/verifications$/);

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Trust and Safety" })).toBeVisible();
  const moderationLink = page.getByRole("link", { name: "Open moderation queue" });
  await expect(moderationLink).toHaveCSS("background-color", "rgb(17, 19, 34)");
  await expect(moderationLink).toHaveCSS("color", "rgb(255, 255, 255)");
  await page.screenshot({ path: "test-results/phase6-trust-safety-desktop.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  await page.goto("/admin/moderation");
  await expect(page.getByRole("heading", { name: "Moderation queue" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase6-moderation-queue.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.getByRole("link", { name: "Review details" }).first().click();
  await expect(page.getByRole("heading", { name: "Listing details" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Review signals" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Related listing candidates" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase6-opportunity-review.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  await page.goto("/admin/reports");
  await expect(page.getByRole("heading", { name: "Opportunity reports" })).toBeVisible();
  await expect(page.getByText(/Reporter identity is not included/)).toBeVisible();
  const reportCard = page.locator("article").filter({ hasText: "Synthetic report visibility and privacy check." }).first();
  await expect(reportCard).toBeVisible();
  await page.screenshot({ path: "test-results/phase6-reports.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await reportCard.getByLabel("Update visible to the reporter").fill("Synthetic public review update.");
  await reportCard.getByLabel("Confidential reviewer note").fill("Synthetic confidential moderation note.");
  await reportCard.getByRole("button", { name: "Save triage" }).click();
  await expect(page.getByRole("status")).toContainText("Report triage was saved.");

  const updatedReport = page.locator("article").filter({ hasText: "Synthetic report visibility and privacy check." }).first();
  await updatedReport.getByRole("button", { name: "Create case and associate report" }).click();
  await expect(page).toHaveURL(/\/admin\/cases\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: "Associated reports" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase6-investigation-case.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  await page.goto("/admin/cases");
  await expect(page.getByRole("heading", { name: "Moderation cases" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase6-cases.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  await page.goto("/admin/organisations");
  await expect(page.getByRole("heading", { name: "Organisations", exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/phase6-organisations.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  const organisation = page.locator("article").filter({ hasText: "Synthetic Local Verified Organisation" }).first();
  await expect(organisation).toBeVisible();
  await organisation.getByRole("link", { name: "View organisation" }).click();
  await expect(page.getByRole("heading", { name: "Synthetic Local Verified Organisation" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase6-organisation-detail.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
});

test("administrator applies organisation enforcement, reviews its appeal and lifts it separately", async ({ page, browser }) => {
  await signIn(page, "administrator");
  await expect(page).toHaveURL(/\/admin\/verifications$/);

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Trust and Safety" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase6-trust-safety-mobile.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  await page.goto("/admin/organisations");
  const organisation = page.locator("article").filter({ hasText: "Synthetic Local Verified Organisation" }).first();
  const organisationHref = await organisation.getByRole("link", { name: "View organisation" }).getAttribute("href");
  expect(organisationHref).toMatch(/^\/admin\/organisations\/[0-9a-f-]+$/);
  await organisation.getByRole("link", { name: "View organisation" }).click();
  await page.getByText("Apply organisation restriction").click();
  await page.locator('select[name="scope"]').selectOption("organisation_publish");
  await page.locator('input[name="reason_code"]').fill("qa_synthetic_review");
  await page.getByLabel("Public reason").fill("Synthetic QA organisation review restriction.");
  await page.getByLabel("Confidential reviewer rationale").fill("Synthetic QA private note.");
  await page.getByRole("button", { name: "Apply restriction" }).click();
  await expect(page).toHaveURL(/\/admin\?restricted=1$/);

  const organiserContext = await browser.newContext();
  const organiserPage = await organiserContext.newPage();
  try {
    await signIn(organiserPage, "organiser_verified");
    await expect(organiserPage).not.toHaveURL(/\/login$/);
    await organiserPage.goto("/account/restricted");
    await expect(organiserPage.getByRole("heading", { name: "Some platform access is restricted" })).toBeVisible();
    await organiserPage.screenshot({ path: "test-results/phase6-organisation-restriction.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await organiserPage.getByLabel("Request reconsideration").fill("Synthetic QA appeal requesting review of this temporary organisation restriction.");
    await organiserPage.getByRole("button", { name: "Submit appeal" }).click();
    await expect(organiserPage.getByRole("status")).toContainText("Your appeal was submitted for review.");
  } finally {
    await organiserContext.close();
  }

  await page.goto("/admin/appeals");
  await expect(page.getByRole("heading", { name: "Appeals and reconsideration" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase6-appeals.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  const appeal = page.locator("article").filter({ hasText: "Synthetic QA appeal requesting review" }).first();
  await expect(appeal).toBeVisible();
  await appeal.locator('select[name="decision"]').selectOption("overturned");
  await appeal.getByLabel("Public response").fill("Synthetic appeal accepted; restriction remains separate until independently lifted.");
  await appeal.getByLabel("Confidential reviewer note").fill("Synthetic appeal review note.");
  await appeal.getByRole("button", { name: "Record appeal decision" }).click();
  await expect(page.getByRole("status")).toContainText("Appeal decision saved.");

  await page.goto(organisationHref!);
  await expect(page.getByRole("heading", { name: "Restriction history" })).toBeVisible();
  await page.getByLabel("Reason for removal").fill("Synthetic QA review completed; lift separately.");
  await page.getByRole("button", { name: "Lift restriction" }).click();
  await expect(page).toHaveURL(/\/admin\?restriction_lifted=1$/);

  await page.goto("/admin/audit");
  await expect(page.getByRole("heading", { name: "Audit history" })).toBeVisible();
  await expect(page.getByText(/not cryptographically immutable/)).toBeVisible();
});

test("ordinary students cannot access moderator or administrator workspaces", async ({ page }) => {
  await signIn(page, "student_verified");
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/admin/moderation");
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/admin/appeals");
  await expect(page).toHaveURL(/\/dashboard$/);
});

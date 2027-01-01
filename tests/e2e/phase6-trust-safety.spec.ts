import { expect, test } from "./qa-test";
import { getLocalTestCredential } from "./helpers";

const reportQueueRegressionText = "Synthetic report queue assignment regression.";

async function signIn(page: import("@playwright/test").Page, role: "moderator" | "content_moderator" | "administrator" | "student_verified" | "organiser_verified") {
  const credentials = getLocalTestCredential(role);
  await page.goto("/login");
  await page.getByLabel("Email address").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Log in" }).click();
  // Wait for the server action and its cookie mutation before the caller
  // navigates. Otherwise page.goto can abort login and make a test look like
  // an authorization failure even though the account is valid.
  await page.waitForURL((url) => !url.pathname.endsWith("/login"), { timeout: 15_000 });
}

async function ensureSyntheticReport(browser: import("@playwright/test").Browser) {
  const context = await browser.newContext();
  const studentPage = await context.newPage();
  try {
    await signIn(studentPage, "student_verified");
    await studentPage.goto("/explore?q=Student+Innovation+Sprint");
    await studentPage.getByRole("link", { name: "[SYNTHETIC DEMO] Student Innovation Sprint" }).click();
    await studentPage.getByText("Report this opportunity").click();
    await studentPage.getByLabel("What should our reviewers check?").selectOption("other");
    await studentPage.getByLabel("More detail (optional)").fill(reportQueueRegressionText);
    await studentPage.getByRole("button", { name: "Send report" }).click();
    await expect(studentPage.getByRole("status")).toContainText(/Thank you\. Your report was recorded|already reported this concern/);
  } finally {
    await context.close();
  }
}

test("moderator reviews a listing, triages a report, creates a case and opens organisation oversight", async ({ page, browser }) => {
  await signIn(page, "moderator");
  await expect(page).toHaveURL(/\/admin\/verifications$/);

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Trust and Safety" })).toBeVisible();
  await expect(page.getByText("Trust and Safety counts could not be loaded. Reload to retry.", { exact: true })).toHaveCount(0);
  const moderationLink = page.getByRole("link", { name: "Open moderation queue", exact: true });
  await expect(moderationLink).toBeVisible();
  // Assert the resting Jade brand-ink color, not the hover color or retired midnight token.
  await page.mouse.move(0, 0);
  await expect(moderationLink).toHaveCSS("background-color", "rgb(5, 38, 31)");
  await expect(moderationLink).toHaveCSS("color", "rgb(255, 255, 255)");
  await page.screenshot({ path: "test-results/phase6-trust-safety-desktop.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  await page.goto("/admin/moderation");
  await expect(page.getByRole("heading", { name: "Moderation queue" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase6-moderation-queue.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.getByRole("link", { name: "Review details" }).first().click();
  await expect(page.getByRole("heading", { name: "Listing details" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Review signals" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Related listing review" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase6-opportunity-review.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  await ensureSyntheticReport(browser);
  await page.goto("/admin/reports");
  await expect(page.getByRole("heading", { name: "Opportunity reports" })).toBeVisible();
  await expect(page.getByText(/Reporter identity is not included/)).toBeVisible();
  const reportCard = page.locator("article").filter({ hasText: reportQueueRegressionText }).first();
  await expect(reportCard).toBeVisible();
  await page.screenshot({ path: "test-results/phase6-reports.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await reportCard.getByLabel("Update visible to the reporter").fill("Synthetic public review update.");
  await reportCard.getByLabel("Confidential reviewer note").fill("Synthetic confidential moderation note.");
  await reportCard.getByRole("button", { name: "Save triage" }).click();
  await expect(page.getByRole("status")).toContainText("Report triage and reviewer assignment were saved and audited.");

  const updatedReport = page.locator("article").filter({ hasText: reportQueueRegressionText }).first();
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

test("report queue filters are URL driven and assignment is limited to eligible reviewers", async ({ page, browser }) => {
  await signIn(page, "moderator");
  await ensureSyntheticReport(browser);
  await page.goto(`/admin/reports?q=${encodeURIComponent(reportQueueRegressionText)}`);
  const report = page.locator("article").filter({ hasText: reportQueueRegressionText }).first();
  await expect(report).toBeVisible();
  await expect(page.getByText(/1 matching report/)).toBeVisible();
  await report.getByLabel("Status").selectOption("under_investigation");
  const assignment = report.getByLabel("Assigned reviewer");
  const reviewerId = await assignment.locator("option").filter({ hasText: "Synthetic Moderator" }).first().getAttribute("value");
  expect(reviewerId).toBeTruthy();
  await assignment.selectOption(reviewerId!);
  await report.getByLabel("Update visible to the reporter").fill("Synthetic reviewer update for assignment regression.");
  await report.getByRole("button", { name: "Save triage" }).click();
  await expect(page.getByRole("status")).toContainText("reviewer assignment were saved");
  const assignedReport = page.locator("article").filter({ hasText: reportQueueRegressionText }).first();
  await expect(assignedReport).toContainText("Assigned to: Synthetic Moderator");
  await page.getByLabel("Report category").selectOption("other");
  await page.getByLabel("Sort by").selectOption("oldest");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/reason=other/);
  await expect(page.locator("article").filter({ hasText: reportQueueRegressionText })).toBeVisible();
  await expect(page.getByText(/1 matching report/)).toBeVisible();
});

test("duplicate candidates support human review without merging listings", async ({ page }) => {
  await signIn(page, "moderator");
  await page.goto("/admin/moderation/50000000-0000-4000-8000-000000000001");
  const candidate = page.locator("article").filter({ hasText: "Fictional Future Systems Hackathon Annual Edition" });
  await expect(candidate).toBeVisible();
  await expect(candidate.getByText(/Annual Edition/)).toBeVisible();
  await candidate.getByLabel("Canonical listing for a confirmed duplicate").selectOption("50000000-0000-4000-8000-000000000001");
  await candidate.getByLabel("Reviewer rationale").fill("Synthetic QA finding: separate annual editions are reviewed without merging records.");
  await candidate.getByRole("button", { name: "Confirm duplicate" }).click();
  await expect(page.getByRole("status")).toContainText("Listings and historical bookmarks remain unchanged");
  await expect(page.getByRole("heading", { name: "Fictional Future Systems Hackathon", exact: true })).toBeVisible();
  await expect(candidate).toContainText("Fictional Future Systems Hackathon Annual Edition");
  await expect(candidate).toContainText("Latest decision: confirmed duplicate");
});

test("administrator explicitly grants and revokes the verification-only reviewer capability", async ({ page, browser }) => {
  await signIn(page, "administrator");
  await page.goto("/admin/verifications/reviewers");
  await expect(page.getByRole("heading", { name: "Verification reviewer access" })).toBeVisible();
  const reviewer = page.locator("article").filter({ hasText: "Synthetic Content Moderator" });
  await expect(reviewer).toContainText("Content moderation only");
  await page.screenshot({ path: "test-results/phase6-verification-reviewers.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await reviewer.getByRole("button", { name: "Grant verification access" }).click();
  await expect(page.getByRole("status")).toContainText("Verification reviewer access was updated");

  const moderatorContext = await browser.newContext();
  const moderatorPage = await moderatorContext.newPage();
  try {
    await signIn(moderatorPage, "content_moderator");
    await moderatorPage.goto("/admin/verifications");
    await expect(moderatorPage.getByRole("heading", { name: "Verification review" })).toBeVisible();
    await moderatorPage.goto("/admin/verifications/reviewers");
    await expect(moderatorPage).not.toHaveURL(/\/admin\/verifications\/reviewers(?:\?|$)/);
  } finally {
    await moderatorContext.close();
  }

  await page.reload();
  const enabledReviewer = page.locator("article").filter({ hasText: "Synthetic Content Moderator" });
  await expect(enabledReviewer).toContainText("Verification review enabled");
  await enabledReviewer.getByRole("button", { name: "Remove verification access" }).click();
  await expect(page.getByRole("status")).toContainText("Verification reviewer access was updated");
});

test("content moderator without verification capability cannot open identity review", async ({ page }) => {
  await signIn(page, "content_moderator");
  await page.goto("/admin/verifications");
  await expect(page.getByRole("heading", { name: "Verification review" })).toHaveCount(0);
  await expect(page).not.toHaveURL(/\/admin\/verifications(?:$|\?)/);
  await page.goto("/admin/reports");
  await expect(page.getByRole("heading", { name: "Opportunity reports" })).toBeVisible();
});

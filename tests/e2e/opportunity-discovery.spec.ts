import { expect, test } from "./qa-test";
import { auditCrossAccountBookmarkApi, countSyntheticOpportunityReports, decideSyntheticSubmissionConcurrently, getLocalTestCredential, readSyntheticOpportunityReportsAs } from "./helpers";

async function submitSyntheticOpportunity(page: import("@playwright/test").Page, title: string) {
  const deadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const deadlineLocal = `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, "0")}-${String(deadline.getDate()).padStart(2, "0")}T12:00`;
  await page.goto("/opportunities/submit");
  await page.getByLabel("Opportunity title").fill(title);
  await page.getByLabel("Description").fill("A fictional listing created only to validate moderation in an isolated QA project.");
  const category = page.locator('select[name="category_id"]');
  await category.selectOption({ index: 1 });
  const categoryName = (await category.locator("option:checked").textContent())?.trim();
  if (!categoryName) throw new Error("The synthetic opportunity category catalog is empty.");
  const typeGroup = page.locator('select[name="opportunity_type_id"] optgroup').filter({ hasText: categoryName }).first();
  const typeId = await typeGroup.locator("option").first().getAttribute("value");
  if (!typeId) throw new Error("The selected category has no opportunity type fixture.");
  await page.locator('select[name="opportunity_type_id"]').selectOption(typeId);
  await page.getByLabel("Official opportunity/source URL").fill("https://event.example.invalid/qa");
  await page.getByLabel("External registration URL").fill("https://register.example.invalid/qa");
  await page.getByLabel("Registration deadline").fill(deadlineLocal);
  await page.getByLabel("Participation format").selectOption("online");
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page).toHaveURL(/\/submissions\?submitted=1$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Pending review", { exact: true })).toBeVisible();
}

test("verified student discovers, opens and saves a synthetic opportunity", async ({ page }) => {
  const student = getLocalTestCredential("student_verified");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: /Your next opportunity starts here, Synthetic/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Your next opportunity starts here/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Picked for you" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase4-opportunity-radar-desktop.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  await page.goto("/explore?q=Student+Innovation+Sprint");
  const listingTitle = "[SYNTHETIC DEMO] Student Innovation Sprint";
  await expect(page.getByRole("link", { name: listingTitle, exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/phase4-search-results.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  const today = new Date();
  const deadlineFrom = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const deadlineToDate = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
  const deadlineTo = `${deadlineToDate.getFullYear()}-${String(deadlineToDate.getMonth() + 1).padStart(2, "0")}-${String(deadlineToDate.getDate()).padStart(2, "0")}`;
  await page.goto(`/explore?q=Student+Innovation+Sprint&pricing=paid&deadline_from=${deadlineFrom}&deadline_to=${deadlineTo}`);
  await expect(page.getByRole("link", { name: listingTitle })).toBeVisible();
  await expect(page.locator('select[name="pricing"]')).toHaveValue("paid");
  await expect(page.getByLabel("Registration deadline from")).toHaveValue(deadlineFrom);
  await page.screenshot({ path: "test-results/phase4-deadline-and-paid-filters.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.getByRole("link", { name: listingTitle, exact: true }).click();
  await expect(page.getByRole("heading", { name: listingTitle })).toBeVisible();
  await expect(page.getByText("This synthetic demo listing uses a reserved placeholder domain and cannot be opened.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Registration unavailable" })).toBeDisabled();
  await page.getByText("Report this opportunity").click();
  await expect(page.getByLabel("What should our reviewers check?")).toBeVisible();
  await page.screenshot({ path: "test-results/phase4-report-form.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.getByText("Report this opportunity").click();
  await page.screenshot({ path: "test-results/phase4-opportunity-details.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  const saveButton = page.getByRole("button", { name: "Save opportunity" });
  await saveButton.click();
  await expect(page.getByRole("button", { name: "Remove from saved opportunities" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/saved");
  await expect(page.getByRole("heading", { name: listingTitle })).toBeVisible();
  await page.screenshot({ path: "test-results/phase4-saved-opportunities.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  const removeButton = page.getByRole("button", { name: "Remove from saved opportunities" });
  await removeButton.click();
  await expect(page.getByRole("heading", { name: "No saved opportunities here" })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(page.getByRole("navigation", { name: "Student discovery" }).last()).toBeVisible();
  await expect(page.getByRole("link", { name: "Explore" }).last()).toBeVisible();
  await page.screenshot({ path: "test-results/phase4-dashboard-mobile.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  await page.goto("/opportunities/submit");
  await expect(page.getByRole("heading", { name: "Submit an opportunity" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase4-student-submission-form.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.getByRole("button", { name: "Sign out" }).click();
  const reviewer = getLocalTestCredential("moderator");
  await page.goto("/login");
  await page.getByLabel("Email address").fill(reviewer.email);
  await page.getByLabel("Password", { exact: true }).fill(reviewer.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/admin\/verifications$/);
  await page.getByRole("link", { name: "Opportunity review" }).click();
  await expect(page.getByRole("heading", { name: "Student-submitted opportunities" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase4-submission-review-queue.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
});

test("two verified accounts keep bookmarks isolated through browser and REST access", async ({ page, browser }) => {
  const owner = getLocalTestCredential("student_verified");
  const secondStudent = getLocalTestCredential("student_other_verified");
  const listingTitle = "Fictional Future Systems Hackathon";
  await page.goto("/login");
  await page.getByLabel("Email address").fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(owner.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto(`/explore?q=${encodeURIComponent("Fictional Future Systems Hackathon")}`);
  await page.getByRole("link", { name: listingTitle, exact: true }).click();
  await page.locator("article").getByRole("button", { name: "Save opportunity" }).click();
  await expect(page.getByRole("button", { name: "Remove from saved opportunities" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/saved");
  await expect(page.getByRole("link", { name: listingTitle, exact: true })).toBeVisible();

  const audit = await auditCrossAccountBookmarkApi("student_other_verified", owner.email, listingTitle);
  expect(audit).toEqual({ insertDenied: true, insertErrorCode: "42501", visibleRows: 0, ownerRowsAfterDeleteAttempt: 1 });

  const secondContext = await browser.newContext();
  const secondPage = await secondContext.newPage();
  try {
    await secondPage.goto("/login");
    await secondPage.getByLabel("Email address").fill(secondStudent.email);
    await secondPage.getByLabel("Password", { exact: true }).fill(secondStudent.password);
    await secondPage.getByRole("button", { name: "Log in" }).click();
    await expect(secondPage).toHaveURL(/\/dashboard$/);
    await secondPage.goto("/saved");
    await expect(secondPage.getByRole("heading", { name: "No saved opportunities here" })).toBeVisible();
    await secondPage.goto(`/explore?q=${encodeURIComponent("Fictional Future Systems Hackathon")}`);
    await secondPage.getByRole("link", { name: listingTitle, exact: true }).click();
    await secondPage.locator("article").getByRole("button", { name: "Save opportunity" }).click();
    await expect(secondPage.getByRole("button", { name: "Remove from saved opportunities" })).toHaveAttribute("aria-pressed", "true");
    await secondPage.reload();
    await expect(secondPage.getByRole("button", { name: "Remove from saved opportunities" })).toHaveAttribute("aria-pressed", "true");
    await secondPage.goto("/saved");
    await expect(secondPage.getByRole("link", { name: listingTitle, exact: true })).toBeVisible();
  } finally {
    await secondContext.close();
  }

  await page.goto("/saved");
  await expect(page.getByRole("link", { name: listingTitle, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(owner.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/saved");
  await expect(page.getByRole("link", { name: listingTitle, exact: true })).toBeVisible();
});

test("dashboard and discovery stay within the required responsive viewports", async ({ page }) => {
  test.setTimeout(90_000);
  const student = getLocalTestCredential("student_verified");
  const widths = [375, 390, 768, 1280, 1440];
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: /Your next opportunity starts here/ })).toBeVisible();
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 375) {
      await page.screenshot({ path: "test-results/phase4-dashboard-mobile-375.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    }

  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/explore");
  await expect(page.getByRole("heading", { name: "Explore opportunities" })).toBeVisible();
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 1440) {
      await page.screenshot({ path: "test-results/phase4-explore-desktop-1440.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    }
  }
});

test("student report is persisted once when repeated, and the listing stays visible", async ({ page }) => {
  const student = getLocalTestCredential("student_verified");
  const listingTitle = "[SYNTHETIC DEMO] Student Innovation Sprint";
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/explore?q=Student+Innovation+Sprint");
  await page.getByRole("link", { name: listingTitle }).click();
  await page.getByText("Report this opportunity").click();
  await page.getByLabel("What should our reviewers check?").selectOption("broken_registration_link");
  await page.getByLabel("More detail (optional)").fill("Synthetic QA report: verify the placeholder registration link.");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Thank you. Your report was recorded. Submitting a report does not change the listing’s status.", { exact: true })).toBeVisible();
  await expect.poll(() => countSyntheticOpportunityReports(student.email, listingTitle, "broken_registration_link")).toBe(1);
  await expect.poll(async () => (await readSyntheticOpportunityReportsAs("student_verified", listingTitle)).length).toBe(1);
  await expect.poll(async () => (await readSyntheticOpportunityReportsAs("student_other_verified", listingTitle)).length).toBe(0);
  await expect.poll(async () => (await readSyntheticOpportunityReportsAs("moderator", listingTitle)).length).toBe(1);
  await expect(page.getByRole("heading", { name: listingTitle })).toBeVisible();

  await page.getByLabel("What should our reviewers check?").selectOption("broken_registration_link");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect.poll(() => countSyntheticOpportunityReports(student.email, listingTitle, "broken_registration_link")).toBe(1);
  await expect(page.getByRole("heading", { name: listingTitle })).toBeVisible();
});

test("student submission stays pending until a reviewer approves it", async ({ page }) => {
  test.setTimeout(90_000);
  const student = getLocalTestCredential("student_verified");
  const reviewer = getLocalTestCredential("moderator");
  const title = `[SYNTHETIC QA] Moderated opportunity ${Date.now()}`;
  const deadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const deadlineLocal = `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, "0")}-${String(deadline.getDate()).padStart(2, "0")}T12:00`;

  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/opportunities/submit");
  await page.getByLabel("Opportunity title").fill(title);
  await page.getByLabel("Description").fill("A fictional listing created only to validate Zevunio moderation in isolated QA.");

  const category = page.locator('select[name="category_id"]');
  await category.selectOption({ index: 1 });
  const categoryName = (await category.locator("option:checked").textContent())?.trim();
  if (!categoryName) throw new Error("The synthetic opportunity category catalog is empty.");
  const typeGroup = page.locator('select[name="opportunity_type_id"] optgroup').filter({ hasText: categoryName }).first();
  const opportunityTypeId = await typeGroup.locator("option").first().getAttribute("value");
  if (!opportunityTypeId) throw new Error("The selected category has no opportunity type fixture.");
  await page.locator('select[name="opportunity_type_id"]').selectOption(opportunityTypeId);
  await page.getByLabel("Official opportunity/source URL").fill("https://event.example.invalid/qa");
  await page.getByLabel("External registration URL").fill("https://register.example.invalid/qa");
  await page.getByLabel("Registration deadline").fill(deadlineLocal);
  await page.getByLabel("Participation format").selectOption("online");
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page).toHaveURL(/\/submissions\?submitted=1$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Pending review", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(reviewer.email);
  await page.getByLabel("Password", { exact: true }).fill(reviewer.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/admin\/verifications$/);
  await page.getByRole("link", { name: "Opportunity review" }).click();
  await expect(page.getByRole("heading", { name: "Student-submitted opportunities" })).toBeVisible();
  const listing = page.locator("li").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(listing.getByText("Pending review", { exact: true })).toBeVisible();
  await listing.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page).toHaveURL(/\/admin\/opportunity-submissions\?reviewed=1$/);
  await expect(page.getByText("The review decision was recorded.", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto(`/explore?q=${encodeURIComponent(title)}`);
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await page.goto("/submissions");
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Approved and published", { exact: true })).toBeVisible();
});

test("reviewer rejection shows feedback to the student and keeps the listing unpublished", async ({ page }) => {
  test.setTimeout(90_000);
  const student = getLocalTestCredential("student_verified");
  const reviewer = getLocalTestCredential("moderator");
  const title = `[SYNTHETIC QA] Rejected submission ${Date.now()}`;
  const note = "Synthetic review feedback: provide a clearer official event source.";
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await submitSyntheticOpportunity(page, title);

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(reviewer.email);
  await page.getByLabel("Password", { exact: true }).fill(reviewer.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/admin\/verifications$/);
  await page.getByRole("link", { name: "Opportunity review" }).click();
  const listing = page.locator("li").filter({ has: page.getByRole("heading", { name: title }) });
  await listing.getByLabel("Feedback for the submitter (optional)").fill(note);
  await listing.getByRole("button", { name: "Reject" }).click();
  await expect(page).toHaveURL(/\/admin\/opportunity-submissions\?reviewed=1$/);
  await expect(page.getByText("The review decision was recorded.", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/submissions");
  const studentListing = page.locator("li").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(studentListing.getByText("Needs attention", { exact: true })).toBeVisible();
  await expect(studentListing.getByText(`Reviewer feedback: ${note}`, { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/phase42-rejected-submission-feedback.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.goto(`/explore?q=${encodeURIComponent(title)}`);
  await expect(page.getByText("No opportunities found", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: title, exact: true })).toHaveCount(0);
});

test("moderation is row-locked, rejects stale and student decisions, and persists one final listing", async ({ page }) => {
  test.setTimeout(90_000);
  const student = getLocalTestCredential("student_verified");
  const title = `[SYNTHETIC QA] Concurrent review ${Date.now()}`;
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await submitSyntheticOpportunity(page, title);

  const result = await decideSyntheticSubmissionConcurrently(title);
  expect(result.winnerCount).toBe(1);
  expect(result.loserCount).toBe(1);
  expect(result.unauthorizedReviewDenied).toBe(true);
  expect(result.statusPreservedAfterUnauthorized).toBe(true);
  expect(result.opportunityStatus).toBe(result.submissionStatus);
  expect(["published", "rejected"]).toContain(result.submissionStatus);
  expect(result.matchingListings).toBe(1);
  expect(result.staleRetryRejected).toBe(true);
  expect(result.statusPreservedAfterRetry).toBe(true);

  await page.goto("/submissions");
  const studentListing = page.locator("li").filter({ has: page.getByRole("heading", { name: title }) });
  const expectedStatus = result.submissionStatus === "published" ? "Approved and published" : "Needs attention";
  await expect(studentListing.getByText(expectedStatus, { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/phase42-concurrent-review-final-state.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.goto(`/explore?q=${encodeURIComponent(title)}`);
  if (result.opportunityStatus === "published") {
    await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
  } else {
    await expect(page.getByText("No opportunities found", { exact: true })).toBeVisible();
  }
});

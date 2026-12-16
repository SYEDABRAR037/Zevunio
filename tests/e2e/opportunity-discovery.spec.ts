import { expect, test } from "@playwright/test";
import { getLocalTestCredential } from "./helpers";

test("verified student discovers, opens and saves a synthetic opportunity", async ({ page }) => {
  const student = getLocalTestCredential("student_verified");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: /Your next opportunity starts here/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Picked for you" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase4-opportunity-radar-desktop.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  await page.goto("/explore?q=Student+Innovation+Sprint");
  const listingTitle = "[SYNTHETIC DEMO] Student Innovation Sprint";
  await expect(page.getByRole("link", { name: listingTitle })).toBeVisible();
  await page.screenshot({ path: "test-results/phase4-search-results.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.goto("/explore?q=Student+Innovation+Sprint&pricing=paid&deadline_from=2026-12-16&deadline_to=2026-12-21");
  await expect(page.getByRole("link", { name: listingTitle })).toBeVisible();
  await expect(page.locator('select[name="pricing"]')).toHaveValue("paid");
  await expect(page.getByLabel("Registration deadline from")).toHaveValue("2026-12-16");
  await page.screenshot({ path: "test-results/phase4-deadline-and-paid-filters.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.getByRole("link", { name: listingTitle }).click();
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

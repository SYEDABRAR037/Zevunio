import { expect, test } from "./qa-test";
import { randomBytes } from "node:crypto";
import { deleteSyntheticAccount, getLocalTestCredential, waitForAuthLink } from "./helpers";

const syntheticPassword = () => `Z${randomBytes(30).toString("base64url")}9a!`;
const syntheticEmail = () => `zevunio-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.invalid`;

test("invalid login attempts are enumeration-safe and a later valid login succeeds", async ({ page }) => {
  const student = getLocalTestCredential("student_verified");
  const genericError = "We couldn’t sign you in. Check your email and password, then try again.";
  const loginButton = page.getByRole("button", { name: "Log in" });
  const submitAndWaitForResponse = async () => {
    const response = page.waitForResponse((candidate) =>
      new URL(candidate.url()).pathname === "/login" && candidate.request().method() === "POST",
    );
    await loginButton.click();
    await response;
    await expect(loginButton).toBeEnabled();
  };

  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(syntheticPassword());
  await submitAndWaitForResponse();
  const feedback = page.locator('p[role="alert"]');
  await expect(feedback).toHaveText(genericError);
  const existingAccountError = await feedback.innerText();

  await page.getByLabel("Email address").fill(syntheticEmail());
  await page.getByLabel("Password", { exact: true }).fill(syntheticPassword());
  await submitAndWaitForResponse();
  await expect(feedback).toHaveText(genericError);
  await expect(feedback).toHaveText(existingAccountError);
  await expect(page).toHaveURL(/\/login$/);

  const emailInput = page.getByLabel("Email address");
  const passwordInput = page.getByLabel("Password", { exact: true });
  await emailInput.fill(student.email);
  await passwordInput.fill(student.password);
  await expect(emailInput).toHaveValue(student.email);
  await expect(passwordInput).toHaveValue(student.password);
  await loginButton.click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("duplicate registration and a new registration show the same neutral confirmation", async ({ page }) => {
  test.setTimeout(90_000);
  const existing = getLocalTestCredential("student_verified");
  const newEmail = syntheticEmail();
  const password = syntheticPassword();

  async function submitAndReadConfirmation(email: string) {
    await page.goto("/signup/student");
    await page.getByLabel("Full name").fill("Synthetic Signup Probe");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/signup\/check-email$/);
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await expect(page.getByTestId("confirmation-email")).toHaveText(email);
    const pageText = (await page.locator("main").innerText()).replaceAll(email, "<email>").replace(/\s+/g, " ").trim();
    expect(pageText).toContain("If a confirmation is available for this address");
    expect(pageText).not.toContain("We received your sign-up request");
    return pageText;
  }

  try {
    const duplicateResponse = await submitAndReadConfirmation(existing.email);
    await page.screenshot({ path: "test-results/phase42-duplicate-neutral-confirmation.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    const newResponse = await submitAndReadConfirmation(newEmail);
    expect(duplicateResponse).toBe(newResponse);
  } finally {
    await deleteSyntheticAccount(newEmail);
  }
});

test("academic onboarding exposes the six standard years and dependent course branches", async ({ page, request }) => {
  test.setTimeout(150_000);
  const email = syntheticEmail();
  const password = syntheticPassword();
  try {
    await page.goto("/signup/student");
    await page.getByLabel("Full name").fill("Synthetic Academic Catalog Tester");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/signup\/check-email$/);
    const confirmation = await waitForAuthLink(request, email, "signup");
    await page.goto(confirmation);
    await expect(page).toHaveURL(/\/onboarding\/student$/);
    await expect(page.getByLabel("Full name (required)")).toHaveValue("Synthetic Academic Catalog Tester");

    const academicYear = page.getByLabel("Current class or academic year (required)");
    const standardYears = await academicYear.locator("option").evaluateAll((options) =>
      options.map((option) => (option as HTMLOptionElement).value).filter((value) => value !== ""),
    );
    expect(standardYears).toEqual(["class_11", "class_12", "year_1", "year_2", "year_3", "year_4"]);
    await academicYear.selectOption("class_11");
    await expect(page.getByText("School or junior college (required)", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Search higher-secondary streams")).toBeVisible();
    await page.getByLabel("Search higher-secondary streams").fill("Science");
    await page.getByRole("option", { name: /^Science/ }).click();
    await expect(page.getByLabel("Expected completion year (required)")).toBeVisible();
    await page.screenshot({ path: "test-results/phase42-class-11-stream.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await academicYear.selectOption("class_12");
    await expect(page.getByLabel("Search higher-secondary streams")).toBeVisible();
    await page.getByLabel("Search higher-secondary streams").fill("Other");
    await page.getByRole("option", { name: /^Other stream/ }).click();
    await expect(page.getByLabel("Your stream (required)")).toBeVisible();
    await page.getByLabel("Your stream (required)").fill("Synthetic Interdisciplinary Stream");
    await page.screenshot({ path: "test-results/phase42-class-12-stream.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

    await academicYear.selectOption("year_1");
    const institution = page.getByLabel("Search schools, colleges and institutions");
    await institution.fill("Example Fictional Institute");
    await page.getByRole("option", { name: /Example Fictional Institute.*Bengaluru.*Karnataka/ }).click();

    const course = page.getByLabel("Search academic courses and degrees");
    const branch = page.getByLabel("Search branches and specialisations");
    const options: Array<{ query: string; branch?: string }> = [
      { query: "B.Tech", branch: "Computer Science and Engineering" },
      { query: "B.Com", branch: "Finance" },
      { query: "BBA", branch: "Marketing" },
      { query: "BCA", branch: "Application Development" },
      { query: "B.Sc", branch: "Physics" },
      { query: "BA", branch: "Economics" },
      { query: "MBBS" },
      { query: "CA" },
    ];
    for (const option of options) {
      await course.fill(option.query);
      const exactCourseOption = page.getByRole("option").filter({
        has: page.locator("span.block.font-medium").getByText(option.query, { exact: true }),
      });
      await expect(exactCourseOption).toHaveCount(1);
      await exactCourseOption.click();
      if (option.branch) {
        await expect(branch).toBeVisible();
        await branch.fill(option.branch);
        const exactBranchOption = page.getByRole("option").filter({
          has: page.locator("span.block.font-medium").getByText(option.branch, { exact: true }),
        });
        await expect(exactBranchOption).toHaveCount(1);
        await exactBranchOption.click();
      }
    }

    await course.fill("Other");
    await page.getByRole("option", { name: /^Other/ }).first().click();
    await page.getByLabel("Course or degree name (required)").fill("Synthetic Interdisciplinary Degree");
    await academicYear.selectOption("year_4");
    await expect(page.getByLabel("Expected graduation year (required)")).toHaveValue(String(new Date().getFullYear()));
    await page.screenshot({ path: "test-results/phase42-academic-course-matrix.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  } finally {
    await deleteSyntheticAccount(email);
  }
});

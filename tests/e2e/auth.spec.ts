import { expect, test } from "@playwright/test";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { deleteSyntheticAccount, getLocalTestCredential, getSyntheticAccountRoles, getSyntheticProfileName, getSyntheticStudentDocumentPath, syntheticStorageObjectExists, waitForAuthLink } from "./helpers";

const syntheticPassword = () => `Z${randomBytes(30).toString("base64url")}9a!`;
const syntheticEmail = () => `zevunio-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.invalid`;

async function createSyntheticEvidence(label: string) {
  const image = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
    <rect width="640" height="400" rx="24" fill="#f7f8fc"/>
    <rect x="22" y="22" width="596" height="356" rx="18" fill="none" stroke="#7165e8" stroke-width="4"/>
    <text x="320" y="174" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#111322">${label}</text>
    <text x="320" y="226" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="#475569">SYNTHETIC TEST IMAGE · NOT A REAL ID</text>
  </svg>`);
  return sharp(image).png().toBuffer();
}

async function registerAndConfirm(page: import("@playwright/test").Page, request: import("@playwright/test").APIRequestContext, email: string, password: string, route: string, expectedRoute: string) {
  await page.goto(route);
  await page.getByLabel("Full name").fill("Synthetic Zevunio Tester");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/signup\/check-email$/);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(page.getByTestId("confirmation-email")).toHaveText(email);
  await expect(page.getByRole("link", { name: "Open local Mailpit" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const accountKind = route.endsWith("organiser") ? "organiser" : "student";
  await page.screenshot({ path: `test-results/phase3.1-${accountKind}-check-email.png`, fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await expect(page.getByRole("link", { name: /Entered the wrong email/ })).toBeVisible();
  await page.getByRole("link", { name: /Entered the wrong email/ }).click();
  await expect(page).toHaveURL(route);
  await expect(page.getByLabel("Email address")).toHaveValue(email);
  await page.goBack();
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

test("invalid sign-up input stays on the form and shows an error", async ({ page }) => {
  await page.goto("/signup/student");
  await page.getByLabel("Full name").fill("Synthetic Sign-up Tester");
  await page.getByLabel("Email address").fill(syntheticEmail());
  await page.getByLabel("Password", { exact: true }).fill(syntheticPassword());
  await page.getByLabel("Confirm password").fill(syntheticPassword());
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("The passwords don’t match.", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/signup\/student$/);
  await expect(page.getByRole("heading", { name: "Check your email" })).toHaveCount(0);
});

test("student confirms email, logs in, gets protected access, and recovers a password", async ({ page, request }) => {
  test.setTimeout(60_000);
  const email = syntheticEmail();
  const password = syntheticPassword();
  const recoveredPassword = syntheticPassword();

  try {
    await registerAndConfirm(page, request, email, password, "/signup/student", "/onboarding/student");
    await expect(page.getByRole("heading", { name: "Start with your campus." })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "test-results/phase3b-student-onboarding.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.getByLabel("Full name").fill("Synthetic Zevunio Tester");
    await page.getByLabel("Search colleges and institutions").fill("Example Fictional");
    await page.getByRole("option", { name: /Example Fictional Institute/ }).click();
    await page.getByLabel("Search programmes and branches").fill("Computer");
    await page.getByRole("option", { name: /Computer Science/ }).click();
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
    const oversizedUpload = await page.request.post("/api/verification/student", {
      multipart: { document: { name: "oversized.png", mimeType: "image/png", buffer: Buffer.alloc(5 * 1024 * 1024 + 1) } },
    });
    expect(oversizedUpload.status()).toBe(413);
    await page.getByLabel("Choose an image").setInputFiles({ name: "fictional-test-image.png", mimeType: "image/png", buffer: Buffer.from("not a decoded image") });
    await page.getByRole("button", { name: "Send for manual review" }).click();
    await expect(page.getByText("The selected file is not a readable image.")).toBeVisible();
    const syntheticPng = await createSyntheticEvidence("FICTIONAL STUDENT EVIDENCE");
    await page.getByLabel("Choose an image").setInputFiles({ name: "fictional-test-image.png", mimeType: "image/png", buffer: syntheticPng });
    await expect(page.getByAltText("Local preview of the selected verification image")).toBeVisible();
    await page.getByRole("button", { name: "Send for manual review" }).click();
    await expect(page.getByText("Your verification request is awaiting review.", { exact: true })).toBeVisible();
    await expect(page.getByText("Under review", { exact: true })).toBeVisible();
    const previousDocumentPath = await getSyntheticStudentDocumentPath(email);
    if (!previousDocumentPath) throw new Error("The synthetic student upload was not recorded.");
    await page.goto("/onboarding/student");
    await page.getByRole("button", { name: /Can’t find your college\?/ }).click();
    await page.getByLabel("Institution name (required)").fill("Fictional Northstar College");
    await page.getByLabel("Official website").fill("https://northstar.example.invalid");
    await page.getByLabel("State or union territory (required)").fill("Karnataka");
    await page.getByLabel("City (required)").fill("Mysuru");
    await page.getByRole("button", { name: "Submit institution request" }).click();
    await expect(page.getByText(/Status: pending review.*won’t be added automatically/)).toBeVisible();

    await page.goto("/dashboard");
    await expect(page.getByText("College verification · Under review")).toBeVisible();
    await page.screenshot({ path: "test-results/phase3b-student-dashboard.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await expect.poll(() => getSyntheticAccountRoles(email)).toEqual(["student"]);
    await expect.poll(() => getSyntheticProfileName(email)).toBe("Synthetic Zevunio Tester");

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");

    const reviewer = getLocalTestCredential("moderator");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(reviewer.email);
    await page.getByLabel("Password", { exact: true }).fill(reviewer.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/admin/verifications");
    const studentApplication = page.locator("li").filter({ hasText: "Synthetic Zevunio Tester" }).first();
    await expect(studentApplication.getByRole("heading", { name: "Synthetic Zevunio Tester" })).toBeVisible();
    await expect.poll(() => studentApplication.locator("img").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(640);
    await page.screenshot({ path: "test-results/phase3c-review-queue.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await studentApplication.getByLabel("Reason for rejection").selectOption("details_mismatch");
    await studentApplication.getByRole("button", { name: "Reject request" }).click();
    await expect(page.getByText("The verification decision was saved.", { exact: true })).toBeVisible();

    await page.goto("/admin/college-requests");
    const institutionRequest = page.locator("li").filter({ hasText: "Fictional Northstar College" }).first();
    await expect(institutionRequest.getByRole("heading", { name: "Fictional Northstar College" })).toBeVisible();
    await institutionRequest.getByRole("button", { name: "Reject request" }).click();
    await expect(page.getByText("The institution request decision was saved.", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fictional Northstar College" })).toHaveCount(0);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
    await page.goto("/verification/status");
    await expect(page.getByText("Needs an update", { exact: true })).toBeVisible();
    await page.getByLabel("Choose an image").setInputFiles({ name: "fictional-resubmission.png", mimeType: "image/png", buffer: syntheticPng });
    await page.getByRole("button", { name: "Send for manual review" }).click();
    await expect(page.getByText("Your verification request is awaiting review.", { exact: true })).toBeVisible();
    const currentDocumentPath = await getSyntheticStudentDocumentPath(email);
    expect(currentDocumentPath).not.toBe(previousDocumentPath);
    expect(await syntheticStorageObjectExists("student-verification", previousDocumentPath)).toBe(false);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(reviewer.email);
    await page.getByLabel("Password", { exact: true }).fill(reviewer.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/admin/verifications");
    const resubmittedApplication = page.locator("li").filter({ hasText: "Synthetic Zevunio Tester" }).first();
    await expect(resubmittedApplication.getByRole("heading", { name: "Synthetic Zevunio Tester" })).toBeVisible();
    await expect.poll(() => resubmittedApplication.locator("img").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(640);
    const resubmittedDocumentUrl = await resubmittedApplication.locator("img").getAttribute("src");
    await resubmittedApplication.getByLabel(/I compared the submitted image/).check();
    await resubmittedApplication.getByRole("button", { name: "Approve for one year" }).click();
    await expect(page.getByText("The verification decision was saved.", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
    await page.goto("/verification/status");
    await expect(page.getByText("Verified", { exact: true })).toBeVisible();
    if (!resubmittedDocumentUrl) throw new Error("Reviewer image route was not rendered.");
    expect((await page.request.get(resubmittedDocumentUrl)).status()).toBe(404);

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
    await expect(page.getByText(/If an account uses this address/)).toBeVisible();

    const recoveryUrl = await waitForAuthLink(request, email, "recovery");
    await page.goto(recoveryUrl);
    await expect(page).toHaveURL(/\/reset-password$/);
    await page.getByLabel("New password", { exact: true }).fill(recoveredPassword);
    await page.getByLabel("Confirm new password", { exact: true }).fill(recoveredPassword);
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(page).toHaveURL(/\/login\?passwordUpdated=1$/);

    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(recoveredPassword);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  } finally {
    await deleteSyntheticAccount(email);
  }
});

test("organiser registration does not grant an organiser role from the account selector", async ({ page, request }) => {
  test.setTimeout(60_000);
  const email = syntheticEmail();
  const password = syntheticPassword();

  try {
    await registerAndConfirm(page, request, email, password, "/signup/organiser", "/onboarding/organiser");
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
    const syntheticPng = await createSyntheticEvidence("FICTIONAL ORGANISER EVIDENCE");
    await page.getByLabel("Choose an image").setInputFiles({ name: "fictional-organisation-evidence.png", mimeType: "image/png", buffer: syntheticPng });
    await page.getByRole("button", { name: "Send evidence for review" }).click();
    await expect(page.getByText("Organisation evidence is awaiting review.", { exact: true })).toBeVisible();
    await expect.poll(() => getSyntheticAccountRoles(email)).toEqual(["student"]);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");
    const reviewer = getLocalTestCredential("moderator");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(reviewer.email);
    await page.getByLabel("Password", { exact: true }).fill(reviewer.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/admin/verifications");
    const organisationApplication = page.locator("li").filter({ hasText: "Synthetic Campus Society" }).first();
    await expect(organisationApplication.getByRole("heading", { name: "Synthetic Campus Society" })).toBeVisible();
    await expect.poll(() => organisationApplication.locator("img").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(640);
    await organisationApplication.getByRole("button", { name: "Approve for one year" }).click();
    await expect(page.getByText("The verification decision was saved.", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
    await page.goto("/organiser/dashboard");
    await expect(page.getByText("Verified", { exact: true })).toBeVisible();
  } finally {
    await deleteSyntheticAccount(email);
  }
});

test("ordinary students cannot open the verification reviewer queue", async ({ page }) => {
  const student = getLocalTestCredential("student_unverified");
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/admin/verifications");
  await expect(page).toHaveURL(/\/login\?next=/);
  await expect(page.getByRole("heading", { name: "Log in to Zevunio" })).toBeVisible();
  await expect(page.getByText("Verification review", { exact: true })).toHaveCount(0);
  await page.goto("/admin/college-requests");
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("programme request API rejects cross-origin and anonymous submissions", async ({ request }) => {
  const appOrigin = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://127.0.0.1:3000").origin;
  const url = `${appOrigin}/api/onboarding/programme-requests`;
  const data = {
    collegeId: "10000000-0000-4000-8000-000000000001",
    programmeName: "Synthetic Unauthorised Programme",
    discipline: "science",
  };
  const crossOrigin = await request.post(url, {
    headers: { Origin: "https://untrusted.example.invalid" },
    data,
  });
  expect(crossOrigin.status()).toBe(403);

  const anonymous = await request.post(url, {
    headers: { Origin: appOrigin },
    data,
  });
  expect(anonymous.status()).toBe(401);
});

test("unverified students can search the directory and resume a saved onboarding draft", async ({ page }) => {
  test.setTimeout(60_000);
  const student = getLocalTestCredential("student_unverified");
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/onboarding/student");

  const collegeSearch = page.getByLabel("Search colleges and institutions");
  await collegeSearch.fill("Army Institute of Technology");
  await expect(page.getByRole("option", { name: /Army Institute of Technology/ })).toBeVisible();
  await collegeSearch.fill("AIT");
  await expect(page.getByRole("option", { name: /Army Institute of Technology/ })).toBeVisible();
  await collegeSearch.fill("Pune");
  await expect(page.getByRole("option", { name: /Army Institute of Technology/ })).toBeVisible();
  await collegeSearch.fill("Army Institute of Technology");
  await expect(page.getByRole("option", { name: /^Army Institute of Technology/ })).toBeVisible();
  await page.screenshot({ path: "test-results/phase3.1-college-search-army-institute.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await collegeSearch.fill("No Institution With This Name 58431");
  await expect(page.getByText(/No matching results/)).toBeVisible();

  await page.route("**/api/onboarding/colleges**", (route) => route.abort());
  await collegeSearch.fill("Network Failure Search");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.unroute("**/api/onboarding/colleges**");

  await collegeSearch.fill("Army Institute of Technology");
  await page.getByRole("option", { name: /Army Institute of Technology/ }).click();
  const programmeSearch = page.getByLabel("Search programmes and branches");
  await programmeSearch.fill("Synthetic Physics and Astronomy Programme");
  await expect(page.getByText(/No matching results/)).toBeVisible();
  const programmeRequestToggle = page.getByRole("button", { name: "Can’t find your programme? Request it for review." });
  await programmeRequestToggle.click();
  await expect(page.locator("#programme-request-form")).toBeVisible();
  await page.screenshot({ path: "test-results/phase3.1-programme-request.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.locator("#programme_request_discipline").selectOption("science", { timeout: 3_000 });
  const programmeRequestSubmit = page.getByRole("button", { name: "Submit programme request" });
  await programmeRequestSubmit.scrollIntoViewIfNeeded();
  await programmeRequestSubmit.click();
  await expect(page.getByRole("status").filter({ hasText: "Programme request submitted for reviewer checks" })).toBeVisible();

  await programmeSearch.fill("Bachelor of Commerce");
  await page.getByRole("option", { name: /Bachelor of Commerce/ }).click();
  await expect(page.getByText(/General programme directory\. Confirm your programme/)).toBeVisible();
  await page.getByLabel("Full name").fill("Fictional Directory Student");
  await page.getByLabel("Current academic year (required)").selectOption("1");
  await page.getByLabel("Expected graduation year (required)").selectOption(String(new Date().getFullYear() + 4));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Progress saved" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Choose what you want to explore" })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Search colleges and institutions")).toHaveValue("Army Institute of Technology");
  await expect(page.getByLabel("Search programmes and branches")).toHaveValue("Bachelor of Commerce");
  await expect(page.getByLabel("Current academic year (required)")).toHaveValue("1");

  await page.getByRole("button", { name: "Sign out" }).click();
  const reviewer = getLocalTestCredential("moderator");
  await page.goto("/login");
  await page.getByLabel("Email address").fill(reviewer.email);
  await page.getByLabel("Password", { exact: true }).fill(reviewer.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/admin/college-requests");
  const programmeRequest = page.locator("section[aria-labelledby='programme-request-heading'] li").filter({ hasText: "Synthetic Physics and Astronomy Programme" });
  await expect(programmeRequest.getByRole("heading", { name: "Synthetic Physics and Astronomy Programme" })).toBeVisible();
  await programmeRequest.getByRole("button", { name: "Reject request" }).click();
  await expect(page.getByText("The programme request decision was saved.", { exact: true })).toBeVisible();
});

test("resend confirmation uses a generic response", async ({ page, request }) => {
  const email = syntheticEmail();
  const password = syntheticPassword();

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
    await expect(page.getByText(/If a confirmation is available/)).toBeVisible();

    const confirmationUrl = await waitForAuthLink(request, email, "signup", resendRequestedAfter);
    await page.goto(confirmationUrl);
    await expect(page).toHaveURL(/\/onboarding\/student$/);
  } finally {
    await deleteSyntheticAccount(email);
  }
});

import { expect, test } from "./qa-test";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { deleteSyntheticAccount, getLocalTestCredential, getQaAppOrigin, getSyntheticAccountRoles, getSyntheticProfileName, getSyntheticProfilePhotoPath, getSyntheticStudentDocumentPath, syntheticStorageObjectExists, waitForAuthLink } from "./helpers";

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

async function createSyntheticAvatar() {
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">
    <rect width="640" height="640" rx="320" fill="#ece9ff"/><circle cx="320" cy="320" r="235" fill="#7165e8"/>
    <path d="M200 432c18-79 61-118 120-118s102 39 120 118" fill="#fff"/><circle cx="320" cy="236" r="70" fill="#fff"/>
    <text x="320" y="555" text-anchor="middle" font-family="Arial,sans-serif" font-size="42" font-weight="700" fill="#111322">TEST</text>
  </svg>`)).png().toBuffer();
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
  const mailpitShortcut = page.getByRole("link", { name: "Open local Mailpit" });
  if (process.env.ZEVUNIO_QA_MODE === "1") {
    // The isolated QA suite uses a production-mode server. Mailpit is tested
    // directly through its local API, and its development shortcut stays out
    // of production-rendered pages.
    await expect(mailpitShortcut).toHaveCount(0);
  } else {
    await expect(mailpitShortcut).toBeVisible();
  }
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
  test.setTimeout(180_000);
  const email = syntheticEmail();
  const password = syntheticPassword();
  const recoveredPassword = syntheticPassword();

  try {
    await registerAndConfirm(page, request, email, password, "/signup/student", "/onboarding/student");
    await expect(page.getByRole("heading", { name: "Start with your campus." })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "test-results/phase3b-student-onboarding.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await expect(page.getByLabel("Full name")).toHaveValue("Synthetic Zevunio Tester");
    const institutionSearch = page.getByLabel("Search schools, colleges and institutions");
    await institutionSearch.fill("Fictional Northstar College");
    await page.getByRole("option", { name: "Other — Add my institution" }).click();
    await page.getByLabel("Institution name (required)").fill("Fictional Northstar College");
    await page.getByLabel("Institution type (required)").selectOption("college");
    const stateSearch = page.getByRole("combobox", { name: "State or union territory (required)" });
    await stateSearch.fill("Karnataka");
    await page.getByRole("option", { name: /Karnataka.*State/ }).click();
    await page.getByLabel("City or town (required)").fill("Mysuru");
    await page.getByLabel("Official website (optional)").fill("https://northstar.example.invalid");
    await expect(page.getByText(/saved only on your unverified profile/)).toBeVisible();
    await page.getByLabel("Current class or academic year (required)").selectOption("class_12");
    await expect(page.getByLabel("Expected completion year (required)")).toHaveValue(String(new Date().getFullYear()));
    await page.screenshot({ path: "test-results/phase3.2-class-12-and-other-institution.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.getByLabel("Search higher-secondary streams").fill("PCM");
    await page.getByRole("option", { name: /^PCM Science/ }).click();
    await expect(page.getByLabel("Expected completion year (required)")).toHaveValue(String(new Date().getFullYear()));
    await page.screenshot({ path: "test-results/phase3.2-stream-selection.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Search interests").fill("Software Development");
    await page.getByRole("button", { name: "Software Development", exact: true }).click();
    await page.getByLabel("Other interest · Add one not listed").fill("Community Gardening");
    await page.getByRole("button", { name: "Add interest" }).click();
    await expect(page.getByRole("button", { name: "Remove custom interest Community Gardening" })).toBeVisible();
    await page.getByRole("checkbox", { name: /Explore Everything/ }).check();
    await page.screenshot({ path: "test-results/phase3.3b-interest-selection.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel(/I confirm that I am 18 or older/).check();
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page).toHaveURL(/\/verification\/status\?onboarding=complete$/);
    await expect(page.getByRole("heading", { name: "Verify your student affiliation." })).toBeVisible();
    await expect(page.getByText("Not submitted", { exact: true }).first()).toBeVisible();
    const oversizedUpload = await page.request.post("/api/verification/student", {
      headers: { origin: getQaAppOrigin() },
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
    await expect(page.getByText("Under review", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "You’re almost there!" })).toBeVisible();
    await page.screenshot({ path: "test-results/phase3.3b-pending-verification.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.route("**/api/verification/status", (route) => route.abort());
    await page.getByRole("button", { name: "Check verification status" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "We couldn’t refresh your status." })).toBeVisible();
    await page.unroute("**/api/verification/status");
    await page.getByRole("button", { name: "Check verification status" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Your verification status is up to date." })).toBeVisible();
    const previousDocumentPath = await getSyntheticStudentDocumentPath(email);
    if (!previousDocumentPath) throw new Error("The synthetic student upload was not recorded.");
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/verification\/status$/);
    await expect(page.getByText("Under review", { exact: true }).first()).toBeVisible();
    await expect.poll(() => getSyntheticAccountRoles(email)).toEqual(["student"]);
    await expect.poll(() => getSyntheticProfileName(email)).toBe("Synthetic Zevunio Tester");

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");

    const reviewer = getLocalTestCredential("moderator");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(reviewer.email);
    await page.getByLabel("Password", { exact: true }).fill(reviewer.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/admin\/verifications$/);
    await page.goto("/admin/verifications");
    const studentApplication = page.locator("li").filter({ hasText: "Synthetic Zevunio Tester" }).first();
    await expect(studentApplication.getByRole("heading", { name: "Synthetic Zevunio Tester" })).toBeVisible();
    await expect.poll(() => studentApplication.locator("img").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(640);
    await page.screenshot({ path: "test-results/phase3c-review-queue.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await studentApplication.getByLabel("Reason for rejection").selectOption("details_mismatch");
    await studentApplication.getByRole("button", { name: "Reject request" }).click();
    await expect(page.getByText("The verification decision was saved.", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/verification\/status$/);
    await expect(page.getByText(`Signed in as ${email}`)).toHaveCount(0);
    await page.goto("/verification/status");
    await expect(page.getByText("Needs an update", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your verification needs attention." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Verification updates" })).toBeVisible();
    await page.screenshot({ path: "test-results/phase3.3b-rejected-verification.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Your verification notifications are marked as read." })).toBeVisible();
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
    await expect(page).toHaveURL(/\/admin\/verifications$/);
    await page.goto("/admin/verifications");
    const resubmittedApplication = page.locator("li").filter({ hasText: "Synthetic Zevunio Tester" }).first();
    await expect(resubmittedApplication.getByRole("heading", { name: "Synthetic Zevunio Tester" })).toBeVisible();
    await expect(resubmittedApplication.getByText("Student-entered institution · unverified")).toBeVisible();
    await expect(resubmittedApplication.getByText("Class 12", { exact: true })).toBeVisible();
    await expect.poll(() => resubmittedApplication.locator("img").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(640);
    const resubmittedDocumentUrl = await resubmittedApplication.locator("img").getAttribute("src");
    await resubmittedApplication.getByLabel("Create a sourced directory record from the reviewed details").check();
    await resubmittedApplication.getByLabel("Official source URL (required)").fill("https://example.invalid/synthetic-northstar-source");
    await resubmittedApplication.getByLabel(/I compared the submitted image/).check();
    await resubmittedApplication.getByRole("button", { name: "Approve for one year" }).click();
    await expect(page.getByText("The verification decision was saved.", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/profile\/complete$/);
    await expect(page.getByRole("heading", { name: "Complete your profile" })).toBeVisible();
    await page.goto("/verification/status");
    await expect(page.getByRole("heading", { name: "You’re verified!", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Complete your profile" })).toHaveAttribute("href", "/profile/complete");
    await page.screenshot({ path: "test-results/phase3.3b-approved-incomplete-profile-live.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.goto("/profile/complete");
    await expect(page.getByRole("heading", { name: "Complete your profile" })).toBeVisible();
    await page.screenshot({ path: "test-results/phase3.3a-profile-personal.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.getByLabel("Upload a JPEG, PNG or WebP profile photo").setInputFiles({ name: "malformed.png", mimeType: "image/png", buffer: Buffer.from("not a decoded image") });
    await expect(page.getByText("This file is not a readable image.")).toBeVisible();
    await page.getByLabel("Upload a JPEG, PNG or WebP profile photo").setInputFiles({ name: "synthetic-profile-avatar.png", mimeType: "image/png", buffer: await createSyntheticAvatar() });
    await expect(page.getByText("Your profile photo has been securely saved.")).toBeVisible();
    await page.screenshot({ path: "test-results/phase3.3a-profile-photo-upload.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.getByLabel("About Me · Required").fill("I enjoy learning, building ideas with other students and discovering new opportunities.");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Academics and skills" })).toBeVisible();
    await page.getByLabel("Search skills").fill("Python");
    await page.getByRole("button", { name: "Python", exact: true }).click();
    await page.getByLabel("Other interest · Add one not listed").fill("Student Research Collaboration");
    await page.getByRole("button", { name: "Add interest" }).click();
    await expect(page.getByRole("button", { name: "Remove custom interest Student Research Collaboration" })).toBeVisible();
    await page.screenshot({ path: "test-results/phase3.3b-profile-interest-editing.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.screenshot({ path: "test-results/phase3.3a-profile-academics-skills.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Social profiles" })).toBeVisible();
    await page.getByLabel("LinkedIn profile URL · Required").fill("https://www.linkedin.com/in/synthetic-zevunio-student");
    await page.getByLabel("Instagram profile URL · Required").fill("https://www.instagram.com/synthetic_zevunio_student/");
    await page.getByLabel("GitHub profile URL · Required").fill("https://github.com/synthetic-zevunio-student");
    await page.screenshot({ path: "test-results/phase3.3a-profile-social-links.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Review your profile" })).toBeVisible();
    await page.screenshot({ path: "test-results/phase3.3a-profile-review.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.getByRole("button", { name: "Complete profile" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: /Your next opportunity starts here, Synthetic/ })).toBeVisible();
    await expect(page.getByText("Synthetic Zevunio Tester", { exact: true })).toBeVisible();
    await expect(page.getByAltText("Your profile photograph")).toBeVisible();
    await page.screenshot({ path: "test-results/phase3.3a-student-dashboard.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    const profilePhotoPath = await getSyntheticProfilePhotoPath(email);
    if (!profilePhotoPath) throw new Error("The synthetic profile photo path was not persisted.");
    expect(await syntheticStorageObjectExists("student-profile-photos", profilePhotoPath)).toBe(true);
    expect((await page.request.get("/api/profile-photo?userId=10000000-0000-4000-8000-000000000001")).status()).toBe(404);
    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
    await expect(page.getByText("Synthetic Zevunio Tester")).toBeVisible();
    await expect(page.getByText("Student Research Collaboration", { exact: true })).toBeVisible();
    await page.screenshot({ path: "test-results/phase3.3a-completed-profile.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.goto("/verification/status");
    await expect(page.getByText("Verified", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "You’re ready to explore!", level: 1 })).toBeVisible();
    await page.screenshot({ path: "test-results/phase3.3b-approved-complete-profile.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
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
    await page.goto("/profile/complete");
    const savedPhotoPath = await getSyntheticProfilePhotoPath(email);
    if (!savedPhotoPath) throw new Error("The completed synthetic profile is missing its private photo reference.");
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Remove photo" }).click();
    await expect(page.getByText("Your photo was removed. Upload a replacement before completing your profile.")).toBeVisible();
    expect(await syntheticStorageObjectExists("student-profile-photos", savedPhotoPath)).toBe(false);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/profile\/complete$/);
    await expect(page.getByText("Required", { exact: true })).toBeVisible();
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
    await page.getByLabel("Search college affiliations").fill("Example Fictional Institute");
    await page.getByRole("option", { name: /Example Fictional Institute.*Bengaluru.*Karnataka/ }).click();
    await page.getByLabel("Authorised representative").fill("Synthetic Zevunio Tester");
    await page.getByLabel("Representative role").fill("Synthetic Club Coordinator");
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
    await expect(page).toHaveURL(/\/admin\/verifications$/);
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
    await expect(page).toHaveURL(/\/verification\/status$/);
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
  await expect(page).toHaveURL(/\/verification\/status$/);
  await page.goto("/admin/verifications");
  await expect(page).toHaveURL(/\/verification\/status$/);
  await expect(page.getByText("Verification review", { exact: true })).toHaveCount(0);
  await page.goto("/admin/college-requests");
  await expect(page).toHaveURL(/\/verification\/status$/);
  await page.goto("/admin/students");
  await expect(page).toHaveURL(/\/verification\/status$/);
  await expect(page.getByRole("heading", { name: "Student management" })).toHaveCount(0);
});

test("administrator can search approved students and open the audited private profile", async ({ page }) => {
  const administrator = getLocalTestCredential("administrator");
  await page.goto("/login");
  await page.getByLabel("Email address").fill(administrator.email);
  await page.getByLabel("Password", { exact: true }).fill(administrator.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/admin\/verifications$/);
  await expect(page.getByRole("link", { name: "Students" })).toBeVisible();
  await page.goto("/admin/students");
  await expect(page.getByRole("heading", { name: "Student management" })).toBeVisible();
  await expect(page.getByText("Registered students", { exact: true })).toBeVisible();
  await page.getByPlaceholder("Name, email, institution, course, branch or state").fill("Synthetic Verified Student");
  await page.getByRole("button", { name: "Apply filters" }).click();
  const row = page.getByRole("row").filter({ hasText: "Synthetic Verified Student" });
  await expect(row).toBeVisible();
  await expect(row.getByText("Approved", { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/phase3.3a-admin-student-directory.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await row.getByRole("link", { name: "View profile" }).click();
  await expect(page.getByRole("heading", { name: "Synthetic Verified Student" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Reviewer-approved snapshot" })).toBeVisible();
  await expect(page.getByText("Self-reported links", { exact: true })).toBeVisible();
  await expect(page.getByText(/document paths are intentionally excluded/)).toBeVisible();
  await page.screenshot({ path: "test-results/phase3.3a-admin-student-profile.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
});

test("programme request API rejects cross-origin and anonymous submissions", async ({ request }) => {
  const appOrigin = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://127.0.0.1:3000").origin;
  const anonymousStatus = await request.get(`${appOrigin}/api/verification/status`);
  expect(anonymousStatus.status()).toBe(401);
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

test("unverified students can search the directory and resume a saved onboarding draft", async ({ page, request }) => {
  // This test exercises twelve database-backed national directory searches
  // before completing a draft. Keep it deterministic on a busy isolated run.
  test.setTimeout(120_000);
  const email = syntheticEmail();
  const password = syntheticPassword();
  try {
    await registerAndConfirm(page, request, email, password, "/signup/student", "/onboarding/student");
    await page.goto("/onboarding/student");

  const collegeSearch = page.getByLabel("Search schools, colleges and institutions");
  for (const [query, result] of [
    ["Example Fictional Institute", /Example Fictional Institute/], ["EFI", /Example Fictional Institute/],
    ["Bengaluru", /Example Fictional Institute/], ["IIT Bombay", /Indian Institute of Technology Bombay/],
    ["IIT Madras", /Indian Institute of Technology Madras/], ["IIT Hyderabad", /Indian Institute of Technology Hyderabad/],
    ["Delhi University", /University of Delhi/], ["VIT", /Vellore Institute of Technology/],
    ["Anna University", /Anna University/], ["Andhra University", /Andhra University/],
    ["JNTU Hyderabad", /Jawaharlal Nehru Technological University,? Hyderabad/],
    ["JNTU Anantapur", /Jawaharlal Nehru Technological University,? Anantapur/],
  ] as const) {
    await collegeSearch.fill(query);
    await expect(page.getByRole("option", { name: result }).first()).toBeVisible();
  }
  await collegeSearch.fill("Example Fictional Institute");
  await expect(page.getByRole("option", { name: /^Example Fictional Institute/ })).toBeVisible();
  await page.screenshot({ path: "test-results/phase3.2-institution-search.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await collegeSearch.fill("No Institution With This Name 58431");
  await expect(page.getByText(/No matching results/)).toBeVisible();
  await expect(page.getByRole("option", { name: "Other — Add my institution" })).toBeVisible();

  await page.route("**/api/onboarding/colleges**", (route) => route.abort());
  await collegeSearch.fill("Network Failure Search");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.unroute("**/api/onboarding/colleges**");

  await collegeSearch.fill("Example Fictional Institute");
  await page.getByRole("option", { name: /Example Fictional Institute/ }).click();
  const yearChoices = await page.locator("#academic_year option").allTextContents();
  expect(yearChoices.slice(1)).toEqual(["Class 11", "Class 12", "1st Year", "2nd Year", "3rd Year", "4th Year"]);
  const courseSearch = page.getByLabel("Search academic courses and degrees");
  await courseSearch.fill("B.Tech");
  await page.getByRole("option", { name: /^B\.Tech Engineering/ }).click();
  await page.getByLabel("Search branches and specialisations").fill("Computer Science and Engineering");
  await page.getByRole("option", { name: /^Computer Science and Engineering/ }).click();
  await expect(page.getByText(/Confirm programme availability with your institution/)).toBeVisible();
  await page.screenshot({ path: "test-results/phase3.2-course-and-branch-selection.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.getByLabel("Current class or academic year (required)").selectOption("class_11");
  const yearOptions = await page.locator("#academic_year option").allTextContents();
  expect(yearOptions.slice(1)).toEqual(["Class 11", "Class 12", "1st Year", "2nd Year", "3rd Year", "4th Year"]);
  await page.screenshot({ path: "test-results/phase3.2-academic-year-options.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.getByLabel("Search higher-secondary streams").fill("Science");
  await page.getByRole("option", { name: /^Science Science course/ }).click();
  await page.getByLabel("Search higher-secondary streams").fill("Other stream");
  await page.getByRole("option", { name: /Other stream/ }).click();
  await page.getByLabel("Your stream (required)").fill("Synthetic environmental studies");
  await expect(page.getByLabel("Expected completion year (required)")).toHaveValue(String(new Date().getFullYear() + 1));
  await page.screenshot({ path: "test-results/phase3.2-class-11-custom-stream.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  await page.getByLabel("Full name").fill("Fictional Directory Student");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Progress saved" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What interests you?" })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Search schools, colleges and institutions")).toHaveValue("Example Fictional Institute");
  await expect(page.getByLabel("Search higher-secondary streams")).toHaveValue("Other stream");
  await expect(page.getByLabel("Current class or academic year (required)")).toHaveValue("class_11");

  await page.getByRole("button", { name: "Sign out" }).click();
  const reviewer = getLocalTestCredential("moderator");
  await page.goto("/login");
  await page.getByLabel("Email address").fill(reviewer.email);
  await page.getByLabel("Password", { exact: true }).fill(reviewer.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/admin\/verifications$/);
  } finally {
    await deleteSyntheticAccount(email);
  }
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

test("a pending student sees an administrator decision without signing out", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const student = getLocalTestCredential("student_unverified");
  const reviewer = getLocalTestCredential("moderator");
  const studentName = await getSyntheticProfileName(student.email);
  const reviewerContext = await browser.newContext();
  const reviewerPage = await reviewerContext.newPage();

  try {
    await page.goto("/login");
    await page.getByLabel("Email address").fill(student.email);
    await page.getByLabel("Password", { exact: true }).fill(student.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/verification\/status$/);
    await page.goto("/verification/status");
    await page.waitForLoadState("networkidle");
    await page.locator('input[type="file"]').setInputFiles({
      name: "synthetic-live-review.png",
      mimeType: "image/png",
      buffer: await createSyntheticEvidence("FICTIONAL STUDENT EVIDENCE"),
    });
    await expect(page.getByAltText("Local preview of the selected verification image")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send for manual review" })).toBeEnabled();
    await page.getByRole("button", { name: "Send for manual review" }).click();
    await expect(page.getByRole("heading", { name: "You’re almost there!" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Organiser applications" })).toHaveCount(0);

    await reviewerPage.goto("/login");
    await reviewerPage.getByLabel("Email address").fill(reviewer.email);
    await reviewerPage.getByLabel("Password", { exact: true }).fill(reviewer.password);
    await reviewerPage.getByRole("button", { name: "Log in" }).click();
    await expect(reviewerPage).toHaveURL(/\/admin\/verifications$/);
    await reviewerPage.goto("/admin/verifications");
    const application = reviewerPage.locator("li").filter({ hasText: studentName }).first();
    await expect(application.getByRole("heading", { name: studentName })).toBeVisible();
    await application.getByLabel(/I compared the submitted image/).check();
    await application.getByRole("button", { name: "Approve for one year" }).click();
    await expect(reviewerPage.getByText("The verification decision was saved.", { exact: true })).toBeVisible();

    const automaticRefresh = page.waitForResponse((response) => {
      try {
        return new URL(response.url()).pathname === "/api/verification/status" && response.ok();
      } catch {
        return false;
      }
    }, { timeout: 45_000 });
    await page.bringToFront();
    await expect.poll(() => page.evaluate(() => document.visibilityState)).toBe("visible");
    await automaticRefresh;
    await expect(page.getByRole("heading", { name: "You’re verified!", level: 1 }), "pending-page polling should refresh the server-rendered status").toBeVisible({ timeout: 40_000 });
    await expect(page.getByRole("link", { name: "Complete your profile" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Verification updates" })).toBeVisible();
    await page.screenshot({ path: "test-results/phase3.3b-approved-incomplete-profile.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
  } finally {
    await reviewerContext.close();
  }
});

test("expired and revoked students see the correct status and remain blocked from the dashboard", async ({ page }) => {
  for (const scenario of [
    { account: "student_expired" as const, heading: "Your verification has expired.", label: "Expired", screenshot: "phase3.3b-expired-verification.png" },
    { account: "student_revoked" as const, heading: "Your verification access is revoked.", label: "Access restricted", screenshot: "phase3.3b-revoked-verification.png" },
  ]) {
    const student = getLocalTestCredential(scenario.account);
    await page.goto("/login");
    await page.getByLabel("Email address").fill(student.email);
    await page.getByLabel("Password", { exact: true }).fill(student.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/verification\/status$/);
    await expect(page.getByRole("heading", { name: scenario.heading, level: 1 })).toBeVisible();
    await expect(page.getByText(scenario.label, { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: `test-results/${scenario.screenshot}`, fullPage: true, style: "nextjs-portal { display: none !important; }" });
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/verification\/status$/);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");
  }
});

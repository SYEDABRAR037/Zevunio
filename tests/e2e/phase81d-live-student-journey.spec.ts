import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import type { Database } from "@/types/database.types";
import { expect, test } from "./qa-test";
import {
  getLocalTestCredential,
  getQaAppOrigin,
  getQaPort,
  getSyntheticProfilePhotoPath,
  getSyntheticReferralStateForTest,
  getSyntheticStudentDocumentPath,
  getSyntheticStudentReviewStateForTest,
  getSyntheticUserIdForTest,
  syntheticStorageObjectExists,
  waitForAuthLink,
} from "./helpers";

const passwordForRun = () => `Z${randomBytes(30).toString("base64url")}9a!`;
const emailForRun = () => `zevunio-${Date.now()}-${Math.floor(Math.random() * 1_000_000_000)}@example.invalid`;

async function syntheticImage(label: string, width = 640, height = 400) {
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#F5FAF8"/><rect x="12" y="12" width="${width - 24}" height="${height - 24}" rx="20" fill="none" stroke="#0C6B5B" stroke-width="6"/><text x="50%" y="45%" text-anchor="middle" font-family="Arial" font-size="28" font-weight="700" fill="#05261F">${label}</text><text x="50%" y="62%" text-anchor="middle" font-family="Arial" font-size="18" fill="#334155">SYNTHETIC TEST ONLY</text></svg>`;
  return sharp(Buffer.from(markup)).png().toBuffer();
}

function mobileClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const parsed = url ? new URL(url) : null;
  if (process.env.ZEVUNIO_QA_MODE !== "1" || !url || !key || !parsed
    || !["127.0.0.1", "localhost"].includes(parsed.hostname) || parsed.port !== String(getQaPort("apiPort"))) {
    throw new Error("The Phase 8.1D mobile-contract test requires the marker-verified local publishable client configuration.");
  }
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

async function signInMobile(email: string, password: string) {
  const client = mobileClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error("Synthetic mobile-contract authentication failed.");
  return { client, accessToken: data.session.access_token };
}

async function signInWeb(page: import("@playwright/test").Page, email: string, password: string, destination = "/dashboard") {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(new RegExp(destination.replaceAll("/", "\\/")));
}

async function registerAndConfirmStudent(
  page: import("@playwright/test").Page,
  request: import("@playwright/test").APIRequestContext,
  name: string,
  email: string,
  password: string,
  referralCode?: string,
) {
  const query = referralCode ? `?ref=${encodeURIComponent(referralCode)}` : "";
  await page.goto(`/signup/student${query}`);
  if (referralCode) await expect(page.getByLabel("Referral code")).toHaveValue(referralCode);
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/signup\/check-email$/);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(page.getByTestId("confirmation-email")).toHaveText(email);
  const confirmationUrl = await waitForAuthLink(request, email, "signup");
  await page.goto(confirmationUrl);
  await expect(page).toHaveURL(/\/onboarding\/student$/);
}

async function completeSyntheticAcademicOnboarding(page: import("@playwright/test").Page, name: string) {
  await expect(page.getByRole("heading", { name: "Start with your campus." })).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveValue(name);
  const institutionSearch = page.getByLabel("Search schools, colleges and institutions");
  const institutionOption = page.getByRole("option", { name: /Example Fictional Institute.*Bengaluru.*Karnataka/ });
  const retrySearch = page.getByRole("button", { name: "Try again" });
  await institutionSearch.fill("Example Fictional Institute");
  let selected = false;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await expect(institutionOption.or(retrySearch)).toBeVisible({ timeout: 20_000 });
    if (await institutionOption.isVisible()) {
      await institutionOption.click();
      selected = true;
      break;
    }
    if (attempt < 2) {
      await retrySearch.click();
      console.info("[phase8.1d] retrying transient institution search failure");
    }
  }
  if (!selected) throw new Error("The institution directory did not return the synthetic test institution after bounded retries.");
  console.info("[phase8.1d] canonical synthetic institution search selection passed");
  await page.getByLabel("Current class or academic year (required)").selectOption("class_12");
  await page.getByLabel("Search higher-secondary streams").fill("PCM");
  await page.getByRole("option", { name: /^PCM Science course/ }).click();
  await expect(page.getByLabel("Expected completion year (required)")).not.toHaveValue("");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Search interests").fill("Software Development");
  await page.getByRole("button", { name: "Software Development", exact: true }).click();
  await page.getByRole("checkbox", { name: /Explore Everything/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel(/I confirm that I am 18 or older/).check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page).toHaveURL(/\/verification\/status\?onboarding=complete$/);
}

async function completeSyntheticMandatoryProfile(page: import("@playwright/test").Page) {
  await page.goto("/profile/complete");
  await expect(page.getByRole("heading", { name: "Complete your profile" })).toBeVisible();
  await page.getByLabel("About Me · Required").fill("Synthetic student profile used only to validate the Zevunio student journey and access gates.");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Academics and skills" })).toBeVisible();
  await page.getByLabel("Search skills").fill("Python");
  await page.getByRole("button", { name: "Python", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Social profiles" })).toBeVisible();
  await page.getByLabel("LinkedIn profile URL · Required").fill("https://www.linkedin.com/in/synthetic-phase81d-student");
  await page.getByLabel("Instagram profile URL · Required").fill("https://www.instagram.com/synthetic_phase81d_student/");
  await page.getByLabel("GitHub profile URL · Required").fill("https://github.com/synthetic-phase81d-student");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Review your profile" })).toBeVisible();
  await page.getByRole("button", { name: "Complete profile" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test("live web and authenticated mobile API student journey qualifies and reverses one referral reward", async ({ browser, page, request }) => {
  test.setTimeout(180_000);
  const runTag = randomBytes(6).toString("hex").toUpperCase();
  const referrerName = `Synthetic Referrer ${runTag}`;
  const referrerEmail = emailForRun();
  const referrerPassword = passwordForRun();
  const studentName = `Synthetic Referral ${runTag}`;
  const studentEmail = emailForRun();
  const password = passwordForRun();
  const administrator = getLocalTestCredential("administrator");
  const verificationReviewer = getLocalTestCredential("moderator");
  const baseURL = process.env.NEXT_PUBLIC_APP_URL;
  const appOrigin = getQaAppOrigin();
  if (baseURL !== appOrigin) throw new Error("The live student journey may run only against the marker-verified QA application.");
  const referrerContext = await browser.newContext({ baseURL });
  const adminContext = await browser.newContext({ baseURL });
  const referrerPage = await referrerContext.newPage();
  const adminPage = await adminContext.newPage();

  try {
    await registerAndConfirmStudent(referrerPage, request, referrerName, referrerEmail, referrerPassword);
    await completeSyntheticAcademicOnboarding(referrerPage, referrerName);
    const unverifiedReferrer = await getSyntheticStudentReviewStateForTest(referrerEmail);
    expect(unverifiedReferrer.profile?.verified_college_id).toBeNull();
    await referrerPage.getByLabel("Choose an image").setInputFiles({
      name: "synthetic-referrer-id.png", mimeType: "image/png", buffer: await syntheticImage("SYNTHETIC REFERRER ID"),
    });
    await referrerPage.getByRole("button", { name: "Send for manual review" }).click();
    await expect(referrerPage.getByText("Your verification request is awaiting review.", { exact: true })).toBeVisible();

    await signInWeb(adminPage, verificationReviewer.email, verificationReviewer.password, "/admin/verifications");
    const referrerApplication = adminPage.getByRole("listitem").filter({ hasText: referrerName }).first();
    await expect(referrerApplication.getByRole("heading", { name: referrerName })).toBeVisible();
    await referrerApplication.getByLabel(/I compared the submitted image/).check();
    await referrerApplication.getByRole("button", { name: "Approve for one year" }).click();
    await expect(adminPage.getByText("The verification decision was saved.", { exact: true })).toBeVisible();
    const referrerMobile = await signInMobile(referrerEmail, referrerPassword);
    const referrerPhotoUpload = await page.request.post("/api/profile-photo", {
      headers: { authorization: `Bearer ${referrerMobile.accessToken}` },
      multipart: { file: { name: "synthetic-referrer-profile.png", mimeType: "image/png", buffer: await syntheticImage("SYNTHETIC REFERRER PROFILE", 512, 512) } },
    });
    expect(referrerPhotoUpload.status()).toBe(201);
    await completeSyntheticMandatoryProfile(referrerPage);
    const referrerId = getSyntheticUserIdForTest(referrerEmail);
    if (!referrerId) throw new Error("The fresh synthetic referrer account was not persisted.");
    const verifiedReferrer = await getSyntheticStudentReviewStateForTest(referrerEmail);
    expect(verifiedReferrer.verification?.status).toBe("approved");
    expect(verifiedReferrer.profile?.verified_college_id).toBe(verifiedReferrer.profile?.college_id);
    expect((await referrerMobile.client.rpc("student_profile_completion")).data).toMatchObject({ complete: true });
    await referrerPage.goto("/referrals");
    await expect(referrerPage.getByRole("heading", { name: "Referrals and Z Points" })).toBeVisible();
    const code = (await referrerPage.getByTestId("referral-code").innerText()).trim();
    expect(code).toMatch(/^ZEV-[A-F0-9]{16}$/);
    const referrerApi = referrerMobile;
    const initialSummary = await referrerApi.client.rpc("my_referral_summary");
    if (initialSummary.error || !initialSummary.data?.[0]) throw new Error("The synthetic referrer's current referral summary could not be read.");
    const initialBalance = initialSummary.data[0].points_balance;
    console.info("[phase8.1d] fresh synthetic referrer and baseline captured");

    await registerAndConfirmStudent(page, request, studentName, studentEmail, password, code);
    console.info("[phase8.1d] student registration and Mailpit confirmation passed");

    const preVerificationReferral = await getSyntheticReferralStateForTest(studentEmail);
    expect(preVerificationReferral?.referrerUserId).toBe(referrerId);
    expect(preVerificationReferral?.status).toBe("pending");
    expect(preVerificationReferral?.ledger).toEqual([]);

    await completeSyntheticAcademicOnboarding(page, studentName);
    console.info("[phase8.1d] academic onboarding and referral attribution passed");

    const claimedState = await getSyntheticStudentReviewStateForTest(studentEmail);
    expect(claimedState.verification?.status ?? "not_submitted").toBe("not_submitted");
    expect(claimedState.profile?.college_id).toBeTruthy();
    expect(claimedState.profile?.verified_college_id).toBeNull();
    expect(claimedState.profile?.verified_academic_year).toBeNull();
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/verification\/status$/);

    const missingOriginUpload = await request.post("/api/verification/student", {
      multipart: { document: { name: "synthetic-anonymous.png", mimeType: "image/png", buffer: await syntheticImage("NO AUTH") } },
    });
    expect(missingOriginUpload.status()).toBe(403);
    const anonymousUpload = await request.post("/api/verification/student", {
      headers: { origin: appOrigin },
      multipart: { document: { name: "synthetic-anonymous.png", mimeType: "image/png", buffer: await syntheticImage("NO AUTH") } },
    });
    expect(anonymousUpload.status()).toBe(401);
    const malformedUpload = await page.request.post("/api/verification/student", {
      headers: { origin: appOrigin },
      multipart: { document: { name: "malformed.png", mimeType: "image/png", buffer: Buffer.from("not an image") } },
    });
    expect(malformedUpload.status()).toBe(400);
    const oversizedUpload = await page.request.post("/api/verification/student", {
      headers: { origin: appOrigin },
      multipart: { document: { name: "oversized.png", mimeType: "image/png", buffer: Buffer.alloc(5 * 1024 * 1024 + 1) } },
    });
    expect(oversizedUpload.status()).toBe(413);
    await page.getByLabel("Choose an image").setInputFiles({
      name: "synthetic-web-id.png", mimeType: "image/png", buffer: await syntheticImage("SYNTHETIC WEB ID"),
    });
    await expect(page.getByAltText("Local preview of the selected verification image")).toBeVisible();
    await page.getByRole("button", { name: "Send for manual review" }).click();
    await expect(page.getByText("Your verification request is awaiting review.", { exact: true })).toBeVisible();
    const firstDocumentPath = await getSyntheticStudentDocumentPath(studentEmail);
    if (!firstDocumentPath) throw new Error("The first synthetic verification document was not recorded.");
    expect(firstDocumentPath).toMatch(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/i);
    expect(await syntheticStorageObjectExists("student-verification", firstDocumentPath)).toBe(true);
    const pendingReferral = await getSyntheticReferralStateForTest(studentEmail);
    expect(pendingReferral?.ledger).toEqual([]);
    console.info("[phase8.1d] web verification upload stored privately and remained pending");

    await signInWeb(adminPage, verificationReviewer.email, verificationReviewer.password, "/admin/verifications");
    await adminPage.goto("/admin/verifications");
    const pendingApplication = adminPage.getByRole("listitem").filter({ hasText: studentName }).first();
    await expect(pendingApplication.getByRole("heading", { name: studentName })).toBeVisible();
    await pendingApplication.getByLabel("Reason for rejection").selectOption("details_mismatch");
    await pendingApplication.getByRole("button", { name: "Reject request" }).click();
    await expect(adminPage.getByText("The verification decision was saved.", { exact: true })).toBeVisible();
    await page.goto("/verification/status");
    await expect(page.getByRole("heading", { name: "Your verification needs attention." })).toBeVisible();
    console.info("[phase8.1d] reviewer rejection passed");

    const mobileStudent = await signInMobile(studentEmail, password);
    const mobileResubmission = await page.request.post("/api/verification/student", {
      headers: { authorization: `Bearer ${mobileStudent.accessToken}` },
      multipart: { document: { name: "synthetic-mobile-id.png", mimeType: "image/png", buffer: await syntheticImage("SYNTHETIC MOBILE ID") } },
    });
    expect(mobileResubmission.status()).toBe(201);
    const duplicateMobileSubmission = await page.request.post("/api/verification/student", {
      headers: { authorization: `Bearer ${mobileStudent.accessToken}` },
      multipart: { document: { name: "synthetic-duplicate.png", mimeType: "image/png", buffer: await syntheticImage("DUPLICATE") } },
    });
    expect(duplicateMobileSubmission.status()).toBe(422);
    const secondDocumentPath = await getSyntheticStudentDocumentPath(studentEmail);
    if (!secondDocumentPath) throw new Error("The mobile resubmission document was not recorded.");
    expect(secondDocumentPath).not.toBe(firstDocumentPath);
    expect(await syntheticStorageObjectExists("student-verification", firstDocumentPath)).toBe(false);
    expect(await syntheticStorageObjectExists("student-verification", secondDocumentPath)).toBe(true);
    await expect.poll(async () => (await getSyntheticStudentReviewStateForTest(studentEmail)).verification?.status).toBe("pending_review");
    console.info("[phase8.1d] authenticated mobile API resubmission and duplicate protection passed");

    await adminPage.goto("/admin/verifications");
    const resubmittedApplication = adminPage.getByRole("listitem").filter({ hasText: studentName }).first();
    await expect(resubmittedApplication.getByRole("heading", { name: studentName })).toBeVisible();
    await resubmittedApplication.getByLabel(/I compared the submitted image/).check();
    await resubmittedApplication.getByRole("button", { name: "Approve for one year" }).click();
    await expect(adminPage.getByText("The verification decision was saved.", { exact: true })).toBeVisible();
    await page.goto("/verification/status");
    await expect(page.getByRole("heading", { name: "You’re verified!", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Complete your profile" })).toHaveAttribute("href", "/profile/complete");

    const reviewedState = await getSyntheticStudentReviewStateForTest(studentEmail);
    expect(reviewedState.verification?.status).toBe("approved");
    expect(reviewedState.verification?.expires_at).toBeTruthy();
    expect(reviewedState.profile?.verified_college_id).toBe(reviewedState.profile?.college_id);
    expect(reviewedState.profile?.verified_education_level).toBe("higher_secondary");
    expect(reviewedState.profile?.verified_academic_year).toBe(2);
    expect((await getSyntheticReferralStateForTest(studentEmail))?.ledger).toEqual([]);
    console.info("[phase8.1d] reviewer approval and verified academic snapshot passed");
    const approvedIncomplete = await mobileStudent.client.rpc("student_profile_completion");
    const approvedCurrent = await mobileStudent.client.rpc("student_current_verification");
    const approvedDiscovery = await mobileStudent.client.rpc("get_opportunity_dashboard");
    if (approvedIncomplete.error || approvedCurrent.error) throw new Error("Mobile contract could not read approved incomplete-student state.");
    expect((approvedIncomplete.data as { complete?: boolean }).complete).toBe(false);
    expect(approvedCurrent.data).toBe(true);
    expect(approvedDiscovery.error?.code).toBe("42501");
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/profile\/complete$/);

    const profilePhotoUpload = await page.request.post("/api/profile-photo", {
      headers: { authorization: `Bearer ${mobileStudent.accessToken}` },
      multipart: { file: { name: "synthetic-profile.png", mimeType: "image/png", buffer: await syntheticImage("SYNTHETIC PROFILE", 512, 512) } },
    });
    expect(profilePhotoUpload.status()).toBe(201);
    expect((await profilePhotoUpload.json()).saved).toBe(true);
    const photoPath = await getSyntheticProfilePhotoPath(studentEmail);
    if (!photoPath) throw new Error("The synthetic mobile profile photo was not recorded.");
    expect(photoPath).toMatch(/^[0-9a-f-]{36}\/[0-9a-f-]{8}-[0-9a-f-]{4}-4[0-9a-f-]{3}-[89ab][0-9a-f-]{3}-[0-9a-f-]{12}\.jpg$/i);
    expect(await syntheticStorageObjectExists("student-profile-photos", photoPath)).toBe(true);
    const mobilePhoto = await page.request.get("/api/profile-photo", { headers: { authorization: `Bearer ${mobileStudent.accessToken}` } });
    expect(mobilePhoto.status()).toBe(200);
    expect(mobilePhoto.headers()["cache-control"]).toContain("no-store");
    const crossAccountPhoto = await page.request.get(`/api/profile-photo?userId=${encodeURIComponent(referrerId)}`, {
      headers: { authorization: `Bearer ${mobileStudent.accessToken}` },
    });
    expect(crossAccountPhoto.status()).toBe(404);
    console.info("[phase8.1d] mobile profile photo upload and private retrieval passed");

    await completeSyntheticMandatoryProfile(page);
    await expect(page.getByRole("heading", { name: /Your next opportunity starts here, Synthetic\./ })).toBeVisible();

    const profileCompletion = await mobileStudent.client.rpc("student_profile_completion");
    const verificationCurrent = await mobileStudent.client.rpc("student_current_verification");
    const mobileProfile = await mobileStudent.client.rpc("my_student_profile_details");
    if (profileCompletion.error || verificationCurrent.error || mobileProfile.error) {
      throw new Error("Authenticated mobile profile and verification reads failed after web completion.");
    }
    expect((profileCompletion.data as { complete?: boolean }).complete).toBe(true);
    expect(verificationCurrent.data).toBe(true);
    expect((mobileProfile.data as { photo_available?: boolean }).photo_available).toBe(true);
    expect((mobileProfile.data as { bio?: string }).bio).toContain("Synthetic student profile");
    console.info("[phase8.1d] mandatory profile completion and shared mobile reads passed");

    const mobileIdentity = await mobileStudent.client.auth.getUser();
    if (mobileIdentity.error || !mobileIdentity.data.user) throw new Error("The authenticated mobile identity could not be confirmed.");
    const notifications = await mobileStudent.client.from("notifications").select("id,title,read_at,archived_at")
      .eq("user_id", mobileIdentity.data.user.id).eq("kind", "verification_update").is("archived_at", null)
      .order("created_at", { ascending: false }).limit(10);
    if (notifications.error) throw new Error("The synthetic verification notifications could not be read through the mobile contract.");
    const unreadNotifications = (notifications.data ?? []).filter((item) => item.read_at === null);
    if (unreadNotifications.length < 2) throw new Error("Expected distinct synthetic rejection and approval notifications for cross-platform state checks.");

    const mobileReadItem = unreadNotifications[0];
    const mobileRead = await mobileStudent.client.from("notifications").update({ read_at: new Date().toISOString() })
      .eq("user_id", mobileIdentity.data.user.id).eq("id", mobileReadItem.id);
    expect(mobileRead.error).toBeNull();
    await page.goto("/notifications");
    const mobileUpdatedCard = page.locator(`li:has(input[name="notificationId"][value="${mobileReadItem.id}"])`);
    await expect(mobileUpdatedCard).toBeVisible();
    await expect(mobileUpdatedCard.getByRole("button", { name: "Mark as read" })).toHaveCount(0);

    const webReadItem = unreadNotifications[1];
    const webUpdatedCard = page.locator(`li:has(input[name="notificationId"][value="${webReadItem.id}"])`);
    await webUpdatedCard.getByRole("button", { name: "Mark as read" }).click();
    await expect(page).toHaveURL(/\/notifications\?updated=1$/);
    const mobileObservedRead = await mobileStudent.client.from("notifications").select("read_at,archived_at")
      .eq("user_id", mobileIdentity.data.user.id).eq("id", webReadItem.id).single();
    if (mobileObservedRead.error || !mobileObservedRead.data) throw new Error("The mobile contract could not read the web-updated notification.");
    expect(mobileObservedRead.data.read_at).not.toBeNull();

    const webArchiveCard = page.locator(`li:has(input[name="notificationId"][value="${webReadItem.id}"])`);
    await webArchiveCard.getByRole("button", { name: "Archive" }).click();
    await expect(page).toHaveURL(/\/notifications\?archived=1$/);
    const mobileObservedArchive = await mobileStudent.client.from("notifications").select("archived_at")
      .eq("user_id", mobileIdentity.data.user.id).eq("id", webReadItem.id).single();
    if (mobileObservedArchive.error || !mobileObservedArchive.data) throw new Error("The mobile contract could not read the web-archived notification.");
    expect(mobileObservedArchive.data.archived_at).not.toBeNull();
    console.info("[phase8.1d] mobile/web notification read and archive state synchronized");

    await referrerPage.goto("/referrals");
    await expect(referrerPage.getByText("Qualified", { exact: true }).first()).toBeVisible();
    const awardedState = await getSyntheticReferralStateForTest(studentEmail);
    expect(awardedState?.status).toBe("qualified");
    expect(awardedState?.reviewStatus).toBe("not_required");
    expect(awardedState?.ledger).toEqual([{ type: "referral_reward", points: 100 }]);
    const repeatOne = await referrerApi.client.rpc("reconcile_my_referrals", { p_limit: 50 });
    const repeatTwo = await referrerApi.client.rpc("reconcile_my_referrals", { p_limit: 50 });
    expect(repeatOne.error).toBeNull();
    expect(repeatTwo.error).toBeNull();
    expect((await getSyntheticReferralStateForTest(studentEmail))?.ledger).toEqual([{ type: "referral_reward", points: 100 }]);
    const awardedSummary = await referrerApi.client.rpc("my_referral_summary");
    if (awardedSummary.error || !awardedSummary.data?.[0]) throw new Error("The shared mobile referral summary could not be read after qualification.");
    expect(awardedSummary.data[0].points_balance).toBe(initialBalance + 100);
    console.info("[phase8.1d] one 100-point award and duplicate reconciliation prevention passed");

    await signInWeb(adminPage, administrator.email, administrator.password, "/admin/verifications");
    await adminPage.goto(`/admin/referrals?q=${encodeURIComponent(studentName)}`);
    await expect(adminPage.getByRole("heading", { name: new RegExp(`invited ${studentName}`) })).toBeVisible();
    const reviewDetails = adminPage.locator("details").filter({ hasText: "Review referral" }).first();
    await reviewDetails.locator("summary").click();
    await expect(reviewDetails.locator('select[name="decision"]')).toBeVisible();
    await reviewDetails.locator('select[name="decision"]').selectOption("confirm_fraud");
    await reviewDetails.locator('textarea[name="reason"]').fill("Synthetic Phase 8.1D reversal validation.");
    await reviewDetails.locator('input[name="confirmation"]').fill("REVERSE");
    await reviewDetails.getByRole("button", { name: "Save review" }).click();
    await expect(adminPage.getByText("Referral review saved.", { exact: true })).toBeVisible();
    const reversedState = await getSyntheticReferralStateForTest(studentEmail);
    expect(reversedState?.status).toBe("reversed");
    expect(reversedState?.reviewStatus).toBe("confirmed_fraud");
    expect(reversedState?.ledger).toEqual([
      { type: "referral_reward", points: 100 },
      { type: "reward_reversal", points: -100 },
    ]);
    const reversedSummary = await referrerApi.client.rpc("my_referral_summary");
    // A confirmed-fraud review intentionally removes referral-program access
    // for both accounts. The administrator ledger and the read-only test helper
    // above remain the source for the compensating reversal evidence.
    expect(reversedSummary.error?.code).toBe("42501");
    console.info("[phase8.1d] administrator referral reversal passed");

    await adminPage.goto("/admin/verifications");
    const approvedRow = adminPage.getByRole("listitem").filter({ hasText: studentName }).first();
    await expect(approvedRow.getByRole("button", { name: "Revoke student approval" })).toBeVisible();
    await approvedRow.getByRole("button", { name: "Revoke student approval" }).click();
    await expect(adminPage).toHaveURL(/updated=revoked/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/verification\/status$/);
    await expect(page.getByRole("heading", { name: "Your verification access is revoked." })).toBeVisible();
    const revokedVerification = await mobileStudent.client.rpc("student_current_verification");
    expect(revokedVerification.data).toBe(false);
    const revokedDiscovery = await mobileStudent.client.rpc("get_opportunity_dashboard");
    expect(revokedDiscovery.error?.code).toBe("42501");
    console.info("[phase8.1d] verification revocation blocked web and authenticated mobile discovery");
  } finally {
    await referrerContext.close();
    await adminContext.close();
  }
});

test("web and mobile bookmark and notification preference changes share persisted state", async ({ page }) => {
  test.setTimeout(90_000);
  const student = getLocalTestCredential("student_verified");
  const userId = getSyntheticUserIdForTest(student.email);
  if (!userId) throw new Error("The seeded synthetic student identity is unavailable.");
  const mobile = await signInMobile(student.email, student.password);
  await signInWeb(page, student.email, student.password, "/dashboard");
  let opportunityId: string | null = null;
  let retainedOpportunityId: string | null = null;
  let originalPreferences: { in_app_event_reminders: boolean; in_app_deadline_reminders: boolean } | null = null;

  try {
    const access = await mobile.client.rpc("student_current_verification");
    const completion = await mobile.client.rpc("student_profile_completion");
    expect(access.data).toBe(true);
    expect((completion.data as { complete?: boolean }).complete).toBe(true);
    const dashboard = await mobile.client.rpc("get_opportunity_dashboard");
    if (dashboard.error || dashboard.data.length === 0) throw new Error("No eligible synthetic opportunity was available.");

    const opportunities: Array<{ id: string; title: string }> = [];
    for (const candidate of dashboard.data) {
      const saved = await mobile.client.from("saved_opportunities").select("opportunity_id")
        .eq("user_id", userId).eq("opportunity_id", candidate.id).maybeSingle();
      if (saved.error) throw new Error("The synthetic saved-opportunity state could not be read.");
      if (!saved.data) opportunities.push({ id: candidate.id, title: candidate.title });
      if (opportunities.length === 2) break;
    }
    if (opportunities.length !== 2) throw new Error("Two currently unsaved eligible synthetic opportunities were not available.");
    const [opportunity, retainedOpportunity] = opportunities;
    opportunityId = opportunity.id;
    retainedOpportunityId = retainedOpportunity.id;

    const mobileSaves = await mobile.client.from("saved_opportunities").upsert([
      { user_id: userId, opportunity_id: opportunity.id },
      { user_id: userId, opportunity_id: retainedOpportunity.id },
    ], { onConflict: "user_id,opportunity_id", ignoreDuplicates: true });
    expect(mobileSaves.error).toBeNull();
    await page.goto("/saved");
    await expect(page.getByRole("heading", { name: opportunity.title, exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: retainedOpportunity.title, exact: true })).toBeVisible();
    const savedOpportunityItem = (id: string) => page.getByRole("listitem").filter({
      has: page.locator(`a[href="/opportunities/${id}"]`),
    });
    const selectedOpportunityItem = savedOpportunityItem(opportunity.id);
    await expect(selectedOpportunityItem).toHaveCount(1);
    await selectedOpportunityItem.getByRole("button", { name: "Remove from saved opportunities" }).click();
    await expect(selectedOpportunityItem).toHaveCount(0);
    await expect(savedOpportunityItem(retainedOpportunity.id)).toHaveCount(1);
    await expect.poll(async () => {
      const row = await mobile.client.from("saved_opportunities").select("opportunity_id")
        .eq("user_id", userId).eq("opportunity_id", opportunity.id).maybeSingle();
      if (row.error) throw row.error;
      return row.data;
    }).toBeNull();
    const retainedBookmark = await mobile.client.from("saved_opportunities").select("opportunity_id")
      .eq("user_id", userId).eq("opportunity_id", retainedOpportunity.id).maybeSingle();
    expect(retainedBookmark.error).toBeNull();
    expect(retainedBookmark.data?.opportunity_id).toBe(retainedOpportunity.id);

    await page.goto(`/opportunities/${opportunity.id}`);
    const save = page.getByRole("button", { name: "Save opportunity" });
    await save.click();
    await expect(page.getByRole("button", { name: "Remove from saved opportunities" })).toHaveAttribute("aria-pressed", "true");
    const webSave = await mobile.client.from("saved_opportunities").select("opportunity_id")
      .eq("user_id", userId).eq("opportunity_id", opportunity.id).maybeSingle();
    expect(webSave.error).toBeNull();
    expect(webSave.data?.opportunity_id).toBe(opportunity.id);
    const mobileRemove = await mobile.client.from("saved_opportunities").delete().eq("user_id", userId).eq("opportunity_id", opportunity.id);
    expect(mobileRemove.error).toBeNull();
    await page.goto("/saved");
    await expect(page.getByRole("heading", { name: opportunity.title, exact: true })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: retainedOpportunity.title, exact: true })).toBeVisible();

    const preferencesBefore = await mobile.client.from("notification_preferences")
      .select("in_app_event_reminders,in_app_deadline_reminders").eq("user_id", userId).maybeSingle();
    if (preferencesBefore.error || !preferencesBefore.data) throw new Error("The synthetic notification preferences are unavailable.");
    originalPreferences = preferencesBefore.data;
    const mobilePreference = !preferencesBefore.data.in_app_event_reminders;
    const mobilePreferenceUpdate = await mobile.client.from("notification_preferences")
      .update({ in_app_event_reminders: mobilePreference }).eq("user_id", userId);
    expect(mobilePreferenceUpdate.error).toBeNull();
    await page.goto("/settings/notifications");
    const eventPreference = page.locator('input[name="in_app_event_reminders"]');
    if (mobilePreference) await expect(eventPreference).toBeChecked();
    else await expect(eventPreference).not.toBeChecked();

    const deadlinePreference = page.locator('input[name="in_app_deadline_reminders"]');
    const webPreference = !(await deadlinePreference.isChecked());
    if (webPreference) await deadlinePreference.check();
    else await deadlinePreference.uncheck();
    await page.getByRole("button", { name: "Save preferences" }).click();
    await expect(page).toHaveURL(/\/settings\/notifications\?saved=1$/);
    const preferencesAfter = await mobile.client.from("notification_preferences")
      .select("in_app_event_reminders,in_app_deadline_reminders").eq("user_id", userId).maybeSingle();
    expect(preferencesAfter.data?.in_app_event_reminders).toBe(mobilePreference);
    expect(preferencesAfter.data?.in_app_deadline_reminders).toBe(webPreference);

    console.info("[phase8.1d] mobile/web bookmark and notification preference changes synchronized");
  } finally {
    if (opportunityId) {
      const removed = await mobile.client.from("saved_opportunities").delete().eq("user_id", userId).eq("opportunity_id", opportunityId);
      if (removed.error) throw new Error("The isolated bookmark synchronization fixture could not be cleaned up.");
    }
    if (retainedOpportunityId) {
      const removed = await mobile.client.from("saved_opportunities").delete().eq("user_id", userId).eq("opportunity_id", retainedOpportunityId);
      if (removed.error) throw new Error("The retained bookmark regression fixture could not be cleaned up.");
    }
    if (originalPreferences) {
      const restored = await mobile.client.from("notification_preferences").update(originalPreferences).eq("user_id", userId);
      if (restored.error) throw new Error("The isolated notification preference fixture could not be restored.");
    }
    if (opportunityId) {
      const remainingBookmark = await mobile.client.from("saved_opportunities").select("opportunity_id")
        .eq("user_id", userId).eq("opportunity_id", opportunityId).maybeSingle();
      if (remainingBookmark.error || remainingBookmark.data) throw new Error("The bookmark synchronization fixture remains after cleanup.");
    }
    if (retainedOpportunityId) {
      const remainingBookmark = await mobile.client.from("saved_opportunities").select("opportunity_id")
        .eq("user_id", userId).eq("opportunity_id", retainedOpportunityId).maybeSingle();
      if (remainingBookmark.error || remainingBookmark.data) throw new Error("The retained bookmark regression fixture remains after cleanup.");
    }
    if (originalPreferences) {
      const restoredPreferences = await mobile.client.from("notification_preferences")
        .select("in_app_event_reminders,in_app_deadline_reminders").eq("user_id", userId).maybeSingle();
      if (restoredPreferences.error || restoredPreferences.data?.in_app_event_reminders !== originalPreferences.in_app_event_reminders
        || restoredPreferences.data?.in_app_deadline_reminders !== originalPreferences.in_app_deadline_reminders) {
        throw new Error("The isolated notification preference fixture does not match its original values.");
      }
    }
  }
});

import { expect, test } from "@playwright/test";
import { parseAdminStudentDetails } from "../../src/features/admin/students/profile-data";
import { getLocalTestCredential } from "./helpers";

const incompleteFixtureId = "10000000-0000-4000-8000-000000000010";

test("administrator profile response normalizes null collections and rejects malformed arrays", () => {
  const payload = {
    account: {
      user_id: "10000000-0000-4000-8000-000000000010",
      full_name: "Fictional Student Other College",
      email: "student.other-college@example.invalid",
      registered_at: "2026-01-01T00:00:00Z",
      email_confirmed_at: "2026-01-01T00:00:00Z",
      account_status: "active",
      profile_complete: false,
    },
    missing_profile_fields: null,
    academics: { claimed: {}, approved: {} },
    personal: {
      bio: null,
      photo_available: false,
      skills: null,
      interests: [],
      custom_interests: null,
      discovery: { explore_everything: false, all_opportunity_types: true },
      opportunity_types: null,
      social: { linkedin: null, instagram: null, github: null, portfolio: null, achievements: null },
    },
    verification: {
      status: "approved",
      submitted_at: null,
      reviewed_at: null,
      expires_at: null,
      rejection_reason_code: null,
      history: null,
    },
  };

  const normalized = parseAdminStudentDetails(payload);
  expect(normalized.personal.skills).toEqual([]);
  expect(normalized.personal.custom_interests).toEqual([]);
  expect(normalized.personal.opportunity_types).toEqual([]);
  expect(normalized.personal.social.achievements).toEqual([]);
  expect(normalized.verification.history).toEqual([]);
  expect(normalized.missing_profile_fields).toEqual([]);
  expect(() => parseAdminStudentDetails({ ...payload, personal: { ...payload.personal, skills: [null] } })).toThrow(/personal\.skills/);
});

async function signIn(page: import("@playwright/test").Page, label: Parameters<typeof getLocalTestCredential>[0]) {
  const credential = getLocalTestCredential(label);
  await page.goto("/login");
  await page.getByLabel("Email address").fill(credential.email);
  await page.getByLabel("Password", { exact: true }).fill(credential.password);
  await page.getByRole("button", { name: "Log in" }).click();
}

async function openStudentProfile(page: import("@playwright/test").Page, name: string) {
  await page.goto("/admin/students");
  await page.getByPlaceholder("Name, email, institution, course, branch or state").fill(name);
  await page.getByRole("button", { name: "Apply filters" }).click();
  const studentRow = page.getByRole("row").filter({ hasText: name });
  await expect(studentRow).toBeVisible();
  await studentRow.getByRole("link", { name: "View profile" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

test("administrator can view approved incomplete and completed student profiles", async ({ page }) => {
  await signIn(page, "administrator");
  await expect(page).toHaveURL(/\/admin\/verifications$/);

  await openStudentProfile(page, "Fictional Student Other College");
  await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Profile incomplete", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Missing mandatory profile fields" })).toBeVisible();
  const missingFields = page.getByRole("region", { name: "Missing mandatory profile fields" });
  await expect(missingFields.getByText("Profile photograph", { exact: true })).toBeVisible();
  await expect(missingFields.getByText("Biography", { exact: true })).toBeVisible();
  await expect(missingFields.getByText("At least one skill", { exact: true })).toBeVisible();
  await expect(missingFields.getByText("LinkedIn profile URL", { exact: true })).toBeVisible();
  await expect(missingFields.getByText("Instagram profile URL", { exact: true })).toBeVisible();
  await expect(missingFields.getByText("GitHub profile URL", { exact: true })).toBeVisible();
  await expect(page.getByText("No skills added yet.", { exact: true })).toBeVisible();
  await expect(page.getByText("No interests selected yet.", { exact: true })).toBeVisible();
  await expect(page.getByText("No achievements added yet.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Authorised verification history" })).toBeVisible();
  await expect(page.getByText(/verification\.status_changed/)).toBeVisible();
  await page.screenshot({ path: "test-results/admin-student-approved-incomplete.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });

  await openStudentProfile(page, "Synthetic Verified Student");
  await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Profile complete", { exact: true })).toBeVisible();
  await expect(page.getByAltText("Profile photograph for Synthetic Verified Student")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Missing mandatory profile fields" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "LinkedIn" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Instagram" })).toBeVisible();
  await expect(page.getByRole("link", { name: "GitHub" })).toBeVisible();
  await page.screenshot({ path: "test-results/admin-student-complete.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
});

test("administrator profile displays not-submitted, rejected, expired and revoked states", async ({ page }) => {
  await signIn(page, "administrator");
  await expect(page).toHaveURL(/\/admin\/verifications$/);
  for (const scenario of [
    { name: "Synthetic Unverified Student", status: "Not submitted" },
    { name: "Fictional Student Two", status: "Rejected" },
    { name: "Synthetic Expired Student", status: "Expired" },
    { name: "Synthetic Revoked Student", status: "Revoked" },
  ]) {
    await openStudentProfile(page, scenario.name);
    await expect(page.getByText(scenario.status, { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Personal profile" })).toBeVisible();
  }
});

test("students and organisers cannot open administrator student profiles", async ({ page }) => {
  for (const role of ["student_verified", "organiser_verified"] as const) {
    await signIn(page, role);
    await page.goto(`/admin/students/${incompleteFixtureId}`);
    await expect(page).toHaveURL(/\/login\?next=/);
    await expect(page.getByRole("heading", { name: "Log in to Zevunio" })).toBeVisible();
    await page.context().clearCookies();
  }
});

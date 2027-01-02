import { expect, test } from "./qa-test";
import { getLocalTestCredential } from "./helpers";

async function signIn(page: import("@playwright/test").Page, role: "student_verified" | "administrator") {
  const credentials = getLocalTestCredential(role);
  const next = role === "administrator" ? "/admin/ambassadors" : "/ambassadors/dashboard";
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

test("ambassador intake remains disabled and the public page clearly shows its unavailable state", async ({ page }) => {
  await page.goto("/ambassadors");
  await expect(page.getByRole("heading", { name: "Help students discover beyond their campus." })).toBeVisible();
  await expect(page.getByText("Applications are not open right now.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "View application status" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByLabel("Email address")).toBeVisible();
});

test("ambassador dashboard is student-gated and administrator settings keep campaign publishing disabled", async ({ page, browser }) => {
  await page.goto("/ambassadors/dashboard");
  await expect(page).toHaveURL(/\/login/);

  await signIn(page, "student_verified");
  await page.goto("/ambassadors/dashboard");
  await expect(page.getByRole("heading", { name: "Your workspace" })).toBeVisible();
  await expect(page.getByText(/public intake remains disabled/i)).toBeVisible();
  await page.goto("/admin/ambassadors/campaigns");
  await expect(page).not.toHaveURL(/\/admin\/ambassadors\/campaigns/);
  await expect(page.getByRole("heading", { name: "Administrator campaign controls" })).toHaveCount(0);

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  try {
    await signIn(adminPage, "administrator");
    await adminPage.goto("/admin/ambassadors");
    await expect(adminPage.getByRole("heading", {
      name: "Application intake is disabled · Campaigns and tasks are disabled",
      exact: true,
    })).toBeVisible();
  } finally {
    await adminContext.close();
  }
});

test("administrator ambassador work queues render while ordinary students cannot open them", async ({ page, browser }) => {
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  try {
    await signIn(adminPage, "administrator");
    const routes = [
      ["/admin/ambassadors/campaigns", "Ambassador campaign management"],
      ["/admin/ambassadors/tasks", "Task assignments"],
      ["/admin/ambassadors/reviews", "Contribution review queue"],
      ["/admin/ambassadors/campaigns/resources", "Approved campaign resources"],
    ] as const;
    for (const [route, heading] of routes) {
      await adminPage.goto(route);
      await expect(adminPage.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    }
  } finally {
    await adminContext.close();
  }

  await signIn(page, "student_verified");
  for (const route of ["/admin/ambassadors/campaigns", "/admin/ambassadors/tasks", "/admin/ambassadors/reviews", "/admin/ambassadors/campaigns/resources"]) {
    await page.goto(route);
    await expect(page).not.toHaveURL(new RegExp(route.replaceAll("/", "\\/")));
  }
});

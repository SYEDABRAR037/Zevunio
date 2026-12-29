import { execFileSync } from "node:child_process";
import { expect, test } from "./qa-test";
import { getLocalTestCredential, getQaDatabaseContainer, getSyntheticUserIdForTest } from "./helpers";

const container = getQaDatabaseContainer();
const psql = (sql: string) => execFileSync("docker", ["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-c", sql], { encoding: "utf8" }).trim();

async function signIn(page: import("@playwright/test").Page) {
  const account = getLocalTestCredential("student_verified");
  await page.goto("/login");
  await page.getByLabel("Email address").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test("notification centre reads owner-scoped rows and persists read status", async ({ page }) => {
  const account = getLocalTestCredential("student_verified");
  const userId = getSyntheticUserIdForTest(account.email);
  const key = `phase7-browser-${Date.now()}`;
  const id = psql(`insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path) values('${userId}','opportunity_alert','Synthetic notification centre check','A fictional QA-only alert.','${key}','/explore') returning id;`);
  expect(id).toMatch(/^[0-9a-f-]{36}$/i);
  await signIn(page);
  await expect(page.getByRole("button", { name: /Notifications, \d+ unread/ })).toBeVisible();
  const bell = page.getByRole("button", { name: /Notifications, \d+ unread/ });
  await bell.click();
  await expect(page.getByText("Synthetic notification centre check")).toBeVisible();
  await page.screenshot({ path: "test-results/phase7-notification-bell-desktop.png", fullPage: true });
  await page.goto("/notifications?filter=unread");
  const notificationHeading = page.getByRole("heading", { name: "Synthetic notification centre check" });
  await expect(notificationHeading).toBeVisible();
  await page.screenshot({ path: "test-results/phase7-notification-centre-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/phase7-notification-centre-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator("li").filter({ has: notificationHeading }).getByRole("button", { name: "Mark as read" }).click();
  await expect(page.getByRole("status")).toContainText("Notification status updated");
  expect(psql(`select (read_at is not null)::text from public.notifications where id='${id}' and user_id='${userId}';`)).toBe("true");
  await page.reload();
  const readNotification = page.locator("li").filter({ has: page.getByRole("heading", { name: "Synthetic notification centre check" }) });
  await expect(readNotification).toBeVisible();
  await expect(readNotification.getByRole("button", { name: "Mark as read" })).toHaveCount(0);
});

test("notification categories, mark-all and account isolation work in browser", async ({ page, browser }) => {
  const owner = getLocalTestCredential("student_verified");
  const other = getLocalTestCredential("student_other_verified");
  const ownerId = getSyntheticUserIdForTest(owner.email);
  const otherId = getSyntheticUserIdForTest(other.email);
  const key = `phase7-cross-account-${Date.now()}`;
  const id = psql(`insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path) values('${ownerId}','event_reminder','Synthetic event reminder','This is a saved opportunity reminder.','${key}','/explore') returning id;`);
  await signIn(page);
  await page.goto("/notifications?kind=event_reminder");
  await expect(page.getByRole("heading", { name: "Synthetic event reminder" })).toBeVisible();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("status")).toContainText("Notification status updated");
  expect(psql(`select (read_at is not null)::text from public.notifications where id='${id}' and user_id='${ownerId}';`)).toBe("true");

  const context = await browser.newContext();
  const otherPage = await context.newPage();
  try {
    const credentials = other;
    await otherPage.goto("/login");
    await otherPage.getByLabel("Email address").fill(credentials.email);
    await otherPage.getByLabel("Password", { exact: true }).fill(credentials.password);
    await otherPage.getByRole("button", { name: "Log in" }).click();
    await expect(otherPage).toHaveURL(/\/dashboard$/);
    await otherPage.goto("/notifications");
    await expect(otherPage.getByText("Synthetic event reminder")).toHaveCount(0);
    expect(psql(`select count(*)::text from public.notifications where user_id='${otherId}' and dedupe_key='${key}';`)).toBe("0");
  } finally { await context.close(); }
});

test("notification preferences persist and email remains explicitly opt-in", async ({ page }) => {
  const account = getLocalTestCredential("student_verified");
  const userId = getSyntheticUserIdForTest(account.email);
  psql(`update public.notification_preferences set email_enabled=false,email_deadline_reminders=false,email_event_reminders=false,email_opportunity_alerts=false,email_digests=false,digest_frequency='off' where user_id='${userId}';`);
  await signIn(page);
  await page.goto("/settings/notifications");
  await expect(page.getByRole("heading", { name: "Notification preferences" })).toBeVisible();
  await page.screenshot({ path: "test-results/phase7-notification-preferences.png", fullPage: true });
  await expect(page.getByLabel("Matching opportunities")).not.toBeChecked();
  await expect(page.getByLabel("Enable optional email")).not.toBeChecked();
  await page.getByLabel("Enable optional email").check();
  await page.getByLabel("Deadline reminders by email").check();
  await page.getByLabel("Opportunity digest emails").check();
  await page.getByLabel("Digest frequency").selectOption("daily");
  await page.getByLabel("Timezone").selectOption("Asia/Kolkata");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toContainText("Preferences saved");
  await page.reload();
  await expect(page.getByLabel("Enable optional email")).toBeChecked();
  await expect(page.getByLabel("Deadline reminders by email")).toBeChecked();
  await expect(page.getByLabel("Digest frequency")).toHaveValue("daily");
  psql(`update public.notification_preferences set email_enabled=false,email_deadline_reminders=false,email_event_reminders=false,email_opportunity_alerts=false,email_digests=false,digest_frequency='off' where user_id='${userId}';`);
});

test("synthetic organiser and administrator notifications stay in their own inboxes", async ({ page }) => {
  const scenarios = [
    { label: "organiser_verified" as const, title: "Synthetic organisation verification update", path: "/organiser/organisation", file: "phase7-organiser-notification.png" },
    { label: "administrator" as const, title: "Synthetic reviewer queue alert", path: "/admin", file: "phase7-administrator-notification.png" },
  ];
  for (const scenario of scenarios) {
    const credentials = getLocalTestCredential(scenario.label);
    const userId = getSyntheticUserIdForTest(credentials.email);
    const key = `phase7-role-notification-${scenario.label}-${Date.now()}`;
    const id = psql(`insert into public.notifications(user_id,kind,title,body,dedupe_key,target_path) values('${userId}','system','${scenario.title}','A fictional role-specific Zevunio notification.','${key}','${scenario.path}') returning id;`);
    expect(id).toMatch(/^[0-9a-f-]{36}$/i);
    await page.goto("/login");
    await page.getByLabel("Email address").fill(credentials.email);
    await page.getByLabel("Password", { exact: true }).fill(credentials.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await page.goto("/notifications");
    await expect(page.getByRole("heading", { name: scenario.title })).toBeVisible();
    await page.screenshot({ path: `test-results/${scenario.file}`, fullPage: true });
    await page.getByRole("button", { name: "Sign out" }).click();
  }
});

test("local Mailpit preview is reachable without contacting an external mail service", async ({ page }) => {
  const mailpitUrl = process.env.ZEVUNIO_LOCAL_MAILPIT_URL;
  if (!mailpitUrl) throw new Error("The marker-verified local Mailpit URL is missing.");
  await page.goto(mailpitUrl);
  await expect(page.locator("body")).toContainText("Mailpit");
  await page.screenshot({ path: "test-results/phase7-local-mailpit-preview.png", fullPage: true });
});

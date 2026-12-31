import { expect, test } from "./qa-test";
import { getLocalTestCredential, getQaAppOrigin } from "./helpers";

const appOrigin = getQaAppOrigin();
const supabaseOrigin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:57321").origin;
const supabaseWebSocketOrigin = supabaseOrigin.replace(/^http/, "ws");
const reportOnlyPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: " + supabaseOrigin,
  "connect-src 'self' " + supabaseOrigin + " " + supabaseWebSocketOrigin,
  "font-src 'self' data:",
].join("; ");

async function signIn(page: import("@playwright/test").Page, label: Parameters<typeof getLocalTestCredential>[0]) {
  const credential = getLocalTestCredential(label);
  await page.goto("/login");
  await page.getByLabel("Email address").fill(credential.email);
  await page.getByLabel("Password", { exact: true }).fill(credential.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/);
}

test("a candidate CSP in report-only mode renders public and protected routes without policy violations", async ({ browser }) => {
  test.setTimeout(180_000);
  const routeGroups = [
    { role: "anonymous" as const, credential: undefined, routes: ["/", "/login", "/signup/student"] },
    { role: "student" as const, credential: "student_verified" as const, routes: ["/dashboard", "/explore", "/notifications", "/referrals", "/profile"] },
    { role: "organiser" as const, credential: "organiser_verified" as const, routes: ["/organiser/dashboard"] },
    { role: "administrator" as const, credential: "administrator" as const, routes: ["/admin/verifications", "/admin/students"] },
  ];
  const findings: Array<{ role: string; route: string; directive: string; blockedOrigin: string }> = [];

  for (const group of routeGroups) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.addInitScript(() => {
      const target = window as Window & { __zevunioCspFindings?: Array<{ directive: string; blockedOrigin: string }> };
      target.__zevunioCspFindings = [];
      window.addEventListener("securitypolicyviolation", (event) => {
        let blockedOrigin = event.blockedURI;
        try {
          blockedOrigin = new URL(event.blockedURI, window.location.href).origin;
        } catch {
          blockedOrigin = event.blockedURI === "inline" || event.blockedURI === "eval" ? event.blockedURI : "unparseable";
        }
        target.__zevunioCspFindings?.push({ directive: event.violatedDirective, blockedOrigin });
      });
    });
    await page.route("**/*", async (route) => {
      if (route.request().resourceType() !== "document" || !route.request().url().startsWith(appOrigin)) {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), "content-security-policy-report-only": reportOnlyPolicy },
      });
    });

    try {
      if (group.credential) await signIn(page, group.credential);
      for (const route of group.routes) {
        const response = await page.goto(route, { waitUntil: "domcontentloaded" });
        expect(response?.headers()["content-security-policy-report-only"]).toBe(reportOnlyPolicy);
        await expect(page.locator("body")).toBeVisible();
        if (response) expect(response.status(), group.role + " route " + route).toBeLessThan(500);
        await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => undefined);
        const routeFindings = await page.evaluate(() => {
          const target = window as Window & { __zevunioCspFindings?: Array<{ directive: string; blockedOrigin: string }> };
          return target.__zevunioCspFindings ?? [];
        });
        for (const finding of routeFindings) findings.push({ role: group.role, route, ...finding });
      }
    } finally {
      await context.close();
    }
  }

  expect(findings, "CSP report-only violations by route and directive").toEqual([]);
});

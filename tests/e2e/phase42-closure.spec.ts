import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "./qa-test";
import { getLocalTestCredential, getQaAppOrigin, getQaDatabaseContainer, getQaProjectId, getSyntheticUserIdForTest } from "./helpers";

const require = createRequire(`${process.cwd()}/tests/e2e/phase42-closure.spec.ts`);
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const widths = [375, 390, 768, 1280, 1440];
const responsiveRoleFilter = process.env.ZEVUNIO_QA_RESPONSIVE_ROLE;
const responsiveRouteFilter = process.env.ZEVUNIO_QA_RESPONSIVE_ROUTE;
const responsiveWidthFilter = Number(process.env.ZEVUNIO_QA_RESPONSIVE_WIDTH) || null;
const opportunityId = "50000000-0000-4000-8000-000000000001";
const qaRestContainer = `supabase_rest_${getQaProjectId()}`;

function setQaRestAvailability(available: boolean) {
  getLocalTestCredential("student_verified");
  if (process.env.ZEVUNIO_LOCAL_DB_CONTAINER !== getQaDatabaseContainer()) {
    throw new Error("The simulated PostgREST outage is restricted to the marked disposable QA project.");
  }
  const actualContainer = execFileSync("docker", ["inspect", "--format", "{{.Name}}", qaRestContainer], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  if (actualContainer !== `/${qaRestContainer}`) throw new Error("The isolated PostgREST container name did not match the QA marker.");
  execFileSync("docker", available ? ["start", qaRestContainer] : ["stop", "--time", "1", qaRestContainer], { stdio: "ignore" });
}

async function signIn(page: import("@playwright/test").Page, label: Parameters<typeof getLocalTestCredential>[0]) {
  const credential = getLocalTestCredential(label);
  await page.goto("/login");
  await page.getByLabel("Email address").fill(credential.email);
  await page.getByLabel("Password", { exact: true }).fill(credential.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

const routeGroups = [
  {
    role: "anonymous" as const,
    routes: ["/", "/login", "/signup", "/signup/student", "/signup/organiser", "/signup/check-email", "/signup/resend", "/forgot-password", "/reset-password", "/dashboard", "/admin/verifications"],
  },
  {
    role: "student_verified" as const,
    routes: ["/dashboard", "/explore", "/saved", `/opportunities/${opportunityId}`, "/opportunities/submit", "/submissions", "/profile", "/profile/complete", "/verification/status", "/settings", "/onboarding/student"],
  },
  {
    role: "student_unverified" as const,
    routes: ["/onboarding/student", "/verification/status", "/profile/complete", "/dashboard", "/explore", "/saved", "/opportunities/submit"],
  },
  {
    role: "organiser_verified" as const,
    routes: ["/organiser/dashboard", "/onboarding/organiser", "/verification/status", "/settings", "/dashboard", "/explore"],
  },
  {
    role: "organiser_unverified" as const,
    routes: ["/onboarding/organiser", "/verification/status", "/organiser/dashboard", "/dashboard"],
  },
  {
    role: "administrator" as const,
    routes: ["/admin/verifications", "/admin/students", "/admin/students/__synthetic_student__", "/admin/opportunity-submissions", "/admin/college-requests", "/dashboard"],
  },
  {
    role: "moderator" as const,
    routes: ["/admin/verifications", "/admin/opportunity-submissions", "/admin/students", "/dashboard"],
  },
];

test("all implemented route groups reflow without horizontal overflow at five target widths", async ({ browser }) => {
  test.setTimeout(300_000);
  const failures: Array<{
    role: string; route: string; width: number; scrollWidth: number;
    metrics: { viewport: number; htmlClientWidth: number; htmlScrollWidth: number; bodyClientWidth: number; bodyScrollWidth: number };
    ancestors: Array<{ tag: string; className: string; width: number; right: number; clientWidth: number; scrollWidth: number; overflowX: string }>;
    overflowingElements: Array<{ tag: string; id: string; className: string; width: number; right: number }>;
  }> = [];
  for (const group of routeGroups.filter(({ role }) => !responsiveRoleFilter || role === responsiveRoleFilter)) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    try {
      if (group.role !== "anonymous") await signIn(page, group.role);
      for (const routePattern of group.routes.filter((route) => !responsiveRouteFilter || route.includes(responsiveRouteFilter))) {
        const route = routePattern === "/admin/students/__synthetic_student__"
          ? `/admin/students/${getSyntheticUserIdForTest(getLocalTestCredential("student_verified").email)}`
          : routePattern;
      await page.setViewportSize({ width: 1280, height: 900 });
      const response = await page.goto(route, { waitUntil: "load" });
      await page.waitForLoadState("networkidle");
      await expect(page.locator("body")).toBeVisible();
      if (response && [404, 500].includes(response.status())) {
        throw new Error(`${group.role} route ${route} returned HTTP ${response.status()}.`);
      }
        for (const width of widths.filter((candidate) => !responsiveWidthFilter || candidate === responsiveWidthFilter)) {
          await page.setViewportSize({ width, height: 900 });
        await page.evaluate(() => new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
        }));
          const metrics = await page.evaluate(() => ({
            viewport: window.innerWidth,
            htmlClientWidth: document.documentElement.clientWidth,
            htmlScrollWidth: document.documentElement.scrollWidth,
            bodyClientWidth: document.body.clientWidth,
            bodyScrollWidth: document.body.scrollWidth,
          }));
          const scrollWidth = Math.max(metrics.htmlScrollWidth, metrics.bodyScrollWidth);
          if (scrollWidth > width) {
            const diagnostics = await page.evaluate(() => {
              const elements = [...document.querySelectorAll<HTMLElement>("body *")];
              const table = document.querySelector<HTMLElement>("table");
              const ancestors = [];
              for (let current = table; current; current = current.parentElement) {
                const rect = current.getBoundingClientRect();
                ancestors.push({ tag: current.tagName, className: typeof current.className === "string" ? current.className : "", width: Math.round(rect.width), right: Math.round(rect.right), clientWidth: current.clientWidth, scrollWidth: current.scrollWidth, overflowX: getComputedStyle(current).overflowX });
                if (current === document.body) break;
              }
              const overflowingElements = elements
              .map((element) => {
                const rect = element.getBoundingClientRect();
                return { tag: element.tagName, id: element.id, className: typeof element.className === "string" ? element.className : "", width: Math.round(rect.width), right: Math.round(rect.right) };
              })
              .filter((element) => element.right > window.innerWidth + 1 && element.width > 0)
              .sort((first, second) => second.right - first.right)
              .slice(0, 8);
              return { metrics: { viewport: window.innerWidth, htmlClientWidth: document.documentElement.clientWidth, htmlScrollWidth: document.documentElement.scrollWidth, bodyClientWidth: document.body.clientWidth, bodyScrollWidth: document.body.scrollWidth }, overflowingElements, ancestors };
            });
            failures.push({ role: group.role, route, width, scrollWidth, ...diagnostics });
            if (group.role === "administrator" && route === "/admin/students") {
              await page.screenshot({ path: `test-results/phase42-overflow-admin-students-${width}.png`, fullPage: true, style: "nextjs-portal { display: none !important; }" });
            }
          }
          if (group.role === "student_verified" && route === "/explore" && width === 375) {
            await page.screenshot({ path: "test-results/phase42-explore-mobile-375.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
          }
          if (group.role === "administrator" && route === "/admin/students" && width === 1440) {
            await page.screenshot({ path: "test-results/phase42-admin-students-desktop.png", fullPage: true, style: "nextjs-portal { display: none !important; }" });
          }
        }
      }
    } finally {
      await context.close();
    }
  }
  expect(failures).toEqual([]);
});

test("role-aware internal link crawl finds no broken or server-error routes", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const samples: Array<{ role: string; routes: string[]; label?: Parameters<typeof getLocalTestCredential>[0] }> = [
    { role: "anonymous", routes: ["/", "/login", "/signup", "/signup/student", "/signup/organiser", "/forgot-password"] },
    { role: "student", label: "student_verified", routes: ["/dashboard", "/explore", "/saved", "/profile", "/verification/status", "/submissions"] },
    { role: "unverified student", label: "student_unverified", routes: ["/verification/status", "/onboarding/student"] },
    { role: "organiser", label: "organiser_verified", routes: ["/organiser/dashboard", "/settings"] },
    { role: "moderator", label: "moderator", routes: ["/admin/verifications", "/admin/opportunity-submissions"] },
    { role: "administrator", label: "administrator", routes: ["/admin/verifications", "/admin/students", "/admin/college-requests"] },
  ];
  const appOrigin = new URL(baseURL ?? getQaAppOrigin()).origin;
  const failures: string[] = [];
  let checkedLinks = 0;
  for (const sample of samples) {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      if (sample.label) await signIn(page, sample.label);
      const candidates = new Set<string>();
      for (const route of sample.routes) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        const links = await page.locator("a[href]").evaluateAll((anchors) => anchors.map((anchor) => {
          const element = anchor as HTMLAnchorElement;
          return { href: element.href, target: element.target, rel: element.rel };
        }));
        for (const link of links) {
          let url: URL;
          try {
            url = new URL(link.href);
          } catch {
            failures.push(`${sample.role}: malformed link destination`);
            continue;
          }
          if (url.origin !== appOrigin) {
            if (url.protocol !== "https:" || url.username || url.password) failures.push(`${sample.role}: unsafe external link scheme or credentials`);
            if (link.target === "_blank" && !/(?:^|\s)(?:noopener|noreferrer)(?:\s|$)/i.test(link.rel)) failures.push(`${sample.role}: external new-window link lacks noopener/noreferrer`);
            continue;
          }
          if (url.pathname !== "/auth/callback") candidates.add(`${url.pathname}${url.search}`);
        }
      }
      for (const href of candidates) {
        const response = await page.goto(href, { waitUntil: "domcontentloaded" });
        checkedLinks += 1;
        if (response && [404, 500].includes(response.status())) failures.push(`${sample.role}: ${href} returned ${response.status()}`);
      }
    } finally {
      await context.close();
    }
  }
  expect(checkedLinks).toBeGreaterThan(20);
  expect(failures).toEqual([]);
});

test("public navigation exposes a visible keyboard focus indicator", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.locator('header a[href="/"]')).toBeFocused();
  await expect(page.locator(":focus-visible")).toHaveCount(1);
});

test("Explore preserves filters, defaults malformed filter values, and recovers after a PostgREST outage", async ({ page }) => {
  test.setTimeout(90_000);
  const student = getLocalTestCredential("student_verified");
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/explore?q=Student+Innovation+Sprint&pricing=paid&sort=closing&registration=open");
  await expect(page.locator('input[name="q"]')).toHaveValue("Student Innovation Sprint");
  await expect(page.locator('select[name="pricing"]')).toHaveValue("paid");
  await expect(page.locator('select[name="sort"]')).toHaveValue("closing");
  await expect(page.locator('select[name="registration"]')).toHaveValue("open");
  await page.reload();
  await expect(page.locator('select[name="pricing"]')).toHaveValue("paid");

  await page.goto("/explore?sort=not-a-sort&pricing=bogus&format=teleport&registration=broken&page=-4");
  await expect(page.locator('select[name="sort"]')).toHaveValue("recommended");
  await expect(page.locator('select[name="pricing"]')).toHaveValue("all");
  await expect(page.locator('select[name="format"]')).toHaveValue("");
  await expect(page.locator('select[name="registration"]')).toHaveValue("all");
  await expect(page.getByRole("heading", { name: "Explore opportunities" })).toBeVisible();

  await page.goto("/explore?q=phase42-no-matching-opportunity-9f32a1");
  await expect(page.getByText("No opportunities found", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Reset filters" }).click();
  await expect(page).toHaveURL(/\/explore$/);

  await page.goto("/explore");
  setQaRestAvailability(false);
  try {
    await page.reload({ waitUntil: "domcontentloaded", timeout: 45_000 });
    await expect(page.getByText("Search is temporarily unavailable.", { exact: true })).toBeVisible();
  } finally {
    setQaRestAvailability(true);
  }
  const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!apiUrl || !publishableKey) throw new Error("The isolated Supabase API environment is incomplete.");
  await expect.poll(async () => {
    const response = await page.request.get(`${apiUrl}/rest/v1/`, { headers: { apikey: publishableKey } });
    return response.status();
  }, { timeout: 30_000 }).toBe(200);
  await page.getByRole("link", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "Explore opportunities" })).toBeVisible();
  await expect(page.getByText("Search is temporarily unavailable.", { exact: true })).toHaveCount(0);
});

test("axe scans representative public, student and administrator screens for WCAG 2.2 A/AA issues", async ({ browser }, testInfo) => {
  test.setTimeout(180_000);
  const results: Array<{ role: string; route: string; violations: Array<{ id: string; impact: string | null; help: string; nodes: Array<{ target: string[]; html: string; failureSummary: string | null }> }> }> = [];
  const groups = [
    { role: "anonymous", label: undefined, routes: ["/", "/login", "/signup/student", "/forgot-password"] },
    { role: "student", label: "student_verified" as const, routes: ["/dashboard", "/explore", `/opportunities/${opportunityId}`, "/saved", "/opportunities/submit", "/submissions", "/profile", "/verification/status"] },
    { role: "administrator", label: "administrator" as const, routes: ["/admin/verifications", "/admin/students", `/admin/students/${getSyntheticUserIdForTest(getLocalTestCredential("student_verified").email)}`, "/admin/opportunity-submissions"] },
  ];
  for (const group of groups) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    try {
      if (group.label) await signIn(page, group.label);
      for (const route of group.routes) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        await expect(page.locator("body")).toBeVisible();
        await page.addScriptTag({ content: axeSource });
        const violations = await page.evaluate(async () => {
          const axe = (window as unknown as { axe: { run: (root: Document, options: unknown) => Promise<{ violations: Array<{ id: string; impact: string | null; help: string; nodes: Array<{ target: string[]; html: string; failureSummary?: string }> }> }> } }).axe;
          const report = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
          return report.violations.map(({ id, impact, help, nodes }) => ({ id, impact, help, nodes: nodes.map(({ target, html, failureSummary }) => ({ target, html: html.slice(0, 300), failureSummary: failureSummary?.slice(0, 600) ?? null })) }));
        });
        results.push({ role: group.role, route, violations });
      }
    } finally {
      await context.close();
    }
  }
  await testInfo.attach("phase42-axe-scan.json", { body: Buffer.from(JSON.stringify(results, null, 2)), contentType: "application/json" });
  const failures = results.filter(({ violations }) => violations.length > 0);
  const safeViolations = failures.flatMap(({ route, violations }) => violations.map(({ id, impact }) => {
    const safeRoute = route.replace(/^\/admin\/students\/[^/]+$/, "/admin/students/[id]");
    return `${safeRoute}|${id}|${impact ?? "unknown"}`;
  })).slice(0, 12).join(",");
  expect(failures, `ZEVUNIO_A11Y_DIAGNOSTIC ${safeViolations || "none"}`).toEqual([]);
});

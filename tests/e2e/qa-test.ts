import { expect, test as base } from "@playwright/test";
import { writeFileSync } from "node:fs";

type Diagnostics = {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
  httpErrors: string[];
  serverResponses: string[];
  mainFrameNavigations: string[];
};

function safeRoute(rawUrl: string) {
  try {
    const url = new URL(rawUrl);
    const path = url.pathname
      .replace(/\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?=\/|$)/gi, "/[id]")
      .replace(/\/[a-f0-9]{40,}(?=\/|$)/gi, "/[token]")
      .replace(/\/\d{2,}(?=\/|$)/g, "/[id]");
    return /^\/(?:[A-Za-z0-9_-]+|\[[A-Za-z0-9_]+\])(?:\/(?:[A-Za-z0-9_-]+|\[[A-Za-z0-9_]+\]))*\/?$/.test(path) ? path : undefined;
  } catch {
    return undefined;
  }
}

async function safePageState(page: import("@playwright/test").Page) {
  const route = safeRoute(page.url());
  if (route === "/login") return "login";
  const headings = await page.locator("h1").allTextContents();
  const safeHeadings = headings.map((heading) => heading.trim().toLowerCase());
  if (route === "/admin/ambassadors/recognition" && safeHeadings.includes("recognition, resources, and partnership review")) return "recognition_review";
  if (route?.startsWith("/ambassadors/") && safeHeadings.length > 0 && !safeHeadings.some((heading) => /error|unavailable|failed|not found/.test(heading))) return "student_recognition";
  if (safeHeadings.some((heading) => /error|unavailable|failed|not found/.test(heading))) return route?.startsWith("/admin/ambassadors/") ? "recognition_unavailable" : "error_state";
  if (await page.getByRole("alert").count()) return "error_state";
  return "other";
}

export const test = base.extend({
  page: async ({ page }, use, testInfo) => {
    const diagnostics: Diagnostics = {
      consoleErrors: [],
      pageErrors: [],
      failedRequests: [],
      httpErrors: [],
      serverResponses: [],
      mainFrameNavigations: [],
    };

    page.on("console", (message) => {
      if (message.type() === "error") diagnostics.consoleErrors.push(message.text());
    });
    page.on("pageerror", (error) => diagnostics.pageErrors.push(error.message));
    page.on("requestfailed", (request) => {
      diagnostics.failedRequests.push(`${request.method()} ${request.url()} :: ${request.failure()?.errorText ?? "unknown failure"}`);
    });
    page.on("response", (response) => {
      if (response.status() >= 400) diagnostics.httpErrors.push(`${response.status()} ${response.request().method()} ${response.url()}`);
      if (response.status() >= 500) diagnostics.serverResponses.push(`${response.status()} ${response.request().method()} ${response.url()}`);
    });
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) {
        const route = safeRoute(frame.url());
        if (route) diagnostics.mainFrameNavigations.push(route);
      }
    });

    const runPageFixture = use;
    await runPageFixture(page);
    const route = safeRoute(page.url());
    const state = await safePageState(page);
    if (route) testInfo.annotations.push({ type: "zevunio-route", description: route });
    testInfo.annotations.push({ type: "zevunio-actual-page-state", description: state });
    const safeDiagnostics = JSON.parse(JSON.stringify(diagnostics, (_key, value: unknown) => {
      if (typeof value !== "string") return value;
      return value
        .replace(/\b(sb_secret_|sb_publishable_)[A-Za-z0-9_-]+/g, "[REDACTED_KEY]")
        .replace(/\beyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/g, "[REDACTED_TOKEN]")
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
        .replace(/(https?:\/\/[^\s?]+)\?[^\s]*/g, "$1");
    })) as Diagnostics;
    writeFileSync(testInfo.outputPath("browser-diagnostics.json"), `${JSON.stringify(safeDiagnostics, null, 2)}\n`);
    await testInfo.attach("browser-diagnostics.json", {
      body: Buffer.from(JSON.stringify(safeDiagnostics, null, 2)),
      contentType: "application/json",
    });
    if (diagnostics.pageErrors.length > 0) {
      throw new Error(`Unhandled browser exception: ${diagnostics.pageErrors.join(" | ")}`);
    }
    if (diagnostics.serverResponses.length > 0) {
      throw new Error(`Unexpected server error response: ${diagnostics.serverResponses.join(" | ")}`);
    }
  },
});

export { expect };

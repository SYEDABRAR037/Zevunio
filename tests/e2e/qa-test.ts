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
      if (frame === page.mainFrame()) diagnostics.mainFrameNavigations.push(frame.url());
    });

    const runPageFixture = use;
    await runPageFixture(page);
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

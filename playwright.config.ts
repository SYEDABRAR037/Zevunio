import { loadEnvConfig } from "@next/env";
import { defineConfig, devices } from "@playwright/test";

loadEnvConfig(process.cwd());

const appPort = process.env.PLAYWRIGHT_APP_PORT ?? "3000";
const baseURL = process.env.NEXT_PUBLIC_APP_URL ?? `http://127.0.0.1:${appPort}`;
const isolatedQaMode = process.env.ZEVUNIO_QA_MODE === "1";
const hostedSafeQa = process.env.GITHUB_ACTIONS === "true" && process.env.ZEVUNIO_QA_PUBLIC_DATA_ONLY === "1";
const webServerCommand = isolatedQaMode
  ? `npm run start -- --hostname 127.0.0.1 --port ${appPort}`
  : `npm run dev -- --hostname 127.0.0.1 --port ${appPort}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: 1,
  expect: { timeout: 10_000 },
  reporter: hostedSafeQa
    ? [["./scripts/qa-playwright-reporter.mjs"]]
    : [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: webServerCommand,
    url: baseURL,
    // QA must exercise a freshly built isolated app and must not attach to a
    // stale or unrelated server. Keep the convenient dev-server behavior for
    // the ordinary local E2E command.
    reuseExistingServer: isolatedQaMode ? false : !process.env.CI,
    timeout: 120_000,
  },
});

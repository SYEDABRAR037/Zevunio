import { expect, test } from "./qa-test";

test("malformed ambassador tracking links fail closed without caching", async ({ page }) => {
  const response = await page.goto("/g/not-a-valid-tracking-code");
  expect(response?.status()).toBe(404);
  expect(response?.headers()["cache-control"]).toContain("private, no-store");
  expect(response?.headers()["x-content-type-options"]).toBe("nosniff");
  await expect(page.getByText("This Zevunio link is unavailable or has expired.")).toBeVisible();
});

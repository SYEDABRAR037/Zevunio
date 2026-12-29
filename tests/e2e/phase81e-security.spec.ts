import { expect, test } from "./qa-test";
import { getLocalTestCredential } from "./helpers";

async function signInStudent(page: import("@playwright/test").Page) {
  const student = getLocalTestCredential("student_verified");
  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test("public pages include conservative browser security headers", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  const headers = response?.headers();
  expect(headers?.["x-content-type-options"]).toBe("nosniff");
  expect(headers?.["x-frame-options"]).toBe("DENY");
  expect(headers?.["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers?.["permissions-policy"]).toBe("camera=(), microphone=(), geolocation=()");
});

test("private profile, notification and referral pages return no-store responses", async ({ page }) => {
  await signInStudent(page);
  for (const route of ["/profile", "/profile/complete", "/notifications", "/referrals"]) {
    const response = await page.goto(route);
    expect(response?.status(), `${route} should resolve for a current verified synthetic student`).toBe(200);
    expect(response?.headers()["cache-control"], `${route} should not be stored`).toContain("no-store");
  }
});

test("cookie-authenticated student and organisation uploads reject cross-origin requests before reading images", async ({ page }) => {
  await signInStudent(page);
  for (const endpoint of [
    "/api/verification/student",
    "/api/verification/organisations/00000000-0000-4000-8000-000000000001",
  ]) {
    const response = await page.request.post(endpoint, {
      headers: { origin: "https://attacker.example" },
      multipart: {
        document: {
          name: "synthetic-invalid-image.png",
          mimeType: "image/png",
          buffer: Buffer.from("SYNTHETIC INVALID FILE - ORIGIN CHECK TEST"),
        },
      },
    });
    expect(response.status(), endpoint).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ message: "Request origin was not accepted." });
  }
});

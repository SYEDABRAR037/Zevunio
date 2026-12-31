import { expect, test } from "./qa-test";
import { getLocalTestCredential } from "./helpers";

function contrastRatio(foreground: string, background: string) {
  const luminance = (color: string) => {
    const channels = color.match(/[\d.]+/g)?.slice(0, 3).map(Number);
    if (!channels || channels.length !== 3) throw new Error(`Unexpected browser color value: ${color}`);
    const linear = channels.map((channel) => {
      const normalized = channel / 255;
      return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
  };
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

test("student login and discovery navigation work with keyboard activation", async ({ page }) => {
  const student = getLocalTestCredential("student_verified");

  await page.goto("/login");
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  const loginButton = page.getByRole("button", { name: "Log in" });
  const buttonColors = await loginButton.evaluate((element) => {
    const styles = getComputedStyle(element);
    return { foreground: styles.color, background: styles.backgroundColor };
  });
  expect(contrastRatio(buttonColors.foreground, buttonColors.background)).toBeGreaterThanOrEqual(4.5);
  const primaryLink = page.getByRole("link", { name: /Choose an account type/ });
  const linkColors = await primaryLink.evaluate((element) => ({
    foreground: getComputedStyle(element).color,
    background: getComputedStyle(document.body).backgroundColor,
  }));
  expect(contrastRatio(linkColors.foreground, linkColors.background)).toBeGreaterThanOrEqual(4.5);
  await loginButton.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/dashboard$/);

  const discoveryNavigation = page.getByRole("navigation", { name: "Student discovery" }).last();
  const exploreLink = discoveryNavigation.getByRole("link", { name: "Explore" });
  await expect(exploreLink).toHaveAccessibleName("Explore");
  await exploreLink.focus();
  await expect(exploreLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/explore$/);
  await expect(page.getByRole("heading", { name: "Explore opportunities" })).toBeVisible();
});

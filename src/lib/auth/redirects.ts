const safePaths = new Set([
  "/",
  "/dashboard",
  "/settings",
  "/settings/privacy",
  "/onboarding/student",
  "/onboarding/organiser",
  "/organiser/dashboard",
  "/organiser/opportunities",
  "/verification/status",
  "/admin/verifications",
  "/admin/organiser-opportunities",
  "/admin/ambassadors/recognition",
  "/ambassadors/achievements",
  "/reset-password",
]);

export function getSafeReturnPath(value: FormDataEntryValue | string | null | undefined, fallback = "/dashboard") {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }

  const pathname = value.split(/[?#]/, 1)[0];
  return safePaths.has(pathname) ? pathname : fallback;
}

export function getTrustedSiteOrigin() {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!configuredUrl) {
    throw new Error("NEXT_PUBLIC_APP_URL is required for authentication redirects.");
  }

  const siteUrl = new URL(configuredUrl);
  const isLoopback = siteUrl.hostname === "127.0.0.1" || siteUrl.hostname === "localhost";

  if (siteUrl.username || siteUrl.password || (siteUrl.protocol !== "https:" && !(isLoopback && siteUrl.protocol === "http:"))) {
    throw new Error("NEXT_PUBLIC_APP_URL must use HTTPS outside local development.");
  }

  return siteUrl.origin;
}

export function createAuthCallbackUrl(nextPath: string) {
  const callbackUrl = new URL("/auth/callback", getTrustedSiteOrigin());
  callbackUrl.searchParams.set("next", getSafeReturnPath(nextPath));
  return callbackUrl.toString();
}

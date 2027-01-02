import { isIP } from "node:net";

/** Public indexing is disabled unless explicitly enabled on a production origin. */
export function getPublicIndexingOrigin(env = process.env) {
  if (env.NODE_ENV !== "production" || env.ZEVUNIO_PUBLIC_INDEXING_ENABLED !== "true") return null;
  try {
    const url = new URL(env.NEXT_PUBLIC_APP_URL ?? "");
    const hostname = url.hostname.toLowerCase();
    if (
      url.protocol !== "https:" || url.username !== "" || url.password !== "" ||
      url.pathname !== "/" || url.search !== "" || url.hash !== "" ||
      !hostname.includes(".") || hostname === "localhost" || hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") || hostname.endsWith(".invalid") || hostname.endsWith(".example") ||
      hostname.endsWith(".test") || isIP(hostname) !== 0
    ) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function getRobotsDocument(origin) {
  if (!origin) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/account-deletion", "/admin", "/admin/", "/ambassadors", "/ambassadors/",
        "/api", "/api/", "/auth/", "/credentials/",
        "/dashboard", "/explore", "/g/", "/login", "/notifications", "/onboarding/",
        "/opportunities/", "/organiser/", "/profile", "/referrals", "/reset-password",
        "/saved", "/settings", "/settings/", "/signup", "/signup/", "/submissions",
        "/support", "/legal/", "/verification/",
      ],
    },
    sitemap: `${origin}/sitemap.xml`,
  };
}

export function getPublicSitemap(origin) {
  if (!origin) return [];
  return [{ url: origin, changeFrequency: "weekly", priority: 1 }];
}

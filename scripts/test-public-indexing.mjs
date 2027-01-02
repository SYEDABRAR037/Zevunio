import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { getPublicIndexingOrigin, getPublicSitemap, getRobotsDocument } from "../src/lib/seo/public-indexing.mjs";

const production = {
  NODE_ENV: "production",
  ZEVUNIO_PUBLIC_INDEXING_ENABLED: "true",
  NEXT_PUBLIC_APP_URL: "https://zevunio.in",
};

test("public indexing is disabled unless explicitly enabled in production", () => {
  assert.equal(getPublicIndexingOrigin({ ...production, ZEVUNIO_PUBLIC_INDEXING_ENABLED: "false" }), null);
  assert.equal(getPublicIndexingOrigin({ ...production, NODE_ENV: "development" }), null);
  assert.deepEqual(getRobotsDocument(null), { rules: { userAgent: "*", disallow: "/" } });
  assert.deepEqual(getPublicSitemap(null), []);
});

test("public indexing accepts only a clean public HTTPS origin", () => {
  assert.equal(getPublicIndexingOrigin(production), "https://zevunio.in");
  for (const NEXT_PUBLIC_APP_URL of [
    "http://zevunio.example",
    "https://user:password@zevunio.example",
    "https://zevunio.example/path",
    "https://localhost",
    "https://app.localhost",
    "https://zevunio.invalid",
    "https://zevunio.example",
    "https://zevunio.test",
    "https://127.0.0.1",
    "https://[::1]",
  ]) {
    assert.equal(getPublicIndexingOrigin({ ...production, NEXT_PUBLIC_APP_URL }), null, NEXT_PUBLIC_APP_URL);
  }
});

test("enabled robots and sitemap expose only the public root to indexing", async () => {
  const origin = getPublicIndexingOrigin(production);
  assert.equal(getPublicSitemap(origin).length, 1);
  assert.equal(getPublicSitemap(origin)[0].url, origin);
  const robots = getRobotsDocument(origin);
  assert.equal(robots.sitemap, `${origin}/sitemap.xml`);
  assert.ok(robots.rules.disallow.includes("/profile"));
  assert.ok(robots.rules.disallow.includes("/g/"));
  assert.ok(robots.rules.disallow.includes("/api/"));
  assert.equal(robots.rules.allow, "/");
  const trackingRoute = await readFile(new URL("../src/app/g/[code]/route.ts", import.meta.url), "utf8");
  assert.match(trackingRoute, /X-Robots-Tag.*noindex, nofollow, noarchive/);
  const invitationRoute = await readFile(new URL("../src/app/organiser/invitations/accept/page.tsx", import.meta.url), "utf8");
  assert.match(invitationRoute, /noIndexMetadata\("Accept organisation invitation"\)/);
});

import type { MetadataRoute } from "next";
import { getPublicIndexingOrigin, getPublicSitemap } from "@/lib/seo/public-indexing.mjs";

export default function sitemap(): MetadataRoute.Sitemap {
  return getPublicSitemap(getPublicIndexingOrigin()) as MetadataRoute.Sitemap;
}

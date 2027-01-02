import type { MetadataRoute } from "next";
import { getPublicIndexingOrigin, getRobotsDocument } from "@/lib/seo/public-indexing.mjs";

export default function robots(): MetadataRoute.Robots {
  return getRobotsDocument(getPublicIndexingOrigin()) as MetadataRoute.Robots;
}

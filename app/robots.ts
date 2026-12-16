import type { MetadataRoute } from "next";
import { origin } from "../lib/site";

export default function robots(): MetadataRoute.Robots {
  // Allow crawlers to read noindex on account routes.
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: origin + "/sitemap.xml" };
}

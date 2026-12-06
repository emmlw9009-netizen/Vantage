import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site";

/** Rendered per request so the Sitemap line names this deployment's own host when NEXT_PUBLIC_SITE_URL is not set. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/markets", "/coach", "/community", "/journal", "/settings", "/learn", "/upgrade", "/debrief", "/api/"] }],
    sitemap: `${await siteOrigin()}/sitemap.xml`,
  };
}

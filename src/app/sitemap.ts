import type { MetadataRoute } from "next";
import { ALL_LESSONS } from "@/lib/course";
import { LEGAL_PAGES } from "@/lib/legal";
import { siteOrigin } from "@/lib/site";

/** Rendered per request: uses NEXT_PUBLIC_SITE_URL when set, else the request's own host (never localhost in production). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await siteOrigin();
  const paths = ["/", "/lessons", ...ALL_LESSONS.map((l) => `/lessons/${l.slug}`), "/tools/position-size-calculator", "/tools/reward-risk-calculator", "/pricing", ...LEGAL_PAGES.map((l) => l.href)];
  return paths.map((p) => ({ url: `${origin}${p}` }));
}

import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

const nextConfig: NextConfig = {
  // the share-card route reads its fonts from disk at render time: make sure deploy bundles include them
  outputFileTracingIncludes: { "/share/score/card": ["./src/assets/fonts/**/*"] },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD && !process.env.NEXT_PUBLIC_SITE_URL?.trim() && !process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() && !process.env.__VANTAGE_SITE_URL_WARNED) {
    process.env.__VANTAGE_SITE_URL_WARNED = "1";
    console.warn(
      "\n⚠ NEXT_PUBLIC_SITE_URL is not set. Static pages will carry canonical, Open Graph and JSON-LD URLs on the placeholder\n" +
        "  https://next-public-site-url-not-set.invalid (robots.txt, sitemap.xml and share pages use the request's host).\n" +
        "  Set NEXT_PUBLIC_SITE_URL to your public origin, for example https://vantage.example, and rebuild before launch.\n",
    );
  }
  return nextConfig;
}

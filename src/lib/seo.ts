import type { Metadata } from "next";
import { BRAND } from "./brand";

/** The default social card. Relative URLs resolve against the root layout's metadataBase (src/lib/site.ts). */
export const OG_IMAGE = { url: "/brand/og.png", width: 1200, height: 630, alt: `${BRAND.name}: ${BRAND.tagline} An educational trading simulator.` };

/**
 * Metadata for a public, indexable page: its own description and canonical, and a complete Open Graph block
 * (a child openGraph replaces the root one, so siteName and the image are always spread back in).
 */
export function publicPageMeta({ title, description, path, type = "website", image = OG_IMAGE }: { title: string; description: string; path: string; type?: "website" | "article"; image?: typeof OG_IMAGE | { url: string; width: number; height: number; alt?: string } }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type, siteName: BRAND.name, title, description, url: path, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

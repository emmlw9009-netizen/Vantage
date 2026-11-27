/**
 * Absolute site URL for canonical links, Open Graph, JSON-LD, the sitemap and robots.txt.
 *
 * Set NEXT_PUBLIC_SITE_URL (for example https://vantage.example) before `npm run build`. On Vercel the production
 * domain (VERCEL_PROJECT_PRODUCTION_URL) is used when it is not set. A production build never falls back to localhost:
 * - routes rendered per request (robots.txt, sitemap.xml, share pages) use the request's own host (siteOrigin());
 * - static pages, which are rendered at build time with no request, use a placeholder on the reserved `.invalid`
 *   domain, and next.config.ts prints a build warning so the missing variable is noticed.
 * `next dev` keeps http://localhost:3000.
 */
export const SITE_URL_PLACEHOLDER = "https://next-public-site-url-not-set.invalid";

function configuredSiteUrl(): string | undefined {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  return undefined;
}

/** The configured public origin, or undefined when the deployer has not set one. */
export const CONFIGURED_SITE_URL = configuredSiteUrl();

export const SITE_URL = CONFIGURED_SITE_URL ?? (process.env.NODE_ENV === "production" ? SITE_URL_PLACEHOLDER : "http://localhost:3000");

export const abs = (path: string) => `${SITE_URL}${path}`;

const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d{1,5})?$/;

/**
 * Server only. The configured site URL, else the origin the request came in on (for routes rendered per request).
 * The host is validated so a crafted Host header can only produce a well-formed origin, never markup.
 */
export async function siteOrigin(): Promise<string> {
  if (CONFIGURED_SITE_URL) return CONFIGURED_SITE_URL;
  const { headers } = await import("next/headers");
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim().toLowerCase();
  if (!/^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(:\d{1,5})?$/.test(host)) return SITE_URL;
  const fwd = (h.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase();
  const port = host.match(/:(\d{1,5})$/)?.[1];
  const proto = fwd === "http" || fwd === "https" ? fwd : LOCAL_HOST.test(host) || (port && port !== "443") ? "http" : "https";
  return `${proto}://${host}`;
}

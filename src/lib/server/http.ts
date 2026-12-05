import "server-only";

/** Small helpers shared by the integration routes. Server only. */

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });
}

/** The integration is not configured on this deployment: the app keeps using its local fallback. */
export function notConfigured(what: string): Response {
  return json({ error: "not_configured", what }, 503);
}

/** The public origin: NEXT_PUBLIC_SITE_URL when set (behind proxies), else the request's own origin. */
export function siteOrigin(req: Request): string {
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (site && /^https?:\/\//.test(site)) {
    try {
      return new URL(site).origin;
    } catch {}
  }
  return new URL(req.url).origin;
}

/**
 * Cross-site request guard for state-changing routes (defence in depth on top of SameSite=Lax session cookies and
 * JSON bodies). A browser always sends Origin on POST; it must be this site. Requests without Origin (server-to-server
 * tools) are allowed unless the browser marked them cross-site.
 */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      const o = new URL(origin).origin;
      return o === new URL(req.url).origin || o === siteOrigin(req);
    } catch {
      return false;
    }
  }
  return req.headers.get("sec-fetch-site") !== "cross-site";
}

export function forbiddenOrigin(): Response {
  return json({ error: "bad_origin" }, 403);
}

/** Reads a JSON body with a size cap. Null for anything too big, empty or not JSON. */
export async function readJson<T = unknown>(req: Request, maxBytes = 64 * 1024): Promise<T | null> {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > maxBytes) return null;
  try {
    const text = await req.text();
    if (!text || text.length > maxBytes) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/** The client's IP as the host reports it (first X-Forwarded-For hop). Only used for consent evidence and limits. */
export function clientIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = fwd || req.headers.get("x-real-ip")?.trim() || "";
  return /^[0-9a-fA-F:.]{3,64}$/.test(ip) ? ip : null;
}

export function userAgent(req: Request): string | null {
  const ua = req.headers.get("user-agent");
  return ua ? ua.slice(0, 512) : null;
}

/** Only same-site relative paths may be a post-sign-in destination (no open redirects). */
export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || /[\r\n]/.test(next)) return fallback;
  return next.slice(0, 300);
}

/** A normalised, plausible email address, or null. */
export function cleanEmail(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const e = v.trim().toLowerCase();
  return e.length <= 254 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z0-9-]{2,}$/i.test(e) ? e : null;
}

import { createHash } from "node:crypto";

/**
 * Meta Conversions API: the server-side twin of the Pixel events in src/lib/track.ts. Pure, tested in verify.
 * Rules (marketing research report, legal report section 2.4):
 *   - sent only when the visitor chose "Allow marketing cookies", and never while the browser sends Global Privacy
 *     Control (the Sec-GPC request header): GPC always wins;
 *   - the same event id as the Pixel event, so Meta counts each event once (deduplication);
 *   - identifiers are hashed (SHA-256 of the trimmed, lower-cased value) before they leave our server: the signed-in
 *     member's email and account id. IP address and browser user agent are sent as Meta requires, unhashed;
 *   - only the whitelisted, non-identifying props: a lesson slug and whether a stop was set. No names, handles,
 *     amounts, symbols, scores, free text, and no query strings in the page address (share links carry trade details).
 */
export const CAPI_EVENTS = new Set(["CompleteRegistration", "FirstTrade", "FirstTradeWithStopLoss", "LessonComplete", "ShareScore"]);
export type CapiDecision = "send" | "not_configured" | "gpc" | "no_consent" | "bad_event";

export function sha256Normalized(value: string): string {
  return createHash("sha256").update(value.trim().toLowerCase(), "utf8").digest("hex");
}

export function validEventId(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9-]{8,64}$/.test(v);
}

/** Pixel cookie values look like fb.1.<time>.<id>. Anything else is not forwarded. */
export function validFbCookie(v: string | null | undefined): string | null {
  return v && v.length <= 300 && /^fb\.\d\.\d{10,16}\.[A-Za-z0-9_-]+$/.test(v) ? v : null;
}

export function capiDecision(o: { configured: boolean; gpcHeader: string | null; consent: unknown; event: unknown; eventId: unknown }): CapiDecision {
  if (!o.configured) return "not_configured";
  if (o.gpcHeader?.trim() === "1") return "gpc";
  if (o.consent !== "granted") return "no_consent";
  if (typeof o.event !== "string" || !CAPI_EVENTS.has(o.event) || !validEventId(o.eventId)) return "bad_event";
  return "send";
}

export function capiProps(props: unknown): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  if (!props || typeof props !== "object") return out;
  const p = props as Record<string, unknown>;
  if (typeof p.lesson === "string" && /^[a-z0-9-]{1,64}$/.test(p.lesson)) out.lesson = p.lesson;
  if (typeof p.with_stop === "boolean") out.with_stop = p.with_stop;
  return out;
}

/** Page address without query string or fragment; null for paths that must never be reported (shared scores). */
export function sourceUrl(origin: string, path: unknown): string | null {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return null;
  const clean = path.split(/[?#]/)[0].slice(0, 200);
  if (/^\/share(\/|$)/.test(clean)) return null;
  return origin.replace(/\/$/, "") + clean;
}

export interface CapiUser {
  email?: string | null;
  id?: string | null;
}

export function buildCapiEvent(o: { event: string; eventId: string; props: unknown; timeMs: number; url: string | null; ip: string | null; userAgent: string | null; fbp: string | null; fbc: string | null; user?: CapiUser | null }) {
  const user_data: Record<string, string | string[]> = {};
  if (o.ip) user_data.client_ip_address = o.ip;
  if (o.userAgent) user_data.client_user_agent = o.userAgent;
  const fbp = validFbCookie(o.fbp);
  const fbc = validFbCookie(o.fbc);
  if (fbp) user_data.fbp = fbp;
  if (fbc) user_data.fbc = fbc;
  if (o.user?.email) user_data.em = [sha256Normalized(o.user.email)];
  if (o.user?.id) user_data.external_id = [sha256Normalized(o.user.id)];
  return {
    event_name: o.event,
    event_time: Math.floor(o.timeMs / 1000),
    event_id: o.eventId,
    action_source: "website",
    ...(o.url ? { event_source_url: o.url } : {}),
    user_data,
    custom_data: capiProps(o.props),
  };
}

/** Per-server-instance memory of recent event ids, so a retried request is not sent twice (Meta also dedupes by id). */
export class RecentIds {
  private seen = new Map<string, number>();
  constructor(private ttlMs = 10 * 60_000, private max = 5000) {}
  /** True the first time an id is seen within the window. */
  first(id: string, now = Date.now()): boolean {
    // oldest first (Map keeps insertion order): drop what expired, and anything over the size cap
    for (const [k, t] of this.seen) {
      if (now - t > this.ttlMs || this.seen.size > this.max) this.seen.delete(k);
      else break;
    }
    if (this.seen.has(id)) return false;
    this.seen.set(id, now);
    return true;
  }
}

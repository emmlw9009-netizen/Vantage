import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Stripe webhook signature check, implemented to Stripe's published scheme and tested against the Stripe SDK's own
 * test-header generator in scripts/verify.cjs:
 *   Stripe-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>" keyed with the endpoint secret>[,v1=…]
 * The raw body must be the exact bytes Stripe sent (read it with req.text(), never re-serialise parsed JSON).
 * A request older (or newer) than the tolerance is refused even with a valid signature, so a captured request can't
 * be replayed later. Replays inside the window carry an event id we have already processed and are ignored by the
 * webhook (see webhook-core.ts).
 */
export const DEFAULT_TOLERANCE_SECONDS = 300;

export type SignatureFailure = "missing_secret" | "missing_header" | "malformed_header" | "no_v1_signature" | "bad_signature" | "timestamp_out_of_tolerance";
export type SignatureResult = { ok: true; timestamp: number } | { ok: false; reason: SignatureFailure };

export function computeSignature(payload: string, timestamp: number, secret: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${payload}`, "utf8").digest("hex");
}

/** For tests: the header Stripe would send for this payload. */
export function signStripePayload(payload: string, secret: string, timestamp = Math.floor(Date.now() / 1000)): string {
  return `t=${timestamp},v1=${computeSignature(payload, timestamp, secret)}`;
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || !/^[0-9a-f]+$/.test(a) || !/^[0-9a-f]+$/.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export function verifyStripeSignature(
  payload: string,
  header: string | null | undefined,
  secret: string | null | undefined,
  opts: { toleranceSeconds?: number; now?: number } = {},
): SignatureResult {
  if (!secret) return { ok: false, reason: "missing_secret" };
  if (!header || typeof header !== "string") return { ok: false, reason: "missing_header" };
  let timestamp: number | null = null;
  const v1: string[] = [];
  for (const part of header.split(",")) {
    const i = part.indexOf("=");
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === "t" && /^\d{1,12}$/.test(v)) timestamp = Number(v);
    else if (k === "v1") v1.push(v.toLowerCase());
  }
  if (timestamp === null) return { ok: false, reason: "malformed_header" };
  if (!v1.length) return { ok: false, reason: "no_v1_signature" };
  const expected = computeSignature(payload, timestamp, secret);
  if (!v1.some((s) => safeEqualHex(s, expected))) return { ok: false, reason: "bad_signature" };
  const tolerance = opts.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  const nowSec = Math.floor((opts.now ?? Date.now()) / 1000);
  if (Math.abs(nowSec - timestamp) > tolerance) return { ok: false, reason: "timestamp_out_of_tolerance" };
  return { ok: true, timestamp };
}

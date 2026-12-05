import { verifyStripeSignature, type SignatureFailure } from "./stripe-signature";

/**
 * The Stripe webhook, as a pure function of its inputs and a few injected steps, so the order of checks can be tested
 * without Stripe or a database (scripts/verify.cjs runs it with a fake secret and in-memory stores):
 *   1. no secret configured → 503 (payments are off on this deployment)
 *   2. signature or timestamp wrong → 400, nothing else happens
 *   3. event types we don't handle → 200, nothing stored
 *   4. claim the event id once: already processed → 200 "duplicate" and nothing runs again; being processed right now
 *      by another delivery → 409 so Stripe retries later
 *   5. run the handler; success marks the event processed, failure releases the claim and answers 500 so Stripe
 *      retries (the handler is state-based and safe to run again).
 */
export const HANDLED_EVENTS = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_failed",
]);

export interface StripeEventLike {
  id: string;
  type: string;
  created?: number;
  data: { object: Record<string, unknown>; previous_attributes?: Record<string, unknown> };
}

export type ClaimResult = "new" | "retry" | "duplicate" | "in_progress";

export interface WebhookDeps {
  secret: string | null | undefined;
  claim: (id: string, type: string) => Promise<ClaimResult>;
  complete: (id: string) => Promise<void>;
  release: (id: string) => Promise<void>;
  handle: (event: StripeEventLike) => Promise<void>;
  now?: () => number;
  log?: (message: string, detail?: Record<string, unknown>) => void;
}

export interface WebhookResult {
  status: number;
  body: { received?: true; duplicate?: true; ignored?: true; error?: SignatureFailure | "not_configured" | "bad_event" | "in_progress" | "processing_failed" };
}

export async function processStripeWebhook(payload: string, signature: string | null, deps: WebhookDeps): Promise<WebhookResult> {
  if (!deps.secret) return { status: 503, body: { error: "not_configured" } };
  const sig = verifyStripeSignature(payload, signature, deps.secret, { now: deps.now?.() });
  if (!sig.ok) {
    deps.log?.("stripe webhook refused", { reason: sig.reason });
    return { status: 400, body: { error: sig.reason } };
  }
  let event: StripeEventLike;
  try {
    event = JSON.parse(payload);
  } catch {
    return { status: 400, body: { error: "bad_event" } };
  }
  if (!event || typeof event.id !== "string" || !/^evt_[A-Za-z0-9_]+$/.test(event.id) || typeof event.type !== "string" || !event.data || typeof event.data.object !== "object") {
    return { status: 400, body: { error: "bad_event" } };
  }
  if (!HANDLED_EVENTS.has(event.type)) return { status: 200, body: { received: true, ignored: true } };

  const claim = await deps.claim(event.id, event.type);
  if (claim === "duplicate") return { status: 200, body: { received: true, duplicate: true } };
  if (claim === "in_progress") return { status: 409, body: { error: "in_progress" } };
  try {
    await deps.handle(event);
    await deps.complete(event.id);
    return { status: 200, body: { received: true } };
  } catch (err) {
    deps.log?.("stripe webhook handler failed", { id: event.id, type: event.type, error: err instanceof Error ? err.message : String(err) });
    try {
      await deps.release(event.id);
    } catch {}
    return { status: 500, body: { error: "processing_failed" } };
  }
}

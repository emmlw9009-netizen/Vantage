import { processStripeWebhook, type ClaimResult } from "@/lib/billing/webhook-core";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { handleStripeEvent } from "@/lib/server/billing";
import { publicConfig } from "@/lib/integrations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Stripe → Vantage. Signature-verified against the raw body, idempotent on the event id (public.claim_stripe_event),
 * and the only place a paid plan is ever written (public.apply_subscription, service role).
 */
export async function POST(req: Request) {
  const admin = getAdminSupabase();
  const secret = publicConfig().payments && admin ? process.env.STRIPE_WEBHOOK_SECRET?.trim() : null;
  const payload = await req.text();
  const result = await processStripeWebhook(payload, req.headers.get("stripe-signature"), {
    secret,
    claim: async (id, type) => {
      const { data, error } = await admin!.rpc("claim_stripe_event", { p_id: id, p_type: type, p_stale_seconds: 300 });
      if (error) throw new Error(error.message);
      return data as ClaimResult;
    },
    complete: async (id) => {
      const { error } = await admin!.from("stripe_events").update({ status: "processed", processed_at: new Date().toISOString() }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    release: async (id) => {
      // a failed attempt gives the event back, so Stripe's retry processes it again
      await admin!.from("stripe_events").delete().eq("id", id).eq("status", "processing");
    },
    handle: handleStripeEvent,
    log: (message, detail) => console.error(`[stripe] ${message}`, detail ?? ""),
  }).catch((err) => {
    console.error("[stripe] webhook crashed", err instanceof Error ? err.message : err);
    return { status: 500, body: { error: "processing_failed" as const } };
  });
  return Response.json(result.body, { status: result.status, headers: { "cache-control": "no-store" } });
}

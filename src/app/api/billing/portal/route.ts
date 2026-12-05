import { createPortal, paymentsReady } from "@/lib/server/billing";
import { requireUser } from "@/lib/server/account";
import { json, notConfigured, siteOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

/** Stripe's Customer Portal: change card, see invoices, switch or cancel the plan. */
export async function POST(req: Request) {
  if (!paymentsReady()) return notConfigured("payments");
  const r = await requireUser(req, { write: true });
  if ("response" in r) return r.response;
  try {
    const url = await createPortal(r.user.id, siteOrigin(req));
    return url ? json({ url }) : json({ error: "no_customer", message: "There is no billing account yet. Choose a plan first." }, 404);
  } catch (err) {
    console.error("[portal] failed", err instanceof Error ? err.message : err);
    return json({ error: "portal_failed", message: "We couldn't open billing. Please try again." }, 502);
  }
}

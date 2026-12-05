import { cancelAtPeriodEnd, paymentsReady } from "@/lib/server/billing";
import { requireUser } from "@/lib/server/account";
import { json, notConfigured, siteOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

/**
 * One-click cancel from Settings (Terms section 15): no confirmation step, no retention offer. The plan stops renewing
 * and stays on until the end of the period already paid for; a cancellation confirmation email follows.
 */
export async function POST(req: Request) {
  if (!paymentsReady()) return notConfigured("payments");
  const r = await requireUser(req, { write: true });
  if ("response" in r) return r.response;
  try {
    const out = await cancelAtPeriodEnd(r.user, siteOrigin(req));
    if (!out) return json({ error: "no_subscription", message: "There is no paid plan to cancel." }, 404);
    return json({ ok: true, endsAt: out.endsAt ? new Date(out.endsAt * 1000).toISOString() : null });
  } catch (err) {
    console.error("[cancel] failed", err instanceof Error ? err.message : err);
    return json({ error: "cancel_failed", message: "We couldn't cancel just now. Please try again, or use Manage billing." }, 502);
  }
}

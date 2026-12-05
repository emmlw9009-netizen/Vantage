import { LEGAL } from "@/lib/legal";
import { PLANS, RENEWAL_TEXT } from "@/lib/plans";
import { activePlanOf, createCheckout, paymentsReady, priceIds } from "@/lib/server/billing";
import { latestTermsConsent, recordConsent, requireUser } from "@/lib/server/account";
import { json, notConfigured, readJson, siteOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

/**
 * Start a Stripe Checkout for Premium or Elite. Requires the member's own, unticked-by-default auto-renewal consent
 * (ROSCA, California's automatic renewal law): it is recorded server-side before Stripe is called, with the exact
 * renewal terms shown, and its id travels with the checkout.
 */
export async function POST(req: Request) {
  if (!paymentsReady()) return notConfigured("payments");
  const r = await requireUser(req, { write: true });
  if ("response" in r) return r.response;
  const body = await readJson<{ plan?: unknown; autoRenewConsent?: unknown; termsVersion?: unknown }>(req, 4 * 1024);
  const plan = body?.plan === "premium" || body?.plan === "elite" ? body.plan : null;
  if (!plan || !priceIds()[plan]) return json({ error: "bad_plan" }, 400);
  if (body?.autoRenewConsent !== true || body?.termsVersion !== LEGAL.termsVersion) return json({ error: "consent_required", message: "Please tick the box to agree to the automatic renewal terms." }, 400);
  const terms = await latestTermsConsent(r.sb, r.user.id);
  if (terms?.version !== LEGAL.termsVersion) return json({ error: "terms_required", message: "Please agree to the current Terms first." }, 409);
  const current = await activePlanOf(r.user.id);
  if (current && current.plan !== "free" && ["active", "trialing", "past_due"].includes(current.status)) {
    return json({ error: "already_subscribed", message: "You already have a paid plan. Change or cancel it in Settings → Manage billing." }, 409);
  }
  const consent = await recordConsent(req, r.user.id, "auto_renewal", { plan, price_usd_month: PLANS[plan].price, text: `${PLANS[plan].name}, $${PLANS[plan].price} a month. ${RENEWAL_TEXT}` }, r.sb);
  if (!consent) return json({ error: "not_recorded" }, 500);
  try {
    return json({ url: await createCheckout(r.user, plan, siteOrigin(req), consent.id) });
  } catch (err) {
    console.error("[checkout] failed", err instanceof Error ? err.message : err);
    return json({ error: "checkout_failed", message: "We couldn't start the checkout. Nothing was charged. Please try again." }, 502);
  }
}

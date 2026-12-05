import type { PlanId } from "@/lib/plans";

/**
 * Turning Stripe subscriptions into a Vantage plan. Pure, so it is tested in scripts/verify.cjs.
 * Paid access lasts while Stripe says the subscription is active or trialing, and through past_due (Stripe is
 * retrying the card; Smart Retries decide when it ends). canceled, unpaid, incomplete, incomplete_expired and paused
 * are Free. A price we don't recognise is Free: only the two configured prices unlock anything.
 */
export interface PriceIds {
  premium: string;
  elite: string;
}

/** The fields we read, in the shape of the Stripe API (2025 and later: periods live on the subscription items). */
export interface SubscriptionLike {
  id: string;
  status: string;
  created?: number;
  cancel_at_period_end?: boolean | null;
  cancel_at?: number | null;
  customer?: string | { id: string } | null;
  metadata?: Record<string, string> | null;
  items?: { data?: { price?: { id?: string } | null; current_period_end?: number | null }[] } | null;
}

export const ENTITLING_STATUSES = new Set(["active", "trialing", "past_due"]);
const RANK: Record<PlanId, number> = { free: 0, premium: 1, elite: 2 };

export function planForPrice(priceId: string | null | undefined, prices: PriceIds): PlanId {
  if (!priceId) return "free";
  if (priceId === prices.elite) return "elite";
  if (priceId === prices.premium) return "premium";
  return "free";
}

export interface PlanState {
  plan: PlanId;
  status: string;
  subscriptionId: string | null;
  priceId: string | null;
  /** Unix seconds: when the current paid period ends (renewal, or the end of access after cancelling). */
  periodEnd: number | null;
  cancelAtPeriodEnd: boolean;
}

export function planForSubscription(sub: SubscriptionLike, prices: PriceIds): PlanState {
  const items = sub.items?.data ?? [];
  // the highest plan among the subscription's items (normally exactly one)
  let priceId: string | null = null;
  let plan: PlanId = "free";
  for (const it of items) {
    const p = planForPrice(it.price?.id, prices);
    if (priceId === null || RANK[p] > RANK[plan]) {
      priceId = it.price?.id ?? null;
      plan = p;
    }
  }
  const ends = items.map((i) => i.current_period_end).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return {
    plan: ENTITLING_STATUSES.has(sub.status) ? plan : "free",
    status: sub.status,
    subscriptionId: sub.id,
    priceId,
    periodEnd: ends.length ? Math.max(...ends) : null,
    cancelAtPeriodEnd: !!sub.cancel_at_period_end || (typeof sub.cancel_at === "number" && sub.cancel_at > 0),
  };
}

/**
 * One customer can end up with more than one subscription (two checkouts in two tabs). The member gets the best plan
 * any of them pays for; with none paying, the most recent one is reported (for its status) and the plan is Free.
 */
export function bestPlanState(subs: SubscriptionLike[], prices: PriceIds): PlanState {
  const states = subs.map((s) => ({ s: planForSubscription(s, prices), created: s.created ?? 0 }));
  const paying = states.filter((x) => x.s.plan !== "free").sort((a, b) => RANK[b.s.plan] - RANK[a.s.plan] || (b.s.periodEnd ?? 0) - (a.s.periodEnd ?? 0));
  if (paying.length) return paying[0].s;
  const latest = [...states].sort((a, b) => b.created - a.created)[0];
  return latest ? { ...latest.s, plan: "free" } : { plan: "free", status: "none", subscriptionId: null, priceId: null, periodEnd: null, cancelAtPeriodEnd: false };
}

export function customerIdOf(x: { customer?: unknown } | null | undefined): string | null {
  const c = x?.customer;
  if (typeof c === "string") return c;
  if (c && typeof c === "object" && typeof (c as { id?: unknown }).id === "string") return (c as { id: string }).id;
  return null;
}

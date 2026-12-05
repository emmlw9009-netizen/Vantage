import "server-only";
import Stripe from "stripe";
import type { User } from "@supabase/supabase-js";
import { PLANS, RENEWAL_TEXT, type PlanId } from "@/lib/plans";
import { publicConfig } from "@/lib/integrations";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { bestPlanState, customerIdOf, type PriceIds, type SubscriptionLike } from "@/lib/billing/subscription-plan";
import type { StripeEventLike } from "@/lib/billing/webhook-core";
import { sendEmail } from "./email";

/**
 * Stripe, server side only. The secret key and webhook secret never leave the server. Everything here is used only
 * when payments are configured (publicConfig().payments); without it the routes answer 503 and the app keeps its
 * test-mode plans.
 *
 * Design: the plan is STATE, not a running tally of events. Whatever event arrives, we read the customer's current
 * subscriptions from Stripe and store the best plan they pay for (public.apply_subscription refuses to let an older
 * read overwrite a newer one). Events can arrive late, twice or out of order and the result is the same.
 */
let stripe: Stripe | null | undefined;

export function getStripe(): Stripe | null {
  if (stripe !== undefined) return stripe;
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  stripe = key ? new Stripe(key, { maxNetworkRetries: 2, timeout: 15_000, appInfo: { name: "Vantage" } }) : null;
  return stripe;
}

export function priceIds(): PriceIds {
  return { premium: process.env.STRIPE_PRICE_PREMIUM?.trim() ?? "", elite: process.env.STRIPE_PRICE_ELITE?.trim() ?? "" };
}

export function paymentsReady(): boolean {
  return publicConfig().payments && !!getStripe() && !!getAdminSupabase();
}

type Admin = NonNullable<ReturnType<typeof getAdminSupabase>>;

/** Our row for a user: their Stripe customer id, if any. */
async function customerFor(admin: Admin, userId: string): Promise<string | null> {
  const { data } = await admin.from("subscriptions").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  return data?.stripe_customer_id ?? null;
}

/** The customer for this user, created on first checkout with the user id in its metadata (never their name). */
export async function ensureCustomer(user: User): Promise<string> {
  const admin = getAdminSupabase();
  const s = getStripe();
  if (!admin || !s) throw new Error("payments not configured");
  const existing = await customerFor(admin, user.id);
  if (existing) return existing;
  const customer = await s.customers.create({ email: user.email ?? undefined, metadata: { user_id: user.id } }, { idempotencyKey: `customer-${user.id}` });
  const { error } = await admin.from("subscriptions").upsert({ user_id: user.id, stripe_customer_id: customer.id }, { onConflict: "user_id" });
  if (error) throw new Error(`could not link customer: ${error.message}`);
  return customer.id;
}

/** True when the member already pays for a plan (checkout would create a second subscription). */
export async function activePlanOf(userId: string): Promise<{ plan: PlanId; status: string; cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null } | null> {
  const admin = getAdminSupabase();
  if (!admin) return null;
  const { data } = await admin.from("subscriptions").select("plan, status, cancel_at_period_end, current_period_end").eq("user_id", userId).maybeSingle();
  if (!data) return null;
  return { plan: (data.plan as PlanId) ?? "free", status: data.status, cancelAtPeriodEnd: !!data.cancel_at_period_end, currentPeriodEnd: data.current_period_end };
}

export async function createCheckout(user: User, plan: "premium" | "elite", origin: string, consentId: string): Promise<string> {
  const s = getStripe();
  if (!s) throw new Error("payments not configured");
  const price = priceIds()[plan];
  const customer = await ensureCustomer(user);
  const session = await s.checkout.sessions.create(
    {
      mode: "subscription",
      customer,
      client_reference_id: user.id,
      line_items: [{ price, quantity: 1 }],
      subscription_data: { metadata: { user_id: user.id, plan } },
      metadata: { user_id: user.id, plan, consent_id: consentId },
      allow_promotion_codes: false,
      success_url: `${origin}/settings?checkout=success#membership`,
      cancel_url: `${origin}/checkout?plan=${plan}&cancelled=1`,
      // the renewal terms again, on Stripe's own payment page, next to the pay button
      custom_text: { submit: { message: `${PLANS[plan].name}: $${PLANS[plan].price} a month. ${RENEWAL_TEXT}` } },
    },
    { idempotencyKey: `checkout-${consentId}` },
  );
  if (!session.url) throw new Error("Stripe returned no checkout URL");
  return session.url;
}

export async function createPortal(userId: string, origin: string): Promise<string | null> {
  const admin = getAdminSupabase();
  const s = getStripe();
  if (!admin || !s) return null;
  const customer = await customerFor(admin, userId);
  if (!customer) return null;
  const session = await s.billingPortal.sessions.create({ customer, return_url: `${origin}/settings#membership` });
  return session.url;
}

async function listSubscriptions(customer: string): Promise<SubscriptionLike[]> {
  const s = getStripe();
  if (!s) throw new Error("payments not configured");
  const list = await s.subscriptions.list({ customer, status: "all", limit: 20 });
  return list.data as unknown as SubscriptionLike[];
}

/** Which of our users a Stripe customer belongs to: our own link first, then the metadata we set when creating it. */
async function userForCustomer(admin: Admin, customer: string, hint?: string | null): Promise<string | null> {
  const { data } = await admin.from("subscriptions").select("user_id").eq("stripe_customer_id", customer).maybeSingle();
  if (data?.user_id) return data.user_id;
  let candidate = hint ?? null;
  if (!candidate) {
    const c = await getStripe()?.customers.retrieve(customer);
    candidate = c && !("deleted" in c && c.deleted) ? ((c as Stripe.Customer).metadata?.user_id ?? null) : null;
  }
  if (!candidate || !/^[0-9a-f-]{36}$/.test(candidate)) return null;
  const { data: prof } = await admin.from("profiles").select("user_id").eq("user_id", candidate).maybeSingle();
  return prof?.user_id ?? null;
}

/** Read the customer's subscriptions from Stripe and store the plan. Returns the user id and the stored state. */
export async function reconcileCustomer(customer: string, hintUserId?: string | null) {
  const admin = getAdminSupabase();
  if (!admin) throw new Error("accounts not configured");
  const userId = await userForCustomer(admin, customer, hintUserId);
  if (!userId) {
    console.warn("[billing] Stripe customer with no Vantage account", customer);
    return null;
  }
  const syncedAt = new Date().toISOString();
  const state = bestPlanState(await listSubscriptions(customer), priceIds());
  const { error } = await admin.rpc("apply_subscription", {
    p_user_id: userId,
    p_customer: customer,
    p_subscription: state.subscriptionId,
    p_price: state.priceId,
    p_plan: state.plan,
    p_status: state.status,
    p_cancel_at_period_end: state.cancelAtPeriodEnd,
    p_current_period_end: state.periodEnd ? new Date(state.periodEnd * 1000).toISOString() : null,
    p_synced_at: syncedAt,
  });
  if (error) throw new Error(`apply_subscription: ${error.message}`);
  return { userId, state };
}

async function emailOf(userId: string): Promise<string | null> {
  const admin = getAdminSupabase();
  if (!admin) return null;
  const { data } = await admin.auth.admin.getUserById(userId);
  return data?.user?.email ?? null;
}

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");
}

/** The webhook's handler: reconcile the plan first, then send the one email this event calls for (at most once). */
export async function handleStripeEvent(event: StripeEventLike): Promise<void> {
  const obj = event.data.object as Record<string, unknown>;
  const customer = customerIdOf(obj as { customer?: unknown });
  if (!customer) return;
  const meta = (obj.metadata ?? {}) as Record<string, string>;
  const hint = (typeof obj.client_reference_id === "string" ? obj.client_reference_id : null) ?? meta.user_id ?? null;
  const result = await reconcileCustomer(customer, hint);
  if (!result) return;
  const { userId, state } = result;
  const to = await emailOf(userId);
  const site = siteUrl();
  const plan = state.plan !== "free" ? state.plan : planFromObject(obj);

  switch (event.type) {
    case "customer.subscription.updated": {
      const prev = event.data.previous_attributes ?? {};
      const nowCancelling = obj.cancel_at_period_end === true || (typeof obj.cancel_at === "number" && obj.cancel_at > 0);
      const wasCancelling = prev.cancel_at_period_end === true || (typeof prev.cancel_at === "number" && (prev.cancel_at as number) > 0);
      if (nowCancelling && ("cancel_at_period_end" in prev || "cancel_at" in prev) && !wasCancelling && typeof obj.id === "string") {
        await sendEmail({ to, userId, ref: `${obj.id}:cancel`, siteUrl: site, data: { kind: "cancellation", plan, endsAt: state.periodEnd } });
      }
      break;
    }
    case "customer.subscription.deleted":
      if (typeof obj.id === "string") await sendEmail({ to, userId, ref: `${obj.id}:cancel`, siteUrl: site, data: { kind: "cancellation", plan, endsAt: null } });
      break;
    case "invoice.paid":
      // the first payment of a new subscription: the auto-renewal acknowledgement (terms, price, how to cancel), once.
      // Sent here rather than on "subscription created", so nobody is told a plan started when its first payment failed.
      if (obj.billing_reason === "subscription_create" && typeof obj.id === "string") {
        const sub = ((obj.parent as { subscription_details?: { subscription?: unknown } } | undefined)?.subscription_details?.subscription ?? obj.subscription) as unknown;
        const ref = typeof sub === "string" ? sub : sub && typeof sub === "object" && typeof (sub as { id?: unknown }).id === "string" ? (sub as { id: string }).id : obj.id;
        await sendEmail({ to, userId, ref, siteUrl: site, data: { kind: "auto_renewal", plan, amount: typeof obj.amount_paid === "number" ? obj.amount_paid : null, currency: String(obj.currency ?? "usd"), periodEnd: state.periodEnd } });
      }
      if (typeof obj.id === "string" && typeof obj.amount_paid === "number" && obj.amount_paid > 0) {
        await sendEmail({
          to,
          userId,
          ref: obj.id,
          siteUrl: site,
          data: { kind: "receipt", plan, amount: obj.amount_paid, currency: String(obj.currency ?? "usd"), invoiceNumber: typeof obj.number === "string" ? obj.number : null, invoiceUrl: typeof obj.hosted_invoice_url === "string" ? obj.hosted_invoice_url : null, periodEnd: state.periodEnd },
        });
      }
      break;
    case "invoice.payment_failed":
      if (typeof obj.id === "string") await sendEmail({ to, userId, ref: obj.id, siteUrl: site, data: { kind: "payment_failed", plan, invoiceUrl: typeof obj.hosted_invoice_url === "string" ? obj.hosted_invoice_url : null } });
      break;
  }
}

/** The plan an event's own object refers to (a deleted subscription's price), for the wording of its email. */
function planFromObject(obj: Record<string, unknown>): PlanId {
  const prices = priceIds();
  const items = (obj.items as { data?: { price?: { id?: string } }[] } | undefined)?.data ?? [];
  const lines = (obj.lines as { data?: { pricing?: { price_details?: { price?: string } }; price?: { id?: string } }[] } | undefined)?.data ?? [];
  const ids = [...items.map((i) => i.price?.id), ...lines.map((l) => l.pricing?.price_details?.price ?? l.price?.id)];
  if (ids.includes(prices.elite)) return "elite";
  if (ids.includes(prices.premium)) return "premium";
  return "premium";
}

/** One-click cancel from Settings: every paying subscription stops renewing at the end of the paid period. */
export async function cancelAtPeriodEnd(user: User, origin: string): Promise<{ endsAt: number | null; plan: PlanId } | null> {
  const admin = getAdminSupabase();
  const s = getStripe();
  if (!admin || !s) return null;
  const customer = await customerFor(admin, user.id);
  if (!customer) return null;
  const subs = await listSubscriptions(customer);
  const live = subs.filter((x) => ["active", "trialing", "past_due"].includes(x.status) && !x.cancel_at_period_end);
  for (const sub of live) await s.subscriptions.update(sub.id, { cancel_at_period_end: true }, { idempotencyKey: `cancel-${sub.id}` });
  const result = await reconcileCustomer(customer, user.id);
  const plan = result?.state.plan ?? "free";
  const endsAt = result?.state.periodEnd ?? null;
  for (const sub of live) {
    try {
      await sendEmail({ to: user.email, userId: user.id, ref: `${sub.id}:cancel`, siteUrl: origin, data: { kind: "cancellation", plan: plan === "free" ? "premium" : plan, endsAt } });
    } catch (err) {
      console.error("[billing] cancellation email", err instanceof Error ? err.message : err);
    }
  }
  return { endsAt, plan };
}

/** Before an account is deleted: end every subscription now, so nobody is billed for an account that no longer exists. */
export async function cancelAllNow(userId: string): Promise<{ had: boolean }> {
  const admin = getAdminSupabase();
  const s = getStripe();
  if (!admin || !s) return { had: false };
  const customer = await customerFor(admin, userId);
  if (!customer) return { had: false };
  const subs = await listSubscriptions(customer);
  const open = subs.filter((x) => !["canceled", "incomplete_expired"].includes(x.status));
  for (const sub of open) await s.subscriptions.cancel(sub.id, {}, { idempotencyKey: `delete-${sub.id}` });
  return { had: open.length > 0 };
}

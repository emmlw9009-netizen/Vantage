"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PLANS, priceLabel } from "@/lib/plans";
import { postJson, useAccount } from "@/lib/account-client";
import { usePlan } from "@/store/app";
import { useToast } from "@/store/toast";

const btn = "btn btn-secondary";
const date = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : null);

/**
 * Settings → Membership once payments are live (Stripe configured). The plan shown is the one the webhook stored.
 * "Cancel plan" stays one click, with no confirmation or retention step (Terms section 15): the plan stops renewing
 * and runs to the end of the paid month. "Manage billing" opens Stripe's portal for cards and invoices.
 */
export function LiveMembership() {
  const account = useAccount();
  const refresh = useAccount((s) => s.refresh);
  const plan = usePlan();
  const push = useToast((s) => s.push);
  const [busy, setBusy] = useState<null | "cancel" | "portal">(null);

  // back from Stripe's checkout: the webhook may land a moment after the redirect, so look again a few times
  useEffect(() => {
    if (!/[?&]checkout=success/.test(location.search)) return;
    push({ title: "Thank you", body: "Your plan appears here as soon as the payment is confirmed.", tone: "good" });
    history.replaceState(null, "", location.pathname + location.hash);
    let n = 0;
    const t = setInterval(() => {
      n++;
      void refresh();
      if (n >= 5) clearInterval(t);
    }, 3000);
    return () => clearInterval(t);
  }, [push, refresh]);

  const sub = account.subscription;
  const ends = date(sub?.currentPeriodEnd);
  const cancelling = !!sub?.cancelAtPeriodEnd;

  const cancel = async () => {
    setBusy("cancel");
    const r = await postJson<{ endsAt?: string | null; message?: string }>("/api/billing/cancel");
    setBusy(null);
    if (!r.ok) return push({ title: "Couldn't cancel just now", body: typeof r.data?.message === "string" ? r.data.message : "Please try again, or use Manage billing.", tone: "warn" });
    await refresh();
    const until = date(r.data?.endsAt);
    push({ title: "Plan cancelled. Nothing more will be charged.", body: until ? `${PLANS[plan].name} stays on until ${until}, then you're on Free.` : "You're on Free.", tone: "good" });
  };
  const portal = async () => {
    setBusy("portal");
    const r = await postJson<{ url?: string; message?: string }>("/api/billing/portal");
    if (r.ok && r.data?.url && /^https:\/\//.test(r.data.url)) return window.location.assign(r.data.url);
    setBusy(null);
    push({ title: "Couldn't open billing", body: typeof r.data?.message === "string" ? r.data.message : "Please try again.", tone: "warn" });
  };

  return (
    <section id="membership" className="mt-10 divide-y divide-rule border-t border-rule-strong" aria-labelledby="plan-h">
      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="min-w-0 max-w-md">
          <h2 id="plan-h" className="t-h2">Membership</h2>
          <p className="mt-1 font-semibold" data-testid="plan-row">Plan: {PLANS[plan].name}</p>
          <p className="mt-1 text-sm text-ink-2" data-testid="plan-detail">
            {account.state !== "signed_in"
              ? "Sign in to choose or manage a paid plan. Plans belong to your account, so they work on every device."
              : plan === "free"
                ? "Free: 10 trades and 10 coach messages a day, and the lessons in modules 1 and 2."
                : cancelling
                  ? `Cancelled. ${PLANS[plan].name} stays on${ends ? ` until ${ends}` : " until the end of the month you paid for"}, then you're on Free. Nothing more will be charged.`
                  : `${PLANS[plan].name}, ${priceLabel(plan)} a month.${ends ? ` Renews automatically on ${ends}.` : " Renews automatically every month."}${sub?.status === "past_due" ? " Your last payment didn't go through: please update your card in Manage billing." : ""}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {account.state === "signed_in" ? (
            <>
              <Link href="/upgrade" className={btn}>See plans</Link>
              {plan !== "free" && !cancelling && (
                <button onClick={cancel} disabled={!!busy} className={btn}>
                  Cancel plan
                </button>
              )}
              {(plan !== "free" || sub?.status !== "none") && sub && (
                <button onClick={portal} disabled={!!busy} className={btn}>
                  Manage billing
                </button>
              )}
            </>
          ) : (
            <Link href="/signin?next=/settings" className="btn btn-primary">Sign in</Link>
          )}
        </div>
      </div>
    </section>
  );
}

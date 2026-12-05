"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { LEGAL } from "@/lib/legal";
import { PLANS, RENEWAL_TEXT, priceLabel, type PlanId } from "@/lib/plans";
import { postJson, useAccount } from "@/lib/account-client";
import { useRuntimeConfig } from "@/components/runtime-config";
import { usePlan } from "@/store/app";

/**
 * The page before Stripe's checkout (legal report section 2.3: ROSCA and automatic-renewal laws). It shows the price,
 * the renewal terms and how to cancel next to the button, and asks for a separate, unticked consent to the automatic
 * renewal. The button stays disabled until the box is ticked, and the server refuses (and records nothing) without it.
 * Without payments configured this page only explains that plans are in test mode.
 */
function Checkout() {
  const cfg = useRuntimeConfig();
  const account = useAccount();
  const refresh = useAccount((s) => s.refresh);
  const params = useSearchParams();
  const plan: PlanId | null = params.get("plan") === "elite" ? "elite" : params.get("plan") === "premium" ? "premium" : null;
  const current = usePlan();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("cancelled") ? "Checkout was cancelled. Nothing was charged." : null);

  useEffect(() => {
    if (cfg.accounts && account.state === "off") void refresh();
  }, [cfg.accounts, account.state, refresh]);

  if (!cfg.payments)
    return (
      <Page>
        <p data-testid="checkout-test-mode">Payments aren&apos;t live yet. You can preview Premium or Elite in test mode at no charge from the plans page.</p>
        <Link href="/upgrade" className="btn btn-primary mt-6">See plans</Link>
      </Page>
    );
  if (!plan)
    return (
      <Page>
        <p>Choose a plan first.</p>
        <Link href="/upgrade" className="btn btn-primary mt-6">See plans</Link>
      </Page>
    );
  if (account.state !== "signed_in")
    return (
      <Page>
        <p>{account.state === "loading" || account.state === "off" ? "Checking your account…" : `Sign in to choose ${PLANS[plan].name}. Your plan is attached to your account, so it works on every device.`}</p>
        {account.state === "signed_out" && (
          <Link href={`/signin?next=${encodeURIComponent(`/checkout?plan=${plan}`)}`} className="btn btn-primary mt-6">Sign in or create an account</Link>
        )}
      </Page>
    );
  if (current === plan)
    return (
      <Page>
        <p>You&apos;re already on {PLANS[plan].name}.</p>
        <Link href="/settings#membership" className="btn btn-secondary mt-6">Manage your plan in Settings</Link>
      </Page>
    );

  const p = PLANS[plan];
  const go = async () => {
    setBusy(true);
    setError(null);
    const r = await postJson<{ url?: string; message?: string }>("/api/billing/checkout", { plan, autoRenewConsent: agreed, termsVersion: LEGAL.termsVersion });
    if (r.ok && r.data?.url && /^https:\/\//.test(r.data.url)) return window.location.assign(r.data.url);
    setBusy(false);
    setError(typeof r.data?.message === "string" ? r.data.message : "We couldn't start the checkout. Nothing was charged. Please try again.");
  };

  return (
    <Page>
      <h2 className="t-h2">{p.name}</h2>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="t-readout tnum">{priceLabel(plan)}</span>
        <span className="t-small text-ink-2">a month, in US dollars</span>
      </p>
      <ul className="mt-4 space-y-1 t-small">
        {p.features.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <div className="mt-6 border-t border-rule pt-4" data-plan-cta={`checkout-${plan}`}>
        <p className="t-small" data-renewal>
          {RENEWAL_TEXT}
        </p>
        <ul className="mt-2 space-y-1 t-small text-ink-2">
          <li>You pay {priceLabel(plan)} today and then every month on the same date, until you cancel.</li>
          <li>Cancel in Settings with one click. You keep {p.name} until the end of the month you paid for, and nothing more is charged.</li>
          <li>Refunds: {LEGAL.refundPolicy}. Taxes may apply where the law requires them.</li>
          <li>Payment is handled by Stripe. We never see your full card number.</li>
        </ul>
        <label htmlFor="auto-renew-consent" className="mt-5 flex cursor-pointer items-start gap-3 rounded-md border border-edge bg-field p-4 text-[15px] leading-6">
          <input id="auto-renew-consent" type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--ink)]" />
          <span>
            I agree that {p.name} renews automatically every month at {priceLabel(plan)} until I cancel, and to the{" "}
            <Link href="/terms#paid-plans" target="_blank" rel="noopener" className="link font-medium">
              paid plan terms
            </Link>
            .
          </span>
        </label>
        {error && (
          <p className="mt-3 t-small text-red" role="alert">
            {error}
          </p>
        )}
        <button disabled={!agreed || busy} onClick={go} className="btn btn-primary btn-lg mt-6">
          Continue to secure payment
        </button>
        <p className="mt-2 t-micro text-ink-2" data-renewal>
          {RENEWAL_TEXT}
        </p>
      </div>
    </Page>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-[640px]">
      <h1 className="t-title">Checkout</h1>
      <div className="mt-8 border-t border-rule-strong pt-6">{children}</div>
      <p className="mt-8 t-small text-ink-2">Every plan uses practice money in a simulated market. Nothing here is investment advice.</p>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={null}>
      <Checkout />
    </Suspense>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAccount } from "@/lib/account-client";
import { useRuntimeConfig } from "@/components/runtime-config";
import { useApp } from "@/store/app";
import { withWriteLock } from "@/store/sync";
import { LEGAL_PAGES } from "@/lib/legal";

/**
 * Keeps the app in step with the member's account. Renders nothing, and does nothing at all (no request) unless
 * accounts are configured.
 * - Loads the account status once per page load and again when the tab comes back into focus (at most every 30 s),
 *   which is how a plan bought in Stripe's checkout shows up.
 * - With payments live, the plan comes from the server: setPlan(serverPlan, "server"). A signed-out browser, or a
 *   test-mode preview left from before payments went live, goes back to Free.
 * - A signed-in member without the current consent on record goes to the welcome step first.
 */
export function AccountSync() {
  const cfg = useRuntimeConfig();
  const refresh = useAccount((s) => s.refresh);
  const account = useAccount();
  const plan = useApp((s) => s.profile.plan);
  const source = useApp((s) => s.profile.planSource);
  const path = usePathname();
  const router = useRouter();
  const last = useRef(0);

  useEffect(() => {
    if (!cfg.accounts) return;
    last.current = Date.now();
    void refresh();
    const onFocus = () => {
      if (Date.now() - last.current < 30_000) return;
      last.current = Date.now();
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [cfg.accounts, refresh]);

  // the plan comes from the server once payments are live
  useEffect(() => {
    if (!cfg.payments) return;
    let want: "free" | "premium" | "elite" | null = null;
    if (account.state === "signed_in") want = account.plan ?? "free";
    else if (account.state === "signed_out") want = "free";
    if (!want) return; // loading or the server can't be reached: leave the plan as it is
    if ((plan ?? "free") === want && (source === "server" || want === "free")) return;
    void withWriteLock(() => useApp.getState().setPlan(want, "server"));
  }, [cfg.payments, account.state, account.plan, plan, source]);

  // consent on record before anything else
  useEffect(() => {
    if (account.state !== "signed_in" || account.consent?.current) return;
    if (path.startsWith("/welcome") || LEGAL_PAGES.some((p) => path.startsWith(p.href))) return;
    router.replace(`/welcome?next=${encodeURIComponent(path)}`);
  }, [account.state, account.consent?.current, path, router]);

  return null;
}

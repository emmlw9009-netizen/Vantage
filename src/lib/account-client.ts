"use client";

import { create } from "zustand";
import type { PlanId } from "@/lib/plans";

/**
 * The signed-in member as the server sees them (GET /api/account/status). Not persisted: the server is the source of
 * truth, and nothing here is fetched at all unless accounts are configured.
 */
export interface AccountStatus {
  state: "off" | "loading" | "signed_out" | "signed_in" | "error";
  email?: string | null;
  displayName?: string | null;
  consent?: { version: string; at: string; current: boolean } | null;
  importedAt?: string | null;
  plan?: PlanId;
  subscription?: { status: string; cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null } | null;
  owner?: boolean;
}

export const useAccount = create<AccountStatus & { refresh: () => Promise<AccountStatus> }>((set) => ({
  state: "off",
  refresh: async () => {
    set((s) => (s.state === "off" ? { state: "loading" } : s));
    try {
      const r = await fetch("/api/account/status", { cache: "no-store" });
      const d = await r.json();
      const next: AccountStatus = !r.ok
        ? { state: "error" }
        : !d?.accounts
          ? { state: "off" }
          : !d.signedIn
            ? { state: "signed_out" }
            : { state: "signed_in", email: d.email, displayName: d.displayName, consent: d.consent, importedAt: d.importedAt, plan: d.plan, subscription: d.subscription, owner: !!d.owner };
      set({ email: undefined, displayName: undefined, consent: undefined, importedAt: undefined, plan: undefined, subscription: undefined, owner: undefined, ...next });
      return next;
    } catch {
      set({ state: "error" });
      return { state: "error" };
    }
  },
}));

/** POST JSON to one of our own routes. Never throws. */
export async function postJson<T = Record<string, unknown>>(url: string, body: unknown = {}): Promise<{ ok: boolean; status: number; data: T | null }> {
  try {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
    const data = (await r.json().catch(() => null)) as T | null;
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

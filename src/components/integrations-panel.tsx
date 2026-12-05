"use client";

import { createContext, useContext } from "react";
import type { IntegrationStatus } from "@/lib/integrations";
import { Tag } from "./marks";

/**
 * Settings → Integrations: each outside service as Connected or Not connected, with a link to its setup guide.
 * The server decides who sees it (development, INTEGRATIONS_PANEL=1, or an owner in OWNER_EMAILS) and hands the
 * status over through <IntegrationsProvider>. Only names and states, never a value. Everyone else gets nothing.
 */
const Ctx = createContext<IntegrationStatus[] | null>(null);

export function IntegrationsProvider({ status, children }: { status: IntegrationStatus[] | null; children: React.ReactNode }) {
  return <Ctx.Provider value={status}>{children}</Ctx.Provider>;
}

const LABEL: Record<IntegrationStatus["state"], string> = {
  connected: "Connected",
  not_connected: "Not connected",
  incomplete: "Not connected: some keys missing",
  misconfigured: "Not connected: needs attention",
  waiting: "Not connected: needs another service first",
};

export function IntegrationsPanel() {
  const status = useContext(Ctx);
  if (!status) return null;
  const on = status.filter((s) => s.state === "connected").length;
  return (
    <section id="integrations" className="mt-10 border-t border-rule-strong pt-5" aria-labelledby="integrations-h" data-testid="integrations-panel">
      <h2 id="integrations-h" className="t-h2">Integrations</h2>
      <p className="mt-1 max-w-[66ch] text-sm text-ink-2">
        Only you can see this. {on} of {status.length} connected. Each one switches on when its keys are set where the site is hosted (then redeploy). Until then the app uses its built-in fallback: this browser&apos;s storage, the offline coach and test-mode plans, with no tracking.
      </p>
      <ul className="mt-3 divide-y divide-rule border-y border-rule">
        {status.map((s) => (
          <li key={s.id} className="py-4" data-integration={s.id} data-state={s.state}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="font-semibold">{s.name}</h3>
              <span data-testid={`integration-${s.id}`}>{s.state === "connected" ? <Tag kind="fill">Connected</Tag> : <Tag>{LABEL[s.state]}</Tag>}</span>
            </div>
            <p className="mt-1 max-w-[66ch] text-sm text-ink-2">{s.purpose}</p>
            {s.state !== "connected" && s.missing.length > 0 && (
              <p className="mt-1 break-words text-sm text-ink-2">
                Needs: <span className="font-mono text-[13px]">{s.missing.join(", ")}</span>
              </p>
            )}
            {s.state === "waiting" && <p className="mt-1 text-sm text-ink-2">Connect {s.needs.join(" and ")} first.</p>}
            {s.problems.map((p) => (
              <p key={p} className="mt-1 text-sm text-red">
                {p}
              </p>
            ))}
            <a href={s.guideUrl} target="_blank" rel="noopener noreferrer" className="link mt-1 inline-flex min-h-10 items-center text-sm">
              Setup guide<span className="sr-only">: {s.name}</span>
              <span className="ml-1 text-ink-2">({s.guide})</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

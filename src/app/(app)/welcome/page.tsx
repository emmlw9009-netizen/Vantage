"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { LEGAL } from "@/lib/legal";
import { ME, useApp } from "@/store/app";
import { useToast } from "@/store/toast";
import { postJson, useAccount } from "@/lib/account-client";
import { useRuntimeConfig } from "@/components/runtime-config";
import { ConsentCheckbox } from "@/components/consent";

function cleanNext(v: string | null): string {
  return v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") && !v.startsWith("/welcome") ? v.slice(0, 300) : "/dashboard";
}

/**
 * The step after signing in (docs/backend/research-report.md section 8.4):
 *   1. if the account has no record of the current Terms and the 18+ confirmation, ask for it (stored server-side);
 *   2. offer, never silently, to import this browser's progress. The import runs once per account; the progress also
 *      stays in this browser.
 */
function Welcome() {
  const cfg = useRuntimeConfig();
  const account = useAccount();
  const refresh = useAccount((s) => s.refresh);
  const router = useRouter();
  const next = cleanNext(useSearchParams().get("next"));
  const push = useToast((s) => s.push);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trades = useApp((s) => s.trades.length);
  const lessons = useApp((s) => Object.keys(s.completedLessons).length);
  const missions = useApp((s) => Object.keys(s.missions).length);
  const posts = useApp((s) => s.posts.filter((p) => p.authorId === ME).length);
  const chat = useApp((s) => s.chat.length);
  const hasLocal = trades + lessons + missions + posts + chat > 0;

  useEffect(() => {
    if (cfg.accounts && account.state === "off") void refresh();
  }, [cfg.accounts, account.state, refresh]);

  const summary = useMemo(() => {
    const parts = [
      [trades, "trade"],
      [lessons, "lesson"],
      [missions, "mission"],
      [posts, "post"],
      [chat, "coach message"],
    ] as const;
    return parts.filter(([n]) => n > 0).map(([n, w]) => `${n} ${w}${n === 1 ? "" : "s"}`).join(", ");
  }, [trades, lessons, missions, posts, chat]);

  if (!cfg.accounts)
    return (
      <Shell>
        <p className="t-lead" data-testid="accounts-off">Accounts aren&apos;t switched on yet.</p>
        <p className="mt-3 text-ink-2">Your progress is saved in this browser.</p>
        <Link href="/dashboard" className="btn btn-primary mt-6">Back to the app</Link>
      </Shell>
    );
  if (account.state === "off" || account.state === "loading") return <Shell><p className="text-ink-2">Checking your account…</p></Shell>;
  if (account.state === "error")
    return (
      <Shell>
        <p>We couldn&apos;t reach your account just now. Your progress in this browser is safe.</p>
        <button onClick={() => void refresh()} className="btn btn-secondary mt-6">Try again</button>
      </Shell>
    );
  if (account.state === "signed_out")
    return (
      <Shell>
        <p>You&apos;re signed out.</p>
        <Link href={`/signin?next=${encodeURIComponent(next)}`} className="btn btn-primary mt-6">Sign in</Link>
      </Shell>
    );

  if (!account.consent?.current) {
    const agree = async () => {
      setBusy(true);
      setError(null);
      const r = await postJson("/api/account/consent", { accepted: true, termsVersion: LEGAL.termsVersion });
      setBusy(false);
      if (!r.ok) return setError("We couldn't save that. Please try again.");
      await refresh();
    };
    return (
      <Shell>
        <h2 className="t-h2">{account.consent ? "Our terms have changed" : "One step before we save anything"}</h2>
        <p className="mt-2 max-w-[60ch] text-ink-2">
          Signed in as {account.email}. We keep a record on our servers that you agreed, with the date and version, before your account stores anything.
        </p>
        <div className="mt-5">
          <ConsentCheckbox checked={agreed} onChange={setAgreed} id="account-terms" />
        </div>
        {error && <p className="mt-3 t-small text-red" role="alert">{error}</p>}
        <button disabled={!agreed || busy} onClick={agree} className="btn btn-primary btn-lg mt-6">
          Agree and continue
        </button>
      </Shell>
    );
  }

  const importNow = async () => {
    setBusy(true);
    setError(null);
    // the in-memory state is the freshest copy; functions are dropped by JSON
    const state = JSON.parse(JSON.stringify(useApp.getState()));
    const r = await postJson<{ status?: string; summary?: { trades: number; lessons: number } }>("/api/account/import", { state });
    setBusy(false);
    if (!r.ok) return setError("The import didn't go through, so nothing was saved. Your progress is still in this browser. Please try again.");
    if (r.data?.status === "already_imported") push({ title: "This account already has imported progress", body: "Nothing was added twice.", tone: "default" });
    else push({ title: "Progress imported", body: `${r.data?.summary?.trades ?? 0} trades and ${r.data?.summary?.lessons ?? 0} lessons are saved to your account.`, tone: "good" });
    await refresh();
    router.push(next);
  };

  return (
    <Shell>
      <h2 className="t-h2">Your progress</h2>
      <p className="mt-1 text-ink-2">Signed in as {account.email}.</p>
      {account.importedAt ? (
        <>
          <p className="mt-4 max-w-[60ch]" data-testid="already-imported">
            This account already holds progress imported on {new Date(account.importedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}. What is in this browser stays here too.
          </p>
          <Link href={next} className="btn btn-primary mt-6">Continue</Link>
        </>
      ) : hasLocal ? (
        <>
          <p className="mt-4 max-w-[60ch]">
            This browser holds {summary}. Do you want to copy it to your account? It is copied once, and it stays in this browser as well. Imported trades are practice history: they are not ranked on any leaderboard, and your posts come in as private.
          </p>
          {error && <p className="mt-3 t-small text-red" role="alert">{error}</p>}
          <div className="mt-6 flex flex-wrap gap-2">
            <button disabled={busy} onClick={importNow} className="btn btn-primary">Import my progress</button>
            <Link href={next} className="btn btn-secondary">Not now</Link>
          </div>
        </>
      ) : (
        <>
          <p className="mt-4">There is nothing in this browser to import yet.</p>
          <Link href={next} className="btn btn-primary mt-6">Continue</Link>
        </>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-[720px]">
      <h1 className="t-title">Your account</h1>
      <div className="mt-8 border-t border-rule-strong pt-6">{children}</div>
    </div>
  );
}

export default function WelcomePage() {
  return (
    <Suspense fallback={null}>
      <Welcome />
    </Suspense>
  );
}

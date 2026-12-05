"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { LEGAL } from "@/lib/legal";
import { postJson } from "@/lib/account-client";
import { ConsentCheckbox } from "@/components/consent";
import { Segmented } from "@/components/ui";

type Mode = "signin" | "create";
type Phase = { kind: "idle" } | { kind: "busy" } | { kind: "sent"; what: string } | { kind: "error"; message: string };

/** Same-site relative paths only (the server checks again). */
function cleanNext(v: string | null): string {
  return v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v.slice(0, 300) : "/dashboard";
}

/**
 * Sign in or create an account: a one-time email link, email and password, or Google (when switched on).
 * Creating an account needs the unticked 18+ and Terms checkbox, whatever the method; the server refuses without it
 * and records it with its own clock. "Sign in" by email link never creates an account.
 */
export function SignInForm({ google }: { google: boolean }) {
  const params = useSearchParams();
  const next = cleanNext(params.get("next"));
  const [mode, setMode] = useState<Mode>(params.get("mode") === "create" ? "create" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [phase, setPhase] = useState<Phase>(params.get("error") ? { kind: "error", message: "That sign-in link has expired or was already used. Please ask for a new one." } : { kind: "idle" });
  const creating = mode === "create";
  const blocked = creating && !agreed;
  const busy = phase.kind === "busy";
  const welcome = `/welcome?next=${encodeURIComponent(next)}`;

  const fail = (d: { message?: unknown } | null, fallback: string) => setPhase({ kind: "error", message: typeof d?.message === "string" ? d.message : fallback });

  const emailLink = async () => {
    setPhase({ kind: "busy" });
    const r = await postJson<{ message?: string }>("/api/auth/magic-link", { email, create: creating, consent: creating && agreed, termsVersion: LEGAL.termsVersion, next });
    if (r.ok) setPhase({ kind: "sent", what: creating ? "We sent a link to finish creating your account. Open it on this device." : "If that address has an account, we sent it a sign-in link. Open it on this device." });
    else fail(r.data, "We couldn't send the email. Please try again.");
  };

  const withPassword = async () => {
    setPhase({ kind: "busy" });
    if (creating) {
      const r = await postJson<{ message?: string; signedIn?: boolean }>("/api/auth/signup", { email, password, consent: agreed, termsVersion: LEGAL.termsVersion, next });
      if (!r.ok) return fail(r.data, "We couldn't create the account. Please try again.");
      if (r.data?.signedIn) return window.location.assign(welcome);
      return setPhase({ kind: "sent", what: "Check your email and open the link to confirm your address. Then sign in here." });
    }
    const r = await postJson<{ message?: string }>("/api/auth/signin", { email, password });
    if (!r.ok) return fail(r.data, "That email and password don't match.");
    window.location.assign(welcome);
  };

  const withGoogle = () => {
    const q = new URLSearchParams({ next });
    if (creating && agreed) q.set("consent", LEGAL.termsVersion);
    window.location.assign(`/api/auth/google?${q}`);
  };

  return (
    <div className="mt-8" data-testid="sign-in-form">
      <Segmented
        label="Account"
        value={mode}
        onChange={(m) => {
          setMode(m);
          setPhase({ kind: "idle" });
        }}
        options={[
          { value: "signin", label: "Sign in" },
          { value: "create", label: "Create account" },
        ]}
        stretch
      />
      <form
        className="mt-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!blocked && !busy) void (password ? withPassword() : emailLink());
        }}
      >
        <label htmlFor="account-email" className="block t-small font-medium text-ink-2">
          Email
        </label>
        <input id="account-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field mt-1.5" maxLength={254} />
        <label htmlFor="account-password" className="mt-4 block t-small font-medium text-ink-2">
          Password <span className="font-normal">(optional: leave empty to get an email link instead)</span>
        </label>
        <input id="account-password" type="password" autoComplete={creating ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} className="field mt-1.5" minLength={creating ? 10 : undefined} maxLength={128} />
        {creating && <p className="mt-1 t-micro text-ink-2">At least 10 characters.</p>}
        {creating && (
          <div className="mt-5">
            <ConsentCheckbox checked={agreed} onChange={setAgreed} id="account-consent" />
          </div>
        )}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button type="submit" disabled={blocked || busy || !email} className="btn btn-primary">
            {password ? (creating ? "Create account" : "Sign in") : creating ? "Email me a link to create my account" : "Email me a sign-in link"}
          </button>
          {google && (
            <button type="button" disabled={blocked || busy} onClick={withGoogle} className="btn btn-secondary">
              Continue with Google
            </button>
          )}
        </div>
      </form>
      <div aria-live="polite" className="mt-4 min-h-6 t-small">
        {phase.kind === "sent" && <p data-testid="account-sent">{phase.what}</p>}
        {phase.kind === "error" && (
          <p className="text-red" role="alert">
            {phase.message}
          </p>
        )}
      </div>
      <p className="mt-6 max-w-[60ch] t-small text-ink-2">
        An account saves your progress on our servers so you can use it on more than one device. It is optional: you can keep practicing in this browser without one.
        Read the{" "}
        <Link href="/privacy#accounts" className="link">
          privacy policy
        </Link>{" "}
        for what an account stores.
      </p>
    </div>
  );
}

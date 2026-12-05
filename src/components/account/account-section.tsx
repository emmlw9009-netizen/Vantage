"use client";

import Link from "next/link";
import { useState } from "react";
import { postJson, useAccount } from "@/lib/account-client";
import { useRuntimeConfig } from "@/components/runtime-config";
import { Dialog } from "@/components/dialog";
import { useToast } from "@/store/toast";

const btn = "btn btn-secondary";

/**
 * Settings → Account. Shown only when accounts are configured: sign in, sign out, import this browser's progress,
 * download everything the account holds, and delete the account (server-side, with any subscription cancelled first).
 */
export function AccountSection() {
  const cfg = useRuntimeConfig();
  const account = useAccount();
  const refresh = useAccount((s) => s.refresh);
  const push = useToast((s) => s.push);
  const [dialog, setDialog] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!cfg.accounts) return null;

  const signOut = async () => {
    await postJson("/api/auth/signout");
    await refresh();
    push({ title: "Signed out", body: "Your progress in this browser stays here.", tone: "good" });
  };
  const close = () => {
    setDialog(false);
    setTyped("");
    setError(null);
  };
  const deleteAccount = async () => {
    setBusy(true);
    setError(null);
    const r = await postJson<{ message?: string }>("/api/account/delete", { confirm: typed });
    setBusy(false);
    if (!r.ok) return setError(typeof r.data?.message === "string" ? r.data.message : "We couldn't delete the account. Please try again.");
    close();
    await refresh();
    push({ title: "Account deleted", body: "Everything on our servers is gone. Progress saved in this browser stays until you delete it below.", tone: "good" });
  };

  return (
    <section id="account" className="mt-10 divide-y divide-rule border-t border-rule-strong" aria-labelledby="account-h" data-testid="account-section">
      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="min-w-0 max-w-md">
          <h2 id="account-h" className="t-h2">Account</h2>
          <p className="mt-1 text-sm text-ink-2">
            {account.state === "signed_in"
              ? `Signed in as ${account.email}.`
              : account.state === "error"
                ? "We couldn't reach your account just now."
                : account.state === "signed_out"
                  ? "Optional. An account saves your progress on our servers, so you can use it on more than one device."
                  : "Checking…"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {account.state === "signed_in" ? (
            <button onClick={signOut} className={btn}>Sign out</button>
          ) : account.state === "signed_out" ? (
            <Link href="/signin?next=/settings" className="btn btn-primary">Sign in or create an account</Link>
          ) : null}
        </div>
      </div>
      {account.state === "signed_in" && (
        <>
          {!account.importedAt && (
            <div className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="min-w-0 max-w-md">
                <h3 className="font-semibold">Import this browser&apos;s progress</h3>
                <p className="text-sm text-ink-2">Copies your trades, lessons and missions to your account, once. They stay in this browser too.</p>
              </div>
              <Link href="/welcome?next=/settings" className={btn}>Import my progress</Link>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0 max-w-md">
              <h3 className="font-semibold">Download my account data</h3>
              <p className="text-sm text-ink-2">A JSON file with everything your account holds on our servers.</p>
            </div>
            <a href="/api/account/export" download className={btn}>Download account data</a>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0 max-w-md">
              <h3 className="font-semibold">Delete my account</h3>
              <p className="text-sm text-ink-2">Permanently deletes your account and everything it holds on our servers, including your posts and comments. Any paid plan is cancelled first. This cannot be undone.</p>
            </div>
            <button onClick={() => setDialog(true)} className="btn btn-danger">Delete my account</button>
          </div>
        </>
      )}
      {dialog && (
        <Dialog title="Delete your account?" onClose={close}>
          <p className="mt-2 text-ink-2">This deletes your account and everything it holds on our servers. Any paid plan is cancelled now. Download your data first if you want a copy.</p>
          <label htmlFor="account-delete-confirm" className="mt-5 block text-sm font-medium">Type DELETE to confirm</label>
          <input id="account-delete-confirm" data-autofocus autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} className="field mt-1.5" />
          {error && <p className="mt-3 t-small text-red" role="alert">{error}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <button onClick={close} className={btn}>Cancel</button>
            <button disabled={typed !== "DELETE" || busy} onClick={deleteAccount} className="btn btn-danger-fill">Delete account</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

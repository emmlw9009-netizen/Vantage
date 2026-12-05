import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BRAND } from "@/lib/brand";
import { publicConfig } from "@/lib/integrations";
import { PublicFooter, PublicHeader } from "@/components/public-chrome";
import { SignInForm } from "@/components/account/sign-in-form";

export const metadata: Metadata = { title: `Sign in | ${BRAND.name}`, robots: { index: false, follow: false } };

/** Accounts are optional and only exist once Supabase is configured. Until then this page says so, and links nowhere. */
export default function SignInPage() {
  const cfg = publicConfig();
  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main id="main" className="mx-auto max-w-[560px] px-4 pb-20 pt-12 lg:pt-20">
        <h1 className="t-title">Your account</h1>
        {cfg.accounts ? (
          <Suspense fallback={null}>
            <SignInForm google={cfg.googleSignIn} />
          </Suspense>
        ) : (
          <div className="mt-6" data-testid="accounts-off">
            <p className="t-lead">Accounts aren&apos;t switched on yet.</p>
            <p className="mt-3 max-w-[60ch] text-ink-2">
              Everything you do in {BRAND.name} is saved in this browser. You can export or delete it at any time in Settings.
            </p>
            <Link href="/dashboard" className="btn btn-primary mt-6">
              Open the app
            </Link>
          </div>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}

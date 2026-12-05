import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { PublicFooter, PublicHeader } from "@/components/public-chrome";

export const metadata: Metadata = { title: `Unsubscribe | ${BRAND.name}`, robots: { index: false, follow: false } };

/**
 * The page an email's unsubscribe link opens. One button, no sign-in (CAN-SPAM: a single page, nothing but the
 * address). Opening the link changes nothing by itself, so a mail scanner that visits every link can't unsubscribe
 * anyone; pressing the button does.
 */
export default async function Unsubscribe({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const token = typeof q.token === "string" && /^[0-9a-f-]{36}$/i.test(q.token) ? q.token : null;
  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main id="main" className="mx-auto max-w-[560px] px-4 pb-20 pt-12 lg:pt-20">
        <h1 className="t-title">Email preferences</h1>
        {q.done ? (
          <p className="mt-6 t-lead" data-testid="unsubscribed">You&apos;re unsubscribed. We won&apos;t send you any more non-essential email. Receipts and notices about your plan still arrive, because they are about payments you made.</p>
        ) : q.error ? (
          <p className="mt-6 t-lead">That unsubscribe link wasn&apos;t recognised. You can also turn email off in Settings when you&apos;re signed in.</p>
        ) : token ? (
          <form method="post" action="/api/email/unsubscribe" className="mt-6">
            <input type="hidden" name="token" value={token} />
            <p className="t-lead">Stop non-essential email from {BRAND.name}?</p>
            <button type="submit" className="btn btn-primary mt-6">
              Unsubscribe
            </button>
          </form>
        ) : (
          <p className="mt-6 t-lead">Open the unsubscribe link from one of our emails, or turn email off in Settings when you&apos;re signed in.</p>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}

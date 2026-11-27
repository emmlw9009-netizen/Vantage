import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { PublicFooter, PublicHeader } from "@/components/public-chrome";
import { ScoreLoop } from "@/components/marks";
import { SHARE_DISCLAIMER, parseShareScore, tradeLine } from "@/lib/share-score";
import { siteOrigin } from "@/lib/site";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = await searchParams;
  const c = parseShareScore(sp);
  const title = c.valid ? `A process score of ${c.score}, ${c.label} | ${BRAND.name}` : `What a process score means | ${BRAND.name}`;
  const description = c.valid
    ? `${c.symbol ? `${tradeLine(c)} in the ${BRAND.name} simulator` : `A simulated ${c.side} in the ${BRAND.name} simulator`} earned a process score of ${c.score} (${c.label}). ${SHARE_DISCLAIMER}`
    : `${BRAND.name} grades the plan behind every simulated trade, not the result, with a process score out of 100. ${SHARE_DISCLAIMER}`;
  const q = c.valid ? new URLSearchParams({ s: String(c.score), ...(c.symbol ? { sym: c.symbol } : {}), side: c.side }) : null;
  const image = q ? `/share/score/card?${q.toString()}` : "/share/score/card";
  return {
    // rendered per request: link previews get this deployment's own host when NEXT_PUBLIC_SITE_URL is not set
    metadataBase: new URL(await siteOrigin()),
    title,
    description,
    alternates: { canonical: "/share/score" },
    robots: { index: false, follow: true },
    openGraph: { type: "website", siteName: BRAND.name, title, description, images: [{ url: image, width: 1200, height: 630, alt: c.valid ? `Process score ${c.score}, ${c.label}, for a simulated ${c.side}${c.symbol ? ` of ${c.symbol}` : ""}` : `${BRAND.name}: what a process score means` }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function ShareScorePage({ searchParams }: Props) {
  const c = parseShareScore(await searchParams);
  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main id="main" className="mx-auto max-w-[1264px] px-4 pb-20 pt-10 lg:px-8 lg:pt-16">
        <div className="grid grid-cols-1 items-start gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)]">
          {c.valid ? (
            <section className="sheet min-w-0 px-5 pb-5 pt-5 sm:px-7 sm:pt-7" aria-label="Score card" data-testid="share-card">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="t-h3">{tradeLine(c)}</span>
                <span className="tag">Simulated trade</span>
              </div>
              <div className="mt-8 flex justify-center">
                <ScoreLoop score={c.score} size="l" label={false} />
              </div>
              <p className="mt-3 text-center t-h2" data-testid="share-label">
                {c.label}
              </p>
              <p className="mt-1 text-center t-small text-ink-2">Process score out of 100. It grades the plan, not the result.</p>
              <p className="mt-8 border-t border-ink pt-3 t-micro text-ink-2">{SHARE_DISCLAIMER}</p>
            </section>
          ) : (
            <section className="sheet min-w-0 px-5 pb-5 pt-5 sm:px-7 sm:pt-7" aria-label="About process scores" data-testid="share-card" data-neutral>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="t-h3">No score in this link</span>
                <span className="tag">Simulated trades</span>
              </div>
              <p className="mt-6">A process score grades the plan behind a simulated trade, from 0 to 100: did it have a written reason, a stop, a sensible risk, a target and a sensible size. It never shows profit or returns.</p>
              <p className="mt-8 border-t border-ink pt-3 t-micro text-ink-2">{SHARE_DISCLAIMER}</p>
            </section>
          )}

          <div className="min-w-0 lg:pt-4">
            <h1 className="t-title max-w-[16ch]">{c.valid ? `Process score ${c.score}` : "What is a process score?"}</h1>
            <p className="mt-4 max-w-[52ch] t-lead">
              {BRAND.name} starts every trade at 70 and moves the score up or down for the habits Nova checks, such as a written reason, a stop, the risk, a target and the size.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/dashboard" className="btn btn-primary btn-lg w-full sm:w-auto">
                Get your own score
              </Link>
              <Link href="/lessons" className="btn btn-quiet">
                Read the free lessons
              </Link>
            </div>
            <p className="mt-6 max-w-[56ch] t-small text-ink-2">{BRAND.name} is an educational simulator. No real money, no real trades. This card shows a process score only, never profit or returns. Not investment advice.</p>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

/**
 * The preview's stand-in for Next's app router: renders the matched page inside its layouts, the same nesting Next
 * uses (root body content -> group layout -> segment layouts -> page). The root layout's <html>/<head> is never
 * rendered; preview/host.ts applies its theme script and body classes to the real document instead.
 */
import { Component, Suspense, use, useEffect, useLayoutEffect, type ReactNode } from "react";
import Link from "next/link";
import { CookieConsent } from "@/components/cookie-consent";
import { PublicFooter, PublicHeader } from "@/components/public-chrome";
import { ParamsContext, scrollToFrag, useLoc } from "./router";
import { matchRoute, titleFor, type RouteModule } from "./routes";

type Params = Record<string, string>;

/* Next passes params/searchParams to pages as promises; keep them stable per URL so render stays pure. */
const promiseCache = new Map<string, Promise<unknown>>();
function cached<T>(key: string, make: () => Promise<T>): Promise<T> {
  let p = promiseCache.get(key) as Promise<T> | undefined;
  if (!p) {
    p = make();
    promiseCache.set(key, p);
    if (promiseCache.size > 200) promiseCache.delete(promiseCache.keys().next().value as string);
  }
  return p;
}

const isAsync = (f: unknown) => typeof f === "function" && f.constructor?.name === "AsyncFunction";

/** Server components that are `async` (src/app/lessons/[slug]/page.tsx) are awaited here, like the server would. */
function AsyncPage({ mod, cacheKey, props }: { mod: RouteModule; cacheKey: string; props: object }) {
  const fn = mod.default as unknown as (p: object) => Promise<ReactNode>;
  return <>{use(cached("el:" + cacheKey, () => fn(props)))}</>;
}

function PageHost({ mod, params, search, cacheKey }: { mod: RouteModule; params: Params; search: string; cacheKey: string }) {
  const props = {
    params: cached("p:" + cacheKey, () => Promise.resolve(params)),
    searchParams: cached("s:" + cacheKey + search, () => Promise.resolve(Object.fromEntries(new URLSearchParams(search)))),
  };
  if (isAsync(mod.default)) {
    return (
      <Suspense fallback={null}>
        <AsyncPage mod={mod} cacheKey={cacheKey} props={props} />
      </Suspense>
    );
  }
  const Page = mod.default;
  return <Page {...props} />;
}

/** Next's default 404, in the site's own chrome. */
function NotFound() {
  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main id="main" className="mx-auto max-w-[1264px] px-4 pb-20 pt-12 lg:px-8 lg:pt-20">
        <p className="t-small text-ink-2">404</p>
        <h1 className="t-title">This page could not be found.</h1>
        <p className="mt-6">
          <Link href="/" className="link">
            Go to the home page
          </Link>
        </p>
      </main>
      <PublicFooter />
    </div>
  );
}

class RouteBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  componentDidCatch(error: unknown) {
    if ((error as { digest?: string })?.digest !== "NEXT_NOT_FOUND") console.error(error);
  }
  render() {
    const e = this.state.error as { digest?: string } | null;
    if (!e) return this.props.children;
    if (e.digest === "NEXT_NOT_FOUND") return <NotFound />;
    return (
      <main id="main" className="mx-auto max-w-[1264px] px-4 py-20">
        <h1 className="t-title">Something went wrong.</h1>
        <p className="mt-4 t-small text-ink-2">Reload the page to try again.</p>
      </main>
    );
  }
}

/**
 * The landing page's inline "pending" script (src/app/page.tsx) runs during HTML parsing on the real site. Client
 * rendering never executes inline scripts, so the same logic runs here before paint and before HeroMotion's effect.
 */
function HeroPending() {
  useLayoutEffect(() => {
    try {
      if (matchMedia("(prefers-reduced-motion: no-preference)").matches) {
        const d = document.documentElement;
        d.dataset.hero = "pending";
        (window as unknown as { __heroSafety?: number }).__heroSafety = window.setTimeout(() => {
          if (d.dataset.hero === "pending") delete d.dataset.hero;
        }, 1500);
      }
    } catch {}
  }, []);
  return null;
}

function RouteView() {
  const loc = useLoc();
  const hit = matchRoute(loc.pathname);

  useEffect(() => {
    if (hit) void titleFor(hit.route, hit.params).then((t) => (document.title = t));
    else document.title = "404: This page could not be found.";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.pathname]);

  // a new page starts at the top, or at its #fragment
  useLayoutEffect(() => {
    if (loc.frag) requestAnimationFrame(() => scrollToFrag(loc.frag));
    else window.scrollTo(0, 0);
  }, [loc.pathname, loc.frag]);

  if (!hit) return <NotFound />;
  const { route, params } = hit;
  let tree: ReactNode = (
    <RouteBoundary key={loc.pathname}>
      {loc.pathname === "/" && <HeroPending />}
      <PageHost mod={route.page} params={params} search={loc.search} cacheKey={loc.pathname} />
    </RouteBoundary>
  );
  // layouts wrap from the inside out; the group layout (AppShell, legal chrome) stays mounted across its pages
  for (let i = route.layouts.length - 1; i >= 0; i--) {
    const L = route.layouts[i].default;
    tree = <L key={i === 0 ? "group" : route.pattern + i}>{tree}</L>;
  }
  return <ParamsContext.Provider value={params}>{tree}</ParamsContext.Provider>;
}

/** The root layout's <body> content: the page, then the cookie banner. */
export function App() {
  return (
    <>
      <RouteView />
      <CookieConsent />
    </>
  );
}

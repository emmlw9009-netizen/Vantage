/**
 * Hash router for the Artifact preview. The page runs at an unknown path inside a sandboxed iframe, so app routes live
 * in the fragment: "#/markets/NVDA?x=1#section". Navigation uses fragment changes only (always allowed, even with an
 * opaque origin) and the browser's own history.
 */
import { createContext, useContext, useSyncExternalStore } from "react";

export type Loc = { pathname: string; search: string; frag: string };

let last: Loc = { pathname: "/", search: "", frag: "" };
let lastHash: string | null = null;

function parse(hash: string): Loc {
  let h = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!h.startsWith("/")) {
    // a plain in-page anchor ("#main"): keep the current route, remember the anchor
    return { ...last, frag: h };
  }
  let frag = "";
  const fi = h.indexOf("#");
  if (fi >= 0) {
    frag = h.slice(fi + 1);
    h = h.slice(0, fi);
  }
  let search = "";
  const qi = h.indexOf("?");
  if (qi >= 0) {
    search = h.slice(qi);
    h = h.slice(0, qi);
  }
  let pathname = h.replace(/\/{2,}/g, "/");
  if (pathname.length > 1) pathname = pathname.replace(/\/$/, "");
  try {
    pathname = decodeURI(pathname);
  } catch {}
  return { pathname: pathname || "/", search, frag };
}

export function getLoc(): Loc {
  const h = location.hash;
  if (h !== lastHash) {
    lastHash = h;
    const next = parse(h);
    if (next.pathname !== last.pathname || next.search !== last.search || next.frag !== last.frag) last = next;
  }
  return last;
}

const listeners = new Set<() => void>();
window.addEventListener("hashchange", () => listeners.forEach((l) => l()));
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
export const useLoc = () => useSyncExternalStore(subscribe, getLoc, getLoc);

/** Is this an app path ("/x", not "//host" or "https://...")? */
export const isAppPath = (href: string) => href.startsWith("/") && !href.startsWith("//");

/** "/markets/NVDA?x=1#y" -> "#/markets/NVDA?x=1#y". Other hrefs are returned unchanged. */
export function toHashHref(href: string) {
  return isAppPath(href) ? "#" + href : href;
}

export function navigate(href: string, opts: { replace?: boolean } = {}) {
  if (!isAppPath(href)) {
    if (href.startsWith("?")) href = getLoc().pathname + href;
    else if (href.startsWith("#")) return scrollToFrag(href.slice(1));
    else return void location.assign(href);
  }
  const target = "#" + href;
  if (location.hash === target) return void window.scrollTo(0, 0);
  if (opts.replace) location.replace(target);
  else location.hash = href;
}

export function scrollToFrag(frag: string) {
  if (!frag) return;
  let id = frag;
  try {
    id = decodeURIComponent(frag);
  } catch {}
  const el = document.getElementById(id);
  if (el) el.scrollIntoView();
}

/** Params of the matched dynamic route, provided by the route view. */
export const ParamsContext = createContext<Record<string, string>>({});
export const useRouteParams = () => useContext(ParamsContext);

/* Clicks on raw <a href="/x"> (not next/link) and in-page "#id" anchors must not leave the page or break the route. */
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
  const href = a.getAttribute("href") ?? "";
  if (href.startsWith("#/")) return; // a route link: the hashchange does the work
  if (href.startsWith("#")) {
    e.preventDefault();
    const id = href.slice(1);
    scrollToFrag(id);
    const el = document.getElementById(id);
    if (el && !el.hasAttribute("tabindex") && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.setAttribute("tabindex", "-1");
    el?.focus({ preventScroll: true });
    return;
  }
  if (isAppPath(href)) {
    e.preventDefault();
    navigate(href);
  }
});

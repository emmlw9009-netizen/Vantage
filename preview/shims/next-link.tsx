/** next/link for the Artifact preview: same props, app paths become hash routes. */
import { forwardRef, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { isAppPath, navigate, toHashHref } from "../router";

type Url = string | { pathname?: string; query?: Record<string, string | number | string[] | undefined>; hash?: string };
type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: Url;
  as?: Url;
  replace?: boolean;
  scroll?: boolean;
  prefetch?: boolean | null;
  shallow?: boolean;
  passHref?: boolean;
  legacyBehavior?: boolean;
  locale?: string | false;
};

export function formatUrl(u: Url): string {
  if (typeof u === "string") return u;
  let s = u.pathname ?? "";
  if (u.query) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(u.query)) {
      if (v == null) continue;
      for (const x of Array.isArray(v) ? v : [v]) q.append(k, String(x));
    }
    const qs = q.toString();
    if (qs) s += "?" + qs;
  }
  if (u.hash) s += u.hash.startsWith("#") ? u.hash : "#" + u.hash;
  return s;
}

const Link = forwardRef<HTMLAnchorElement, Props>(function Link(
  { href, as, replace, scroll: _scroll, prefetch: _prefetch, shallow: _shallow, passHref: _passHref, legacyBehavior: _legacy, locale: _locale, onClick, ...rest },
  ref,
) {
  const url = formatUrl(as ?? href);
  const onLinkClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || !isAppPath(url)) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (rest.target && rest.target !== "_self") return;
    e.preventDefault();
    navigate(url, { replace });
  };
  return <a ref={ref} href={toHashHref(url)} onClick={onLinkClick} {...rest} />;
});

export default Link;

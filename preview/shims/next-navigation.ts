/** next/navigation for the Artifact preview, backed by the hash router. */
import { useMemo } from "react";
import { getLoc, navigate, useLoc, useRouteParams } from "../router";

export class NotFoundError extends Error {
  digest = "NEXT_NOT_FOUND";
  constructor() {
    super("NEXT_NOT_FOUND");
  }
}

const router = {
  push: (href: string) => navigate(href),
  replace: (href: string) => navigate(href, { replace: true }),
  back: () => history.back(),
  forward: () => history.forward(),
  refresh: () => {},
  prefetch: () => {},
};

export function useRouter() {
  return router;
}

export function usePathname() {
  return useLoc().pathname;
}

export function useSearchParams() {
  const { search } = useLoc();
  return useMemo(() => new URLSearchParams(search), [search]);
}

export function useParams<T extends Record<string, string | string[]> = Record<string, string>>() {
  return useRouteParams() as unknown as T;
}

export function useSelectedLayoutSegment() {
  return getLoc().pathname.split("/")[1] || null;
}
export function useSelectedLayoutSegments() {
  return getLoc().pathname.split("/").filter(Boolean);
}

export function notFound(): never {
  throw new NotFoundError();
}

export function redirect(href: string): never {
  navigate(href, { replace: true });
  throw new Error("NEXT_REDIRECT");
}
export const permanentRedirect = redirect;

export const RedirectType = { push: "push", replace: "replace" } as const;
export const ReadonlyURLSearchParams = URLSearchParams;

/**
 * Every page in src/app, mapped to a hash route. Left out on purpose: api/*, share/score and metadata routes
 * (manifest, robots, sitemap), which need a server.
 */
import type { ComponentType, ReactNode } from "react";

import * as RootLayout from "@/app/layout";
import * as Landing from "@/app/page";
import * as Pricing from "@/app/pricing/page";
import * as Lessons from "@/app/lessons/page";
import * as Lesson from "@/app/lessons/[slug]/page";
import * as PositionSize from "@/app/tools/position-size-calculator/page";
import * as RewardRisk from "@/app/tools/reward-risk-calculator/page";

import * as LegalLayout from "@/app/(legal)/layout";
import * as Accessibility from "@/app/(legal)/accessibility/page";
import * as Guidelines from "@/app/(legal)/community-guidelines/page";
import * as Copyright from "@/app/(legal)/copyright/page";
import * as Disclaimer from "@/app/(legal)/disclaimer/page";
import * as Privacy from "@/app/(legal)/privacy/page";
import * as Terms from "@/app/(legal)/terms/page";

import * as AppLayout from "@/app/(app)/layout";
import * as CoachL from "@/app/(app)/coach/layout";
import * as Coach from "@/app/(app)/coach/page";
import * as CommunityL from "@/app/(app)/community/layout";
import * as Community from "@/app/(app)/community/page";
import * as DashboardL from "@/app/(app)/dashboard/layout";
import * as Dashboard from "@/app/(app)/dashboard/page";
import * as DebriefL from "@/app/(app)/debrief/layout";
import * as Debrief from "@/app/(app)/debrief/page";
import * as JournalL from "@/app/(app)/journal/layout";
import * as Journal from "@/app/(app)/journal/page";
import * as LearnL from "@/app/(app)/learn/layout";
import * as Learn from "@/app/(app)/learn/page";
import * as LearnSlugL from "@/app/(app)/learn/[slug]/layout";
import * as LearnSlug from "@/app/(app)/learn/[slug]/page";
import * as MarketsL from "@/app/(app)/markets/layout";
import * as Markets from "@/app/(app)/markets/page";
import * as SymbolL from "@/app/(app)/markets/[symbol]/layout";
import * as Symbol from "@/app/(app)/markets/[symbol]/page";
import * as SettingsL from "@/app/(app)/settings/layout";
import * as Settings from "@/app/(app)/settings/page";
import * as UpgradeL from "@/app/(app)/upgrade/layout";
import * as Upgrade from "@/app/(app)/upgrade/page";

type Params = Record<string, string>;
type Meta = { title?: unknown } | undefined;
/** A page or layout module as Next sees it: a default component plus optional metadata exports. */
export type RouteModule = {
  default: ComponentType<{ children?: ReactNode; params?: Promise<Params>; searchParams?: Promise<Record<string, string>> }>;
  metadata?: Meta;
  generateMetadata?: (a: { params: Promise<Params> }) => Promise<Meta> | Meta;
  generateStaticParams?: () => Params[];
};
export type Route = { pattern: string; page: RouteModule; layouts: RouteModule[] };

const m = (x: unknown) => x as RouteModule;
const app = (...l: unknown[]) => [m(AppLayout), ...l.map(m)];
const legal = [m(LegalLayout)];

export const ROOT = m(RootLayout);

export const ROUTES: Route[] = [
  { pattern: "/", page: m(Landing), layouts: [] },
  { pattern: "/pricing", page: m(Pricing), layouts: [] },
  { pattern: "/lessons", page: m(Lessons), layouts: [] },
  { pattern: "/lessons/[slug]", page: m(Lesson), layouts: [] },
  { pattern: "/tools/position-size-calculator", page: m(PositionSize), layouts: [] },
  { pattern: "/tools/reward-risk-calculator", page: m(RewardRisk), layouts: [] },

  { pattern: "/accessibility", page: m(Accessibility), layouts: legal },
  { pattern: "/community-guidelines", page: m(Guidelines), layouts: legal },
  { pattern: "/copyright", page: m(Copyright), layouts: legal },
  { pattern: "/disclaimer", page: m(Disclaimer), layouts: legal },
  { pattern: "/privacy", page: m(Privacy), layouts: legal },
  { pattern: "/terms", page: m(Terms), layouts: legal },

  { pattern: "/dashboard", page: m(Dashboard), layouts: app(DashboardL) },
  { pattern: "/markets", page: m(Markets), layouts: app(MarketsL) },
  { pattern: "/markets/[symbol]", page: m(Symbol), layouts: app(MarketsL, SymbolL) },
  { pattern: "/learn", page: m(Learn), layouts: app(LearnL) },
  { pattern: "/learn/[slug]", page: m(LearnSlug), layouts: app(LearnL, LearnSlugL) },
  { pattern: "/coach", page: m(Coach), layouts: app(CoachL) },
  { pattern: "/community", page: m(Community), layouts: app(CommunityL) },
  { pattern: "/debrief", page: m(Debrief), layouts: app(DebriefL) },
  { pattern: "/journal", page: m(Journal), layouts: app(JournalL) },
  { pattern: "/settings", page: m(Settings), layouts: app(SettingsL) },
  { pattern: "/upgrade", page: m(Upgrade), layouts: app(UpgradeL) },
];

/** Match a pathname. Dynamic segments with `dynamicParams = false` only accept the params generateStaticParams lists, as in the static export. */
export function matchRoute(pathname: string): { route: Route; params: Params } | null {
  const parts = pathname.split("/").filter(Boolean);
  for (const route of ROUTES) {
    const pat = route.pattern.split("/").filter(Boolean);
    if (pat.length !== parts.length) continue;
    const params: Params = {};
    let ok = true;
    for (let i = 0; i < pat.length; i++) {
      const dyn = /^\[(.+)\]$/.exec(pat[i]);
      if (dyn) params[dyn[1]] = parts[i];
      else if (pat[i] !== parts[i]) ok = false;
    }
    if (!ok) continue;
    if (Object.keys(params).length) {
      const owner = [route.page, ...route.layouts].find((x) => x.generateStaticParams);
      const allowed = owner?.generateStaticParams?.();
      if (allowed && !allowed.some((p) => Object.entries(params).every(([k, v]) => p[k] === v))) return null;
    }
    return { route, params };
  }
  return null;
}

/** The document title Next would set: the deepest metadata (page, then layouts inside out, then the root layout). */
export async function titleFor(route: Route, params: Params): Promise<string> {
  for (const mod of [route.page, ...[...route.layouts].reverse(), ROOT]) {
    try {
      const md = mod.generateMetadata ? await mod.generateMetadata({ params: Promise.resolve(params) }) : mod.metadata;
      const t = md?.title;
      if (typeof t === "string") return t;
      if (t && typeof t === "object" && "absolute" in t) return String((t as { absolute: string }).absolute);
      if (t && typeof t === "object" && "default" in t) return String((t as { default: string }).default);
    } catch {}
  }
  return document.title;
}

import "server-only";
import { GENERAL_VARS, INTEGRATIONS, PUBLIC_VAR_NAMES, guideUrl, jwtRole, looksSecret, type IntegrationId } from "./integrations-catalog";
import { BUILT_PUBLIC, supabasePublicEnv, validSupabaseUrl } from "./supabase/public-env";
import type { RuntimeConfig } from "./runtime-config";

/**
 * Which integrations are configured, worked out from environment variables on the server. Never returns a value,
 * only names and states. Feeds the Settings → Integrations panel and the browser's on/off switches (publicConfig()).
 * `env` is injectable so the rules can be tested without touching the real environment.
 */
export type Env = Record<string, string | undefined>;
export type IntegrationState = "connected" | "not_connected" | "incomplete" | "misconfigured" | "waiting";

export interface IntegrationStatus {
  id: IntegrationId;
  name: string;
  purpose: string;
  guide: string;
  guideUrl: string;
  state: IntegrationState;
  /** Required variables that are not set. */
  missing: string[];
  /** Plain-words problems with variables that are set (never the value itself). */
  problems: string[];
  /** Services that must be connected first. */
  needs: IntegrationId[];
}

const has = (env: Env, k: string) => !!env[k]?.trim();

/** Format checks: a wrong value is reported, never echoed. */
const CHECKS: Record<string, (v: string, env: Env) => string | null> = {
  NEXT_PUBLIC_SUPABASE_URL: (v) => (validSupabaseUrl(v) ? null : "NEXT_PUBLIC_SUPABASE_URL must be the project URL, https://….supabase.co"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: (v) => (looksSecret(v) ? "NEXT_PUBLIC_SUPABASE_ANON_KEY holds a SECRET key. Put the publishable (anon) key here, and rotate the secret one in Supabase." : null),
  SUPABASE_SERVICE_ROLE_KEY: (v) => (v.startsWith("sb_publishable_") || jwtRole(v) === "anon" ? "SUPABASE_SERVICE_ROLE_KEY holds the public key. Use the service role (secret) key." : null),
  NEXT_PUBLIC_AUTH_GOOGLE: (v) => (v === "on" ? null : 'NEXT_PUBLIC_AUTH_GOOGLE must be "on"'),
  STRIPE_SECRET_KEY: (v) => (/^(sk|rk)_(live|test)_/.test(v) ? null : "STRIPE_SECRET_KEY must start with sk_live_ or sk_test_"),
  STRIPE_WEBHOOK_SECRET: (v) => (v.startsWith("whsec_") ? null : "STRIPE_WEBHOOK_SECRET must start with whsec_"),
  STRIPE_PRICE_PREMIUM: (v) => (v.startsWith("price_") ? null : "STRIPE_PRICE_PREMIUM must be a price id (price_…)"),
  STRIPE_PRICE_ELITE: (v, env) => (!v.startsWith("price_") ? "STRIPE_PRICE_ELITE must be a price id (price_…)" : v === env.STRIPE_PRICE_PREMIUM?.trim() ? "Premium and Elite must use different prices" : null),
  RESEND_API_KEY: (v) => (v.startsWith("re_") ? null : "RESEND_API_KEY must start with re_"),
  EMAIL_FROM: (v) => (/^[^<>]*<?[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+>?$/.test(v) ? null : "EMAIL_FROM must be an address on your verified domain, for example Vantage <hello@yourdomain.com>"),
  NEXT_PUBLIC_META_PIXEL_ID: (v) => (/^\d{5,20}$/.test(v) ? null : "NEXT_PUBLIC_META_PIXEL_ID must be the numeric Pixel id"),
  NEXT_PUBLIC_SITE_URL: (v) => (/^https?:\/\/[^\s/]+/.test(v) ? null : "NEXT_PUBLIC_SITE_URL must start with https://"),
};

/** The Anthropic SDK also accepts these instead of an API key (see hasClaudeCredentials). */
const ANTHROPIC_ALTERNATIVES = ["ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE"];

export function integrationStatus(env: Env = process.env): IntegrationStatus[] {
  const raw = INTEGRATIONS.map((def) => {
    const required = def.vars.filter((v) => v.required).map((v) => v.name);
    let missing = required.filter((k) => !has(env, k));
    if (def.id === "anthropic" && ANTHROPIC_ALTERNATIVES.some((k) => has(env, k))) missing = [];
    const problems: string[] = [];
    for (const v of def.vars) {
      const val = env[v.name]?.trim();
      if (!val) continue;
      const p = CHECKS[v.name]?.(val, env);
      if (p) problems.push(p);
      // a public variable is copied into the browser when the site is built: a change needs a new build
      if (v.name in BUILT_PUBLIC && env === process.env && BUILT_PUBLIC[v.name as keyof typeof BUILT_PUBLIC] !== (env[v.name] ?? "")) {
        problems.push(`${v.name} changed since this version was built. Redeploy so the browser gets the new value.`);
      }
    }
    const setCount = required.length - missing.length;
    const state: IntegrationState = problems.length ? "misconfigured" : missing.length === 0 ? "connected" : setCount > 0 ? "incomplete" : "not_connected";
    return { id: def.id, name: def.name, purpose: def.purpose, guide: def.guide, guideUrl: guideUrl(def), state, missing, problems, needs: def.needs ?? [] };
  });
  // a service that depends on another one only counts once that one is connected
  const byId = new Map(raw.map((s) => [s.id, s]));
  return raw.map((s) => (s.state === "connected" && s.needs.some((n) => byId.get(n)?.state !== "connected") ? { ...s, state: "waiting" as const } : s));
}

/** NEXT_PUBLIC_ variables that are set but either are not on the public list or hold something shaped like a secret. */
export function publicSecretLeaks(env: Env = process.env): string[] {
  return Object.keys(env)
    .filter((k) => k.startsWith("NEXT_PUBLIC_") && has(env, k))
    .filter((k) => !PUBLIC_VAR_NAMES.has(k) || looksSecret(env[k]))
    .sort();
}

export function isConnected(id: IntegrationId, env: Env = process.env): boolean {
  return integrationStatus(env).find((s) => s.id === id)?.state === "connected";
}

/**
 * The browser's on/off switches. Accounts also need this build to carry the public Supabase values (the browser
 * client is made from them), so a key added without a redeploy keeps accounts off rather than half on.
 */
export function publicConfig(env: Env = process.env): RuntimeConfig {
  const s = new Map(integrationStatus(env).map((x) => [x.id, x.state]));
  const accounts = s.get("supabase") === "connected" && supabasePublicEnv() !== null;
  return {
    accounts,
    payments: accounts && s.get("stripe") === "connected",
    googleSignIn: accounts && s.get("google") === "connected" && BUILT_PUBLIC.NEXT_PUBLIC_AUTH_GOOGLE === "on",
    email: s.get("resend") === "connected",
  };
}

/** Owners named in OWNER_EMAILS may see the Integrations panel in production. */
export function isOwnerEmail(email: string | null | undefined, env: Env = process.env): boolean {
  if (!email) return false;
  const list = (env.OWNER_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

/** The panel is shown in development, when INTEGRATIONS_PANEL=1 (a private preview), or to an owner. */
export function panelOpenWithoutSignIn(env: Env = process.env): boolean {
  return env.NODE_ENV === "development" || env.INTEGRATIONS_PANEL === "1";
}

export { GENERAL_VARS };

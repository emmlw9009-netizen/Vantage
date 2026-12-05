/**
 * Every outside service Vantage can use, in one list. Safe for the browser: names, purposes and variable NAMES only,
 * never a value. Three things read it, so they can never disagree:
 *   - src/lib/integrations.ts (server): which ones are configured, for the Settings → Integrations panel;
 *   - the Privacy Policy's list of providers (each row says "when enabled" until the service is switched on);
 *   - scripts/verify.cjs: .env.example must list every variable here, and no NEXT_PUBLIC_ variable may be a secret.
 * Each service is switched on only by its environment variables. With none set, the app runs exactly as it always
 * has: local storage, the offline coach, test-mode plans and no tracking.
 */
export type IntegrationId = "supabase" | "google" | "stripe" | "resend" | "meta-pixel" | "meta-capi" | "anthropic";

export interface EnvVar {
  name: string;
  /** A secret: server-only, never NEXT_PUBLIC_, never in the browser, never pasted into chat or git. */
  secret: boolean;
  /** Needed for the service to count as connected. */
  required: boolean;
  /** Plain words for the owner: what it is and where it comes from. */
  note: string;
}

export interface Processor {
  recipient: string;
  role: string;
  data: string;
  /** When this provider receives anything, in plain words for the Privacy Policy. */
  when: string;
}

export interface IntegrationDef {
  id: IntegrationId;
  name: string;
  purpose: string;
  /** Path of the owner's setup guide in the repository. */
  guide: string;
  vars: EnvVar[];
  /** Services that must be connected first (for example, payments need accounts). */
  needs?: IntegrationId[];
  /** How the Privacy Policy describes it. */
  processor?: Processor;
}

/** The repository's setup guides, linked from the Integrations panel. */
export const GUIDE_BASE = "https://github.com/emmlw9009-netizen/Vantage/blob/HEAD/";

export const INTEGRATIONS: IntegrationDef[] = [
  {
    id: "supabase",
    name: "Accounts and database (Supabase)",
    purpose: "Sign-in, saved progress on our servers, consent records, account export and deletion, and server-side coach limits.",
    guide: "docs/setup/supabase.md",
    vars: [
      { name: "NEXT_PUBLIC_SUPABASE_URL", secret: false, required: true, note: "Project URL, from Supabase → Project Settings → API." },
      { name: "NEXT_PUBLIC_SUPABASE_ANON_KEY", secret: false, required: true, note: "The publishable (anon) key. Public by design: row level security protects the data." },
      { name: "SUPABASE_SERVICE_ROLE_KEY", secret: true, required: true, note: "The service role (secret) key. Server only. It bypasses row level security." },
    ],
    processor: {
      recipient: "Supabase",
      role: "Accounts, database and sign-in (processor)",
      data: "Email address, password hash or sign-in provider id, profile, consent records, simulated trades and progress you import or save, community posts, comments and likes, coach chat history you import, sign-in logs including IP address",
      when: "When accounts are enabled, and only if you create an account",
    },
  },
  {
    id: "google",
    name: "Sign in with Google",
    purpose: "A “Continue with Google” button on the sign-in page. Set up inside Supabase; this switch only shows the button.",
    guide: "docs/setup/google-sign-in.md",
    needs: ["supabase"],
    vars: [{ name: "NEXT_PUBLIC_AUTH_GOOGLE", secret: false, required: true, note: "Set to on after Google is enabled in Supabase → Authentication → Providers." }],
    processor: {
      recipient: "Google",
      role: "Sign-in provider (independent controller)",
      data: "Your Google account email and basic profile, when you choose to sign in with Google",
      when: "When accounts are enabled, and only if you choose Continue with Google",
    },
  },
  {
    id: "stripe",
    name: "Payments (Stripe)",
    purpose: "Real Premium and Elite subscriptions: checkout, the billing portal and the webhook that sets your plan. Hides the test-mode switch.",
    guide: "docs/setup/stripe.md",
    needs: ["supabase"],
    vars: [
      { name: "STRIPE_SECRET_KEY", secret: true, required: true, note: "Secret key (sk_live_… or sk_test_…), from Stripe → Developers → API keys." },
      { name: "STRIPE_WEBHOOK_SECRET", secret: true, required: true, note: "Signing secret (whsec_…) of the webhook endpoint you add in Stripe → Developers → Webhooks." },
      { name: "STRIPE_PRICE_PREMIUM", secret: false, required: true, note: "Price id (price_…) of the $30 monthly Premium price." },
      { name: "STRIPE_PRICE_ELITE", secret: false, required: true, note: "Price id (price_…) of the $60 monthly Elite price." },
    ],
    processor: {
      recipient: "Stripe",
      role: "Payment processing (processor, and independent controller for its own legal duties)",
      data: "Name, email, card or other payment details (entered on Stripe’s page; we never see your full card number), billing address, plan and payment history",
      when: "When paid plans are enabled, and only if you subscribe",
    },
  },
  {
    id: "resend",
    name: "Email (Resend)",
    purpose: "Welcome, receipt, auto-renewal and cancellation emails. Also used by Supabase for sign-in emails (set in Supabase’s SMTP settings).",
    guide: "docs/setup/resend.md",
    vars: [
      { name: "RESEND_API_KEY", secret: true, required: true, note: "API key (re_…), from Resend → API Keys." },
      { name: "EMAIL_FROM", secret: false, required: true, note: "Sender, for example Vantage <hello@yourdomain.com>, on a domain you verified in Resend." },
      { name: "EMAIL_REPLY_TO", secret: false, required: false, note: "Optional reply-to address." },
    ],
    processor: {
      recipient: "Resend",
      role: "Email delivery (processor)",
      data: "Email address and the content of the emails we send you",
      when: "When email is enabled, and only if you have an account",
    },
  },
  {
    id: "meta-pixel",
    name: "Meta Pixel",
    purpose: "Marketing measurement in the browser, only after a visitor chooses “Allow marketing cookies”, never under Global Privacy Control.",
    guide: "docs/setup/meta.md",
    vars: [{ name: "NEXT_PUBLIC_META_PIXEL_ID", secret: false, required: true, note: "Pixel (dataset) id, from Meta Events Manager. Public by design." }],
    processor: {
      recipient: "Meta (Pixel)",
      role: "Advertising measurement",
      data: "Page views and a few named events, browser and device details, IP address, and the identifier in the cookie the Pixel sets",
      when: "Only after you choose “Allow marketing cookies”, never under Global Privacy Control",
    },
  },
  {
    id: "meta-capi",
    name: "Meta Conversions API",
    purpose: "The same events as the Pixel, sent from our server with hashed identifiers and the same event id, so Meta counts each one once.",
    guide: "docs/setup/meta.md",
    needs: ["meta-pixel"],
    vars: [
      { name: "META_CAPI_ACCESS_TOKEN", secret: true, required: true, note: "Conversions API access token, from Events Manager → Settings." },
      { name: "META_CAPI_TEST_EVENT_CODE", secret: false, required: false, note: "Optional: a TEST… code while you check events in Events Manager. Remove it afterwards." },
      { name: "META_GRAPH_API_VERSION", secret: false, required: false, note: "Optional: Graph API version, for example v23.0 (the default)." },
    ],
    processor: {
      recipient: "Meta (Conversions API)",
      role: "Advertising measurement",
      data: "The same events as the Pixel, your IP address and browser details, the Pixel’s cookie identifiers, and, if you are signed in, a one-way hash of your email address and account id (never the email itself)",
      when: "Only after you choose “Allow marketing cookies”, never under Global Privacy Control",
    },
  },
  {
    id: "anthropic",
    name: "AI coach (Anthropic)",
    purpose: "Nova’s chat replies and trade reviews. Without it, Nova uses the built-in offline playbook.",
    guide: "docs/setup/anthropic.md",
    vars: [
      { name: "ANTHROPIC_API_KEY", secret: true, required: true, note: "API key (sk-ant-…), from the Anthropic Console. Set a monthly spend limit there too." },
      { name: "COACH_MODEL", secret: false, required: false, note: "Optional model override. Default claude-opus-5-5." },
      { name: "COACH_GLOBAL_DAILY_LIMIT", secret: false, required: false, note: "Optional: total coach requests per day across everyone (needs accounts). A spend switch." },
    ],
    processor: {
      recipient: "Anthropic",
      role: "AI model provider for Nova (service provider and processor)",
      data: "Name, experience and goal, portfolio, orders, trades and notes, progress, chat and post text",
      when: "Only when the AI coach is switched on and you have acknowledged the in-app notice",
    },
  },
];

/** Settings for the site itself, not tied to one service. */
export const GENERAL_VARS: EnvVar[] = [
  { name: "NEXT_PUBLIC_SITE_URL", secret: false, required: false, note: "Public address of the site, for example https://vantage.example. Used for links in emails and sign-in redirects." },
  { name: "OWNER_EMAILS", secret: false, required: false, note: "Comma-separated emails that may see Settings → Integrations once accounts are on. Keep it private." },
  { name: "INTEGRATIONS_PANEL", secret: false, required: false, note: "Set to 1 to show Settings → Integrations to everyone (local or private preview only)." },
];

/** NEXT_PUBLIC_ variables that are public by design. Any other NEXT_PUBLIC_ name is a mistake. */
export const PUBLIC_VAR_NAMES = new Set(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_AUTH_GOOGLE", "NEXT_PUBLIC_META_PIXEL_ID", "NEXT_PUBLIC_SITE_URL"]);

export const ALL_VARS: EnvVar[] = [...INTEGRATIONS.flatMap((i) => i.vars), ...GENERAL_VARS];

export function guideUrl(def: Pick<IntegrationDef, "guide">): string {
  return GUIDE_BASE + def.guide;
}

/**
 * True when a value has the shape of a secret key from one of our providers. Used to refuse a secret that was pasted
 * into a NEXT_PUBLIC_ variable (those are copied into the browser bundle for anyone to read).
 */
export function looksSecret(value: string | undefined | null): boolean {
  const v = (value ?? "").trim();
  if (!v) return false;
  if (/^(sk|rk)_(live|test)_/.test(v) || v.startsWith("whsec_")) return true; // Stripe secret, restricted and webhook keys
  if (v.startsWith("sb_secret_")) return true; // Supabase secret key
  if (/^re_[A-Za-z0-9_]{8,}$/.test(v)) return true; // Resend API key
  if (v.startsWith("sk-ant-")) return true; // Anthropic API key
  if (/^EAA[A-Za-z0-9]{20,}$/.test(v)) return true; // Meta access token
  return jwtRole(v) === "service_role"; // legacy Supabase service-role JWT
}

/** The "role" claim of a JWT-shaped value, without verifying it (only used to spot a pasted service-role key). */
export function jwtRole(value: string): string | null {
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = typeof atob === "function" ? atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), "=")) : "";
    const role = JSON.parse(json)?.role;
    return typeof role === "string" ? role : null;
  } catch {
    return null;
  }
}

/**
 * Event layer for marketing measurement (Meta Pixel / Conversions API ready), and the one source of truth for the
 * marketing-cookie choice.
 * - No NEXT_PUBLIC_META_PIXEL_ID: every function here is a no-op and nothing is loaded.
 * - With an ID: the Pixel loads only after the visitor chooses "Allow marketing cookies", and never while the browser
 *   sends Global Privacy Control (GPC wins over a stored "Allow").
 * - The choice can be withdrawn at any time (Cookie settings in the footer and in Settings). Withdrawing revokes the
 *   Pixel, deletes its cookies and reloads the tab so the script is gone; other open tabs revoke too.
 * - Never sends personal data or trade details: only the whitelisted props below leave the browser.
 */
export type TrackEvent = "CompleteRegistration" | "FirstTrade" | "FirstTradeWithStopLoss" | "LessonComplete" | "ShareScore";

export const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "";
export const MARKETING_CONSENT_KEY = "sp-marketing-consent";
export type MarketingChoice = "granted" | "denied";
/** What actually applies: the stored choice, overridden by GPC. "unset" means the visitor has not chosen yet. */
export type EffectiveChoice = MarketingChoice | "unset";

/** Event name for in-tab changes (other tabs hear the `storage` event instead). */
export const CONSENT_EVENT = "vantage:marketing-consent";
/** Event name that opens the cookie choices panel from anywhere (footer, Settings, phone menu). */
export const COOKIE_SETTINGS_EVENT = "vantage:cookie-settings";

/**
 * The only props that may be sent: a lesson slug and whether a stop was set. Names, handles, free text, amounts,
 * symbols, sides and scores are never on this list (marketing research report section 3.2).
 */
const SAFE_PROPS = new Set(["lesson", "with_stop"]);

/** First-party cookies the Pixel sets on this site. */
const META_COOKIES = ["_fbp", "_fbc"];

type Fbq = ((...a: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown; disablePushState?: boolean };
declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
  interface Navigator {
    globalPrivacyControl?: boolean;
  }
}

/** True when the browser sends the Global Privacy Control opt-out signal. */
export function gpcEnabled(): boolean {
  try {
    return typeof navigator !== "undefined" && navigator.globalPrivacyControl === true;
  } catch {
    return false;
  }
}

/** The stored choice, ignoring GPC. */
export function readMarketingChoice(): MarketingChoice | null {
  try {
    const v = localStorage.getItem(MARKETING_CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

/** The choice that applies right now. GPC always means "denied". */
export function effectiveChoice(): EffectiveChoice {
  if (gpcEnabled()) return "denied";
  return readMarketingChoice() ?? "unset";
}

const allowed = () => !!PIXEL_ID && effectiveChoice() === "granted";

function announce() {
  try {
    window.dispatchEvent(new Event(CONSENT_EVENT));
  } catch {}
}

/** Delete the Pixel's first-party cookies on this host and every parent domain it may have used. */
export function clearMetaCookies() {
  try {
    const parts = location.hostname.split(".");
    const domains = [""];
    for (let i = 0; i < parts.length - 1; i++) domains.push(`; domain=.${parts.slice(i).join(".")}`);
    for (const name of META_COOKIES) for (const d of domains) document.cookie = `${name}=; Max-Age=0; path=/${d}`;
  } catch {}
}

/** Stop a loaded Pixel from sending anything else in this tab (Meta's consent API), and drop its cookies. */
function revokeLoadedPixel() {
  try {
    window.fbq?.("consent", "revoke");
  } catch {}
  clearMetaCookies();
}

/**
 * Save the visitor's choice. "granted" is refused while GPC is on. Withdrawing after the Pixel loaded revokes it,
 * deletes its cookies and reloads this tab, so no script is left running.
 */
export function saveMarketingChoice(c: MarketingChoice) {
  if (c === "granted" && gpcEnabled()) return;
  const wasLoaded = typeof window !== "undefined" && !!window.fbq;
  try {
    localStorage.setItem(MARKETING_CONSENT_KEY, c);
  } catch {}
  if (c === "granted") {
    loadPixel();
    announce();
    return;
  }
  revokeLoadedPixel();
  announce();
  if (wasLoaded) location.reload();
}

/** Forget the choice entirely (used by "Delete all my data"). */
export function forgetMarketingChoice() {
  try {
    localStorage.removeItem(MARKETING_CONSENT_KEY);
  } catch {}
  revokeLoadedPixel();
  announce();
}

/**
 * Keep this tab in line with a choice made in another tab: revoke on withdrawal or deletion, load on a new "Allow".
 * Returns an unsubscribe function.
 */
export function watchMarketingChoice(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== MARKETING_CONSENT_KEY && e.key !== null) return;
    if (effectiveChoice() === "granted") loadPixel();
    else revokeLoadedPixel();
    onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CONSENT_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CONSENT_EVENT, onChange);
  };
}

/** Ask the cookie banner to open in "change your choice" mode. */
export function openCookieSettings() {
  try {
    window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT));
  } catch {}
}

export function sanitizeProps(props?: Record<string, unknown>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!props) return out;
  for (const [k, v] of Object.entries(props)) {
    if (!SAFE_PROPS.has(k)) continue;
    if (typeof v === "string") out[k] = v.slice(0, 40);
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "boolean") out[k] = v;
  }
  return out;
}

/** Pages whose address carries trade details (a shared score link): the Pixel never starts on them. */
const NO_PIXEL_PATHS = /^\/share(\/|$)/;

/**
 * Inject the Pixel once. Refuses unless an ID is configured, the visitor chose "Allow" and GPC is off.
 * Automatic events and automatic page views on client-side navigation are switched off: only the page view at load
 * and the named events in track() are sent.
 */
export function loadPixel() {
  if (typeof window === "undefined" || window.fbq || !allowed()) return;
  try {
    if (NO_PIXEL_PATHS.test(location.pathname)) return;
  } catch {}
  const fbq = function (...a: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...a);
    else (fbq.queue as unknown[]).push(a);
  } as Fbq;
  fbq.queue = [];
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.disablePushState = true;
  window.fbq = window._fbq = fbq;
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);
  fbq("set", "autoConfig", false, PIXEL_ID);
  fbq("init", PIXEL_ID);
  fbq("track", "PageView");
}

/** Fire a marketing event. Safe to call anywhere; never throws. */
export function track(event: TrackEvent, props?: Record<string, unknown>) {
  try {
    if (!PIXEL_ID || typeof window === "undefined") return;
    if (!allowed()) return;
    loadPixel();
    const standard = event === "CompleteRegistration";
    window.fbq?.(standard ? "track" : "trackCustom", event, sanitizeProps(props));
  } catch {}
}

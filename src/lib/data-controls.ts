import { markDeleted, withWriteLock } from "@/store/sync";
import { MARKETING_CONSENT_KEY, clearMetaCookies, forgetMarketingChoice } from "@/lib/track";

/** Export and delete everything the app stores in this browser. Client only. */
const STORE_KEYS = ["sp-app", "sp-market"] as const;
/** Every key the app writes. The marketing-cookie choice is included, so "Delete all my data" asks again from scratch. */
export const ALL_KEYS = [...STORE_KEYS, ...STORE_KEYS.map((k) => `${k}:stamp`), "sp-theme", MARKETING_CONSENT_KEY] as const;

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function buildExport() {
  return {
    app: "Vantage",
    exportedAt: new Date().toISOString(),
    note: "Everything Vantage stores in this browser: your simulated account, trades, progress, profile, the simulated market state and your marketing-cookie choice (null if you never chose).",
    stores: { "sp-app": read("sp-app"), "sp-market": read("sp-market"), [MARKETING_CONSENT_KEY]: readRaw(MARKETING_CONSENT_KEY) },
  };
}

export function exportFilename(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `vantage-data-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.json`;
}

export function downloadExport() {
  const blob = new Blob([JSON.stringify(buildExport(), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = exportFilename();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Clears both persisted stores, the saved theme and the marketing-cookie choice (and the Pixel's cookies), then reloads to onboarding. */
export function deleteAllData() {
  const clear = () => {
    for (const k of ALL_KEYS) {
      try {
        localStorage.removeItem(k);
      } catch {}
    }
    clearMetaCookies();
  };
  // Under the cross-tab write lock, with a durable epoch written first: tabs that were open before this point can
  // never write the old account back (they reload instead).
  void withWriteLock(() => {
    markDeleted();
    forgetMarketingChoice(); // revokes a loaded Pixel in this tab before anything else can send
    clear();
    // The market clock may write once more before the page unloads; clear again on the way out.
    window.addEventListener("pagehide", clear);
    window.location.assign("/dashboard");
  });
}

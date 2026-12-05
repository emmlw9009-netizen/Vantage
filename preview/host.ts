/**
 * Host shims for running Vantage inside a Claude.ai Artifact (sandboxed iframe, possibly an opaque origin, unknown
 * path, no network except a few CDNs, no modal dialogs). Imported FIRST by preview/entry.tsx, before any app module
 * evaluates. Nothing here changes app logic: it only makes the browser APIs the app already uses behave.
 */

/* ---------------- process.env (Next inlines these at build time) ---------------- */
const g = globalThis as unknown as { process?: { env: Record<string, string | undefined> } };
if (!g.process) g.process = { env: { NODE_ENV: "production" } };

/* ---------------- Storage: real localStorage when allowed, else an in-memory Storage ---------------- */
class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  clear() {
    this.m.clear();
  }
  getItem(k: string) {
    return this.m.has(String(k)) ? (this.m.get(String(k)) as string) : null;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.m.delete(String(k));
  }
  setItem(k: string, v: string) {
    this.m.set(String(k), String(v));
  }
}

function usable(name: "localStorage" | "sessionStorage"): boolean {
  try {
    const s = window[name];
    const k = "__vantage_preview_probe__";
    s.setItem(k, "1");
    s.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export let storageMode: "native" | "memory" = "native";
for (const name of ["localStorage", "sessionStorage"] as const) {
  if (usable(name)) continue;
  if (name === "localStorage") storageMode = "memory";
  const mem = new MemoryStorage();
  try {
    Object.defineProperty(window, name, { configurable: true, enumerable: true, get: () => mem });
  } catch {
    /* cannot replace: the app's own try/catch around storage keeps it running in memory */
  }
}

/* ---------------- Web Locks: opaque origins reject every request, so use a single-page lock manager ---------------- */
type LockCb = (lock: { name: string; mode: string } | null) => unknown;
type LockOpts = { mode?: string; ifAvailable?: boolean; steal?: boolean; signal?: AbortSignal };

function memoryLocks() {
  const held = new Set<string>();
  const queues = new Map<string, Array<() => void>>();
  const release = (name: string) => {
    held.delete(name);
    const q = queues.get(name);
    const next = q?.shift();
    if (next) next();
  };
  return {
    request(name: string, a: LockOpts | LockCb, b?: LockCb): Promise<unknown> {
      const opts: LockOpts = typeof a === "function" ? {} : a ?? {};
      const cb = (typeof a === "function" ? a : b) as LockCb;
      return new Promise((resolve, reject) => {
        const abortErr = () => new DOMException("The request was aborted.", "AbortError");
        if (opts.signal?.aborted) return reject(abortErr());
        const run = () => {
          held.add(name);
          let out: unknown;
          try {
            out = cb({ name, mode: opts.mode ?? "exclusive" });
          } catch (e) {
            release(name);
            return reject(e);
          }
          Promise.resolve(out).then(
            (v) => {
              release(name);
              resolve(v);
            },
            (e) => {
              release(name);
              reject(e);
            },
          );
        };
        if (!held.has(name)) return run();
        if (opts.ifAvailable) {
          return Promise.resolve(cb(null)).then(resolve, reject);
        }
        const q = queues.get(name) ?? [];
        queues.set(name, q);
        q.push(run);
        opts.signal?.addEventListener("abort", () => {
          const i = q.indexOf(run);
          if (i >= 0) {
            q.splice(i, 1);
            reject(abortErr());
          }
        });
      });
    },
    query: () => Promise.resolve({ held: [...held].map((name) => ({ name, mode: "exclusive" })), pending: [] }),
  };
}

const opaque = (() => {
  try {
    return window.origin === "null";
  } catch {
    return true;
  }
})();
if (typeof navigator !== "undefined" && (opaque || storageMode === "memory" || !("locks" in navigator))) {
  try {
    Object.defineProperty(navigator, "locks", { configurable: true, value: memoryLocks() });
  } catch {}
}

/* ---------------- fetch: the API routes don't exist here, so answer as a server with no AI key would ---------------- */
const nativeFetch = typeof window.fetch === "function" ? window.fetch.bind(window) : undefined;
function apiPath(input: RequestInfo | URL): string | null {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (raw.startsWith("/api/")) return raw.split("?")[0];
  try {
    const u = new URL(raw, location.href);
    if (u.origin === location.origin && /\/api\//.test(u.pathname)) return u.pathname.slice(u.pathname.indexOf("/api/"));
  } catch {}
  return null;
}
window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const path = apiPath(input);
  if (path) {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const json = (body: unknown, status: number) =>
      Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "x-coach-mode": "offline" } }));
    // GET /api/coach is the mode probe: a server without an API key answers { mode: "offline" }.
    if (path === "/api/coach" && method === "GET") return json({ mode: "offline" }, 200);
    return json({ error: "The AI coach is offline in this preview.", mode: "offline" }, 503);
  }
  if (!nativeFetch) return Promise.reject(new TypeError("fetch is not available"));
  return nativeFetch(input, init);
};

/* ---------------- window.confirm: sandboxes without allow-modals return false instantly ---------------- */
// When the native dialog is blocked, show an in-page dialog instead; on OK, the original click is replayed once and the
// same confirm() call then returns true. A real dialog (a person takes > 25 ms to answer) is left alone.
let lastClick: HTMLElement | null = null;
let allowOnce = false;
document.addEventListener("click", (e) => (lastClick = e.target instanceof HTMLElement ? e.target : null), true);
const nativeConfirm = window.confirm?.bind(window);
window.confirm = (message?: string) => {
  if (allowOnce) {
    allowOnce = false;
    return true;
  }
  const t0 = performance.now();
  let r = false;
  try {
    r = nativeConfirm ? nativeConfirm(message) : false;
  } catch {}
  if (r || performance.now() - t0 > 25) return r;
  const target = lastClick;
  if (target) inPageConfirm(String(message ?? ""), () => {
    allowOnce = true;
    target.click();
    allowOnce = false;
  });
  return false;
};

function inPageConfirm(message: string, onOk: () => void) {
  const scrim = document.createElement("div");
  scrim.className = "fixed inset-0 z-[100] grid place-items-center bg-[var(--scrim)] p-4";
  const box = document.createElement("div");
  box.className = "float w-full max-w-[420px] p-5";
  box.setAttribute("role", "alertdialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Confirm");
  const p = document.createElement("p");
  p.className = "t-small";
  p.textContent = message;
  const row = document.createElement("div");
  row.className = "mt-4 flex justify-end gap-2";
  const cancel = document.createElement("button");
  cancel.className = "btn btn-secondary";
  cancel.textContent = "Cancel";
  const ok = document.createElement("button");
  ok.className = "btn btn-primary";
  ok.textContent = "OK";
  const close = () => scrim.remove();
  cancel.onclick = close;
  ok.onclick = () => {
    close();
    onOk();
  };
  row.append(cancel, ok);
  box.append(p, row);
  scrim.append(box);
  document.body.append(scrim);
  ok.focus();
}

/* ---------------- window.location.assign (build-time alias): root-absolute paths become hash routes ---------------- */
(globalThis as unknown as { __vpAssign: (u: string) => void }).__vpAssign = (url: string) => {
  const s = String(url);
  if (s.startsWith("/") && !s.startsWith("//")) {
    // a full page load in Next: change the route, then reload so in-memory state starts fresh too
    location.replace("#" + s);
    location.reload();
    return;
  }
  location.assign(s);
};

/* ---------------- root layout: <html lang>, the theme script and the <body> classes ---------------- */
document.documentElement.lang = "en";
try {
  const t = localStorage.getItem("sp-theme");
  if (t) document.documentElement.dataset.theme = t;
} catch {}
const addBody = () => document.body.classList.add("min-h-dvh", "antialiased");
if (document.body) addBody();
else document.addEventListener("DOMContentLoaded", addBody);

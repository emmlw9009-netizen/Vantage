#!/usr/bin/env node
/**
 * Hostile-host check for claude-preview/index.html (the single-file Claude Artifact build).
 *
 * Serves the file on a nested path (http://localhost:PORT/a/b/index.html) and runs the site in three modes:
 *   sandbox  - inside <iframe sandbox="allow-scripts allow-forms allow-popups"> (opaque origin: localStorage throws,
 *              Web Locks reject, no modal dialogs)
 *   wrapped  - top level, with the file's content re-wrapped in a fresh doctype/html/head/body skeleton, the way the
 *              Artifact service wraps a page
 *   wrapped-sandbox - both at once
 * In each mode, at 1280x800 and 390x844, it walks every page, onboards, places a market buy, asks the coach, and checks
 * for page errors, failed or off-host requests, applied styles, the Archivo font and the expected heading.
 *
 *   node scripts/preview-check.cjs            # PORT=3600 SHOTS=./claude-preview-shots MODES=sandbox,wrapped,wrapped-sandbox
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const FILE = path.join(ROOT, "claude-preview/index.html");
const PORT = Number(process.env.PORT || 3600);
const SHOTS = path.resolve(process.env.SHOTS || path.join(ROOT, "claude-preview-shots"));
const MODES = (process.env.MODES || "sandbox,wrapped,wrapped-sandbox").split(",");
const ORIGIN = `http://localhost:${PORT}`;
const PAPER = "rgb(237, 241, 234)"; // --paper, light theme (globals.css)

if (!fs.existsSync(FILE)) {
  console.error("Missing claude-preview/index.html. Run: node scripts/build-claude-preview.mjs");
  process.exit(2);
}
const raw = fs.readFileSync(FILE, "utf8");
const wrapped = `<!doctype html><html><head><meta charset=utf-8></head><body>${raw}</body></html>`;
const parent = (src) =>
  `<!doctype html><html><head><meta charset=utf-8><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;height:100%;background:#fff}iframe{border:0;width:100vw;height:100vh;display:block}</style></head>` +
  `<body><iframe id="art" title="artifact" sandbox="allow-scripts allow-forms allow-popups" src="${src}"></iframe></body></html>`;

const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  const send = (body, type = "text/html; charset=utf-8") => {
    res.writeHead(200, { "content-type": type, "cache-control": "no-store" });
    res.end(body);
  };
  if (url === "/a/b/index.html") return send(raw);
  if (url === "/w/a/b/index.html") return send(wrapped);
  if (url === "/host/sandbox.html") return send(parent("/a/b/index.html"));
  if (url === "/host/wrapped-sandbox.html") return send(parent("/w/a/b/index.html"));
  res.writeHead(404, { "content-type": "text/plain" });
  res.end("not found");
});

const MODE_URL = { sandbox: "/host/sandbox.html", wrapped: "/w/a/b/index.html", "wrapped-sandbox": "/host/wrapped-sandbox.html" };
const results = {};

/** One-visible-h1 expectations per route. */
const PAGES = [
  ["/", /Practice the market before it counts/],
  ["/markets", /^Markets$/],
  ["/learn", /^Course$/],
  ["/learn/what-is-a-stock", /stock/i],
  ["/lessons", /Learn the habits before you trade/],
  ["/lessons/what-is-a-stock", /stock/i],
  ["/community", /^Community$/],
  ["/journal", /^Journal$/],
  ["/debrief", /^Weekly debrief$/],
  ["/pricing", /^Pricing$/],
  ["/upgrade", /^Plans$/],
  ["/settings", /^Settings$/],
  ["/terms", /Terms of service/i],
  ["/privacy", /Privacy policy/i],
  ["/disclaimer", /disclaimer/i],
  ["/tools/position-size-calculator", /How many shares should you buy/],
  ["/tools/reward-risk-calculator", /Is the trade worth taking/],
];

async function run(browser, mode, vp) {
  const tag = `${mode}/${vp.name}`;
  const r = (results[tag] = { pass: 0, fail: [] });
  const check = (name, ok, detail = "") => {
    if (ok) r.pass++;
    else r.fail.push(`${name}${detail ? `: ${detail}` : ""}`);
    console.log(`${ok ? "  ok  " : "  FAIL"} [${tag}] ${name}${!ok && detail ? ` (${detail})` : ""}`);
  };

  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, colorScheme: "light", isMobile: vp.mobile, hasTouch: vp.mobile });
  // every frame collects its own uncaught errors (sandboxed frames included)
  await ctx.addInitScript(() => {
    window.__vpErrors = [];
    addEventListener("error", (e) => window.__vpErrors.push(String(e.message || e.error)));
    addEventListener("unhandledrejection", (e) => window.__vpErrors.push("unhandled rejection: " + String(e.reason && (e.reason.stack || e.reason))));
  });
  const page = await ctx.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console.error: ${m.text().slice(0, 200)}`);
  });
  page.on("requestfailed", (q) => problems.push(`request failed: ${q.url().slice(0, 120)} ${q.failure()?.errorText}`));
  page.on("request", (q) => {
    const u = q.url();
    if (!u.startsWith(ORIGIN) && !u.startsWith("data:") && !u.startsWith("blob:") && !u.startsWith("about:")) problems.push(`off-host request (blocked in Claude): ${u.slice(0, 120)}`);
    if (/\/api\//.test(u)) problems.push(`network request to the API (should be answered in-page): ${u}`);
  });
  page.on("response", (s) => {
    if (s.status() >= 400) problems.push(`HTTP ${s.status()}: ${s.url().slice(0, 120)}`);
  });

  await page.goto(ORIGIN + MODE_URL[mode]);
  const frame = mode.endsWith("sandbox") ? await (await page.waitForSelector("iframe#art")).contentFrame() : page.mainFrame();
  await frame.waitForSelector("#vantage-root *", { timeout: 15000 });

  const env = await frame.evaluate(() => {
    let ls = "ok";
    try {
      void window.localStorage.length;
    } catch {
      ls = "throws";
    }
    return { origin: window.origin, ls, href: location.href };
  });
  if (mode.endsWith("sandbox")) check("runs with an opaque origin (no allow-same-origin)", env.origin === "null", JSON.stringify(env));
  check("served from a nested path", /\/a\/b\/index\.html/.test(env.href), env.href);

  const go = async (route) => {
    await frame.evaluate((h) => (location.hash = h), "#" + route);
    await page.waitForTimeout(150);
  };
  const drain = async (where) => {
    const errs = await frame.evaluate(() => window.__vpErrors.splice(0)).catch(() => []);
    const all = [...problems.splice(0), ...errs];
    check(`${where}: no errors or failed requests`, all.length === 0, all.slice(0, 3).join(" | "));
  };
  const looks = async (route, h1re) => {
    const h1 = frame.locator("h1:visible").first();
    let text = "";
    try {
      await h1.waitFor({ timeout: 10000 });
      await frame.waitForFunction((src) => {
        const re = new RegExp(src.s, src.f);
        return [...document.querySelectorAll("h1")].some((h) => h.offsetParent && re.test(h.textContent.replace(/\s+/g, " ").trim()));
      }, { s: h1re.source, f: h1re.flags }, { timeout: 10000 });
      text = (await h1.innerText()).replace(/\s+/g, " ").trim();
    } catch {
      text = (await frame.locator("h1").allInnerTexts().catch(() => [])).join(" / ") || "(no h1)";
    }
    check(`${route}: heading "${text.slice(0, 50)}"`, h1re.test(text), `expected ${h1re}`);
    const st = await frame.evaluate(async () => {
      await document.fonts.ready;
      const h = document.querySelector("h1");
      const faces = [...document.fonts].filter((f) => f.family.replace(/["']/g, "") === "Archivo Variable");
      return {
        bg: getComputedStyle(document.body).backgroundColor,
        h1Font: h ? getComputedStyle(h).fontFamily : "",
        archivoLoaded: faces.some((f) => f.status === "loaded"),
        check: document.fonts.check('600 32px "Archivo Variable"'),
        hash: location.hash,
      };
    });
    check(`${route}: styles applied (body = paper token)`, st.bg === PAPER, st.bg);
    check(`${route}: Archivo font loaded`, st.archivoLoaded && st.check && /Archivo/.test(st.h1Font), JSON.stringify(st));
    await drain(route);
  };
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `${mode}-${vp.name}-${name}.png`) });

  // landing
  await looks("/", PAGES[0][1]);
  await page.waitForTimeout(2600); // the hero's GSAP timeline
  const heroShown = await frame.evaluate(() => !document.documentElement.dataset.hero && getComputedStyle(document.querySelector("[data-hero-line]")).visibility !== "hidden");
  check("/: hero animation finished and the headline is visible", heroShown);
  await shot("landing");

  // dashboard + onboarding
  await go("/dashboard");
  await frame.getByPlaceholder("Your first name").fill("Alex", { timeout: 15000 });
  await frame.getByLabel(/I.m 18 or older/).check();
  await frame.getByRole("button", { name: "Continue" }).click();
  await frame.getByText("A little").click();
  await frame.getByRole("button", { name: "Continue" }).click();
  await frame.getByRole("button", { name: "Start trading" }).click();
  await looks("/dashboard", /Alex's practice account/);
  const prof = await frame.evaluate(() => JSON.parse(localStorage.getItem("sp-app") || "null")?.state?.profile);
  check("onboarding saved the profile with consent", !!prof?.onboarded && prof.name === "Alex" && !!prof.consent?.version, JSON.stringify(prof)?.slice(0, 120));
  check("simulated-results disclaimer is shown in the app", await frame.getByText(/Simulated prices and news\. Educational only, not investment advice\./).locator("visible=true").first().isVisible());
  await shot("dashboard");

  // markets/NVDA: a small market buy
  await go("/markets/NVDA");
  await looks("/markets/NVDA", /NVDA|NVIDIA/);
  await frame.getByRole("button", { name: "−5%" }).click();
  await frame.getByRole("button", { name: "+16%" }).click();
  await frame.getByRole("button", { name: "1% of account" }).click();
  await frame.locator("#thesis").fill("AI data-center demand keeps rising; I am wrong if it breaks below the stop.");
  check("pre-flight check shows 5 of 5", await frame.getByText("5 of 5 complete").isVisible());
  const buy = frame.getByRole("button", { name: /^Buy \d+ NVDA$/ });
  const qty = Number((await buy.innerText()).match(/\d+/)[0]);
  await buy.click();
  const filled = await frame
    .waitForFunction((q) => JSON.parse(localStorage.getItem("sp-app") || "null")?.state?.positions?.NVDA?.qty === q, qty, { timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  check(`market buy of ${qty} NVDA filled`, filled);
  await page.waitForTimeout(1500);
  await shot("nvda");
  await drain("/markets/NVDA after the buy");
  await go("/dashboard");
  const posRow = frame.locator('section[aria-labelledby="pos-h"] a', { hasText: "NVDA" }).first();
  const inPositions = await posRow.waitFor({ timeout: 8000 }).then(() => true).catch(() => false);
  check("NVDA shows in Positions on the dashboard", inPositions);
  if (vp.name === "phone") await shot("dashboard-after-buy");

  // the coach answers from the offline playbook, sending nothing
  await go("/coach");
  await looks("/coach", /^Nova$/);
  const offlineLine = frame.getByText(/Offline playbook\. Answers come from built-in rules/);
  check("coach shows the offline playbook mode", await offlineLine.waitFor({ timeout: 8000 }).then(() => true).catch(() => false));
  await frame.getByRole("button", { name: /How do I figure out/ }).click();
  const replied = await frame
    .waitForFunction(() => {
      const c = JSON.parse(localStorage.getItem("sp-app") || "null")?.state?.chat ?? [];
      return c.length >= 2 && c[c.length - 1].role === "assistant" && c[c.length - 1].content.length > 40;
    }, null, { timeout: 20000 })
    .then(() => true)
    .catch(() => false);
  check("coach replies offline to a starter question", replied);
  await drain("/coach after a reply");
  await shot("coach");

  for (const [route, re] of PAGES.slice(1)) {
    await go(route);
    await looks(route, re);
    if (["/pricing", "/terms", "/tools/position-size-calculator", "/learn"].includes(route)) await shot(route.split("/").pop());
  }

  // in-page anchors on a legal page stay on the route
  await go("/terms");
  const toc = frame.locator('main a[href^="#"]:not([href^="#/"])').first();
  if (await toc.count()) {
    await toc.click();
    await page.waitForTimeout(200);
    const h = await frame.evaluate(() => location.hash);
    check("legal table-of-contents anchor keeps the route", h === "#/terms", h);
  }
  // links navigate via the hash router: click "Open the app" on a public page
  await go("/pricing");
  const nav = frame.getByRole("link", { name: /Open the app/ }).first();
  if (await nav.isVisible().catch(() => false)) {
    await nav.click();
    await frame.waitForFunction(() => location.hash === "#/dashboard", null, { timeout: 5000 }).catch(() => {});
    check("a next/link click routes to #/dashboard", (await frame.evaluate(() => location.hash)) === "#/dashboard");
  }
  // an unknown route shows the 404 page, not a crash
  await go("/no-such-page");
  check("unknown route shows the 404 page", await frame.getByRole("heading", { name: "This page could not be found." }).isVisible());
  // Settings > Delete all my data: clears storage and reloads to onboarding on #/dashboard (location.assign shim)
  await go("/settings");
  await frame.getByRole("button", { name: "Delete all my data" }).first().click();
  await frame.locator("#delete-confirm").fill("DELETE");
  await frame.getByRole("dialog").getByRole("button", { name: /Delete/ }).last().click();
  const restarted = await frame.getByPlaceholder("Your first name").waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
  const after = await frame.evaluate(() => ({ hash: location.hash, app: localStorage.getItem("sp-app") })).catch((e) => ({ hash: String(e) }));
  check("deleting all data reloads to onboarding on #/dashboard", restarted && after.hash === "#/dashboard" && !JSON.parse(after.app || "null")?.state?.profile?.onboarded, JSON.stringify(after).slice(0, 120));
  await drain("final");
  await ctx.close();
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  await new Promise((res) => server.listen(PORT, res));
  const browser = await chromium.launch();
  const vps = [
    { name: "desktop", width: 1280, height: 800, mobile: false },
    { name: "phone", width: 390, height: 844, mobile: true },
  ];
  try {
    for (const mode of MODES) for (const vp of vps) {
      try {
        await run(browser, mode, vp);
      } catch (e) {
        const tag = `${mode}/${vp.name}`;
        (results[tag] ??= { pass: 0, fail: [] }).fail.push(`aborted: ${e.message.split("\n")[0]}`);
        console.log(`  FAIL [${tag}] aborted: ${e.message.split("\n").slice(0, 3).join(" ")}`);
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(`\nfile: ${(fs.statSync(FILE).size / 1024 / 1024).toFixed(2)} MB, screenshots: ${SHOTS}`);
  let failed = 0;
  for (const [tag, r] of Object.entries(results)) {
    failed += r.fail.length;
    console.log(`${r.fail.length ? "FAIL" : "PASS"}  ${tag}: ${r.pass} passed, ${r.fail.length} failed`);
  }
  process.exit(failed ? 1 : 0);
})();

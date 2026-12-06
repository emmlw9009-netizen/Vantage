#!/usr/bin/env node
/**
 * Builds claude-preview/index.html: the whole Vantage site and app as ONE self-contained file that runs inside a
 * Claude.ai Artifact (sandboxed iframe, unknown path, no network). Same React components, CSS, fonts and src/lib +
 * src/store logic; only next/* and a few host APIs are shimmed (see preview/).
 *
 *   npm run preview:claude        # build, then: node scripts/preview-check.cjs
 *
 * Steps: 1) Tailwind v4 compiles src/app/globals.css exactly as the Next build does (same PostCSS plugin);
 * 2) the @fontsource CSS the root layout imports is added with every font file inlined as a data: URI;
 * 3) esbuild bundles preview/entry.tsx (next/link and next/navigation aliased to preview/shims);
 * 4) everything is inlined into one HTML file.
 */
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "claude-preview");
const OUT = path.join(OUT_DIR, "index.html");
const ESBUILD = "esbuild@0.24.0";
const require = createRequire(path.join(ROOT, "package.json"));
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

process.chdir(ROOT);
process.env.NODE_ENV = "production";
fs.mkdirSync(OUT_DIR, { recursive: true });
// Tailwind scans the project for class names: never let a previous build's output feed into this one.
fs.rmSync(OUT, { force: true });

/* 1) Tailwind */
const postcss = require("postcss");
const tailwind = require("@tailwindcss/postcss");
const globalsPath = path.join(ROOT, "src/app/globals.css");
const tw = await postcss([tailwind({ base: ROOT, optimize: { minify: true } })]).process(fs.readFileSync(globalsPath, "utf8"), { from: globalsPath });

/* 2) Fonts: the same @fontsource files src/app/layout.tsx imports, in the same order */
const FONT_CSS = ["@fontsource-variable/archivo/wdth.css", "@fontsource-variable/literata/opsz.css", "@fontsource-variable/literata/opsz-italic.css"];
let fontBytes = 0;
const fontCss = FONT_CSS.map((spec) => {
  const file = require.resolve(spec);
  return fs.readFileSync(file, "utf8").replace(/url\((['"]?)([^'")]+)\1\)/g, (all, _q, rel) => {
    if (rel.startsWith("data:")) return all;
    const buf = fs.readFileSync(path.resolve(path.dirname(file), rel));
    fontBytes += buf.length;
    const mime = rel.endsWith(".woff2") ? "font/woff2" : rel.endsWith(".woff") ? "font/woff" : "application/octet-stream";
    return `url(data:${mime};base64,${buf.toString("base64")})`;
  });
}).join("\n");
const css = fontCss + "\n" + tw.css;
if (/url\((?!['"]?data:)(?!['"]?#)/.test(css)) {
  const bad = css.match(/url\((?!['"]?data:)[^)]*\)/g);
  throw new Error(`CSS still references external files: ${bad.slice(0, 5).join(", ")}`);
}

/* 3) JS */
const js = execFileSync(
  "npx",
  [
    "--yes",
    ESBUILD,
    "preview/entry.tsx",
    "--bundle",
    "--format=iife",
    "--platform=browser",
    "--target=es2020",
    "--minify",
    "--jsx=automatic",
    "--legal-comments=none",
    "--log-level=error",
    "--loader:.css=empty",
    '--define:process.env.NODE_ENV="production"',
    "--define:window.location.assign=__vpAssign",
    "--alias:next/link=./preview/shims/next-link.tsx",
    "--alias:next/navigation=./preview/shims/next-navigation.ts",
  ],
  { cwd: ROOT, maxBuffer: 256 * 1024 * 1024, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
);
// keep the inline <script> from being closed or commented out early
const safeJs = js.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");

/* 4) HTML */
const favicon = fs.readFileSync(path.join(ROOT, "public/brand/favicon.svg"));
// the root layout's title, read from src/lib/brand.ts (the router sets each page's own title at runtime)
const brandSrc = fs.readFileSync(path.join(ROOT, "src/lib/brand.ts"), "utf8");
const [, bName = "Vantage", bTag = ""] = /name:\s*"([^"]+)",\s*tagline:\s*"([^"]+)"/.exec(brandSrc) ?? [];
const title = bTag ? `${bName}: ${bTag}` : bName;
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="Practice investing in a simulated market with $100,000 in practice money. Nova, an AI coach, checks every trade. Educational only, not investment advice.">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#131c17">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#edf1ea">
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${favicon.toString("base64")}">
<style>${css}</style>
</head>
<body class="min-h-dvh antialiased">
<div id="vantage-root" style="display:contents"></div>
<script>${safeJs}</script>
</body>
</html>
`;
fs.writeFileSync(OUT, html);
const size = fs.statSync(OUT).size;
console.log(`claude-preview/index.html  ${(size / 1024 / 1024).toFixed(2)} MB  (js ${kb(js.length)}, css ${kb(tw.css.length)}, fonts ${kb(fontBytes)} raw)`);
if (size >= 16 * 1024 * 1024) throw new Error("Artifact limit is 16 MB");

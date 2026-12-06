// T0: Nova, the icon set and the topo generator (docs/plans/2026-12-06-game-mode.md, T0).
// Loaded by scripts/verify.cjs (plan §2.3). No routes: T4b's trail check covers rendering.
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "../..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const ART = ["src/components/game/nova.tsx", "src/components/game/icons.tsx", "src/components/game/topo.tsx", "src/components/game/medallion.tsx", "src/lib/topo.ts"];

module.exports = {
  async run(ctx) {
    const { section, check, loadTs } = ctx;

    await section("T0: topoPaths() is pure, deterministic and draws closed rings", async () => {
      const { topoPaths } = loadTs("src/lib/topo.ts");
      const a = topoPaths("risk", 390, 800);
      const b = topoPaths("risk", 390, 800);
      check("topoPaths('risk', 390, 800) returns the same strings on every call", Array.isArray(a) && a.length > 0 && JSON.stringify(a) === JSON.stringify(b), `${a.length} paths`);
      const c = topoPaths("foundations", 390, 800);
      check("a different seed gives a different map", JSON.stringify(a) !== JSON.stringify(c));
      const seeds = ["risk", "foundations", "charts", "fundamentals", "psychology", "strategy", "medal-streak-7", ""];
      const all = seeds.flatMap((s) => [topoPaths(s, 390, 800), topoPaths(s, 1200, 76), topoPaths(s, 72, 72)]);
      const bad = all.flat().filter((d) => typeof d !== "string" || !/^M[-\d.]+ [-\d.]+/.test(d) || !d.endsWith("Z") || /NaN|Infinity|undefined/.test(d));
      check("every path string starts with M and is closed with Z (no NaN)", bad.length === 0, bad[0]?.slice(0, 60));
      const counts = all.map((p) => p.length);
      check("each map has 6 to 14 rings by default", counts.every((n) => n >= 6 && n <= 14), counts.join(","));
      check("options are respected: { peaks: 1, rings: 6 } gives exactly 6 rings", topoPaths("x", 200, 200, { peaks: 1, rings: 6 }).length === 6);
      const src = read("src/lib/topo.ts").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      check("topo.ts has no imports, Math.random or Date (pure, server and client agree)", !/^\s*import\s/m.test(src) && !/Math\.random|Date\.|new Date/.test(src));
    });

    await section("T0: Nova and the icons are inline SVG coloured by tokens", async () => {
      for (const rel of ART) {
        const src = read(rel);
        const hex = src.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
        check(`${rel}: no hex colour literals`, hex.length === 0, hex.join(" "));
        check(`${rel}: no external URLs or <img>`, !/https?:\/\//.test(src) && !/<img\b/.test(src));
      }
      const nova = read("src/components/game/nova.tsx");
      const moods = ["idle", "wave", "point", "cheer", "think", "concern", "rest"];
      check("Nova defines all 7 moods", moods.every((m) => new RegExp(`\\b${m}: \\{`).test(nova)));
      check("Nova uses the coat, horn and scarf tokens", ["--nova-coat", "--nova-horn", "--cobalt", "--cobalt-lip"].every((t) => nova.includes(t)));
      check("Nova is aria-hidden unless titled, and role=img with a label when titled", /role=\{title \? "img" : undefined\}/.test(nova) && /aria-hidden=\{title \? undefined : true\}/.test(nova));
      check("Nova's blink is off under reduced motion", /useReducedMotion\(\)/.test(nova));
      const icons = read("src/components/game/icons.tsx");
      const names = ["IconLearn", "IconTrade", "IconCoach", "IconLeagues", "IconProfile", "IconCairn", "IconHeart", "IconGoal", "IconXp", "IconTent", "IconBook", "IconCandle", "IconChat", "IconCrate", "IconFlag", "IconCompass", "IconTick", "IconLock"];
      const missing = names.filter((n) => !new RegExp(`export function ${n}\\(`).test(icons));
      check("icons.tsx exports every tab, stat and node icon the plan names", missing.length === 0, missing.join(", "));
      check("icons draw in currentColor on a 24 grid with a 2.25 stroke", /viewBox="0 0 24 24"/.test(icons) && /strokeWidth=\{2\.25\}/.test(icons) && /stroke="currentColor"/.test(icons));
      const medal = read("src/components/game/medallion.tsx");
      const ids = ["first-steps", "unit-1", "all-units", "perfect-5", "perfect-25", "streak-7", "streak-30", "streak-100", "goal-7", "comeback", "first-trade", "stops-5", "two-to-one", "full-check", "thesis-5", "diversified", "asked-nova", "promoted"];
      const noArt = ids.filter((id) => !medal.includes(`"${id}":`) && !medal.includes(`${id}:`));
      check("every achievement has medallion art", noArt.length === 0, noArt.join(", "));
    });
  },
};

// T3a: exercise content checks (Units 1-2, plus course-wide rules for any unit that has content).
// Pure data checks through ctx.loadTs; no browser needed.
const KINDS = ["teach", "choice", "true-false", "chart-spot", "order", "number", "mini-trade", "match"];
const MONEY_UNITS = ["usd", "shares", "pct", "ratio"];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const BANNED = /\b(you should buy|guaranteed|will (go up|rise|double))\b/i;
const wc = (s) => s.trim().split(/\s+/).length;

module.exports = {
  async run(ctx) {
    await ctx.section("T3a: exercise content", async () => {
      const { check, loadTs } = ctx;
      const { NODE_CONTENT } = loadTs("src/lib/exercises/index.ts");
      const { PATH_TABLE } = loadTs("src/lib/game/path-table.ts");
      const { COURSE } = loadTs("src/lib/course.ts");
      const T3A_UNITS = ["foundations", "risk"];
      const nodes = Object.values(NODE_CONTENT);

      // Coverage
      const lessonIds = Object.entries(PATH_TABLE).flatMap(([unit, defs]) => defs.filter((d) => d.kind === "lesson").map((d) => ({ unit, d })));
      const missingT3a = lessonIds.filter((x) => T3A_UNITS.includes(x.unit) && !NODE_CONTENT[x.d.id]).map((x) => x.d.id);
      check("every Unit 1-2 lesson node has content", missingT3a.length === 0, missingT3a.join(","));
      const withContent = new Set(Object.keys(NODE_CONTENT).map((id) => id.split("-")[0]));
      const missingAny = lessonIds.filter((x) => withContent.has(x.unit) && !NODE_CONTENT[x.d.id]).map((x) => x.d.id);
      check("any unit that has content covers all its lesson nodes", missingAny.length === 0, missingAny.join(","));
      const lessonSet = new Set(lessonIds.map((x) => x.d.id));
      const extra = Object.keys(NODE_CONTENT).filter((id) => !lessonSet.has(id));
      check("no content for non-lesson node ids", extra.length === 0, extra.join(","));
      const slugMismatch = nodes.filter((n) => { const d = lessonIds.find((x) => x.d.id === n.nodeId); return !d || d.d.lesson !== n.lessonSlug; }).map((n) => n.nodeId);
      check("each node's lessonSlug matches PATH_TABLE", slugMismatch.length === 0, slugMismatch.join(","));
      check("Unit 1 has 6 and Unit 2 has 7 lesson nodes of content", ["foundations", "risk"].map((u) => nodes.filter((n) => n.nodeId.startsWith(u + "-")).length).join() === "6,7");

      // Screens
      const bad = [];
      const ids = new Set();
      const kindCount = Object.fromEntries(KINDS.map((k) => [k, 0]));
      const unitKinds = {};
      for (const n of nodes) {
        const s = n.screens;
        const teach = s.filter((x) => x.kind === "teach").length;
        const graded = s.length - teach;
        if (s.length < 6 || s.length > 10) bad.push(`${n.nodeId}: ${s.length} screens`);
        if (teach < 1 || teach > 3) bad.push(`${n.nodeId}: ${teach} teach`);
        if (graded < 5) bad.push(`${n.nodeId}: ${graded} graded`);
        const idRe = new RegExp(`^${n.nodeId}\\.\\d+$`);
        s.forEach((x, i) => {
          kindCount[x.kind] = (kindCount[x.kind] || 0) + 1;
          (unitKinds[n.nodeId.split("-")[0]] ||= new Set()).add(x.kind);
          if (!KINDS.includes(x.kind)) bad.push(`${x.id}: unknown kind`);
          if (!idRe.test(x.id)) bad.push(`${x.id}: id pattern`);
          if (x.id !== `${n.nodeId}.${i + 1}`) bad.push(`${x.id}: not in order`);
          if (ids.has(x.id)) bad.push(`${x.id}: duplicate id`);
          ids.add(x.id);
          if (!x.prompt || x.prompt.length > 90) bad.push(`${x.id}: prompt length`);
          if (x.kind === "teach") {
            const w = wc(x.body || "");
            if (w < 40 || w > 70) bad.push(`${x.id}: teach ${w} words`);
          } else if (!x.why || x.why.length > 140) bad.push(`${x.id}: why length ${x.why && x.why.length}`);
        });
      }
      check("each node has 6-10 screens, 1-3 teach, >= 5 graded, ordered ids, no duplicates, text lengths", bad.length === 0, bad.join("; "));
      check("every unit uses at least 4 different kinds", Object.entries(unitKinds).every(([, k]) => k.size >= 4));

      // Answer keys
      const keys = [];
      for (const n of nodes) for (const x of n.screens) {
        if (x.kind === "choice") {
          if (!(x.options.length >= 2 && x.options.length <= 4)) keys.push(`${x.id}: options`);
          if (!Number.isInteger(x.answer) || x.answer < 0 || x.answer >= x.options.length) keys.push(`${x.id}: answer index`);
          if (new Set(x.options).size !== x.options.length) keys.push(`${x.id}: duplicate options`);
        } else if (x.kind === "true-false") {
          if (typeof x.answer !== "boolean" || !x.statement) keys.push(`${x.id}: true-false`);
        } else if (x.kind === "match") {
          if (!(x.pairs.length >= 4 && x.pairs.length <= 5)) keys.push(`${x.id}: pair count`);
          if (new Set(x.pairs.map((p) => p[0])).size !== x.pairs.length) keys.push(`${x.id}: duplicate terms`);
          if (new Set(x.pairs.map((p) => p[1])).size !== x.pairs.length) keys.push(`${x.id}: duplicate meanings`);
        } else if (x.kind === "order") {
          if (!(x.items.length >= 3 && x.items.length <= 5) || new Set(x.items).size !== x.items.length) keys.push(`${x.id}: order items`);
        } else if (x.kind === "chart-spot") {
          if (!(x.regions.length >= 2 && x.regions.length <= 4)) keys.push(`${x.id}: regions`);
          if (!x.regions.some((r) => r.id === x.answer)) keys.push(`${x.id}: answer not a region`);
          if (new Set(x.regions.map((r) => r.id)).size !== x.regions.length) keys.push(`${x.id}: duplicate region ids`);
          if (x.regions.some((r) => !r.label)) keys.push(`${x.id}: region label`);
        } else if (x.kind === "number") {
          if (!MONEY_UNITS.includes(x.unit) && x.formula.type !== "fixed") keys.push(`${x.id}: unit`);
          if (MONEY_UNITS.includes(x.unit) && x.formula.type === "fixed") keys.push(`${x.id}: money uses fixed`);
          if (!(x.tolerance >= 0) || !x.given.length) keys.push(`${x.id}: number fields`);
        } else if (x.kind === "mini-trade") {
          if (!(x.entry > 0 && x.shares > 0 && x.account > 0)) keys.push(`${x.id}: entry/shares/account`);
          if (!x.goal || (x.goal.maxRiskPct == null && x.goal.minRewardRisk == null)) keys.push(`${x.id}: goal`);
        }
        if (x.chart || x.visual?.chart) {
          const c = x.chart || x.visual.chart;
          if (c.series.length < 20 || c.series.length > 60) keys.push(`${x.id}: chart length ${c.series.length}`);
        }
      }
      check("answer keys, option counts, regions, formulas and goals are valid", keys.length === 0, keys.join("; "));

      // Money formulas produce what the lesson says (T3a values, checked by hand-written math)
      const num = (id) => nodes.flatMap((n) => n.screens).find((s) => s.id === id)?.formula;
      const f = (id, expect) => { const x = num(id); return x && expect(x); };
      check("T3a money formulas are as designed", !!(
        f("risk-1.6", (x) => x.account * x.riskPct / 100 === 200) &&
        f("risk-2.3", (x) => x.account * x.riskPct / 100 === 1000) &&
        f("risk-2.4", (x) => Math.floor(x.account * x.riskPct / 100 / (x.entry - x.stop)) === 100) &&
        f("risk-7.2", (x) => (x.target - x.entry) / (x.entry - x.stop) === 2) &&
        f("risk-8.3", (x) => (x.target - x.entry) / (x.entry - x.stop) === 2) &&
        f("risk-8.5", (x) => Math.abs(100 / (1 + x.rewardRisk) - 20) < 0.01)
      ));

      // Quiz questions verbatim in the lesson's last node
      const miss = [];
      for (const mod of COURSE) for (const l of mod.lessons) {
        const defs = (PATH_TABLE[mod.id] || []).filter((d) => d.kind === "lesson" && d.lesson === l.slug);
        if (!defs.length || !NODE_CONTENT[defs[defs.length - 1].id]) continue;
        const last = NODE_CONTENT[defs[defs.length - 1].id];
        for (const q of l.quiz) {
          const hit = last.screens.find((s) => s.kind === "choice" && s.prompt === q.q && s.why === q.why && s.answer === q.answer && JSON.stringify(s.options) === JSON.stringify(q.options));
          if (!hit) miss.push(`${l.slug}: ${q.q}`);
        }
      }
      check("existing quiz questions appear verbatim in each lesson's last node", miss.length === 0, miss.join("; "));

      // Tone and legal
      const text = nodes.flatMap((n) => n.screens).flatMap((s) => [s.prompt, s.body, s.why, s.statement, ...(s.options || []), ...(s.items || []), ...(s.pairs || []).flat(), ...(s.visual?.rows || []).flatMap((r) => [r.label, r.value])].filter(Boolean));
      check("no emoji", !text.some((t) => EMOJI.test(t)));
      check("no exclamation marks", !text.some((t) => t.includes("!")));
      check("no hype or implied-return phrases", !text.some((t) => BANNED.test(t)), text.filter((t) => BANNED.test(t)).join("|"));
      check("charts use EXMPL or a simulator ticker", nodes.flatMap((n) => n.screens).every((s) => { const c = s.chart || s.visual?.chart; return !c || /^[A-Z]{1,5}$/.test(c.symbol || ""); }));

      // Kinds across the course (course-wide minimum of 6 is enforced after T3b merges)
      console.log("  T3a kind counts:", JSON.stringify(kindCount));
      const grade = (() => { try { return loadTs("src/lib/game/grade.ts"); } catch { return null; } })();
      if (!grade) console.log("  note: grade.ts not merged yet, skipping the grader agreement check");
    });
  },
};

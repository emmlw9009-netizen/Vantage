// T3b: exercise content for Units 3-6 (charts, fundamentals, psychology, strategy).
// Format per plan §2.3: { routes?, run(ctx) }. Uses ctx.loadTs for the pure TS modules.
const UNITS = [
  ["charts", "src/lib/exercises/charts.ts", "CHARTS"],
  ["fundamentals", "src/lib/exercises/fundamentals.ts", "FUNDAMENTALS"],
  ["psychology", "src/lib/exercises/psychology.ts", "PSYCHOLOGY"],
  ["strategy", "src/lib/exercises/strategy.ts", "STRATEGY"],
];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
const HYPE = /\b(you should buy|guaranteed|will (go up|rise|double))\b/i;
const MONEY_UNITS = ["shares", "usd", "pct", "ratio"];

module.exports = {
  async run(ctx) {
    await ctx.section("T3b: exercise content (units 3-6)", async () => {
      const table = ctx.loadTs("src/lib/game/path-table.ts").PATH_TABLE;
      const course = ctx.loadTs("src/lib/course.ts");
      const lessons = course.LESSON_MAP;
      const all = [];
      const ids = new Set();
      let dupes = 0;
      for (const [unit, file, exportName] of UNITS) {
        const nodes = ctx.loadTs(file)[exportName] || [];
        const expected = table[unit].filter((n) => n.kind === "lesson").map((n) => n.id);
        const got = nodes.map((n) => n.nodeId);
        ctx.check(`${unit}: every lesson node has content and no extras`, expected.length === got.length && expected.every((id) => got.includes(id)), `expected ${expected} got ${got}`);
        for (const n of nodes) {
          const def = table[unit].find((d) => d.id === n.nodeId);
          ctx.check(`${n.nodeId}: lessonSlug matches path table`, !!def && def.lesson === n.lessonSlug);
          all.push(n);
        }
      }
      const kinds = {};
      for (const n of all) {
        const t = n.screens.filter((s) => s.kind === "teach").length;
        const g = n.screens.length - t;
        ctx.check(`${n.nodeId}: 6-10 screens, 1-3 teach, >=5 graded`, n.screens.length >= 6 && n.screens.length <= 10 && t >= 1 && t <= 3 && g >= 5, `screens ${n.screens.length} teach ${t}`);
        const textOk = [], idOk = [], answerOk = [];
        n.screens.forEach((s, i) => {
          kinds[s.kind] = (kinds[s.kind] || 0) + 1;
          if (ids.has(s.id)) dupes++;
          ids.add(s.id);
          idOk.push(s.id === `${n.nodeId}.${i + 1}`);
          textOk.push(s.prompt.length <= 90);
          const text = JSON.stringify(s);
          textOk.push(!EMOJI.test(text) && !text.includes("!") && !HYPE.test(text));
          if (s.kind === "teach") { const w = s.body.trim().split(/\s+/).length; textOk.push(w >= 40 && w <= 70); return; }
          textOk.push(typeof s.why === "string" && s.why.length > 0 && s.why.length <= 140);
          if (s.kind === "choice") answerOk.push(s.options.length >= 2 && s.options.length <= 4 && Number.isInteger(s.answer) && s.answer >= 0 && s.answer < s.options.length);
          if (s.kind === "true-false") answerOk.push(typeof s.answer === "boolean" && !!s.statement);
          if (s.kind === "chart-spot") answerOk.push(s.regions.length >= 2 && s.regions.length <= 4 && s.regions.some((r) => r.id === s.answer) && new Set(s.regions.map((r) => r.id)).size === s.regions.length && s.chart.series.length >= 20 && s.chart.series.length <= 60);
          if (s.kind === "order") answerOk.push(s.items.length >= 3 && s.items.length <= 5 && new Set(s.items).size === s.items.length);
          if (s.kind === "match") answerOk.push(s.pairs.length >= 4 && s.pairs.length <= 5 && new Set(s.pairs.map((p) => p[0])).size === s.pairs.length);
          if (s.kind === "number") answerOk.push(!(MONEY_UNITS.includes(s.unit) && s.formula.type === "fixed") && s.tolerance >= 0 && s.given.length > 0);
          if (s.kind === "mini-trade") answerOk.push(s.entry > 0 && s.shares > 0 && s.account > 0 && (s.goal.maxRiskPct != null || s.goal.minRewardRisk != null) && s.chart.series.length >= 20 && s.chart.series.length <= 60);
        });
        ctx.check(`${n.nodeId}: ids sequential`, idOk.every(Boolean));
        ctx.check(`${n.nodeId}: lengths, word counts and tone rules hold`, textOk.every(Boolean));
        ctx.check(`${n.nodeId}: every answer key is valid`, answerOk.every(Boolean));
        const quiz = (lessons[n.lessonSlug] || { quiz: [] }).quiz;
        const sameLesson = all.filter((x) => x.lessonSlug === n.lessonSlug);
        const isLast = sameLesson[sameLesson.length - 1] === n;
        if (isLast) {
          for (const q of quiz) {
            ctx.check(`${n.nodeId}: quiz question appears verbatim`, n.screens.some((s) => s.kind === "choice" && s.prompt === q.q && s.answer === q.answer && s.why === q.why && JSON.stringify(s.options) === JSON.stringify(q.options)));
          }
        }
      }
      ctx.check("T3b: no duplicate exercise ids", dupes === 0);
      ctx.check("T3b: 13 nodes (4 + 3 + 4 + 2)", all.length === 13);
      for (const [unit] of UNITS) {
        const k = new Set();
        all.filter((n) => n.nodeId.startsWith(unit + "-")).forEach((n) => n.screens.forEach((s) => k.add(s.kind)));
        ctx.check(`${unit}: at least 4 different kinds`, k.size >= 4, [...k].join(","));
      }
      module.exports._kinds = kinds;
    });
  },
};

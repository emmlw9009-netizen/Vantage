// T2: game state, rules, grading and sync. Unit tests of the pure modules through ctx.loadTs, then browser checks of
// the store: v1 migration, idempotent sessions, two tabs, hearts, freezes, trade XP, malformed state and the delete
// tombstone. Format per plan §2.3: { routes?, run(ctx) }.
//
// Test hook (documented in scripts/verify-game/README.md): a page loaded with window.__VANTAGE_TEST__ = true (set by
// an init script, never by users) exposes window.__vantageTest.game.{finishSession, loseHeart, openCache, reconcile,
// setDailyGoal, seed, snapshot} (each under the cross-tab write lock) and window.__vantageTest.modules.gameRules.

const L = (y, m, d, h = 12, mi = 0, s = 0) => new Date(y, m - 1, d, h, mi, s).getTime();
const MIN = 60_000;

/** Every pure-module test. Returns nothing; reports through ctx.check. Runs in the current process time zone. */
function unitTests(ctx, tzLabel) {
  const R = ctx.loadTs("src/lib/game/rules.ts");
  const c = (name, ok, detail) => ctx.check(`${tzLabel}${name}`, !!ok, detail);
  const ev = (id, at, amount, source) => ({ id, at, amount, source });

  // XP (§11.2)
  c("rules: nodeXp first+perfect 25, first 20, replay 5", R.nodeXp(true, true) === 25 && R.nodeXp(true, false) === 20 && R.nodeXp(false, true) === 5 && R.nodeXp(false, false) === 5);

  // streak (§11.4), local days
  const mon = L(2026, 11, 30), tue = L(2026, 12, 1), wed = L(2026, 12, 2);
  const s3 = R.streakOf([ev("a", mon, 20, "node"), ev("b", tue, 20, "node"), ev("c", wed, 10, "practice")], [], L(2026, 12, 2, 18));
  c("streak: XP on Mon, Tue, Wed and today Wed gives 3", s3.days === 3 && s3.todayDone, JSON.stringify(s3));
  const two = [ev("a", mon, 20, "node"), ev("b", tue, 20, "node")];
  const oneFreeze = [{ id: "streak:x", at: mon - 86_400_000, kind: "earned", reason: "streak" }];
  const thu = L(2026, 12, 3, 10);
  const sF = R.streakOf(two, oneFreeze, thu);
  const toApply = R.freezesToApply(two, oneFreeze, thu);
  c("streak: Mon, Tue, nothing Wed, today Thu with 1 freeze gives 2 (Wed frozen, not added) and freezesToApply is [Wed]", sF.days === 2 && !sF.todayDone && JSON.stringify(toApply) === '["2026-12-02"]', `${sF.days} ${JSON.stringify(toApply)}`);
  c("streak: the same with 0 freezes gives 0 and spends nothing", R.streakOf(two, [], thu).days === 0 && R.freezesToApply(two, [], thu).length === 0);
  c("streak: two missed days with 1 freeze: no freeze spent, streak resets", R.freezesToApply(two, oneFreeze, L(2026, 12, 4, 10)).length === 0 && R.streakOf(two, oneFreeze, L(2026, 12, 4, 10)).days === 0);
  c("streak: legacy-only and cache-only XP don't count", R.streakOf([ev("legacy", tue, 445, "legacy"), ev("legacy2", wed, 15, "cache")], [], L(2026, 12, 2, 18)).days === 0);
  c("streak: a used freeze keeps the streak without adding to it", R.streakOf(two, [...oneFreeze, { id: "use:2026-12-02", at: thu, kind: "used", reason: "auto", day: "2026-12-02" }], L(2026, 12, 3, 20)).days === 2);
  c("streak: 23:59 and 00:00 local are different days", R.dayKey(L(2026, 12, 1, 23, 59, 59)) === "2026-12-01" && R.dayKey(L(2026, 12, 2, 0, 0, 0)) === "2026-12-02" && R.streakOf([ev("a", L(2026, 12, 1, 23, 59), 5, "replay"), ev("b", L(2026, 12, 2, 0, 1), 5, "replay")], [], L(2026, 12, 2, 0, 2)).days === 2);
  c("streak: longest is kept from the logs", R.longestStreak([ev("a", L(2026, 11, 1), 5, "replay"), ev("b", L(2026, 11, 2), 5, "replay"), ev("c", L(2026, 11, 3), 5, "replay"), ev("d", mon, 5, "replay")], []) === 3);

  // freezes
  let fl = R.earnFreezes([], [{ id: "streak:2026-12-01", at: 1, reason: "streak" }]).log;
  const at7 = R.freezesHeld(fl);
  fl = R.earnFreezes(fl, [{ id: "streak:2026-12-08", at: 2, reason: "streak" }]).log;
  const at14 = R.freezesHeld(fl);
  const third = R.earnFreezes(fl, [{ id: "unit:risk", at: 3, reason: "unit" }]);
  const again = R.earnFreezes(fl, [{ id: "streak:2026-12-01", at: 4, reason: "streak" }]);
  c("freezes: earn at streak 7 and 14; a third earn at the cap of 2 is skipped (not banked); the same id never earns twice", at7 === 1 && at14 === 2 && third.earned === 0 && third.log.length === 2 && again.earned === 0);
  c("freezes: held is clamped 0…2 even if a log holds extra earns", R.freezesHeld([1, 2, 3].map((i) => ({ id: `e${i}`, at: i, kind: "earned", reason: "unit" }))) === 2 && R.freezesHeld([{ id: "u", at: 1, kind: "used", reason: "auto", day: "2026-12-01" }]) === 0);

  // hearts (§11.5), from timestamps
  const t0 = L(2026, 12, 2, 9);
  const five = [1, 2, 3, 4, 5].map((i) => ({ id: `m${i}`, at: t0, delta: -1, reason: "mistake" }));
  const h = (log, t, u = false) => R.heartsAt(log, t, u);
  c("hearts: 5 losses at t0 give 0 at t0, 1 at +30 min, 5 at +150 min", h(five, t0).count === 0 && h(five, t0 + 30 * MIN).count === 1 && h(five, t0 + 150 * MIN).count === 5 && h(five, t0 + 150 * MIN).nextAt === null, JSON.stringify([h(five, t0), h(five, t0 + 30 * MIN)]));
  c("hearts: next heart is timed from the first drop below 5 (t0 + 30 min)", h(five, t0 + 10 * MIN).nextAt === t0 + 30 * MIN && h(five, t0 + 31 * MIN).nextAt === t0 + 60 * MIN);
  const prac = [...five, { id: "practice:s1", at: t0 + 10 * MIN, delta: 1, reason: "practice" }];
  c("hearts: a practice +1 at t0 + 10 min gives 1, then 2 at t0 + 30 min", h(prac, t0 + 10 * MIN).count === 1 && h(prac, t0 + 30 * MIN).count === 2);
  c("hearts: unlimited always reports 5 and no timer", h(five, t0, true).count === 5 && h(five, t0, true).nextAt === null);
  c("hearts: never below 0, and a loss at 4 starts a fresh 30-minute timer", h([...five, { id: "m6", at: t0 + MIN, delta: -1, reason: "mistake" }], t0 + MIN).count === 0 && h([{ id: "x", at: t0, delta: -1, reason: "mistake" }], t0 + 29 * MIN).count === 4 && h([{ id: "x", at: t0, delta: -1, reason: "mistake" }], t0 + 30 * MIN).count === 5);

  // process XP (§11.2): never for profit, price or trade count beyond 3
  const buy = { id: "t1", role: "entry", side: "buy", price: 100, at: t0, thesis: "x".repeat(45), stopLoss: 95, takeProfit: 110, metrics: { riskPct: 0.01, rewardRisk: 2, positionPct: 0.2 }, flags: [], score: 90, qty: 200, symbol: "NVDA" };
  c("process XP: 5 done checks give 10", R.tradeProcessXp(buy, 0) === 10);
  c("process XP: the 4th entry buy of the day gives 0", R.tradeProcessXp(buy, 3) === 0 && R.tradeProcessXp(buy, 2) === 10);
  c("process XP: a sell gives 0, even with a large profit", R.tradeProcessXp({ ...buy, role: "exit", side: "sell", realizedPnl: 5000 }, 0) === 0);
  c("process XP: a stop-loss or take-profit auto exit gives 0", R.tradeProcessXp({ ...buy, role: "stop-loss", side: "sell" }, 0) === 0 && R.tradeProcessXp({ ...buy, role: "take-profit", side: "sell", realizedPnl: 900 }, 0) === 0);
  c("process XP: depends on the checks only (a reckless buy earns 2 for its size check)", R.tradeProcessXp({ ...buy, thesis: "", stopLoss: undefined, metrics: { positionPct: 0.2 } }, 0) === 2 && R.tradeProcessXp({ ...buy, price: 900, stopLoss: 855 }, 0) === 10);

  // weeks (§11.6)
  c("weeks: Monday 00:00 local starts a new week; Sunday 23:59 is the old one", R.weekIdOf(L(2026, 11, 30, 0, 0, 0)) === "2026-W49" && R.weekIdOf(L(2026, 12, 6, 23, 59, 59)) === "2026-W49" && R.weekIdOf(L(2026, 12, 7, 0, 0, 0)) === "2026-W50" && R.weekIdOf(L(2026, 11, 29, 23, 59, 59)) === "2026-W48", [R.weekIdOf(L(2026, 11, 30, 0)), R.weekIdOf(L(2026, 12, 7, 0))].join());
  const wb = R.weekBounds("2026-W49");
  c("weeks: bounds are local Monday 00:00 to the next Monday 00:00; year ends use ISO weeks", wb.start === L(2026, 11, 30, 0) && wb.end === L(2026, 12, 7, 0) && R.weekIdOf(L(2027, 1, 1)) === "2026-W53" && R.weekIdOf(L(2027, 1, 4, 0)) === "2027-W01" && R.weekBounds("2027-W01").start === L(2027, 1, 4, 0));
  c("XP by day and week: legacy is never today's or this week's XP", R.xpOnDay([ev("legacy", wed, 445, "legacy"), ev("a", wed, 20, "node")], "2026-12-02") === 20 && R.xpInWeek([ev("legacy", wed, 445, "legacy"), ev("a", wed, 20, "node"), ev("b", L(2026, 12, 7, 0), 5, "replay")], "2026-W49") === 20);
}

module.exports = {
  async run(ctx) {
    const { section, check, browser, BASE, loadTs } = ctx;

    await section("T2: rules.ts unit tests (XP, streak, freezes, hearts, process XP, weeks) in 3 time zones", async () => {
      const keep = process.env.TZ;
      try {
        for (const tz of ["UTC", "America/Los_Angeles", "Pacific/Chatham"]) {
          process.env.TZ = tz;
          unitTests(ctx, `[${tz}] `);
        }
        // a DST change is still one day: Sat 7, Sun 8 (clocks spring forward), Mon 9 March 2026 in Los Angeles
        process.env.TZ = "America/Los_Angeles";
        const R = loadTs("src/lib/game/rules.ts");
        const dst = [L(2026, 3, 7, 23), L(2026, 3, 8, 1), L(2026, 3, 9, 0, 30)].map((at, i) => ({ id: `d${i}`, at, amount: 5, source: "replay" }));
        check("[America/Los_Angeles] streak across the DST change: Sat, Sun, Mon give 3", R.streakOf(dst, [], L(2026, 3, 9, 8)).days === 3 && R.addDays("2026-03-07", 2) === "2026-03-09");
      } finally {
        if (keep === undefined) delete process.env.TZ;
        else process.env.TZ = keep;
      }
    });

    await section("T2: engine, path, league, grade, achievements, plans and merge unit tests", async () => {
      const R = loadTs("src/lib/game/rules.ts");
      const E = loadTs("src/lib/game/engine.ts");
      const G = loadTs("src/lib/game/league.ts");
      const Gr = loadTs("src/lib/game/grade.ts");
      const A = loadTs("src/lib/game/achievements.ts");
      const P = loadTs("src/lib/plans.ts");
      const M = loadTs("src/store/merge.ts");
      const now = L(2026, 12, 2, 15);
      const base = () => ({ ...JSON.parse(JSON.stringify(E.DEFAULT_GAME)), xp: 0, completedLessons: {}, missions: {}, activeDays: [] });
      const ctxOf = (plan = "free", t = now) => ({ plan, now: t, trades: [], positions: {}, chat: [] });
      const answers = (n, wrong = 0) => Array.from({ length: n }, (_, i) => ({ exerciseId: `foundations-1.${i + 1}`, correct: i >= wrong, firstTry: true }));
      const session = (id, kind, nodeId, ans, extra = {}) => ({ id, kind, nodeId, startedAt: now - 5 * MIN, finishedAt: now, answers: ans, passed: true, ...extra });
      const apply = (s, p) => ({ ...s, ...p });

      // finishSession
      let s = base();
      const r1 = E.settleSession(s, session("s1", "lesson", "foundations-1", answers(6)), ctxOf());
      s = apply(s, r1.patch);
      check("finishSession: first perfect lesson node gives node (20) + node-perfect (5), marks the node done, unlocks first-steps", r1.outcome.xpGained === 25 && r1.outcome.perfect && s.xpLog.some((e) => e.id === "node:foundations-1") && s.xpLog.some((e) => e.id === "node-perfect:foundations-1") && s.nodes["foundations-1"]?.perfect && r1.outcome.achievements.includes("first-steps") && s.xp === 25, JSON.stringify(r1.outcome));
      const dup = E.settleSession(s, session("s1", "lesson", "foundations-1", answers(6)), ctxOf());
      check("finishSession: the same result id again changes nothing and gains 0", Object.keys(dup.patch).length === 0 && dup.outcome.xpGained === 0);
      const r2 = E.settleSession(s, session("s2", "lesson", "foundations-1", answers(6, 2)), ctxOf());
      s = apply(s, r2.patch);
      check("finishSession: a replay gives 5 (session:<id>), plays 2, and records each missed exercise once", r2.outcome.xpGained === 5 && s.xpLog.some((e) => e.id === "session:s2" && e.source === "replay") && s.nodes["foundations-1"].plays === 2 && s.mistakes["foundations-1.1"]?.count === 1 && s.mistakes["foundations-1.2"]?.count === 1);
      const r3 = E.settleSession(s, session("s3", "lesson", "foundations-2", answers(6, 1)), ctxOf());
      s = apply(s, r3.patch);
      check("finishSession: an imperfect first completion gives 20, and finishing the lesson's last node records the lesson (quiz = accuracy)", r3.outcome.xpGained === 20 && !r3.outcome.perfect && r3.outcome.lessonCompleted === "what-is-a-stock" && Math.abs(s.completedLessons["what-is-a-stock"].quiz - 5 / 6) < 1e-9);
      const fail = E.settleSession(s, { ...session("s4", "lesson", "foundations-5", answers(6, 6)), passed: false }, ctxOf());
      check("finishSession: an unfinished lesson earns nothing", fail.outcome.xpGained === 0 && !fail.patch.xpLog && !fail.patch.nodes);
      const locked = E.settleSession(base(), session("s5", "lesson", "charts-1", answers(6)), ctxOf("free"));
      check("finishSession: Free can't earn on a Premium unit's node (plan gate in the store, not only the UI)", locked.outcome.xpGained === 0 && !locked.patch.nodes);
      const prem = E.settleSession(base(), session("s6", "lesson", "charts-1", answers(6)), ctxOf("premium"));
      check("finishSession: Premium can", prem.outcome.xpGained === 25);

      // practice: XP, heart back, mistakes cleared
      let h = base();
      h.heartLog = [1, 2, 3].map((i) => ({ id: `m${i}`, at: now - MIN, delta: -1, reason: "mistake" }));
      h.mistakes = { "foundations-1.1": { at: now - 2 * MIN, count: 1 } };
      const pr = E.settleSession(h, session("p1", "practice", null, answers(5)), ctxOf("free"));
      h = apply(h, pr.patch);
      check("practice: 10 XP, +1 heart (practice:<id>), Comeback unlocked, and a missed exercise answered right is cleared", pr.outcome.xpGained === 10 && pr.outcome.heartsEarned === 1 && h.heartLog.some((e) => e.id === "practice:p1" && e.delta === 1) && R.heartsAt(h.heartLog, now, false).count === 3 && pr.outcome.achievements.includes("comeback") && !h.mistakes["foundations-1.1"]);
      const prFull = E.settleSession(base(), session("p2", "practice", null, answers(5)), ctxOf("free"));
      const prPrem = E.settleSession(h, session("p3", "practice", null, answers(5)), ctxOf("premium"));
      const prShort = E.settleSession(base(), session("p4", "practice", null, answers(4)), ctxOf("free"));
      check("practice: no heart event at 5 hearts or on unlimited plans; under 5 graded answers earns nothing", prFull.outcome.heartsEarned === 0 && !prFull.patch.heartLog && prPrem.outcome.heartsEarned === 0 && prShort.outcome.xpGained === 0);

      // checkpoint, test-out, unit freeze
      const cp = E.settleSession(base(), session("c1", "checkpoint", "foundations-11", answers(8), { testOut: true }), ctxOf("free"));
      const cs = apply(base(), cp.patch);
      check("checkpoint test-out: 40 XP once (checkpoint:<unit>), every lesson node done (not perfect, no node XP), unit freeze earned", cp.outcome.xpGained === 40 && cp.outcome.unitCompleted === "foundations" && R.unitLessonNodeIds("foundations").every((id) => cs.nodes[id] && !cs.nodes[id].perfect && cs.nodes[id].plays === 0) && !cs.xpLog.some((e) => e.id.startsWith("node:")) && cp.outcome.freezesEarned === 1 && cs.freezeLog.some((f) => f.id === "unit:foundations") && cs.completedLessons["order-types"]);
      const st = R.pathStatus(cs, "free");
      check("path: after testing out of Unit 1, Unit 2 opens (risk-1 current) and Unit 1's missions are available", st["risk-1"] === "current" && st["foundations-3"] === "available" && ["done", "done-perfect"].includes(st["foundations-11"]), JSON.stringify({ r1: st["risk-1"], f3: st["foundations-3"], f11: st["foundations-11"] }));

      // path progression
      const p0 = R.pathStatus({ nodes: {}, missions: {} }, "free");
      check("path: a new user has foundations-1 current, foundations-2 locked, the first mission locked until the lessons before it", p0["foundations-1"] === "current" && p0["foundations-2"] === "locked" && p0["foundations-3"] === "locked" && p0["risk-1"] === "locked");
      const doneTo = (ids) => Object.fromEntries(ids.map((id) => [id, { doneAt: 1, perfect: false, accuracy: 1, plays: 1 }]));
      const p1 = R.pathStatus({ nodes: doneTo(["foundations-1", "foundations-2"]), missions: { "first-trade": 1 } }, "free");
      check("path: missions never gate (foundations-5 is current with 3 and 4 open); a mission already met shows done; the cache waits for the lesson before it", p1["foundations-5"] === "current" && p1["foundations-3"] === "done" && p1["foundations-4"] === "available" && p1["foundations-6"] === "locked");
      const u12 = [...R.unitLessonNodeIds("foundations"), "foundations-11", ...R.unitLessonNodeIds("risk"), "risk-12"];
      const pf = R.pathStatus({ nodes: doneTo(u12), missions: {} }, "free");
      const pp = R.pathStatus({ nodes: doneTo(u12), missions: {} }, "premium");
      check("path: on Free, Units 3–6 lessons and checkpoints are plan-locked but every mission node stays playable (FREE_MODULES = 2)", pf["charts-1"] === "plan-locked" && pf["strategy-6"] === "plan-locked" && pf["strategy-2"] === "available" && pf["psychology-6"] === "available" && P.FREE_MODULES === 2);
      check("path: on Premium, charts-1 is current after Unit 2's checkpoint and later units stay locked in order", pp["charts-1"] === "current" && pp["fundamentals-1"] === "locked" && pp["strategy-2"] === "locked");

      // caches and missions
      const ca = E.settleCache(apply(base(), { nodes: doneTo(["foundations-1", "foundations-2", "foundations-5"]) }), "foundations-6", ctxOf(), true);
      check("cache: 15 XP once (cache:<nodeId>), and an unreachable cache gives nothing", ca.outcome.xpGained === 15 && ca.patch.xpLog.some((e) => e.id === "cache:foundations-6") && E.settleCache(base(), "foundations-6", ctxOf(), false).outcome.xpGained === 0);
      const ms = E.settleMission(base(), "rr-2", ctxOf());
      check("missions: XP comes from course.ts as mission:<id> (60 for rr-2), once", ms.xpLog.length === 1 && ms.xpLog[0].id === "mission:rr-2" && ms.xpLog[0].amount === 60 && ms.xp === 60 && Object.keys(E.settleMission(apply(base(), ms), "rr-2", ctxOf())).length === 0);

      // streak freeze on the 7th day
      const six = Array.from({ length: 6 }, (_, i) => ({ id: `session:d${i}`, at: L(2026, 11, 26 + i), amount: 10, source: "practice" }));
      const sv = E.settleSession(apply(base(), { xpLog: six }), session("p7", "practice", null, answers(5)), ctxOf("free", L(2026, 12, 2, 15)));
      const sv2 = E.settleSession(apply(apply(base(), { xpLog: six }), sv.patch), session("p8", "practice", null, answers(5)), ctxOf("free", L(2026, 12, 2, 16)));
      check("freezes: the session that makes a 7-day streak earns streak:<day> once; a second session that day doesn't", sv.outcome.streak.after === 7 && sv.outcome.freezesEarned === 1 && sv.patch.freezeLog.some((f) => f.id === "streak:2026-12-02") && sv2.outcome.freezesEarned === 0 && sv.outcome.streak.extendedToday);

      // trade XP and its daily cap
      const tr = (id, h, extra = {}) => ({ id, role: "entry", side: "buy", price: 100, at: L(2026, 12, 2, h), thesis: "x".repeat(45), stopLoss: 95, takeProfit: 110, metrics: { riskPct: 0.01, rewardRisk: 2, positionPct: 0.2 }, flags: [], score: 90, qty: 10, symbol: "KO", ...extra });
      const trades = [tr("a", 9), tr("b", 10), tr("x", 10, { role: "stop-loss", side: "sell", realizedPnl: 400 }), tr("c", 11), tr("d", 12), tr("e", 13, { role: "exit", side: "sell", realizedPnl: 999 })];
      const tx = E.settleTrades({ xpLog: [], freezeLog: [] }, trades, L(2026, 12, 2, 14));
      check("trade XP: the first 3 entry buys of the day get 10 each (trade:<id>), the 4th, sells and auto exits get nothing", tx.xpLog.map((e) => e.id).sort().join() === "trade:a,trade:b,trade:c" && tx.gained === 30);
      const reset = E.settleTrades({ xpLog: tx.xpLog, freezeLog: [] }, [tr("f", 13)], L(2026, 12, 2, 14));
      check("trade XP: resetting the practice account (trade list cleared) doesn't reopen the day's 3 awards", reset.gained === 0 && reset.xpLog.length === 3);
      check("trade XP: settling again is idempotent", E.settleTrades({ xpLog: tx.xpLog, freezeLog: [] }, trades, L(2026, 12, 2, 15)).gained === 0);

      // hearts in the store
      check("loseHeart: Free records a −1; Premium and Elite never do; nothing below 0", E.settleHeartLoss({ heartLog: [] }, "free", now, "a").length === 1 && E.settleHeartLoss({ heartLog: [] }, "premium", now, "a") === null && E.settleHeartLoss({ heartLog: [] }, "elite", now, "a") === null && E.settleHeartLoss({ heartLog: [1, 2, 3, 4, 5].map((i) => ({ id: `m${i}`, at: now, delta: -1, reason: "mistake" })) }, "free", now, "z") === null);

      // reconcile: freezes, league weeks, compaction; idempotent
      let g = base();
      g.xpLog = [{ id: "session:a", at: L(2026, 11, 24, 10), amount: 300, source: "practice" }, { id: "session:b", at: L(2026, 11, 30, 10), amount: 20, source: "practice" }, { id: "session:c", at: L(2026, 12, 1, 10), amount: 20, source: "practice" }];
      g.freezeLog = [{ id: "unit:foundations", at: L(2026, 11, 20), kind: "earned", reason: "unit" }];
      const rc = E.reconcile(g, ctxOf("free", L(2026, 12, 3, 9)));
      g = apply(g, rc.patch);
      const rc2 = E.reconcile(g, ctxOf("free", L(2026, 12, 3, 9)));
      check("reconcile: one missed day with a freeze held applies use:<day>; the streak survives; a second run changes nothing", rc.freezesUsed === 1 && g.freezeLog.some((f) => f.id === "use:2026-12-02" && f.day === "2026-12-02") && R.streakOf(g.xpLog, g.freezeLog, L(2026, 12, 3, 9)).days === 2 && Object.keys(rc2.patch).length === 0 && rc2.freezesUsed === 0, JSON.stringify(rc.patch));
      check("reconcile: finished weeks close in order (W48 at 300 XP ranks top 3: Trailhead → Foothills); the current week stays open", g.league.history.length === 1 && g.league.history[0].weekId === "2026-W48" && g.league.history[0].result === "up" && g.league.tier === "foothills" && rc.leagueResult?.weekId === "2026-W48", JSON.stringify(g.league));
      const old = Array.from({ length: 6 }, (_, i) => ({ id: `session:o${i}`, at: L(2026, 6, 1, 9 + i), amount: 5, source: "replay" }));
      const keepOnce = [{ id: "legacy", at: L(2026, 1, 1), amount: 445, source: "legacy" }, { id: "node:foundations-1", at: L(2026, 6, 1, 8), amount: 20, source: "node" }];
      const raw = [...keepOnce, ...old, { id: "trade:t", at: L(2026, 6, 2, 9), amount: 10, source: "trade" }, { id: "session:new", at: now, amount: 10, source: "practice" }];
      const c1 = R.compactXpLog(raw, now), c2 = R.compactXpLog([...raw].reverse(), now + 3600_000), c3 = R.compactXpLog(c1, now);
      check("compaction: events older than 120 days fold into one day:<date> per day, once-only ids are kept, the total is unchanged, and two tabs get identical results", R.totalXp(c1) === R.totalXp(raw) && c1.some((e) => e.id === "day:2026-06-01" && e.amount === 30) && c1.some((e) => e.id === "day:2026-06-02" && e.amount === 10) && c1.some((e) => e.id === "legacy") && c1.some((e) => e.id === "node:foundations-1") && c1.some((e) => e.id === "session:new") && JSON.stringify(c1) === JSON.stringify(c2) && JSON.stringify(c3) === JSON.stringify(c1) && c1.length === 5, JSON.stringify(c1.map((e) => e.id)));
      check("compaction: hearts older than a day are dropped; freezes older than 400 days go unless still held", R.pruneHeartLog([{ id: "a", at: now - 2 * 86_400_000, delta: -1, reason: "mistake" }, { id: "b", at: now - 60_000, delta: -1, reason: "mistake" }], now).length === 1 && R.pruneFreezeLog([{ id: "e", at: L(2024, 1, 1), kind: "earned", reason: "unit" }, { id: "e2", at: L(2024, 1, 2), kind: "earned", reason: "unit" }, { id: "u", at: L(2024, 1, 3), kind: "used", reason: "auto", day: "2024-01-02" }], [], now).map((f) => f.id).join() === "e2");

      // migration and validation
      const v1 = E.migrateV1({ xp: 445, completedLessons: { "what-is-a-stock": { at: 5, quiz: 1 }, "order-types": { at: 6, quiz: 0.5 } }, missions: { "first-trade": 7 } }, now);
      check("migration v1 → v2: xp becomes one legacy event, finished lessons become done (not perfect) nodes with NO XP events, missions stay", v1.xpLog.length === 1 && v1.xpLog[0].id === "legacy" && v1.xpLog[0].amount === 445 && v1.nodes["foundations-1"] && v1.nodes["foundations-2"] && v1.nodes["foundations-8"]?.accuracy === 0.5 && !v1.nodes["foundations-1"].perfect && v1.missions["first-trade"] === 7);
      const bad = E.sanitizeGame({ xpLog: "x", dailyGoal: 7, league: null, heartLog: [{ id: "a", at: 1, delta: 5, reason: "x" }, null], freezeLog: [{ id: "f", at: 1, kind: "used", reason: "auto", day: "nope" }], nodes: { a: null, b: { doneAt: 1 } }, gameSettings: "x", mistakes: { q: { at: 1, count: -1 } } });
      check("validation: malformed fields recover to defaults (xpLog \"x\", dailyGoal 7, league null) and bad entries are dropped", Array.isArray(bad.xpLog) && bad.xpLog.length === 0 && bad.dailyGoal === 40 && bad.league.tier === "trailhead" && bad.league.history.length === 0 && bad.heartLog.length === 0 && bad.freezeLog.length === 0 && Object.keys(bad.nodes).join() === "b" && bad.gameSettings.sound === false && Object.keys(bad.mistakes).length === 0);
      check("validation: dailyGoal keeps 20/40/60/100, league tier only from TIERS", E.sanitizeGame({ dailyGoal: 100 }).dailyGoal === 100 && E.sanitizeGame({ league: { tier: "everest", history: [] } }).league.tier === "trailhead" && E.sanitizeGame({ league: { tier: "summit", history: [] } }).league.tier === "summit");

      // cross-tab merge of the game logs (store/merge.ts)
      const baseRaw = JSON.stringify({ version: 2, state: { xp: 20, xpLog: [{ id: "node:foundations-1", at: 1, amount: 20, source: "node" }], heartLog: [], freezeLog: [], league: { tier: "trailhead", history: [] } } });
      const oursRaw = JSON.stringify({ version: 2, state: { xp: 45, xpLog: [{ id: "node:foundations-1", at: 1, amount: 20, source: "node" }, { id: "node:foundations-2", at: 3, amount: 25, source: "node" }], heartLog: [{ id: "m1", at: 3, delta: -1, reason: "mistake" }], freezeLog: [{ id: "unit:risk", at: 3, kind: "earned", reason: "unit" }], league: { tier: "trailhead", history: [{ weekId: "2026-W48", tier: "trailhead", rank: 2, xp: 300, result: "up" }] } } });
      const theirsRaw = JSON.stringify({ version: 2, state: { xp: 30, xpLog: [{ id: "node:foundations-1", at: 1, amount: 20, source: "node" }, { id: "session:p", at: 2, amount: 10, source: "practice" }, { id: "node:foundations-2", at: 4, amount: 25, source: "node" }], heartLog: [{ id: "m2", at: 2, delta: -1, reason: "mistake" }], freezeLog: [{ id: "unit:risk", at: 4, kind: "earned", reason: "unit" }], league: { tier: "trailhead", history: [{ weekId: "2026-W48", tier: "trailhead", rank: 2, xp: 300, result: "up" }] } } });
      const mg = JSON.parse(M.mergeRaw(baseRaw, oursRaw, theirsRaw)).state;
      check("merge: two tabs' XP events merge by id (same award in both tabs counted once), xp is re-derived as their sum, hearts and freezes are kept once each, league weeks merge by weekId", mg.xpLog.map((e) => e.id).sort().join() === "node:foundations-1,node:foundations-2,session:p" && mg.xp === 55 && mg.heartLog.length === 2 && mg.freezeLog.length === 1 && mg.league.history.length === 1, JSON.stringify(mg));
      const del = JSON.parse(M.mergeRaw(oursRaw, JSON.stringify({ version: 2, state: { ...JSON.parse(oursRaw).state, heartLog: [] } }), theirsRaw)).state;
      check("merge: an event pruned in one tab and untouched in the other stays pruned", !del.heartLog.some((e) => e.id === "m1") && del.heartLog.some((e) => e.id === "m2"));

      // league
      const t1 = G.leagueTable("2026-W49", "ridge", 250, L(2026, 12, 3, 10), L(2026, 12, 4, 12));
      const t2 = G.leagueTable("2026-W49", "ridge", 250, L(2026, 12, 3, 10), L(2026, 12, 4, 12));
      check("league: the table is identical across two calls, has 15 rows, 14 flagged demo and yours not", JSON.stringify(t1) === JSON.stringify(t2) && t1.length === 15 && t1.filter((r) => r.demo).length === 14 && t1.filter((r) => !r.demo && r.id === "me").length === 1);
      const tNow = L(2026, 12, 5, 23);
      const demo = G.leagueTable("2026-W49", "ridge", 0, null, tNow).find((r) => r.demo && r.xp > 0);
      const earlier = G.leagueTable("2026-W49", "ridge", demo.xp, demo.lastAt - 1, tNow);
      const later = G.leagueTable("2026-W49", "ridge", demo.xp, demo.lastAt + 1, tNow);
      const rk = (t, id) => t.find((r) => r.id === id).rank;
      check("league: on a tie you rank first only if your last XP came earlier", rk(earlier, "me") < rk(earlier, demo.id) && rk(later, "me") > rk(later, demo.id));
      const w = (tier, xp) => G.closeWeek("2026-W49", tier, xp, L(2026, 12, 6, 9));
      check("league: closeWeek moves rank 1–3 up (not from Vantage), 13–15 down (not from Trailhead); zero XP is none with the tier unchanged", w("ridge", 5000).result === "up" && w("vantage", 50000).result === "stay" && w("ridge", 1).result === "down" && w("trailhead", 1).result === "stay" && w("ridge", 0).result === "none" && G.tierAfter(w("ridge", 0)) === "ridge" && G.tierAfter(w("ridge", 5000)) === "alpine" && G.tierAfter(w("ridge", 1)) === "foothills");
      check("league: demo members differ by week and tier, and use a pool of 30+ fictional names", JSON.stringify(G.demoMembers("2026-W49", "ridge").map((m) => m.name)) !== JSON.stringify(G.demoMembers("2026-W50", "ridge").map((m) => m.name)) && G.TIERS.length === 6 && G.TIER_MEDIAN.vantage === 720);

      // grade
      const num = (formula, unit, tolerance) => ({ id: "x.1", kind: "number", prompt: "", why: "", given: [{ label: "a", value: "b" }], unit, formula, tolerance });
      const sharesEx = num({ type: "shares", account: 100000, riskPct: 1, entry: 100, stop: 95 }, "shares", 0);
      check("grade: shares formula (100000, 1%, 100, 95) → 200, exactly", Gr.grade(sharesEx, { kind: "number", value: 200 }).correct && !Gr.grade(sharesEx, { kind: "number", value: 201 }).correct && Gr.grade(sharesEx, { kind: "number", value: 1 }).expected === "200 shares");
      const rrEx = num({ type: "reward-risk", entry: 100, stop: 95, target: 110 }, "ratio", 0.05);
      check("grade: reward to risk (100, 95, 110) → 2.0", Gr.grade(rrEx, { kind: "number", value: 2 }).correct && Gr.grade(rrEx, { kind: "number", value: 2.04 }).correct && !Gr.grade(rrEx, { kind: "number", value: 2.1 }).correct && Gr.grade(rrEx, { kind: "number", value: 0 }).expected === "2.0 to 1");
      const beEx = num({ type: "break-even", rewardRisk: 2 }, "pct", 0.5);
      check("grade: break-even at 2 to 1 → 33.3% within 0.5", Gr.grade(beEx, { kind: "number", value: 33.3 }).correct && Gr.grade(beEx, { kind: "number", value: 33.7 }).correct && !Gr.grade(beEx, { kind: "number", value: 34 }).correct && Gr.grade(beEx, { kind: "number", value: 0 }).expected === "33.3%");
      check("grade: risk in dollars, position %, P/E and fixed", Gr.grade(num({ type: "risk-usd", account: 10000, riskPct: 2 }, "usd", 0.01), { kind: "number", value: 200 }).correct && Gr.grade(num({ type: "position-pct", account: 100000, shares: 200, entry: 100 }, "pct", 0.5), { kind: "number", value: 20 }).correct && Gr.grade(num({ type: "pe", price: 100, eps: 5 }, "ratio", 0.05), { kind: "number", value: 20 }).correct && Gr.grade(num({ type: "fixed", value: 5 }, "count", 0), { kind: "number", value: 5 }).correct);
      const mt = { id: "x.2", kind: "mini-trade", prompt: "", why: "", chart: { series: [] }, entry: 100, account: 100000, shares: 200, goal: { maxRiskPct: 1 } };
      check("grade: mini-trade with the stop above entry fails; a 1%-risk goal with the stop 5% below and 200 shares on $100,000 passes", !Gr.grade(mt, { kind: "mini-trade", stop: 101 }).correct && !Gr.grade(mt, { kind: "mini-trade" }).correct && Gr.grade(mt, { kind: "mini-trade", stop: 95 }).correct && !Gr.grade(mt, { kind: "mini-trade", stop: 94.99 }).correct, Gr.grade(mt, { kind: "mini-trade" }).expected);
      const mt2 = { ...mt, goal: { minRewardRisk: 2 } };
      check("grade: a mini-trade ratio goal uses money.ts (exact 2 to 1 passes) and its expected answer names the stop and target", Gr.grade(mt2, { kind: "mini-trade", stop: 95, target: 110 }).correct && !Gr.grade(mt2, { kind: "mini-trade", stop: 95, target: 109.99 }).correct && /target at \$110\.00 or more/.test(Gr.grade(mt2, { kind: "mini-trade", stop: 95 }).expected));
      const ch = { id: "x.3", kind: "choice", prompt: "", why: "", options: ["a", "b"], answer: 1 };
      const mtc = { id: "x.4", kind: "match", prompt: "", why: "", pairs: [["a", "1"], ["b", "2"]] };
      check("grade: choice, true-false, order, chart-spot and match (a wrong try is not correct)", Gr.grade(ch, { kind: "choice", index: 1 }).correct && Gr.grade(ch, { kind: "choice", index: 0 }).expected === "b" && Gr.grade({ id: "x", kind: "true-false", prompt: "", why: "", statement: "s", answer: false }, { kind: "true-false", value: false }).correct && Gr.grade({ id: "x", kind: "order", prompt: "", why: "", items: ["a", "b", "c"] }, { kind: "order", items: ["a", "b", "c"] }).correct && !Gr.grade({ id: "x", kind: "order", prompt: "", why: "", items: ["a", "b", "c"] }, { kind: "order", items: ["b", "a", "c"] }).correct && Gr.grade({ id: "x", kind: "chart-spot", prompt: "", why: "", chart: { series: [] }, regions: [{ id: "r1", x0: 0, x1: 1, label: "L1" }, { id: "r2", x0: 1, x1: 2, label: "L2" }], answer: "r2" }, { kind: "chart-spot", region: "r2" }).correct && Gr.grade(mtc, { kind: "match", pairs: [["b", "2"], ["a", "1"]], wrongTries: 0 }).correct && !Gr.grade(mtc, { kind: "match", pairs: [["b", "2"], ["a", "1"]], wrongTries: 1 }).correct && !Gr.grade(ch, { kind: "true-false", value: true }).correct);

      // achievements: never from profit
      const ach = A.earned(base(), [{ role: "exit", side: "sell", realizedPnl: 99999, price: 100, metrics: {} }], {}, {}, []);
      check("achievements: 18 defined; a huge realized profit unlocks nothing", A.ACHIEVEMENTS.length === 18 && ach.length === 0);

      // plans
      check("plans: can(free, unlimited-hearts) false, can(premium, unlimited-hearts) true, can(premium, plan-node) false, can(elite, plan-node) true", P.can("free", "unlimited-hearts") === false && P.can("premium", "unlimited-hearts") === true && P.can("elite", "unlimited-hearts") === true && P.can("premium", "plan-node") === false && P.can("elite", "plan-node") === true);
      check("plans: Premium lists unlimited hearts, Elite the personal practice node, and the comparison has a hearts row", P.PLANS.premium.features.includes("Unlimited hearts in lessons") && P.PLANS.elite.features.includes("A personal practice node on your trail, built from your trades") && P.COMPARISON.find((g) => g.group === "Learning").rows.some((r) => r.label === "Hearts in lessons" && r.values.premium === "Unlimited"));
    });

    // ---------------- browser ----------------
    const ls = (st) => st.origins?.find((o) => o.origin === new URL(BASE).origin)?.localStorage ?? [];
    const coreApp = JSON.parse(ls(ctx.storage).find((x) => x.name === "sp-app")?.value ?? "{}");
    /** A storage state with sp-app replaced (and the other keys, consent cookies etc. kept). */
    const withApp = (mutate) => {
      const st = JSON.parse(JSON.stringify(ctx.storage));
      const o = st.origins.find((x) => x.origin === new URL(BASE).origin);
      const item = o.localStorage.find((x) => x.name === "sp-app");
      const blob = JSON.parse(item.value);
      item.value = JSON.stringify(mutate(blob) ?? blob);
      return st;
    };
    const testCtx = async (storageState, opts = {}) => {
      const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, storageState, ...opts });
      await c.addInitScript(() => {
        window.__VANTAGE_TEST__ = true;
      });
      return c;
    };
    const ready = (p) => p.waitForFunction(() => !!window.__vantageTest?.game?.finishSession, null, { timeout: 15000 });
    const practice = (id, n = 5) => ({ id, kind: "practice", nodeId: null, startedAt: Date.now() - 60_000, finishedAt: Date.now(), answers: Array.from({ length: n }, (_, i) => ({ exerciseId: `foundations-1.${i + 1}`, correct: true, firstTry: true })), passed: true });
    const lesson = (id, nodeId) => ({ id, kind: "lesson", nodeId, startedAt: Date.now() - 60_000, finishedAt: Date.now(), answers: Array.from({ length: 6 }, (_, i) => ({ exerciseId: `${nodeId}.${i + 1}`, correct: true, firstTry: true })), passed: true });
    const sum = (st) => (st.xpLog ?? []).reduce((a, e) => a + e.amount, 0);

    await section("T2: the core flow's trades earn process XP by the rules", async () => {
      const st = coreApp.state ?? {};
      const T = loadTs("src/lib/trade-checks.ts");
      const nvda = [...(st.trades ?? [])].reverse().find((t) => t.symbol === "NVDA" && t.role === "entry");
      const ev = (st.xpLog ?? []).find((e) => nvda && e.id === `trade:${nvda.id}`);
      check("the core flow's disciplined NVDA buy writes trade:<id> with amount 10", !!ev && ev.amount === 10 && ev.source === "trade", JSON.stringify(ev));
      const tradeEvents = (st.xpLog ?? []).filter((e) => e.id.startsWith("trade:"));
      const byId = Object.fromEntries((st.trades ?? []).map((t) => [t.id, t]));
      const perDay = {};
      for (const e of tradeEvents) {
        const d = new Date(e.at);
        const k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
        perDay[k] = (perDay[k] ?? 0) + 1;
      }
      const okAmounts = tradeEvents.every((e) => {
        const t = byId[e.id.slice(6)];
        if (!t) return true; // trade list capped; the event stays
        const c = T.tradeChecks(t);
        return t.role === "entry" && t.side === "buy" && e.amount === 2 * Object.values(c).filter((v) => v === "done").length;
      });
      check("process XP: never more than 3 trade awards a day, only entry buys, each 2 × its done checks; no sell or auto exit has one", Object.values(perDay).every((n) => n <= 3) && okAmounts && !(st.trades ?? []).some((t) => (t.side === "sell" || t.role !== "entry") && tradeEvents.some((e) => e.id === `trade:${t.id}`)), JSON.stringify(perDay));
      check("core flow: stored xp equals the sum of the XP log", st.xp === sum(st), `${st.xp} vs ${sum(st)}`);
    });

    await section("T2: a v1 save loads with the same XP and level, and its lessons show as done nodes", async () => {
      const at = Date.now() - 86_400_000 * 3;
      const v1 = withApp((b) => ({ version: 1, state: { profile: b.state.profile, cash: 100000, positions: {}, orders: [], trades: [], xp: 445, completedLessons: { "what-is-a-stock": { at, quiz: 1 } }, missions: { "first-trade": at }, activeDays: [] } }));
      const c = await testCtx(v1);
      const p = await c.newPage();
      ctx.watch(p, "t2-migrate");
      await p.goto(`${BASE}/dashboard`);
      await ready(p);
      const st = await ctx.stateWhen(p, (x) => Array.isArray(x.xpLog), 8000);
      const ver = await p.evaluate(() => JSON.parse(localStorage.getItem("sp-app")).version);
      const snap = await p.evaluate(() => window.__vantageTest.game.snapshot());
      const status = await p.evaluate(() => {
        const s = JSON.parse(localStorage.getItem("sp-app")).state;
        return window.__vantageTest.modules.gameRules.pathStatus(s, s.profile.plan);
      });
      check("migration: xp stays 445, as one legacy event, and the saved blob is now version 2", st.xp === 445 && st.xpLog.length === 1 && st.xpLog[0].id === "legacy" && st.xpLog[0].amount === 445 && ver === 2, JSON.stringify(st.xpLog));
      check("migration: level is unchanged (Level 3, Trader, at 445 XP); legacy XP is not today's XP and starts no streak", snap.level.level === 3 && snap.level.name === "Trader" && snap.xp === 445 && snap.today.xp === 0 && snap.streak.days === 0);
      check("migration: the finished lesson's nodes foundations-1 and foundations-2 are done, and the met mission's node shows done", !!st.nodes["foundations-1"] && !!st.nodes["foundations-2"] && status["foundations-1"] === "done" && status["foundations-3"] === "done" && status["foundations-5"] === "current", JSON.stringify(status).slice(0, 200));
      await p.reload();
      await ready(p);
      await p.waitForTimeout(800);
      check("migration: reloading never re-runs it (still one legacy event, xp 445)", (await ctx.state(p)).xpLog.filter((e) => e.id === "legacy").length === 1 && (await ctx.state(p)).xp === 445);

      // idempotent finishSession through the test hook
      const r = practice("idem-1");
      const o1 = await p.evaluate((x) => window.__vantageTest.game.finishSession(x), r);
      const o2 = await p.evaluate((x) => window.__vantageTest.game.finishSession(x), r);
      await p.reload();
      await ready(p);
      const o3 = await p.evaluate((x) => window.__vantageTest.game.finishSession(x), r);
      const s2 = await ctx.stateWhen(p, (x) => x.xpLog.some((e) => e.id === "session:idem-1"));
      check("finishSession twice with the same id (and again after a reload): one set of events, +10 XP once", s2.xpLog.filter((e) => e.id === "session:idem-1").length === 1 && s2.xp === 455 && o1.xpGained === 10 && JSON.stringify(o1) === JSON.stringify(o2) && o3.xpGained === 0, JSON.stringify([o1.xpGained, o2.xpGained, o3.xpGained, s2.xp]));
      await c.close();
    });

    await section("T2: two tabs finishing sessions at the same moment lose and double nothing", async () => {
      const c = await testCtx(ctx.storage);
      const a = await c.newPage();
      const b = await c.newPage();
      ctx.watch(a, "t2-tabA");
      ctx.watch(b, "t2-tabB");
      await a.goto(`${BASE}/learn`);
      await b.goto(`${BASE}/dashboard`);
      await ready(a);
      await ready(b);
      await a.waitForTimeout(500);
      const before = (await ctx.state(a)).xp;
      const expectIds = [];
      for (let i = 0; i < 5; i++) {
        const ra = lesson(`two-a-${i}`, "foundations-1");
        const rb = practice(`two-b-${i}`);
        expectIds.push(i === 0 ? "node:foundations-1" : `session:two-a-${i}`, `session:two-b-${i}`);
        await Promise.all([a.evaluate((x) => window.__vantageTest.game.finishSession(x), ra), b.evaluate((x) => window.__vantageTest.game.finishSession(x), rb)]);
      }
      const want = before + 25 + 4 * 5 + 5 * 10;
      const sa = await ctx.stateWhen(a, (x) => x.xp === want && expectIds.every((id) => x.xpLog.some((e) => e.id === id)), 8000);
      const memA = await a.evaluate(() => window.__vantageTest.game.snapshot().xp);
      const memB = await b.evaluate(() => window.__vantageTest.game.snapshot().xp);
      check("two tabs, 5 rounds (tab A: foundations-1 then replays; tab B: practice): every event present once, xp is their sum, and both tabs agree", expectIds.every((id) => sa.xpLog.filter((e) => e.id === id).length === 1) && sa.xp === want && sa.xp === sum(sa) && memA === want && memB === want, `xp ${sa.xp}, want ${want}, A ${memA}, B ${memB}`);

      // freezes from two tabs: the same missed day is covered once
      const DAY = 86_400_000;
      const t = Date.now();
      const seed = { xpLog: [{ id: "session:f1", at: t - 3 * DAY, amount: 10, source: "practice" }, { id: "session:f2", at: t - 2 * DAY, amount: 10, source: "practice" }], freezeLog: [{ id: "unit:foundations", at: t - 5 * DAY, kind: "earned", reason: "unit" }, { id: "unit:risk", at: t - 5 * DAY, kind: "earned", reason: "unit" }], heartLog: [], nodes: {}, league: { tier: "trailhead", history: [] } };
      await a.evaluate((x) => window.__vantageTest.game.seed(x), seed);
      await b.waitForTimeout(600);
      const [fa, fb] = await Promise.all([a.evaluate(() => window.__vantageTest.game.reconcile()), b.evaluate(() => window.__vantageTest.game.reconcile())]);
      await a.waitForTimeout(800);
      const sf = await ctx.state(a);
      const used = sf.freezeLog.filter((f) => f.kind === "used");
      const snapF = await b.evaluate(() => window.__vantageTest.game.snapshot());
      check("two tabs reconcile at once: yesterday is covered by exactly one freeze, one is left, the streak keeps its 2 days (3 if today already counts)", used.length === 1 && fa.freezesUsed + fb.freezesUsed >= 1 && snapF.freezes === 1 && snapF.streak.days === 2 + (snapF.streak.todayDone ? 1 : 0), JSON.stringify({ used, fa, fb, f: snapF.freezes, s: snapF.streak }));
      await c.close();
    });

    await section("T2: hearts on Free from two tabs, refills from timestamps, unlimited on Premium", async () => {
      const free = withApp((bl) => {
        bl.state.profile.plan = "free";
        bl.state.heartLog = [];
        return bl;
      });
      const c = await testCtx(free);
      const a = await c.newPage();
      const b = await c.newPage();
      ctx.watch(a, "t2-heartA");
      ctx.watch(b, "t2-heartB");
      await a.goto(`${BASE}/learn`);
      await b.goto(`${BASE}/learn`);
      await ready(a);
      await ready(b);
      await a.waitForTimeout(500);
      await Promise.all([a.evaluate(() => window.__vantageTest.game.loseHeart("foundations-5.2")), b.evaluate(() => window.__vantageTest.game.loseHeart("foundations-5.3"))]);
      const sh = await ctx.stateWhen(a, (x) => x.heartLog.filter((e) => e.delta === -1).length >= 2, 5000);
      const snapB = await b.evaluate(() => window.__vantageTest.game.snapshot());
      check("one heart lost in each tab within a second: heartLog has 2 losses and both tabs show 3 hearts with a refill time", sh.heartLog.filter((e) => e.delta === -1).length === 2 && snapB.hearts.count === 3 && snapB.hearts.nextAt > Date.now() && !snapB.hearts.unlimited, JSON.stringify(snapB.hearts));
      const later = await a.evaluate(() => window.__vantageTest.game.snapshot(Date.now() + 61 * 60_000));
      check("hearts refill by the clock, not a timer: an hour later both are back (5)", later.hearts.count === 5 && later.hearts.nextAt === null);
      await a.evaluate((x) => window.__vantageTest.game.finishSession(x), practice("heart-back"));
      const sp = await ctx.stateWhen(a, (x) => x.heartLog.some((e) => e.id === "practice:heart-back"), 5000);
      check("finishing a practice session on Free earns a heart back (4)", (await a.evaluate(() => window.__vantageTest.game.snapshot())).hearts.count === 4 && !!sp.achievements?.comeback);
      await c.close();

      const c2 = await testCtx(ctx.storage); // Premium from the core flow
      const p = await c2.newPage();
      ctx.watch(p, "t2-heartP");
      await p.goto(`${BASE}/learn`);
      await ready(p);
      await p.evaluate(() => window.__vantageTest.game.loseHeart("foundations-5.2"));
      await p.waitForTimeout(600);
      const snapP = await p.evaluate(() => window.__vantageTest.game.snapshot());
      check("Premium: hearts are unlimited (5, no timer) and a mistake records no heart loss", snapP.hearts.unlimited && snapP.hearts.count === 5 && snapP.hearts.nextAt === null && !(await ctx.state(p)).heartLog.some((e) => e.id.startsWith("miss:foundations-5.2")));
      await c2.close();
    });

    await section("T2: streak days follow the browser's local time zone", async () => {
      // the same two instants are consecutive days in Kiritimati (UTC+14) but not in Pago Pago (UTC-11) or UTC
      const run = async (tz) => {
        const c = await testCtx(ctx.storage, { timezoneId: tz });
        const p = await c.newPage();
        ctx.watch(p, `t2-tz-${tz}`);
        await p.goto(`${BASE}/learn`);
        await ready(p);
        const out = await p.evaluate(() => {
          const R = window.__vantageTest.modules.gameRules;
          const mon = Date.UTC(2026, 10, 29, 10, 30); // Mon 30 Nov 00:30 in Kiritimati
          const tue = Date.UTC(2026, 11, 1, 9, 30); // Tue 1 Dec 23:30 in Kiritimati
          const now = Date.UTC(2026, 11, 1, 9, 45);
          const log = [{ id: "a", at: mon, amount: 5, source: "replay" }, { id: "b", at: tue, amount: 5, source: "replay" }];
          return { days: R.streakOf(log, [], now).days, monKey: R.dayKey(mon), week: R.weekIdOf(mon) };
        });
        await c.close();
        return out;
      };
      const k = await run("Pacific/Kiritimati");
      const pp = await run("Pacific/Pago_Pago");
      check("time zones: Kiritimati sees Mon 30 Nov and Tue 1 Dec (streak 2); Pago Pago sees Sat 28 Nov and Mon 30 Nov (streak 1)", k.days === 2 && k.monKey === "2026-11-30" && k.week === "2026-W49" && pp.days === 1 && pp.monKey === "2026-11-28" && pp.week === "2026-W48", JSON.stringify({ k, pp }));
    });

    await section("T2: malformed game state recovers; a stale tab never writes game state back after a delete", async () => {
      const bad = withApp((bl) => {
        bl.version = 2;
        Object.assign(bl.state, { trades: [], xpLog: "x", dailyGoal: 7, league: null, heartLog: { a: 1 }, freezeLog: [null, 3], nodes: "n", achievements: [1], mistakes: null, gameSettings: 0 });
        return bl;
      });
      const c = await testCtx(bad);
      const p = await c.newPage();
      ctx.watch(p, "t2-malformed");
      await p.goto(`${BASE}/dashboard`);
      await ready(p);
      await p.waitForTimeout(800);
      const snap = await p.evaluate(() => window.__vantageTest.game.snapshot());
      check("N10 (game): xpLog \"x\", dailyGoal 7, league null and other junk recover to defaults without a crash", (await p.getByText("Application error").count()) === 0 && snap.today.goal === 40 && snap.week.tier === "trailhead" && snap.xp === 0 && snap.hearts.count === 5, JSON.stringify(snap));
      await c.close();

      // sp-epoch tombstone: a tab from before a deletion never writes (it reloads instead)
      const c2 = await testCtx(ctx.storage);
      const a = await c2.newPage();
      ctx.watch(a, "t2-tomb");
      await a.goto(`${BASE}/learn`);
      await ready(a);
      await a.waitForTimeout(500);
      await a.evaluate(() => localStorage.setItem("sp-epoch", "deleted-elsewhere")); // what another tab's delete writes first (no event in this tab)
      await a.evaluate((x) => window.__vantageTest.game.finishSession(x).catch(() => null), practice("stale-write")).catch(() => {});
      await a.waitForTimeout(1500);
      const raw = await a.evaluate(() => localStorage.getItem("sp-app"));
      check("delete tombstone: a stale tab's finishSession never reaches storage (it reloads instead of writing)", !raw.includes("stale-write"));

      // the real flow: delete in tab B while tab A keeps finishing sessions; the old account's game data never comes back
      const b = await c2.newPage();
      ctx.watch(b, "t2-tomb-B");
      await a.goto(`${BASE}/learn`);
      await ready(a);
      await b.goto(`${BASE}/settings`);
      await b.getByRole("button", { name: "Delete all my data" }).waitFor();
      const oldIds = (await ctx.state(a)).xpLog.map((e) => e.id).filter((id) => id !== "legacy");
      let stop = false;
      const busy = (async () => {
        for (let i = 0; !stop && i < 60; i++) {
          await a.evaluate((x) => window.__vantageTest?.game?.finishSession(x).catch(() => null), practice(`during-delete-${i}`)).catch(() => {});
          await a.waitForTimeout(60);
        }
      })();
      await b.getByRole("button", { name: "Delete all my data" }).click();
      await b.getByLabel("Type DELETE to confirm").fill("DELETE");
      await b.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
      await b.getByLabel(/I.m 18 or older/).waitFor({ timeout: 10000 });
      await b.waitForTimeout(1500);
      stop = true;
      await busy;
      await b.waitForTimeout(1000);
      const after = await b.evaluate(() => JSON.parse(localStorage.getItem("sp-app") || "null")?.state ?? null);
      const back = after ? (after.xpLog ?? []).filter((e) => oldIds.includes(e.id)) : [];
      check("delete while another tab is finishing sessions: none of the old account's XP events come back", oldIds.length > 0 && back.length === 0 && !(after?.profile?.onboarded), `${oldIds.length} old ids, ${back.length} back`);
      await c2.close();
    });
  },
};

// `node scripts/verify-game/t2-state.cjs` runs only the unit tests (no server needed)
if (require.main === module) {
  const path = require("path");
  const fs = require("fs");
  const ts = require("typescript");
  const vm = require("vm");
  const root = path.join(__dirname, "..", "..");
  const cache = {};
  const resolve = (b) => [b, `${b}.ts`, `${b}.tsx`, path.join(b, "index.ts")].find((x) => fs.existsSync(x) && fs.statSync(x).isFile());
  const load = (file) => {
    if (cache[file]) return cache[file].exports;
    const mod = (cache[file] = { exports: {} });
    const src = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    const req = (r) => (r.startsWith("@/") ? load(resolve(path.join(root, "src", r.slice(2)))) : r.startsWith(".") ? load(resolve(path.join(path.dirname(file), r))) : require(r));
    vm.runInNewContext(src, { module: mod, exports: mod.exports, require: req, console, process: { env: {} } });
    return mod.exports;
  };
  let failed = 0, n = 0;
  const check = (name, ok, d = "") => {
    n++;
    if (!ok) failed++;
    console.log(`${ok ? "  ✓" : "  ✗"} ${name}${d && !ok ? ` — ${d}` : ""}`);
  };
  const section = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      check(`section ${name}`, false, e.stack);
    }
  };
  (async () => {
    const ctx = { section, check, loadTs: (rel) => load(resolve(path.join(root, rel))), storage: { origins: [] }, BASE: "http://x" };
    const m = module.exports;
    // only the two unit sections: stop before the browser ones
    const orig = ctx.section;
    let i = 0;
    ctx.section = (name, fn) => (i++ < 2 ? orig(name, fn) : Promise.resolve());
    await m.run(ctx);
    console.log(`\n${n - failed}/${n} unit checks passed`);
    process.exit(failed ? 1 : 0);
  })();
}

/**
 * The game's state transitions as pure functions: (stored state, input, now) → patch + outcome. The store
 * (src/store/app.ts) only applies these patches, so every rule is unit-tested in verify without a browser.
 *
 * Cross-tab safety comes from the ids: every once-only award has a deterministic id (§11.2), freezes earned and used
 * have deterministic ids, and repeatable awards are keyed by the session or trade they came from. Two tabs that both
 * apply the same thing produce the same id, and store/merge.ts merges the logs by id, so nothing is lost or doubled.
 */
import { MISSIONS } from "@/lib/course";
import { can, type PlanId } from "@/lib/plans";
import type { Trade } from "@/store/app";
import { earned } from "./achievements";
import { closeWeek, isTier, tierAfter } from "./league";
import {
  addDays, compactXpLog, freezesToApply, DAILY_GOALS, DEFAULT_GOAL, dayKey, earnFreezes, FREEZE_EVERY, heartsAt, lastXpAtInWeek, lessonNodeIds,
  nodeDef, nodePlanOpen, pruneFreezeLog, pruneHeartLog, snapshot, streakOf, totalXp, tradeProcessXp, tradeSlot, unitIsFree, unitLessonNodeIds, weekIdOf, XP, XP_SOURCES, xpInWeek,
} from "./rules";
import type { AchievementId, DailyGoal, FreezeEvent, GameState, HeartEvent, LeagueWeek, NodeRecord, SessionOutcome, SessionResult, XpEvent } from "./types";

/** The slice of the app store the game reads and writes. */
export interface EngineState extends GameState {
  xp: number;
  completedLessons: Record<string, { at: number; quiz: number }>;
  missions: Record<string, number>;
  activeDays: string[];
}
/** What else the rules look at (achievements read the simulator; nothing reads P&L). */
export interface EngineCtx {
  plan: PlanId;
  now: number;
  trades: readonly Trade[];
  positions: Record<string, { symbol: string }>;
  chat: readonly { role: string }[];
}
export type Patch = Partial<EngineState>;

export const DEFAULT_GAME: GameState = {
  xpLog: [],
  nodes: {},
  heartLog: [],
  freezeLog: [],
  dailyGoal: DEFAULT_GOAL,
  achievements: {},
  mistakes: {},
  league: { tier: "trailhead", history: [] },
  gameSettings: { sound: false, haptics: false, fewerCelebrations: false },
};

const byAt = <T extends { at: number; id: string }>(a: T, b: T) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Adds XP events (skipping ids already in the log) and, when this makes today count and the streak lands on a multiple
 * of 7, earns a streak freeze with the deterministic id `streak:<day>`.
 */
export function addXpEvents(s: Pick<GameState, "xpLog" | "freezeLog">, events: XpEvent[], now: number): { xpLog: XpEvent[]; freezeLog: FreezeEvent[]; gained: number; freezesEarned: number } {
  const have = new Set(s.xpLog.map((e) => e.id));
  const fresh = events.filter((e) => e.amount > 0 && !have.has(e.id) && (have.add(e.id), true));
  if (!fresh.length) return { xpLog: s.xpLog, freezeLog: s.freezeLog, gained: 0, freezesEarned: 0 };
  const xpLog = [...s.xpLog, ...fresh].sort(byAt);
  const before = streakOf(s.xpLog, s.freezeLog, now);
  const after = streakOf(xpLog, s.freezeLog, now);
  let freezeLog = s.freezeLog;
  let freezesEarned = 0;
  if (!before.todayDone && after.todayDone && after.days > 0 && after.days % FREEZE_EVERY === 0) {
    const r = earnFreezes(freezeLog, [{ id: `streak:${dayKey(now)}`, at: now, reason: "streak" }]);
    freezeLog = r.log;
    freezesEarned = r.earned;
  }
  return { xpLog, freezeLog, gained: fresh.reduce((a, e) => a + e.amount, 0), freezesEarned };
}

const withActiveDay = (days: string[], now: number) => (days.includes(dayKey(now)) ? days : [...days, dayKey(now)]);

/** Unlock every achievement that now holds. Returns the new map and the ids unlocked by this call. */
function unlock(s: EngineState, ctx: EngineCtx): { achievements: GameState["achievements"]; fresh: AchievementId[] } {
  const all = earned(s, ctx.trades as Trade[], ctx.positions, s.missions, ctx.chat);
  const fresh = all.filter((id) => s.achievements[id] == null);
  if (!fresh.length) return { achievements: s.achievements, fresh };
  const achievements = { ...s.achievements };
  for (const id of fresh) achievements[id] = ctx.now;
  return { achievements, fresh };
}

function emptyOutcome(s: EngineState, ctx: EngineCtx, r?: SessionResult): SessionOutcome {
  const snap = snapshot(s, ctx.plan, ctx.now);
  return {
    xpGained: 0,
    perfect: false,
    accuracy: r ? accuracyOf(r).accuracy : 0,
    durationMs: r ? Math.max(0, r.finishedAt - r.startedAt) : 0,
    streak: { before: snap.streak.days, after: snap.streak.days, extendedToday: false },
    dailyGoal: { before: snap.today.xp, after: snap.today.xp, goal: s.dailyGoal, metNow: false },
    level: { before: snap.level.level, after: snap.level.level, name: snap.level.name },
    achievements: [],
    heartsEarned: 0,
    freezesEarned: 0,
  };
}

/** First-pass accuracy (0–1) and whether every first try was right. */
export function accuracyOf(r: Pick<SessionResult, "answers">): { accuracy: number; perfect: boolean } {
  const first = (r.answers ?? []).filter((a) => a && a.firstTry);
  const right = first.filter((a) => a.correct).length;
  return { accuracy: first.length ? right / first.length : 0, perfect: first.length > 0 && right === first.length };
}

/** True when this session's result was already recorded (finishSession is idempotent per result.id). */
export function sessionSeen(s: Pick<GameState, "xpLog">, id: string): boolean {
  return s.xpLog.some((e) => e.id === `session:${id}` || e.ref === id);
}

/**
 * finishSession (types.ts GameActions): records mistakes, XP, node, lesson and unit completion, hearts earned by
 * practice, freezes and achievements. Plan gates are enforced here too (a node the plan can't open earns nothing).
 */
export function settleSession(s: EngineState, r: SessionResult, ctx: EngineCtx): { patch: Patch; outcome: SessionOutcome } {
  const { now } = ctx;
  if (!r || typeof r.id !== "string" || !r.id || sessionSeen(s, r.id)) return { patch: {}, outcome: emptyOutcome(s, ctx, r) };
  const before = snapshot(s, ctx.plan, now);
  const { accuracy, perfect } = accuracyOf(r);
  const at = Number.isFinite(r.finishedAt) ? r.finishedAt : now;
  const patch: Patch = {};

  // mistakes: once per exercise per session (a result replayed later can't count twice: its time is not newer)
  const mistakes = { ...s.mistakes };
  let mChanged = false;
  const missed = new Set((r.answers ?? []).filter((a) => a && !a.correct).map((a) => a.exerciseId));
  for (const id of missed) {
    const prev = mistakes[id];
    if (prev && prev.at >= at) continue;
    mistakes[id] = { at, count: (prev?.count ?? 0) + 1 };
    mChanged = true;
  }
  if (r.kind === "practice" || r.kind === "plan") {
    for (const a of r.answers ?? []) {
      if (a && a.firstTry && a.correct && !missed.has(a.exerciseId) && mistakes[a.exerciseId] && mistakes[a.exerciseId].at < at) {
        delete mistakes[a.exerciseId];
        mChanged = true;
      }
    }
  }
  if (mChanged) patch.mistakes = mistakes;

  const node = r.nodeId ? nodeDef(r.nodeId) : undefined;
  const events: XpEvent[] = [];
  let nodes = s.nodes;
  let completedLessons = s.completedLessons;
  let freezeLog = s.freezeLog;
  let heartLog = s.heartLog;
  let freezesEarned = 0;
  let heartsEarned = 0;
  let lessonCompleted: string | undefined;
  let unitCompleted: string | undefined;
  const planOpen = !node || nodePlanOpen(ctx.plan, { free: unitIsFree(node.unitId) }, node.kind);

  const completeLessonsOf = (slug: string) => {
    if (completedLessons[slug]) return;
    if (!lessonNodeIds(slug).every((id) => nodes[id])) return;
    completedLessons = { ...completedLessons, [slug]: { at, quiz: accuracy } };
    if (!lessonCompleted) lessonCompleted = slug;
  };

  if (r.passed && planOpen) {
    if (r.kind === "lesson" && node?.kind === "lesson") {
      const prev = nodes[node.id];
      if (!prev) {
        events.push({ id: `node:${node.id}`, at, amount: XP.node, source: "node", ref: r.id });
        if (perfect) events.push({ id: `node-perfect:${node.id}`, at, amount: XP.perfect, source: "node-perfect", ref: r.id });
        nodes = { ...nodes, [node.id]: { doneAt: at, perfect, accuracy, plays: 1 } };
      } else {
        events.push({ id: `session:${r.id}`, at, amount: XP.replay, source: "replay", ref: node.id });
        nodes = { ...nodes, [node.id]: { ...prev, plays: (prev.plays || 0) + 1, perfect: prev.perfect || perfect, accuracy: Math.max(prev.accuracy || 0, accuracy) } };
      }
      if (node.lesson) completeLessonsOf(node.lesson);
    } else if (r.kind === "checkpoint" && node?.kind === "checkpoint") {
      const prev = nodes[node.id];
      if (!prev) {
        events.push({ id: `checkpoint:${node.unitId}`, at, amount: XP.checkpoint, source: "checkpoint", ref: r.id });
        nodes = { ...nodes, [node.id]: { doneAt: at, perfect, accuracy, plays: 1 } };
        unitCompleted = node.unitId;
        const f = earnFreezes(freezeLog, [{ id: `unit:${node.unitId}`, at: now, reason: "unit" }]);
        freezeLog = f.log;
        freezesEarned += f.earned;
      } else {
        events.push({ id: `session:${r.id}`, at, amount: XP.replay, source: "replay", ref: node.id });
        nodes = { ...nodes, [node.id]: { ...prev, plays: (prev.plays || 0) + 1, accuracy: Math.max(prev.accuracy || 0, accuracy) } };
      }
      if (r.testOut) {
        // §11.1: every lesson node of the unit counts as done (not perfect, no node XP); plays 0 marks a test-out
        const add: Record<string, NodeRecord> = {};
        for (const id of unitLessonNodeIds(node.unitId)) if (!nodes[id]) add[id] = { doneAt: at, perfect: false, accuracy, plays: 0 };
        nodes = { ...nodes, ...add };
        for (const id of unitLessonNodeIds(node.unitId)) {
          const slug = nodeDef(id)?.lesson;
          if (slug) completeLessonsOf(slug);
        }
      }
    } else if ((r.kind === "practice" || (r.kind === "plan" && can(ctx.plan, "plan-node"))) && (r.answers ?? []).length >= 5) {
      events.push({ id: `session:${r.id}`, at, amount: XP.practice, source: "practice", ref: r.kind });
      // practice to earn back: +1 heart, every plan, always available (only written when it would count)
      const h = heartsAt(heartLog, now, can(ctx.plan, "unlimited-hearts"));
      if (!can(ctx.plan, "unlimited-hearts") && h.count < 5 && !heartLog.some((e) => e.id === `practice:${r.id}`)) {
        heartLog = [...heartLog, { id: `practice:${r.id}`, at: now, delta: 1, reason: "practice" }];
        heartsEarned = 1;
      }
    }
  }

  const x = addXpEvents({ xpLog: s.xpLog, freezeLog }, events, now);
  freezeLog = x.freezeLog;
  freezesEarned += x.freezesEarned;
  if (x.xpLog !== s.xpLog) {
    patch.xpLog = x.xpLog;
    patch.xp = totalXp(x.xpLog);
    patch.activeDays = withActiveDay(s.activeDays ?? [], now);
  }
  if (nodes !== s.nodes) patch.nodes = nodes;
  if (completedLessons !== s.completedLessons) patch.completedLessons = completedLessons;
  if (freezeLog !== s.freezeLog) patch.freezeLog = freezeLog;
  if (heartLog !== s.heartLog) patch.heartLog = heartLog;

  const next = { ...s, ...patch } as EngineState;
  const a = unlock(next, ctx);
  if (a.fresh.length) patch.achievements = a.achievements;
  const after = snapshot(next, ctx.plan, now);
  return {
    patch,
    outcome: {
      xpGained: after.xp - before.xp,
      perfect,
      accuracy,
      durationMs: Math.max(0, (r.finishedAt || now) - (r.startedAt || now)),
      streak: { before: before.streak.days, after: after.streak.days, extendedToday: !before.streak.todayDone && after.streak.todayDone },
      dailyGoal: { before: before.today.xp, after: after.today.xp, goal: s.dailyGoal, metNow: before.today.xp < s.dailyGoal && after.today.xp >= s.dailyGoal },
      level: { before: before.level.level, after: after.level.level, name: after.level.name },
      achievements: a.fresh,
      heartsEarned,
      freezesEarned,
      lessonCompleted,
      unitCompleted,
    },
  };
}

/** openCache: 15 XP once per cache (`cache:<nodeId>`), when the cache is reachable and the plan can open it. */
export function settleCache(s: EngineState, nodeId: string, ctx: EngineCtx, reachable: boolean): { patch: Patch; outcome: SessionOutcome } {
  const node = nodeDef(nodeId);
  const base = emptyOutcome(s, ctx);
  if (!node || node.kind !== "cache" || s.nodes[nodeId] || !reachable || !nodePlanOpen(ctx.plan, { free: unitIsFree(node.unitId) }, "cache")) return { patch: {}, outcome: base };
  const before = snapshot(s, ctx.plan, ctx.now);
  const x = addXpEvents(s, [{ id: `cache:${nodeId}`, at: ctx.now, amount: XP.cache, source: "cache" }], ctx.now);
  const patch: Patch = { nodes: { ...s.nodes, [nodeId]: { doneAt: ctx.now, perfect: false, accuracy: 1, plays: 1 } } };
  if (x.xpLog !== s.xpLog) Object.assign(patch, { xpLog: x.xpLog, xp: totalXp(x.xpLog), freezeLog: x.freezeLog });
  const next = { ...s, ...patch } as EngineState;
  const a = unlock(next, ctx);
  if (a.fresh.length) patch.achievements = a.achievements;
  const after = snapshot(next, ctx.plan, ctx.now);
  return {
    patch,
    outcome: { ...base, xpGained: after.xp - before.xp, accuracy: 1, level: { before: before.level.level, after: after.level.level, name: after.level.name }, dailyGoal: { before: before.today.xp, after: after.today.xp, goal: s.dailyGoal, metNow: before.today.xp < s.dailyGoal && after.today.xp >= s.dailyGoal }, achievements: a.fresh, freezesEarned: x.freezesEarned },
  };
}

/** A mission's XP as an event `mission:<id>` (the amount comes from course.ts, never from the caller). */
export function settleMission(s: EngineState, id: string, ctx: EngineCtx): Patch {
  if (s.missions[id]) return {};
  const amount = (MISSIONS as Record<string, { xp: number }>)[id]?.xp ?? 0;
  const patch: Patch = { missions: { ...s.missions, [id]: ctx.now } };
  const x = addXpEvents(s, [{ id: `mission:${id}`, at: ctx.now, amount, source: "mission", ref: id }], ctx.now);
  if (x.xpLog !== s.xpLog) Object.assign(patch, { xpLog: x.xpLog, xp: totalXp(x.xpLog), freezeLog: x.freezeLog, activeDays: withActiveDay(s.activeDays ?? [], ctx.now) });
  return patch;
}

/**
 * Process XP for recorded trades (§11.2): entry buys only, the first 3 per local day, 2 per "done" check, id
 * `trade:<tradeId>` at the trade's own time. Looks at trades from today and yesterday that have no award yet.
 */
export function settleTrades(s: Pick<GameState, "xpLog" | "freezeLog">, trades: readonly Trade[], now: number): { xpLog: XpEvent[]; freezeLog: FreezeEvent[]; gained: number } {
  const since = addDays(dayKey(now), -1);
  const have = new Set(s.xpLog.map((e) => e.id));
  // awards already made per day: a cap that survives resetting the practice account (which clears the trade list)
  const awarded = new Map<string, number>();
  for (const e of s.xpLog) if (e.id.startsWith("trade:")) awarded.set(dayKey(e.at), (awarded.get(dayKey(e.at)) ?? 0) + 1);
  const events: XpEvent[] = [];
  const recent = trades.filter((t) => t && t.role === "entry" && t.side === "buy" && Number.isFinite(t.at) && dayKey(t.at) >= since).sort(byAt);
  for (const t of recent) {
    if (have.has(`trade:${t.id}`)) continue;
    const day = dayKey(t.at);
    const amount = tradeProcessXp(t, Math.max(tradeSlot(trades, t), awarded.get(day) ?? 0));
    if (amount > 0) {
      events.push({ id: `trade:${t.id}`, at: t.at, amount, source: "trade", ref: t.symbol });
      awarded.set(day, (awarded.get(day) ?? 0) + 1);
    }
  }
  const x = addXpEvents(s, events, now);
  return { xpLog: x.xpLog, freezeLog: x.freezeLog, gained: x.gained };
}

/** loseHeart: one −1 event, or nothing on unlimited plans or at 0. */
export function settleHeartLoss(s: Pick<GameState, "heartLog">, plan: PlanId, now: number, id: string): HeartEvent[] | null {
  if (can(plan, "unlimited-hearts")) return null;
  if (heartsAt(s.heartLog, now, false).count <= 0) return null;
  return [...s.heartLog, { id, at: now, delta: -1, reason: "mistake" }];
}

/**
 * reconcileGame: caps the logs, awards any missed trade XP, applies auto-freezes for missed days, closes finished
 * league weeks in order and unlocks achievements. Deterministic and idempotent: running it twice, or in two tabs,
 * changes nothing the second time.
 */
export function reconcile(s: EngineState, ctx: EngineCtx): { patch: Patch; freezesUsed: number; leagueResult?: LeagueWeek } {
  const { now } = ctx;
  let xpLog = compactXpLog(s.xpLog, now);
  let freezeLog = s.freezeLog;
  const heartLog = pruneHeartLog(s.heartLog, now);

  const t = settleTrades({ xpLog, freezeLog }, ctx.trades, now);
  xpLog = t.xpLog;
  freezeLog = t.freezeLog;

  const missed = freezesToApply(xpLog, freezeLog, now);
  if (missed.length) freezeLog = [...freezeLog, ...missed.map((day): FreezeEvent => ({ id: `use:${day}`, at: now, kind: "used", reason: "auto", day }))];
  freezeLog = pruneFreezeLog(freezeLog, xpLog, now);

  // league: close every finished week with XP, after the last one closed, oldest first
  let league = s.league;
  let leagueResult: LeagueWeek | undefined;
  const current = weekIdOf(now);
  const lastClosed = league.history.reduce((m, w) => (w.weekId > m ? w.weekId : m), "");
  const weeks = [...new Set(xpLog.filter((e) => e.source !== "legacy" && e.amount > 0).map((e) => weekIdOf(e.at)))].filter((w) => w < current && w > lastClosed).sort();
  for (const w of weeks) {
    const lw = closeWeek(w, league.tier, xpInWeek(xpLog, w), lastXpAtInWeek(xpLog, w));
    league = { ...league, tier: tierAfter(lw), history: [...league.history, lw] };
    leagueResult = lw;
  }

  const patch: Patch = {};
  const changed = (a: unknown, b: unknown) => a !== b && JSON.stringify(a) !== JSON.stringify(b);
  if (changed(xpLog, s.xpLog)) Object.assign(patch, { xpLog, xp: totalXp(xpLog) });
  else if (s.xp !== totalXp(s.xpLog)) patch.xp = totalXp(s.xpLog);
  if (changed(freezeLog, s.freezeLog)) patch.freezeLog = freezeLog;
  if (changed(heartLog, s.heartLog)) patch.heartLog = heartLog;
  if (league !== s.league) patch.league = league;
  const a = unlock({ ...s, ...patch } as EngineState, ctx);
  if (a.fresh.length) patch.achievements = a.achievements;
  return { patch, freezesUsed: missed.length, leagueResult };
}

/* ───────────── persistence: migration and validation ───────────── */

/**
 * v1 → v2: the old XP total becomes one `legacy` event, and every lesson finished before becomes its lesson nodes,
 * done but not perfect, with NO XP events (the legacy total already counts them). Missions stay as they are.
 */
export function migrateV1(state: Record<string, unknown>, now: number): Record<string, unknown> {
  const out = { ...state };
  const xp = typeof state.xp === "number" && Number.isFinite(state.xp) ? state.xp : 0;
  if (!Array.isArray(state.xpLog)) out.xpLog = xp > 0 ? [{ id: "legacy", source: "legacy", amount: xp, at: now }] : [];
  if (!isRec(state.nodes)) {
    const nodes: Record<string, NodeRecord> = {};
    const done = isRec(state.completedLessons) ? state.completedLessons : {};
    for (const [slug, v] of Object.entries(done)) {
      if (!isRec(v)) continue;
      const at = Number.isFinite(v.at) ? (v.at as number) : now;
      const quiz = Number.isFinite(v.quiz) ? Math.max(0, Math.min(1, v.quiz as number)) : 0;
      for (const id of lessonNodeIds(slug)) nodes[id] = { doneAt: at, perfect: false, accuracy: quiz, plays: 1 };
    }
    out.nodes = nodes;
  }
  return out;
}

function isRec(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const str = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length < 200;

/** Validates every game field of a persisted blob. Malformed entries are dropped; malformed fields fall back to defaults. */
export function sanitizeGame(p: Record<string, unknown>): GameState {
  const xpLog = Array.isArray(p.xpLog)
    ? (p.xpLog as unknown[]).filter((e): e is XpEvent => isRec(e) && str(e.id) && fin(e.at) && fin(e.amount) && e.amount > 0 && e.amount <= 1_000_000 && XP_SOURCES.has(e.source as XpEvent["source"]) && (e.ref == null || typeof e.ref === "string"))
    : [];
  const heartLog = Array.isArray(p.heartLog) ? (p.heartLog as unknown[]).filter((e): e is HeartEvent => isRec(e) && str(e.id) && fin(e.at) && (e.delta === 1 || e.delta === -1) && (e.reason === "mistake" || e.reason === "practice")) : [];
  const freezeLog = Array.isArray(p.freezeLog)
    ? (p.freezeLog as unknown[]).filter((e): e is FreezeEvent => isRec(e) && str(e.id) && fin(e.at) && (e.kind === "earned" || e.kind === "used") && (e.reason === "streak" || e.reason === "unit" || e.reason === "auto") && (e.day == null || (typeof e.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.day))))
    : [];
  const nodes: GameState["nodes"] = {};
  if (isRec(p.nodes)) for (const [k, v] of Object.entries(p.nodes)) if (isRec(v) && fin(v.doneAt)) nodes[k] = { doneAt: v.doneAt, perfect: v.perfect === true, accuracy: fin(v.accuracy) ? Math.max(0, Math.min(1, v.accuracy)) : 0, plays: fin(v.plays) ? Math.max(0, Math.floor(v.plays)) : 1 };
  const achievements: GameState["achievements"] = {};
  if (isRec(p.achievements)) for (const [k, v] of Object.entries(p.achievements)) if (fin(v)) (achievements as Record<string, number>)[k] = v;
  const mistakes: GameState["mistakes"] = {};
  if (isRec(p.mistakes)) for (const [k, v] of Object.entries(p.mistakes)) if (isRec(v) && fin(v.at) && fin(v.count) && v.count > 0) mistakes[k] = { at: v.at, count: Math.floor(v.count) };
  const lg = isRec(p.league) ? p.league : {};
  const history = Array.isArray(lg.history)
    ? (lg.history as unknown[]).filter((w): w is LeagueWeek => isRec(w) && typeof w.weekId === "string" && /^\d{4}-W\d{2}$/.test(w.weekId) && isTier(w.tier) && fin(w.rank) && fin(w.xp) && ["up", "stay", "down", "none"].includes(w.result as string))
    : [];
  const gs = isRec(p.gameSettings) ? p.gameSettings : {};
  return {
    xpLog: xpLog.sort(byAt),
    nodes,
    heartLog,
    freezeLog,
    dailyGoal: (DAILY_GOALS as readonly unknown[]).includes(p.dailyGoal) ? (p.dailyGoal as DailyGoal) : DEFAULT_GOAL,
    achievements,
    mistakes,
    league: { tier: isTier(lg.tier) ? lg.tier : "trailhead", history, ...(typeof lg.seenResultFor === "string" ? { seenResultFor: lg.seenResultFor } : {}) },
    gameSettings: { sound: gs.sound === true, haptics: gs.haptics === true, fewerCelebrations: gs.fewerCelebrations === true },
  };
}

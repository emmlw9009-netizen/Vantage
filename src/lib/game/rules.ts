/**
 * Game rules (game-direction.md §11) as pure functions. Everything here is derived from the persisted logs plus a
 * timestamp, never from timers or counters, so every tab computes the same answer from the same merged state, and
 * "today", "this week" and refills move on by themselves.
 *
 * All days are LOCAL calendar days (`dayKey`, the same one plans.ts uses for daily limits). All weeks are ISO weeks
 * of the local date (Monday 00:00 to Sunday 23:59:59 local).
 *
 * Runtime imports are pure modules only (plans, course, trade-checks, money), so verify's `loadTs` can run this file.
 */
import { can, dayKey, FREE_MODULES, type PlanId } from "@/lib/plans";
import { COURSE, levelFor } from "@/lib/course";
import { tradeChecks } from "@/lib/trade-checks";
import type { Trade } from "@/store/app";
import { PATH_TABLE, type NodeDef } from "./path-table";
import type { DailyGoal, FreezeEvent, GameSnapshot, GameState, HeartEvent, NodeStatus, PathUnit, TierId, XpEvent, XpSource } from "./types";

export { dayKey };

/* ───────────── constants (§11) ───────────── */

export const DAY_MS = 86_400_000;
export const XP = { node: 20, perfect: 5, replay: 5, practice: 10, checkpoint: 40, cache: 15, perCheck: 2 } as const;
export const TRADE_XP_PER_DAY = 3;
export const HEARTS_MAX = 5;
export const HEART_REFILL_MS = 30 * 60_000;
export const FREEZE_MAX = 2;
export const FREEZE_EVERY = 7;
export const DAILY_GOALS: readonly DailyGoal[] = [20, 40, 60, 100];
export const DEFAULT_GOAL: DailyGoal = 40;
/** Sources that make a day count for the streak (§11.4). Legacy and caches never do. */
export const STREAK_SOURCES: ReadonlySet<XpSource> = new Set<XpSource>(["node", "node-perfect", "replay", "practice", "checkpoint", "mission", "trade"]);
export const XP_SOURCES: ReadonlySet<XpSource> = new Set<XpSource>(["node", "node-perfect", "replay", "practice", "checkpoint", "cache", "mission", "trade", "legacy"]);
/** Event ids that are awarded once and kept forever (they're few). Everything else is compacted after RAW_DAYS. */
export const ONCE_PREFIXES = ["node:", "node-perfect:", "checkpoint:", "cache:", "mission:"] as const;
export const isOnceId = (id: string) => id === "legacy" || ONCE_PREFIXES.some((p) => id.startsWith(p));
export const RAW_XP_DAYS = 120;
export const HEART_KEEP_MS = DAY_MS;
export const FREEZE_KEEP_DAYS = 400;

/* ───────────── local days and weeks ───────────── */

const pad = (n: number) => String(n).padStart(2, "0");
const parseDay = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return { y, m: m - 1, d };
};
/** Local midnight that starts `day` (YYYY-MM-DD). */
export function dayStart(day: string): number {
  const { y, m, d } = parseDay(day);
  return new Date(y, m, d).getTime();
}
/** The local day `n` days after `day` (negative goes back). Calendar arithmetic, so DST days are still one day. */
export function addDays(day: string, n: number): string {
  const { y, m, d } = parseDay(day);
  const x = new Date(y, m, d + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}
/** Days from a to b (b later is positive), by calendar date. */
export function daysBetween(a: string, b: string): number {
  const A = parseDay(a), B = parseDay(b);
  return Math.round((Date.UTC(B.y, B.m, B.d) - Date.UTC(A.y, A.m, A.d)) / DAY_MS);
}

/** ISO year-week of the local date, e.g. "2026-W49". Weeks start on Monday 00:00 local. */
export function weekIdOf(ts: number): string {
  const t = new Date(ts);
  const ord = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / DAY_MS; // day ordinal of the local date, DST-free
  const dow = (new Date(ord * DAY_MS).getUTCDay() + 6) % 7; // Monday 0
  const thursday = new Date((ord - dow + 3) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const jan4 = Date.UTC(year, 0, 4) / DAY_MS;
  const jan4dow = (new Date(jan4 * DAY_MS).getUTCDay() + 6) % 7;
  const week = 1 + Math.round((ord - dow - (jan4 - jan4dow)) / 7);
  return `${year}-W${pad(week)}`;
}

/** Local Monday 00:00 that starts the week, and the next Monday 00:00 (exclusive end). */
export function weekBounds(weekId: string): { start: number; end: number } {
  const m = /^(\d{4})-W(\d{2})$/.exec(weekId);
  if (!m) throw new Error(`bad week id ${weekId}`);
  const year = Number(m[1]), week = Number(m[2]);
  const jan4 = Date.UTC(year, 0, 4) / DAY_MS;
  const jan4dow = (new Date(jan4 * DAY_MS).getUTCDay() + 6) % 7;
  const mondayOrd = jan4 - jan4dow + (week - 1) * 7;
  const local = (ord: number) => {
    const u = new Date(ord * DAY_MS);
    return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()).getTime();
  };
  return { start: local(mondayOrd), end: local(mondayOrd + 7) };
}

/* ───────────── XP ───────────── */

const okEvent = (e: XpEvent) => !!e && Number.isFinite(e.amount) && e.amount > 0 && Number.isFinite(e.at);

export function totalXp(log: readonly XpEvent[]): number {
  let n = 0;
  for (const e of log) if (okEvent(e)) n += e.amount;
  return n;
}
/** XP earned on a local day, every source except the legacy total (which was not earned that day). */
export function xpOnDay(log: readonly XpEvent[], day: string): number {
  let n = 0;
  for (const e of log) if (okEvent(e) && e.source !== "legacy" && dayKey(e.at) === day) n += e.amount;
  return n;
}
/** League XP: every source in §11.2 except legacy. */
export function xpInWeek(log: readonly XpEvent[], weekId: string): number {
  const { start, end } = weekBounds(weekId);
  let n = 0;
  for (const e of log) if (okEvent(e) && e.source !== "legacy" && e.at >= start && e.at < end) n += e.amount;
  return n;
}
/** Time of the latest league-counting XP event in the week (for tie-breaks), or null. */
export function lastXpAtInWeek(log: readonly XpEvent[], weekId: string): number | null {
  const { start, end } = weekBounds(weekId);
  let t: number | null = null;
  for (const e of log) if (okEvent(e) && e.source !== "legacy" && e.at >= start && e.at < end && (t == null || e.at > t)) t = e.at;
  return t;
}

/** §11.2: 20 for a first completion, +5 if it was perfect, 5 for a replay. */
export function nodeXp(first: boolean, perfect: boolean): number {
  return first ? XP.node + (perfect ? XP.perfect : 0) : XP.replay;
}

/**
 * Process XP for one recorded trade (§11.2): 2 per pre-flight check marked "done" by tradeChecks(), on entry BUYS
 * only, and only for the first 3 entry buys of the local day. `todaysTradeAwards` is how many entry buys came earlier
 * that day (each one uses a slot whether or not it earned anything). Sells and automatic exits always give 0.
 * Nothing here looks at price, profit or P&L.
 */
export function tradeProcessXp(trade: Trade, todaysTradeAwards: number): number {
  if (!trade || trade.role !== "entry" || trade.side !== "buy") return 0;
  if (!(todaysTradeAwards >= 0) || todaysTradeAwards >= TRADE_XP_PER_DAY) return 0;
  const c = tradeChecks(trade);
  if (!c) return 0;
  return XP.perCheck * Object.values(c).filter((v) => v === "done").length;
}

/** Entry buys on the same local day that came before `t` (by time, then id): its slot for tradeProcessXp. */
export function tradeSlot(trades: readonly Trade[], t: Trade): number {
  const day = dayKey(t.at);
  return trades.filter((x) => x.id !== t.id && x.role === "entry" && x.side === "buy" && dayKey(x.at) === day && (x.at < t.at || (x.at === t.at && x.id < t.id))).length;
}

/* ───────────── streak and freezes ───────────── */

/** Local days that count for the streak (§11.4). */
export function countedDays(xpLog: readonly XpEvent[]): Set<string> {
  const s = new Set<string>();
  for (const e of xpLog) if (okEvent(e) && STREAK_SOURCES.has(e.source)) s.add(dayKey(e.at));
  return s;
}
const usedDays = (freezeLog: readonly FreezeEvent[]) => new Set(freezeLog.filter((f) => f && f.kind === "used" && typeof f.day === "string").map((f) => f.day as string));
const byTime = <T extends { at: number; id: string }>(a: T, b: T) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Freezes held: earns and uses replayed in time order, clamped to 0…2 (an earn at the cap is skipped, not banked). */
export function freezesHeld(freezeLog: readonly FreezeEvent[]): number {
  let held = 0;
  for (const f of [...freezeLog].filter(Boolean).sort(byTime)) {
    if (f.kind === "earned") held = Math.min(FREEZE_MAX, held + 1);
    else if (f.kind === "used") held = Math.max(0, held - 1);
  }
  return held;
}

/**
 * The missed days (oldest first) that freezes should cover now: every day since the last counted day, up to
 * yesterday, that is neither counted nor already frozen. Empty when nothing was missed, when there's no streak to
 * keep, or when more days were missed than freezes are held (then the streak resets and no freeze is spent).
 */
export function freezesToApply(xpLog: readonly XpEvent[], freezeLog: readonly FreezeEvent[], now: number): string[] {
  const counted = countedDays(xpLog);
  if (!counted.size) return [];
  const frozen = usedDays(freezeLog);
  const held = freezesHeld(freezeLog);
  const missed: string[] = [];
  let d = addDays(dayKey(now), -1);
  for (let i = 0; i < FREEZE_KEEP_DAYS; i++, d = addDays(d, -1)) {
    if (counted.has(d)) {
      if (!missed.length || missed.length > held) return [];
      return missed.reverse();
    }
    if (!frozen.has(d)) missed.push(d);
    if (missed.length > held) return [];
  }
  return [];
}

/** Length of the run of counted/frozen days ending at `end`, counting only counted days, plus the day it starts. */
function runEnding(end: string, counted: Set<string>, frozen: Set<string>): { days: number; start: string | null } {
  let days = 0;
  let start: string | null = null;
  for (let d = end; counted.has(d) || frozen.has(d); d = addDays(d, -1)) {
    if (counted.has(d)) days++;
    start = d;
  }
  return { days, start };
}

/**
 * Current streak (§11.4): consecutive days ending today (if today counts) or yesterday, where each day counts or is
 * covered by a freeze; frozen days keep the streak but don't add to it. Freezes that reconcileGame() is about to apply
 * are treated as applied, so the number shown never jumps when the app opens.
 */
export function streakOf(xpLog: readonly XpEvent[], freezeLog: readonly FreezeEvent[], now: number): { days: number; todayDone: boolean; frozenDays: string[]; start: string | null } {
  const counted = countedDays(xpLog);
  const pending = freezesToApply(xpLog, freezeLog, now);
  const frozen = new Set([...usedDays(freezeLog), ...pending]);
  const today = dayKey(now);
  const todayDone = counted.has(today);
  const run = runEnding(todayDone ? today : addDays(today, -1), counted, frozen);
  return { days: run.days, todayDone, frozenDays: [...frozen].sort(), start: run.start };
}

/** The longest streak ever, from the stored logs (counted days plus used freezes). */
export function longestStreak(xpLog: readonly XpEvent[], freezeLog: readonly FreezeEvent[]): number {
  const counted = countedDays(xpLog);
  const frozen = usedDays(freezeLog);
  let best = 0;
  for (const d of counted) {
    if (counted.has(addDays(d, 1)) || frozen.has(addDays(d, 1))) continue; // only measure from the end of each run
    best = Math.max(best, runEnding(d, counted, frozen).days);
  }
  return best;
}

/** Adds freeze earns (deterministic ids), skipping any already in the log and any that would land at the cap. */
export function earnFreezes(freezeLog: readonly FreezeEvent[], earns: { id: string; at: number; reason: "streak" | "unit" }[]): { log: FreezeEvent[]; earned: number } {
  let log = [...freezeLog];
  let earned = 0;
  for (const e of earns) {
    if (log.some((f) => f.id === e.id)) continue;
    if (freezesHeld(log) >= FREEZE_MAX) continue; // at the cap: skipped, not banked
    log = [...log, { id: e.id, at: e.at, kind: "earned", reason: e.reason }];
    earned++;
  }
  return { log, earned };
}

/* ───────────── hearts ───────────── */

/**
 * Hearts at `now` (§11.5), replayed from the event log: max 5, −1 per mistake, +1 per practice session, and +1 every
 * 30 minutes while below 5, timed from the moment hearts first dropped below 5 and continuing from each refill.
 * Unlimited plans always report 5 and no timer.
 */
export function heartsAt(heartLog: readonly HeartEvent[], now: number, unlimited: boolean): { count: number; nextAt: number | null } {
  if (unlimited) return { count: HEARTS_MAX, nextAt: null };
  let count = HEARTS_MAX;
  let anchor: number | null = null;
  const advance = (t: number) => {
    while (anchor != null && count < HEARTS_MAX && anchor + HEART_REFILL_MS <= t) {
      count++;
      anchor += HEART_REFILL_MS;
    }
    if (count >= HEARTS_MAX) anchor = null;
  };
  for (const e of [...heartLog].filter((x) => x && Number.isFinite(x.at) && x.at <= now).sort(byTime)) {
    advance(e.at);
    if (e.delta === -1) {
      if (count > 0) count--;
      if (anchor == null && count < HEARTS_MAX) anchor = e.at;
    } else if (e.delta === 1) {
      count = Math.min(HEARTS_MAX, count + 1);
      if (count >= HEARTS_MAX) anchor = null;
    }
  }
  advance(now);
  return { count, nextAt: count < HEARTS_MAX && anchor != null ? anchor + HEART_REFILL_MS : null };
}

/* ───────────── path ───────────── */

export function nodeDef(nodeId: string): (NodeDef & { unitId: string; index: number }) | undefined {
  for (const [unitId, nodes] of Object.entries(PATH_TABLE)) {
    const i = nodes.findIndex((n) => n.id === nodeId);
    if (i >= 0) return { ...nodes[i], unitId, index: i + 1 };
  }
  return undefined;
}
/** Lesson node ids of a course lesson, in order. */
export const lessonNodeIds = (slug: string) => Object.values(PATH_TABLE).flat().filter((n) => n.kind === "lesson" && n.lesson === slug).map((n) => n.id);
export const unitLessonNodeIds = (unitId: string) => (PATH_TABLE[unitId] ?? []).filter((n) => n.kind === "lesson").map((n) => n.id);
export const checkpointOf = (unitId: string) => (PATH_TABLE[unitId] ?? []).find((n) => n.kind === "checkpoint")?.id;
export const UNIT_IDS = COURSE.map((m) => m.id).filter((id) => id in PATH_TABLE);
/** False when Free can't open this unit's lesson and checkpoint nodes. */
export const unitIsFree = (unitId: string) => {
  const i = COURSE.findIndex((m) => m.id === unitId);
  return i >= 0 && i < FREE_MODULES;
};

/** PathUnit[] straight from PATH_TABLE and the course (T4b's path.ts may build richer ones; pathStatus takes either). */
export function unitsFromTable(): PathUnit[] {
  return UNIT_IDS.map((id, ui) => {
    const m = COURSE.find((x) => x.id === id)!;
    return {
      id,
      index: ui + 1,
      title: m.title,
      description: m.description,
      free: unitIsFree(id),
      nodes: PATH_TABLE[id].map((n, i) => ({ id: n.id, unitId: id, index: i + 1, kind: n.kind, title: n.title, lessonSlug: n.lesson, mission: n.mission, gates: n.kind === "lesson" || n.kind === "checkpoint" })),
    };
  });
}

/** Can this plan open the node at all? Missions are free everywhere; the plan node is Elite. */
export function nodePlanOpen(plan: PlanId, unit: Pick<PathUnit, "free">, kind: PathUnit["nodes"][number]["kind"]): boolean {
  if (kind === "mission") return true;
  if (kind === "plan") return can(plan, "plan-node");
  return unit.free || can(plan, "all-lessons");
}

/**
 * Status of every node (§11.1). Lesson and checkpoint nodes unlock in order inside a unit; a unit opens when the
 * previous unit's checkpoint is done. Mission and cache nodes never gate: they open once every gating node before
 * them is done. On a plan that can't open a unit's lessons, those gating nodes read "plan-locked" and are stepped over
 * when deciding whether a mission is reached, so mission nodes stay playable on every plan. One node is "current":
 * the first open gating node not yet done.
 */
export function pathStatus(state: Pick<GameState, "nodes"> & { missions?: Record<string, number> }, plan: PlanId, units: readonly PathUnit[] = unitsFromTable()): Record<string, NodeStatus> {
  const out: Record<string, NodeStatus> = {};
  const nodes = state.nodes ?? {};
  const missions = state.missions ?? {};
  let unitOpen = true; // for everything
  let unitOpenForMissions = true; // stepping over plan-locked gates
  let currentSet = false;
  for (const unit of [...units].sort((a, b) => a.index - b.index)) {
    let gatesDone: boolean = unitOpen;
    let gatesDoneForMissions: boolean = unitOpenForMissions;
    for (const n of [...unit.nodes].sort((a, b) => a.index - b.index)) {
      const rec = nodes[n.id];
      const done = n.kind === "mission" ? !!(n.mission && missions[n.mission]) || !!rec : !!rec;
      const open = nodePlanOpen(plan, unit, n.kind);
      let st: NodeStatus;
      if (!open) st = "plan-locked";
      else if (done) st = rec?.perfect ? "done-perfect" : "done";
      else if (n.kind === "mission") st = gatesDoneForMissions ? "available" : "locked";
      else if (!gatesDone) st = "locked";
      else if (n.gates && !currentSet) {
        st = "current";
        currentSet = true;
      } else st = "available";
      out[n.id] = st;
      if (n.gates) {
        const ok = done && open;
        gatesDone = gatesDone && ok;
        gatesDoneForMissions = gatesDoneForMissions && (ok || !open);
      }
    }
    unitOpen = gatesDone;
    unitOpenForMissions = gatesDoneForMissions;
  }
  return out;
}

/* ───────────── snapshot ───────────── */

export function snapshot(state: Pick<GameState, "xpLog" | "heartLog" | "freezeLog" | "dailyGoal" | "league">, plan: PlanId, now: number): GameSnapshot {
  const xp = totalXp(state.xpLog);
  const lvl = levelFor(xp);
  const st = streakOf(state.xpLog, state.freezeLog, now);
  const unlimited = can(plan, "unlimited-hearts");
  const h = heartsAt(state.heartLog, now, unlimited);
  const pending = freezesToApply(state.xpLog, state.freezeLog, now).length;
  const weekId = weekIdOf(now);
  return {
    xp,
    level: { level: lvl.level, name: lvl.name, min: lvl.min, next: lvl.next, progress: lvl.progress },
    streak: { days: st.days, todayDone: st.todayDone, longest: Math.max(st.days, longestStreak(state.xpLog, state.freezeLog)), frozenDays: st.frozenDays },
    hearts: { count: h.count, max: HEARTS_MAX, unlimited, nextAt: h.nextAt },
    freezes: Math.max(0, freezesHeld(state.freezeLog) - pending),
    today: { xp: xpOnDay(state.xpLog, dayKey(now)), goal: state.dailyGoal },
    week: { id: weekId, xp: xpInWeek(state.xpLog, weekId), tier: state.league?.tier ?? ("trailhead" as TierId), endsAt: weekBounds(weekId).end },
  };
}

/* ───────────── log size caps (deterministic, merge-safe) ───────────── */

/**
 * Compacts the XP log: raw events stay for RAW_XP_DAYS; older non-once events fold into one `day:<YYYY-MM-DD>` event
 * per local day (source "replay", at = the earliest folded time). Once-only ids are kept forever. The result depends
 * only on the events and the cutoff DAY, so two tabs compacting the same data the same day produce identical ids and
 * amounts, and a later compaction is a superset of an earlier one (merge deletes what either side folded).
 */
export function compactXpLog(log: readonly XpEvent[], now: number): XpEvent[] {
  const cutoff = dayStart(addDays(dayKey(now), -RAW_XP_DAYS));
  const old = (e: XpEvent) => !isOnceId(e.id) && e.at < cutoff;
  // nothing but already-compacted day events is old: return the log as it is, so nothing is written
  if (!log.some((e) => old(e) && e.id !== `day:${dayKey(e.at)}`)) return [...log];
  const keep: XpEvent[] = [];
  const fold = new Map<string, { amount: number; at: number }>();
  for (const e of log) {
    if (!old(e)) {
      keep.push(e);
      continue;
    }
    const day = dayKey(e.at);
    const f = fold.get(day) ?? { amount: 0, at: e.at };
    f.amount += e.amount;
    f.at = Math.min(f.at, e.at);
    fold.set(day, f);
  }
  const days = [...fold.entries()].map(([day, f]) => ({ id: `day:${day}`, at: f.at, amount: f.amount, source: "replay" as const }));
  return [...days, ...keep].sort(byTime);
}

/** Heart events older than a day can't change today's count: dropped. */
export function pruneHeartLog(log: readonly HeartEvent[], now: number): HeartEvent[] {
  return log.filter((e) => e.at >= now - HEART_KEEP_MS);
}

/**
 * Freeze events older than FREEZE_KEEP_DAYS are dropped, except earns still held (the balance) and uses inside the
 * current streak (so a long streak keeps its frozen days). Earns are matched to uses oldest first.
 */
export function pruneFreezeLog(log: readonly FreezeEvent[], xpLog: readonly XpEvent[], now: number): FreezeEvent[] {
  const cutoff = dayStart(addDays(dayKey(now), -FREEZE_KEEP_DAYS));
  const held: FreezeEvent[] = [];
  const keepIds = new Set<string>();
  for (const f of [...log].sort(byTime)) {
    if (f.kind === "earned") {
      if (held.length < FREEZE_MAX) held.push(f);
    } else if (f.kind === "used") held.shift();
  }
  for (const f of held) keepIds.add(f.id);
  const start = streakOf(xpLog, log, now).start;
  for (const f of log) if (f.kind === "used" && start && f.day && f.day >= start) keepIds.add(f.id);
  return log.filter((f) => f.at >= cutoff || keepIds.has(f.id));
}

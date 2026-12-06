/**
 * The 18 achievements (game-direction.md §11.7). One pure function evaluates them all from stored state, so every
 * tab reaches the same answer. None is tied to profit, P&L, a fill as such or a trade count beyond the process rules:
 * trade achievements look only at how a trade was planned (stop, ratio, checks, written reason).
 */
import { TICKER_MAP } from "@/lib/market-data";
import { meetsRewardRisk } from "@/lib/money";
import { tradeChecks } from "@/lib/trade-checks";
import type { Trade } from "@/store/app";
import { PATH_TABLE } from "./path-table";
import { dayKey, longestStreak, xpOnDay } from "./rules";
import type { AchievementId, GameState } from "./types";

export interface AchievementDef {
  id: AchievementId;
  name: string;
  criterion: string;
  /** Count needed, for the progress line. */
  need?: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "first-steps", name: "First steps", criterion: "Finish your first lesson node" },
  { id: "unit-1", name: "Base camp", criterion: "Finish Unit 1" },
  { id: "all-units", name: "The vantage point", criterion: "Finish all 6 units", need: 6 },
  { id: "perfect-5", name: "Clean footing", criterion: "5 perfect lesson nodes", need: 5 },
  { id: "perfect-25", name: "Sure-footed", criterion: "25 perfect lesson nodes", need: 25 },
  { id: "streak-7", name: "One week", criterion: "A 7-day streak", need: 7 },
  { id: "streak-30", name: "One month", criterion: "A 30-day streak", need: 30 },
  { id: "streak-100", name: "Hundred days", criterion: "A 100-day streak", need: 100 },
  { id: "goal-7", name: "Goal getter", criterion: "Meet your daily goal on 7 days (any days)", need: 7 },
  { id: "comeback", name: "Comeback", criterion: "Earn a heart back through practice" },
  { id: "first-trade", name: "First trade", criterion: "Complete the \"Place your first trade\" mission" },
  { id: "stops-5", name: "Safety rope", criterion: "5 entry trades with a stop-loss", need: 5 },
  { id: "two-to-one", name: "Two to one", criterion: "3 entry trades whose target is at least 2× the risk", need: 3 },
  { id: "full-check", name: "Five for five", criterion: "One trade with all five pre-flight checks done" },
  { id: "thesis-5", name: "Written down", criterion: "5 entry trades with a reason of 40 characters or more", need: 5 },
  { id: "diversified", name: "Spread out", criterion: "Hold positions in 3 sectors at once", need: 3 },
  { id: "asked-nova", name: "Good question", criterion: "Send Nova your first message" },
  { id: "promoted", name: "Moving up", criterion: "Move up a league for the first time" },
];
export const ACHIEVEMENT_IDS = ACHIEVEMENTS.map((a) => a.id);

type Game = Pick<GameState, "xpLog" | "freezeLog" | "heartLog" | "nodes" | "dailyGoal" | "league" | "achievements">;
type Positions = Record<string, { symbol: string }>;
type Chat = readonly { role: string }[];

const LESSON_NODES = Object.values(PATH_TABLE).flat().filter((n) => n.kind === "lesson").map((n) => n.id);
const CHECKPOINTS = Object.values(PATH_TABLE).flat().filter((n) => n.kind === "checkpoint").map((n) => n.id);

/** Progress toward every counted achievement: { have, need }. */
export function progress(state: Game, trades: readonly Trade[], positions: Positions, missions: Record<string, number>, chat: Chat): Record<AchievementId, { have: number; need: number }> {
  const nodes = state.nodes ?? {};
  const entries = trades.filter((t) => t.role === "entry" && t.side === "buy");
  const lessonsDone = LESSON_NODES.filter((id) => nodes[id]).length;
  const perfect = LESSON_NODES.filter((id) => nodes[id]?.perfect).length;
  const units = CHECKPOINTS.filter((id) => nodes[id]).length;
  const streak = longestStreak(state.xpLog ?? [], state.freezeLog ?? []);
  const xpDays = new Set((state.xpLog ?? []).filter((e) => e.source !== "legacy").map((e) => dayKey(e.at)));
  const goalMet = [...xpDays].filter((d) => xpOnDay(state.xpLog ?? [], d) >= (state.dailyGoal ?? 40)).length;
  const sectors = new Set(Object.values(positions ?? {}).map((p) => TICKER_MAP[p.symbol]?.sector).filter(Boolean)).size;
  const has = (b: boolean) => (b ? 1 : 0);
  const p = (have: number, need: number) => ({ have: Math.min(have, need), need });
  return {
    "first-steps": p(lessonsDone, 1),
    "unit-1": p(has(!!nodes["foundations-11"]), 1),
    "all-units": p(units, CHECKPOINTS.length),
    "perfect-5": p(perfect, 5),
    "perfect-25": p(perfect, 25),
    "streak-7": p(streak, 7),
    "streak-30": p(streak, 30),
    "streak-100": p(streak, 100),
    "goal-7": p(goalMet, 7),
    comeback: p(has((state.heartLog ?? []).some((h) => h.reason === "practice" && h.delta === 1)), 1),
    "first-trade": p(has(!!missions?.["first-trade"]), 1),
    "stops-5": p(entries.filter((t) => t.stopLoss != null && t.stopLoss > 0 && t.stopLoss < t.price).length, 5),
    "two-to-one": p(entries.filter((t) => meetsRewardRisk(t.metrics?.rewardRisk)).length, 3),
    "full-check": p(has(entries.some((t) => { const c = tradeChecks(t); return !!c && Object.values(c).every((v) => v === "done"); })), 1),
    "thesis-5": p(entries.filter((t) => (t.thesis ?? "").trim().length >= 40).length, 5),
    diversified: p(sectors, 3),
    "asked-nova": p(has((chat ?? []).some((c) => c.role === "user")), 1),
    promoted: p(has((state.league?.history ?? []).some((w) => w.result === "up")), 1),
  };
}

/** Every achievement whose criterion holds now (already-unlocked ones included). */
export function earned(state: Game, trades: readonly Trade[], positions: Positions, missions: Record<string, number>, chat: Chat): AchievementId[] {
  const pr = progress(state, trades, positions, missions, chat);
  return ACHIEVEMENT_IDS.filter((id) => pr[id].have >= pr[id].need);
}

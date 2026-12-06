/**
 * Game-mode contracts shared by T2 (state), T3 (content), T4 (player and trail), T5 (leagues), T7 (celebrations).
 * Types only: no runtime code, so any module (and verify's vm loader) can import it for free.
 * Spec: docs/design/game-direction.md §9–§11.
 */
import type { MissionId } from "@/lib/course";

/* ───────────── Content (T3 writes, T4 renders, T2 grades) ───────────── */

export type ExerciseKind = "teach" | "choice" | "true-false" | "chart-spot" | "order" | "number" | "mini-trade" | "match";

/** x is a series index (0-based). y is a price. */
export type ChartOverlay =
  | { type: "hline"; y: number; label: string; tone: "entry" | "stop" | "target" | "level" }
  | { type: "ma"; period: number; label: string }
  | { type: "marker"; x: number; label: string };

export interface ChartSpec {
  /** 20–60 closing prices. Illustrative only. */
  series: number[];
  overlays?: ChartOverlay[];
  /** Ticker shown on the chart: a simulator ticker or "EXMPL". Always rendered with an "Example" tag. */
  symbol?: string;
}

export type Visual =
  | { type: "chart"; chart: ChartSpec }
  | { type: "facts"; rows: { label: string; value: string }[] };

interface ScreenBase {
  /** "<nodeId>.<n>", n from 1, unique and permanent (mistakes are stored by it). */
  id: string;
  /** ≤ 90 characters. */
  prompt: string;
}

/** Ungraded teaching card: one idea, 40–70 words. */
export interface TeachScreen extends ScreenBase {
  kind: "teach";
  body: string;
  visual?: Visual;
}

interface GradedBase extends ScreenBase {
  /** Feedback-sheet explanation, ≤ 140 characters. Cite a source inline if it states a statistic. */
  why: string;
  visual?: Visual;
}

export interface ChoiceExercise extends GradedBase { kind: "choice"; options: string[]; answer: number }
export interface TrueFalseExercise extends GradedBase { kind: "true-false"; statement: string; answer: boolean }
export interface ChartSpotExercise extends GradedBase {
  kind: "chart-spot";
  chart: ChartSpec;
  /** 2–4 tappable regions in chart units. `label` is the keyboard/screen-reader tile text ("Around $182, the March low"). */
  regions: { id: string; x0: number; x1: number; y0?: number; y1?: number; label: string }[];
  answer: string;
}
/** `items` is the correct order; the player shuffles with a seed. 3–5 items. */
export interface OrderExercise extends GradedBase { kind: "order"; items: string[] }

/** Money answers are computed from a formula by grade.ts (money.ts underneath), never typed in as constants. */
export type NumberFormula =
  | { type: "shares"; account: number; riskPct: number; entry: number; stop: number }
  | { type: "risk-usd"; account: number; riskPct: number }
  | { type: "reward-risk"; entry: number; stop: number; target: number }
  | { type: "break-even"; rewardRisk: number }
  | { type: "position-pct"; account: number; shares: number; entry: number }
  | { type: "pe"; price: number; eps: number }
  | { type: "fixed"; value: number }; // non-money facts only (e.g. "how many checks")

export interface NumberExercise extends GradedBase {
  kind: "number";
  given: { label: string; value: string }[];
  unit: "shares" | "usd" | "pct" | "ratio" | "count";
  formula: NumberFormula;
  /** Absolute tolerance in the answer's unit (shares: 0, usd: 0.01, pct: 0.5, ratio: 0.05). */
  tolerance: number;
}

export interface MiniTradeExercise extends GradedBase {
  kind: "mini-trade";
  chart: ChartSpec;
  entry: number;
  account: number;
  shares: number;
  /** Passes when a stop is set below entry and every given limit holds (checked with preflightChecks/money.ts). */
  goal: { maxRiskPct?: number; minRewardRisk?: number };
}

export interface MatchExercise extends GradedBase { kind: "match"; pairs: [term: string, meaning: string][] }

export type GradedExercise = ChoiceExercise | TrueFalseExercise | ChartSpotExercise | OrderExercise | NumberExercise | MiniTradeExercise | MatchExercise;
export type Screen = TeachScreen | GradedExercise;

/** One lesson node's screens. Exported per unit as `export const <UNIT>: LessonNodeContent[]`. */
export interface LessonNodeContent {
  nodeId: string;        // a PATH_TABLE id of kind "lesson"
  lessonSlug: string;    // course.ts slug
  /** 6–10 screens: 1–3 teach, ≥ 5 graded. */
  screens: Screen[];
}

/* ───────────── Path (T4b builds; everyone reads) ───────────── */

export type NodeKind = "lesson" | "mission" | "cache" | "checkpoint" | "plan";

export interface PathNode {
  id: string;
  unitId: string;
  /** 1-based position in its unit. */
  index: number;
  kind: NodeKind;
  title: string;
  lessonSlug?: string;
  mission?: MissionId;
  /** Lesson and checkpoint nodes gate the next one; mission, cache and plan nodes never do (§11.1). */
  gates: boolean;
}

export interface PathUnit {
  id: string;            // = course Module.id
  index: number;         // 1-based
  title: string;
  description: string;
  /** False when Free can't open its lesson and checkpoint nodes (plans.ts FREE_MODULES). */
  free: boolean;
  nodes: PathNode[];
}

export type NodeStatus = "locked" | "plan-locked" | "available" | "current" | "done" | "done-perfect";

/* ───────────── Answers and sessions (T4a produces, T2 consumes) ───────────── */

export type Response =
  | { kind: "choice"; index: number }
  | { kind: "true-false"; value: boolean }
  | { kind: "chart-spot"; region: string }
  | { kind: "order"; items: string[] }
  | { kind: "number"; value: number }
  | { kind: "mini-trade"; stop?: number; target?: number }
  | { kind: "match"; pairs: [string, string][]; wrongTries: number };

export interface GradeResult {
  correct: boolean;
  /** The right answer in words, for the "Not quite" sheet. */
  expected: string;
}
// grade.ts (T2):  export function grade(ex: GradedExercise, r: Response): GradeResult

export type SessionKind = "lesson" | "practice" | "checkpoint" | "plan";

export interface SessionAnswer { exerciseId: string; correct: boolean; firstTry: boolean }

export interface SessionResult {
  /** uid made when the session starts; finishSession is idempotent on it. */
  id: string;
  kind: SessionKind;
  /** The node played (null for a practice session). */
  nodeId: string | null;
  unitId?: string;
  startedAt: number;
  finishedAt: number;
  answers: SessionAnswer[];
  /** Lesson: every graded screen answered. Checkpoint: finished with ≥ 1 heart. Practice: ≥ 5 graded answered. */
  passed: boolean;
  /** Checkpoint taken early to skip a unit (§11.1). */
  testOut?: boolean;
}

export interface SessionOutcome {
  xpGained: number;
  perfect: boolean;
  /** First-pass accuracy 0–1. */
  accuracy: number;
  durationMs: number;
  streak: { before: number; after: number; extendedToday: boolean };
  dailyGoal: { before: number; after: number; goal: DailyGoal; metNow: boolean };
  level: { before: number; after: number; name: string };
  achievements: AchievementId[];
  heartsEarned: number;
  freezesEarned: number;
  lessonCompleted?: string;   // slug, when this finished the lesson's last node
  unitCompleted?: string;     // unit id, when a checkpoint passed
}

/* ───────────── Persisted state (T2 owns) ───────────── */

export type DailyGoal = 20 | 40 | 60 | 100;

export type XpSource = "node" | "node-perfect" | "replay" | "practice" | "checkpoint" | "cache" | "mission" | "trade" | "legacy";

/** Once-only awards use deterministic ids (§11.2), so two tabs merging by id can never double-count. */
export interface XpEvent { id: string; at: number; amount: number; source: XpSource; ref?: string }
export interface HeartEvent { id: string; at: number; delta: -1 | 1; reason: "mistake" | "practice" }
export interface FreezeEvent { id: string; at: number; kind: "earned" | "used"; reason: "streak" | "unit" | "auto"; day?: string }

/** Lowest to highest. The ordered runtime list `TIERS` lives in league.ts (T2): this file stays types-only. */
export type TierId = "trailhead" | "foothills" | "ridge" | "alpine" | "summit" | "vantage";

export interface LeagueWeek { weekId: string; tier: TierId; rank: number; xp: number; result: "up" | "stay" | "down" | "none" }

export type AchievementId =
  | "first-steps" | "unit-1" | "all-units" | "perfect-5" | "perfect-25"
  | "streak-7" | "streak-30" | "streak-100" | "goal-7" | "comeback"
  | "first-trade" | "stops-5" | "two-to-one" | "full-check" | "thesis-5"
  | "diversified" | "asked-nova" | "promoted";

export interface NodeRecord { doneAt: number; perfect: boolean; accuracy: number; plays: number }

export interface GameState {
  xpLog: XpEvent[];
  nodes: Record<string, NodeRecord>;
  heartLog: HeartEvent[];
  freezeLog: FreezeEvent[];
  dailyGoal: DailyGoal;
  /** Unlock time by id. */
  achievements: Partial<Record<AchievementId, number>>;
  /** Missed exercises for practice, by exercise id. */
  mistakes: Record<string, { at: number; count: number }>;
  league: { tier: TierId; history: LeagueWeek[]; seenResultFor?: string };
  gameSettings: { sound: boolean; haptics: boolean; fewerCelebrations: boolean };
}

export interface GameActions {
  /** Records answers, XP, mistakes, node/lesson/unit completion, freezes and achievements. Idempotent per result.id. */
  finishSession(r: SessionResult): SessionOutcome;
  /** Called live on each wrong answer in lesson and checkpoint sessions. No-op on unlimited-hearts plans. */
  loseHeart(exerciseId: string): void;
  openCache(nodeId: string): SessionOutcome;
  setDailyGoal(g: DailyGoal): void;
  /** On app open and on focus: applies auto-freezes, closes finished league weeks, unlocks achievements. Idempotent. */
  reconcileGame(now?: number): { freezesUsed: number; leagueResult?: LeagueWeek };
  setGameSettings(p: Partial<GameState["gameSettings"]>): void;
  markLeagueResultSeen(weekId: string): void;
}

/** What the UI reads (store/game.ts `useGame()`), derived by pure functions in rules.ts from GameState + plan + now. */
export interface GameSnapshot {
  xp: number;
  level: { level: number; name: string; min: number; next: number; progress: number };
  streak: { days: number; todayDone: boolean; longest: number; frozenDays: string[] };
  hearts: { count: number; max: 5; unlimited: boolean; nextAt: number | null };
  freezes: number;
  today: { xp: number; goal: DailyGoal };
  week: { id: string; xp: number; tier: TierId; endsAt: number };
}

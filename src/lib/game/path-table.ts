/** §10 of game-direction.md as data. Node ids are permanent: they are stored in users' state. */
import type { MissionId } from "@/lib/course";
import type { NodeKind } from "./types";

export interface NodeDef { id: string; kind: NodeKind; title: string; lesson?: string; /** 0-based section of the lesson */ section?: number; mission?: MissionId }

export const PATH_TABLE: Record<string, NodeDef[]> = {
  foundations: [
    { id: "foundations-1", kind: "lesson", title: "You're buying a piece of a business", lesson: "what-is-a-stock", section: 0 },
    { id: "foundations-2", kind: "lesson", title: "Why prices go up and down", lesson: "what-is-a-stock", section: 1 },
    { id: "foundations-3", kind: "mission", title: "Place your first trade", mission: "first-trade" },
    { id: "foundations-4", kind: "mission", title: "Ask Nova a question", mission: "ask-coach" },
    { id: "foundations-5", kind: "lesson", title: "Bid, ask and the spread", lesson: "how-the-market-moves", section: 0 },
    { id: "foundations-6", kind: "cache", title: "Supply cache" },
    { id: "foundations-7", kind: "lesson", title: "Market-wide moves and beta", lesson: "how-the-market-moves", section: 1 },
    { id: "foundations-8", kind: "lesson", title: "Market vs. limit", lesson: "order-types", section: 0 },
    { id: "foundations-9", kind: "lesson", title: "Stops and brackets", lesson: "order-types", section: 1 },
    { id: "foundations-10", kind: "mission", title: "Use a limit order", mission: "limit-order" },
    { id: "foundations-11", kind: "checkpoint", title: "Unit check" },
  ],
  risk: [
    { id: "risk-1", kind: "lesson", title: "Survive first", lesson: "position-sizing", section: 0 },
    { id: "risk-2", kind: "lesson", title: "Do the math", lesson: "position-sizing", section: 1 },
    { id: "risk-3", kind: "lesson", title: "Why stops exist", lesson: "stop-losses", section: 0 },
    { id: "risk-4", kind: "lesson", title: "Where to put it", lesson: "stop-losses", section: 1 },
    { id: "risk-5", kind: "mission", title: "Protect a trade with a stop-loss", mission: "use-stop" },
    { id: "risk-6", kind: "cache", title: "Supply cache" },
    { id: "risk-7", kind: "lesson", title: "The asymmetry", lesson: "risk-reward", section: 0 },
    { id: "risk-8", kind: "lesson", title: "Plan both exits", lesson: "risk-reward", section: 1 },
    { id: "risk-9", kind: "mission", title: "Plan a 2 : 1 trade", mission: "rr-2" },
    { id: "risk-10", kind: "lesson", title: "Correlation is the hidden risk", lesson: "diversification", section: 0 },
    { id: "risk-11", kind: "mission", title: "Hold 3 different sectors", mission: "diversify" },
    { id: "risk-12", kind: "checkpoint", title: "Unit check" },
  ],
  charts: [
    { id: "charts-1", kind: "lesson", title: "Spotting a trend", lesson: "trends-and-candles", section: 0 },
    { id: "charts-2", kind: "lesson", title: "Timeframes matter", lesson: "trends-and-candles", section: 1 },
    { id: "charts-3", kind: "cache", title: "Supply cache" },
    { id: "charts-4", kind: "lesson", title: "Floors and ceilings", lesson: "support-and-resistance", section: 0 },
    { id: "charts-5", kind: "lesson", title: "What moving averages show", lesson: "moving-averages", section: 0 },
    { id: "charts-6", kind: "checkpoint", title: "Unit check" },
  ],
  fundamentals: [
    { id: "fundamentals-1", kind: "lesson", title: "The quarterly report card", lesson: "earnings-and-eps", section: 0 },
    { id: "fundamentals-2", kind: "lesson", title: "Price ÷ earnings", lesson: "valuation-pe", section: 0 },
    { id: "fundamentals-3", kind: "cache", title: "Supply cache" },
    { id: "fundamentals-4", kind: "lesson", title: "Priced in", lesson: "reading-the-news", section: 0 },
    { id: "fundamentals-5", kind: "checkpoint", title: "Unit check" },
  ],
  psychology: [
    { id: "psychology-1", kind: "lesson", title: "The chase", lesson: "fomo-and-greed", section: 0 },
    { id: "psychology-2", kind: "lesson", title: "Losses hurt twice as much", lesson: "loss-aversion", section: 0 },
    { id: "psychology-3", kind: "cache", title: "Supply cache" },
    { id: "psychology-4", kind: "lesson", title: "Activity is not progress", lesson: "overtrading", section: 0 },
    { id: "psychology-5", kind: "lesson", title: "Grade the decision, not the outcome", lesson: "trading-journal", section: 0 },
    { id: "psychology-6", kind: "mission", title: "Journal a thesis", mission: "write-thesis" },
    { id: "psychology-7", kind: "mission", title: "Share a lesson learned", mission: "post-community" },
    { id: "psychology-8", kind: "checkpoint", title: "Unit check" },
  ],
  strategy: [
    { id: "strategy-1", kind: "lesson", title: "The benchmark is tough", lesson: "index-vs-picking", section: 0 },
    { id: "strategy-2", kind: "mission", title: "Own the whole market", mission: "buy-etf" },
    { id: "strategy-3", kind: "cache", title: "Supply cache" },
    { id: "strategy-4", kind: "lesson", title: "The five questions", lesson: "build-your-plan", section: 0 },
    { id: "strategy-5", kind: "mission", title: "Earn a Disciplined rating", mission: "score-85" },
    { id: "strategy-6", kind: "checkpoint", title: "Unit check" },
  ],
};

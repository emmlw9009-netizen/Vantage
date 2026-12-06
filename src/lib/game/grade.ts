/**
 * Grades one answer (game-direction.md §9). Money answers are computed from the exercise's formula with money.ts and
 * preflight.ts, the same code the ticket, the widgets and the review use, so a lesson can never disagree with the
 * simulator. Percent inputs follow the content convention: `riskPct: 1` and `maxRiskPct: 1.5` mean 1% and 1.5%, and
 * "pct" answers are in percent (33.3, not 0.333).
 */
import { usd } from "@/lib/format";
import { atMost, formatRewardRisk, minTarget, rewardRiskOf, toCents } from "@/lib/money";
import { preflightChecks } from "@/lib/preflight";
import type { GradedExercise, GradeResult, MiniTradeExercise, NumberExercise, NumberFormula, Response } from "./types";

const EPS = 1e-9;

/** The right answer of a number exercise, in its unit. NaN when the formula can't be worked out. */
export function numberAnswer(f: NumberFormula): number {
  switch (f.type) {
    case "shares": {
      const perShare = (toCents(f.entry) - toCents(f.stop)) / 100;
      if (!(perShare > 0)) return NaN;
      return Math.floor((f.account * f.riskPct) / 100 / perShare + EPS); // whole shares, like the position-size widget
    }
    case "risk-usd":
      return toCents((f.account * f.riskPct) / 100) / 100;
    case "reward-risk":
      return rewardRiskOf(f.entry, f.stop, f.target) ?? NaN;
    case "break-even":
      return f.rewardRisk > 0 ? 100 / (1 + f.rewardRisk) : NaN;
    case "position-pct":
      return f.account > 0 ? (f.shares * f.entry * 100) / f.account : NaN;
    case "pe":
      return f.eps > 0 ? f.price / f.eps : NaN;
    case "fixed":
      return f.value;
  }
}

function formatNumber(ex: NumberExercise, v: number): string {
  if (!Number.isFinite(v)) return "No valid answer";
  switch (ex.unit) {
    case "shares":
      return `${v.toLocaleString("en-US")} ${v === 1 ? "share" : "shares"}`;
    case "usd":
      return usd(v);
    case "pct":
      return `${(Math.round(v * 10) / 10).toLocaleString("en-US")}%`;
    case "ratio":
      return ex.formula.type === "reward-risk" ? `${formatRewardRisk(v)} to 1` : (Math.round(v * 10) / 10).toLocaleString("en-US");
    case "count":
      return v.toLocaleString("en-US");
  }
}

/** Mini-trade (§9): a stop below entry, and every given limit (risk % of account, reward to risk) holds. */
function gradeMiniTrade(ex: MiniTradeExercise, r: Extract<Response, { kind: "mini-trade" }>): GradeResult {
  const { entry, account, shares, goal } = ex;
  const checks = preflightChecks({ side: "buy", qty: shares, entry, stopLoss: r.stop, takeProfit: r.target, equity: account });
  const stopOk = !!checks.find((c) => c.id === "stop")?.ok;
  let ok = stopOk;
  if (ok && goal.maxRiskPct != null) {
    const risk = ((toCents(entry) - toCents(r.stop as number)) / 100) * shares;
    ok = atMost(risk / account, goal.maxRiskPct / 100);
  }
  if (ok && goal.minRewardRisk != null) {
    const rr = rewardRiskOf(entry, r.stop, r.target);
    ok = rr != null && rr >= goal.minRewardRisk - EPS;
  }

  // the expected answer in words: the lowest stop the risk limit allows, and the lowest target for the ratio
  const parts: string[] = [];
  let stopRef = stopOk ? (r.stop as number) : undefined;
  if (goal.maxRiskPct != null) {
    const maxPerShare = (account * goal.maxRiskPct) / 100 / shares;
    const lowest = Math.ceil((entry - maxPerShare) * 100 - 1e-7) / 100;
    parts.push(`Stop between ${usd(Math.max(0.01, lowest))} and ${usd(entry - 0.01)}`);
    if (stopRef == null || !atMost(((toCents(entry) - toCents(stopRef)) / 100) * shares / account, goal.maxRiskPct / 100)) stopRef = Math.max(0.01, lowest);
  } else parts.push(`Stop below ${usd(entry)}`);
  if (goal.minRewardRisk != null) {
    const s = stopRef ?? Math.round(entry * 95) / 100;
    const target = goal.minRewardRisk === 2 ? minTarget(entry, s) : Math.ceil((entry + goal.minRewardRisk * (entry - s)) * 100 - 1e-7) / 100;
    parts.push(`target at ${usd(target)} or more`);
  }
  return { correct: ok, expected: parts.join(" and ") };
}

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export function grade(ex: GradedExercise, r: Response): GradeResult {
  if (!r || r.kind !== ex.kind) return { correct: false, expected: expectedOf(ex) };
  switch (ex.kind) {
    case "choice":
      return { correct: (r as Extract<Response, { kind: "choice" }>).index === ex.answer, expected: expectedOf(ex) };
    case "true-false":
      return { correct: (r as Extract<Response, { kind: "true-false" }>).value === ex.answer, expected: expectedOf(ex) };
    case "chart-spot":
      return { correct: (r as Extract<Response, { kind: "chart-spot" }>).region === ex.answer, expected: expectedOf(ex) };
    case "order":
      return { correct: sameList((r as Extract<Response, { kind: "order" }>).items ?? [], ex.items), expected: expectedOf(ex) };
    case "match": {
      const m = r as Extract<Response, { kind: "match" }>;
      const want = new Map(ex.pairs.map(([t, d]) => [t, d] as const));
      const got = m.pairs ?? [];
      const allRight = got.length === want.size && new Set(got.map((p) => p[0])).size === want.size && got.every(([t, d]) => want.get(t) === d);
      return { correct: allRight && !(m.wrongTries > 0), expected: expectedOf(ex) };
    }
    case "number": {
      const v = Number((r as Extract<Response, { kind: "number" }>).value);
      const ans = numberAnswer(ex.formula);
      return { correct: Number.isFinite(v) && Number.isFinite(ans) && Math.abs(v - ans) <= Math.max(0, ex.tolerance || 0) + EPS, expected: formatNumber(ex, ans) };
    }
    case "mini-trade":
      return gradeMiniTrade(ex, r as Extract<Response, { kind: "mini-trade" }>);
  }
}

/** The right answer in words, for the "Not quite" sheet. */
export function expectedOf(ex: GradedExercise): string {
  switch (ex.kind) {
    case "choice":
      return ex.options[ex.answer] ?? "";
    case "true-false":
      return ex.answer ? "True" : "False";
    case "chart-spot":
      return ex.regions.find((x) => x.id === ex.answer)?.label ?? "";
    case "order":
      return ex.items.join(", then ");
    case "match":
      return ex.pairs.map(([t, d]) => `${t}: ${d}`).join("; ");
    case "number":
      return formatNumber(ex, numberAnswer(ex.formula));
    case "mini-trade":
      return gradeMiniTrade(ex, { kind: "mini-trade" }).expected;
  }
}

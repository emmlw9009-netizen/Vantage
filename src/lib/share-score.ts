import { TICKER_MAP } from "./market-data";

/** Share cards carry the process score only: no P&L, no returns. Query values are validated before anything renders. */
export interface ShareScore {
  score: number;
  label: string;
  symbol: string;
  side: "buy" | "sell";
}

export const SHARE_LABELS = ["Disciplined", "Solid", "Needs work", "High risk"] as const;
export const SHARE_DISCLAIMER = "Simulated trade. Educational only, not investment advice.";

export function shareScorePath(s: ShareScore) {
  const q = new URLSearchParams({ s: String(Math.round(s.score)), l: s.label, sym: s.symbol, side: s.side });
  return `/share/score?${q.toString()}`;
}

type Param = string | string[] | undefined;
const one = (v: Param) => (Array.isArray(v) ? v[0] : v);

/**
 * Validates a share link. `valid` is false for a missing or out-of-range score (including the bare /share/score):
 * pages then show a neutral "what is a process score" card with no number, never an invented one.
 * The label is always derived from the score, so a crafted link cannot show a mismatch, and the symbol must be one of
 * the simulator's tickers (anything else drops the symbol line).
 */
export function parseShareScore(sp: Record<string, Param>): ShareScore & { valid: boolean; knownSymbol: boolean } {
  const raw = (one(sp.s) ?? "").trim();
  const n = /^\d{1,3}$/.test(raw) ? Number(raw) : NaN;
  const valid = Number.isInteger(n) && n >= 0 && n <= 100;
  const score = valid ? n : 0;
  const label = score >= 85 ? "Disciplined" : score >= 70 ? "Solid" : score >= 50 ? "Needs work" : "High risk";
  const sym = (one(sp.sym) ?? "").trim();
  const knownSymbol = Object.prototype.hasOwnProperty.call(TICKER_MAP, sym);
  const side = one(sp.side) === "sell" ? "sell" : "buy";
  return { score, label, symbol: knownSymbol ? sym : "", side, valid, knownSymbol };
}

/** "Bought NVDA", or "A simulated buy" when the link carries no known symbol. */
export const tradeLine = (c: { side: "buy" | "sell"; symbol: string }) => (c.symbol ? `${c.side === "buy" ? "Bought" : "Sold"} ${c.symbol}` : `A simulated ${c.side}`);

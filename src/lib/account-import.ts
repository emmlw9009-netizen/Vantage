import { LESSON_MAP, MISSIONS, type MissionId } from "./course";
import { TICKER_MAP } from "./market-data";

/**
 * First-sign-in import of the browser's progress (docs/backend/research-report.md section 8.4), the part that decides
 * what may be stored. Pure, so scripts/verify.cjs tests it with hostile input.
 *
 * Anyone can edit their own localStorage, so nothing is trusted:
 *   - every field is type-checked, capped and bounded; unknown symbols, lessons and missions are dropped;
 *   - cash, positions and realized P&L are RECOMPUTED by replaying the trades in time order with the same fill math as
 *     the app's store (src/store/app.ts `fill`): a buy the cash couldn't pay for, or a sell of shares not held, is
 *     dropped, and the stored cash is never read;
 *   - lesson XP is recomputed from the course rules (50 for a lesson, 25 more for a perfect quiz);
 *   - imported trades are never ranked (the database also forces this), and the user's own posts come in as private;
 *   - seeded demo members' posts are never imported, only the user's own ("me").
 * The result goes to the database function public.import_local_state, which writes it in one transaction, once.
 */
export const STARTING_BALANCE = 100_000;
export const LIMITS = { trades: 5000, orders: 5000, chat: 200, posts: 200, thesis: 2000, chatChars: 8000, postChars: 2000, flags: 20 } as const;
const EARLIEST = Date.UTC(2024, 0, 1);

export interface ImportPayload {
  displayName: string | null;
  portfolio: { cash: number; startingBalance: number };
  positions: { symbol: string; qty: number; avgCost: number; openedAt: string }[];
  orders: { clientId: string; symbol: string; side: "buy" | "sell"; type: "market" | "limit" | "stop"; role: Role; qty: number; limitPrice: number | null; stopPrice: number | null; status: "open" | "filled" | "cancelled"; fillPrice: number | null; placedAt: string; filledAt: string | null }[];
  trades: { clientId: string; orderClientId: string | null; symbol: string; side: "buy" | "sell"; role: Role; qty: number; price: number; at: string; realizedPnl: number | null; stopLoss: number | null; takeProfit: number | null; thesis: string | null; score: number; flags: { id: string; tone: string; title: string }[] }[];
  lessons: { lessonId: string; quiz: number; completedAt: string; xp: number }[];
  missions: { missionId: string; progress: number; completedAt: string }[];
  chat: { clientId: string; role: "user" | "assistant"; content: string; at: string }[];
  posts: { clientId: string; kind: "idea" | "question" | "win" | "lesson"; body: string; symbol: string | null; at: string }[];
}

export interface ImportSummary {
  trades: number;
  lessons: number;
  missions: number;
  chat: number;
  posts: number;
  /** Items that failed validation or the replay and will not be imported. */
  dropped: number;
}

type Role = "entry" | "stop-loss" | "take-profit" | "exit";
const ROLES = new Set<Role>(["entry", "stop-loss", "take-profit", "exit"]);
const KINDS = new Set(["idea", "question", "win", "lesson"]);

const isRec = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const id = (v: unknown): string | null => (typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : null);
const sym = (v: unknown): string | null => (typeof v === "string" && TICKER_MAP[v] ? v : null);
const pos = (v: unknown, max: number): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max ? v : null);
const optPos = (v: unknown, max: number): number | null => (v == null ? null : pos(v, max));
const when = (v: unknown, now: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= EARLIEST && v <= now + 86_400_000 ? v : null);
const iso = (ms: number) => new Date(ms).toISOString();
/** Text without control characters (keeps newlines and tabs), trimmed and capped. */
const text = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  return t ? t.slice(0, max) : null;
};
const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

/** Reads the app store's persisted value: either the raw `sp-app` JSON ({state, version}) or the state itself. */
export function appStateOf(input: unknown): Record<string, unknown> | null {
  if (!isRec(input)) return null;
  if (isRec(input.state)) return input.state;
  return input;
}

export function buildImport(input: unknown, now = Date.now()): { payload: ImportPayload; summary: ImportSummary } | null {
  const s = appStateOf(input);
  if (!s) return null;
  let dropped = 0;

  const profile = isRec(s.profile) ? s.profile : {};
  const displayName = text(profile.name, 40);

  // orders: shape only (they don't move money themselves; fills are the trades)
  const orders: ImportPayload["orders"] = [];
  const orderIds = new Set<string>();
  for (const o of (Array.isArray(s.orders) ? s.orders : []).slice(-LIMITS.orders)) {
    if (!isRec(o)) {
      dropped++;
      continue;
    }
    const clientId = id(o.id);
    const symbol = sym(o.symbol);
    const qty = pos(o.qty, 1e7);
    const placed = when(o.createdAt, now);
    const side = o.side === "buy" || o.side === "sell" ? o.side : null;
    const type = o.type === "market" || o.type === "limit" || o.type === "stop" ? o.type : null;
    const status = o.status === "open" || o.status === "filled" || o.status === "cancelled" ? o.status : null;
    const role = ROLES.has(o.role as Role) ? (o.role as Role) : "entry";
    if (!clientId || !symbol || !qty || !placed || !side || !type || !status || orderIds.has(clientId)) {
      dropped++;
      continue;
    }
    orderIds.add(clientId);
    const filled = status === "filled" ? when(o.filledAt, now) : null;
    orders.push({ clientId, symbol, side, type, role, qty, limitPrice: optPos(o.limitPrice, 1e6), stopPrice: optPos(o.stopPrice, 1e6), status, fillPrice: status === "filled" ? optPos(o.fillPrice, 1e6) : null, placedAt: iso(placed), filledAt: filled ? iso(filled) : null });
  }

  // trades: validate, then replay in time order with the store's own fill math
  type T = { clientId: string; orderId: string | null; symbol: string; side: "buy" | "sell"; role: Role; qty: number; price: number; at: number; stopLoss: number | null; takeProfit: number | null; thesis: string | null; score: number; flags: { id: string; tone: string; title: string }[] };
  const seen = new Set<string>();
  const candidates: T[] = [];
  for (const t of (Array.isArray(s.trades) ? s.trades : []).slice(0, LIMITS.trades)) {
    if (!isRec(t)) {
      dropped++;
      continue;
    }
    const clientId = id(t.id);
    const symbol = sym(t.symbol);
    const qty = pos(t.qty, 1e7);
    const price = pos(t.price, 1e6);
    const at = when(t.at, now);
    const side = t.side === "buy" || t.side === "sell" ? t.side : null;
    if (!clientId || !symbol || !qty || !price || !at || !side || seen.has(clientId)) {
      dropped++;
      continue;
    }
    seen.add(clientId);
    const score = typeof t.score === "number" && Number.isFinite(t.score) ? Math.min(100, Math.max(0, Math.round(t.score))) : 0;
    const flags = (Array.isArray(t.flags) ? t.flags : [])
      .filter(isRec)
      .slice(0, LIMITS.flags)
      .map((f) => ({ id: text(f.id, 60) ?? "", tone: text(f.tone, 20) ?? "", title: text(f.title, 200) ?? "" }))
      .filter((f) => f.id && f.title);
    const orderId = id(t.orderId);
    candidates.push({ clientId, orderId: orderId && orderIds.has(orderId) ? orderId : null, symbol, side, role: ROLES.has(t.role as Role) ? (t.role as Role) : "entry", qty, price, at, stopLoss: optPos(t.stopLoss, 1e6), takeProfit: optPos(t.takeProfit, 1e6), thesis: text(t.thesis, LIMITS.thesis), score, flags });
  }
  candidates.sort((a, b) => a.at - b.at);

  let cash = STARTING_BALANCE;
  const held = new Map<string, { qty: number; avgCost: number; openedAt: number }>();
  const trades: ImportPayload["trades"] = [];
  for (const t of candidates) {
    const p = held.get(t.symbol);
    let qty = t.qty;
    let realizedPnl: number | null = null;
    if (t.side === "buy") {
      const cost = qty * t.price;
      if (cost > cash + 1e-6) {
        dropped++;
        continue;
      }
      cash -= cost;
      if (p) held.set(t.symbol, { ...p, qty: p.qty + qty, avgCost: (p.avgCost * p.qty + cost) / (p.qty + qty) });
      else held.set(t.symbol, { qty, avgCost: t.price, openedAt: t.at });
    } else {
      if (!p || p.qty <= 0) {
        dropped++;
        continue;
      }
      qty = Math.min(qty, p.qty);
      cash += qty * t.price;
      realizedPnl = (t.price - p.avgCost) * qty;
      const left = p.qty - qty;
      if (left <= 1e-9) held.delete(t.symbol);
      else held.set(t.symbol, { ...p, qty: left });
    }
    trades.push({ clientId: t.clientId, orderClientId: t.orderId, symbol: t.symbol, side: t.side, role: t.role, qty: round(qty, 6), price: round(t.price, 4), at: iso(t.at), realizedPnl: realizedPnl == null ? null : round(realizedPnl, 2), stopLoss: t.stopLoss, takeProfit: t.takeProfit, thesis: t.thesis, score: t.score, flags: t.flags });
  }
  const positions = [...held.entries()].map(([symbol, p]) => ({ symbol, qty: round(p.qty, 6), avgCost: round(p.avgCost, 4), openedAt: iso(p.openedAt) })).filter((p) => p.qty > 0 && p.avgCost > 0);

  const lessons: ImportPayload["lessons"] = [];
  if (isRec(s.completedLessons)) {
    for (const [slug, v] of Object.entries(s.completedLessons)) {
      const at = isRec(v) ? when(v.at, now) : null;
      if (!LESSON_MAP[slug] || !at || !isRec(v)) {
        dropped++;
        continue;
      }
      const quiz = typeof v.quiz === "number" && Number.isFinite(v.quiz) ? Math.min(1, Math.max(0, v.quiz)) : 0;
      lessons.push({ lessonId: slug, quiz: Math.round(quiz * 100), completedAt: iso(at), xp: 50 + (quiz === 1 ? 25 : 0) });
    }
  }

  const missions: ImportPayload["missions"] = [];
  if (isRec(s.missions)) {
    for (const [mid, v] of Object.entries(s.missions)) {
      const at = when(v, now);
      if (!(mid in MISSIONS) || !at) {
        dropped++;
        continue;
      }
      missions.push({ missionId: MISSIONS[mid as MissionId].id, progress: 1, completedAt: iso(at) });
    }
  }

  const chat: ImportPayload["chat"] = [];
  const chatSeen = new Set<string>();
  for (const m of (Array.isArray(s.chat) ? s.chat : []).slice(-LIMITS.chat)) {
    const clientId = isRec(m) ? id(m.id) : null;
    const at = isRec(m) ? when(m.at, now) : null;
    const content = isRec(m) ? text(m.content, LIMITS.chatChars) : null;
    const role = isRec(m) && (m.role === "user" || m.role === "assistant") ? m.role : null;
    if (!clientId || !at || !content || !role || chatSeen.has(clientId)) {
      dropped++;
      continue;
    }
    chatSeen.add(clientId);
    chat.push({ clientId, role, content, at: iso(at) });
  }

  const posts: ImportPayload["posts"] = [];
  const postSeen = new Set<string>();
  for (const p of (Array.isArray(s.posts) ? s.posts : []).slice(0, LIMITS.posts)) {
    if (!isRec(p) || p.authorId !== "me") continue; // demo members' posts are not the user's: never imported
    const clientId = id(p.id);
    const at = when(p.at, now);
    const body = text(p.body, LIMITS.postChars);
    const kind = KINDS.has(p.kind as string) ? (p.kind as ImportPayload["posts"][number]["kind"]) : "idea";
    if (!clientId || !at || !body || postSeen.has(clientId)) {
      dropped++;
      continue;
    }
    postSeen.add(clientId);
    posts.push({ clientId, kind, body, symbol: sym(p.symbol), at: iso(at) });
  }

  const payload: ImportPayload = { displayName, portfolio: { cash: round(Math.max(0, cash), 2), startingBalance: STARTING_BALANCE }, positions, orders, trades, lessons, missions, chat, posts };
  return { payload, summary: { trades: trades.length, lessons: lessons.length, missions: missions.length, chat: chat.length, posts: posts.length, dropped } };
}

"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { analyzeTrade, Flag, PortfolioContext } from "@/lib/analysis";
import { uid, usd } from "@/lib/format";
import { expectedFill, marketFillPrice } from "@/lib/pricing";
import { FREE_TRADES_PER_DAY, canPreviewInTestMode, coachGate, orderGate, planOf, stampToday, usedToday, type PlanId, type PlanSource, type UsageStamp } from "@/lib/plans";
import { addXpEvents, DEFAULT_GAME, migrateV1, reconcile, sanitizeGame, settleCache, settleHeartLoss, settleMission, settleSession, settleTrades, type EngineCtx, type EngineState, type Patch } from "@/lib/game/engine";
import { DAILY_GOALS, lessonNodeIds, nodeXp, pathStatus, totalXp } from "@/lib/game/rules";
import type { GameActions, GameState, SessionOutcome, XpEvent } from "@/lib/game/types";
import { useMarket } from "./market";
import { useToast } from "./toast";
import { guardActions, guardedStorage } from "./sync";

export const STARTING_CASH = 100_000;

export interface Position {
  symbol: string;
  qty: number;
  avgCost: number;
  openedAt: number;
}

export type OrderType = "market" | "limit" | "stop";
export type OrderRole = "entry" | "stop-loss" | "take-profit" | "exit";

export interface Order {
  id: string;
  symbol: string;
  side: "buy" | "sell";
  type: OrderType;
  qty: number;
  limitPrice?: number;
  stopPrice?: number;
  status: "open" | "filled" | "cancelled";
  role: OrderRole;
  createdAt: number;
  filledAt?: number;
  fillPrice?: number;
  thesis?: string;
  stopLoss?: number;
  takeProfit?: number;
  groupId?: string; // bracket legs share a group (one-cancels-other)
  /** Why part of this order was not carried out (e.g. a stop that ended up above the fill price). */
  note?: string;
}

export interface CoachReview {
  headline: string;
  summary: string;
  didWell: string[];
  improve: string[];
  nextStep: string;
  source: "ai" | "rules";
}

export interface Trade {
  id: string;
  orderId: string;
  symbol: string;
  side: "buy" | "sell";
  qty: number;
  price: number;
  at: number;
  role: OrderRole;
  thesis?: string;
  stopLoss?: number;
  takeProfit?: number;
  realizedPnl?: number;
  score: number;
  flags: Flag[];
  metrics: Record<string, number | undefined>;
  reviewStatus: "pending" | "done" | "error";
  review?: CoachReview;
}

export interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  at: number;
  /** Written while nothing could be sent to the AI provider. Never part of the history sent later. */
  local?: boolean;
}

export interface Post {
  id: string;
  authorId: string;
  kind: "idea" | "question" | "win" | "lesson";
  body: string;
  symbol?: string;
  tradeId?: string;
  at: number;
  likes: number;
}

export interface Comment {
  id: string;
  authorId: string;
  body: string;
  at: number;
}

export interface Profile {
  name: string;
  handle: string;
  experience: "new" | "some" | "experienced";
  goal: "learn" | "long-term" | "active";
  onboarded: boolean;
  /** Clickwrap record: which terms version was accepted and when (ISO string). */
  consent?: { version: string; acceptedAt: string };
  /** ISO time the user saw the AI data notice (only shown when the AI coach is on). */
  aiNoticeAt?: string;
  /** Invite code from a ?ref= link, stored once. No rewards yet. */
  referredBy?: string;
  /** Membership plan. Read it through planOf()/usePlan(): anything unknown is Free. Written only by setPlan(). */
  plan?: PlanId;
  /** ISO time of the last plan change. */
  planChangedAt?: string;
  /** "test": a free test-mode preview (payments not live). "server": set by the payment server (Task 11). */
  planSource?: PlanSource;
}

/**
 * Today's usage on the daily-limited features, as logs of stamps (one per order placed / coach message sent).
 * A log, not a number: two tabs merge their logs by id (store/merge.ts), so no increment is ever lost or doubled, and
 * "today" is decided by each stamp's local date, so the count resets at local midnight without any timer.
 */
export interface Usage {
  tradeLog: UsageStamp[];
  coachLog: UsageStamp[];
}

interface AppState extends GameState, GameActions {
  profile: Profile;
  cash: number;
  positions: Record<string, Position>;
  orders: Order[];
  trades: Trade[];
  equityHistory: { t: number; v: number }[];
  watchlist: string[];
  // learning. `xp` is kept for compatibility but is ALWAYS totalXp(xpLog): every write recomputes it (and merge.ts after
  // a cross-tab merge). The game fields (xpLog, nodes, hearts, freezes, league…) come from GameState (lib/game/types.ts).
  xp: number;
  completedLessons: Record<string, { at: number; quiz: number }>;
  missions: Record<string, number>;
  activeDays: string[];
  // community
  posts: Post[];
  liked: Record<string, boolean>;
  comments: Record<string, Comment[]>;
  /** Posts and comments the user reported. They are hidden for this user. */
  reported: Record<string, true>;
  following: Record<string, boolean>;
  // coach
  chat: ChatMsg[];
  // membership
  usage: Usage;

  setProfile: (p: Partial<Profile>) => void;
  placeOrder: (o: {
    symbol: string;
    side: "buy" | "sell";
    type: OrderType;
    qty: number;
    limitPrice?: number;
    stopPrice?: number;
    thesis?: string;
    stopLoss?: number;
    takeProfit?: number;
  }) => { ok: boolean; error?: string; tradeId?: string; orderId?: string; code?: "limit" };
  cancelOrder: (id: string) => void;
  processPrices: (prices: Record<string, number>) => string[];
  setReview: (tradeId: string, review: CoachReview | null) => void;
  toggleWatch: (symbol: string) => void;
  /**
   * The old lesson page's quiz (until T4b retires it): marks the lesson's nodes done with first-completion node XP
   * (20, +5 for a perfect quiz) and records the lesson. The retired 50/25 lesson bonus is gone.
   */
  completeLesson: (slug: string, quiz: number) => void;
  /** Records a mission once, with its course.ts XP as the event `mission:<id>` (the xp argument is ignored). */
  completeMission: (id: string, xp?: number) => void;
  /** Test hook only (window.__vantageTest.game.seed): replaces game fields, keeping xp = totalXp(xpLog). */
  seedGame: (p: Partial<GameState>) => void;
  addPost: (p: Omit<Post, "id" | "at" | "likes" | "authorId">) => string;
  toggleLike: (postId: string) => void;
  reportItem: (id: string) => void;
  unreportItem: (id: string) => void;
  addComment: (postId: string, body: string, authorId?: string) => void;
  toggleFollow: (userId: string) => void;
  pushChat: (m: Omit<ChatMsg, "id" | "at">) => string;
  updateChat: (id: string, content: string) => void;
  clearChat: () => void;
  resetAccount: () => void;
  /** Change the plan. Test-mode previews and cancels go through here today; the payment server later (source "server"). */
  setPlan: (plan: PlanId, source?: PlanSource) => boolean;
  /** Records one coach message against today's allowance. Refuses (and records nothing) when a Free user is at the limit. */
  noteCoachMessage: () => { ok: boolean };
}

const today = () => new Date().toISOString().slice(0, 10);

function equityOf(cash: number, positions: Record<string, Position>, prices: Record<string, number>) {
  let v = cash;
  for (const p of Object.values(positions)) v += p.qty * (prices[p.symbol] ?? p.avgCost);
  return v;
}

export const ME = "me";

const freshAccount = () => ({
  cash: STARTING_CASH,
  positions: {} as Record<string, Position>,
  orders: [] as Order[],
  trades: [] as Trade[],
  equityHistory: [{ t: Date.now(), v: STARTING_CASH }],
});

/** Outcomes this tab already returned, by session id (or cache:<nodeId>), so a repeated call returns the same result. */
const outcomes = new Map<string, SessionOutcome>();

const GAME_KEYS = ["xpLog", "nodes", "heartLog", "freezeLog", "dailyGoal", "achievements", "mistakes", "league", "gameSettings"] as const;
const pickGame = (s: GameState): Record<string, unknown> => Object.fromEntries(GAME_KEYS.map((k) => [k, s[k]]));

export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      const ctxOf = (s: AppState): EngineCtx => ({ plan: planOf(s.profile.plan), now: Date.now(), trades: s.trades, positions: s.positions, chat: s.chat });
      /** Applies an engine patch; any write of xpLog carries xp = totalXp(xpLog). */
      const apply = (patch: Patch) => {
        if (!Object.keys(patch).length) return;
        const p = { ...patch } as Partial<AppState>;
        if (patch.xpLog) p.xp = totalXp(patch.xpLog);
        set(p);
      };
      /** Execute a fill against state. Returns the new trade id. */
      const fill = (order: Order, price: number): string | undefined => {
        const s = get();
        const { prices, prevClose } = useMarket.getState();
        const positions = { ...s.positions };
        let cash = s.cash;
        const pos = positions[order.symbol];
        let qty = order.qty;
        let realizedPnl: number | undefined;
        let heldMs: number | undefined;

        if (order.side === "buy") {
          const cost = qty * price;
          if (cost > cash + 1e-6) return undefined;
          cash -= cost;
          if (pos) {
            const newQty = pos.qty + qty;
            positions[order.symbol] = { ...pos, qty: newQty, avgCost: (pos.avgCost * pos.qty + cost) / newQty };
          } else {
            positions[order.symbol] = { symbol: order.symbol, qty, avgCost: price, openedAt: Date.now() };
          }
        } else {
          if (!pos || pos.qty <= 0) return undefined;
          qty = Math.min(qty, pos.qty);
          cash += qty * price;
          realizedPnl = (price - pos.avgCost) * qty;
          heldMs = Date.now() - pos.openedAt;
          const left = pos.qty - qty;
          if (left <= 0) delete positions[order.symbol];
          else positions[order.symbol] = { ...pos, qty: left };
        }

        const ctx: PortfolioContext = {
          equity: equityOf(s.cash, s.positions, prices),
          cash: s.cash,
          positions: s.positions,
          prices,
          prevClose,
          recentTradeCount: s.trades.filter((t) => Date.now() - t.at < 10 * 60_000 && t.role === "entry").length + (order.role === "entry" ? 1 : 0),
        };
        const analysis = analyzeTrade(
          { side: order.side, symbol: order.symbol, qty, price, thesis: order.thesis, stopLoss: order.stopLoss, takeProfit: order.takeProfit, role: order.role, realizedPnl, heldMs },
          ctx,
        );

        const trade: Trade = {
          id: uid(),
          orderId: order.id,
          symbol: order.symbol,
          side: order.side,
          qty,
          price,
          at: Date.now(),
          role: order.role,
          thesis: order.thesis,
          stopLoss: order.stopLoss,
          takeProfit: order.takeProfit,
          realizedPnl,
          score: analysis.score,
          flags: analysis.flags,
          metrics: analysis.metrics,
          reviewStatus: "pending",
        };

        let orders = s.orders.map((o) => (o.id === order.id ? { ...o, status: "filled" as const, filledAt: Date.now(), fillPrice: price, qty } : o));

        // bracket legs for new buys, validated against the ACTUAL fill price. A leg that cannot be valid is never dropped silently.
        if (order.side === "buy") {
          const groupId = uid();
          const notes: string[] = [];
          if (order.stopLoss) {
            if (order.stopLoss < price) {
              orders.push({ id: uid(), symbol: order.symbol, side: "sell", type: "stop", qty, stopPrice: order.stopLoss, status: "open", role: "stop-loss", createdAt: Date.now(), groupId });
            } else {
              notes.push(`Stop-loss at ${usd(order.stopLoss)} was cancelled: it is at or above the ${usd(price)} fill, so it would sell immediately.`);
            }
          }
          if (order.takeProfit) {
            if (order.takeProfit > price) {
              orders.push({ id: uid(), symbol: order.symbol, side: "sell", type: "limit", qty, limitPrice: order.takeProfit, status: "open", role: "take-profit", createdAt: Date.now(), groupId });
            } else {
              notes.push(`Take-profit at ${usd(order.takeProfit)} was cancelled: it is at or below the ${usd(price)} fill.`);
            }
          }
          if (notes.length) {
            const note = notes.join(" ");
            orders = orders.map((o) => (o.id === order.id ? { ...o, note } : o));
            useToast.getState().push({ title: `${order.symbol} filled without ${notes.length > 1 ? "its exit legs" : order.stopLoss && order.stopLoss >= price ? "a stop-loss" : "a take-profit"}`, body: note, tone: "risk", href: "/dashboard" });
          }
        } else {
          // one-cancels-other; also cancel any sell legs that exceed what is left
          const remaining = positions[order.symbol]?.qty ?? 0;
          orders = orders.map((o) => {
            if (o.status !== "open" || o.symbol !== order.symbol || o.side !== "sell") return o;
            if (order.groupId && o.groupId === order.groupId) return { ...o, status: "cancelled" as const };
            if (remaining <= 0) return { ...o, status: "cancelled" as const };
            if (o.qty > remaining) return { ...o, qty: remaining };
            return o;
          });
        }

        const equity = equityOf(cash, positions, prices);
        const trades = [trade, ...s.trades].slice(0, 500);
        // process XP (§11.2) in the same write as the fill: entry buys only, first 3 a day, never for price or P&L
        const xpPatch = settleTrades(s, trades, Date.now());
        set({
          cash,
          positions,
          orders,
          trades,
          equityHistory: [...s.equityHistory, { t: Date.now(), v: equity }].slice(-3000),
          activeDays: s.activeDays.includes(today()) ? s.activeDays : [...s.activeDays, today()],
          ...(xpPatch.xpLog !== s.xpLog ? { xpLog: xpPatch.xpLog, xp: totalXp(xpPatch.xpLog), freezeLog: xpPatch.freezeLog } : {}),
        });
        return trade.id;
      };

      const api: AppState = {
        profile: { name: "", handle: "", experience: "new", goal: "learn", onboarded: false, plan: "free" },
        ...freshAccount(),
        watchlist: ["SPY", "AAPL", "NVDA", "MSFT", "TSLA"],
        xp: 0,
        ...DEFAULT_GAME,
        completedLessons: {},
        missions: {},
        activeDays: [],
        posts: [],
        liked: {},
        comments: {},
        reported: {},
        following: {},
        chat: [],
        usage: { tradeLog: [], coachLog: [] },

        setProfile: (p) => set((s) => ({ profile: { ...s.profile, ...p } })),

        placeOrder: (input) => {
          const s = get();
          const price = useMarket.getState().prices[input.symbol];
          if (!price) return { ok: false, error: "There is no simulated price for that symbol. Pick a stock from Markets." };
          const qty = Math.floor(input.qty);
          if (!Number.isFinite(qty) || qty <= 0) return { ok: false, error: "Enter a whole number of shares, such as 10." };
          if (input.side === "buy") {
            // cash is checked at the price we would really pay: the slipped quote for market orders, the limit for limit orders
            const trigger = input.limitPrice;
            const cashRef = input.type === "limit" && trigger ? Math.max(trigger, expectedFill("buy", "market", price)) : expectedFill("buy", input.type, price, trigger);
            if (qty * cashRef > s.cash) return { ok: false, error: `Not enough cash. You can afford ${Math.floor(s.cash / cashRef)} shares.` };
            // exits are checked against where the order will actually fill (a limit above the market fills at the market)
            const fillRef = expectedFill("buy", input.type, price, trigger);
            if (input.stopLoss && input.stopLoss >= fillRef) return { ok: false, error: `Your stop-loss must be below ${usd(fillRef)}, the price this order would fill at.` };
            if (input.takeProfit && input.takeProfit <= fillRef) return { ok: false, error: `Your take-profit must be above ${usd(fillRef)}, the price this order would fill at.` };
          } else {
            const held = s.positions[input.symbol]?.qty ?? 0;
            if (qty > held) return { ok: false, error: held ? `You only hold ${held} shares.` : `You don't own any ${input.symbol}.` };
          }
          if (input.type !== "market" && !(input.limitPrice || input.stopPrice)) return { ok: false, error: "Enter a trigger price. A limit or stop order waits for that price before it fills." };
          // Daily limit (lib/plans.ts). Checked here, inside the cross-tab write lock the ticket holds, so two tabs can never
          // together place more than the Free allowance: each sees the other's stamps before it decides.
          const gate = orderGate(planOf(s.profile.plan), input.side, usedToday(s.usage?.tradeLog));
          if (!gate.allowed) return { ok: false, code: "limit", error: `You've placed ${FREE_TRADES_PER_DAY} trades today, the Free limit. Selling to close a position still works.` };

          const order: Order = {
            id: uid(),
            symbol: input.symbol,
            side: input.side,
            type: input.type,
            qty,
            limitPrice: input.limitPrice,
            stopPrice: input.stopPrice,
            status: "open",
            role: input.side === "buy" ? "entry" : "exit",
            createdAt: Date.now(),
            thesis: input.thesis?.trim().slice(0, 1000) || undefined,
            stopLoss: input.side === "buy" ? input.stopLoss : undefined,
            takeProfit: input.side === "buy" ? input.takeProfit : undefined,
          };
          set({ orders: [order, ...s.orders] });
          // every order the user places counts once it is accepted; automatic bracket exits are filled elsewhere and never count
          const count = () => {
            if (gate.counts) set((st) => ({ usage: { ...st.usage, tradeLog: stampToday(st.usage?.tradeLog, order.id) } }));
          };
          if (order.type === "market") {
            // tiny slippage so market orders feel real
            const tradeId = fill(order, marketFillPrice(order.side, price));
            if (!tradeId) {
              set((st) => ({ orders: st.orders.map((o) => (o.id === order.id ? { ...o, status: "cancelled" as const } : o)) }));
              return { ok: false, error: "The order was not filled. Check your cash and shares, then try again." };
            }
            count();
            return { ok: true, tradeId, orderId: order.id };
          }
          count();
          return { ok: true, orderId: order.id };
        },

        cancelOrder: (id) => set((s) => ({ orders: s.orders.map((o) => (o.id === id && o.status === "open" ? { ...o, status: "cancelled" as const } : o)) })),

        processPrices: (prices) => {
          const filled: string[] = [];
          const open = get().orders.filter((o) => o.status === "open");
          for (const o of open) {
            const cur = get().orders.find((x) => x.id === o.id);
            if (!cur || cur.status !== "open") continue; // may have been cancelled by an OCO sibling
            const p = prices[o.symbol];
            if (!p) continue;
            let trigger = false;
            if (o.type === "limit") trigger = o.side === "buy" ? p <= (o.limitPrice ?? 0) : p >= (o.limitPrice ?? Infinity);
            if (o.type === "stop") trigger = o.side === "sell" ? p <= (o.stopPrice ?? 0) : p >= (o.stopPrice ?? Infinity);
            if (trigger) {
              const id = fill(o, p);
              if (id) filled.push(id);
              else {
                const why = o.side === "buy" ? "not enough cash" : "no shares left to sell";
                set((s) => ({ orders: s.orders.map((x) => (x.id === o.id ? { ...x, status: "cancelled" as const, note: `Cancelled: ${why}.` } : x)) }));
                useToast.getState().push({ title: `${o.symbol} order cancelled`, body: `Your ${o.type} ${o.side} could not fill: ${why}.`, tone: "warn", href: "/dashboard" });
              }
            }
          }
          // equity snapshot every ~10s
          const s = get();
          const last = s.equityHistory[s.equityHistory.length - 1];
          if (!last || Date.now() - last.t > 10_000) {
            set({ equityHistory: [...s.equityHistory, { t: Date.now(), v: equityOf(s.cash, s.positions, prices) }].slice(-3000) });
          }
          return filled;
        },

        setReview: (tradeId, review) =>
          set((s) => ({
            trades: s.trades.map((t) => (t.id === tradeId ? { ...t, review: review ?? t.review, reviewStatus: review ? "done" : "error" } : t)),
          })),

        toggleWatch: (symbol) =>
          set((s) => ({ watchlist: s.watchlist.includes(symbol) ? s.watchlist.filter((x) => x !== symbol) : [...s.watchlist, symbol] })),

        completeLesson: (slug, quiz) =>
          set((s) => {
            const now = Date.now();
            const q = Number.isFinite(quiz) ? Math.max(0, Math.min(1, quiz)) : 0;
            const perfect = q === 1;
            const nodes = { ...s.nodes };
            const events: XpEvent[] = [];
            for (const id of lessonNodeIds(slug)) {
              if (nodes[id]) continue;
              nodes[id] = { doneAt: now, perfect, accuracy: q, plays: 1 };
              events.push({ id: `node:${id}`, at: now, amount: nodeXp(true, false), source: "node", ref: `lesson-page:${slug}` });
              if (perfect) events.push({ id: `node-perfect:${id}`, at: now, amount: nodeXp(true, true) - nodeXp(true, false), source: "node-perfect", ref: `lesson-page:${slug}` });
            }
            const x = addXpEvents(s, events, now);
            const prevQuiz = s.completedLessons[slug]?.quiz ?? 0;
            return {
              nodes,
              xpLog: x.xpLog,
              freezeLog: x.freezeLog,
              xp: totalXp(x.xpLog),
              completedLessons: { ...s.completedLessons, [slug]: { at: s.completedLessons[slug]?.at ?? now, quiz: Math.max(q, prevQuiz) } },
              activeDays: s.activeDays.includes(today()) ? s.activeDays : [...s.activeDays, today()],
            };
          }),

        completeMission: (id) => {
          const s = get();
          const p = settleMission(s as unknown as EngineState, id, ctxOf(s));
          if (Object.keys(p).length) set(p as Partial<AppState>);
        },

        /* ───────── game mode (lib/game/engine.ts does the work; these apply its patches) ───────── */

        finishSession: (r) => {
          const done = r && typeof r.id === "string" ? outcomes.get(r.id) : undefined;
          if (done) return done;
          const s = get();
          const { patch, outcome } = settleSession(s as unknown as EngineState, r, ctxOf(s));
          apply(patch);
          if (r && typeof r.id === "string") outcomes.set(r.id, outcome);
          return outcome;
        },

        loseHeart: (exerciseId) => {
          const s = get();
          const log = settleHeartLoss(s, planOf(s.profile.plan), Date.now(), `miss:${String(exerciseId).slice(0, 80)}:${uid()}`);
          if (log) set({ heartLog: log });
        },

        openCache: (nodeId) => {
          const done = outcomes.get(`cache:${nodeId}`);
          if (done) return done;
          const s = get();
          const st = pathStatus(s, planOf(s.profile.plan))[nodeId];
          const { patch, outcome } = settleCache(s as unknown as EngineState, nodeId, ctxOf(s), st === "available" || st === "current");
          apply(patch);
          if (Object.keys(patch).length) outcomes.set(`cache:${nodeId}`, outcome);
          return outcome;
        },

        setDailyGoal: (g) => {
          if ((DAILY_GOALS as readonly number[]).includes(g)) set({ dailyGoal: g });
        },

        reconcileGame: (now) => {
          const s = get();
          const r = reconcile(s as unknown as EngineState, { ...ctxOf(s), now: Number.isFinite(now) ? (now as number) : Date.now() });
          apply(r.patch);
          return { freezesUsed: r.freezesUsed, ...(r.leagueResult ? { leagueResult: r.leagueResult } : {}) };
        },

        setGameSettings: (p) =>
          set((s) => ({
            gameSettings: {
              sound: typeof p.sound === "boolean" ? p.sound : s.gameSettings.sound,
              haptics: typeof p.haptics === "boolean" ? p.haptics : s.gameSettings.haptics,
              fewerCelebrations: typeof p.fewerCelebrations === "boolean" ? p.fewerCelebrations : s.gameSettings.fewerCelebrations,
            },
          })),

        markLeagueResultSeen: (weekId) => set((s) => (s.league.seenResultFor === weekId ? s : { league: { ...s.league, seenResultFor: weekId } })),

        seedGame: (p) =>
          set((s) => {
            const g = sanitizeGame({ ...pickGame(s), ...p });
            return { ...g, xp: totalXp(g.xpLog) };
          }),

        addPost: (p) => {
          const id = uid();
          set((s) => ({ posts: [{ ...p, id, at: Date.now(), likes: 0, authorId: ME }, ...s.posts] }));
          return id;
        },

        toggleLike: (postId) => set((s) => ({ liked: { ...s.liked, [postId]: !s.liked[postId] } })),

        addComment: (postId, body, authorId = ME) =>
          set((s) => ({
            comments: { ...s.comments, [postId]: [...(s.comments[postId] ?? []), { id: uid(), authorId, body, at: Date.now() }] },
          })),

        reportItem: (id) => set((s) => ({ reported: { ...s.reported, [id]: true } })),
        unreportItem: (id) =>
          set((s) => {
            const { [id]: _removed, ...rest } = s.reported;
            void _removed;
            return { reported: rest };
          }),

        toggleFollow: (userId) => set((s) => ({ following: { ...s.following, [userId]: !s.following[userId] } })),

        pushChat: (m) => {
          const id = uid();
          set((s) => ({ chat: [...s.chat, { ...m, id, at: Date.now() }].slice(-100) }));
          return id;
        },
        updateChat: (id, content) => set((s) => ({ chat: s.chat.map((c) => (c.id === id ? { ...c, content } : c)) })),
        clearChat: () => set({ chat: [] }),

        // The daily usage log stays: resetting the practice account is not a way around the Free limit.
        resetAccount: () => set({ ...freshAccount() }),

        setPlan: (plan, source = "test") => {
          const p = get().profile;
          if (source === "test" && !canPreviewInTestMode(p.planSource)) return false;
          set({ profile: { ...p, plan: planOf(plan), planChangedAt: new Date().toISOString(), planSource: source } });
          return true;
        },

        noteCoachMessage: () => {
          const s = get();
          if (!coachGate(planOf(s.profile.plan), usedToday(s.usage?.coachLog)).allowed) return { ok: false };
          set({ usage: { ...s.usage, coachLog: stampToday(s.usage?.coachLog, uid()) } });
          return { ok: true };
        },
      };
      // every action first catches up with other tabs, and is re-run if a write was refused
      return guardActions("sp-app", api);
    },
    {
      name: "sp-app",
      // v2: game mode. v1 blobs keep their XP as one "legacy" event and their finished lessons as done nodes.
      version: 2,
      storage: guardedStorage,
      // keep older blobs instead of discarding them; merge() below validates every field
      migrate: (state, version) => (version < 2 && state && typeof state === "object" ? migrateV1(state as Record<string, unknown>, Date.now()) : state) as AppState,
      merge: (persisted, current) => mergeApp(persisted, current),
    },
  ),
);

/** The current plan, normalised (unknown values are Free). Every gate reads the plan through this or planOf(). */
export function usePlan(): PlanId {
  return useApp((s) => planOf(s.profile.plan));
}

export function useEquity() {
  const cash = useApp((s) => s.cash);
  const positions = useApp((s) => s.positions);
  const prices = useMarket((s) => s.prices);
  return equityOf(cash, positions, prices);
}

export { equityOf };

// function declaration on purpose: persist hydrates while this module is still loading, so no const/TDZ
function isRec(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/** Validating merge: any malformed persisted field falls back to its default instead of crashing the app. */
function mergeApp(persisted: unknown, current: AppState): AppState {
  if (!isRec(persisted)) return current;
  const p = persisted;
  const out: Record<string, unknown> = { ...current };
  for (const k of ["orders", "equityHistory", "watchlist", "activeDays", "posts", "chat"] as const) if (Array.isArray(p[k])) out[k] = (p[k] as unknown[]).filter((x) => x != null);
  for (const k of ["completedLessons", "missions", "liked", "comments", "reported", "following"] as const) if (isRec(p[k])) out[k] = p[k];
  if (typeof p.cash === "number" && Number.isFinite(p.cash)) out.cash = p.cash;
  {
    // game mode: every field validated (malformed events dropped, unknown goal or tier back to the default), and xp is
    // always the sum of the XP log, never a separately stored number
    const g = sanitizeGame(p);
    Object.assign(out, g);
    out.xp = totalXp(g.xpLog);
  }
  if (isRec(p.profile)) {
    const prof = { ...current.profile, ...p.profile } as Profile;
    prof.plan = planOf(prof.plan);
    if (prof.planSource !== "test" && prof.planSource !== "server") delete prof.planSource;
    out.profile = prof;
  }
  {
    // usage logs: keep only well-formed stamps; anything else starts the day's count from what is valid
    const u = isRec(p.usage) ? p.usage : {};
    const clean = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is UsageStamp => isRec(x) && typeof x.id === "string" && Number.isFinite(x.at)) : []);
    out.usage = { tradeLog: clean(u.tradeLog), coachLog: clean(u.coachLog) };
  }
  if (isRec(p.positions)) {
    const pos: Record<string, Position> = {};
    for (const [sym, v] of Object.entries(p.positions)) {
      if (isRec(v) && Number.isFinite(v.qty) && (v.qty as number) > 0 && Number.isFinite(v.avgCost)) pos[sym] = { ...(v as unknown as Position), symbol: sym, openedAt: Number.isFinite(v.openedAt) ? (v.openedAt as number) : Date.now() };
    }
    out.positions = pos;
  }
  if (Array.isArray(p.trades)) {
    out.trades = (p.trades as unknown[]).filter(isRec).map((t) => ({ ...t, flags: Array.isArray(t.flags) ? t.flags : [], metrics: isRec(t.metrics) ? t.metrics : {} }));
  }
  return out as unknown as AppState;
}

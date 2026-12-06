"use client";

import { useEffect, useRef, useState } from "react";
import { useMarket } from "@/store/market";
import { useApp, equityOf } from "@/store/app";
import { useToast } from "@/store/toast";
import { isClockLeader, startClockElection, startCrossTabSync, withWriteLock } from "@/store/sync";
import { MISSIONS, MissionId } from "@/lib/course";
import { missionDone } from "@/lib/missions";
import { rulesReview } from "@/lib/offline-coach";
import { usd } from "@/lib/format";
import { scoreLabel } from "@/lib/analysis";
import { preflightChecks } from "@/lib/preflight";
import { analyzeTrade } from "@/lib/analysis";
import { tradeChecks } from "@/lib/trade-checks";
import { aiGate, hasCurrentConsent } from "@/lib/ai-notice";
import * as gameRules from "@/lib/game/rules";
import { grade } from "@/lib/game/grade";
import { leagueTable, closeWeek } from "@/lib/game/league";
import { gameSnapshotNow } from "@/store/game";
import type { DailyGoal, GameState, SessionResult } from "@/lib/game/types";

const TICK_MS = 2000;
const inflight = new Set<string>();

export function useHydrated() {
  const [h, setH] = useState(false);
  useEffect(() => setH(true), []);
  return h;
}

/** One trade, one review: with several tabs open, only the tab that holds the per-trade lock requests it. */
async function requestReview(tradeId: string) {
  if (inflight.has(tradeId)) return;
  if (typeof navigator === "undefined" || !("locks" in navigator)) return doReview(tradeId);
  await navigator.locks.request(`vantage-review-${tradeId}`, { ifAvailable: true }, async (lock) => {
    if (!lock) return;
    if (useApp.getState().trades.find((x) => x.id === tradeId)?.reviewStatus !== "pending") return;
    await doReview(tradeId);
  });
}

async function doReview(tradeId: string) {
  if (inflight.has(tradeId)) return;
  const s = useApp.getState();
  const t = s.trades.find((x) => x.id === tradeId);
  if (!t) return;
  // No review of any kind (not even the local one) while consent is missing or outdated: the terms gate is up.
  if (!hasCurrentConsent()) return;
  inflight.add(tradeId);
  const prices = useMarket.getState().prices;
  try {
    // Data goes to the server only when AI mode is confirmed and the notice has been acknowledged.
    // Otherwise: wait for the notice (AI on) or use the local rules review (offline or probe failed). Nothing is sent.
    const gate = await aiGate();
    if (gate === "wait") {
      inflight.delete(tradeId);
      return;
    }
    if (gate === "offline") {
      void withWriteLock(() => useApp.getState().setReview(tradeId, rulesReview(t)));
      return;
    }
    const res = await fetch("/api/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        aiNoticeAck: true,
        trade: { side: t.side, symbol: t.symbol, qty: t.qty, price: t.price, role: t.role, thesis: t.thesis ?? null, stopLoss: t.stopLoss ?? null, takeProfit: t.takeProfit ?? null, realizedPnl: t.realizedPnl ?? null },
        ruleEngine: { score: t.score, label: scoreLabel(t.score), flags: t.flags.map((f) => ({ tone: f.tone, title: f.title, detail: f.detail })), metrics: t.metrics },
        account: { equity: Math.round(equityOf(s.cash, s.positions, prices)), cash: Math.round(s.cash), positions: Object.values(s.positions).map((p) => ({ symbol: p.symbol, qty: p.qty, avgCost: p.avgCost })) },
        trader: { experience: s.profile.experience, goal: s.profile.goal },
      }),
    });
    const data = await res.json();
    if (data?.review) void withWriteLock(() => useApp.getState().setReview(tradeId, data.review));
    else void withWriteLock(() => useApp.getState().setReview(tradeId, rulesReview(t)));
  } catch {
    void withWriteLock(() => useApp.getState().setReview(tradeId, rulesReview(t)));
  }
}

export function Providers({ children }: { children: React.ReactNode }) {
  const init = useMarket((s) => s.init);
  const trades = useApp((s) => s.trades);
  const aiNoticeAt = useApp((s) => s.profile.aiNoticeAt);
  const consentVersion = useApp((s) => s.profile.consent?.version);
  const onboarded = useApp((s) => s.profile.onboarded);
  const push = useToast((s) => s.push);
  const seenTrades = useRef<Set<string> | null>(null);
  const [storeReady, setStoreReady] = useState(false);
  useEffect(() => {
    if (useApp.persist.hasHydrated()) setStoreReady(true);
    return useApp.persist.onFinishHydration(() => setStoreReady(true));
  }, []);

  // Test-only price driver. Exists only when the verify script sets window.__VANTAGE_TEST__ before load; users never have it.
  useEffect(() => {
    type PlaceInput = Parameters<ReturnType<typeof useApp.getState>["placeOrder"]>[0];
    const w = window as unknown as {
      __VANTAGE_TEST__?: boolean;
      __vantageTest?: {
        setPrices: (p: Record<string, number>) => void;
        modules: unknown;
        toast: (t: { title: string; body?: string; tone?: "default" | "good" | "warn" | "risk" }) => void;
        placeOrder: (o: PlaceInput) => Promise<ReturnType<ReturnType<typeof useApp.getState>["placeOrder"]>>;
        noteCoach: () => Promise<{ ok: boolean }>;
        game: Record<string, (...a: never[]) => unknown>;
      };
    };
    if (!w.__VANTAGE_TEST__) return;
    w.__vantageTest = {
      modules: { preflightChecks, analyzeTrade, tradeChecks, missionDone, gameRules, grade, leagueTable, closeWeek },
      // game mode (T2): the store's game actions through the same cross-tab write lock the UI uses, plus a seeding
      // helper, so verify can drive sessions, hearts and freezes from two tabs at once. See scripts/verify-game/README.md.
      game: {
        finishSession: (r: SessionResult) => withWriteLock(() => useApp.getState().finishSession(r)),
        loseHeart: (exerciseId: string) => withWriteLock(() => useApp.getState().loseHeart(exerciseId)),
        openCache: (nodeId: string) => withWriteLock(() => useApp.getState().openCache(nodeId)),
        reconcile: (now?: number) => withWriteLock(() => useApp.getState().reconcileGame(now)),
        setDailyGoal: (g: DailyGoal) => withWriteLock(() => useApp.getState().setDailyGoal(g)),
        seed: (p: Partial<GameState>) => withWriteLock(() => useApp.getState().seedGame(p)),
        snapshot: (now?: number) => gameSnapshotNow(now),
      },
      // the same locked paths the ticket and the coach use, so verify can fire them from two tabs at once
      placeOrder: (o) => withWriteLock(() => useApp.getState().placeOrder(o)),
      noteCoach: () => withWriteLock(() => useApp.getState().noteCoachMessage()),
      toast: (t: { title: string; body?: string; tone?: "default" | "good" | "warn" | "risk" }) => useToast.getState().push(t),
      setPrices: (p) => {
        useMarket.setState((m) => ({ prices: { ...m.prices, ...p } }));
        useApp.getState().processPrices(useMarket.getState().prices);
      },
    };
    return () => {
      delete w.__vantageTest;
    };
  }, []);

  // cross-tab sync: other tabs' writes are rehydrated here, and our stale writes are refused (see store/sync.ts)
  useEffect(
    () =>
      startCrossTabSync({
        "sp-app": () => useApp.persist.rehydrate(),
        "sp-market": () => useMarket.persist.rehydrate(),
      }),
    [],
  );

  // game mode: on open and whenever the tab comes back, apply auto-freezes, close finished league weeks, award any
  // missed process XP and cap the logs (idempotent; under the cross-tab write lock)
  useEffect(() => {
    if (!storeReady) return;
    const run = () => void withWriteLock(() => useApp.getState().reconcileGame()).catch(() => {});
    run();
    const onVis = () => {
      if (!document.hidden) run();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [storeReady]);

  // market clock: only the elected visible tab ticks and fills orders; the others follow through storage events
  useEffect(() => {
    init();
    const stopElection = startClockElection();
    const id = setInterval(() => {
      if (document.hidden || !isClockLeader()) return;
      useMarket.getState().tick();
      void withWriteLock(() => useApp.getState().processPrices(useMarket.getState().prices));
    }, TICK_MS);
    return () => {
      clearInterval(id);
      stopElection();
    };
  }, [init]);

  // reviews + fill toasts
  useEffect(() => {
    // Seed "already seen" only once the persisted store has loaded, so fills from earlier sessions never toast again.
    if (!storeReady) return;
    if (!seenTrades.current) {
      seenTrades.current = new Set(trades.map((t) => t.id));
    }
    for (const t of trades) {
      if (t.reviewStatus === "pending") requestReview(t.id);
      if (!seenTrades.current.has(t.id)) {
        seenTrades.current.add(t.id);
        if (t.role === "stop-loss" || t.role === "take-profit") {
          push({
            title: t.role === "stop-loss" ? "Stop-loss filled" : "Take-profit filled",
            body: `Sold ${t.qty} ${t.symbol} at ${usd(t.price)}. Realized ${(t.realizedPnl ?? 0) >= 0 ? "+" : "−"}${usd(Math.abs(t.realizedPnl ?? 0))}.`,
            tone: "default",
            href: "/dashboard",
          });
        } else if (t.role === "entry" && t.orderId && useApp.getState().orders.find((o) => o.id === t.orderId)?.type !== "market") {
          push({ title: "Limit order filled", body: `Bought ${t.qty} ${t.symbol} at ${usd(t.price)}.`, tone: "default" });
        }
      }
    }
  }, [trades, push, aiNoticeAt, consentVersion, onboarded, storeReady]);

  // missions
  const orders = useApp((s) => s.orders);
  const positions = useApp((s) => s.positions);
  const chat = useApp((s) => s.chat);
  const posts = useApp((s) => s.posts);
  const missions = useApp((s) => s.missions);
  useEffect(() => {
    const state = { trades, orders, positions, chat, posts };
    const done = Object.values(MISSIONS).filter((m) => !missions[m.id] && missionDone(m.id as MissionId, state));
    if (!done.length) return;
    for (const m of done) useApp.getState().completeMission(m.id, m.xp);
    const xp = done.reduce((a, m) => a + m.xp, 0);
    push(
      done.length === 1
        ? { title: `Mission done: ${done[0].title}`, body: `${xp} XP added.`, tone: "good", href: "/learn" }
        : { title: `${done.length} missions done`, body: `${done.map((m) => m.title).join(", ")}. ${xp} XP added.`, tone: "good", href: "/learn" },
    );
  }, [trades, orders, positions, chat, posts, missions, push]);

  return <>{children}</>;
}

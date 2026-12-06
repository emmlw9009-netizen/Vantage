"use client";

/**
 * What the game UI reads. Everything is derived by the pure functions in lib/game/rules.ts from the persisted logs,
 * the plan and the current time; a 30-second clock moves refill timers, "today" and "this week" along without any
 * stored counter. Writes go through the store's game actions (useApp), ideally via `gameActions` below, which hold
 * the cross-tab write lock like the trade ticket does.
 */
import { useEffect, useMemo, useState } from "react";
import { pathStatus, snapshot, unitsFromTable } from "@/lib/game/rules";
import type { DailyGoal, GameSnapshot, GameState, NodeStatus, PathUnit, SessionOutcome, SessionResult } from "@/lib/game/types";
import { planOf } from "@/lib/plans";
import { useApp, usePlan } from "./app";
import { withWriteLock } from "./sync";

/** The current time, re-read every `ms` (default 30 s) and when the tab becomes visible again. */
export function useNow(ms = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, ms);
    const onVis = () => !document.hidden && tick();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [ms]);
  return now;
}

/** XP, level, streak, hearts, freezes, today's goal and this week's league XP. */
export function useGame(): GameSnapshot {
  const xpLog = useApp((s) => s.xpLog);
  const heartLog = useApp((s) => s.heartLog);
  const freezeLog = useApp((s) => s.freezeLog);
  const dailyGoal = useApp((s) => s.dailyGoal);
  const league = useApp((s) => s.league);
  const plan = usePlan();
  const now = useNow();
  return useMemo(() => snapshot({ xpLog, heartLog, freezeLog, dailyGoal, league }, plan, now), [xpLog, heartLog, freezeLog, dailyGoal, league, plan, now]);
}

/** Status of every node on the trail (§11.1), for the plan in use. Pass T4b's units, or omit for the PATH_TABLE ones. */
export function usePathStatus(units?: readonly PathUnit[]): Record<string, NodeStatus> {
  const nodes = useApp((s) => s.nodes);
  const missions = useApp((s) => s.missions);
  const plan = usePlan();
  return useMemo(() => pathStatus({ nodes, missions }, plan, units ?? unitsFromTable()), [nodes, missions, plan, units]);
}

/** The snapshot outside React (tests, one-off reads). */
export function gameSnapshotNow(now = Date.now()): GameSnapshot {
  const s = useApp.getState();
  return snapshot(s, planOf(s.profile.plan), now);
}

/**
 * The game actions, each run under the cross-tab write lock (catch up, apply, flush before release), so two tabs
 * can't interleave a session's awards. They resolve with what the store action returns.
 */
export const gameActions = {
  finishSession: (r: SessionResult): Promise<SessionOutcome> => withWriteLock(() => useApp.getState().finishSession(r)),
  loseHeart: (exerciseId: string): Promise<void> => withWriteLock(() => useApp.getState().loseHeart(exerciseId)),
  openCache: (nodeId: string): Promise<SessionOutcome> => withWriteLock(() => useApp.getState().openCache(nodeId)),
  setDailyGoal: (g: DailyGoal): Promise<void> => withWriteLock(() => useApp.getState().setDailyGoal(g)),
  reconcile: (now?: number) => withWriteLock(() => useApp.getState().reconcileGame(now)),
  setGameSettings: (p: Partial<GameState["gameSettings"]>) => withWriteLock(() => useApp.getState().setGameSettings(p)),
  markLeagueResultSeen: (weekId: string) => withWriteLock(() => useApp.getState().markLeagueResultSeen(weekId)),
};

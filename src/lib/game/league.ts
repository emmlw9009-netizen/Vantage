/**
 * Weekly leagues (game-direction.md §11.6), all deterministic: demo members come from the seeded RNG keyed by
 * weekId + tier, and their XP at any moment is a pure function of the time, so every tab and every reload agrees.
 * Demo rows are simulated sample players, never real people, and are always flagged `demo: true`.
 * Nothing here ranks by P&L or return: only weekly XP.
 */
import { hashString, mulberry32 } from "@/lib/market-data";
import { weekBounds, DAY_MS } from "./rules";
import type { LeagueWeek, TierId } from "./types";

export const TIERS: readonly TierId[] = ["trailhead", "foothills", "ridge", "alpine", "summit", "vantage"];
export const TIER_NAMES: Record<TierId, string> = { trailhead: "Trailhead", foothills: "Foothills", ridge: "Ridge", alpine: "Alpine", summit: "Summit", vantage: "Vantage" };
/** Weekly XP the demo members are drawn around (±60%). */
export const TIER_MEDIAN: Record<TierId, number> = { trailhead: 120, foothills: 200, ridge: 300, alpine: 420, summit: 560, vantage: 720 };
export const GROUP_SIZE = 15;
export const UP_ZONE = 3;
export const DOWN_FROM = 13;
export const LEAGUE_NOTICE = "You're ranked against demo profiles. They're simulated sample players, not real people.";

export const isTier = (x: unknown): x is TierId => typeof x === "string" && (TIERS as readonly string[]).includes(x);

/** Demo-only pool of fictional first names and handles (never real people). */
const POOL = [
  "Ari", "Bea", "Cal", "Dana", "Eli", "Fern", "Gus", "Hana", "Ivo", "Jun", "Kai", "Lena", "Milo", "Nia", "Otto", "Pia",
  "Quin", "Rhea", "Sami", "Tova", "Udo", "Vera", "Wren", "Xavi", "Yara", "Zeke", "Ines", "Remy", "Suki", "Theo", "Nora", "Bram",
];
const SUFFIX = ["trail", "ridge", "pine", "cairn", "scree", "col", "tarn", "ledge", "switchback", "summit"];

export interface DemoMember {
  id: string;
  name: string;
  handle: string;
  /** 1–6: which series colour the avatar uses. */
  hue: number;
  /** The week's XP target. */
  target: number;
  /** For each day of the week (Mon..Sun): cumulative XP once that day's session is done, and when it lands. */
  days: { at: number; total: number }[];
}

export function demoMembers(weekId: string, tier: TierId): DemoMember[] {
  const rand = mulberry32(hashString(`league:${weekId}:${tier}`));
  const { start } = weekBounds(weekId);
  const names = [...POOL];
  const out: DemoMember[] = [];
  for (let i = 0; i < GROUP_SIZE - 1; i++) {
    const name = names.splice(Math.floor(rand() * names.length), 1)[0];
    const handle = `${name.toLowerCase()}_${SUFFIX[Math.floor(rand() * SUFFIX.length)]}${Math.floor(rand() * 90 + 10)}`;
    const target = Math.max(10, Math.round(TIER_MEDIAN[tier] * (0.4 + rand() * 1.2)));
    const weights = Array.from({ length: 7 }, () => (rand() < 0.2 ? 0 : 0.3 + rand()));
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    let cum = 0;
    const days = weights.map((w, d) => {
      cum += w;
      // a session between 07:00 and 22:00 local on day d (calendar day, so DST-safe)
      const dayStart = new Date(start + d * DAY_MS + 12 * 3600_000);
      dayStart.setHours(7, 0, 0, 0);
      return { at: dayStart.getTime() + Math.floor(rand() * 15 * 3600_000), total: Math.round((target * cum) / sum) };
    });
    out.push({ id: `demo-${weekId}-${tier}-${i}`, name, handle, hue: 1 + Math.floor(rand() * 6), target, days });
  }
  return out;
}

/** A demo member's XP and latest XP time at `now`. */
export function demoProgress(m: DemoMember, now: number): { xp: number; lastAt: number | null } {
  let xp = 0;
  let lastAt: number | null = null;
  for (const d of m.days) {
    if (d.at > now) break;
    if (d.total > xp) lastAt = d.at;
    xp = d.total;
  }
  return { xp, lastAt };
}

export interface LeagueRow {
  id: string;
  name: string;
  handle: string;
  hue: number;
  xp: number;
  lastAt: number | null;
  rank: number;
  zone: "up" | "stay" | "down";
  /** True on every row except yours. */
  demo: boolean;
}

export const ME_ID = "me";

/**
 * The 15-row table at `now`. Ranked by weekly XP; ties go to whoever reached the total first (you at your latest XP
 * event, demo members at their seeded times); then by id, so the order is total and stable.
 */
export function leagueTable(weekId: string, tier: TierId, myWeekXp: number, myLastXpAt: number | null, now: number, me: { name?: string; handle?: string } = {}): LeagueRow[] {
  const rows = demoMembers(weekId, tier).map((m) => {
    const p = demoProgress(m, now);
    return { id: m.id, name: m.name, handle: m.handle, hue: m.hue, xp: p.xp, lastAt: p.lastAt, demo: true };
  });
  rows.push({ id: ME_ID, name: me.name || "You", handle: me.handle || "you", hue: 1, xp: Math.max(0, myWeekXp || 0), lastAt: myWeekXp > 0 ? myLastXpAt : null, demo: false });
  const t = (x: number | null) => (x == null ? Infinity : x);
  rows.sort((a, b) => b.xp - a.xp || t(a.lastAt) - t(b.lastAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const top = tier !== "vantage";
  const bottom = tier !== "trailhead";
  return rows.map((r, i) => ({ ...r, rank: i + 1, zone: top && i < UP_ZONE ? "up" : bottom && i + 1 >= DOWN_FROM ? "down" : "stay" }));
}

/**
 * Closes a week: rank 1–3 move up (not from Vantage), 13–15 move down (not from Trailhead), the rest stay. A week
 * with zero XP from you is "none": no placement (rank 0) and no movement.
 */
export function closeWeek(weekId: string, tier: TierId, myWeekXp: number, myLastXpAt: number | null): LeagueWeek {
  if (!(myWeekXp > 0)) return { weekId, tier, rank: 0, xp: 0, result: "none" };
  const end = weekBounds(weekId).end - 1;
  const rows = leagueTable(weekId, tier, myWeekXp, myLastXpAt, end);
  const r = rows.find((x) => x.id === ME_ID)!;
  return { weekId, tier, rank: r.rank, xp: myWeekXp, result: r.zone === "up" ? "up" : r.zone === "down" ? "down" : "stay" };
}

/** The tier you play in after a closed week. */
export function tierAfter(w: LeagueWeek): TierId {
  const i = TIERS.indexOf(w.tier);
  if (w.result === "up") return TIERS[Math.min(TIERS.length - 1, i + 1)];
  if (w.result === "down") return TIERS[Math.max(0, i - 1)];
  return w.tier;
}

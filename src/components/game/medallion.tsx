import { useId, type ComponentType } from "react";
import type { AchievementId } from "@/lib/game/types";
import { topoPaths } from "@/lib/topo";
import {
  IconBook, IconCairn, IconCandle, IconCarabiner, IconChat, IconClipboard, IconGoal, IconHeart,
  IconHoof, IconLeagues, IconPencil, IconPie, IconRatio, IconSteps, IconTent, IconTick, type IconProps,
} from "./icons";

/**
 * Achievement medallion (docs/design/game-direction.md §11.7): a circle with a topo ring and a glyph.
 * Unlocked: a gold rim with a gold lip, and the group's unit colour as the fill. Locked: a `--well` fill,
 * an `--edge` rim and a muted glyph. Counts (7, 30, 100…) sit in a small tab at the foot of the medallion;
 * its text is ink in light and paper in dark (§7.1: ink on gold, paper on dark fills).
 *
 * Unit colours here only group the medals (learning, habit, trading process, people). Gold is the earned
 * colour, so it is the rim of every unlocked medal and nothing else.
 */

type Group = "learn" | "habit" | "process" | "people";
const GROUP_FILL: Record<Group, string> = {
  learn: "var(--unit-1)",
  habit: "var(--unit-2)",
  process: "var(--unit-4)",
  people: "var(--unit-3)",
};

export const MEDALLION_ART: Record<AchievementId, { label: string; group: Group; Glyph: ComponentType<IconProps>; count?: string }> = {
  "first-steps": { label: "First steps", group: "learn", Glyph: IconBook },
  "unit-1": { label: "Base camp", group: "learn", Glyph: IconTent },
  "all-units": { label: "The vantage point", group: "learn", Glyph: IconLeagues },
  "perfect-5": { label: "Clean footing", group: "learn", Glyph: IconTick, count: "5" },
  "perfect-25": { label: "Sure-footed", group: "learn", Glyph: IconHoof, count: "25" },
  "streak-7": { label: "One week", group: "habit", Glyph: IconCairn, count: "7" },
  "streak-30": { label: "One month", group: "habit", Glyph: IconCairn, count: "30" },
  "streak-100": { label: "Hundred days", group: "habit", Glyph: IconCairn, count: "100" },
  "goal-7": { label: "Goal getter", group: "habit", Glyph: IconGoal, count: "7" },
  comeback: { label: "Comeback", group: "habit", Glyph: IconHeart },
  "first-trade": { label: "First trade", group: "process", Glyph: IconCandle },
  "stops-5": { label: "Safety rope", group: "process", Glyph: IconCarabiner, count: "5" },
  "two-to-one": { label: "Two to one", group: "process", Glyph: IconRatio },
  "full-check": { label: "Five for five", group: "process", Glyph: IconClipboard },
  "thesis-5": { label: "Written down", group: "process", Glyph: IconPencil, count: "5" },
  diversified: { label: "Spread out", group: "process", Glyph: IconPie },
  "asked-nova": { label: "Good question", group: "people", Glyph: IconChat },
  promoted: { label: "Moving up", group: "people", Glyph: IconSteps },
};

/** One shared ring per achievement, cropped to the medal face (seeded, so it is stable everywhere). */
const ringCache = new Map<string, string[]>();
function rings(id: string) {
  let r = ringCache.get(id);
  if (!r) {
    r = topoPaths(`medal-${id}`, 72, 72, { peaks: 1, rings: 6 });
    ringCache.set(id, r);
  }
  return r;
}

export function Medallion({ id, unlocked, size = 72, title, className }: { id: AchievementId; unlocked: boolean; size?: number; title?: string; className?: string }) {
  const art = MEDALLION_ART[id];
  const clip = `medal${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const face = unlocked ? GROUP_FILL[art.group] : "var(--well)";
  const rim = unlocked ? "var(--gold)" : "var(--edge)";
  const ink = unlocked ? "var(--on-fill)" : "var(--muted)";
  const label = title ?? `${art.label}, ${unlocked ? "unlocked" : "locked"}`;
  const glyphSize = art.count ? 26 : 30;
  return (
    <svg
      viewBox="0 0 72 76"
      width={size}
      height={(size * 76) / 72}
      className={className}
      role="img"
      aria-label={label}
      data-medallion={id}
      data-unlocked={unlocked || undefined}
    >
      <defs>
        <clipPath id={clip}><circle cx="36" cy="36" r="30" /></clipPath>
      </defs>
      {/* the lip: a solid underside, never a blurred shadow (§7.4) */}
      <circle cx="36" cy="39" r="34" fill={unlocked ? "var(--gold-lip)" : "var(--edge-soft)"} />
      <circle cx="36" cy="36" r="34" fill={rim} />
      <circle cx="36" cy="36" r="30" fill={face} />
      <g clipPath={`url(#${clip})`} fill="none" stroke={ink} strokeOpacity={unlocked ? 0.22 : 0.35} strokeWidth={1.25}>
        {rings(id).map((d, i) => <path key={i} d={d} />)}
      </g>
      <g color={ink} transform={`translate(${36 - glyphSize / 2} ${(art.count ? 31 : 36) - glyphSize / 2})`}>
        <art.Glyph size={glyphSize} filled={unlocked && art.Glyph !== IconTick && art.Glyph !== IconCarabiner} />
      </g>
      {art.count && (
        <g>
          <rect x={36 - (art.count.length * 5 + 9)} y="47" width={art.count.length * 10 + 18} height="15" rx="7.5" fill={unlocked ? "var(--gold)" : "var(--edge-soft)"} />
          <text
            x="36" y="58.2" textAnchor="middle"
            fill={unlocked ? "light-dark(var(--ink), var(--paper))" : "var(--muted)"}
            style={{ font: "800 11.5px/1 var(--font-sans, inherit)", fontVariantNumeric: "tabular-nums", fontStretch: "112%" }}
          >
            {art.count}
          </text>
        </g>
      )}
    </svg>
  );
}

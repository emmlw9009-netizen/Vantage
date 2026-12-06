import { topoPaths, type TopoOptions } from "@/lib/topo";

/**
 * A topographic contour map drawn from a seed (docs/design/game-direction.md §7.6). Decorative only.
 *
 * - `tone="topo"` (default): `--topo` lines, one step off the page. Behind the trail, empty states, celebrations.
 * - `tone="on-fill"`: `--on-fill` lines at 18% opacity, for texture on a unit-colour banner or a medallion.
 *
 * It fills its box (`preserveAspectRatio="xMidYMid slice"`) and keeps a 1.25px line at any scale.
 * Position it with `className` (for example `absolute inset-0`). Never put it behind body text in the player.
 */
export function Topo({
  seed,
  w,
  h,
  className,
  tone = "topo",
  strokeWidth = 1.25,
  ...opts
}: { seed: string; w: number; h: number; className?: string; tone?: "topo" | "on-fill"; strokeWidth?: number } & TopoOptions) {
  const paths = topoPaths(seed, w, h, opts);
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden
      focusable="false"
      data-topo={seed}
      fill="none"
      stroke={tone === "on-fill" ? "var(--on-fill)" : "var(--topo)"}
      strokeOpacity={tone === "on-fill" ? 0.18 : 1}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    >
      {paths.map((d, i) => (
        <path key={i} d={d} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

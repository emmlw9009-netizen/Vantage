"use client";

import type { CSSProperties, ReactNode } from "react";
import { m, useReducedMotion } from "motion/react";

/**
 * Nova, the coach, drawn as a mountain goat in a cobalt scarf (docs/design/game-direction.md §7.8).
 *
 * One inline SVG on a 120-unit box, built from rounded shapes with 3-unit outlines so it holds at 32px.
 * Sizes 56, 96 and 160 show the whole goat. Size 32 is the avatar: the same drawing cropped to the head and scarf.
 *
 * Colour comes only from tokens: --nova-coat and --nova-horn (snow coat and horn, the same in both themes),
 * --cobalt and --cobalt-lip (the scarf), and a line colour that stays dark in both themes because the coat
 * is light in both: --nova-ink when the theme defines it, otherwise --ink in light and --paper in dark.
 */

export type NovaMood = "idle" | "wave" | "point" | "cheer" | "think" | "concern" | "rest";
export type NovaSize = 32 | 56 | 96 | 160;
export const NOVA_MOODS: readonly NovaMood[] = ["idle", "wave", "point", "cheer", "think", "concern", "rest"];

const LINE = "var(--nv-line)";
const COAT = "var(--nova-coat)";
const HORN = "var(--nova-horn)";
const SCARF = "var(--cobalt)";
const SCARF_LIP = "var(--cobalt-lip)";
const W = 3; // outline width, never thinner (§7.8)

type Eyes = "open" | "up" | "happy" | "closed";
type Brows = "none" | "think" | "concern";
type Mouth = "smile" | "open" | "soft" | "aside" | "sleep";
type Leg = { x: number; y: number; len: number; rot: number; far?: boolean; raised?: boolean };

interface Pose {
  /** Whole-figure lift (cheer jumps). */
  lift: number;
  /** Body offset (rest lies down). */
  bodyY: number;
  head: { x: number; y: number; tilt: number; turn: number };
  /** Ear droop in degrees: negative is up, positive is down. [near, far]. */
  ears: [number, number];
  /** Ear length factor for a turned head (far ear foreshortened). */
  earLen: [number, number];
  eyes: Eyes;
  brows: Brows;
  mouth: Mouth;
  legs: Leg[];
  shadow: number;
  blink: boolean;
}

const STAND: Leg[] = [
  { x: 31, y: 80, len: 26, rot: 0, far: true },
  { x: 67, y: 80, len: 26, rot: 0, far: true },
  { x: 24, y: 82, len: 28, rot: 0 },
  { x: 60, y: 82, len: 28, rot: 0 },
];

const POSES: Record<NovaMood, Pose> = {
  idle: { lift: 0, bodyY: 0, head: { x: 76, y: 38, tilt: 0, turn: 0 }, ears: [8, 8], earLen: [1, 1], eyes: "open", brows: "none", mouth: "smile", legs: STAND, shadow: 1, blink: true },
  wave: {
    lift: 0, bodyY: 0, head: { x: 76, y: 38, tilt: -4, turn: 0 }, ears: [-6, -6], earLen: [1, 1], eyes: "open", brows: "none", mouth: "smile",
    legs: [STAND[0], STAND[1], STAND[2], { x: 70, y: 76, len: 30, rot: -132, raised: true }], shadow: 1, blink: true,
  },
  point: {
    lift: 0, bodyY: 0, head: { x: 76, y: 38, tilt: 0, turn: 1 }, ears: [-14, -14], earLen: [0.8, 1], eyes: "open", brows: "none", mouth: "smile",
    legs: [STAND[0], STAND[1], STAND[2], { x: 66, y: 80, len: 28, rot: -104, raised: true }], shadow: 1, blink: true,
  },
  cheer: {
    lift: -9, bodyY: 0, head: { x: 76, y: 37, tilt: -6, turn: 0 }, ears: [-34, -34], earLen: [1, 1], eyes: "happy", brows: "none", mouth: "open",
    legs: [
      { x: 31, y: 80, len: 21, rot: 34, far: true },
      { x: 69, y: 78, len: 21, rot: -56, far: true },
      { x: 24, y: 82, len: 22, rot: 48 },
      { x: 62, y: 80, len: 22, rot: -62 },
    ],
    shadow: 0.7, blink: false,
  },
  think: { lift: 0, bodyY: 0, head: { x: 76, y: 38, tilt: -10, turn: 0 }, ears: [0, 14], earLen: [1, 1], eyes: "up", brows: "think", mouth: "aside", legs: STAND, shadow: 1, blink: true },
  concern: { lift: 0, bodyY: 0, head: { x: 76, y: 40, tilt: 4, turn: 0 }, ears: [42, 42], earLen: [1, 1], eyes: "open", brows: "concern", mouth: "soft", legs: STAND, shadow: 1, blink: true },
  rest: {
    lift: 0, bodyY: 16, head: { x: 76, y: 56, tilt: 8, turn: 0 }, ears: [30, 30], earLen: [1, 1], eyes: "closed", brows: "none", mouth: "sleep",
    legs: [], shadow: 1.15, blink: false,
  },
};

/* ───────── Parts (head-local coordinates: origin at the head centre) ───────── */

const HEAD_D = "M0 -25C13 -25 22 -18 22 -6C22 6 15 15 11 22C9.5 25 7 27.5 4.5 29C4 32.5 2.8 35.5 0.6 38C-0.4 35.6 -1.4 34 -2.6 33C-3.6 34.6 -5 35.8 -6.6 36.3C-6 33.8 -5.6 31.6 -5.6 29.6C-8 28 -9.8 25.4 -11 22C-15 15 -22 6 -22 -6C-22 -18 -13 -25 0 -25Z";
const HORN_D = "M-13 -20C-14 -30 -19 -37 -27 -38C-29 -38 -29 -35 -27 -34C-22 -32 -19 -27 -18 -20Z";
const EAR_D = "M0 -4.5C6 -10 17 -8 22 0C17 8 6 10 0 4.5Z";
const EAR_IN_D = "M4 -2C9 -5.5 15 -4.5 18 0C15 4.5 9 5.5 4 2Z";
const NOSE_D = "M-4.8 10.5C-4.8 8.4 4.8 8.4 4.8 10.5C4.8 13 2.1 14.8 0 14.8C-2.1 14.8 -4.8 13 -4.8 10.5Z";
const COLLAR_D = "M-17 17Q0 29 17 17Q21 23.5 17.5 30Q0 43 -17.5 30Q-21 23.5 -17 17Z";

function Ear({ side, angle, len }: { side: 1 | -1; angle: number; len: number }) {
  return (
    <g transform={`translate(${side * 19} -9) scale(${side} 1) rotate(${angle}) scale(${len} 1)`}>
      <path d={EAR_D} fill={COAT} stroke={LINE} strokeWidth={W} strokeLinejoin="round" />
      <path d={EAR_IN_D} fill={HORN} />
    </g>
  );
}

function Eye({ x, y, kind, narrow }: { x: number; y: number; kind: Eyes; narrow: number }) {
  if (kind === "happy") return <path d={`M${x - 3.8} ${y + 1.5}Q${x} ${y - 4.5} ${x + 3.8} ${y + 1.5}`} fill="none" stroke={LINE} strokeWidth={W} strokeLinecap="round" />;
  if (kind === "closed") return <path d={`M${x - 3.8} ${y}Q${x} ${y + 3.8} ${x + 3.8} ${y}`} fill="none" stroke={LINE} strokeWidth={W} strokeLinecap="round" />;
  const dy = kind === "up" ? -1.2 : 0;
  return (
    <g>
      <ellipse cx={x} cy={y + dy} rx={3.4 * narrow} ry={4.4} fill={LINE} />
      <circle cx={x + 1.1 * narrow} cy={y + dy - 1.6} r={1.25} fill={COAT} />
    </g>
  );
}

function Face({ p }: { p: Pose }) {
  const dx = p.head.turn * 4;
  const ey = -2;
  const blinkable = (
    <>
      <Eye x={-9.5 + dx} y={ey} kind={p.eyes} narrow={p.head.turn ? 0.85 : 1} />
      <Eye x={9.5 + dx} y={ey} kind={p.eyes} narrow={1} />
    </>
  );
  const mouth: Record<Mouth, ReactNode> = {
    smile: <path d={`M${-4.5 + dx} 17.5Q${dx} 21.5 ${4.5 + dx} 17.5`} fill="none" stroke={LINE} strokeWidth={W} strokeLinecap="round" />,
    open: <path d={`M${-4.6 + dx} 17Q${dx} 17.6 ${4.6 + dx} 17Q${4 + dx} 22.6 ${dx} 22.6Q${-4 + dx} 22.6 ${-4.6 + dx} 17Z`} fill={LINE} stroke={LINE} strokeWidth={1.5} strokeLinejoin="round" />,
    soft: <path d={`M${-3.5 + dx} 19.2Q${dx} 18 ${3.5 + dx} 19.2`} fill="none" stroke={LINE} strokeWidth={W} strokeLinecap="round" />,
    aside: <path d={`M${-1 + dx} 19Q${2 + dx} 19.2 ${4.5 + dx} 17.4`} fill="none" stroke={LINE} strokeWidth={W} strokeLinecap="round" />,
    sleep: <path d={`M${-3 + dx} 18.2Q${dx} 20 ${3 + dx} 18.2`} fill="none" stroke={LINE} strokeWidth={W} strokeLinecap="round" />,
  };
  return (
    <>
      {p.blink ? <BlinkGroup>{blinkable}</BlinkGroup> : blinkable}
      {p.brows === "concern" && (
        <g fill="none" stroke={LINE} strokeWidth={W} strokeLinecap="round">
          <path d={`M${-14 + dx} -8.5L${-6.5 + dx} -11.5`} />
          <path d={`M${14 + dx} -8.5L${6.5 + dx} -11.5`} />
        </g>
      )}
      {p.brows === "think" && (
        <g fill="none" stroke={LINE} strokeWidth={W} strokeLinecap="round">
          <path d={`M${-13.5 + dx} -9.5L${-6 + dx} -9.5`} />
          <path d={`M${5.5 + dx} -12Q${9.5 + dx} -16 ${13.5 + dx} -12.5`} />
        </g>
      )}
      <path d={NOSE_D} transform={`translate(${dx} 0)`} fill={LINE} />
      {mouth[p.mouth]}
    </>
  );
}

function BlinkGroup({ children }: { children: ReactNode }) {
  // Same element on server and client (no hydration mismatch); only the animation is dropped.
  const reduce = useReducedMotion();
  return (
    <m.g
      style={{ transformBox: "fill-box", transformOrigin: "center" }}
      animate={reduce ? undefined : { scaleY: [1, 1, 0.12, 1] }}
      transition={{ duration: 6, times: [0, 0.95, 0.975, 1], repeat: Infinity, ease: "easeInOut" }}
    >
      {children}
    </m.g>
  );
}

function LegShape({ leg }: { leg: Leg }) {
  const { x, y, len, rot } = leg;
  return (
    <g transform={`rotate(${rot} ${x + 4.5} ${y})`}>
      <rect x={x} y={y} width={9} height={len} rx={4.5} fill={COAT} stroke={LINE} strokeWidth={W} />
      <path d={`M${x} ${y + len - 6}H${x + 9}V${y + len - 3}A3 3 0 0 1 ${x + 6} ${y + len}H${x + 3}A3 3 0 0 1 ${x} ${y + len - 3}Z`} fill={HORN} stroke={LINE} strokeWidth={W} strokeLinejoin="round" />
    </g>
  );
}

/** Tail, body and legs (everything below the head). Left out of the 32px avatar. */
function Body({ p, by }: { p: Pose; by: number }) {
  return (
    <>
      {p.legs.filter((l) => l.far).map((l, i) => <LegShape key={`f${i}`} leg={l} />)}
      {/* tail */}
      <path d={`M21 ${64 + by}C15 ${60 + by} 13 ${54 + by} 15 ${50 + by}C19 ${52 + by} 23 ${57 + by} 25 ${62 + by}Z`} fill={COAT} stroke={LINE} strokeWidth={W} strokeLinejoin="round" />
      {/* body, with the mountain goat's shoulder hump */}
      <path
        d={`M22 ${63 + by}C30 ${56 + by} 52 ${52 + by} 66 ${54 + by}C80 ${56 + by} 86 ${80 + by} 78 ${89 + by}C64 ${95 + by} 36 ${95 + by} 24 ${90 + by}C15 ${86 + by} 14 ${68 + by} 22 ${63 + by}Z`}
        fill={COAT} stroke={LINE} strokeWidth={W} strokeLinejoin="round"
      />
      {p.legs.filter((l) => !l.far && !l.raised).map((l, i) => <LegShape key={`n${i}`} leg={l} />)}
      {p.legs.length === 0 && (
        <g>
          <rect x={52} y={99} width={16} height={8} rx={4} fill={COAT} stroke={LINE} strokeWidth={W} />
          <rect x={62} y={99} width={7} height={8} rx={3} fill={HORN} stroke={LINE} strokeWidth={W} />
        </g>
      )}
    </>
  );
}

function Goat({ p, avatar }: { p: Pose; avatar: boolean }) {
  const { head } = p;
  const by = p.bodyY;
  return (
    <g transform={`translate(0 ${p.lift})`}>
      {!avatar && <Body p={p} by={by} />}
      <g transform={`translate(${head.x} ${head.y}) rotate(${head.tilt} 0 22)`}>
        {/* scarf band behind the chin */}
        <path d={COLLAR_D} fill={SCARF} stroke={LINE} strokeWidth={W} strokeLinejoin="round" />
        <Ear side={-1} angle={p.ears[0]} len={p.earLen[0]} />
        <Ear side={1} angle={p.ears[1]} len={p.earLen[1]} />
        <path d={HORN_D} fill={HORN} stroke={LINE} strokeWidth={W} strokeLinejoin="round" />
        <path d={HORN_D} transform="scale(-1 1)" fill={HORN} stroke={LINE} strokeWidth={W} strokeLinejoin="round" />
        <path d={HEAD_D} fill={COAT} stroke={LINE} strokeWidth={W} strokeLinejoin="round" />
        <Face p={p} />
        {/* scarf tail: knot in the lip colour, two stripes near the end */}
        <path d="M-15 31L-18.5 50Q-13 52.5 -8 50.5L-8.5 33Z" fill={SCARF} stroke={LINE} strokeWidth={W} strokeLinejoin="round" />
        <path d="M-17.6 44.5L-8.3 45.3" stroke={SCARF_LIP} strokeWidth={2.5} />
        <rect x={-17} y={26} width={10} height={9} rx={3.5} fill={SCARF_LIP} stroke={LINE} strokeWidth={W} />
      </g>
      {!avatar && p.legs.filter((l) => l.raised).map((l, i) => <LegShape key={`r${i}`} leg={l} />)}
    </g>
  );
}

/** The drawing is authored a little large and inset into the 120 box so horns and a jump never clip. */
const INSET = { x: 6, y: 12, s: 0.9 };

/** Size 32 is the avatar: a square crop around the head (and scarf), wherever the mood puts the head. */
function viewBoxFor(size: NovaSize, p: Pose) {
  if (size !== 32) return "0 0 120 120";
  const cx = INSET.x + p.head.x * INSET.s;
  const cy = INSET.y + (p.head.y + p.lift) * INSET.s;
  return `${(cx - 38).toFixed(1)} ${(cy - 36).toFixed(1)} 76 76`;
}

export function Nova({ mood, size, title, className }: { mood: NovaMood; size: NovaSize; title?: string; className?: string }) {
  const p = POSES[mood];
  const style = { "--nv-line": "var(--nova-ink, light-dark(var(--ink), var(--paper)))" } as CSSProperties;
  return (
    <svg
      viewBox={viewBoxFor(size, p)}
      width={size}
      height={size}
      className={className}
      style={style}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      data-nova={mood}
      focusable="false"
    >
      <g transform={`translate(${INSET.x} ${INSET.y}) scale(${INSET.s})`}>
        {size !== 32 && <ellipse cx={52} cy={111} rx={40 * p.shadow} ry={4} fill="var(--topo, var(--well))" />}
        <Goat p={p} avatar={size === 32} />
      </g>
    </svg>
  );
}

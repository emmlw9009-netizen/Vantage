import { useId, type ReactNode } from "react";

/**
 * The Climb icon set (docs/design/game-direction.md §7.5).
 *
 * A 24-unit grid, a 2.25 stroke with round caps and joins, colour from `currentColor`.
 * Every icon has an outline form and a `filled` form. In the filled form the silhouette is solid and the
 * inner details are cut out of it with a mask, so they show whatever sits behind the icon (no second colour).
 * lucide-react stays for utility glyphs only (close, chevrons, search, external link, info).
 */

export interface IconProps {
  size?: number;
  filled?: boolean;
  /** Accessible name. Without it the icon is decorative (`aria-hidden`), which is right next to a visible label. */
  title?: string;
  className?: string;
}

/**
 * body: closed silhouettes (stroked; also filled when `filled`).
 * cut: inner details (stroked in outline; cut out of the fill when `filled`).
 * line: strokes that sit outside the silhouette and are always drawn (poles, wicks, horns).
 */
function Glyph({ size = 24, filled = false, title, className, body, cut, line }: IconProps & { body?: ReactNode; cut?: ReactNode; line?: ReactNode }) {
  const mask = `ic${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      data-filled={filled || undefined}
    >
      {filled ? (
        <>
          {cut ? (
            <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
              <rect width="24" height="24" fill="white" stroke="none" />
              <g stroke="black" fill="none">{cut}</g>
            </mask>
          ) : null}
          <g fill="currentColor" mask={cut ? `url(#${mask})` : undefined}>{body}</g>
        </>
      ) : (
        <>
          {body}
          {cut}
        </>
      )}
      {line}
    </svg>
  );
}

/* ───────────── Tabs ───────────── */

/** Learn: a trail sign with two boards. */
export function IconLearn(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<>
        <path d="M4.5 4.5H16.5L19.5 7.25L16.5 10H4.5Z" />
        <path d="M19.5 12.5H7.5L4.5 15.25L7.5 18H19.5Z" />
      </>}
      line={<path d="M12 2V4.5M12 10V12.5M12 18V22" />}
    />
  );
}

/** Trade: two candlesticks. */
export function IconTrade(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<>
        <rect x="4.5" y="9" width="5.5" height="8.5" rx="1.25" />
        <rect x="14" y="5" width="5.5" height="8.5" rx="1.25" />
      </>}
      line={<path d="M7.25 5V9M7.25 17.5V21M16.75 2V5M16.75 13.5V17.5" />}
    />
  );
}

/** Coach: Nova's head, with horns and ears. Nova's face is the AI's icon (no sparkles). */
export function IconCoach(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<>
        <path d="M12 7C15.5 7 17.6 9.2 17.6 12.1C17.6 14.9 16 17.1 14.6 18.7C13.8 19.6 13.2 20.4 12.8 21.4L12 22.9L11.2 21.4C10.8 20.4 10.2 19.6 9.4 18.7C8 17.1 6.4 14.9 6.4 12.1C6.4 9.2 8.5 7 12 7Z" />
        <path d="M6.6 10.6C5.1 9.4 3.3 9.4 1.9 10.4C3 11.9 4.8 12.6 6.5 12.3Z" />
        <path d="M17.4 10.6C18.9 9.4 20.7 9.4 22.1 10.4C21 11.9 19.2 12.6 17.5 12.3Z" />
      </>}
      cut={<path d="M9.7 12.6V13.2M14.3 12.6V13.2" />}
      line={<path d="M9.8 7.3C9.4 4.6 7.6 2.8 5.4 3.1C4.6 3.2 4.4 4.2 5.1 4.7M14.2 7.3C14.6 4.6 16.4 2.8 18.6 3.1C19.4 3.2 19.6 4.2 18.9 4.7" />}
    />
  );
}

/** Leagues: a peak with a flag on the summit. */
export function IconLeagues(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<>
        <path d="M2 21L9.5 10L13 15L15.5 12L22 21Z" />
        <path d="M9.5 3H15.5L14 5L15.5 7H9.5Z" />
      </>}
      line={<path d="M9.5 3V10" />}
    />
  );
}

/** Profile: a person. */
export function IconProfile(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<>
        <circle cx="12" cy="7.75" r="4" />
        <path d="M4 21C4.6 16.8 7.8 14.5 12 14.5C16.2 14.5 19.4 16.8 20 21Z" />
      </>}
    />
  );
}

/* ───────────── Stats ───────────── */

/** Streak: a cairn of stacked stones. */
export function IconCairn(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<>
        <path d="M4.5 19.3C4.5 17.6 7.6 16.5 12 16.5C16.4 16.5 19.5 17.6 19.5 19.3C19.5 20.8 16.6 21.5 12 21.5C7.4 21.5 4.5 20.8 4.5 19.3Z" />
        <path d="M6.8 12.7C6.8 11.4 9 10.6 12.2 10.6C15.4 10.6 17.4 11.4 17.4 12.7C17.4 14 15.4 14.6 12.2 14.6C9 14.6 6.8 14 6.8 12.7Z" />
        <path d="M8.8 6.9C8.8 5.9 10.2 5.2 12 5.2C13.8 5.2 15 5.9 15 6.9C15 7.9 13.8 8.6 12 8.6C10.2 8.6 8.8 7.9 8.8 6.9Z" />
      </>}
      line={<path d="M11.4 2.3H12.6" />}
    />
  );
}

/** Hearts. */
export function IconHeart(p: IconProps) {
  return <Glyph {...p} body={<path d="M12 20.5C12 20.5 3.5 15.6 3.5 9.6C3.5 7 5.5 5 8 5C9.7 5 11.2 5.9 12 7.3C12.8 5.9 14.3 5 16 5C18.5 5 20.5 7 20.5 9.6C20.5 15.6 12 20.5 12 20.5Z" />} />;
}

/** Daily goal: a ring with a mark at its centre. */
export function IconGoal(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<circle cx="12" cy="12" r="9" />}
      cut={<><circle cx="12" cy="12" r="4.25" /><path d="M12 12H12.01" /></>}
    />
  );
}

/** XP: a small summit triangle with a snowline. */
export function IconXp(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<path d="M12 3.5L21.5 20H2.5Z" />}
      cut={<path d="M8.6 10.6L10.6 12L12 10.6L13.4 12L15.4 10.6" />}
    />
  );
}

/** Streak freeze (rest day): a tent. */
export function IconTent(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<path d="M2.5 20.5L12 5L21.5 20.5Z" />}
      cut={<path d="M9.4 20.5L12 15.2L14.6 20.5" />}
      line={<path d="M12 5L10.2 2.5M12 5L13.8 2.5" />}
    />
  );
}

/* ───────────── Node glyphs ───────────── */

/** Lesson: an open book. */
export function IconBook(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<path d="M12 6.8C10 5.2 7 4.6 3 5V18.7C7 18.3 10 18.9 12 20.5C14 18.9 17 18.3 21 18.7V5C17 4.6 14 5.2 12 6.8Z" />}
      cut={<path d="M12 6.8V20.5" />}
    />
  );
}

/** Chart lesson: one candlestick. */
export function IconCandle(p: IconProps) {
  return <Glyph {...p} body={<rect x="8.25" y="7" width="7.5" height="10.5" rx="1.5" />} line={<path d="M12 2.5V7M12 17.5V21.5" />} />;
}

/** Coach node: a chat bubble. */
export function IconChat(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<path d="M5.5 4H18.5C19.9 4 21 5.1 21 6.5V14.5C21 15.9 19.9 17 18.5 17H11L6.5 20.5V17H5.5C4.1 17 3 15.9 3 14.5V6.5C3 5.1 4.1 4 5.5 4Z" />}
      cut={<path d="M7.5 9H16.5M7.5 12.5H13" />}
    />
  );
}

/** Cache: a crate. */
export function IconCrate(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<path d="M3.5 7.5L12 3.5L20.5 7.5V16.5L12 20.5L3.5 16.5Z" />}
      cut={<path d="M3.5 7.5L12 11.5L20.5 7.5M12 11.5V20.5" />}
    />
  );
}

/** Checkpoint, summit: a flag. */
export function IconFlag(p: IconProps) {
  return <Glyph {...p} body={<path d="M5.5 3.5H18.5L16 7.75L18.5 12H5.5Z" />} line={<path d="M5.5 3.5V21" />} />;
}

/** Elite plan node: a compass. */
export function IconCompass(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<circle cx="12" cy="12" r="9" />}
      cut={<path d="M15.4 8.6L13.3 13.3L8.6 15.4L10.7 10.7Z" />}
    />
  );
}

/** Done: a plain tick (not the monogram). */
export function IconTick(p: IconProps) {
  return <Glyph {...p} line={<path d="M4.5 12.75L9.5 17.5L19.5 6.5" />} />;
}

/** Locked. */
export function IconLock(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5" />}
      cut={<path d="M12 14.6V16.9" />}
      line={<path d="M8 10.5V8C8 5.8 9.8 4 12 4C14.2 4 16 5.8 16 8V10.5" />}
    />
  );
}

/* ───────────── Achievement glyphs (used by <Medallion>) ───────────── */

/** Sure-footed: a hoofprint. */
export function IconHoof(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<>
        <path d="M10.6 4C7.4 4.4 5.3 8.6 5.3 13.2C5.3 17.2 7.2 20 9.6 20C10.6 20 11 19.2 11 17.8V4.6C11 4.2 10.9 4 10.6 4Z" />
        <path d="M13.4 4C16.6 4.4 18.7 8.6 18.7 13.2C18.7 17.2 16.8 20 14.4 20C13.4 20 13 19.2 13 17.8V4.6C13 4.2 13.1 4 13.4 4Z" />
      </>}
    />
  );
}

/** Safety rope: a carabiner. */
export function IconCarabiner(p: IconProps) {
  return (
    <Glyph
      {...p}
      line={<>
        <path d="M15.6 4.6C14.8 3.6 13.6 3 12.2 3H10C8.3 3 7 4.3 7 6V17.6C7 19.5 8.5 21 10.4 21H12C16.2 21 19 17.6 19 12.6C19 11.1 18.7 9.7 18.2 8.5" />
        <path d="M15.6 4.6L13.4 12.2" />
      </>}
    />
  );
}

/** Two to one: a short bar (risk) and a bar twice its height (reward). */
export function IconRatio(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<>
        <rect x="4.5" y="13" width="5.5" height="7" rx="1.25" />
        <rect x="14" y="6" width="5.5" height="14" rx="1.25" />
      </>}
      line={<path d="M2.5 21.5H21.5" />}
    />
  );
}

/** Five for five: a checklist board with a tick. */
export function IconClipboard(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<>
        <rect x="4.5" y="4.5" width="15" height="17" rx="2.25" />
        <rect x="9" y="2.5" width="6" height="4" rx="1.25" />
      </>}
      cut={<path d="M8.5 13.75L11 16.25L15.75 11" />}
    />
  );
}

/** Written down: a pencil. */
export function IconPencil(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<path d="M15.5 4.5L19.5 8.5L9 19L4 20L5 15Z" />}
      cut={<path d="M13.25 6.75L17.25 10.75" />}
    />
  );
}

/** Spread out: a pie in three slices. */
export function IconPie(p: IconProps) {
  return (
    <Glyph
      {...p}
      body={<circle cx="12" cy="12" r="9" />}
      cut={<path d="M12 3V12L19 17.6M12 12L4.2 16.5" />}
    />
  );
}

/** Moving up: steps. */
export function IconSteps(p: IconProps) {
  return <Glyph {...p} body={<path d="M3 20.5V15.5H8.5V10.5H14V5.5H21V20.5Z" />} />;
}

/** Every Climb icon by name (for docs, the art sheet and tests). */
export const GAME_ICONS = {
  IconLearn, IconTrade, IconCoach, IconLeagues, IconProfile,
  IconCairn, IconHeart, IconGoal, IconXp, IconTent,
  IconBook, IconCandle, IconChat, IconCrate, IconFlag, IconCompass, IconTick, IconLock,
  IconHoof, IconCarabiner, IconRatio, IconClipboard, IconPencil, IconPie, IconSteps,
} as const;

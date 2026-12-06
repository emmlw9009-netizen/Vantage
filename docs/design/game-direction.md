# Vantage game direction: "The Climb"

Status: v1, 2026-12-06. Author: Opus designer. Build plan: `docs/plans/2026-12-06-game-mode.md`.
Skills applied: frontend-design (two-pass plan and review), ux-copy, accessibility-review, dataviz (charts stay on its rules).

**Precedence.** This document overrides `docs/design/direction.md` ("Blue Pencil") wherever they conflict. Blue Pencil still governs anything this file does not mention: the five check marks, accounting grammar in money tables, chart rules, copy voice, legal layout, the consent gate and the AI notice. `docs/design/brand.md` and `public/brand/` are unchanged: the engraved V-tick monogram, the name Vantage, and the coach Nova.

---

## Contents

1. What the owner asked for, and what was wrong
2. Research: what makes the genre work
3. How the direction was reached (two passes)
4. The direction in one page
5. Product loop
6. Information architecture and navigation
7. Visual system (tokens, type, shape, depth, icons, illustration, Nova, motion, sound)
8. Screens: phone first (390px), then desktop
9. The lesson player and its exercise types
10. How the course maps onto units and nodes
11. Gamification rules, with exact numbers
12. Plans: what gamification adds to Free, Premium and Elite
13. Legal surfaces that must survive
14. Accessibility contract additions
15. What Blue Pencil keeps and what it gives up

---

## 1. What the owner asked for, and what was wrong

The brief: *a stock learning environment for people who don't know stocks and want it like a game, like Duolingo. It needs the lessons, the interactive coach and the paper trading, built out and more mobile friendly.*

What is wrong today (screenshots `expected-home.png`, `expected-app.png`):

- **It reads as a document, not a game.** Ledger paper, hairline rules, serif margin notes and a text-only nav are right for an accountant's desk. A beginner on a phone sees a dense page with no obvious "tap here next".
- **There is no loop.** Lessons, missions, XP and trades are all present but sit on separate pages. Nothing tells you what to do today, nothing counts your days, and nothing marks the moment you finish.
- **Lessons are long reads.** A lesson is a 4 to 6 minute article plus a 1 or 2 question quiz at the end. The genre teaches through one idea per screen with an answer after every screen.
- **The phone is second-class.** The phone gets a hamburger menu and a top bar. There's no thumb-reachable tab bar and no full-screen lesson mode.
- **XP is a number with no consequence.** No streak, no daily goal, no league, no celebration and no mistake budget. Levels exist (`LEVELS` in `src/lib/course.ts`) but you never see yourself level up.

What is right and stays: the content (19 lessons, 10 missions), the simulator and its five pre-flight checks, Nova's trade reviews, the honest plan rules, and every legal surface.

Note on scope: the brief says "21+ lessons". `src/lib/course.ts` has **19 lessons in 6 modules**. This plan maps all 19, plus the 10 missions. If two more lessons are wanted, they slot into the node table in §10 without other changes.

---

## 2. Research: what makes the genre work

Sources: public product write-ups and coverage of Duolingo (the path redesign, Energy replacing Hearts in 2025, Streak Freeze, leagues), Brilliant (ustwo's case study on engagement beyond week one), Mimo (Built for Mars notes on variable rewards and effort), Zogo (bite-size finance lessons, FINRA content partnership), and finance-learning apps on the stores (Finademy, EquiTrek, Bloom, Simple Stock). UXKIN screen search was unavailable (the account needs a plan). The patterns below are genre conventions, not any one app's art.

| Mechanic | Why it works | What Vantage takes |
|---|---|---|
| A single vertical path of nodes | It removes choice paralysis. There's always exactly one "next" node, and the whole course is visible as distance. | Yes. One path, units as sections, a gentle zig-zag. |
| Bite-size lessons of one idea per screen | Each screen is a 10 to 20 second win, and feedback arrives before attention drifts. | Yes. 6 to 10 screens per node, about 3 minutes. |
| A top progress bar and a sticky Check button | You always know how far you are and where to tap. | Yes. |
| An instant feedback sheet | Correct or incorrect, with the right answer and a one-line why, in the same spot every time. | Yes. It is the main teaching moment. |
| Missed questions come back at the end | Retrieval practice without punishment. | Yes. |
| Daily goal plus a streak | A small, achievable daily promise. Loss aversion keeps the habit going, which is also its dark side. | Yes, with a freeze, no guilt copy and no paid repair (§11.4). |
| A mistake budget (hearts, energy) | It slows down guessing. Used as a paywall, it's resented. | Yes, but practice always earns hearts back and the paywall is never the only way on (§11.5). |
| Weekly leagues | Light competition, reset every week so nobody is permanently behind. | Yes. Until real accounts exist, it ranks you against clearly labelled Demo profiles (§11.6). |
| Achievements | Long-horizon goals beyond today. | Yes, only for process and learning, never for profit or trade volume. |
| Celebration screens | They mark the end of effort. | Yes, for learning and process only. Nothing celebrates a fill or a profit (Robinhood settlement, `docs/legal/research-report.md`). |
| A mascot | A face for feedback. It makes "wrong" feel like coaching. | Yes. Nova becomes a character (§7.8). |
| A bottom tab bar, chunky tappable buttons | Thumb reach, obvious affordance. | Yes. |
| Sounds and haptics | Reward texture. | Optional, off by default. |

What we leave out: gems or any second currency, loot boxes, paid streak repair, timers that pressure, push notifications by default, and "you'll lose your streak!" messages.

---

## 3. How the direction was reached (two passes)

### Pass 1 draft: "Duolingo for stocks"

White page, a bright lime-green primary, a rounded geometric font (Nunito-like), all-caps buttons, a friendly owl-shaped bird as coach, an orange flame streak, gems, a treasure chest every few nodes, confetti everywhere, and coins and rockets for the stock theme.

### Review: what would any AI produce for "gamified stock learning"?

Two defaults show up every time. One is a Duolingo clone (green, a round font, caps, a bird, a flame, chests). The other is a "fintech arcade" (dark navy, neon green, rockets, coins, confetti on every trade, slot-machine motion). The first is legally off-limits and the second is the exact gamification regulators have gone after.

| Draft element | Verdict | Revision |
|---|---|---|
| Lime-green primary | Duolingo's colour. "Finance means green" is the first association too. | **Cobalt**, the brand's own blue pencil at full strength. Green-teal (**Pine**) means only "correct". |
| A rounded font, caps buttons | The clone font and caps are the clone voice. | **Archivo Expanded at weight 800** for display and buttons. It's chunky and sporty, without the rounded-friendly cliché. Buttons use **sentence case**. Archivo is already the brand face. |
| A bird mascot | Too close to the owl. | **Nova, a mountain goat** in a cobalt scarf. Goats are sure-footed: they don't fall because they check every foothold, which is the whole course in one animal. |
| Flame streak | Generic. | **A cairn**, the stack of stones hikers leave to mark a trail. One stone per day. Colour: **Alpenglow**. |
| Chests, gems, coins, rockets | A second currency invites dark patterns. Rockets imply "stocks to the moon". | **One currency (XP)**. A **Cache** node gives a small XP bonus. No coins or rockets anywhere. |
| Confetti | The Robinhood confetti problem. Also generic. | **Contour burst**: topographic rings expand from the finished node. Never on trades. |
| A plain scrolling list of nodes | Fine, but anonymous. | **A trail** drawn as a dashed SVG line between nodes over a faint **topographic map**. Contour lines echo the brand's guilloché field (`brand.md` §2) and the shape of a price chart. |

**The idea that came out of the review:** the name already gives us the world. A *vantage* point is the high place you climb to so you can see clearly. Learning to invest is the climb, the units are stages of the trail, the checkpoints are summits, and Nova is the goat who knows the footing. It is specific to Vantage, it isn't a casino, and it never implies that money goes up: elevation is *knowledge* (XP), not returns.

Chanel check: I removed a planned "elevation in feet" readout for XP. It was cute, confusing, and one more number on screen.

---

## 4. The direction in one page

**Name:** The Climb.

**Concept:** learning the market is a climb to a vantage point. One trail of short lessons, a daily cairn of progress, practice trades in a simulator, and Nova, a sure-footed coach, beside you on every step.

**Signature (all boldness spent here):** the **trail**. A dashed path zig-zags up a faint topographic map. Nodes are chunky coins with a solid lip. Nova stands beside the next node, and each finished unit ends at a summit flag. Everything else is quiet and well made: plain names, one family of type, and colour with one job each.

**Principles**

1. **Always one obvious next tap.** Every screen has one primary button, cobalt, at the bottom within thumb reach.
2. **Reward learning and process, never volume or profit.** XP comes from lessons, practice and well-planned trades. P&L earns nothing.
3. **Mistakes are coaching, not punishment.** Hearts refill, practice earns them back, and Nova's "not quite" is kind and specific.
4. **Plain words for mechanics.** Streak, XP, hearts, daily goal, league. Only the visuals carry the theme. A beginner should never decode a metaphor to know what a number means.
5. **Money stays calm.** Gains are ink with ▲ and a sign, losses red with ▼ and −, exactly as in Blue Pencil. No celebration sits next to a price.

---

## 5. Product loop

```
 open app ──► Learn tab: streak cairn, daily-goal ring, hearts (top bar)
     │                    │
     │                    ▼
     │        the trail: Nova stands at the next node ──► tap ──► node card ──► Start
     │                                                                   │
     │                    ┌──────────────────────────────────────────────┘
     │                    ▼
     │        lesson player: 6–10 screens, check, feedback sheet, missed ones come back
     │                    │
     │                    ▼
     │        lesson complete ──► XP count-up ──► streak +1 stone (first of the day)
     │                    │       ──► daily goal met? ──► level up? achievement?
     │                    ▼
     │        next node is a Practice trade ──► Trade tab opens SPY with a 3-step guide
     │                    │
     │                    ▼
     │        trade fills ──► Nova's review card (five checks, score loop) ──► process XP
     │                    │       (no celebration of the fill or of P&L)
     │                    ▼
     └──────── back to the trail; the node is ticked; the League tab shows this week's rank
```

Session targets: the first session takes **under 3 minutes from landing to the first correct answer** (onboarding is 4 short steps, then node 1 starts). A typical day is one or two nodes, about 5 minutes.

---

## 6. Information architecture and navigation

### 6.1 Tabs

| Tab | Label | Route(s) | What's inside |
|---|---|---|---|
| 1 | **Learn** | `/learn` (app home), `/learn/play/[nodeId]`, `/learn/practice`, `/learn/[slug]` (guidebook) | The trail, the node card, the lesson player, practice, the guidebook (the full lesson text) |
| 2 | **Trade** | `/dashboard` (Portfolio), `/markets`, `/markets/[symbol]`, `/journal`, `/debrief` | The simulator. A segmented control at the top: Portfolio, Markets, Journal |
| 3 | **Coach** | `/coach` | Chat with Nova, today's allowance, suggested questions from your last trade |
| 4 | **Leagues** | `/leagues`, `/community` | A segmented control: League, Challenges, Community |
| 5 | **Profile** | `/profile`, `/profile/achievements`, `/settings`, `/upgrade` | Stats, streak calendar, achievements, plan, settings, legal links |

Route decisions:
- `/learn` becomes the app home. After onboarding and from the logo, users land on `/learn`. `/dashboard` keeps its URL as the Trade tab's Portfolio, so every existing link and verify selector still resolves.
- The lesson player (`/learn/play/*`) and the onboarding run **full screen with no tab bar** (the genre's focus mode). The close button returns to `/learn`.
- `/learn/[slug]` stays as the **guidebook**: the full lesson article, with key points and sources, reachable from each unit banner. Its in-page quiz is removed (the quiz lives in the player now) and replaced by a "Practice this lesson" button.
- Public `/lessons/[slug]` and the calculators stay as they are (SEO). They pick up the new tokens.

### 6.2 Phone shell (below 1024px)

```
┌──────────────────────────────────────┐  status bar (OS)
│ [cairn 12]   [goal ring 30/40]  [♥ 5] │  56px top bar (Learn tab only, other tabs show their title)
├──────────────────────────────────────┤
│                                      │
│              content                 │
│                                      │
├──────────────────────────────────────┤
│  Learn   Trade   Coach  Leagues  You │  64px + safe-area; icon 28px above a 12px label
└──────────────────────────────────────┘
```

- The tab bar is fixed, on `--sheet` with a 2px `--edge-soft` top border. The active tab gets a filled icon in cobalt, its label in cobalt weight 700, and a 4px cobalt pill behind the icon (40×32, radius 10). Inactive tabs: outline icon in `--ink-2`.
- Labels are always visible (not icon-only). The touch target per tab is the full column, at least 64×64.
- The "Profile" tab label reads **You** on phones below 360px wide, to fit.
- Blue Pencil's 44px legal status bar is **removed on phone**. The legal line moves to: a `Simulated` tag on every Trade surface header (§13), the Profile tab's footer, and the onboarding consent. It stays on desktop in the rail footer.
- Toasts sit 12px above the tab bar (unchanged rule: never cover controls).

### 6.3 Desktop shell (1024px and up)

```
┌───────────────┬──────────────────────────────────┬──────────────────────┐
│ ▼ Vantage     │                                  │ Trail log (sticky)   │
│               │                                  │  streak  goal  ♥     │
│ ◆ Learn       │      content column, max 600     │  league card         │
│ ○ Trade       │      (Trade pages widen to 920)  │  daily goal ring     │
│ ○ Coach       │                                  │  Nova tip            │
│ ○ Leagues     │                                  │  plan card (Free)    │
│ ○ Profile     │                                  │                      │
│               │                                  │                      │
│ Settings      │                                  │                      │
│ Terms Privacy │                                  │                      │
│ Disclaimer    │                                  │                      │
│ Simulated...  │                                  │                      │
└───────────────┴──────────────────────────────────┴──────────────────────┘
   240px rail          fluid                           340px (≥1280 only)
```

- The rail holds the solid monogram (28px) and the live wordmark, five items (icon 28px plus label 17px, row height 52, radius 14; the active row has a `--cobalt-soft` fill and a 2px cobalt border), then Settings and the legal links, then the one-line simulator notice.
- The right column ("Trail log") appears at 1280px and up on Learn, Leagues and Profile. On Trade pages the content widens instead, because the ticket and chart need the room.
- Search (⌘K) moves into the Trade tab header. It is no longer global chrome.

---

## 7. Visual system

### 7.1 Palette

Each colour has one job. Fills use the base value with white text in light mode and with `--paper` text in dark mode. Text in a colour uses the `-text` value. Every 3D element has a `-lip` (a solid, darker underside).

**Light (default)**

| Token | Hex | Job |
|---|---|---|
| `--paper` | `#F2F5EF` | Page. A paler, brighter version of the ledger sage. |
| `--sheet` | `#FFFFFF` | Cards, tiles, sheets, the tab bar |
| `--well` | `#E6ECE3` | Recessed: progress-bar track, locked nodes, disabled fills |
| `--field` | `#FFFFFF` | Inputs |
| `--ink` | `#141C17` | Text, gains ("in the black") |
| `--ink-2` | `#45514A` | Secondary text |
| `--muted` | `#5A675F` | Tertiary text, captions |
| `--edge` | `#7C8E81` | Borders of interactive controls (3:1 or better) |
| `--edge-soft` | `#DCE4D8` | Card borders and dividers (decorative) |
| `--cobalt` | `#2C4BD1` | **Primary action, progress, the current node, the active tab.** Nova's marks use `--pencil`. |
| `--cobalt-lip` | `#1B3196` | Lip under cobalt buttons and nodes |
| `--cobalt-soft` | `#E4EAFF` | Selected tile, active rail row |
| `--pencil` | `#2443B5` | Cobalt as text, and Nova's check marks and score loop (unchanged token) |
| `--pine` | `#0A7D70` | **Correct.** Completed checks in lessons, the correct sheet |
| `--pine-text` | `#08695E` | Pine as text |
| `--pine-lip` | `#06564D` | |
| `--pine-soft` | `#DBF2EC` | Correct sheet background, a correct tile |
| `--red` | `#B42318` | **Wrong, loss, risk, destructive.** (unchanged) |
| `--red-lip` | `#7E180F` | |
| `--red-soft` | `#FCE5E2` | Incorrect sheet background, a wrong tile |
| `--gold` | `#F5B52A` | **XP and rewards.** XP chips, completed nodes, achievement medals. Ink text on it. |
| `--gold-text` | `#8A5A00` | Gold as text ("+20 XP") |
| `--gold-lip` | `#B47C0A` | |
| `--gold-soft` | `#FFF1C9` | |
| `--glow` | `#F2683A` | **Streak** (Alpenglow). The cairn, the streak calendar. Ink text on it. |
| `--glow-text` | `#B4441B` | |
| `--glow-lip` | `#B4441B` | |
| `--glow-soft` | `#FFE6DB` | |
| `--rose` | `#E2405A` | **Hearts.** Icon fill only. The count beside it is ink. Never white text on rose (4.1:1). |
| `--rose-lip` | `#A52A3F` | |
| `--unit-1` … `--unit-6` | `#2C4BD1` cobalt, `#4A6B2F` moss, `#7B3FA0` plum, `#1D6A86` lake, `#3E4C66` slate, `#6B4E2E` earth | Unit banner fills and the current node of that unit (white text, 6.07 to 8.64:1). Only unit 1 shares a colour (cobalt) with a game meaning, and that meaning is progress, which fits. |
| `--topo` | `#DCE4D8` | Contour lines (one step off paper, like the brand's guilloché) |
| `--on-fill` | `#FFFFFF` | Text on cobalt, pine, red and unit fills |
| `--gain`, `--loss`, `--series-1`, `--series-2`, `--grid` | unchanged | Money and charts (Blue Pencil §4) |
| `--shadow-float` | unchanged | Dialogs, sheets, menus |

**Dark ("night trail")**

| Token | Hex | | Token | Hex |
|---|---|---|---|---|
| `--paper` | `#0E1511` | | `--pine` | `#3CC4B0` |
| `--sheet` | `#17201B` | | `--pine-text` | `#3CC4B0` |
| `--well` | `#1F2A24` | | `--pine-lip` | `#1E8576` |
| `--field` | `#0B110E` | | `--pine-soft` | `#0F362F` |
| `--ink` | `#E6EDE7` | | `--red` | `#FF8D80` |
| `--ink-2` | `#AEBBB2` | | `--red-lip` | `#C4544A` |
| `--muted` | `#8D9B93` | | `--red-soft` | `#3D1B17` |
| `--edge` | `#62756A` | | `--gold` / `-text` | `#F7C04A` |
| `--edge-soft` | `#26332C` | | `--gold-lip` | `#B58A1F` |
| `--cobalt` | `#7C97FF` | | `--gold-soft` | `#3A2E0F` |
| `--cobalt-lip` | `#4561D6` | | `--glow` / `-text` | `#FF8A5C` |
| `--cobalt-soft` | `#1C2852` | | `--glow-lip` | `#C15A33` |
| `--pencil` | `#97ACFF` | | `--glow-soft` | `#40231A` |
| `--on-fill` | `#0E1511` | | `--rose` | `#FF6F86` (lip `#C24158`) |
| `--topo` | `#1C2721` | | `--unit-1…6` | `#7C97FF`, `#A8D08A`, `#C79BF0`, `#6CC3E0`, `#9DB0D3`, `#D9B58C` |

Contrast, computed for these values: ink on paper 15.8 (light) and 15.6 (dark). Muted on well 4.94 (light) and 5.12 (dark). White on cobalt 6.92. White on pine 5.02. Ink on gold 9.54. Ink on glow 5.64. Every dark fill with `--paper` text is 6.8 or higher. Unit fills: white text 6.07 to 8.64 (light), `--paper` text 6.81 to 10.63 (dark). `--edge` against paper and sheet is 3.16 to 3.77 in both themes (non-text 3:1). `pine-text` on `pine-soft` is 5.61, and `pencil` on `cobalt-soft` is 6.88. `verify.cjs`'s `tokenContrast()` is extended to cover these pairs (plan T1).

Colour rules:
- **Cobalt acts and shows progress.** Primary buttons, the progress bar, the current node, the active tab, links in lesson copy.
- **Pine means correct. Red means wrong, loss or risk.** A wrong answer and a losing trade share red on purpose: both are "this cost you".
- **Gold is earned.** XP numbers, completed nodes, medals. Gold never sits beside a dollar figure.
- **Alpenglow is the streak, rose is hearts.** Nothing else uses them.
- Gains and losses in the simulator stay exactly as in Blue Pencil (ink ▲ +, red ▼ −).
- No gradients except one: the progress-bar fill has a 4px `rgba(255,255,255,.35)` highlight stripe along its top (the sheen that makes it feel physical). No glows.

### 7.2 Type

One family, already installed and self-hosted: **Archivo Variable** (weight 100–900, width 62–125). **Literata** is kept only for long reading (the guidebook) and for Nova's generated words (coach chat, review cards). That keeps the existing AI-voice rule and adds no font downloads.

Why not change: a rounded face is the genre cliché and the clone tell. Archivo's width axis gives a chunky, sporty display at `wdth 118, wght 800` that matches the brand wordmark (set in Archivo at width 125), so the logo and the game speak the same voice.

| Role | Size / line (phone) | Desktop | Settings |
|---|---|---|---|
| Display (celebrations, big numbers) | 40/44 | 48/52 | wdth 125, wght 850, tracking −0.01em, tabular |
| Title (screen titles, unit names) | 26/30 | 30/34 | wdth 118, wght 800 |
| Prompt (exercise question) | 22/28 | 24/30 | wdth 105, wght 750 |
| Heading | 19/24 | 20/26 | wdth 110, wght 750 |
| Body | 17/25 | 17/26 | wdth 100, wght 450 |
| Button | 17/20 | 17/20 | wdth 112, wght 800, **sentence case**, tracking +0.005em |
| Small | 15/20 | 15/21 | wdth 100, wght 500 |
| Caption, tab labels, chips | 13/16 | 13/16 | wdth 105, wght 650 |
| Nova (generated) | 17/27 | 17/28 | Literata 420 |

Rules: no all-caps anywhere (buttons included). Numbers are tabular (`font-variant-numeric: tabular-nums`). Line length up to 60ch in the player and 72ch in the guidebook.

### 7.3 Shape and radius

| Token | Value | Used on |
|---|---|---|
| `--r-chip` | 10px | Chips, tags, the tab pill |
| `--r-control` | 14px | Buttons, inputs, segmented controls |
| `--r-tile` | 18px | Answer tiles, list rows that are tappable |
| `--r-card` | 22px | Cards (league row group, stat cards, node card) |
| `--r-sheet` | 28px | Bottom sheets (top corners only), dialogs |
| nodes, avatars, medals | 50% | |

Border width is **2px** on cards, tiles and controls. Hairlines (1px) appear only inside money tables (accounting grammar is kept there).

### 7.4 Depth: the chunky 3D style

Depth is a **solid lip**, never a blurred shadow. The lip is a darker underside that disappears when pressed.

```css
.btn {               /* primary */
  height: 56px; border-radius: var(--r-control); padding: 0 24px;
  background: var(--cobalt); color: var(--on-fill);
  box-shadow: 0 4px 0 var(--cobalt-lip);
  transform: translateY(0); transition: transform 80ms, box-shadow 80ms;
}
.btn:active { transform: translateY(4px); box-shadow: 0 0 0 var(--cobalt-lip); }
.btn:disabled { background: var(--well); color: var(--muted); box-shadow: 0 4px 0 var(--edge-soft); }
.btn-secondary { background: var(--sheet); color: var(--pencil); border: 2px solid var(--edge); box-shadow: 0 4px 0 var(--edge); }
.btn-ghost { background: transparent; color: var(--pencil); box-shadow: none; }          /* text button */
.tile { background: var(--sheet); border: 2px solid var(--edge-soft); box-shadow: 0 3px 0 var(--edge-soft); border-radius: var(--r-tile); min-height: 56px; }
.tile[aria-checked="true"] { background: var(--cobalt-soft); border-color: var(--cobalt); box-shadow: 0 3px 0 var(--cobalt); }
.node { width: 72px; height: 72px; border-radius: 50%; box-shadow: 0 6px 0 var(--node-lip); }
```

Variants: `btn-pine` (Continue on the correct sheet), `btn-red` (Got it on the incorrect sheet), `btn-gold` (Claim on a cache). Sizes: `lg` 56px (full-width bottom actions), `md` 48px, `sm` 40px (inline). The focus ring is 3px `--ink` at 2px offset, outside the lip.

Cards: `--sheet` fill, 2px `--edge-soft` border, a 2px bottom lip in `--edge-soft`. Floating sheets and dialogs keep `--shadow-float`.

### 7.5 Icons

- A **custom inline SVG set** in `src/components/game/icons.tsx`: a 24-unit grid, 2.25 stroke with round caps and joins, outline and filled variants. Tabs (trail sign, candlestick, Nova head, peak flag, person), stats (cairn, heart, goal ring, and the XP mark: a small summit triangle), node glyphs (open book, candle, chat bubble, crate, flag, compass for Elite plan), and exercise helpers (speaker-free; we have no audio exercises).
- `lucide-react` stays only for utility glyphs: close, chevrons, search, external link, info.
- No sparkle icons for AI (Blue Pencil rule kept). Nova's face is the AI's icon.

### 7.6 Illustration: the topo map

- **`src/lib/topo.ts`** generates contour lines from a seed: 6 to 14 closed, gently perturbed rings around 1 to 3 peaks (sum-of-sines radius noise, like the brand's guilloché generator). It returns SVG path strings. It's pure and deterministic, so server and client render the same.
- Used as: the trail background (one map per unit, seeded by unit id, `--topo` stroke 1.25px, behind nodes); the unit banner texture (white at 18% opacity on the unit colour); celebration backgrounds; achievement medallions; empty states.
- Never behind body text in the player. Never at more than one step off its ground.

### 7.7 The trail

- Node vertical pitch 104px. Horizontal offset follows the 8-step pattern `[0, 48, 72, 48, 0, −48, −72, −48]` px from the column centre (desktop multiplies by 1.25).
- The trail is a single SVG path through node centres (Catmull-Rom smoothing). The finished part is solid 6px `--gold` with a round cap. The rest is 6px `--edge-soft` dashed 2 12. It is drawn under the nodes.
- Node states:

| State | Fill / lip | Glyph | Extra |
|---|---|---|---|
| Locked | `--well` / `--edge-soft` | the kind's glyph in `--muted` | lock badge only on plan-locked units (tag "Premium") |
| Current | unit colour / unit lip | white glyph | a 6px progress ring around it (screens done in a paused session); a "Start" bubble above it; Nova stands beside it |
| Done | `--gold` / `--gold-lip` | ink tick (a plain check, not the monogram) | tap to replay |
| Done, perfect | `--gold` with a 3px white inner ring | ink tick | |
| Mission (not done) | `--sheet` with a 2px unit-colour border | unit-colour glyph | never locked by order (§11.1) |
| Checkpoint | 88px, unit colour | white flag | "Unit check" label under it |
| Cache | 64px, `--gold-soft` with a gold border | crate | closed until reached |

- Nova stands on the opposite side of the current node's offset (if the node is right of centre, Nova is left), at 96px tall, in the "point" pose, and switches to "wave" on first load each day.
- Unit banner: sticky at the top under the stat bar, 76px tall, `--unit-n` fill, radius 22, a 4px darker lip, the topo texture. Line 1 (caption, white 80%): "Unit 2". Line 2 (heading, white): "Risk first". On the right, a secondary button on white at 20%: "Guidebook". When the next unit's divider scrolls under it, the banner swaps (no animation beyond a 150ms crossfade).
- Between units: a 64px divider with a summit-flag glyph and the next unit's title in `--muted`.

### 7.8 Nova, the character

Nova keeps her name, her role and every label. She becomes visible as a **mountain goat**: compact, geometric, friendly, never cartoon-slapstick.

Construction (viewBox 0 0 120 120, built from circles, rounded rectangles and quadratic curves, no outlines thinner than 3px so it holds at 32px):
- Head: a rounded trapezoid, snow coat `--nova-coat` (`#F6F3EC` in both themes), 3px `--ink` outline.
- Horns: two short curves sweeping back, `--nova-horn` (`#B9A587`). Not a V shape, so it never competes with the monogram.
- Ears: two leaf shapes, angled out. They carry most of the expression.
- Beard: a small tuft.
- Eyes: ink ovals with a white glint. Brows are 3px ink strokes used only in "think" and "concern".
- Scarf: `--cobalt` with a `--cobalt-lip` fold. It's the brand link.

Poses (one component, `<Nova mood="…" size={…} />`, inline SVG, no images):

| Mood | Used when | Change |
|---|---|---|
| `idle` | Default, tab headers | ears level, soft blink every 6s (not under reduced motion) |
| `wave` | First open of the day, onboarding | a hoof raised |
| `point` | Beside the current node, teach cards | head turned three-quarters, ears forward |
| `cheer` | Correct answers (small), lesson complete (large) | jump, ears up, eyes closed happy |
| `think` | Coach is typing, hard exercises | head tilt, one brow up |
| `concern` | Wrong answer, out of hearts | ears down, brows in. **Gentle, never sad or guilt-tripping.** |
| `rest` | Streak freeze used, no hearts and waiting | lying down, eyes closed |

Sizes: 32 (chat avatar, tab icon variant), 56 (lesson player), 96 (trail), 160 (celebrations, onboarding).

**Labelling.** Whenever Nova's words are generated by the AI (coach chat, trade reviews, Elite plan notes, debrief), they keep the Blue Pencil voice container: the byline "Nova" with the "AI coach" tag and the AI-coach disclaimer link. Lesson copy, exercise feedback and celebration lines are **written by us**: Nova appears as an illustration beside them, with no byline and no AI tag, and the copy never claims she wrote it ("Nova says…" is not used in authored copy).

### 7.9 Motion

Library: **Motion** (`motion/react`, already installed) for everything in the app. GSAP stays for the landing hero only. All durations are short. Every animation has a reduced-motion fallback: an opacity fade of 120ms, or no motion at all.

| Moment | Motion | Reduced motion |
|---|---|---|
| Button press | the lip collapses: translateY 4px, 80ms | same (it's feedback, not decoration) |
| Answer tile select | scale 0.98 → 1, 120ms | none |
| Progress bar | width spring (stiffness 220, damping 26) | instant |
| Feedback sheet | slides up from 100% to 0, 220ms ease-out; Nova pops in at 60ms delay | fade 120ms |
| Wrong answer | the chosen tile shakes ±6px, 3 cycles, 300ms | a red border only |
| Correct streak inside a lesson (3, 5, 8 in a row) | a 12px "3 in a row" chip slides in above the sheet | static chip |
| Current node | a 2s slow breathing ring (scale 1 → 1.08, opacity .6 → 0), the only perpetual motion in the app, and only on the current node | none |
| Lesson complete | **contour burst**: 5 topo rings expand from the centre and fade (700ms). Nova jumps. XP counts up (600ms) | rings static, numbers appear |
| Streak +1 | a stone drops onto the cairn with a small settle (500ms), the number flips | the number changes |
| Level up | the level medal flips 180° to reveal the new level (600ms) | fade |
| Achievement | the medallion rises 24px and fades in, the topo ring draws (Motion `pathLength`, 800ms) | fade |
| League promotion | the tier badge slides up one step on a 3-step ladder (700ms) | fade |
| Page and tab change | none. Tabs swap instantly (the genre feels instant) | none |

Never animated: prices (no flashes), P&L, the order ticket, the review card's arrival beyond Blue Pencil's pencil-draw.

### 7.10 Sound and haptics

- **Sound effects: off by default.** A toggle sits in Profile > Settings and on the first lesson-complete screen ("Turn on sounds?"). They're generated with the Web Audio API (`src/lib/game/sfx.ts`, no audio files): correct (two rising sine notes, 90ms), wrong (one low triangle note, 120ms), complete (a 4-note arpeggio, 400ms), streak (a soft wood "tock", 80ms). Volume −18 dBFS.
- **Haptics:** on when sounds are on, using `navigator.vibrate` where supported: correct 10ms, wrong 25-40-25ms, complete 15ms. Never for trades.

---

## 8. Screens: phone first (390px), then desktop

Unless stated, every screen has the phone tab bar (§6.2) and the desktop rail (§6.3). Page padding is 16px on phone, 24px on tablet, 32px on desktop.

### 8.1 Onboarding (`/learn` first run; full screen, no tabs)

Four steps, one decision each, a progress bar at the top (cobalt, 8px, radius 4). Back is a chevron top-left. Consent is unchanged in substance and position: nothing is usable before it.

```
Step 1 of 4                                  ▢▢▢▢ progress
┌──────────────────────────────────────┐
│            [Nova wave 160]           │
│  Learn the stock market one small    │  Title 26
│  step at a time.                     │
│  Short lessons, a practice account   │  Body 17, ink-2
│  with $100,000 in simulated money,   │
│  and Nova, your AI coach.            │
│  First name  [__________________]    │
│  ┌────────────────────────────────┐  │
│  │ ☐ I'm 18 or older and I agree  │  │  the existing ConsentCheckbox, verbatim
│  │   to the Terms of Service and  │  │
│  │   Privacy Policy. I understand │  │
│  │   Vantage is an educational    │  │
│  │   simulator, not investment    │  │
│  │   advice.                      │  │
│  └────────────────────────────────┘  │
│ [            Continue            ]   │  disabled until consent is ticked
└──────────────────────────────────────┘
```

- Step 2, **"How much do you know about stocks?"**: three tiles, "I'm new to this", "I know a little", "I've traded before". These map to `profile.experience` (`new`, `some`, `experienced`).
- Step 3, **"Why are you here?"**: "Understand how investing works" (`learn`), "Start investing for the long term" (`long-term`), "Learn to trade actively" (`active`).
- Step 4, **"Pick a daily goal"**: four tiles with the minutes on the right. Light, 20 XP, about 5 min. Steady, 40 XP, about 10 min (preselected). Serious, 60 XP, about 15 min. Intense, 100 XP, about 25 min. Note under them: "You can change this any time in Profile."
- Final button: **"Start lesson 1"**, which opens node `foundations-1` in the player directly. Users who picked "I've traded before" also see a ghost button: **"Take the Unit 1 check to skip ahead"** (§11.1).
- The "Skip" link from the current onboarding remains on step 1 (it records consent only if ticked, as today), and later steps can be skipped with defaults.
- Desktop: a centred 480px column on `--paper` with Nova on the left at 200px when wider than 960px.

### 8.2 Learn: the trail (`/learn`)

```
┌──────────────────────────────────────┐
│ [▲▲ 12]       [◔ 30/40 XP]    [♥ 5]  │  stat bar: cairn + streak, goal ring, hearts (each is a button opening a sheet)
├──────────────────────────────────────┤
│ ┌──────────────────────────────────┐ │
│ │ Unit 2                [Guidebook]│ │  sticky unit banner, unit-2 moss
│ │ Risk first                       │ │
│ └──────────────────────────────────┘ │
│  ·  ·  ·  topo lines  ·  ·  ·         │
│              (✓)                     │  done (gold)
│                 ╲                    │
│                  (✓)                 │
│                 ╱      ┌─────────┐   │
│     [Nova]   ( bk )◄── │  Start  │   │  current node with bubble, Nova beside it
│                 ╲      └─────────┘   │
│                  ( cn )              │  mission node (outlined; cn = candle glyph)
│                 ╱                    │
│              ( bk )                  │  locked (well)
│              [crate]                 │  cache
│              ( ⚑ )  Unit check       │  checkpoint 88px
│ ───────── ⚑ Unit 3: Reading charts ─ │  divider
│              ...                     │
│                                      │
│ [ Practice ]  floating, bottom-right │  56px round secondary button: opens /learn/practice
└──────────────────────────────────────┘
```

- On load, the list scrolls so the current node sits at 40% of the viewport height.
- The stat-bar buttons open bottom sheets: **Streak** (§8.11), **Daily goal** (today's XP, the goal, a change-goal link), **Hearts** (count, next refill time, "Practice to earn a heart", and on Free, a quiet "Unlimited hearts come with Premium" link).
- Elite: a **"Nova's plan"** node (compass glyph, cobalt outline) is pinned above the current unit's banner. It's built from `learningPlan()` and opens a practice session over the plan's lessons.
- Free users reaching Unit 3: the unit banner shows a "Premium" tag. Lesson and checkpoint nodes show a small lock. Mission nodes stay open (§12). Tapping a locked node opens the honest paywall sheet (§8.14).
- Empty or first state: the trail starts at Unit 1 with node 1 current. Nova waves, and the bubble says "Start".
- **Desktop:** the trail is centred in the 600px column. The Trail log column on the right shows streak, daily goal, hearts, the League card (tier, rank, "12 XP to 2nd place"), and on Free a single plan card ("Premium: every unit, unlimited hearts and trades. $30 a month." with a "See plans" link). There is no other promotion.

### 8.3 Node card (popover)

Tap a node: a card (sheet, radius 22, 2px border in the unit colour, lip) anchors under the node, with an arrow pointing to it. On phone it's 320px wide and clamped inside the viewport.

```
┌───────────────────────────────┐
│ Position sizing               │  heading
│ Part 2 of 2: Do the math      │  small, ink-2
│ 8 screens, about 3 min  +20 XP│  small, muted; XP chip gold
│ [          Start           ]  │  btn lg, unit colour
└───────────────────────────────┘
```

- Done nodes: "Replay, +5 XP", plus a ghost "Read in the guidebook".
- Mission nodes: the mission title, its detail line, and the steps (§8.7), with "Go to Trade" (or "Ask Nova" for `ask-coach`, "Open Community" for `post-community`). If already met, "Done. +40 XP" shows.
- Checkpoint: "12 questions from this unit. Finish with at least one heart left to pass." with "Start the check". Locked checkpoints for experienced users read "Test out of this unit".
- Cache: "A supply cache. Reach it to open it." When reached: "Open", which plays the reward screen (+15 XP).

### 8.4 Lesson player (`/learn/play/[nodeId]`, full screen)

```
┌──────────────────────────────────────┐
│ ✕   [██████████░░░░░░░░░░]     ♥ 4   │  close 44px, progress bar 16px tall radius 8, hearts
│                                      │
│  [Nova 56]  ┌────────────────────┐   │  teach and some prompts show Nova + bubble
│             │ Which order fills  │   │
│             │ only at your price │   │
│             │ or better?         │   │  Prompt 22/28
│             └────────────────────┘   │
│                                      │
│  ┌────────────────────────────────┐  │
│  │ 1  Market order                │  │  tiles, 56px min, number key hint at left
│  └────────────────────────────────┘  │
│  ┌────────────────────────────────┐  │
│  │ 2  Limit order                 │  │
│  └────────────────────────────────┘  │
│  ┌────────────────────────────────┐  │
│  │ 3  Stop order                  │  │
│  └────────────────────────────────┘  │
│                                      │
├──────────────────────────────────────┤
│ [            Check             ]     │  sticky bottom, disabled until an answer
└──────────────────────────────────────┘
```

- Closing mid-lesson opens a confirm sheet: "Leave this lesson? Your progress in it will be saved for today." with "Keep going" (primary) and "Leave" (ghost). The draft lives in `sessionStorage` keyed by node and day.
- Keyboard: 1 to 9 select, Enter checks or continues, Esc opens the leave sheet. All tiles are radios in a `radiogroup` (or buttons for match and order, §9).
- Premium and Elite show "∞" in place of the heart count.
- **Desktop:** the same layout, centred at 640px wide, with the bottom bar spanning the full width. A 2px `--edge-soft` top border separates the bar, with the button right-aligned at 200px wide and a "Skip" ghost button left-aligned. Skip counts as wrong without costing a heart; it's offered on desktop and phone for `chart-spot` and `mini-trade` only.

### 8.5 Feedback sheet

```
┌──────────────────────────────────────┐   pine-soft background, 2px pine top border
│ [Nova cheer 48]  Correct             │   heading in pine-text
│ A limit order sets the worst price   │   the `why`, body 17, ink
│ you'll accept.                       │
│ [          Continue          ]       │   btn-pine
└──────────────────────────────────────┘

┌──────────────────────────────────────┐   red-soft, 2px red top border
│ [Nova concern 48]  Not quite         │   heading in red
│ Correct answer: Limit order          │   bold
│ A market order fills now at whatever │   the `why`
│ the price is.                        │
│ [           Got it           ]       │   btn-red. This question comes back at the end.
└──────────────────────────────────────┘
```

- The sheet slides over the bottom bar and takes its place. Focus moves to the sheet's heading, which is announced through `aria-live="assertive"` once.
- Copy rules: "Correct" and "Not quite" only. No "Awesome!", no emoji, no exclamation marks. Wrong copy never says "wrong". It shows the right answer and why.
- A "Report a problem with this question" link (13px, muted) on both sheets writes a local note for content review (no network).

### 8.6 Out of hearts

At 0 hearts the current exercise finishes and its sheet's button changes to "Continue", which opens:

```
┌──────────────────────────────────────┐
│          [Nova rest 120]             │
│  You're out of hearts                │  title
│  Hearts come back one every 30 min.  │
│  Next heart in 23 min.               │  live countdown, polite
│ [  Practice to earn a heart  ]       │  primary: a 5-question practice, no hearts at stake
│ [  Wait and come back later  ]       │  secondary: saves the draft, returns to /learn
│  Unlimited hearts are included in    │  small, muted (Free only), link: "See Premium"
│  Premium.                            │
└──────────────────────────────────────┘
```

Practice always works, on every plan, any number of times. Finishing it returns you to the exact screen you left with 1 heart.

### 8.7 Practice trade (mission node into the Trade tab)

- "Go to Trade" opens `/markets/[symbol]?node=<id>` (SPY by default, or the mission's `href`).
- A **guide strip** sits pinned under the Trade header: Nova at 32px, the mission title, and three steps as checkable rows that tick live from the ticket's state. Example for `use-stop`: "Pick a quantity", "Set a stop-loss below the price (try the −5% button)", "Place the order". The strip uses existing ticket state and never places anything itself.
- When `missionDone()` turns true, the strip turns pine: "Done. +50 XP" with a "Back to the trail" button. The trail later plays the node-complete animation. There is no celebration on the ticket or the fill.
- If a Free user is at the 10-trade limit, the strip says "You've used today's 10 trades. They reset at midnight, and this practice trade will be waiting." with "Back to the trail". The path is never blocked by this, since mission nodes don't gate (§11.1).

### 8.8 Lesson complete and the celebration sequence

After the last screen the player shows, in order (each one full screen, one button):

1. **Lesson complete.** Contour burst, then Nova cheers at 160px. Title: "Lesson complete". Three stat cards in a row (radius 18, 2px border in each colour, lip): **Total XP** (gold, "+25"), **Accuracy** (pine, "88%"), **Time** (cobalt, "2:41"). Button: "Continue".
2. **Streak** (only for the first qualifying activity of the day). A cairn with the new stone dropping in, then "12 day streak" at display size in alpenglow, and a week strip (Mon to Sun; done days show a filled alpenglow stone, frozen days a tent glyph). Copy: "You've practised 12 days in a row." Button: "Continue".
3. **Daily goal met** (only when crossed today): goal ring filling to full, "Daily goal met. 40 of 40 XP." Button: "Continue".
4. **Level up** (when crossed): medal flip, "Level 3: Trader". Button: "Continue".
5. **Achievement** (one screen each, at most 2, the rest wait for the Profile badge): medallion, its name and the criterion in plain words. Button: "Continue".
6. **Unit complete** (after a checkpoint): a summit flag on a topo peak, "Unit 2 complete: Risk first", plus "Streak freeze earned" if one was granted. Buttons: "Continue" and a ghost "Share" (the existing share-card pattern with "Educational simulator. Not investment advice." baked in).

Then the player returns to `/learn`, where the finished node ticks gold and the trail's solid line extends (400ms draw).

Desktop: the same screens, centred at 560px.

### 8.9 Practice (`/learn/practice`)

- The entry is the floating "Practice" button on the trail, plus the hearts sheet and the out-of-hearts screen.
- Header: "Practice". Three cards:
  1. **Mistakes review**: "12 questions you missed" (from `mistakes`), "Start".
  2. **Unit refresh**: a picker for completed units, "10 questions from a unit you've finished".
  3. **Nova's plan** (Elite; others see it locked with the plan tag, no hard sell).
- A session is 5 to 10 graded exercises, never costs hearts, gives 10 XP, and **+1 heart** if you were below the maximum.
- With nothing finished yet: "Finish your first lesson to unlock practice." with "Go to lesson 1".

### 8.10 Trade tab (restyle of Home, Markets, Symbol, Journal)

The simulator keeps all its logic and Blue Pencil's data grammar. It moves into the new shell and components:

- **Header (phone):** title "Trade", a `Simulated` tag, a search icon button, and the account readout ("$100,150.47", with ▲ +0.15% in ink). Under it, a segmented control (radius 14, 2px edge, selected segment is a cobalt-soft fill with a cobalt border): **Portfolio**, **Markets**, **Journal**.
- **Portfolio (`/dashboard`):** a card "Today's practice" (the next mission node, or "Place a planned trade" with the five-check strip as a reminder), then Positions as a ledger list in a card (rows 56px, symbol 17/700, quantity muted, P&L right-aligned with arrow and sign), open orders, and the equity chart (dataviz rules). The "Start here" checklist is replaced by the trail's mission nodes.
- **Markets:** a search field, then list rows in a card (64px: ticker chip, name, sparkline, price, change with arrow). Watchlist first.
- **Symbol and order ticket:** the chart, then the ticket as a card with chunky controls. Buy and Sell are a segmented control (Buy cobalt-fill, Sell sheet with an ink border: **Sell is not red**). Quantity is a stepper with 48px buttons. Stop and target quick buttons are chips (40×48 minimum). The **pre-flight check** keeps its five rows and live ticks in blue pencil. The submit button is `btn lg` cobalt "Buy 12 NVDA", with the summary strip directly above it. Guide strip (§8.7) when opened from a node.
- **Review card:** keeps the Blue Pencil marked-ticket design (check strip and score loop) inside a card. Underneath, a pine chip "+8 XP for planning" appears only when process XP was awarded (§11.3). Never a P&L-based message.
- **Journal:** unchanged data, restyled into cards.
- **Desktop:** the rail plus a 920px content area; the Symbol page keeps the chart left and the ticket right.

### 8.11 Streak sheet

A bottom sheet (phone) or popover (desktop) from the stat bar: the cairn at 96px, "12 day streak", "Longest: 19 days". A month calendar (7 columns, 40px cells; done days are alpenglow circles, frozen days a tent glyph in cobalt, today ringed). A freeze row: "Streak freezes: 2 of 2. A freeze covers a day you miss, automatically. You earn one every 7 days of streak and for each unit you finish." No buy button, no repair offer.

### 8.12 Coach tab (`/coach`)

- Header: Nova at 56px (idle, and "think" while streaming), "Nova", the "AI coach" tag, and the AI-coach disclaimer link. A right-aligned allowance chip on Free: "7 of 10 messages left today".
- Suggested prompts as chips (2 rows, horizontally scrollable): "Review my last trade", "Explain stop-losses simply", "What should I practise next?". The suggestions draw on the last trade and the current node.
- Messages: the user's on the right in a cobalt-soft bubble (radius 18, bottom-right 6). Nova's on the left in a sheet bubble with a 2px `--pencil` left border, Literata, byline and tag above each Nova turn (Blue Pencil voice container). The offline-mode label is unchanged.
- The composer is pinned above the tab bar: 48px field, round 48px cobalt send button.
- At the Free limit: the composer is replaced by "You've used today's 10 messages. They reset at midnight." with ghost "See Premium" and primary "Practise a lesson instead".

### 8.13 Leagues tab (`/leagues`, with `/community`)

```
┌──────────────────────────────────────┐
│ Leagues                              │
│ [ League | Challenges | Community ]  │  segmented
│ ┌──────────────────────────────────┐ │
│ │ [badge] Ridge league             │ │  tier badge 56px (topo peak, tier colour)
│ │ Top 3 move up. Ends in 2 days 4h │ │
│ └──────────────────────────────────┘ │
│ ⓘ You're ranked against demo         │  Demo notice, always visible above the table
│   profiles. They're simulated        │
│   sample players, not real people.   │
│  1  [av] Maya C.   Demo     412 XP   │  promotion zone rows: pine-soft background
│  2  [av] You                380 XP   │  your row: cobalt-soft, 2px cobalt border, Elite badge if Elite
│  3  [av] Diego R.  Demo     344 XP   │
│ ───── Promotion zone ─────           │  pine divider label
│  4 … 12                              │
│ ───── Demotion zone ─────            │  red divider label
│ 13 … 15                              │
└──────────────────────────────────────┘
```

- Rows are 60px: rank (tabular), a 40px avatar (initials on a hue, as `community-seed.ts`), name, the "Demo" tag on every demo row, and weekly XP right-aligned. No return, P&L or discipline figures in the league (leagues rank learning XP only).
- Before your first XP of the week: "Earn XP this week to join the Ridge league." with "Go to the trail". Last week's tier is kept (no demotion for being away).
- **Week end:** on the first open after the week closes, a result screen: promoted ("You moved up to Alpine league", with the ladder animation), stayed ("You stayed in Ridge league. Finished 6th."), or demoted ("Next week: Foothills league. Finished 14th." Neutral copy, no sad Nova).
- **Challenges:** the existing weekly challenges, restyled as cards with a progress bar. They rank discipline score, as today, with the hypothetical-performance disclosure.
- **Community:** the existing feed, restyled (cards, chunky composer). All Demo labels, AI labels and Report stay.
- **Desktop:** the league table in the content column; the right column shows tier ladder, rules ("How leagues work") and the Demo notice repeated.

### 8.14 Profile tab (`/profile`) and achievements

- Header card: avatar (initials on a hue), name, handle, "Joined December 2026", plan tag (Free, Premium or Elite).
- **Stats** 2×2 grid of stat cards: Streak (cairn, alpenglow), Total XP (gold), League (tier badge), Lessons done ("14 of 19", pine).
- **Level:** "Level 3: Trader", a progress bar to Level 4 with "220 XP to go".
- **Achievements** preview: 6 medallions in a 3×2 grid (locked are outlined), then "See all 18" → `/profile/achievements`: a grid of 3 columns, each medallion 88px with its name and a progress line ("3 of 5 trades with a stop-loss").
- **Your trading** list rows: Journal, Weekly debrief (Elite), Export trades (Premium).
- **Settings** rows: Daily goal, Sounds, Haptics, Theme, Notifications (off; "Reminders aren't available yet" until push exists), Plan and billing (`/upgrade`), Data and privacy (`/settings`).
- **Legal footer**: Terms, Privacy, Disclaimer, Community guidelines, Accessibility, and the simulator line: "Simulated prices and news. Educational only, not investment advice."

### 8.15 Paywall sheet (honest)

Opened by a locked node, the hearts sheet link, or the coach limit. It reuses `paywall.tsx` logic and `PLANS` copy, restyled as a bottom sheet:

- Title: what the locked thing is ("Unit 3: Reading charts is part of Premium").
- What Premium adds, as 4 rows from `PLANS.premium.features`, with the price "$30 a month", `RENEWAL_TEXT`, and `TEST_MODE_TEXT` while payments aren't live.
- Primary: "Preview Premium" (test mode, as today). **Always a second, equal-weight route back**: "Keep practising Units 1 and 2" (secondary button, not a tiny link), which closes the sheet onto the trail.
- No countdowns, no "only today", no crossed-out prices, no trial dark patterns.

### 8.16 Guidebook (`/learn/[slug]`)

The lesson article (sections, callout, key points, sources) in Literata at 72ch inside a card, with the unit colour as a 6px top border. Interactive widgets stay at the end. At the bottom: "Practice this lesson" (primary, opens the lesson's first unfinished node, or a practice session if all are done). The old quiz block is removed. Its questions now live in the player.

---

## 9. The lesson player and its exercise types

A node is **6 to 10 screens**: 1 to 3 `teach` cards (ungraded) and 5 to 8 graded exercises. Graded exercises a learner gets wrong are re-queued once at the end of the node. A node passes when every graded exercise has been answered correctly once, or when the re-queue is exhausted (the second miss shows the answer and moves on). "Perfect" means no mistakes on the first pass.

| Kind | What the learner does | Layout | Grading |
|---|---|---|---|
| `teach` | Reads one idea (40–70 words), optional visual | Nova 56 + bubble, then a card with the body text and optional chart/ticket visual; button "Continue" (no Check) | none |
| `choice` | Picks 1 of 2–4 options | tiles in a radiogroup; options can carry a small chart or number | exact index |
| `true-false` | Judges a statement | statement card; two large side-by-side tiles "True" and "False" | exact |
| `chart-spot` | Taps the spot or region on a chart that answers the prompt ("Tap the support level", "Tap the mistake: where's the stop?") | a 340×200 SVG chart (series 1 line, 2px, dataviz rules) with 2–4 invisible tappable regions; on tap the region outlines in cobalt. **Keyboard and screen-reader fallback**: the regions are also listed as radio tiles under the chart ("Around $182, the March low") | region id |
| `order` | Puts 3–5 steps in order (the trade plan, a bracket's legs) | a word bank of chips; tap to move a chip into the numbered answer slots and tap again to return it. Drag is an enhancement on pointer devices, not the only way | exact sequence |
| `number` | Types a number (position size, dollars at risk, reward-to-risk, break-even win rate) | "given" facts as a 2-column mini table, then a numeric field (inputmode decimal) with a unit suffix ("shares", "$", "%") | within `tolerance`, computed by the shared money functions, not a typed constant |
| `mini-trade` | Places stop and target on a small static chart to meet a goal ("Risk no more than 1% of $10,000", "Set a target at least 2× your risk") | chart with the entry line; two steppers or chips for stop and target (with the quick-% chips from the ticket); a live 5-cell check strip under it (Nova's marks) | passes when the goal's checks pass, using `preflightChecks()` and `money.ts` |
| `match` | Matches 4–5 terms to definitions | two columns of chips; tap one on each side to pair; paired chips turn pine and lock; a wrong pair flashes red and costs one heart (only once per exercise) | all pairs |

Rules for every kind:
- One `prompt` (max 90 characters), one `why` for the feedback sheet (max 140 characters).
- Charts are generated from a `series` of 20–60 numbers in the data (no images). Overlays: horizontal lines (entry, stop, target, level) and a moving average.
- Stock examples use the simulator's tickers or a fictional ticker labelled "Example". Never a real company in a "buy" scenario. Prices are illustrative.
- No exercise asks "would you buy X" or implies a recommendation.

---

## 10. How the course maps onto units and nodes

Each module becomes a unit with the same id and title. Each lesson becomes **one node per section** (lessons with two sections give two nodes, lessons with one give one). The lesson's callout and key points are split into the nodes' teach cards, its existing quiz questions go into the last node of that lesson (unchanged, as `choice` exercises), and new exercises are written around them (plan T3). Each lesson's mission becomes a mission node right after it (a mission shared by two lessons appears once, after the second). The two missions not tied to a lesson (`ask-coach`, `post-community`) are placed where they teach something. Each unit gets one cache at its midpoint and ends with a checkpoint.

Node ids are stable strings: `<unitId>-<n>` with `n` counting from 1 within the unit.

**Unit 1: Market foundations** (free)

| # | Kind | Title | Source |
|---|---|---|---|
| 1 | lesson | You're buying a piece of a business | what-is-a-stock §1 |
| 2 | lesson | Why prices go up and down | what-is-a-stock §2 + callout + quiz |
| 3 | mission | Place your first trade | first-trade |
| 4 | mission | Ask Nova a question | ask-coach |
| 5 | lesson | Bid, ask and the spread | how-the-market-moves §1 |
| 6 | cache | Supply cache | |
| 7 | lesson | Market-wide moves and beta | how-the-market-moves §2 + quiz |
| 8 | lesson | Market vs. limit | order-types §1 |
| 9 | lesson | Stops and brackets | order-types §2 + callout + quiz |
| 10 | mission | Use a limit order | limit-order |
| 11 | checkpoint | Unit check | 12 from nodes 1, 2, 5, 7, 8, 9 |

**Unit 2: Risk first** (free)

| # | Kind | Title | Source |
|---|---|---|---|
| 1 | lesson | Survive first | position-sizing §1 |
| 2 | lesson | Do the math | position-sizing §2 + callout + quiz (+ `number` exercises built from the position-size widget) |
| 3 | lesson | Why stops exist | stop-losses §1 |
| 4 | lesson | Where to put it | stop-losses §2 + quiz |
| 5 | mission | Protect a trade with a stop-loss | use-stop |
| 6 | cache | Supply cache | |
| 7 | lesson | The asymmetry | risk-reward §1 |
| 8 | lesson | Plan both exits | risk-reward §2 + callout + quiz (+ `number`/`mini-trade` from the reward-risk widget) |
| 9 | mission | Plan a 2 : 1 trade | rr-2 |
| 10 | lesson | Correlation is the hidden risk | diversification + quiz |
| 11 | mission | Hold 3 different sectors | diversify |
| 12 | checkpoint | Unit check | |

**Unit 3: Reading charts** (Premium)

| # | Kind | Title | Source |
|---|---|---|---|
| 1 | lesson | Spotting a trend | trends-and-candles §1 (+ `chart-spot` from the trend-spotter widget) |
| 2 | lesson | Timeframes matter | trends-and-candles §2 + quiz |
| 3 | cache | Supply cache | |
| 4 | lesson | Floors and ceilings | support-and-resistance + quiz |
| 5 | lesson | What moving averages show | moving-averages + quiz |
| 6 | checkpoint | Unit check | |

**Unit 4: Fundamentals** (Premium)

| # | Kind | Title | Source |
|---|---|---|---|
| 1 | lesson | The quarterly report card | earnings-and-eps + callout + quiz |
| 2 | lesson | Price ÷ earnings | valuation-pe + quiz |
| 3 | cache | Supply cache | |
| 4 | lesson | Priced in | reading-the-news + quiz |
| 5 | checkpoint | Unit check | |

**Unit 5: Trader psychology** (Premium)

| # | Kind | Title | Source |
|---|---|---|---|
| 1 | lesson | The chase | fomo-and-greed + quiz |
| 2 | lesson | Losses hurt twice as much | loss-aversion + quiz (keeps its citation) |
| 3 | cache | Supply cache | |
| 4 | lesson | Activity is not progress | overtrading + quiz |
| 5 | lesson | Grade the decision, not the outcome | trading-journal + quiz |
| 6 | mission | Journal a thesis | write-thesis |
| 7 | mission | Share a lesson learned | post-community |
| 8 | checkpoint | Unit check | |

**Unit 6: Building your strategy** (Premium)

| # | Kind | Title | Source |
|---|---|---|---|
| 1 | lesson | The benchmark is tough | index-vs-picking + quiz |
| 2 | mission | Own the whole market | buy-etf |
| 3 | cache | Supply cache | |
| 4 | lesson | The five questions | build-your-plan + quiz |
| 5 | mission | Earn a Disciplined rating | score-85 |
| 6 | checkpoint | Unit check | |

Totals: **26 lesson nodes, 10 mission nodes, 6 caches, 6 checkpoints, 48 nodes.** Lesson nodes are written at 8 screens on average (about 208 screens, about 150 of them graded). Checkpoints draw 12 graded exercises from their unit's lesson nodes (a seeded sample per attempt, so no extra writing).

Existing completion records carry over: anyone who already has `completedLessons[slug]` sees that lesson's nodes as done (not perfect), and existing `missions[id]` mark mission nodes done. Their existing XP total is kept (§11.2).

---

## 11. Gamification rules, with exact numbers

All times are in the user's local time zone. A "day" is a local calendar date (the same `dayKey()` that `plans.ts` uses for daily limits).

### 11.1 Path progression

- Lesson nodes and checkpoints unlock **in order** within a unit. Unit n+1's first node unlocks when unit n's checkpoint is passed.
- **Mission and cache nodes never gate.** The next lesson unlocks when the lesson before it is done, even if a mission sits between them. A mission node can be done any time after it is reached (and is marked done automatically if its mission was already met). A cache opens once the node before it is done.
- **Test out:** any unit's checkpoint can be taken early from the node card ("Test out of this unit"). Passing it marks all of that unit's lesson nodes done (not perfect, no node XP), gives the checkpoint XP, and unlocks the next unit. Plan gates still apply.
- Replays are always allowed.

### 11.2 XP

| Source | XP | Once? | Event id |
|---|---|---|---|
| Lesson node, first completion | 20 | once per node | `node:<nodeId>` |
| Perfect bonus (first completion, no first-pass mistakes) | +5 | once per node | `node-perfect:<nodeId>` |
| Lesson node replay | 5 | each replay | random |
| Practice session (5–10 graded) | 10 | each | random |
| Checkpoint passed (or test-out) | 40 | once per unit | `checkpoint:<unitId>` |
| Cache opened | 15 | once per cache | `cache:<nodeId>` |
| Mission completed | the mission's existing XP (30–80) | once | `mission:<missionId>` |
| Planned trade (process XP) | 2 per pre-flight check marked "done" by `tradeChecks()` (0–10) | entry **buys** only, the **first 3 per day**, sells and auto exits never | `trade:<tradeId>` |
| Legacy total from before this release | existing `xp` | once | `legacy` |

- **Nothing earns XP for profit, P&L or the number of trades beyond 3 a day.** Process XP is at most 30 a day.
- The full course (26 nodes perfect, 6 checkpoints, 6 caches, 10 missions worth 470 together) is worth 26 × 25 + 6 × 40 + 6 × 15 + 470 = **1,450 XP**, enough for level 5 ("Portfolio Pro" at 1,400). Level 6 (2,200) takes ongoing practice. `LEVELS` stays as is.
- The old lesson-completion bonus (50 plus 25 for a perfect quiz) is retired. A lesson counts as complete (`completedLessons[slug]`) when its last node is done, with `quiz` set to that lesson's first-pass accuracy, so `learningPlan()`, the plan copy and the guidebook keep working.

### 11.3 Daily goal

- Options: **20, 40 (default), 60, 100 XP** (Light, Steady, Serious, Intense).
- Progress = XP earned today, all sources.
- Meeting it shows the goal screen once that day. It gives **no XP of its own**, which keeps leagues honest.
- Changing the goal takes effect immediately and doesn't change today's history.

### 11.4 Streak and freezes

- **A day counts** when the user earns at least 1 XP that day from a lesson node, practice session, checkpoint or mission, or earns process XP from a planned trade. (Legacy XP and caches don't count.)
- **Streak** = the number of consecutive days, ending today (if today counts) or yesterday (if today doesn't count yet), where each day either counts or is covered by a used freeze. If a day is neither, the streak resets to 0, and the next counted day starts it at 1.
- **Freezes:** hold at most **2** (every plan). Earn **1 at every 7th day of a streak** (7, 14, 21…) and **1 for each unit completed** (checkpoint passed or tested out). An earn at the cap is skipped, not banked.
- **Use:** automatic. When the app opens, every missed day since the last counted day (up to the number of freezes held, oldest first) is covered. Days covered by a freeze keep the streak but don't add to it. If more days were missed than freezes held, no freeze is spent and the streak resets.
- **No paid repair, no purchasable freezes, no "Streak Society" tiers.**
- **Copy:** never threaten loss. Allowed: "One lesson keeps your 12-day streak going." "You used a streak freeze yesterday. Your 12-day streak is safe." "New streak starts today." Banned: "Don't lose your streak!", "Your streak is in danger", countdowns to midnight, sad mascot states for a broken streak.
- No notifications by default. When push arrives (separate task), one opt-in daily reminder at a time the user picks, with the same allowed copy.
- **Longest streak** is kept for the profile.

### 11.5 Hearts (mistake budget)

- **Max 5**, everyone starts full.
- **−1** per wrong graded answer in a **lesson node or checkpoint** (first pass and re-queue alike). `teach` cards, practice sessions, the guidebook widgets and anything in the simulator **never** cost hearts. A `match` exercise costs at most 1.
- **Refill: +1 every 30 minutes** while below 5, timed from the moment hearts first dropped below 5 (and continuing from each refill). Shown as "Next heart in 23 min".
- **Practice to earn back:** finishing any practice session gives **+1 heart** (up to 5). Unlimited, every plan, always available. This is the guaranteed way to continue without waiting or paying.
- **At 0 hearts** in a lesson node: the node pauses with its progress saved for that day (§8.6). In a checkpoint: the attempt ends (not passed). Practice, the simulator, the coach (within its allowance) and the guidebook all stay open.
- **Premium and Elite: unlimited hearts** (mistakes are still shown and re-queued; the count displays ∞).
- **Honesty rule (binding):** a paywall is never the only way forward. Every screen that mentions Premium in connection with hearts shows "Practice to earn a heart" first and larger.

### 11.6 Leagues

- **Week:** Monday 00:00 to Sunday 23:59:59 local time. `weekId` = ISO year-week (e.g. `2026-W49`).
- **Tiers (6):** Trailhead, Foothills, Ridge, Alpine, Summit, Vantage. Everyone starts in Trailhead.
- **Group:** you plus **14 Demo members** = 15 rows.
- **Ranking:** weekly XP (all sources in §11.2 except `legacy`). Ties: the earlier to reach the total ranks higher. You count as reaching it at your latest XP event, and demo members at their seeded times.
- **Movement:** **top 3 move up** (except in Vantage), **bottom 3 (13–15) move down** (except in Trailhead), and the rest stay. **A week with zero XP from you means no placement and no movement**: your tier is kept.
- **Demo members** are generated deterministically from `weekId + tier` by the seeded RNG in `market-data.ts`: names, handles and hues from `community-seed.ts` style (a demo-only pool of at least 30 fictional names, never real people), weekly XP targets drawn around a tier median (Trailhead 120, Foothills 200, Ridge 300, Alpine 420, Summit 560, Vantage 720; spread ±60%), and progress across the week on a seeded daily curve, so the table moves as days pass. They never get badges, levels, P&L or plan tags.
- **Labelling (binding):** every demo row shows a "Demo" tag. The table always has the notice "You're ranked against demo profiles. They're simulated sample players, not real people." The league's share card and any copy say "vs. demo profiles". No prizes of any kind.
- When accounts and a backend exist (Supabase, a separate task), real opt-in leagues replace demo rows. Until then, demo is the only mode.

### 11.7 Achievements (18)

Each is a one-time unlock with a progress line where it has a count. All are evaluated from stored state by one pure function, so the result is the same in every tab.

| Id | Name | Criterion |
|---|---|---|
| `first-steps` | First steps | Finish your first lesson node |
| `unit-1` | Base camp | Finish Unit 1 |
| `all-units` | The vantage point | Finish all 6 units |
| `perfect-5` | Clean footing | 5 perfect lesson nodes |
| `perfect-25` | Sure-footed | 25 perfect lesson nodes |
| `streak-7` | One week | A 7-day streak |
| `streak-30` | One month | A 30-day streak |
| `streak-100` | Hundred days | A 100-day streak |
| `goal-7` | Goal getter | Meet your daily goal on 7 days (any days) |
| `comeback` | Comeback | Earn a heart back through practice |
| `first-trade` | First trade | Complete the "Place your first trade" mission |
| `stops-5` | Safety rope | 5 entry trades with a stop-loss |
| `two-to-one` | Two to one | 3 entry trades whose target is at least 2× the risk (`meetsRewardRisk`) |
| `full-check` | Five for five | One trade with all five pre-flight checks done |
| `thesis-5` | Written down | 5 entry trades with a reason of 40 characters or more |
| `diversified` | Spread out | Hold positions in 3 sectors at once |
| `asked-nova` | Good question | Send Nova your first message |
| `promoted` | Moving up | Move up a league for the first time |

Medallions: a 72px circle with a topo ring and a glyph. Unlocked: a gold rim and the unit colour fill. Locked: a `--well` fill with a `--edge` rim and a muted glyph.

### 11.8 What never happens

- No XP, sound, haptic, animation or achievement tied to a fill, a profit or a trade count beyond the process caps above.
- No second currency, gems, loot, random rewards or paid boosts.
- No paid streak repair or freezes.
- No countdowns or "limited time" on paywalls.
- No ranking by P&L or return anywhere in the game.

---

## 12. Plans: what gamification adds to Free, Premium and Elite

`src/lib/plans.ts` stays the only place plan logic lives. Two features are added there (plan T2): `"unlimited-hearts"` (Premium) and `"plan-node"` (Elite).

| | Free ($0) | Premium ($30/mo) | Elite ($60/mo) |
|---|---|---|---|
| Trail | Units 1–2 (13 lesson nodes + checkpoints). Units 3–6 visible and labelled Premium | All 6 units | All 6 units |
| Mission nodes | **All 10, in every unit** (the simulator is free) | All | All |
| Practice sessions | Unlimited | Unlimited | Unlimited + Nova's plan practice |
| Hearts | 5, +1 per 30 min, +1 per practice session | Unlimited | Unlimited |
| Streak, freezes, daily goal, achievements, leagues | Full | Full | Full, Elite badge on your league row |
| XP rates | Same for everyone | Same | Same (no pay-to-win) |
| Trades | 10 a day (unchanged); process XP on the first 3 | Unlimited; process XP on the first 3 | Same as Premium |
| Coach | 10 messages a day (unchanged) | Unlimited | Unlimited |
| Extra node | | | **Nova's plan**: a pinned practice node built weekly from `learningPlan()` |
| League week result | | | Links to the weekly debrief |

Plan copy additions (content in `PLANS.*.features`, plan T2): Premium gains "Unlimited hearts in lessons". Elite gains "A personal practice node on your trail, built from your trades".

The daily loop (streak, goal, practice, missions) is complete on Free forever. Paying removes waiting and opens more units. It never unlocks a streak or a league advantage.

---

## 13. Legal surfaces that must survive

Every item stays, in the new style:

| Surface | Where it lives now |
|---|---|
| 18+ clickwrap consent (exact text, version and timestamp) | Onboarding step 1, and the ConsentGate for existing users. Nothing (including the player) runs before it. |
| AI data notice | Before the first AI request, unchanged trigger (`ai-notice.tsx`) |
| "AI coach" tag + disclaimer link on generated Nova content | Coach messages, review cards, Elite plan note, debrief |
| "Simulated" tag and "not investment advice" | Trade tab header on every Trade page; the desktop rail footer; the Profile legal footer; share cards; the order ticket's existing notice |
| Hypothetical performance statement | Beside portfolio return, the challenge leaderboard and any shared score (unchanged) |
| "Demo" labels | Every demo league row, community demo member, post and comment; the league notice |
| Plan honesty | `RENEWAL_TEXT`, `TEST_MODE_TEXT`, prices from `PLANS`; an equal-weight way back on every paywall |
| No gamification of trading volume | §11.2 caps, §11.8 |
| No streak-loss guilt | §11.4 copy rules; notifications opt-in only |
| Citations | The guidebook keeps each lesson's sources; exercises that use a statistic carry the source in `why` |

---

## 14. Accessibility contract additions

(Blue Pencil §15 still applies.)

- Touch targets: tabs 64×64, answer tiles at least 56px tall, chips at least 40×48, nodes 72px, buttons 48–56px.
- The player is fully keyboard-operable: number keys select, Enter checks, Esc leaves. `chart-spot`, `order` and `match` all have non-drag, non-pointer equivalents.
- Feedback: the result heading is announced once (`aria-live="assertive"`). Correct and wrong are never colour-only: the sheet's heading text, Nova's pose and an icon (tick or cross) carry it.
- The progress bar is a `progressbar` with `aria-valuenow`/`max` and a label ("Lesson progress, 4 of 8").
- Celebration screens: the main message is an `h1`, numbers that count up have their final value in the accessible name from the start, and a "Skip" control appears after 1 second on sequences of more than 2 screens.
- Reduced motion: §7.9. A Profile setting, "Fewer celebrations", collapses the post-lesson sequence into a single summary screen.
- The trail is an ordered list (`ol`) of buttons with names like "Lesson 4 of 12, Where to put it, done, perfect". Locked nodes are `aria-disabled` with the reason ("Finish the lesson before it").
- Demo labels are text, not just colour or icons.
- No horizontal overflow at 360px (the existing verify rule).

---

## 15. What Blue Pencil keeps and what it gives up

| Blue Pencil rule | Status in The Climb |
|---|---|
| Ink on ledger paper, rules not boxes | **Changed.** Cards with 2px borders and solid lips are the default container. Money tables inside cards keep accounting grammar (hairlines, right-aligned tabular numbers, rules above totals). |
| Blue means Nova only | **Changed.** Cobalt is the primary action and progress colour. Nova's marks (check cells, strip, score loop) stay in `--pencil`, and Nova is identified by her character, byline and tag, never by colour. |
| Text-only navigation, no icons | **Changed.** A bottom tab bar on phone and a side rail on desktop, both with custom icons and visible labels. |
| Radius 6/10 by hierarchy, no pills | **Changed** to §7.3. Chips are allowed. |
| No celebration, money is calm | **Kept for money, changed for learning.** Learning and process get celebrations. Trades and P&L never do. |
| The five check marks and the score loop | **Kept**, as the trade signature, and reused in `mini-trade` exercises. |
| Gains in the black, losses in red pencil | **Kept.** |
| Archivo + Literata | **Kept.** Archivo now runs expanded and heavy for display. Literata only for long reading and generated Nova text. |
| Copy voice (plain verbs, no hype, sentence case, no emoji) | **Kept**, and extended to buttons and celebrations. |
| Motion: one orchestrated moment | **Changed.** Short celebrations after effort are allowed (§7.9). Perpetual motion is still limited to the current node's breathing ring. |
| The legal layout and every legal surface | **Kept** (§13). |
| The landing page (GSAP hero) | **Kept for now.** It picks up the new tokens. A game-mode landing redesign is a later task (plan T8). |

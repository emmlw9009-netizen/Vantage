/**
 * Unit 3 "Reading charts": exercise content for the four lesson nodes (T3b).
 * All prices are illustrative example numbers, never real market data.
 */
import type { LessonNodeContent } from "@/lib/game/types";

/** Down for 16 points, then up. Used to find the uptrend by eye. */
const DOWN_THEN_UP = [
  120, 118, 116, 117, 115, 113, 114, 112, 110, 111, 109, 107, 108, 106, 104, 102,
  103, 105, 104, 106, 108, 107, 109, 111, 110, 112, 114, 113, 115, 117, 116, 118,
  120, 119, 121, 123, 122, 124, 126, 125,
];

/** Up for 20 points, then down. */
const UP_THEN_DOWN = [
  100, 102, 104, 103, 105, 107, 106, 108, 110, 109, 111, 113, 112, 114, 116, 115, 117, 119, 118, 120,
  119, 117, 118, 116, 114, 115, 113, 111, 112, 110, 108, 109, 107, 105, 106, 104, 102, 103, 101, 99,
];

/** A long climb with a pullback in the last stretch. */
const LONG_UP_SHORT_DOWN = [
  80, 82, 81, 84, 86, 85, 88, 90, 89, 92, 94, 93, 96, 98, 97, 100, 102, 101, 104, 106,
  105, 108, 110, 109, 112, 114, 113, 116, 118, 120, 118, 116, 117, 115, 113, 114, 112, 110, 111, 109,
];

/** Bounces between a floor near $180 and a ceiling near $210, ending at $190. */
const FLOOR_AND_CEILING = [
  190, 194, 198, 203, 207, 210, 206, 201, 196, 191, 186, 181, 180, 184, 189, 194, 199, 204, 208, 210,
  205, 200, 195, 189, 184, 180, 183, 188, 193, 198, 203, 208, 210, 206, 200, 195, 189, 184, 180, 185, 190,
];

/** Flat and choppy, then a steady climb above its short average. */
const FLAT_THEN_CLIMB = [
  100, 102, 99, 101, 103, 100, 98, 101, 103, 100, 99, 102, 100, 98, 101, 103, 100, 99, 102, 101,
  103, 105, 107, 106, 108, 110, 112, 111, 113, 115, 117, 116, 118, 120, 122, 121, 123, 125, 127, 126,
];

export const CHARTS: LessonNodeContent[] = [
  {
    nodeId: "charts-1",
    lessonSlug: "trends-and-candles",
    screens: [
      {
        id: "charts-1.1",
        kind: "teach",
        prompt: "What a trend looks like",
        body: "An uptrend is a series of higher highs and higher lows: each peak and each dip lands above the one before it. A downtrend is the mirror image, with lower highs and lower lows. Anything else is a range. You don't need any indicators to see it, just your eyes and a chart.",
      },
      {
        id: "charts-1.2",
        kind: "chart-spot",
        prompt: "Tap the stretch where highs and lows keep rising.",
        why: "In the right-hand stretch each peak and each dip sits above the last one. That is an uptrend. The left side shows lower highs and lows.",
        chart: { series: DOWN_THEN_UP, symbol: "EXMPL" },
        regions: [
          { id: "left", x0: 0, x1: 15, label: "The left half, where each peak and dip is lower" },
          { id: "right", x0: 16, x1: 39, label: "The right half, where each peak and dip is higher" },
        ],
        answer: "right",
      },
      {
        id: "charts-1.3",
        kind: "true-false",
        prompt: "Judge this statement about trends.",
        statement: "A downtrend is a series of lower highs and lower lows.",
        why: "Correct, it is the mirror image of an uptrend. If neither pattern shows up, the chart is usually a range.",
        answer: true,
      },
      {
        id: "charts-1.4",
        kind: "teach",
        prompt: "Why people watch the trend",
        body: "\"The trend is your friend\" is common advice because trading with the trend means the overall flow of money is on your side. Going against it is different: buying a stock in a clear downtrend is a bet that you have spotted the exact bottom, and that is very hard to do.",
      },
      {
        id: "charts-1.5",
        kind: "chart-spot",
        prompt: "Tap the stretch where highs and lows keep falling.",
        why: "On the right, every peak and every dip is lower than the one before. That is a downtrend. The left side was climbing.",
        chart: { series: UP_THEN_DOWN, symbol: "EXMPL" },
        regions: [
          { id: "left", x0: 0, x1: 19, label: "The left half, where each peak and dip is higher" },
          { id: "right", x0: 21, x1: 39, label: "The right half, where each peak and dip is lower" },
        ],
        answer: "right",
      },
      {
        id: "charts-1.6",
        kind: "choice",
        prompt: "A chart that is neither an uptrend nor a downtrend is called…",
        options: ["A range", "A crash", "A breakout", "A dividend"],
        answer: 0,
        why: "When highs and lows don't steadily rise or fall, the price is moving sideways in a range. A crash is a fast drop, not a pattern.",
      },
      {
        id: "charts-1.7",
        kind: "match",
        prompt: "Match each chart pattern to its meaning.",
        why: "Highs and lows are the two things to compare. Rising means up, falling means down, and no clear direction means a range.",
        pairs: [
          ["Uptrend", "Higher highs and higher lows"],
          ["Downtrend", "Lower highs and lower lows"],
          ["Range", "Price moving sideways"],
          ["Higher low", "A dip that stops above the last dip"],
        ],
      },
    ],
  },
  {
    nodeId: "charts-2",
    lessonSlug: "trends-and-candles",
    screens: [
      {
        id: "charts-2.1",
        kind: "teach",
        prompt: "The same stock, two trends",
        body: "A stock can be in a one-year uptrend and a one-week downtrend at the same time, because each timeframe tells a different story. Use the range buttons on any chart (1D, 1M, 3M, 1Y) to check that the trend you care about matches how long you plan to hold.",
      },
      {
        id: "charts-2.2",
        kind: "true-false",
        prompt: "Judge this statement about timeframes.",
        statement: "A stock can be in a long-term uptrend and a short-term downtrend at once.",
        why: "True. Zooming in or out changes which highs and lows you compare, so each timeframe can show a different trend.",
        answer: true,
      },
      {
        id: "charts-2.3",
        kind: "chart-spot",
        prompt: "Tap the short pullback inside the bigger climb.",
        why: "Zoomed out, the climb is clear. The last stretch has lower highs and lows, a short-term downtrend inside a bigger uptrend.",
        chart: { series: LONG_UP_SHORT_DOWN, symbol: "EXMPL" },
        regions: [
          { id: "early", x0: 0, x1: 14, label: "The early climb on the left" },
          { id: "middle", x0: 15, x1: 28, label: "The steady climb in the middle" },
          { id: "late", x0: 30, x1: 39, label: "The last stretch, where highs and lows fall" },
        ],
        answer: "late",
      },
      {
        id: "charts-2.4",
        kind: "choice",
        prompt: "You plan to hold for several months. Which chart range fits best?",
        options: ["1D", "1M only", "3M and 1Y", "Any one, it makes no difference"],
        answer: 2,
        why: "Match the chart to your holding period. A longer plan means the 3M and 1Y views matter more than one day's moves.",
      },
      {
        id: "charts-2.5",
        kind: "order",
        prompt: "Put these steps for checking a trend in a sensible order.",
        why: "Start with your holding period, then pick the matching range, read highs and lows, and finally check another timeframe.",
        items: [
          "Decide how long you plan to hold",
          "Pick the chart range that matches",
          "Compare the highs and lows",
          "Check a second timeframe",
        ],
      },
      {
        id: "charts-2.6",
        kind: "choice",
        prompt: "A chart shows lows of $90, $94, $97 and highs of $100, $104, $108. What is it?",
        options: ["Downtrend", "Uptrend", "Range", "Can't tell"],
        answer: 1,
        why: "Both the highs and the lows are rising.",
      },
    ],
  },
  {
    nodeId: "charts-4",
    lessonSlug: "support-and-resistance",
    screens: [
      {
        id: "charts-4.1",
        kind: "teach",
        prompt: "Floors and ceilings",
        body: "Support is a price where buying has stepped in repeatedly, like a floor. Resistance is a price where selling has capped rallies, like a ceiling. They exist because people remember prices. Someone thinks \"I'll buy more if it gets back to $180\", and enough people think alike that the level matters.",
        visual: {
          type: "chart",
          chart: {
            series: FLOOR_AND_CEILING,
            symbol: "EXMPL",
            overlays: [
              { type: "hline", y: 180, label: "Support", tone: "level" },
              { type: "hline", y: 210, label: "Resistance", tone: "level" },
            ],
          },
        },
      },
      {
        id: "charts-4.2",
        kind: "chart-spot",
        prompt: "Tap the support level, the floor where dips stopped.",
        why: "The price turned up near $180 three times. That repeated floor is support. Near $210, rallies stalled instead.",
        chart: { series: FLOOR_AND_CEILING, symbol: "EXMPL" },
        regions: [
          { id: "floor", x0: 0, x1: 40, y0: 178, y1: 184, label: "Around $180, where dips stopped" },
          { id: "middle", x0: 0, x1: 40, y0: 192, y1: 198, label: "Around $195, the middle of the range" },
          { id: "ceiling", x0: 0, x1: 40, y0: 206, y1: 212, label: "Around $210, where rallies stalled" },
        ],
        answer: "floor",
      },
      {
        id: "charts-4.3",
        kind: "chart-spot",
        prompt: "Tap the resistance level, the ceiling where rallies stalled.",
        why: "Price climbed to about $210 and was pushed back each time. That repeated ceiling is resistance.",
        chart: { series: FLOOR_AND_CEILING, symbol: "EXMPL" },
        regions: [
          { id: "floor", x0: 0, x1: 40, y0: 178, y1: 184, label: "Around $180, where dips stopped" },
          { id: "middle", x0: 0, x1: 40, y0: 192, y1: 198, label: "Around $195, the middle of the range" },
          { id: "ceiling", x0: 0, x1: 40, y0: 206, y1: 212, label: "Around $210, where rallies stalled" },
        ],
        answer: "ceiling",
      },
      {
        id: "charts-4.4",
        kind: "teach",
        prompt: "Levels make natural exits",
        body: "Support and resistance give you natural places for your exits. A stop-loss often goes just below support, because if support breaks, the reason for the trade is probably gone. A profit target often goes just below resistance, where selling has capped the price before. Broken resistance can also turn into new support.",
      },
      {
        id: "charts-4.5",
        kind: "true-false",
        prompt: "Judge this statement about levels.",
        statement: "Once resistance is broken, it often becomes support.",
        why: "True, this is common. Traders who remember the old ceiling may now treat that price as a floor, though it never works every time.",
        answer: true,
      },
      {
        id: "charts-4.6",
        kind: "mini-trade",
        prompt: "Practice: stop just below support, target just below resistance.",
        why: "A stop at $179 risks $11 a share, about 1.1% of the account. A target near $209 earns about 1.7 times that risk.",
        chart: {
          series: FLOOR_AND_CEILING,
          symbol: "EXMPL",
          overlays: [
            { type: "hline", y: 180, label: "Support", tone: "level" },
            { type: "hline", y: 210, label: "Resistance", tone: "level" },
          ],
        },
        entry: 190,
        account: 10000,
        shares: 10,
        goal: { maxRiskPct: 1.5, minRewardRisk: 1.5 },
      },
      {
        id: "charts-4.7",
        kind: "choice",
        prompt: "Where is a logical place for a stop-loss on a long trade?",
        options: ["Just above resistance", "Just below support", "At your entry price", "Anywhere"],
        answer: 1,
        why: "If support breaks, the reason for the trade is probably gone.",
      },
    ],
  },
  {
    nodeId: "charts-5",
    lessonSlug: "moving-averages",
    screens: [
      {
        id: "charts-5.1",
        kind: "teach",
        prompt: "What a moving average is",
        body: "A 50-day moving average is the average closing price over the last 50 days, recalculated every day. Because it averages out daily jumps, it smooths the noise and shows the direction more clearly. When price sits above a rising 50-day average, that generally means a healthy uptrend.",
      },
      {
        id: "charts-5.2",
        kind: "chart-spot",
        prompt: "Tap where price sits above a rising average line.",
        why: "On the right, price climbs and stays above its rising average. On the left the average is flat and price crosses it back and forth.",
        chart: {
          series: FLAT_THEN_CLIMB,
          symbol: "EXMPL",
          overlays: [{ type: "ma", period: 5, label: "5-day average (example)" }],
        },
        regions: [
          { id: "flat", x0: 5, x1: 19, label: "The left, where price and the average are flat" },
          { id: "climb", x0: 24, x1: 39, label: "The right, where price is above a rising average" },
        ],
        answer: "climb",
      },
      {
        id: "charts-5.3",
        kind: "teach",
        prompt: "Longer averages, slower signals",
        body: "Many investors watch the 200-day average as the line between a long-term uptrend and a downtrend. One thing to remember: moving averages lag the price. They are built from past prices, so they confirm what has already happened. They don't predict what comes next.",
      },
      {
        id: "charts-5.4",
        kind: "true-false",
        prompt: "Judge this statement about moving averages.",
        statement: "A moving average can tell you where the price will go next.",
        why: "False. It is built from past prices, so it trails the action. Use it to confirm a trend, not to forecast one.",
        answer: false,
      },
      {
        id: "charts-5.5",
        kind: "choice",
        prompt: "Price is above a rising 50-day average. That generally suggests…",
        options: ["A healthy uptrend", "A downtrend", "A sure thing", "Nothing at all"],
        answer: 0,
        why: "Price above a rising average generally points to a healthy uptrend. It describes the past, so it promises nothing about the future.",
      },
      {
        id: "charts-5.6",
        kind: "match",
        prompt: "Match each term to what it means.",
        why: "A moving average is just an average of past closes, which is why it smooths noise and also lags behind price.",
        pairs: [
          ["Moving average", "Average closing price over N days"],
          ["50-day average", "Smooths the last 50 days of closes"],
          ["200-day average", "A long-term trend line many investors watch"],
          ["Lagging", "Built from past prices, so it trails"],
        ],
      },
      {
        id: "charts-5.7",
        kind: "choice",
        prompt: "Moving averages are best described as…",
        options: ["Predictive", "Lagging", "Random", "Fundamental"],
        answer: 1,
        why: "They're built from past prices, so they trail the action.",
      },
    ],
  },
];

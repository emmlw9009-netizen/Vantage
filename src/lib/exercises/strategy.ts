/**
 * Unit 6 "Building your strategy": exercise content for the two lesson nodes (T3b).
 * Figures are illustrative examples, not advice.
 */
import type { LessonNodeContent } from "@/lib/game/types";

export const STRATEGY: LessonNodeContent[] = [
  {
    nodeId: "strategy-1",
    lessonSlug: "index-vs-picking",
    screens: [
      {
        id: "strategy-1.1",
        kind: "teach",
        prompt: "The benchmark is tough",
        body: "SPIVA scorecards, which compare funds with their benchmarks, have found that over long periods most actively managed U.S. large-cap funds trail the S&P 500 after fees. Past results do not predict future ones. An index ETF like SPY gives you the market's return, cheaply, with almost no effort. That's a high bar for any stock picker.",
      },
      {
        id: "strategy-1.2",
        kind: "true-false",
        prompt: "Judge this statement about active funds.",
        statement: "Over long periods, most active U.S. large-cap funds have trailed the S&P 500 after fees.",
        why: "True, per S&P's SPIVA scorecards. Past results don't predict the future, but the benchmark has been hard to beat.",
        answer: true,
      },
      {
        id: "strategy-1.3",
        kind: "choice",
        prompt: "What does an index ETF like SPY give you?",
        options: ["The market's return, cheaply", "A promise of profit", "Only one company", "Freedom from all risk"],
        answer: 0,
        why: "An index ETF tracks a whole index at low cost. It can still fall when the market falls, so it is not risk-free.",
      },
      {
        id: "strategy-1.4",
        kind: "teach",
        prompt: "Core and satellite",
        body: "Many successful investors do both: a core of index funds for most of their money, plus a smaller \"satellite\" portfolio for individual ideas they've researched. Your dashboard compares your returns with SPY, so you always know whether your picks are adding value or just adding effort.",
      },
      {
        id: "strategy-1.5",
        kind: "match",
        prompt: "Match each term to its meaning.",
        why: "The core is the low-cost base, and the satellites are the smaller bets. SPY is the yardstick to measure them against.",
        pairs: [
          ["Index ETF", "A fund that tracks a whole market index"],
          ["Core", "Most of your money, in index funds"],
          ["Satellite", "A smaller set of researched ideas"],
          ["Benchmark", "The yardstick you measure against"],
        ],
      },
      {
        id: "strategy-1.6",
        kind: "choice",
        prompt: "How can you tell if your picks are adding value?",
        options: ["Compare your returns with SPY", "Check how confident you feel", "Count your trades", "Read more headlines"],
        answer: 0,
        why: "Your dashboard compares you with SPY. If a cheap index fund did better, your picks are not yet adding value.",
      },
      {
        id: "strategy-1.7",
        kind: "choice",
        prompt: "What is a core-and-satellite portfolio?",
        options: ["All individual stocks", "Mostly index funds plus a smaller set of picks", "Only bonds", "Day trading"],
        answer: 1,
        why: "A low-cost core, plus satellites for conviction ideas.",
      },
    ],
  },
  {
    nodeId: "strategy-4",
    lessonSlug: "build-your-plan",
    screens: [
      {
        id: "strategy-4.1",
        kind: "teach",
        prompt: "The five questions",
        body: "A one-page plan beats a hundred hot tips. It answers five questions. First, what's my goal and time horizon? Second, what setups will I trade, and what will I never trade? Third, how much will I risk per trade, usually 1 to 2% of the account?",
      },
      {
        id: "strategy-4.2",
        kind: "teach",
        prompt: "Exits and review",
        body: "The fourth question is where my stops and targets go. The fifth is when I review my journal. Write your answers down. Then run the plan in the simulator for a few weeks, ask your coach to review your trades against it, and share your results with the community. That's the loop that builds real skill.",
      },
      {
        id: "strategy-4.3",
        kind: "order",
        prompt: "Put the five plan questions in order.",
        why: "Start with goal and horizon, then setups, risk per trade and exits. Review closes the loop by checking how you did.",
        items: [
          "Goal and time horizon",
          "Setups to trade and avoid",
          "Risk per trade",
          "Stops and targets",
          "When to review the journal",
        ],
      },
      {
        id: "strategy-4.4",
        kind: "match",
        prompt: "Match each plan question to the part of the plan it covers.",
        why: "Each question covers one gap. Together they turn a vague wish into rules you can follow and later review.",
        pairs: [
          ["What's my goal?", "Goal and time horizon"],
          ["What will I never trade?", "Setups"],
          ["How much will I risk?", "Risk per trade, 1 to 2%"],
          ["Where do I get out?", "Stops and targets"],
        ],
      },
      {
        id: "strategy-4.5",
        kind: "number",
        prompt: "Your plan says risk 1% per trade. How many dollars is that?",
        why: "1% of $10,000 is $100. That is the most you plan to lose on one trade if your stop is hit.",
        given: [
          { label: "Account (example)", value: "$10,000" },
          { label: "Risk per trade", value: "1%" },
        ],
        unit: "usd",
        formula: { type: "risk-usd", account: 10000, riskPct: 1 },
        tolerance: 0.01,
      },
      {
        id: "strategy-4.6",
        kind: "true-false",
        prompt: "Judge this statement about planning.",
        statement: "Testing your plan with paper money first helps you find its flaws for free.",
        why: "True. Paper trading is a safe place to learn what works, before any real money is involved.",
        answer: true,
      },
      {
        id: "strategy-4.7",
        kind: "choice",
        prompt: "What should you do before using real money?",
        options: ["Skip the plan", "Test the plan with paper trading and review the results", "Copy someone else's trades", "Pick the hottest stock"],
        answer: 1,
        why: "Paper trading lets you find the flaws in your plan for free.",
      },
    ],
  },
];

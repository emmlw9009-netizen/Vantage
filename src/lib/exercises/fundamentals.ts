/**
 * Unit 4 "Fundamentals": exercise content for the three lesson nodes (T3b).
 * All prices and earnings figures are illustrative examples, never real market data.
 */
import type { LessonNodeContent } from "@/lib/game/types";

/** Flat, a sudden jump on a headline, then a partial fade. */
const NEWS_POP = [
  100, 101, 100, 102, 101, 100, 101, 102, 101, 102,
  108, 109, 108, 107, 106, 105, 105, 104, 105, 104,
];

export const FUNDAMENTALS: LessonNodeContent[] = [
  {
    nodeId: "fundamentals-1",
    lessonSlug: "earnings-and-eps",
    screens: [
      {
        id: "fundamentals-1.1",
        kind: "teach",
        prompt: "The quarterly report card",
        body: "Every quarter, public companies report revenue (their sales) and earnings (their profit). Earnings per share, or EPS, is profit divided by the number of shares. Think of it as the company's slice of profit for each share you could own. Results come out four times a year.",
      },
      {
        id: "fundamentals-1.2",
        kind: "choice",
        prompt: "What does earnings per share (EPS) measure?",
        options: ["Profit divided by the number of shares", "The share price", "Total sales", "The dividend"],
        answer: 0,
        why: "EPS is profit divided by shares. Revenue is sales, and the share price is a separate number set by trading.",
      },
      {
        id: "fundamentals-1.3",
        kind: "teach",
        prompt: "Results versus expectations",
        body: "Analysts publish estimates before each report, and the stock reacts to how results compare with those expectations, not to whether the numbers are \"good\". Guidance, what management says about the next quarter, often matters even more than the results themselves.",
      },
      {
        id: "fundamentals-1.4",
        kind: "true-false",
        prompt: "Judge this statement about earnings.",
        statement: "A company can grow profit 30% and its stock can still fall.",
        why: "True. If everyone expected 40% growth, 30% is a disappointment. Prices move on results compared with expectations.",
        answer: true,
      },
      {
        id: "fundamentals-1.5",
        kind: "match",
        prompt: "Match each earnings term to its meaning.",
        why: "Revenue is the top line, earnings the profit left over, EPS the per-share slice, and guidance is a look ahead.",
        pairs: [
          ["Revenue", "A company's sales"],
          ["Earnings", "A company's profit"],
          ["EPS", "Profit divided by shares"],
          ["Guidance", "Management's outlook for the next quarter"],
        ],
      },
      {
        id: "fundamentals-1.6",
        kind: "order",
        prompt: "Put the steps of an earnings day in order.",
        why: "Estimates come first, then the report. The stock then reacts to results against those estimates, with guidance in the mix.",
        items: [
          "Analysts publish estimates",
          "The company reports results",
          "Results are compared with estimates",
          "The stock reacts, helped by guidance",
        ],
      },
      {
        id: "fundamentals-1.7",
        kind: "teach",
        prompt: "In the simulator",
        body: "Earnings and guidance headlines cause the biggest price jumps in the simulator. Holding a big position into an earnings event is a gamble on an outcome you can't control, because the jump can go either way. Many traders size down before earnings for exactly that reason.",
      },
      {
        id: "fundamentals-1.8",
        kind: "choice",
        prompt: "A big position goes into an earnings report. What is the main risk?",
        options: ["A large price gap you can't control", "Nothing, earnings are predictable", "The report is always good", "Fees disappear"],
        answer: 0,
        why: "Earnings can cause large jumps either way, and a stop may not protect you from a gap. A smaller position limits the damage.",
      },
      {
        id: "fundamentals-1.9",
        kind: "choice",
        prompt: "A company beats last year's profit by 30%, but the stock drops. Most likely why?",
        options: ["Prices are random", "Expectations were higher", "EPS doesn't matter", "The market was closed"],
        answer: 1,
        why: "Stocks move on results relative to expectations.",
      },
    ],
  },
  {
    nodeId: "fundamentals-2",
    lessonSlug: "valuation-pe",
    screens: [
      {
        id: "fundamentals-2.1",
        kind: "teach",
        prompt: "Price divided by earnings",
        body: "The P/E ratio is the share price divided by yearly EPS. A P/E of 20 means you pay $20 for every $1 of annual profit. A high P/E means the market expects fast growth. A low P/E means slow growth, or doubts. Neither tells you the price is right or wrong on its own.",
      },
      {
        id: "fundamentals-2.2",
        kind: "number",
        prompt: "Work out the P/E ratio for this example stock.",
        why: "P/E is price divided by yearly EPS: $100 divided by $5 is 20. You pay $20 for each $1 of yearly profit.",
        given: [
          { label: "Share price (example)", value: "$100" },
          { label: "Yearly EPS (example)", value: "$5" },
        ],
        unit: "ratio",
        formula: { type: "pe", price: 100, eps: 5 },
        tolerance: 0.05,
      },
      {
        id: "fundamentals-2.3",
        kind: "number",
        prompt: "Now this example: what is the P/E ratio?",
        why: "$90 divided by $3 is 30. A higher P/E than the last example means the market is paying more per $1 of profit.",
        given: [
          { label: "Share price (example)", value: "$90" },
          { label: "Yearly EPS (example)", value: "$3" },
        ],
        unit: "ratio",
        formula: { type: "pe", price: 90, eps: 3 },
        tolerance: 0.05,
      },
      {
        id: "fundamentals-2.4",
        kind: "teach",
        prompt: "Compare within an industry",
        body: "Compare P/Es within an industry, not across them. A 60 P/E for a fast-growing chip company and a 24 for Coca-Cola can both be fair, because they grow at very different speeds. You can check each stock's P/E on its page in Markets, then compare it with similar companies.",
      },
      {
        id: "fundamentals-2.5",
        kind: "true-false",
        prompt: "Judge this statement about P/E.",
        statement: "A low P/E always means a stock is a bargain.",
        why: "False. A low P/E can mean slow growth or doubts about the business. It is a clue to investigate, not a verdict.",
        answer: false,
      },
      {
        id: "fundamentals-2.6",
        kind: "choice",
        prompt: "Which comparison is more useful?",
        options: ["Two chip companies' P/Es", "A chip company and a soft-drink maker", "Any two stocks at random", "A P/E and a share price"],
        answer: 0,
        why: "Companies in the same industry tend to grow at similar speeds, so their P/Es are easier to compare fairly.",
      },
      {
        id: "fundamentals-2.7",
        kind: "choice",
        prompt: "Stock A has a P/E of 60, stock B has a P/E of 15. What does that imply?",
        options: ["A is definitely overpriced", "The market expects faster growth from A", "B is a bad company", "Nothing"],
        answer: 1,
        why: "A high P/E reflects high growth expectations, which may or may not come true.",
      },
    ],
  },
  {
    nodeId: "fundamentals-4",
    lessonSlug: "reading-the-news",
    screens: [
      {
        id: "fundamentals-4.1",
        kind: "teach",
        prompt: "Priced in",
        body: "By the time you read a headline, the market has often already reacted. Upgrades, downgrades and product news often cause a sharp move that partly fades. Buying right after a 6% pop means paying the new price for old news. Traders call this being \"priced in\".",
      },
      {
        id: "fundamentals-4.2",
        kind: "chart-spot",
        prompt: "Tap the moment the headline's move already happened.",
        why: "The jump came within a single step. After it, the price drifted lower. Anyone arriving later would pay the post-news price.",
        chart: { series: NEWS_POP, symbol: "EXMPL" },
        regions: [
          { id: "before", x0: 0, x1: 8, label: "Before the news, when price was flat" },
          { id: "jump", x0: 9, x1: 11, label: "The sharp jump when the news hit" },
          { id: "after", x0: 13, x1: 19, label: "After the jump, as the price faded" },
        ],
        answer: "jump",
      },
      {
        id: "fundamentals-4.3",
        kind: "choice",
        prompt: "An analyst upgrade sends a stock up 5% in minutes. What's the risk of buying now?",
        options: ["None", "You're paying for news that's already priced in", "Upgrades always keep working", "Analysts are always wrong"],
        answer: 1,
        why: "The fast money has already moved. You're paying the post-news price.",
      },
      {
        id: "fundamentals-4.4",
        kind: "teach",
        prompt: "Three questions for any headline",
        body: "Ask three questions. Does this change the business's long-term earnings? Is the move bigger or smaller than the news deserves? Would I want this stock if the headline didn't exist? These questions slow you down, which is the point, because a headline is not the same thing as a thesis.",
      },
      {
        id: "fundamentals-4.5",
        kind: "choice",
        prompt: "Which is one of the three questions to ask about news?",
        options: ["Does it change long-term earnings?", "How fast can I click?", "What are others posting?", "Is the headline exciting?"],
        answer: 0,
        why: "The first question looks past the excitement to whether the business itself earns more or less over time.",
      },
      {
        id: "fundamentals-4.6",
        kind: "true-false",
        prompt: "Judge this statement about headlines.",
        statement: "A headline is the same thing as a trading thesis.",
        why: "False. A thesis is your own reasoned case. A headline is just information, and it may already be priced in.",
        answer: false,
      },
      {
        id: "fundamentals-4.7",
        kind: "match",
        prompt: "Match each idea to its meaning.",
        why: "News is information, priced in means the market already moved, and a thesis is your own reason for a trade.",
        pairs: [
          ["Priced in", "The market already reacted to the news"],
          ["Headline", "A piece of news"],
          ["Thesis", "Your reasoned case for a trade"],
          ["Pop", "A sudden jump in price"],
        ],
      },
    ],
  },
];

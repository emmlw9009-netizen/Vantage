/**
 * Unit 5 "Trader psychology": exercise content for the four lesson nodes (T3b).
 * All prices are illustrative examples, never real market data.
 */
import type { LessonNodeContent } from "@/lib/game/types";

/** Quiet, then a sharp 8% run, then a pullback. */
const BIG_RUN = [
  100, 101, 100, 101, 102, 101, 102, 101, 102, 103,
  107, 111, 110, 108, 107, 105, 104, 103, 104, 103,
];

export const PSYCHOLOGY: LessonNodeContent[] = [
  {
    nodeId: "psychology-1",
    lessonSlug: "fomo-and-greed",
    screens: [
      {
        id: "psychology-1.1",
        kind: "teach",
        prompt: "The urge to chase",
        body: "You watch a stock jump 8% and feel you have to get in. That urgency is FOMO, the fear of missing out, and it often shows up after a big move has already happened. It is one of the most expensive feelings in markets, because it pushes you to act without a plan.",
      },
      {
        id: "psychology-1.2",
        kind: "chart-spot",
        prompt: "Tap where the urge to chase would feel strongest.",
        why: "FOMO tends to peak right after a sharp run, when the move is already done and the price is far from where it began.",
        chart: { series: BIG_RUN, symbol: "EXMPL" },
        regions: [
          { id: "quiet", x0: 0, x1: 8, label: "The quiet stretch before the run" },
          { id: "run", x0: 10, x1: 12, label: "Right after the sharp run" },
          { id: "pullback", x0: 14, x1: 19, label: "The pullback afterwards" },
        ],
        answer: "run",
      },
      {
        id: "psychology-1.3",
        kind: "true-false",
        prompt: "Judge this statement about urgency.",
        statement: "A strong feeling of urgency to jump in is a warning sign.",
        why: "True. Urgency usually means emotion is steering. A plan written before the move keeps your decision calm.",
        answer: true,
      },
      {
        id: "psychology-1.4",
        kind: "teach",
        prompt: "The fix is a rule",
        body: "The fix is a simple rule: no entries without a plan written before the move. If you missed it, you missed it, and there is always another setup. Missing a move costs you nothing, while chasing one can cost real money. Your coach will flag buys made right after big jumps.",
      },
      {
        id: "psychology-1.5",
        kind: "order",
        prompt: "You feel the urge to chase. Put the calm response in order.",
        why: "Pausing first stops the reflex. Then check for a written plan, and only trade if the plan says so. If not, let it go.",
        items: [
          "Pause and notice the urgency",
          "Check for a plan written before the move",
          "If there is no plan, skip it",
          "Look for the next setup",
        ],
      },
      {
        id: "psychology-1.6",
        kind: "match",
        prompt: "Match each term to its meaning.",
        why: "FOMO is the feeling, chasing is the action it causes, and a plan written beforehand is the cure.",
        pairs: [
          ["FOMO", "Fear of missing out"],
          ["Chasing", "Entering after a big move already happened"],
          ["Plan", "Rules written before the trade"],
          ["Missed move", "Costs $0"],
        ],
      },
      {
        id: "psychology-1.7",
        kind: "choice",
        prompt: "What's the cost of missing a trade you didn't plan?",
        options: ["Huge", "$0", "Your whole account", "Depends on the stock"],
        answer: 1,
        why: "A missed opportunity costs nothing. A bad chase costs real money.",
      },
    ],
  },
  {
    nodeId: "psychology-2",
    lessonSlug: "loss-aversion",
    screens: [
      {
        id: "psychology-2.1",
        kind: "teach",
        prompt: "Losses weigh more",
        body: "Kahneman and Tversky's prospect theory research found that people weigh losses more heavily than equal gains. A later estimate (Tversky and Kahneman, 1992) put the ratio at roughly two to one in their experiments. In plain terms, losing $50 tends to feel worse than winning $50 feels good.",
      },
      {
        id: "psychology-2.2",
        kind: "true-false",
        prompt: "Judge this statement about the research.",
        statement: "In the 1992 estimate, losses felt roughly twice as strong as equal gains.",
        why: "True. Tversky and Kahneman (1992) estimated about two to one in their experiments. Real traders vary, so treat it as a tendency.",
        answer: true,
      },
      {
        id: "psychology-2.3",
        kind: "teach",
        prompt: "Two costly habits",
        body: "Because losses hurt, we avoid realizing them (\"it'll come back\") and rush to lock in gains (\"take the money\"). That is exactly backwards: it means holding losers too long and selling winners too soon. A written plan with stops decided in advance is a way to break the habit.",
      },
      {
        id: "psychology-2.4",
        kind: "choice",
        prompt: "Loss aversion often leads people to…",
        options: ["Hold losers too long", "Sell losers early", "Ignore gains", "Trade less"],
        answer: 0,
        why: "Realizing a loss hurts, so many people wait and hope. That is the habit loss aversion creates.",
      },
      {
        id: "psychology-2.5",
        kind: "match",
        prompt: "Match each idea to its meaning.",
        why: "Averaging down means buying more of a loser, which only fits when the thesis is intact. The key question is about the present.",
        pairs: [
          ["Loss aversion", "Losses feel worse than equal gains"],
          ["Averaging down", "Buying more of a losing stock"],
          ["Realizing a loss", "Selling for less than you paid"],
          ["Intact thesis", "Your original reason still holds"],
        ],
      },
      {
        id: "psychology-2.6",
        kind: "choice",
        prompt: "When is averaging down reasonable?",
        options: ["When the original thesis is intact", "Whenever the price drops", "To get back to even", "When friends say so"],
        answer: 0,
        why: "Averaging down can be rational if the thesis is intact. Doing it just to avoid a loss is loss aversion in disguise.",
      },
      {
        id: "psychology-2.7",
        kind: "choice",
        prompt: "Which question best counters loss aversion on a losing position?",
        options: ["How much am I down?", "Would I buy it today at this price?", "When will it come back?", "What did I pay?"],
        answer: 1,
        why: "It forces a decision on the present, not on your entry price.",
      },
    ],
  },
  {
    nodeId: "psychology-4",
    lessonSlug: "overtrading",
    screens: [
      {
        id: "psychology-4.1",
        kind: "teach",
        prompt: "Every trade has a cost",
        body: "Each trade has costs, such as the spread, slippage and taxes, and each one is another chance to act on emotion. Barber and Odean studied thousands of brokerage accounts and found that the households that traded the most earned lower net returns than those that traded less.",
      },
      {
        id: "psychology-4.2",
        kind: "true-false",
        prompt: "Judge this statement about activity.",
        statement: "The households that traded the most earned the highest net returns.",
        why: "False. Barber and Odean (2000) found the most active traders earned lower net returns than those who traded less.",
        answer: false,
      },
      {
        id: "psychology-4.3",
        kind: "choice",
        prompt: "Which of these is a cost of each extra trade?",
        options: ["Spread and slippage", "A free bonus", "Lower risk", "Automatic learning"],
        answer: 0,
        why: "The spread and slippage come with every order, and taxes can too. More trades means these costs add up.",
      },
      {
        id: "psychology-4.4",
        kind: "teach",
        prompt: "Revenge trading",
        body: "If you catch yourself making trade after trade, especially right after a loss, stop. Trading to win back a loss is called revenge trading, and it is driven by emotion rather than by a plan. Close the app and review your journal instead. Fewer, better trades usually beat constant activity.",
      },
      {
        id: "psychology-4.5",
        kind: "order",
        prompt: "After a loss you want to win back, put the calm steps in order.",
        why: "Stopping first breaks the loop. The journal turns the loss into a lesson, and the next trade should come from your plan.",
        items: [
          "Stop trading",
          "Close the app",
          "Review your journal",
          "Wait for a planned setup",
        ],
      },
      {
        id: "psychology-4.6",
        kind: "match",
        prompt: "Match each term to its meaning.",
        why: "Overtrading and revenge trading both come from emotion. The costs on the right are what each extra trade adds up to.",
        pairs: [
          ["Spread", "The gap between bid and ask"],
          ["Slippage", "Getting a worse price than expected"],
          ["Overtrading", "Trading too often"],
          ["Revenge trading", "Trading to undo a loss"],
        ],
      },
      {
        id: "psychology-4.7",
        kind: "choice",
        prompt: "You just took a loss and want to win it back immediately. What is that called?",
        options: ["Hedging", "Revenge trading", "Scalping", "Diversifying"],
        answer: 1,
        why: "Trading to undo a loss is emotional, not strategic.",
      },
    ],
  },
  {
    nodeId: "psychology-5",
    lessonSlug: "trading-journal",
    screens: [
      {
        id: "psychology-5.1",
        kind: "teach",
        prompt: "Judge the decision",
        body: "A good decision can lose money and a bad decision can make money. Over time, good decisions tend to win. A journal lets you judge the decision rather than the outcome: Was there a thesis? Was the size right? Did I follow my exits? Those are the questions that help you improve.",
      },
      {
        id: "psychology-5.2",
        kind: "true-false",
        prompt: "Judge this statement about outcomes.",
        statement: "A trade that made money was automatically a well-made decision.",
        why: "False. Profit can come from luck. A well-made decision has a thesis, the right size and planned exits, win or lose.",
        answer: false,
      },
      {
        id: "psychology-5.3",
        kind: "choice",
        prompt: "Which is a process question rather than an outcome question?",
        options: ["Did I follow my exits?", "How much did I make?", "Was I lucky?", "What did others earn?"],
        answer: 0,
        why: "Process questions are about what you controlled: the thesis, the size and the exits. Profit alone isn't something you control.",
      },
      {
        id: "psychology-5.4",
        kind: "teach",
        prompt: "Your history is your journal",
        body: "Every order in this app has a thesis field, and the coach scores the decision, not just the profit and loss. Your trade history is your journal. Write the thesis before the trade, grade process rather than profit, and review weekly so you can spot patterns in your own behavior.",
      },
      {
        id: "psychology-5.5",
        kind: "order",
        prompt: "Put the journal habit in order.",
        why: "The thesis comes before the trade. After it closes, grade the process, and review on a regular schedule to see patterns.",
        items: [
          "Write the thesis before the trade",
          "Place the trade with your exits",
          "Grade the process after it closes",
          "Review for patterns weekly",
        ],
      },
      {
        id: "psychology-5.6",
        kind: "match",
        prompt: "Match each journal question to what it checks.",
        why: "Each question isolates one part of your process, so you can see which part to fix rather than just reacting to profit and loss.",
        pairs: [
          ["Was there a thesis?", "Your reason for the trade"],
          ["Was the size right?", "How much you risked"],
          ["Did I follow my exits?", "Discipline with stops and targets"],
          ["Weekly review", "Spotting patterns over time"],
        ],
      },
      {
        id: "psychology-5.7",
        kind: "choice",
        prompt: "A trade with no plan made $500. How should you grade it?",
        options: ["Great trade", "Lucky, poor process", "Perfect execution", "Irrelevant"],
        answer: 1,
        why: "Profit without process is luck, and luck doesn't repeat.",
      },
    ],
  },
];

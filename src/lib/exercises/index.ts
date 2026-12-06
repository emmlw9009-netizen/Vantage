import type { LessonNodeContent } from "@/lib/game/types";
import { FOUNDATIONS } from "./foundations";
import { RISK } from "./risk";
import { CHARTS } from "./charts";
import { FUNDAMENTALS } from "./fundamentals";
import { PSYCHOLOGY } from "./psychology";
import { STRATEGY } from "./strategy";

/** Every lesson node's screens, by PATH_TABLE node id. */
export const NODE_CONTENT: Record<string, LessonNodeContent> = Object.fromEntries(
  [...FOUNDATIONS, ...RISK, ...CHARTS, ...FUNDAMENTALS, ...PSYCHOLOGY, ...STRATEGY].map((n) => [n.nodeId, n]),
);

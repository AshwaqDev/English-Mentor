import { guessTopic, type Topic } from "@/content/topics";
import type { Saved } from "./history";
import type { StoredReport } from "./report-schema";

type Correction = StoredReport["corrections"][number];
export interface Mistake { topic: Topic; count: number; lastAt: number; improved: boolean; examples: (Correction & { at: number })[]; latest: Correction }

/** A topic counts as improved after this many calls in a row without it. */
export const CLEAN_CALLS = 3;

/** Groups every correction from saved calls by grammar topic, most frequent problem first. */
export function mistakesFrom(history: Saved[]): Mistake[] {
  const calls = history.filter((h) => !h.demo && h.report.speaking).sort((a, b) => b.at - a.at);
  const groups = new Map<Topic, Mistake>();
  calls.forEach((h, index) => {
    for (const c of h.report.corrections) {
      const topic = c.topic ?? guessTopic(c.rule);
      const g = groups.get(topic);
      // Calls are newest first, so the first one seen is the latest.
      if (!g) groups.set(topic, { topic, count: 1, lastAt: h.at, improved: index >= CLEAN_CALLS, examples: [{ ...c, at: h.at }], latest: c });
      else { g.count++; g.examples.push({ ...c, at: h.at }); }
    }
  });
  return [...groups.values()].sort((a, b) => Number(a.improved) - Number(b.improved) || b.count - a.count || b.lastAt - a.lastAt);
}

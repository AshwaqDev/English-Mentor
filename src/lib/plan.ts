import { z } from "zod";
import { levels, type Level } from "@/content/levels";
import { topicIds } from "@/content/topics";
import type { Saved } from "./history";
import type { Mistake } from "./mistakes";
import { cefrLevels } from "./report-schema";

/** A new plan is written after this many rated calls, then again after each further batch. */
export const PLAN_EVERY = 3;

const focus = z.object({
  topic: z.enum(topicIds).describe("The topic from the fixed list this focus is about; other for a speaking skill such as longer sentences"),
  titleAr: z.string().describe("Short Arabic title, at most 6 words"),
  whyAr: z.string().describe("One Arabic sentence on why this matters for this learner, using their data"),
  example: z.object({
    said: z.string().describe("One of the learner's own sentences for this topic, copied exactly from the data; empty if none"),
    natural: z.string().describe("Its corrected version, copied exactly; empty if none"),
  }),
  lessonAr: z.string().describe("The rule in two short, simple Arabic sentences"),
  examples: z.array(z.string()).describe("Two new short English example sentences"),
  taskAr: z.string().describe("One concrete speaking task for the next call, in Arabic"),
  coachEn: z.string().describe("The same task as an instruction to the voice mentor, in English"),
});
export const planSchema = z.object({
  noteAr: z.string().describe("Two or three warm, honest Arabic sentences to the learner: where they are, their trend, what holds them back most"),
  focus: z.array(focus).min(1).max(3).describe("1 to 3 focus areas, most important first"),
  nextLevelAr: z.array(z.string()).max(3).describe("Two or three short Arabic points on what separates them from the next level"),
});
export type Plan = z.infer<typeof planSchema>;
export type PlanFocus = Plan["focus"][number];

const sentence = z.string().max(300);
/** What the browser sends to write a plan: a summary only, never transcripts or audio. */
export const planInputSchema = z.object({
  level: z.enum(levels),
  calls: z.array(z.object({
    cefr: z.enum(cefrLevels),
    grammar: z.number().int().min(0).max(10), vocabulary: z.number().int().min(0).max(10), fluency: z.number().int().min(0).max(10),
  })).min(1).max(10),
  mistakes: z.array(z.object({
    topic: z.enum(topicIds), count: z.number().int().min(1).max(500), improved: z.boolean(),
    examples: z.array(z.object({ said: sentence, natural: sentence })).max(3),
  })).max(10),
  expressions: z.array(z.string().max(80)).max(8),
});
export type PlanInput = z.infer<typeof planInputSchema>;

export interface StoredPlan { at: number; plan: Plan }
const KEY = "english-mentor:plan";

export function loadPlan(): StoredPlan | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && typeof v.at === "number" && planSchema.safeParse(v.plan).success ? v : null;
  } catch { return null; }
}
export function savePlan(p: StoredPlan | null) {
  try { if (p) localStorage.setItem(KEY, JSON.stringify(p)); else localStorage.removeItem(KEY); } catch { /* storage full or blocked */ }
}

const ratedCalls = (history: Saved[]) => history.filter((h) => h.report.speaking && !h.demo).sort((a, b) => b.at - a.at);

/** Where the plan stands: how many calls until it unlocks or updates, and whether to write one now. */
export function planStatus(history: Saved[], stored: StoredPlan | null) {
  const rated = ratedCalls(history);
  const since = stored ? rated.filter((h) => h.at > stored.at).length : rated.length;
  return {
    unlocked: rated.length >= PLAN_EVERY,
    untilUnlock: Math.max(0, PLAN_EVERY - rated.length),
    due: rated.length >= PLAN_EVERY && (!stored || since >= PLAN_EVERY),
    untilUpdate: Math.max(0, PLAN_EVERY - since),
  };
}

export function planInputFrom(history: Saved[], level: Level, mistakes: Mistake[], expressions: string[]): PlanInput {
  return {
    level,
    calls: ratedCalls(history).slice(0, 10).map((h) => {
      const s = h.report.speaking!;
      return { cefr: s.cefr, grammar: s.grammar, vocabulary: s.vocabulary, fluency: s.fluency };
    }),
    mistakes: mistakes.slice(0, 10).map((m) => ({
      topic: m.topic, count: Math.min(500, m.count), improved: m.improved,
      examples: m.examples.slice(0, 3).map((x) => ({ said: x.said.slice(0, 300), natural: x.natural.slice(0, 300) })),
    })),
    expressions: expressions.slice(0, 8).map((x) => x.slice(0, 80)),
  };
}

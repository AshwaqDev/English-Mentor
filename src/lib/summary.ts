import { topics, guessTopic, type Topic } from "@/content/topics";
import { expressionKey, OWN_TO_RETIRE } from "./expressions";
import type { Saved } from "./history";
import { mistakesFrom, type Mistake } from "./mistakes";
import type { StoredPlan } from "./plan";

const WEEK = 7 * 86_400_000;
/** Recent calls used to say how often the current problem shows up. */
export const RECENT_CALLS = 5;
const rated = (history: Saved[]) => history.filter((h) => !h.demo && h.report.speaking).sort((a, b) => b.at - a.at);

/** The one thing to work on now, so the learner never has to choose from a list. */
export interface NowFocus {
  topic: Topic; titleAr: string; titleEn: string;
  /** Calls with this mistake, out of the last `of` calls. */
  seen: number; of: number;
  example: { said: string; natural: string } | null;
  tipAr: string; taskAr: string | null;
  /** The practice task as an instruction to the voice mentor. */
  coach: string;
  /** What comes after it. */
  next: Topic | null;
}

/** Picks Nour's plan first, skipping what has improved since it was written; otherwise the most frequent recent mistake. */
export function focusFrom(history: Saved[], mistakes: Mistake[], stored: StoredPlan | null): NowFocus | null {
  const recent = rated(history).slice(0, RECENT_CALLS);
  const seen = (topic: Topic) => recent.filter((h) => h.report.corrections.some((c) => (c.topic ?? guessTopic(c.rule)) === topic)).length;
  const solved = new Set(mistakes.filter((m) => m.improved).map((m) => m.topic));
  const open = mistakes.filter((m) => !m.improved && m.topic !== "other").sort((a, b) => seen(b.topic) - seen(a.topic));
  const planned = stored?.plan.focus.filter((f) => f.topic === "other" || !solved.has(f.topic)) ?? [];
  const f = planned[0], topic = f?.topic ?? open[0]?.topic;
  if (!topic) return null;
  const latest = mistakes.find((m) => m.topic === topic)?.latest;
  const after = [...planned.slice(1).map((x) => x.topic), ...open.map((m) => m.topic)].find((x) => x !== topic && x !== "other") ?? null;
  return {
    topic, titleAr: f?.titleAr ?? topics[topic].ar, titleEn: topic === "other" ? "Speaking skill" : topics[topic].en,
    seen: topic === "other" ? 0 : seen(topic), of: recent.length,
    example: latest ? { said: latest.said, natural: latest.natural } : f?.example.said && f.example.natural ? f.example : null,
    tipAr: f?.lessonAr || latest?.tipAr || "", taskAr: f?.taskAr ?? null,
    coach: f ? f.coachEn || f.taskAr : `Ask everyday questions whose natural answers need this point: ${topics[topic].en}.`,
    next: after,
  };
}

export interface Week {
  calls: number; callsBefore: number;
  /** Mistakes that stopped appearing during these 7 days. */
  solved: Mistake[];
  /** Phrases the learner made their own during these 7 days. */
  owned: string[];
}

/** What changed in the last 7 days, compared with the state just before them. */
export function weekFrom(history: Saved[], now = Date.now()): Week {
  const start = now - WEEK;
  const calls = history.filter((h) => !h.demo);
  const wasSolved = new Set(mistakesFrom(calls.filter((h) => h.at <= start)).filter((m) => m.improved).map((m) => m.topic));
  const hits = new Map<string, { text: string; n: number }>();
  const owned: string[] = [];
  for (const h of [...calls].sort((a, b) => a.at - b.at)) for (const x of h.report.targets ?? []) {
    if (x.status !== "owned") continue;
    const k = expressionKey(x.expression), e = hits.get(k) ?? { text: x.expression, n: 0 };
    e.n++; hits.set(k, e);
    if (e.n === OWN_TO_RETIRE && h.at > start) owned.push(e.text);
  }
  return {
    calls: calls.filter((h) => h.at > start).length,
    callsBefore: calls.filter((h) => h.at <= start && h.at > start - WEEK).length,
    solved: mistakesFrom(calls).filter((m) => m.improved && m.topic !== "other" && !wasSolved.has(m.topic)),
    owned,
  };
}

/** True when any of the texts contains what was typed; case and extra spaces don't matter. */
export const matches = (query: string, texts: (string | undefined)[]) => {
  const q = query.trim().replace(/\s+/g, " ").toLowerCase();
  return !q || texts.some((x) => x?.toLowerCase().includes(q));
};

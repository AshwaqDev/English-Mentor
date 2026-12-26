import { cleanExpression, expressionKey, MAX_TARGETS } from "@/lib/expressions";
import type { Topic } from "@/content/topics";
import { MAX_STARS, type Report, type Turn } from "@/lib/report-schema";

/** Text that comes from the browser and goes into a prompt: one plain line, limited in length. */
export const plain = (s: string, max = 160) => s.replace(/[<>{}"\[\]\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** Target expressions come from the browser, so keep only short, plain phrases. */
export function cleanTargets(raw: string[] = []): string[] {
  const seen = new Set<string>();
  return raw.map(cleanExpression).filter((x) => {
    const k = expressionKey(x);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, MAX_TARGETS);
}

/** True when the sentence contains the expression, allowing one changed word form ("catch up with" / "caught up with"). */
export function usesExpression(sentence: string, expression: string): boolean {
  const said = expressionKey(sentence).split(" ");
  const words = expressionKey(expression).split(" ").filter(Boolean);
  const found = words.filter((w) => said.some((s) => s.slice(0, 4) === w.slice(0, 4))).length;
  return words.length > 0 && found >= Math.max(1, words.length - 1) && (words.length > 1 || found === 1);
}

/** Drops target results for expressions that were not sent, and repeats. */
export function keepGivenTargets(report: Report, targets: string[]): Report {
  const given = new Map(targets.map((x) => [expressionKey(x), x]));
  const seen = new Set<string>();
  return { ...report, targets: report.targets.flatMap((t) => {
    const k = expressionKey(t.expression), text = given.get(k);
    if (!text || seen.has(k)) return [];
    seen.add(k);
    // The model sometimes counts a simpler phrase as a use; trust only sentences that contain the expression.
    const used = t.status !== "not_used" && usesExpression(t.evidence, text);
    return [used ? { ...t, expression: text } : { expression: text, status: "not_used" as const, evidence: "" }];
  }) };
}

/** Lower-case words only, full length, for comparing sentences. */
const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}']+/gu, " ").trim();

/**
 * Keeps "new for you" items that really appear in their example, without repeats of upgrades or targets.
 * An item counts as saved only if its example is one of the lines the learner starred.
 */
export function keepNewItems(report: Report, targets: string[], turns: Turn[] = []): Report {
  const stars = turns.filter((t) => t.role === "mentor" && t.star).slice(0, MAX_STARS).map((t) => words(t.text));
  // Something the learner saved stays even if it is also an upgrade or a target.
  const elsewhere = new Set([...targets, ...report.upgrades.map((u) => u.expression)].map(expressionKey));
  const seen = new Set<string>();
  const items = report.newForYou.flatMap((x) => {
    const text = cleanExpression(x.text), k = expressionKey(text), ex = words(x.example);
    const saved = !!ex && stars.some((s) => s.includes(ex) || ex.includes(s));
    if (!k || seen.has(k) || (!saved && elsewhere.has(k)) || !usesExpression(x.example, text)) return [];
    seen.add(k);
    return [{ ...x, text, saved }];
  });
  return { ...report, newForYou: [...items.filter((x) => x.saved).slice(0, MAX_STARS), ...items.filter((x) => !x.saved).slice(0, 5)] };
}

/** Drops the vowel marks that would address the learner as a woman («استخدمتِ»); without them the text fits anyone. */
const neutral = (s: string) => s.replace(/([تك])\u0650/g, "$1");

/** Checks the goal result against the corrections: a goal the learner still got wrong was not fully reached. */
export function settleGoal(raw: Report, goal?: { topic: Topic }): Report {
  const m = raw.memory;
  const report: Report = { ...raw, goal: { ...raw.goal, noteAr: neutral(raw.goal.noteAr) },
    memory: { ...m, followUpAr: neutral(m.followUpAr), learned: m.learned.map(neutral) } };
  if (!goal) return { ...report, goal: { status: "not_tried", noteAr: "" } };
  const missed = goal.topic !== "other" && report.corrections.some((c) => c.topic === goal.topic);
  return missed && report.goal.status === "reached" ? { ...report, goal: { status: "partly", noteAr: "" } } : report;
}

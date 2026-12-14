import { cleanExpression, expressionKey, MAX_TARGETS } from "@/lib/expressions";
import type { Report } from "@/lib/report-schema";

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

/** Keeps "new for you" items that really appear in their example, without repeats of upgrades or targets. */
export function keepNewItems(report: Report, targets: string[]): Report {
  const seen = new Set([...targets, ...report.upgrades.map((u) => u.expression)].map(expressionKey));
  return { ...report, newForYou: report.newForYou.flatMap((x) => {
    const text = cleanExpression(x.text), k = expressionKey(text);
    if (!k || seen.has(k) || !usesExpression(x.example, text)) return [];
    seen.add(k);
    return [{ ...x, text }];
  }).slice(0, 5) };
}

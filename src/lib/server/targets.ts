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

/** Drops target results for expressions that were not sent, and repeats. */
export function keepGivenTargets(report: Report, targets: string[]): Report {
  const given = new Map(targets.map((x) => [expressionKey(x), x]));
  const seen = new Set<string>();
  return { ...report, targets: report.targets.flatMap((t) => {
    const k = expressionKey(t.expression), text = given.get(k);
    if (!text || seen.has(k)) return [];
    seen.add(k);
    return [{ ...t, expression: text }];
  }) };
}

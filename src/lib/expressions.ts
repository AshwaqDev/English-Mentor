import type { Saved } from "./history";

/** How many expressions Nour tries to bring up in one call. */
export const MAX_TARGETS = 6;
/** An expression is retired once the learner used it unprompted in this many calls. */
export const OWN_TO_RETIRE = 2;
/** Calls an expression may be targeted without ever being owned before it is dropped. */
const MAX_TRIES = 4;

/** Keeps only phrase characters. Targets reach the mentor prompt, so this also blocks injected markup. */
export const cleanExpression = (s: string) =>
  s.replace(/[^\p{L}\p{N}' ,.?!-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 50);
export const expressionKey = (s: string) => cleanExpression(s).toLowerCase().replace(/[.?!,]+$/, "");

export interface Expression { text: string; owned: number; tried: number; at: number }
export interface Expressions { active: Expression[]; mastered: Expression[] }

/** Builds the learner's expression list from saved reports: upgrades add expressions, target results track them. */
export function expressionsFrom(history: Saved[]): Expressions {
  const map = new Map<string, Expression>();
  for (const h of history.filter((x) => !x.demo).sort((a, b) => a.at - b.at)) {
    for (const x of h.report.targets ?? []) {
      const e = map.get(expressionKey(x.expression));
      if (!e) continue;
      e.tried++;
      if (x.status === "owned") e.owned++;
    }
    for (const u of h.report.upgrades ?? []) {
      const k = expressionKey(u.expression);
      if (k && !map.has(k)) map.set(k, { text: cleanExpression(u.expression), owned: 0, tried: 0, at: h.at });
    }
  }
  const all = [...map.values()];
  const mastered = all.filter((e) => e.owned >= OWN_TO_RETIRE).sort((a, b) => b.at - a.at);
  // Expressions already being practised come first, then the newest.
  const active = all.filter((e) => e.owned < OWN_TO_RETIRE && !(e.owned === 0 && e.tried >= MAX_TRIES))
    .sort((a, b) => Number(b.tried > 0) - Number(a.tried > 0) || b.at - a.at)
    .slice(0, MAX_TARGETS);
  return { active, mastered };
}

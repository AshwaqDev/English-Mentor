import type { Saved } from "./history";
import { cefrLevels, skills, type Speaking } from "./report-schema";

type Skill = (typeof skills)[number];
type Cefr = Speaking["cefr"];
export type Trend = "up" | "same" | "down";

export interface Progress {
  latest: Speaking;
  /** Change in each skill: latest call against the average of the calls before it (up to 3). */
  change: Record<Skill, number | null>;
  calls: number;
  /** Level over the recent calls, which evens out one easy or hard call. */
  level: Cefr;
  /** 0-1: how far the recent calls are from the bottom of `level` to the next level. */
  toNext: number;
  next: Cefr | null;
  trend: Trend | null;
  /** True while there are too few calls to compare averages (under 4). */
  early: boolean;
  /** Oldest first, for the chart. */
  timeline: { at: number; cefr: Cefr; value: number }[];
}

/** The result shown at the top of one report: this call against the calls before it. */
export interface Verdict { trend: Trend; change: Record<Skill, number | null>; compared: number }

const STEP = 0.1;
const rated = (history: Saved[]) => history.filter((h) => h.report.speaking && !h.demo).sort((a, b) => b.at - a.at);
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Mean of the skills that were rated (0 means no evidence). */
export function overall(s: Speaking): number | null {
  const v = skills.map((k) => s[k]).filter((x) => x > 0);
  return v.length ? avg(v) : null;
}

/**
 * One number per call on the CEFR scale: A1 = 0 ... C2 = 5. The skill scores place the
 * call inside its level, so a strong B1 call sits close to B2.
 */
export function levelValue(s: Speaking): number {
  const o = overall(s) ?? 5;
  return cefrLevels.indexOf(s.cefr) + Math.min(0.95, Math.max(0, (o - 3) / 6));
}

const trendOf = (delta: number): Trend => (delta >= STEP ? "up" : delta <= -STEP ? "down" : "same");

function skillChange(now: Speaking, before: Speaking[]): Record<Skill, number | null> {
  return Object.fromEntries(skills.map((k) => {
    const prev = before.map((s) => s[k]).filter((x) => x > 0);
    return [k, now[k] > 0 && prev.length ? Math.round(now[k] - avg(prev)) : null];
  })) as Record<Skill, number | null>;
}

export function progressFrom(history: Saved[]): Progress | null {
  const calls = rated(history);
  if (!calls.length) return null;
  const sp = calls.map((h) => h.report.speaking!);
  const values = sp.map(levelValue);
  // Up to 3 recent calls against the same number of calls before them.
  const n = Math.min(3, Math.max(1, Math.floor(calls.length / 2)));
  const recent = avg(values.slice(0, n));
  const trend = calls.length > 1 ? trendOf(recent - avg(values.slice(n, n * 2))) : null;
  const idx = Math.min(cefrLevels.length - 1, Math.floor(recent));
  return {
    latest: sp[0],
    change: skillChange(sp[0], sp.slice(1, 4)),
    calls: calls.length,
    level: cefrLevels[idx],
    next: cefrLevels[idx + 1] ?? null,
    toNext: cefrLevels[idx + 1] ? recent - idx : 1,
    trend,
    early: calls.length < 4,
    timeline: calls.slice(0, 10).map((h, i) => ({ at: h.at, cefr: sp[i].cefr, value: values[i] })).reverse(),
  };
}

/** How one saved call compares with up to 3 calls before it; null for the first call or an unrated one. */
export function verdictFor(history: Saved[], item: Saved): Verdict | null {
  const s = item.report.speaking;
  if (!s || item.demo) return null;
  const before = rated(history).filter((h) => h.at < item.at).slice(0, 3).map((h) => h.report.speaking!);
  if (!before.length) return null;
  return { trend: trendOf(levelValue(s) - avg(before.map(levelValue))), change: skillChange(s, before), compared: before.length };
}

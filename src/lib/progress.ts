import type { Saved } from "./history";
import { skills, type Speaking } from "./report-schema";

export interface Progress {
  latest: Speaking;
  /** Change since the previous assessed call, per skill; null when either side had no evidence. */
  change: Record<(typeof skills)[number], number | null>;
  calls: number;
  /** Oldest first, for the small level timeline. */
  timeline: { at: number; cefr: Speaking["cefr"] }[];
}

export function progressFrom(history: Saved[]): Progress | null {
  const rated = history.filter((h) => h.report.speaking && !h.demo).sort((a, b) => b.at - a.at);
  if (!rated.length) return null;
  const latest = rated[0].report.speaking!;
  const prev = rated[1]?.report.speaking;
  const change = Object.fromEntries(skills.map((s) => [s,
    prev && latest[s] > 0 && prev[s] > 0 ? latest[s] - prev[s] : null])) as Progress["change"];
  return { latest, change, calls: rated.length, timeline: rated.slice(0, 8).reverse().map((h) => ({ at: h.at, cefr: h.report.speaking!.cefr })) };
}

import type { Level } from "@/content/levels";
import type { Topic } from "@/content/topics";
import type { StoredReport, Turn } from "./report-schema";

// Local phase only: moves to a per-person database in production.
export interface Saved { id: string; at: number; title: { ar: string; en: string }; turns: Turn[]; report: StoredReport; demo: boolean; level?: Level;
  /** What the call set out to practise. */
  goal?: { topic: Topic; titleAr: string; titleEn: string } }
const KEY = "english-mentor:history";

export function loadHistory(): Saved[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function saveHistory(item: Saved): Saved[] {
  const all = [item, ...loadHistory()].slice(0, 30);
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage full or blocked */ }
  return all;
}
/** Replaces one saved call, e.g. after the learner saves a line from its report. */
export function updateHistory(item: Saved): Saved[] {
  const all = loadHistory().map((h) => h.id === item.id ? item : h);
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage full or blocked */ }
  return all;
}
export function clearHistory() { try { localStorage.removeItem(KEY); } catch { /* blocked */ } }

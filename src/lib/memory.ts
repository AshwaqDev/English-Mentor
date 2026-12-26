import { z } from "zod";
import { topicIds, type Topic } from "@/content/topics";
import { ui } from "@/content/ui";
import type { Saved } from "./history";
import type { Progress } from "./progress";
import { cefrLevels, goalStatuses, type GoalStatus, type Report } from "./report-schema";

/** Short on purpose: Nour reads all of it at the start of every call. */
export const MAX_FACTS = 12;
export const FACT_CHARS = 120;
const KEEP_CALLS = 3;
const DAY = 86_400_000;

/** The one thing a call practises. */
export interface Goal { topic: Topic; titleAr: string; titleEn: string; task: string }
export interface PastCall { at: number; topicAr: string; followUpAr: string; goal?: { topic: Topic; status: GoalStatus } }
/** What Nour remembers about the learner. Kept in this browser; the learner can edit or clear it. */
export interface Memory { v: 1; calls: number; about: string[]; last: PastCall[] }

const KEY = "english-mentor:memory";
const stored = z.object({
  v: z.literal(1), calls: z.number().int().min(0), about: z.array(z.string()),
  last: z.array(z.object({ at: z.number(), topicAr: z.string(), followUpAr: z.string(),
    goal: z.object({ topic: z.enum(topicIds), status: z.enum(goalStatuses) }).optional() })),
});

/** Without a saved memory, starts from past calls, so a returning learner is never greeted as a stranger. */
export function memoryFrom(history: Saved[]): Memory {
  const real = history.filter((h) => !h.demo).sort((a, b) => b.at - a.at);
  return { v: 1, calls: real.length, about: [], last: real.slice(0, KEEP_CALLS).map((h) => ({
    at: h.at, topicAr: h.title.ar === ui.ar.free ? "" : h.title.ar, followUpAr: "" })) };
}
export function loadMemory(history: Saved[]): Memory {
  try {
    const v = stored.safeParse(JSON.parse(localStorage.getItem(KEY) ?? "null"));
    if (v.success) return v.data;
  } catch { /* blocked or damaged */ }
  return memoryFrom(history);
}
export function saveMemory(m: Memory) { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* storage full or blocked */ } }
export function clearMemory() { try { localStorage.removeItem(KEY); } catch { /* blocked */ } }

const tidy = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, FACT_CHARS);
const same = (s: string) => tidy(s).replace(/^[-•*\s]+/, "").replace(/[.،,!؟?]+$/, "").toLowerCase();
/** Cleans a list of facts: one line each, no repeats, newest kept when there are too many. */
export function cleanFacts(facts: string[]): string[] {
  const seen = new Set<string>();
  return facts.map(tidy).filter((x) => { const k = same(x); if (!k || seen.has(k)) return false; seen.add(k); return true; }).slice(-MAX_FACTS);
}

/**
 * Backstop for the report's own instruction: private subjects are never saved automatically. It would
 * rather drop a harmless fact than keep a private one; the learner can still add anything by hand.
 */
const PRIVATE_AR = ["مرض", "مريض", "أمراض", "سكري", "سكر", "ضغط الدم", "سرطان", "ربو", "حساسية", "اكتئاب", "قلق", "نفسية", "علاج", "دواء", "أدوية", "عملية جراحية", "حامل", "حمل", "إعاقة", "صحة", "صحت", "صحية", "حمية",
  "ديانة", "دين", "مذهب", "مسلم", "مسيحي", "يهودي", "سياسة", "سياسي", "انتخاب", "راتب", "ديون", "قرض", "حساب بنكي", "كلمة السر", "كلمة المرور", "هوية", "جواز سفر", "رقم", "عنوان"];
const PRIVATE_EN = ["diabet", "disease", "illness", "cancer", "asthma", "depress", "anxiety", "medication", "pregnan", "disabilit", "religio", "politic", "salary", "debt", "loan", "password"];
// Arabic words are matched from their start, after prefixes like «ال»: «التمريض» (nursing) must not count as «مريض» (sick).
const PRIVATE = new RegExp(`(?<!\\p{L})(?:[وفبكل]?(?:ال|لل)?)(?:${PRIVATE_AR.join("|")})|(?<!\\p{L})(?:${PRIVATE_EN.join("|")})|\\d{6,}|\\S+@\\S+`, "iu");
export const isPrivate = (s: string) => PRIVATE.test(s.replace(/[\u064B-\u0652]/g, ""));

/** Adds what one call taught us. Facts that are no longer true are replaced, not piled up. */
export function remember(m: Memory, at: number, x: Report["memory"], goal?: PastCall["goal"]): Memory {
  const old = new Set(x.outdated.map(same));
  return {
    v: 1, calls: m.calls + 1,
    about: cleanFacts([...m.about.filter((f) => !old.has(same(f))), ...x.learned.filter((f) => !isPrivate(f))]),
    last: [{ at, topicAr: isPrivate(x.topicAr) ? "" : tidy(x.topicAr), followUpAr: isPrivate(x.followUpAr) ? "" : tidy(x.followUpAr), ...(goal ? { goal } : {}) }, ...m.last].slice(0, KEEP_CALLS),
  };
}

const line = z.string().max(300);
/** What the browser sends with a call, so Nour knows who she is talking to. */
export const learnerSchema = z.object({
  calls: z.number().int().min(0).max(100_000),
  level: z.object({ cefr: z.enum(cefrLevels), trend: z.enum(["up", "same", "down"]).nullable(), next: z.enum(cefrLevels).nullable(), needs: z.array(line).max(3) }).optional(),
  about: z.array(line).max(MAX_FACTS),
  last: z.array(z.object({ daysAgo: z.number().int().min(0).max(10_000), topic: line, followUp: line,
    goal: z.object({ topic: z.enum(topicIds), status: z.enum(goalStatuses) }).optional() })).max(KEEP_CALLS),
});
export type Learner = z.infer<typeof learnerSchema>;

/** Whole calendar days between two moments, in the learner's own time zone. */
const daysBetween = (a: number, b: number) => Math.max(0, Math.round((new Date(b).setHours(0, 0, 0, 0) - new Date(a).setHours(0, 0, 0, 0)) / DAY));

export function learnerFrom(m: Memory, p: Progress | null, needs: string[] = [], now = Date.now()): Learner {
  return {
    calls: m.calls,
    ...(p ? { level: { cefr: p.level, trend: p.trend, next: p.next, needs: needs.slice(0, 3).map((x) => x.slice(0, 300)) } } : {}),
    about: m.about,
    last: m.last.map((c) => ({ daysAgo: daysBetween(c.at, now), topic: c.topicAr, followUp: c.followUpAr, ...(c.goal ? { goal: c.goal } : {}) })),
  };
}

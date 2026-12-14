import type { Saved } from "./history";
import type { NewItem } from "./report-schema";
import { cleanExpression, expressionKey, MAX_TARGETS, MAX_TRIES, OWN_TO_RETIRE } from "./expressions";

/**
 * The learner's notebook: phrases met in calls (their own upgrades and Nour's new words),
 * reviewed with spaced repetition and practised in later calls until they own them.
 */
export type CardKind = "upgrade" | NewItem["kind"];
export interface Card {
  key: string; text: string; kind: CardKind;
  /** New items: what it means. Upgrades: what it adds. Arabic. */
  meaningAr: string;
  /** Upgrades only: the learner's basic sentence. */
  said?: string;
  /** The better sentence (upgrades) or Nour's sentence from the call. */
  example: string;
  cefr?: string;
  /** The learner saved it from one of Nour's lines. */
  saved?: boolean;
  at: number;
  /** Spaced-repetition box: 0 = never reviewed, higher = longer wait. */
  box: number; due: number; reviews: number; lapses: number;
  /** Calls it was a target in, and calls the learner used it unprompted. */
  tried: number; owned: number;
  hidden?: boolean;
}
export interface Notebook { cards: Card[]; calls: string[] }
export type Stage = "new" | "reviewing" | "owned";

const KEY = "english-mentor:notebook";
const DAY = 86_400_000;
/** Days to wait after a correct answer, by the box it moves to. */
export const INTERVALS = [0, 1, 3, 7, 14, 30];
/** Cards in one review session, so it stays a two-minute habit. */
export const REVIEW_MAX = 10;
const MAX_CARDS = 300;

export const emptyNotebook = (): Notebook => ({ cards: [], calls: [] });
export function loadNotebook(): Notebook {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && Array.isArray(v.cards) && Array.isArray(v.calls) ? v : emptyNotebook();
  } catch { return emptyNotebook(); }
}
export function saveNotebook(nb: Notebook) { try { localStorage.setItem(KEY, JSON.stringify(nb)); } catch { /* storage full or blocked */ } }
export function clearNotebook() { try { localStorage.removeItem(KEY); } catch { /* blocked */ } }

const dayStart = (at: number) => new Date(at).setHours(0, 0, 0, 0);

/** Adds cards from calls not seen yet, and counts target results. Calls stay processed once, even after history is trimmed. */
export function syncNotebook(nb: Notebook, history: Saved[]): Notebook {
  const done = new Set(nb.calls);
  const fresh = history.filter((h) => !h.demo && !done.has(h.id)).sort((a, b) => a.at - b.at);
  if (!fresh.length) return nb;
  const cards = new Map(nb.cards.map((c) => [c.key, { ...c }]));
  const add = (c: CardInput) => { const card = newCard(c); if (card && !cards.has(card.key)) cards.set(card.key, card); };
  for (const h of fresh) {
    for (const x of h.report.targets ?? []) {
      const c = cards.get(expressionKey(x.expression));
      if (!c) continue;
      c.tried++;
      if (x.status === "owned") c.owned++;
    }
    for (const u of h.report.upgrades ?? []) add({ text: u.expression, kind: "upgrade", meaningAr: u.whyAr, said: u.said, example: u.upgraded, cefr: u.cefr, at: h.at });
    for (const n of h.report.newForYou ?? []) add(fromNewItem(n, h.at));
  }
  return {
    cards: [...cards.values()].sort((a, b) => b.at - a.at).slice(0, MAX_CARDS),
    calls: [...nb.calls, ...fresh.map((h) => h.id)].slice(-100),
  };
}

type CardInput = Omit<Card, "key" | "box" | "due" | "reviews" | "lapses" | "tried" | "owned">;
function newCard(c: CardInput): Card | null {
  const text = cleanExpression(c.text), key = expressionKey(text);
  return key ? { ...c, text, key, box: 0, due: c.at, reviews: 0, lapses: 0, tried: 0, owned: 0 } : null;
}
const fromNewItem = (n: NewItem, at: number): CardInput =>
  ({ text: n.text, kind: n.kind, meaningAr: n.meaningAr, example: n.example, cefr: n.cefr, saved: n.saved || undefined, at });

/** Adds one item saved later from a report. If the phrase is already there, it is marked saved and shown again. */
export function addItem(nb: Notebook, item: NewItem, at = Date.now()): Notebook {
  const card = newCard(fromNewItem(item, at));
  if (!card) return nb;
  const old = nb.cards.find((c) => c.key === card.key);
  if (old) return { ...nb, cards: nb.cards.map((c) => c === old ? { ...c, saved: true, hidden: false } : c) };
  return { ...nb, cards: [card, ...nb.cards].slice(0, MAX_CARDS) };
}

export const stageOf = (c: Card): Stage => c.owned >= OWN_TO_RETIRE ? "owned" : c.reviews === 0 && c.tried === 0 ? "new" : "reviewing";
const studying = (c: Card) => !c.hidden && stageOf(c) !== "owned";

/** Cards to review now: the most overdue first, at most one session's worth. */
export const dueCards = (nb: Notebook, now = Date.now()) =>
  nb.cards.filter((c) => studying(c) && c.due <= now).sort((a, b) => a.due - b.due || a.at - b.at).slice(0, REVIEW_MAX);

/** When the next card becomes due, if none is due now. */
export function nextDue(nb: Notebook, now = Date.now()): number | null {
  const later = nb.cards.filter((c) => studying(c) && c.due > now).map((c) => c.due);
  return later.length ? Math.min(...later) : null;
}

/** Records one answer. Known: wait longer next time. Forgotten: back to tomorrow. */
export function review(nb: Notebook, key: string, knew: boolean, now = Date.now()): Notebook {
  return { ...nb, cards: nb.cards.map((c) => {
    if (c.key !== key) return c;
    const box = knew ? Math.min(c.box + 1, INTERVALS.length - 1) : 1;
    return { ...c, box, due: dayStart(now) + INTERVALS[box] * DAY, reviews: c.reviews + 1, lapses: c.lapses + (knew ? 0 : 1) };
  }) };
}

export const setHidden = (nb: Notebook, key: string, hidden: boolean): Notebook =>
  ({ ...nb, cards: nb.cards.map((c) => c.key === key ? { ...c, hidden } : c) });

/** Phrases Nour brings up next call: ones already in practice, then the weakest, then the newest. */
export function pickTargets(nb: Notebook): string[] {
  return nb.cards
    .filter((c) => studying(c) && !(c.owned === 0 && c.tried >= MAX_TRIES))
    .sort((a, b) => Number(b.tried > 0) - Number(a.tried > 0) || b.lapses - a.lapses || a.box - b.box || b.at - a.at)
    .slice(0, MAX_TARGETS)
    .map((c) => c.text);
}

export function countStages(nb: Notebook): Record<Stage, number> {
  const n = { new: 0, reviewing: 0, owned: 0 };
  for (const c of nb.cards) if (!c.hidden) n[stageOf(c)]++;
  return n;
}

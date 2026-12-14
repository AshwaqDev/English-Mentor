"use client";
import { useEffect, useState } from "react";
import type { Lang, Ui } from "@/content/ui";
import { countStages, nextDue, stageOf, type Card, type Notebook, type Stage } from "@/lib/notebook";
import { Ar, Marked, NUM, Play, ShowAll } from "./ReportView";
import { diffWords } from "@/lib/diff";

const SHOW_CARDS = 12;
const stageTone: Record<Stage, string> = { new: "bg-paper text-soft", reviewing: "bg-sun/30", owned: "bg-sea/15 text-sea" };

const day = (at: number, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "ar" ? "ar-u-ca-gregory-nu-latn" : "en", { weekday: "long", day: "numeric", month: "short" }).format(at);

/** The notebook tab: where phrases stand, today's review, what Nour brings up next, and every phrase. */
export function NotebookView({ nb, due, targets, t, lang, onReview, onHide }: {
  nb: Notebook; due: number; targets: string[]; t: Ui; lang: Lang; onReview: () => void; onHide: (key: string, hidden: boolean) => void;
}) {
  const [all, setAll] = useState(false);
  const n = countStages(nb);
  const shown = nb.cards.filter((c) => !c.hidden);
  const hidden = nb.cards.filter((c) => c.hidden);
  const next = nextDue(nb);
  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-card p-4">
        <ol className="grid grid-cols-3 gap-2 text-center">
          {(["new", "reviewing", "owned"] as const).map((s, i) => (
            <li key={s} className="relative rounded-xl bg-paper py-2">
              {i > 0 && <span aria-hidden className="absolute -start-2 top-1/2 -translate-y-1/2 text-xs text-soft">{lang === "ar" ? "←" : "→"}</span>}
              <b className={`block text-2xl tabular-nums ${s === "owned" ? "text-sea" : ""}`}>{n[s]}</b>
              <span className="text-xs text-soft">{t[`nb_${s}`]}</span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-soft">{t.nb_stagesNote}</p>
        {due > 0
          ? <button onClick={onReview} className="mt-4 min-h-14 w-full rounded-xl bg-sun font-bold">📒 {t.reviewNow} ({due})</button>
          : <p className="mt-4 rounded-xl bg-paper px-3 py-2 text-sm">{t.noReview}{next && <> {t.nextReview}: <b>{day(next, lang)}</b></>}</p>}
      </section>

      {targets.length > 0 && <section className="rounded-2xl border-2 border-dashed border-sea/40 p-4">
        <h2 className="font-bold">📅 {t.nextTitle}</h2>
        <p className="mt-1 text-sm text-soft">{t.exprNote}</p>
        <ul dir="ltr" className="mt-2 flex flex-wrap gap-2">
          {targets.map((x) => <li key={x} lang="en" className="rounded-xl bg-sea/10 px-3 py-1 font-medium text-sea">{x}</li>)}
        </ul>
      </section>}

      <section>
        <h2 className="mb-2 font-bold">{t.nbAll}</h2>
        <div className="divide-y divide-line rounded-2xl bg-card">
          {(all ? shown : shown.slice(0, SHOW_CARDS)).map((c) => <CardRow key={c.key} c={c} t={t} onHide={() => onHide(c.key, true)} />)}
        </div>
        {shown.length > SHOW_CARDS && <ShowAll open={all} n={shown.length} t={t} onClick={() => setAll(!all)} />}
      </section>

      {hidden.length > 0 && <details className="group rounded-2xl bg-card px-4">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-sm font-medium text-soft">
          {t.hiddenList} ({hidden.length})<span aria-hidden className="transition group-open:rotate-180">▾</span>
        </summary>
        <ul className="pb-3">
          {hidden.map((c) => (
            <li key={c.key} className="flex min-h-11 items-center justify-between gap-2">
              <bdi dir="ltr" lang="en">{c.text}</bdi>
              <button onClick={() => onHide(c.key, false)} className="min-h-11 px-2 text-sm font-medium text-sea">{t.restore}</button>
            </li>
          ))}
        </ul>
      </details>}
    </div>
  );
}

function CardRow({ c, t, onHide }: { c: Card; t: Ui; onHide: () => void }) {
  const s = stageOf(c);
  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4">
        <span className="min-w-0">
          <bdi dir="ltr" lang="en" className="block truncate font-bold">{c.text}</bdi>
          <span className="block text-xs text-soft">{c.saved && "⭐ "}{t[`k_${c.kind}`]}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${stageTone[s]}`}>{t[`nb_${s}`]}</span>
          <span aria-hidden className="text-soft transition group-open:rotate-180">▾</span>
        </span>
      </summary>
      <div className="space-y-2 px-4 pb-4">
        {c.fixes?.length ? <FixList c={c} /> : c.meaningAr && <Ar text={c.meaningAr} />}
        {c.said && <p dir="ltr" lang="en" className="text-soft line-through decoration-1">{c.said}</p>}
        <div className="flex items-center justify-between gap-3">
          <p dir="ltr" lang="en" className="font-medium">{c.example}</p>
          <Play text={c.example} label={t.play} />
        </div>
        {s !== "owned" && <button onClick={onHide} className="min-h-11 text-sm text-soft underline">✕ {t.iKnow}</button>}
      </div>
    </details>
  );
}

/** Each change in a corrected sentence, numbered, with why. */
function FixList({ c }: { c: Card }) {
  return (
    <ol className="space-y-1 text-start">
      {c.fixes!.map((f, i) => (
        <li key={i} className="flex gap-2">
          <span aria-hidden className="font-bold text-sea">{NUM[i]}</span>
          <span className="min-w-0 flex-1">
            <span dir="ltr" lang="en" className="block">{f.from && <span className="text-rose line-through">{f.from}</span>}{f.from && f.to && " → "}{f.to && <b className="text-sea">{f.to}</b>}</span>
            <Ar text={f.whyAr} className="text-sm" />
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Hides the phrase in its sentence, so the sentence becomes the cue. Empty if the phrase isn't there word for word. */
function blank(sentence: string, phrase: string) {
  const re = new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
  return re.test(sentence) ? sentence.replace(re, "_____") : "";
}

/**
 * Active recall: see the meaning (or your plain sentence), say the English out loud, then reveal.
 * Forgotten cards come back once at the end of the session.
 */
export function ReviewView({ cards, nextAt, t, lang, onAnswer, onClose }: {
  cards: Card[]; nextAt: number | null; t: Ui; lang: Lang; onAnswer: (key: string, knew: boolean) => void; onClose: () => void;
}) {
  const [queue, setQueue] = useState(cards);
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(false);
  const [knew, setKnew] = useState(0);
  useEffect(() => { window.scrollTo(0, 0); return () => window.speechSynthesis?.cancel(); }, []);
  const total = cards.length;
  const c = queue[i];
  const answer = (ok: boolean) => {
    const first = i < total;
    if (first) { onAnswer(c.key, ok); if (ok) setKnew(knew + 1); }
    if (!ok && first) setQueue([...queue, c]);
    setOpen(false); setI(i + 1);
    window.speechSynthesis?.cancel();
  };
  const back = <button onClick={onClose} className="min-h-11 font-medium text-sea"><span aria-hidden>{lang === "ar" ? "→" : "←"}</span> {t.back}</button>;

  if (!c) return (
    <main className="my-auto space-y-4 text-center" aria-live="polite">
      <p className="text-5xl" aria-hidden>📒</p>
      <h1 className="text-2xl font-bold">{t.reviewDone}</h1>
      <p className="text-lg">{t.reviewScore} <b className="tabular-nums">{knew}/{total}</b></p>
      {nextAt && <p className="text-sm text-soft">{t.nextReview}: <b>{day(nextAt, lang)}</b></p>}
      <button onClick={onClose} className="min-h-14 w-full rounded-xl bg-sun font-bold">{t.back}</button>
    </main>
  );

  const cue = c.kind === "upgrade" || c.kind === "fix" ? "" : blank(c.example, c.text);
  // Mistakes alternate between the learner's own sentence and a new one with the same mistake,
  // so they learn the rule rather than one sentence.
  const fix = c.kind === "fix" ? (c.practice && c.reviews % 2 === 1
    ? { own: false, wrong: c.practice.wrong, right: c.practice.right }
    : { own: true, wrong: c.said ?? "", right: c.example }) : null;
  return (
    <main className="flex flex-1 flex-col gap-5 pb-6">
      <div>
        {back}
        <div className="mt-1 flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold">{t.reviewTitle}</h1>
          <span className="text-sm text-soft tabular-nums">{Math.min(i + 1, total)}/{total}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(i, total)}>
          <div className="h-full rounded-full bg-sea transition-all" style={{ width: `${(Math.min(i, total) / total) * 100}%` }} />
        </div>
      </div>

      <section className="flex min-h-72 flex-col justify-center rounded-3xl bg-card p-6 text-center" aria-live="polite">
        <span className="mx-auto rounded-full bg-paper px-3 py-0.5 text-xs font-medium text-soft">{c.saved && "⭐ "}{t[`k_${c.kind}`]}</span>
        {fix ? (<>
          <p className="mt-4 text-sm text-soft">{fix.own ? t.fixYours : t.fixNew}</p>
          <p dir="ltr" lang="en" className="mt-2 text-xl">“{fix.wrong}”</p>
          <p className="mt-3 text-sm text-soft">{t.canYouFix}</p>
        </>) : c.kind === "upgrade" ? (<>
          <p className="mt-4 text-sm text-soft">{t.sayBetter}</p>
          <p dir="ltr" lang="en" className="mt-2 text-xl">“{c.said}”</p>
          {c.meaningAr && <Ar text={c.meaningAr} className="mt-2 text-sm text-soft" />}
        </>) : (<>
          <Ar text={c.meaningAr} className="mt-4 text-xl font-bold leading-relaxed" />
          {cue && <p dir="ltr" lang="en" className="mt-3 text-lg text-soft">{cue}</p>}
          <p className="mt-3 text-sm text-soft">{t.sayIt}</p>
        </>)}

        {open && fix && <div className="mt-6 space-y-3 border-t border-line pt-5 text-start">
          <div className="flex items-center justify-between gap-3">
            <p dir="ltr" lang="en" className="text-xl font-medium"><span aria-hidden className="me-1 text-sea">✓</span><Marked pieces={diffWords(fix.wrong, fix.right).natural} cls="rounded bg-sea/15 px-0.5 text-sea" /></p>
            <Play text={fix.right} label={t.play} />
          </div>
          {fix.own && c.fixes?.length ? <FixList c={c} /> : <Ar text={c.meaningAr} className="rounded-xl bg-paper px-3 py-2" />}
        </div>}
        {open && !fix && <div className="mt-6 space-y-3 border-t border-line pt-5">
          <div className="flex items-center justify-center gap-3">
            <bdi dir="ltr" lang="en" className="text-2xl font-bold text-sea">{c.text}</bdi>
            <Play text={c.text} label={t.play} />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-paper px-3 py-2 text-start">
            <p dir="ltr" lang="en">{c.example}</p>
            <Play text={c.example} label={t.play} />
          </div>
        </div>}
      </section>

      <div className="mt-auto">
        {open ? (
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => answer(false)} className="min-h-14 rounded-xl border-2 border-rose/40 font-bold text-rose">😕 {t.forgot}</button>
            <button onClick={() => answer(true)} className="min-h-14 rounded-xl bg-sea font-bold text-white">✅ {t.knew}</button>
          </div>
        ) : <button onClick={() => setOpen(true)} className="min-h-14 w-full rounded-xl bg-ink font-bold text-white">{t.reveal}</button>}
      </div>
    </main>
  );
}

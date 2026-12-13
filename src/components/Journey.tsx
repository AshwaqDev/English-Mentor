"use client";
import { useEffect, useState } from "react";
import type { Lang, Ui } from "@/content/ui";
import type { Expressions } from "@/lib/expressions";
import type { Saved } from "@/lib/history";
import type { Progress } from "@/lib/progress";
import { topics } from "@/content/topics";
import { diffWords } from "@/lib/diff";
import type { Mistake } from "@/lib/mistakes";
import { Ar, Marked, Play, Quiz } from "./ReportView";
import { ExpressionsCard, ProgressCard } from "./Speaking";
import PlanView from "./Plan";
import type { ComponentProps } from "react";

export type Tab = "plan" | "progress" | "mistakes" | "expr" | "calls";
type PlanProps = Omit<ComponentProps<typeof PlanView>, "mistakes" | "next" | "t" | "lang">;
// Remembers the open tab when the learner opens a past report and comes back.
let lastTab: Tab | null = null;

/** One page for everything the learner has built up: progress, expressions and past calls. */
export default function Journey({ history, progress, expressions, mistakes, plan, start, t, lang, onOpen, onClear, onBack }: {
  history: Saved[]; progress: Progress | null; expressions: Expressions; mistakes: Mistake[]; plan: PlanProps; start?: Tab; t: Ui; lang: Lang;
  onOpen: (h: Saved) => void; onClear: () => void; onBack: () => void;
}) {
  const [tab, setTabState] = useState<Tab>(start ?? lastTab ?? (plan.status.unlocked ? "plan" : progress ? "progress" : "calls"));
  const setTab = (x: Tab) => { lastTab = x; setTabState(x); };
  useEffect(() => { if (start) lastTab = start; }, [start]);
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const hasExpr = expressions.active.length > 0 || expressions.mastered.length > 0;
  const tabs: [Tab, string, number | null][] = [
    ["plan", t.tab_plan, null],
    ["progress", t.tab_progress, null],
    ["mistakes", t.tab_mistakes, mistakes.filter((m) => !m.improved).length],
    ["expr", t.tab_expr, expressions.active.length + expressions.mastered.length],
    ["calls", t.tab_calls, history.length],
  ];
  return (
    <main className="space-y-5 pb-6">
      <div>
        <button onClick={onBack} className="min-h-11 font-medium text-sea"><span aria-hidden>{lang === "ar" ? "→" : "←"}</span> {t.back}</button>
        <h1 className="mt-1 text-2xl font-bold">{t.journey}</h1>
      </div>

      <div role="tablist" className="sticky top-0 z-10 grid grid-cols-5 gap-1 rounded-2xl bg-line/60 p-1 backdrop-blur">
        {tabs.map(([id, label, n]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`flex min-h-12 flex-wrap items-center justify-center gap-x-1 rounded-xl px-0.5 text-[13px] font-medium leading-tight ${tab === id ? "bg-card" : "text-soft"}`}>
            {label}{n != null && n > 0 && <span className="rounded-full bg-paper px-1.5 text-xs tabular-nums">{n}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === "plan" && <PlanView {...plan} mistakes={mistakes} next={progress?.next ?? null} t={t} lang={lang} />}
        {tab === "progress" && (progress ? <ProgressCard p={progress} t={t} lang={lang} /> : <Empty text={t.noProgress} />)}
        {tab === "mistakes" && (mistakes.length ? (<>
          <p className="mb-3 text-sm text-soft">{t.mistakesNote}</p>
          <div className="space-y-3">{mistakes.map((m) => <MistakeCard key={m.topic} m={m} t={t} lang={lang} />)}</div>
        </>) : <Empty text={t.noMistakesYet} />)}
        {tab === "expr" && (hasExpr ? <ExpressionsCard x={expressions} t={t} /> : <Empty text={t.noExpr} />)}
        {tab === "calls" && (history.length ? (<>
          <ul className="divide-y divide-line rounded-2xl bg-card px-4">
            {history.map((h) => (
              <li key={h.id}><button onClick={() => onOpen(h)} className="flex min-h-14 w-full items-center justify-between gap-4 text-start">
                <span>
                  <span className="block font-medium">{h.title[lang]}</span>
                  <span className="block text-sm text-soft">{date(h.at, lang)}{h.level && ` · ${t[h.level]}`}</span>
                </span>
                <span className="flex items-center gap-2">
                  {h.report.speaking && h.report.speaking.cefr && !h.demo && <span dir="ltr" className="rounded-md bg-paper px-2 text-sm font-medium">{h.report.speaking.cefr}</span>}
                  <span aria-hidden className="text-soft">{lang === "ar" ? "‹" : "›"}</span>
                </span>
              </button></li>
            ))}
          </ul>
          <div className="mt-3 flex gap-4 text-sm">
            {confirmClear ? (<>
              <button onClick={() => { onClear(); setConfirmClear(false); }} className="min-h-11 font-medium text-rose">{t.clearSure}</button>
              <button onClick={() => setConfirmClear(false)} className="min-h-11 text-soft">{t.cancel}</button>
            </>) : <button onClick={() => setConfirmClear(true)} className="min-h-11 text-soft underline">{t.clear}</button>}
          </div>
        </>) : <Empty text={t.noCalls} />)}
      </div>
    </main>
  );
}

function MistakeCard({ m, t, lang }: { m: Mistake; t: Ui; lang: Lang }) {
  const c = m.latest, name = topics[m.topic];
  return (
    <details className="group overflow-hidden rounded-2xl bg-card">
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 p-4">
        <span className="min-w-0">
          {lang === "ar" ? <Ar as="span" text={name.ar} className="block font-bold" /> : <span className="block font-bold">{name.en}</span>}
          <span dir="ltr" lang="en" className="block text-sm text-soft">{lang === "ar" ? name.en : c.rule}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {m.improved
            ? <span className="rounded-full bg-sea/15 px-2.5 py-0.5 text-sm font-medium text-sea">✅ {t.improved}</span>
            : <span className="rounded-full bg-rose/15 px-2.5 py-0.5 text-sm font-bold text-rose tabular-nums" title={t.timesSeen}>×{m.count}</span>}
          <span aria-hidden className="text-soft transition group-open:rotate-180">▾</span>
        </span>
      </summary>
      <div className="space-y-4 border-t border-line p-4">
        <p className="text-xs text-soft">{t.lastSeen}: {date(m.lastAt, lang)}</p>
        <div className="rounded-xl bg-paper px-3 py-2">
          {c.pattern && <p dir="ltr" lang="en" className="text-start font-medium">{c.pattern}</p>}
          <Ar text={c.tipAr} />
        </div>
        {c.causeAr && <div><p className="text-xs font-medium text-soft">{t.whyArabic}</p><Ar text={c.causeAr} className="mt-1" /></div>}
        <div>
          <p className="text-xs font-medium text-soft">{t.yourSentences}</p>
          <ul className="mt-2 space-y-3">
            {m.examples.slice(0, 5).map((x, i) => {
              const d = diffWords(x.said, x.natural);
              return (
                <li key={i} className="border-s-2 border-line ps-3">
                  <p dir="ltr" lang="en" className="text-soft"><span aria-hidden className="me-1 text-rose">✗</span><Marked pieces={d.said} cls="text-rose line-through decoration-2" /></p>
                  <div className="flex items-center justify-between gap-2">
                    <p dir="ltr" lang="en" className="font-medium"><span aria-hidden className="me-1 text-sea">✓</span><Marked pieces={d.natural} cls="rounded bg-sea/15 px-0.5 text-sea" /></p>
                    <Play text={x.natural} label={t.play} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        {c.quiz?.question && <Quiz q={c.quiz} t={t} />}
      </div>
    </details>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-2xl border-2 border-dashed border-line p-6 text-center text-soft">{text}</p>;
}

const date = (at: number, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "ar" ? "ar-u-ca-gregory-nu-latn" : "en", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(at);

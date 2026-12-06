"use client";
import { useEffect, useState } from "react";
import type { Lang, Ui } from "@/content/ui";
import type { Expressions } from "@/lib/expressions";
import type { Saved } from "@/lib/history";
import type { Progress } from "@/lib/progress";
import { ExpressionsCard, ProgressCard } from "./Speaking";

type Tab = "progress" | "expr" | "calls";
// Remembers the open tab when the learner opens a past report and comes back.
let lastTab: Tab | null = null;

/** One page for everything the learner has built up: progress, expressions and past calls. */
export default function Journey({ history, progress, expressions, t, lang, onOpen, onClear, onBack }: {
  history: Saved[]; progress: Progress | null; expressions: Expressions; t: Ui; lang: Lang;
  onOpen: (h: Saved) => void; onClear: () => void; onBack: () => void;
}) {
  const [tab, setTabState] = useState<Tab>(lastTab ?? (progress ? "progress" : "calls"));
  const setTab = (x: Tab) => { lastTab = x; setTabState(x); };
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const hasExpr = expressions.active.length > 0 || expressions.mastered.length > 0;
  const tabs: [Tab, string, number | null][] = [
    ["progress", t.tab_progress, null],
    ["expr", t.tab_expr, expressions.active.length + expressions.mastered.length],
    ["calls", t.tab_calls, history.length],
  ];
  return (
    <main className="space-y-5 pb-6">
      <div>
        <button onClick={onBack} className="min-h-11 font-medium text-sea"><span aria-hidden>{lang === "ar" ? "→" : "←"}</span> {t.back}</button>
        <h1 className="mt-1 text-2xl font-bold">{t.journey}</h1>
      </div>

      <div role="tablist" className="sticky top-0 z-10 grid grid-cols-3 gap-1 rounded-2xl bg-line/60 p-1 backdrop-blur">
        {tabs.map(([id, label, n]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`flex min-h-12 items-center justify-center gap-1.5 rounded-xl px-1 text-sm font-medium ${tab === id ? "bg-card" : "text-soft"}`}>
            {label}{n != null && n > 0 && <span className="rounded-full bg-paper px-1.5 text-xs tabular-nums">{n}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === "progress" && (progress ? <ProgressCard p={progress} t={t} lang={lang} /> : <Empty text={t.noProgress} />)}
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

function Empty({ text }: { text: string }) {
  return <p className="rounded-2xl border-2 border-dashed border-line p-6 text-center text-soft">{text}</p>;
}

const date = (at: number, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "ar" ? "ar-u-ca-gregory-nu-latn" : "en", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(at);

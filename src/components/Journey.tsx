"use client";
import { useEffect, useState, type ComponentProps } from "react";
import type { Lang, Ui } from "@/content/ui";
import { topics } from "@/content/topics";
import type { planStatus, StoredPlan } from "@/lib/plan";
import type { Progress } from "@/lib/progress";
import type { NowFocus, Week } from "@/lib/summary";
import type { Memory } from "@/lib/memory";
import MemoryCard from "./Memory";
import Archive, { BeforeAfter, resetArchive } from "./Archive";
import { Ar, Fold } from "./ReportView";
import { LevelBar, LevelChart, ReviewRow, SpeakingCard, TrendChip } from "./Speaking";

export type PlanState = "idle" | "busy" | "error";
type ArchiveProps = Omit<ComponentProps<typeof Archive>, "t" | "lang" | "onBack">;
// Remembers the archive when the learner opens a past report from it and comes back.
let inArchive = false;
export const resetJourney = () => { inArchive = false; resetArchive(); };

/**
 * Progress in one short page that never grows: where you are, what changed this week, and the one
 * thing to do now. Everything else waits in the archive.
 */
export default function Journey({ progress, week, focus, due, plan, archive, memory, onMemory, t, lang, onReview, onPractice, onBack }: {
  progress: Progress | null; week: Week; focus: NowFocus | null; due: number; archive: ArchiveProps; memory: Memory; onMemory: (m: Memory) => void; t: Ui; lang: Lang;
  plan: { stored: StoredPlan | null; status: ReturnType<typeof planStatus>; state: PlanState; onRefresh: () => void };
  onReview: () => void; onPractice: (f: NowFocus) => void; onBack: () => void;
}) {
  const [showArchive, setShowArchive] = useState(inArchive);
  const go = (v: boolean) => { inArchive = v; if (!v) resetArchive(); setShowArchive(v); window.scrollTo(0, 0); };
  useEffect(() => { window.scrollTo(0, 0); }, []);
  if (showArchive) return <Archive {...archive} t={t} lang={lang} onBack={() => go(false)} />;

  const win = week.solved[0], note = plan.stored?.plan.noteAr, needs = plan.stored?.plan.nextLevelAr ?? [];
  const name = (topic: keyof typeof topics) => topics[topic][lang];
  return (
    <main className="space-y-5 pb-6">
      <div>
        <button onClick={onBack} className="min-h-11 font-medium text-sea"><span aria-hidden>{lang === "ar" ? "→" : "←"}</span> {t.back}</button>
        <h1 className="mt-1 text-2xl font-bold">{t.journey}</h1>
      </div>

      {!progress ? <p className="rounded-2xl border-2 border-dashed border-line p-6 text-center text-soft">{t.noProgress}</p> : (
        <section className="rounded-3xl bg-card px-5 pt-5" aria-label={t.levelNow}>
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-baseline gap-2"><span className="text-soft">{t.levelNow}</span><b dir="ltr" className="text-4xl text-sea">{progress.level}</b></p>
            {progress.trend && <TrendChip trend={progress.trend} t={t} />}
          </div>
          <LevelBar p={progress} />
          {note && <Ar text={note} className="mt-4 leading-relaxed" />}
          <div className="mt-3 border-t border-line">
            <Fold title={t.levelDetail}>
              <div className="space-y-5">
                {needs.length > 0 && <div>
                  <p className="font-bold">🚀 {progress.next ? <>{t.planNext} <bdi dir="ltr">{progress.next}</bdi></> : t.planTop}</p>
                  <ul className="mt-2 space-y-2">{needs.map((x, i) => <li key={i} className="flex gap-2"><span aria-hidden className="text-sea">•</span><Ar text={x} /></li>)}</ul>
                </div>}
                {progress.timeline.length > 1 && <LevelChart p={progress} t={t} lang={lang} />}
                <SpeakingCard s={progress.latest} t={t} title={t.lastCall} note={progress.calls > 1 ? t.fromCalls : t.estimate} change={progress.change} bare />
              </div>
            </Fold>
          </div>
        </section>
      )}

      {focus && <section className="rounded-3xl bg-sun/25 p-5">
        <p className="text-sm font-medium">🎯 {t.focusNow}</p>
        {lang === "ar" ? <Ar text={focus.titleAr} className="mt-1 text-xl font-bold" /> : <p className="mt-1 text-xl font-bold">{focus.titleEn}</p>}
        {focus.seen > 0 && <p className="mt-1 text-sm">{t.seenIn.replace("{n}", String(focus.seen)).replace("{of}", String(focus.of))}</p>}
        {focus.example && <div className="mt-3 rounded-2xl bg-card p-3"><BeforeAfter {...focus.example} t={t} /></div>}
        {focus.tipAr && <Ar text={focus.tipAr} className="mt-3" />}
        <button onClick={() => onPractice(focus)} className="mt-4 min-h-14 w-full rounded-xl bg-sun font-bold">▶️ {t.planPractice}</button>
        {focus.next && <p className="mt-3 text-center text-sm text-soft">{t.thenNext} <bdi>{name(focus.next)}</bdi></p>}
      </section>}

      {due > 0 && <div className="overflow-hidden rounded-2xl bg-card"><ReviewRow n={due} t={t} lang={lang} onClick={onReview} /></div>}

      {progress && <section className="rounded-3xl bg-card p-5">
        <h2 className="font-bold">📅 {t.week}</h2>
        <p className="mt-1 text-sm text-soft">{t.weekCalls.replace("{n}", String(week.calls))}{week.callsBefore > 0 && ` · ${t.weekBefore.replace("{n}", String(week.callsBefore))}`}</p>
        {win && <div className="mt-3">
          <p className="font-medium">✅ {t.weekSolved} <bdi>{week.solved.slice(0, 3).map((m) => name(m.topic)).join(lang === "ar" ? "، " : ", ")}</bdi></p>
          <p className="mt-1 text-sm text-soft">{t.usedToSay}</p>
          <p dir="ltr" lang="en" className="text-soft">“{win.latest.said}”</p>
        </div>}
        {week.owned.length > 0 && <p className="mt-3 font-medium">🏆 {t.weekOwned} <bdi dir="ltr" lang="en">{week.owned.slice(0, 3).join(", ")}</bdi></p>}
        {!win && !week.owned.length && plan.status.unlocked && <p className="mt-3">{t.weekNoWin}</p>}
      </section>}

      <p className="text-center text-sm text-soft" aria-live="polite">
        {plan.state === "busy" ? t.planWriting : plan.state === "error"
          ? <>{t.planErr} <button onClick={plan.onRefresh} className="min-h-11 px-2 font-medium text-sea underline">{t.retry}</button></>
          : !plan.status.unlocked ? t.planLeft.replace("{n}", String(plan.status.untilUnlock)) : null}
      </p>
      {memory.calls > 0 && <MemoryCard memory={memory} t={t} onChange={onMemory} />}
      <button onClick={() => go(true)} className="flex min-h-14 w-full items-center justify-between rounded-2xl border border-line px-4 text-start">
        <span>🗂️ <span className="font-medium">{t.archive}</span> <span className="text-sm text-soft">{t.archiveNote}</span></span><span aria-hidden className="text-soft">{lang === "ar" ? "‹" : "›"}</span>
      </button>
    </main>
  );
}

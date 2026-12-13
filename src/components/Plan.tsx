"use client";
import type { Lang, Ui } from "@/content/ui";
import { topics } from "@/content/topics";
import { diffWords } from "@/lib/diff";
import type { Mistake } from "@/lib/mistakes";
import type { PlanFocus, StoredPlan, planStatus } from "@/lib/plan";
import { Ar, Fold, Marked, Play } from "./ReportView";

export type PlanState = "idle" | "busy" | "error";

/** Nour's study plan: a short note, up to three focus areas with a practice call each, and what the next level needs. */
export default function PlanView({ stored, status, state, mistakes, next, t, lang, onRefresh, onPractice }: {
  stored: StoredPlan | null; status: ReturnType<typeof planStatus>; state: PlanState; mistakes: Mistake[]; next: string | null;
  t: Ui; lang: Lang; onRefresh: () => void; onPractice: (f: PlanFocus) => void;
}) {
  if (!status.unlocked) return (
    <div className="rounded-2xl border-2 border-dashed border-line p-6 text-center">
      <p className="text-3xl" aria-hidden>🔒</p>
      <p className="mt-2 font-bold">{t.planLocked}</p>
      <p className="mt-1 text-soft">{t.planLeft.replace("{n}", String(status.untilUnlock))}</p>
    </div>
  );
  if (!stored) return state === "error" ? <Retry t={t} onRefresh={onRefresh} /> : <Writing t={t} />;
  const { plan } = stored;
  const done = (f: PlanFocus) => f.topic !== "other" && mistakes.find((m) => m.topic === f.topic)?.improved;
  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-sun/25 p-5">
        <p className="text-sm font-medium">💬 {t.planNote}</p>
        <Ar text={plan.noteAr} className="mt-2 text-lg leading-relaxed" />
      </section>

      <h2 className="pt-2 text-lg font-bold">🎯 {t.planFocus}</h2>
      {plan.focus.map((f, i) => {
        const d = f.example.said && f.example.natural ? diffWords(f.example.said, f.example.natural) : null;
        return (
          <article key={i} className="overflow-hidden rounded-2xl bg-card">
            <div className="flex items-start justify-between gap-3 p-4">
              <div className="flex gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-bold text-white">{i + 1}</span>
                <div>
                  <Ar text={f.titleAr} className="font-bold" />
                  {f.topic !== "other" && <p dir="ltr" lang="en" className="text-start text-sm text-soft">{topics[f.topic].en}</p>}
                </div>
              </div>
              {done(f) && <span className="shrink-0 rounded-full bg-sea/15 px-2.5 py-0.5 text-sm font-medium text-sea">✅ {t.improved}</span>}
            </div>
            <div className="space-y-3 px-4 pb-4">
              <div className="rounded-xl bg-paper p-3">
                <p className="text-xs font-medium text-soft">📝 {t.planTask}</p>
                <Ar text={f.taskAr} className="mt-1 font-medium" />
              </div>
              <button onClick={() => onPractice(f)} className="min-h-12 w-full rounded-xl bg-sun font-bold">▶️ {t.planPractice}</button>
            </div>
            <div className="border-t border-line px-4">
              <Fold title={t.planLesson}>
                <div className="space-y-3">
                  <Ar text={f.whyAr} className="text-soft" />
                  {d && <div className="rounded-xl bg-paper px-3 py-2">
                    <p dir="ltr" lang="en" className="text-soft"><span aria-hidden className="me-1 text-rose">✗</span><Marked pieces={d.said} cls="text-rose line-through decoration-2" /></p>
                    <div className="flex items-center justify-between gap-2">
                      <p dir="ltr" lang="en" className="font-medium"><span aria-hidden className="me-1 text-sea">✓</span><Marked pieces={d.natural} cls="rounded bg-sea/15 px-0.5 text-sea" /></p>
                      <Play text={f.example.natural} label={t.play} />
                    </div>
                  </div>}
                  <Ar text={f.lessonAr} />
                  {f.examples.map((x, k) => <p key={k} dir="ltr" lang="en" className="text-start">• {x}</p>)}
                </div>
              </Fold>
            </div>
          </article>
        );
      })}

      {plan.nextLevelAr.length > 0 && <section className="rounded-2xl bg-card p-5">
        <h2 className="font-bold">🚀 {next ? <>{t.planNext} <bdi dir="ltr">{next}</bdi></> : t.planTop}</h2>
        <ul className="mt-2 space-y-2">{plan.nextLevelAr.map((x, i) => <li key={i} className="flex gap-2"><span aria-hidden className="text-sea">•</span><Ar text={x} /></li>)}</ul>
      </section>}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-soft">
        <span>{t.planUpdated} {new Intl.DateTimeFormat(lang === "ar" ? "ar-u-ca-gregory-nu-latn" : "en", { day: "numeric", month: "short" }).format(stored.at)}
          {" · "}{state === "busy" ? t.planWriting : t.planNextUpdate.replace("{n}", String(status.untilUpdate))}</span>
        {state !== "busy" && <button onClick={onRefresh} className="min-h-11 font-medium text-sea underline">{t.planRefresh}</button>}
      </div>
      {state === "error" && <p role="alert" className="text-rose">{t.planErr}</p>}
    </div>
  );
}

function Writing({ t }: { t: Ui }) {
  return (
    <div className="rounded-2xl bg-card p-6 text-center" aria-live="polite">
      <div className="orb mx-auto mb-4 size-14 rounded-full bg-sun" data-status="thinking" />
      <p className="font-medium">{t.planWriting}</p>
    </div>
  );
}

function Retry({ t, onRefresh }: { t: Ui; onRefresh: () => void }) {
  return (
    <div className="rounded-2xl bg-card p-6 text-center">
      <p role="alert">{t.planErr}</p>
      <button onClick={onRefresh} className="mt-4 min-h-12 rounded-xl bg-ink px-6 font-medium text-white">{t.retry}</button>
    </div>
  );
}

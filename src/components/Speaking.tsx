"use client";
import type { Lang, Ui } from "@/content/ui";
import type { Progress } from "@/lib/progress";
import { skills, type Speaking } from "@/lib/report-schema";

/** CEFR level plus four skill bars. `change` adds arrows against the previous call. */
export function SpeakingCard({ s, t, title, note, change }: { s: Speaking; t: Ui; title: string; note: string; change?: Progress["change"] }) {
  return (
    <section className="rounded-2xl bg-card p-5" aria-label={title}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-bold">{title}</h2>
          <p className="mt-1 text-sm text-soft">{note}</p>
        </div>
        <div className="shrink-0 text-center">
          <p dir="ltr" className="text-3xl font-bold text-sea">{s.cefr}</p>
          <p className="text-xs text-soft">{t[`cefr_${s.cefr}`]}</p>
        </div>
      </div>
      <dl className="mt-4 space-y-3">
        {skills.map((k) => {
          const v = s[k], d = change?.[k];
          return (
            <div key={k}>
              <div className="flex justify-between text-sm">
                <dt>{t[`skill_${k}`]}</dt>
                <dd className="flex items-center gap-3 tabular-nums">
                  {d != null && d !== 0 && <span dir="ltr" className={`rounded-md px-1.5 text-xs font-bold ${d > 0 ? "bg-sea/15 text-sea" : "bg-rose/15 text-rose"}`}>{d > 0 ? `+${d}` : d}</span>}
                  {v > 0 ? <span dir="ltr">{v}/10</span> : <span className="text-soft">{t.notRated}</span>}
                </dd>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-paper" aria-hidden>
                <div className="h-full rounded-full bg-sea" style={{ width: `${v * 10}%` }} />
              </div>
            </div>
          );
        })}
      </dl>
      {s.noteAr && <p dir="rtl" className="mt-4 border-t border-line pt-3">{s.noteAr}</p>}
    </section>
  );
}

export function ProgressCard({ p, t, lang }: { p: Progress; t: Ui; lang: Lang }) {
  return (
    <div className="space-y-3">
      <SpeakingCard s={p.latest} t={t} title={t.progress} note={`${p.calls > 1 ? t.fromCalls : t.estimate}`} change={p.change} />
      {p.timeline.length > 1 && (
        <div className="rounded-2xl bg-card p-4">
          <p className="text-sm font-medium">{t.levelPath}</p>
          <ol dir="ltr" className="mt-2 flex flex-wrap items-center gap-1 text-sm">
            {p.timeline.map((x, i) => (
              <li key={x.at} className="flex items-center gap-1">
                {i > 0 && <span className="text-soft" aria-hidden>→</span>}
                <span className="rounded-md bg-paper px-2 py-0.5 font-medium" title={new Date(x.at).toLocaleDateString(lang)}>{x.cefr}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

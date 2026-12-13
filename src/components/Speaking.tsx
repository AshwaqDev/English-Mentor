"use client";
import type { Lang, Ui } from "@/content/ui";
import type { Expression, Expressions } from "@/lib/expressions";
import type { Progress, Trend, Verdict } from "@/lib/progress";
import { skills, type Speaking } from "@/lib/report-schema";

/** CEFR level plus skill bars. `change` adds arrows against the previous call. */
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
      <LevelSummary p={p} t={t} />
      {p.timeline.length > 1 && <LevelChart p={p} t={t} lang={lang} />}
      <SpeakingCard s={p.latest} t={t} title={t.lastCall} note={p.calls > 1 ? t.fromCalls : t.estimate} change={p.change} />
    </div>
  );
}

const trendStyle = { up: ["▲", "bg-sea/15 text-sea"], same: ["●", "bg-paper text-soft"], down: ["▼", "bg-rose/15 text-rose"] } as const;

export function TrendChip({ trend, t }: { trend: Trend; t: Ui }) {
  const [icon, cls] = trendStyle[trend];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-bold ${cls}`}><span aria-hidden>{icon}</span>{t[`trend_${trend}`]}</span>;
}

/** Level over recent calls, its trend, and how close the next level is. Shown on the home page and in Progress. */
export function LevelSummary({ p, t, compact = false }: { p: Progress; t: Ui; compact?: boolean }) {
  const pct = Math.round(p.toNext * 100);
  return (
    <div className={compact ? "" : "rounded-2xl bg-card p-5"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-baseline gap-2">
          <span className="text-sm text-soft">{t.levelNow}</span>
          <b dir="ltr" className="text-2xl text-sea">{p.level}</b>
          <span className="text-sm text-soft">{t[`cefr_${p.level}`]}</span>
        </p>
        {p.trend && <TrendChip trend={p.trend} t={t} />}
      </div>
      <div className="mt-3">
        <div className="flex justify-between text-xs text-soft">
          <span dir="ltr">{p.level}</span>
          <span>{p.next ? <>{pct}% {t.toward} <b dir="ltr" className="text-ink">{p.next}</b></> : t.topLevel}</span>
        </div>
        <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-paper" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={p.next ? `${t.toward} ${p.next}` : t.topLevel}>
          <div className="h-full rounded-full bg-sun" style={{ width: `${Math.max(4, pct)}%` }} />
        </div>
      </div>
      <p className="mt-2 text-xs text-soft">{p.early ? t.earlyNote : t.recentNote}</p>
    </div>
  );
}

/** One line on the CEFR scale: each point is a call. Bands mark the levels. */
export function LevelChart({ p, t, lang }: { p: Progress; t: Ui; lang: Lang }) {
  const W = 320, H = 170, L = 30, R = 10, T = 10, B = 22;
  const vals = p.timeline.map((x) => x.value);
  const lo = Math.max(0, Math.floor(Math.min(...vals))), hi = Math.min(6, Math.max(lo + 1, Math.ceil(Math.max(...vals) + 0.05)));
  const x = (i: number) => L + (p.timeline.length === 1 ? 0 : (i / (p.timeline.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const bands = Array.from({ length: hi - lo }, (_, i) => lo + i);
  const fmt = (at: number) => new Intl.DateTimeFormat(lang === "ar" ? "ar-u-ca-gregory-nu-latn" : "en", { day: "numeric", month: "short" }).format(at);
  return (
    <figure dir="ltr" className="rounded-2xl bg-card p-4">
      <figcaption dir={lang === "ar" ? "rtl" : "ltr"}>
        <p className="font-bold">{t.levelPath}</p>
        <p className="text-sm text-soft">{t.chartNote}</p>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img" aria-label={`${t.levelPath}: ${p.timeline.map((d) => d.cefr).join(", ")}`}>
        {bands.map((b, i) => (
          <g key={b}>
            <rect x={L} y={y(b + 1)} width={W - L - R} height={y(b) - y(b + 1)} className={i % 2 ? "fill-paper/60" : "fill-paper"} />
            <text x={L - 6} y={(y(b) + y(b + 1)) / 2} textAnchor="end" dominantBaseline="middle" className="fill-soft text-[11px] font-medium">{["A1", "A2", "B1", "B2", "C1", "C2"][b]}</text>
          </g>
        ))}
        <polyline points={p.timeline.map((d, i) => `${x(i)},${y(d.value)}`).join(" ")} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="stroke-sea" />
        {p.timeline.map((d, i) => (
          <g key={d.at}>
            <circle cx={x(i)} cy={y(d.value)} r={12} className="fill-transparent"><title>{`${fmt(d.at)} · ${d.cefr}`}</title></circle>
            <circle cx={x(i)} cy={y(d.value)} r={i === p.timeline.length - 1 ? 5 : 4} strokeWidth={2} className="pointer-events-none fill-sea stroke-card" />
          </g>
        ))}
        <text x={L} y={H - 6} className="fill-soft text-[10px]">{fmt(p.timeline[0].at)}</text>
        <text x={W - R} y={H - 6} textAnchor="end" className="fill-soft text-[10px]">{fmt(p.timeline.at(-1)!.at)}</text>
      </svg>
      <ol dir="ltr" className="mt-2 flex flex-wrap items-center gap-1 text-xs text-soft" aria-label={t.levelPath}>
        {/* Only level changes: A1 → A2, not A1 → A2 → A2 → A2. */}
        {p.timeline.filter((d, i, a) => i === 0 || d.cefr !== a[i - 1].cefr).map((d, i) => <li key={d.at}>{i > 0 && <span aria-hidden>→ </span>}<span className="rounded bg-paper px-1.5 py-0.5 font-medium text-ink" title={fmt(d.at)}>{d.cefr}</span></li>)}
      </ol>
    </figure>
  );
}

/** Top of a report: did this call go better or worse than the ones before it? */
export function VerdictCard({ v, t, focus }: { v: Verdict; t: Ui; focus?: string }) {
  const moved = skills.filter((k) => v.change[k]);
  const tone = v.trend === "up" ? "bg-sea/10" : v.trend === "down" ? "bg-rose/10" : "bg-card";
  return (
    <section className={`rounded-2xl p-4 ${tone}`} aria-label={t.verdict}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">{t[`v_${v.trend}`]}</p>
        <TrendChip trend={v.trend} t={t} />
      </div>
      <p className="mt-1 text-sm text-soft">{t.vsRecent}</p>
      {moved.length > 0 && <ul className="mt-2 flex flex-wrap gap-2 text-sm">
        {moved.map((k) => { const d = v.change[k]!; return (
          <li key={k} className="rounded-full bg-card px-3 py-0.5">{t[`skill_${k}`]} <b dir="ltr" className={d > 0 ? "text-sea" : "text-rose"}>{d > 0 ? `+${d}` : d}</b></li>
        ); })}
      </ul>}
      <p className="mt-2 text-sm">{t[`v_${v.trend}Note`]}{focus && v.trend !== "up" && <> <b>{focus}</b></>}</p>
    </section>
  );
}

const stateOf = (e: Expression) => e.owned > 0 ? "x_once" : e.tried > 0 ? "x_practising" : "x_new";

/** Expressions Nour will bring up in the next call, and the ones already mastered. */
export function ExpressionsCard({ x, t }: { x: Expressions; t: Ui }) {
  return (
    <div className="rounded-2xl bg-card p-5">
      <h2 className="font-bold">{t.expressions}</h2>
      {x.active.length > 0 && <>
        <p className="mt-1 text-sm text-soft">{t.exprNote}</p>
        <ul className="mt-3 space-y-2">
          {x.active.map((e) => (
            <li key={e.text} className="flex flex-wrap items-center justify-between gap-2">
              <bdi dir="ltr" lang="en" className="font-medium">{e.text}</bdi>
              <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${e.owned > 0 ? "bg-sea/15 text-sea" : e.tried > 0 ? "bg-sun/30" : "bg-paper text-soft"}`}>{t[stateOf(e)]}</span>
            </li>
          ))}
        </ul>
      </>}
      {x.mastered.length > 0 && <div className="mt-4 border-t border-line pt-3">
        <p className="text-sm font-medium">{t.mastered}</p>
        <ul dir="ltr" className="mt-2 flex flex-wrap gap-2">
          {x.mastered.map((e) => <li key={e.text} lang="en" className="rounded-lg bg-sea/15 px-2 py-0.5 text-sm text-sea">{e.text} ✓</li>)}
        </ul>
      </div>}
    </div>
  );
}

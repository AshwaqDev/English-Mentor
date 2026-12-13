"use client";
import { useEffect, useState } from "react";
import type { Lang, Ui } from "@/content/ui";
import { diffWords, type Piece } from "@/lib/diff";
import type { Saved } from "@/lib/history";
import type { StoredReport, TargetResult, Upgrade } from "@/lib/report-schema";
import type { Verdict } from "@/lib/progress";
import { SpeakingCard, VerdictCard } from "./Speaking";

export default function ReportView({ saved, t, lang, lost, next, verdict, focus, onClose, onBack }: { saved: Saved; t: Ui; lang: Lang; lost: boolean; next: string[]; verdict: Verdict | null; focus?: string; onClose: () => void; onBack?: () => void }) {
  const r = saved.report;
  useEffect(() => { window.scrollTo(0, 0); return () => window.speechSynthesis?.cancel(); }, []);
  const used = r.targets?.filter((x) => x.status !== "not_used").length ?? 0;
  return (
    <main className="space-y-8 pb-6">
      <div>
        {onBack && <button onClick={onBack} className="mb-1 min-h-11 font-medium text-sea"><span aria-hidden>{lang === "ar" ? "→" : "←"}</span> {t.back}</button>}
        <p className="text-sm text-soft">{saved.title[lang]}{saved.level && ` · ${t[saved.level]}`}</p>
        <h1 className="text-2xl font-bold">{t.report}</h1>
        {saved.demo && <p className="mt-2 rounded-lg bg-sun/30 px-3 py-2 text-sm">{t.demoReport}</p>}
        {lost && <p className="mt-2 text-rose">{t.lostNote}</p>}
      </div>

      <section className="rounded-3xl bg-sun/25 p-5" aria-label={t.takeaway}>
        {r.takeawayAr ? (<>
          <p className="text-sm font-medium">💡 {t.takeaway}</p>
          <Ar text={r.takeawayAr} className="mt-2 text-xl font-bold leading-relaxed" />
          <Ar text={r.summaryAr} className="mt-3 text-soft" />
        </>) : <Ar text={r.summaryAr} className="text-lg" />}
        <ul className="mt-4 flex flex-wrap gap-2 text-sm">
          {r.speaking && <Stat>{t.levelChip} <b dir="ltr">{r.speaking.cefr}</b></Stat>}
          <Stat>✏️ <b>{r.corrections.length}</b> {t.n_corrections}</Stat>
          {r.upgrades && <Stat>✨ <b>{r.upgrades.length}</b> {t.n_upgrades}</Stat>}
          {!!r.targets?.length && <Stat>🎯 <b dir="ltr">{used}/{r.targets.length}</b> {t.n_targets}</Stat>}
        </ul>
      </section>

      {verdict && <VerdictCard v={verdict} t={t} focus={focus} />}

      {r.strengthsAr.length > 0 && <section>
        <h2 className="text-lg font-bold">{t.strengths}</h2>
        <ul className="mt-2 space-y-2">
          {r.strengthsAr.map((s, i) => <li key={i} className="flex gap-2 rounded-2xl bg-sea/10 px-4 py-3"><span aria-hidden className="text-sea">✓</span><Ar text={s} /></li>)}
        </ul>
      </section>}

      {!!r.targets?.length && <section>
        <h2 className="text-lg font-bold">🎯 {t.targets}</h2>
        <ul className="mt-3 space-y-2">{r.targets.map((x, i) => <Target key={i} x={x} t={t} />)}</ul>
      </section>}

      <section>
        <Heading icon="✏️" title={t.corrections} n={r.corrections.length} />
        {!r.corrections.length && <p className="mt-2 rounded-2xl bg-sea/10 px-4 py-3">{t.noMistakes}</p>}
        <div className="mt-3 space-y-4">
          {r.corrections.map((c, i) => <Correction key={i} c={c} t={t} />)}
        </div>
      </section>

      {!!r.upgrades?.length && <section>
        <Heading icon="✨" title={t.upgrades} n={r.upgrades.length} />
        <p className="text-sm text-soft">{t.upgradesNote}</p>
        <div className="mt-3 space-y-3">{r.upgrades.map((u, i) => <UpgradeCard key={i} u={u} t={t} />)}</div>
      </section>}

      {next.length > 0 && !saved.demo && <section className="rounded-3xl border-2 border-dashed border-sea/40 p-5">
        <h2 className="text-lg font-bold">📅 {t.nextTitle}</h2>
        <p className="mt-1 text-sm text-soft">{t.nextNote}</p>
        <ul dir="ltr" className="mt-3 flex flex-wrap gap-2">
          {next.map((x) => <li key={x} lang="en" className="rounded-xl bg-sea/10 px-3 py-1 font-medium text-sea">{x}</li>)}
        </ul>
      </section>}

      {r.speaking && <SpeakingCard s={r.speaking} t={t} title={t.speakingLevel} note={t.estimate} />}

      {!!r.pronunciation?.length && <section>
        <Heading icon="🔊" title={t.pron} n={r.pronunciation.length} />
        <p className="text-sm text-soft">{t.pronNote}</p>
        {r.pronunciation.map((p, i) => (
          <div key={i} className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-card p-4">
            <div><p dir="ltr" lang="en" className="font-bold">{p.word}</p><Ar text={p.hintAr} /></div><Play text={p.word} label={t.play} />
          </div>
        ))}
      </section>}

      <details>
        <summary className="min-h-11 cursor-pointer font-medium">{t.transcript}</summary>
        {saved.turns.map((x, i) => <p key={i} className="mt-2"><span className="text-xs text-soft">{x.role === "user" ? t.you : t.mentor}</span><span dir="auto" className="block">{x.text}</span></p>)}
      </details>
      <button onClick={onClose} className="min-h-14 w-full rounded-xl bg-sun font-bold">{t.again}</button>
    </main>
  );
}

// English words inside Arabic text are isolated, so their order and punctuation stay correct.
const LATIN = /([A-Za-z][A-Za-z0-9'’ .,?!/_-]*[A-Za-z0-9'’]|[A-Za-z])/;
export function Ar({ text, className, as: Tag = "p" }: { text: string; className?: string; as?: "p" | "span" }) {
  return <Tag dir="rtl" className={className}>{text.split(LATIN).map((x, i) => i % 2 ? <bdi key={i} dir="ltr" lang="en">{x}</bdi> : x)}</Tag>;
}

function Stat({ children }: { children: React.ReactNode }) {
  return <li className="rounded-full bg-card px-3 py-1">{children}</li>;
}

function Heading({ icon, title, n }: { icon: string; title: string; n: number }) {
  return <h2 className="flex items-center gap-2 text-lg font-bold"><span aria-hidden>{icon}</span>{title}
    {n > 0 && <span className="rounded-full bg-ink px-2 text-sm text-white tabular-nums">{n}</span>}</h2>;
}

function Correction({ c, t }: { c: StoredReport["corrections"][number]; t: Ui }) {
  const d = diffWords(c.said, c.natural);
  const more = c.mistakeAr || c.causeAr || c.rule || c.pattern || c.examples?.length;
  return (
    <article className="overflow-hidden rounded-2xl bg-card">
      <div className="p-4">
        <p dir="ltr" lang="en" className="flex gap-2 text-soft"><span aria-label={t.said} className="text-rose">✗</span><span><Marked pieces={d.said} cls="text-rose line-through decoration-2" /></span></p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <p dir="ltr" lang="en" className="flex gap-2 text-lg font-medium"><span aria-label={t.natural} className="text-sea">✓</span><span><Marked pieces={d.natural} cls="rounded bg-sea/15 px-0.5 text-sea" /></span></p>
          <Play text={c.natural} label={t.play} />
        </div>
        <div className="mt-3 rounded-xl bg-paper px-3 py-2">
          {c.rule && <p dir="ltr" lang="en" className="text-start font-bold">{c.rule}</p>}
          <Ar text={c.tipAr} />
        </div>
      </div>
      {c.quiz?.question && <div className="px-4 pb-4"><Quiz q={c.quiz} t={t} /></div>}
      {more && <details className="group border-t border-line">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 text-sm font-medium text-sea">
          {t.learnMore}<span aria-hidden className="transition group-open:rotate-180">▾</span>
        </summary>
        <div className="space-y-3 px-4 pb-4">
          {c.mistakeAr && <Block title={t.whatWrong}><Ar text={c.mistakeAr} /></Block>}
          {c.causeAr && <Block title={t.whyArabic}><Ar text={c.causeAr} /></Block>}
          {c.pattern && <Block title={c.kind === "phrasing" ? t.kind_phrasing : t.theRule}><p dir="ltr" lang="en" className="rounded-lg bg-paper px-3 py-2 text-sm">{c.pattern}</p></Block>}
          {!!c.examples?.length && <Block title={t.examples}>
            {c.examples.map((x, k) => <p key={k} dir="ltr" lang="en">{x}</p>)}
          </Block>}
        </div>
      </details>}
    </article>
  );
}

function UpgradeCard({ u, t }: { u: Upgrade; t: Ui }) {
  const d = diffWords(u.said, u.upgraded);
  return (
    <article className="rounded-2xl bg-card p-4">
      <p dir="ltr" lang="en" className="text-soft">{u.said}</p>
      <div className="mt-1 flex items-center justify-between gap-3">
        <p dir="ltr" lang="en" className="text-lg font-medium"><span aria-hidden className="me-1">→</span><Marked pieces={d.natural} cls="rounded bg-sun/40 px-0.5" /></p>
        <Play text={u.upgraded} label={t.play} />
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <bdi dir="ltr" lang="en" className="rounded-lg bg-sun/30 px-2 py-0.5 font-bold">{u.expression}</bdi>
        <span dir="ltr" className="rounded-md bg-paper px-1.5 text-xs font-medium">{u.cefr}</span>
        {u.whyAr && <Ar as="span" text={u.whyAr} className="text-soft" />}
      </p>
    </article>
  );
}

function Target({ x, t }: { x: TargetResult; t: Ui }) {
  const [icon, tone] = x.status === "owned" ? ["🏆", "bg-sea/15 text-sea"] : x.status === "prompted" ? ["👍", "bg-sun/30"] : ["⏳", "bg-paper text-soft"];
  return (
    <li className="rounded-2xl bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <bdi dir="ltr" lang="en" className="font-bold">{x.expression}</bdi>
        <span className={`rounded-full px-3 py-0.5 text-sm font-medium ${tone}`}>{icon} {t[`t_${x.status}`]}</span>
      </div>
      {x.evidence && <p dir="ltr" lang="en" className="mt-1 text-sm text-soft">“{x.evidence}”</p>}
    </li>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><p className="text-xs font-medium text-soft">{title}</p><div className="mt-1">{children}</div></div>;
}

export function Quiz({ q, t }: { q: { question: string; answer: string }; t: Ui }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl bg-sun/20 p-3">
      <p className="text-xs font-medium">🧠 {t.quiz}</p>
      <p dir="ltr" lang="en" className="mt-1 text-lg">{q.question}</p>
      {open
        ? <p className="mt-2">{t.answer}: <bdi dir="ltr" lang="en" className="font-bold text-sea">{q.answer}</bdi></p>
        : <button onClick={() => setOpen(true)} className="mt-2 min-h-11 rounded-lg bg-card px-4 text-sm font-medium">{t.showAnswer}</button>}
    </div>
  );
}

export function Marked({ pieces, cls }: { pieces: Piece[]; cls: string }) {
  return <>{pieces.map((p, i) => <span key={i}>{i > 0 && " "}{p.changed ? <mark className={`bg-transparent ${cls}`}>{p.text}</mark> : p.text}</span>)}</>;
}

export function Play({ text, label }: { text: string; label: string }) {
  return <button aria-label={`${label}: ${text}`} className="min-h-11 shrink-0 rounded-lg border border-line px-3 text-sm font-medium text-sea" onClick={() => {
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = 0.9;
    speechSynthesis.speak(u);
  }}>{label}</button>;
}

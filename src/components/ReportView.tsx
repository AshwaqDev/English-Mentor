"use client";
import { useEffect, useState } from "react";
import type { Lang, Ui } from "@/content/ui";
import { diffWords, type Piece } from "@/lib/diff";
import type { Saved } from "@/lib/history";
import type { StoredReport, TargetResult, Upgrade } from "@/lib/report-schema";
import { SpeakingCard } from "./Speaking";

export default function ReportView({ saved, t, lang, lost, onClose }: { saved: Saved; t: Ui; lang: Lang; lost: boolean; onClose: () => void }) {
  const r = saved.report;
  useEffect(() => { window.scrollTo(0, 0); return () => window.speechSynthesis?.cancel(); }, []);
  return (
    <main className="space-y-8 pb-6">
      <div>
        <p className="text-sm text-soft">{saved.title[lang]}{saved.level && ` · ${t[saved.level]}`}</p>
        <h1 className="text-2xl font-bold">{t.report}</h1>
        {saved.demo && <p className="mt-2 rounded-lg bg-sun/30 px-3 py-2 text-sm">{t.demoReport}</p>}
        {lost && <p className="mt-2 text-rose">{t.lostNote}</p>}
        <p dir="rtl" className="mt-3 text-lg">{r.summaryAr}</p>
      </div>

      {r.speaking && <SpeakingCard s={r.speaking} t={t} title={t.speakingLevel} note={t.estimate} />}

      {r.strengthsAr.length > 0 && <section>
        <h2 className="font-bold">{t.strengths}</h2>
        {r.strengthsAr.map((s, i) => <p key={i} dir="rtl" className="mt-1">{s}</p>)}
      </section>}

      {!!r.targets?.length && <section>
        <h2 className="font-bold">{t.targets}</h2>
        <ul className="mt-3 space-y-2">{r.targets.map((x, i) => <Target key={i} x={x} t={t} />)}</ul>
      </section>}

      <section>
        <h2 className="font-bold">{t.corrections}</h2>
        {!r.corrections.length && <p className="mt-1">{t.noMistakes}</p>}
        <div className="mt-3 space-y-4">
          {r.corrections.map((c, i) => <Correction key={i} c={c} t={t} />)}
        </div>
      </section>

      {!!r.upgrades?.length && <section>
        <h2 className="font-bold">{t.upgrades}</h2>
        <p className="text-sm text-soft">{t.upgradesNote}</p>
        <div className="mt-3 space-y-4">{r.upgrades.map((u, i) => <UpgradeCard key={i} u={u} t={t} />)}</div>
      </section>}

      {r.pronunciation.length > 0 && <section>
        <h2 className="font-bold">{t.pron}</h2>
        <p className="text-sm text-soft">{t.pronNote}</p>
        {r.pronunciation.map((p, i) => (
          <div key={i} className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-card p-4">
            <div><p dir="ltr" lang="en" className="font-bold">{p.word}</p><p dir="rtl">{p.hintAr}</p></div><Play text={p.word} label={t.play} />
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

function Correction({ c, t }: { c: StoredReport["corrections"][number]; t: Ui }) {
  const d = diffWords(c.said, c.natural);
  return (
    <article className="rounded-2xl bg-card p-4">
      <p className="text-xs text-soft">{t.said}</p>
      <p dir="auto" className="text-soft"><Marked pieces={d.said} cls="text-rose line-through decoration-2" /></p>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-sea">{t.natural}</p>
          <p dir="ltr" lang="en" className="text-lg font-medium"><Marked pieces={d.natural} cls="rounded bg-sea/15 px-0.5 text-sea" /></p>
        </div>
        <Play text={c.natural} label={t.play} />
      </div>

      <div className="mt-4 space-y-3 border-t border-line pt-3">
        {c.mistakeAr && <Block title={t.whatWrong}><p dir="rtl">{c.mistakeAr}</p></Block>}
        {c.causeAr && <Block title={t.whyArabic}><p dir="rtl">{c.causeAr}</p></Block>}
        <Block title={c.kind === "phrasing" ? t.kind_phrasing : t.theRule}>
          {c.rule && <p dir="ltr" lang="en" className="font-bold">{c.rule}</p>}
          {c.pattern && <p dir="ltr" lang="en" className="mt-1 rounded-lg bg-paper px-3 py-2 text-sm">{c.pattern}</p>}
          <p dir="rtl" className="mt-2">{c.tipAr}</p>
        </Block>
        {!!c.examples?.length && <Block title={t.examples}>
          {c.examples.map((x, k) => <p key={k} dir="ltr" lang="en">{x}</p>)}
        </Block>}
        {c.quiz?.question && <Quiz q={c.quiz} t={t} />}
      </div>
    </article>
  );
}

function UpgradeCard({ u, t }: { u: Upgrade; t: Ui }) {
  const d = diffWords(u.said, u.upgraded);
  return (
    <article className="rounded-2xl bg-card p-4">
      <p className="text-xs text-soft">{t.said}</p>
      <p dir="ltr" lang="en" className="text-soft">{u.said}</p>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-sea">{t.upgraded}</p>
          <p dir="ltr" lang="en" className="text-lg font-medium"><Marked pieces={d.natural} cls="rounded bg-sea/15 px-0.5 text-sea" /></p>
        </div>
        <Play text={u.upgraded} label={t.play} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <span className="text-xs text-soft">{t.expression}</span>
        <bdi dir="ltr" lang="en" className="rounded-lg bg-sun/30 px-2 py-0.5 font-bold">{u.expression}</bdi>
        <span dir="ltr" className="rounded-md bg-paper px-1.5 text-xs font-medium">{u.cefr}</span>
      </div>
      {u.whyAr && <p dir="rtl" className="mt-2">{u.whyAr}</p>}
    </article>
  );
}

function Target({ x, t }: { x: TargetResult; t: Ui }) {
  const tone = x.status === "owned" ? "bg-sea/15 text-sea" : x.status === "prompted" ? "bg-sun/30" : "bg-paper text-soft";
  return (
    <li className="rounded-2xl bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <bdi dir="ltr" lang="en" className="font-bold">{x.expression}</bdi>
        <span className={`rounded-md px-2 py-0.5 text-sm font-medium ${tone}`}>{t[`t_${x.status}`]}</span>
      </div>
      {x.evidence && <p dir="ltr" lang="en" className="mt-1 text-sm text-soft">“{x.evidence}”</p>}
    </li>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><p className="text-xs font-medium text-soft">{title}</p><div className="mt-1">{children}</div></div>;
}

function Quiz({ q, t }: { q: { question: string; answer: string }; t: Ui }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl bg-sun/20 p-3">
      <p className="text-xs font-medium">{t.quiz}</p>
      <p dir="ltr" lang="en" className="mt-1 text-lg">{q.question}</p>
      {open
        ? <p className="mt-2">{t.answer}: <bdi dir="ltr" lang="en" className="font-bold text-sea">{q.answer}</bdi></p>
        : <button onClick={() => setOpen(true)} className="mt-2 min-h-11 rounded-lg bg-card px-4 text-sm font-medium">{t.showAnswer}</button>}
    </div>
  );
}

function Marked({ pieces, cls }: { pieces: Piece[]; cls: string }) {
  return <>{pieces.map((p, i) => <span key={i}>{i > 0 && " "}{p.changed ? <mark className={`bg-transparent ${cls}`}>{p.text}</mark> : p.text}</span>)}</>;
}

function Play({ text, label }: { text: string; label: string }) {
  return <button aria-label={`${label}: ${text}`} className="min-h-11 shrink-0 rounded-lg border border-line px-3 text-sm font-medium text-sea" onClick={() => {
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = 0.9;
    speechSynthesis.speak(u);
  }}>{label}</button>;
}

"use client";
import { useEffect } from "react";
import type { Lang, Ui } from "@/content/ui";
import type { Saved } from "@/lib/history";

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

      {r.strengthsAr.length > 0 && <section>
        <h2 className="font-bold">{t.strengths}</h2>
        {r.strengthsAr.map((s, i) => <p key={i} dir="rtl" className="mt-1">{s}</p>)}
      </section>}

      <section>
        <h2 className="font-bold">{t.corrections}</h2>
        {!r.corrections.length && <p className="mt-1">{t.noMistakes}</p>}
        <div className="mt-3 space-y-3">
          {r.corrections.map((c, i) => (
            <article key={i} className="rounded-2xl bg-card p-4">
              <p className="text-xs text-soft">{t.said}</p>
              <p dir="auto" className="text-soft">{c.said}</p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div className="min-w-0 flex-1"><p className="text-xs text-sea">{t.natural}</p><p dir="ltr" lang="en" className="text-lg font-medium">{c.natural}</p></div>
                <Play text={c.natural} label={t.play} />
              </div>
              <div className="mt-3 border-t border-line pt-3">
                {/* Reports saved before grammar rules existed have only tipAr. */}
                {c.rule && <p className="font-bold">{t[`kind_${c.kind}`]}: <bdi dir="ltr" lang="en">{c.rule}</bdi></p>}
                {c.pattern && <p dir="ltr" lang="en" className="mt-2 rounded-lg bg-paper px-3 py-2 text-sm">{c.pattern}</p>}
                <p dir="rtl" className="mt-2">{c.tipAr}</p>
                {c.examples?.length > 0 && <div className="mt-3">
                  <p className="text-xs text-soft">{t.examples}</p>
                  {c.examples.map((x, k) => <p key={k} dir="ltr" lang="en" className="mt-1">{x}</p>)}
                </div>}
              </div>
            </article>
          ))}
        </div>
      </section>

      {r.pronunciation.length > 0 && <section>
        <h2 className="font-bold">{t.pron}</h2>
        <p className="text-sm text-soft">{t.pronNote}</p>
        {r.pronunciation.map((p, i) => (
          <div key={i} className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-card p-4">
            <div><p dir="ltr" lang="en" className="font-bold">{p.word}</p><p dir="rtl">{p.hintAr}</p></div><Play text={p.word} label={t.play} />
          </div>
        ))}
      </section>}

      <section className="rounded-2xl bg-ink p-5 text-white">
        <h2 className="font-bold">{t.next}</h2>
        <p dir="rtl" className="mt-2">{r.nextTipAr}</p>
        <p dir="ltr" lang="en" className="mt-3 text-lg font-medium text-sun">{r.nextPrompt}</p>
      </section>

      <details>
        <summary className="min-h-11 cursor-pointer font-medium">{t.transcript}</summary>
        {saved.turns.map((x, i) => <p key={i} className="mt-2"><span className="text-xs text-soft">{x.role === "user" ? t.you : t.mentor}</span><span dir="auto" className="block">{x.text}</span></p>)}
      </details>
      <button onClick={onClose} className="min-h-14 w-full rounded-xl bg-sun font-bold">{t.again}</button>
    </main>
  );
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

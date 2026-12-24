"use client";
import { useEffect, useState } from "react";
import type { Lang, Ui } from "@/content/ui";
import { topics } from "@/content/topics";
import { diffWords } from "@/lib/diff";
import type { Saved } from "@/lib/history";
import type { Mistake } from "@/lib/mistakes";
import type { Notebook } from "@/lib/notebook";
import { matches } from "@/lib/summary";
import { CardRow } from "./Notebook";
import { Ar, Marked, Play, Quiz, ShowAll } from "./ReportView";

const kinds = ["calls", "mistakes", "phrases"] as const;
type Kind = (typeof kinds)[number];
const icons = { calls: "💬", mistakes: "✏️", phrases: "📒" } as const;
const SHOWN = 5;
// Kept while a past report is open, so coming back lands in the same place.
let last: { query: string; kind: Kind | null } = { query: "", kind: null };
export const resetArchive = () => { last = { query: "", kind: null }; };

/** Past calls, mistakes and phrases, out of the way: nothing is listed until the learner searches or picks a kind. */
export default function Archive({ history, mistakes, nb, t, lang, onHide, onOpen, onClear, onBack }: {
  history: Saved[]; mistakes: Mistake[]; nb: Notebook; t: Ui; lang: Lang;
  onHide: (key: string, hidden: boolean) => void; onOpen: (h: Saved) => void; onClear: () => void; onBack: () => void;
}) {
  const [query, setQuery] = useState(last.query);
  const [kind, setKind] = useState<Kind | null>(last.kind);
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(() => { last = { query, kind }; }, [query, kind]);
  useEffect(() => { window.scrollTo(0, 0); }, []);

  const rows: Record<Kind, React.ReactNode[]> = {
    calls: history.filter((h) => matches(query, [h.title.ar, h.title.en, h.report.takeawayAr, date(h.at, lang), ...h.turns.map((x) => x.text)]))
      .map((h) => <CallRow key={h.id} h={h} lang={lang} onOpen={() => onOpen(h)} />),
    mistakes: mistakes.filter((m) => matches(query, [topics[m.topic].ar, topics[m.topic].en, m.latest.rule, ...m.examples.flatMap((x) => [x.said, x.natural])]))
      .map((m) => <MistakeRow key={m.topic} m={m} t={t} lang={lang} />),
    // Mistakes also have review cards; here they are shown once, under mistakes.
    phrases: nb.cards.filter((c) => c.kind !== "fix" && matches(query, [c.text, c.meaningAr, c.said, c.example])).sort((a, b) => Number(!!a.hidden) - Number(!!b.hidden))
      .map((c) => <CardRow key={c.key} c={c} t={t} onHide={() => onHide(c.key, !c.hidden)} />),
  };
  const searching = query.trim() !== "";
  const shown = kinds.filter((k) => (kind ? k === kind : searching) && rows[k].length > 0);

  return (
    <main className="space-y-5 pb-6">
      <div>
        <button onClick={onBack} className="min-h-11 font-medium text-sea"><span aria-hidden>{lang === "ar" ? "→" : "←"}</span> {t.back}</button>
        <h1 className="mt-1 text-2xl font-bold">{t.archive}</h1>
      </div>
      <input type="search" dir="auto" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} placeholder={t.searchHint} aria-label={t.searchHint}
        className="min-h-12 w-full rounded-xl border border-line bg-card px-4 text-base" />
      <div className="grid grid-cols-3 gap-2">
        {kinds.map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)}
            className={`min-h-20 rounded-2xl border-2 bg-card px-1 text-sm ${kind === k ? "border-sea font-medium" : "border-transparent"}`}>
            <span aria-hidden className="block text-xl">{icons[k]}</span>{t[`kind_${k}`]} <span className="tabular-nums text-soft">{rows[k].length}</span>
          </button>
        ))}
      </div>
      {shown.map((k) => <Results key={k + query} title={t[`kind_${k}`]} rows={rows[k]} t={t} />)}
      {(searching || kind) && !shown.length && <p role="status" className="py-6 text-center text-soft">{t.noResults}</p>}

      {history.length > 0 && <div className="flex gap-4 pt-4 text-sm">
        {confirmClear ? (<>
          <button onClick={() => { onClear(); setConfirmClear(false); }} className="min-h-11 font-medium text-rose">{t.clearSure}</button>
          <button onClick={() => setConfirmClear(false)} className="min-h-11 text-soft">{t.cancel}</button>
        </>) : <button onClick={() => setConfirmClear(true)} className="min-h-11 text-soft underline">{t.clear}</button>}
      </div>}
    </main>
  );
}

function Results({ title, rows, t }: { title: string; rows: React.ReactNode[]; t: Ui }) {
  const [all, setAll] = useState(false);
  return (
    <section>
      <h2 className="mb-2 font-bold">{title}</h2>
      <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">{all ? rows : rows.slice(0, SHOWN)}</div>
      {rows.length > SHOWN && <ShowAll open={all} n={rows.length} t={t} onClick={() => setAll(!all)} />}
    </section>
  );
}

function CallRow({ h, lang, onOpen }: { h: Saved; lang: Lang; onOpen: () => void }) {
  return (
    <button onClick={onOpen} className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-2 text-start">
      <span className="min-w-0">
        {h.report.takeawayAr ? <Ar as="span" text={h.report.takeawayAr} className="block truncate font-medium" /> : <span className="block font-medium">{h.title[lang]}</span>}
        <span className="block text-sm text-soft">{date(h.at, lang)} · {h.title[lang]}</span>
      </span>
      <span aria-hidden className="text-soft">{lang === "ar" ? "‹" : "›"}</span>
    </button>
  );
}

function MistakeRow({ m, t, lang }: { m: Mistake; t: Ui; lang: Lang }) {
  const c = m.latest, name = topics[m.topic];
  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4">
        {lang === "ar" ? <Ar as="span" text={name.ar} className="font-bold" /> : <span className="font-bold">{name.en}</span>}
        <span className="flex shrink-0 items-center gap-2">
          {m.improved && <span className="rounded-full bg-sea/15 px-2.5 py-0.5 text-sm font-medium text-sea">✅ {t.improved}</span>}
          <span aria-hidden className="text-soft transition group-open:rotate-180">▾</span>
        </span>
      </summary>
      <div className="space-y-4 px-4 pb-4">
        <div className="rounded-xl bg-paper px-3 py-2">
          {c.pattern && <p dir="ltr" lang="en" className="text-start font-medium">{c.pattern}</p>}
          <Ar text={c.tipAr} />
        </div>
        <ul className="space-y-3" aria-label={t.yourSentences}>
          {m.examples.slice(0, 3).map((x, i) => <li key={i}><BeforeAfter said={x.said} natural={x.natural} t={t} /></li>)}
        </ul>
        {c.quiz?.question && <Quiz q={c.quiz} t={t} />}
      </div>
    </details>
  );
}

/** The learner's sentence and its correction, with the changed words marked. */
export function BeforeAfter({ said, natural, t }: { said: string; natural: string; t: Ui }) {
  const d = diffWords(said, natural);
  return (
    <div>
      <p dir="ltr" lang="en" className="text-soft"><span aria-hidden className="me-1 text-rose">✗</span><Marked pieces={d.said} cls="text-rose line-through decoration-2" /></p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <p dir="ltr" lang="en" className="font-medium"><span aria-hidden className="me-1 text-sea">✓</span><Marked pieces={d.natural} cls="rounded bg-sea/15 px-0.5 text-sea" /></p>
        <Play text={natural} label={t.play} />
      </div>
    </div>
  );
}

const date = (at: number, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "ar" ? "ar-u-ca-gregory-nu-latn" : "en", { weekday: "long", day: "numeric", month: "short" }).format(at);

"use client";
import { useEffect, useState } from "react";
import type { Lang, Ui } from "@/content/ui";
import { diffWords, numberPieces, type NumberedPiece, type Piece } from "@/lib/diff";
import type { Saved } from "@/lib/history";
import type { NewItem, StoredReport, TargetResult, Upgrade } from "@/lib/report-schema";
import { expressionKey } from "@/lib/expressions";
import type { Verdict } from "@/lib/progress";
import { SpeakingCard, TrendChip } from "./Speaking";

const SHOW_CORRECTIONS = 3, SHOW_UPGRADES = 2;

export default function ReportView({ saved, t, lang, lost, next, followUp, verdict, focus, hidden, onHide, onSaveLine, onClose, onBack }: {
  saved: Saved; t: Ui; lang: Lang; lost: boolean; next: string[]; verdict: Verdict | null; focus?: string;
  /** What Nour will ask about in the next call. */
  followUp?: string;
  /** Keys of notebook phrases the learner marked as already known. */
  hidden: Set<string>; onHide: (key: string, hidden: boolean) => void;
  /** Saves one of Nour's lines from the transcript; resolves false if it failed. */
  onSaveLine: (index: number) => Promise<boolean>; onClose: () => void; onBack?: () => void;
}) {
  const r = saved.report;
  const [allFixes, setAllFixes] = useState(false);
  const [allUps, setAllUps] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); return () => window.speechSynthesis?.cancel(); }, []);
  const fixes = allFixes ? r.corrections : r.corrections.slice(0, SHOW_CORRECTIONS);
  const ups = r.upgrades ? (allUps ? r.upgrades : r.upgrades.slice(0, SHOW_UPGRADES)) : [];
  return (
    <main className="space-y-8 pb-6">
      <div>
        {onBack && <button onClick={onBack} className="mb-1 min-h-11 font-medium text-sea"><span aria-hidden>{lang === "ar" ? "→" : "←"}</span> {t.back}</button>}
        <p className="text-sm text-soft">{saved.title[lang]}{saved.level && ` · ${t[saved.level]}`}</p>
        <h1 className="text-2xl font-bold">{t.report}</h1>
        {saved.demo && <p className="mt-2 rounded-lg bg-sun/30 px-3 py-2 text-sm">{t.demoReport}</p>}
        {lost && <p className="mt-2 text-rose">{t.lostNote}</p>}
      </div>

      {/* One card answers the two questions a learner has: what to remember, and how it went. */}
      <section className="rounded-3xl bg-sun/25 p-5" aria-label={t.takeaway}>
        {r.takeawayAr ? (<>
          <p className="text-sm font-medium">💡 {t.takeaway}</p>
          <Ar text={r.takeawayAr} className="mt-2 text-xl font-bold leading-relaxed" />
        </>) : <Ar text={r.summaryAr} className="text-lg" />}
        {(r.speaking || verdict) && <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-ink/10 pt-3 text-sm">
          {r.speaking && <span className="rounded-full bg-card px-3 py-0.5">{t.levelChip} <b dir="ltr">{r.speaking.cefr}</b></span>}
          {verdict && <><TrendChip trend={verdict.trend} t={t} /><span>{t[`v_${verdict.trend}`]}</span></>}
        </div>}
        {verdict && verdict.trend !== "up" && focus && <p className="mt-2 text-sm">{t[`v_${verdict.trend}Note`]} <b>{focus}</b></p>}
        {saved.goal && r.goal && <div className="mt-3 border-t border-ink/10 pt-3 text-sm">
          <p>🎯 {t.callGoal} <b><bdi>{lang === "ar" ? saved.goal.titleAr : saved.goal.titleEn}</bdi></b> · {t[`goal_${r.goal.status}`]}</p>
          {r.goal.noteAr && <Ar text={r.goal.noteAr} className="mt-1" />}
        </div>}
        {r.strengthsAr[0] && <p className="mt-2 flex gap-1.5 text-sm"><span aria-hidden className="text-sea">✓</span><Ar as="span" text={r.strengthsAr[0]} /></p>}
      </section>

      <section>
        <Heading icon="✏️" title={t.corrections} n={r.corrections.length} note={r.corrections.length ? t.correctionsNote : undefined} />
        {!r.corrections.length && <p className="mt-2 rounded-2xl bg-sea/10 px-4 py-3">{t.noMistakes}</p>}
        <div className="mt-3 space-y-4">
          {fixes.map((c, i) => <Correction key={i} c={c} t={t} />)}
        </div>
        {r.corrections.length > SHOW_CORRECTIONS && <ShowAll open={allFixes} n={r.corrections.length} t={t} onClick={() => setAllFixes(!allFixes)} />}
      </section>

      {ups.length > 0 && <section>
        <Heading icon="✨" title={t.upgrades} n={r.upgrades!.length} note={t.upgradesNote} />
        <div className="mt-3 space-y-3">{ups.map((u, i) => <UpgradeCard key={i} u={u} t={t} />)}</div>
        {r.upgrades!.length > SHOW_UPGRADES && <ShowAll open={allUps} n={r.upgrades!.length} t={t} onClick={() => setAllUps(!allUps)} />}
      </section>}

      {!!r.newForYou?.length && <section>
        <Heading icon="🆕" title={t.newForYou} n={r.newForYou.length} note={t.newNote} />
        <div className="mt-3 space-y-3">
          {r.newForYou.map((x) => { const k = expressionKey(x.text); return <NewCard key={k} x={x} t={t} known={hidden.has(k)} onKnown={saved.demo ? undefined : (v) => onHide(k, v)} />; })}
        </div>
      </section>}

      {/* Phrase practice across calls: how this call went, then what comes next. */}
      {!!r.targets?.length && <section>
        <Heading icon="🎯" title={t.targets} n={0} note={t.targetsNote} />
        <ul className="mt-3 divide-y divide-line rounded-2xl bg-card px-4">{r.targets.map((x, i) => <Target key={i} x={x} t={t} />)}</ul>
      </section>}

      {(next.length > 0 || followUp) && !saved.demo && <section className="rounded-2xl border-2 border-dashed border-sea/40 p-4">
        <h2 className="font-bold">📅 {t.nextTitle}</h2>
        {followUp && <p className="mt-1">{t.willAsk} <bdi className="font-medium">{followUp}</bdi></p>}
        {next.length > 0 && <>
          <p className="mt-1 text-sm text-soft">{t.exprNote}</p>
          <ul dir="ltr" className="mt-2 flex flex-wrap gap-2">
            {next.map((x) => <li key={x} lang="en" className="rounded-xl bg-sea/10 px-3 py-1 font-medium text-sea">{x}</li>)}
          </ul>
        </>}
      </section>}

      <div className="divide-y divide-line rounded-2xl bg-card px-4">
        {r.speaking && <Fold title={`📊 ${t.levelDetail}`}>
          {r.takeawayAr && <Ar text={r.summaryAr} className="mb-3 text-soft" />}
          <SpeakingCard s={r.speaking} t={t} title={t.speakingLevel} change={verdict?.change} bare />
          {!!r.pronunciation?.length && <div className="mt-4">
            <p className="text-sm font-medium">🔊 {t.pron}</p>
            {r.pronunciation.map((p, i) => (
              <div key={i} className="mt-2 flex items-center justify-between gap-3">
                <div><p dir="ltr" lang="en" className="font-bold">{p.word}</p><Ar text={p.hintAr} className="text-sm" /></div><Play text={p.word} label={t.play} />
              </div>
            ))}
          </div>}
        </Fold>}
        <Fold title={`💬 ${t.transcript}`}>
          {!saved.demo && <p className="text-xs text-soft">{t.saveHintAfter}</p>}
          {saved.turns.map((x, i) => x.role === "mentor" && !saved.demo
            ? <MentorLine key={i} text={x.text} star={!!x.star} t={t} onSave={() => onSaveLine(i)} />
            : <p key={i} className="mt-2"><span className="text-xs text-soft">{x.role === "user" ? t.you : t.mentor}</span><span dir="auto" className="block">{x.text}</span></p>)}
        </Fold>
      </div>
      <button onClick={onClose} className="min-h-14 w-full rounded-xl bg-sun font-bold">{t.again}</button>
    </main>
  );
}

export function ShowAll({ open, n, t, onClick }: { open: boolean; n: number; t: Ui; onClick: () => void }) {
  return <button onClick={onClick} aria-expanded={open} className="mt-3 min-h-11 w-full rounded-xl border border-line font-medium text-sea">{open ? t.showLess : `${t.showAll} (${n})`}</button>;
}

/** A closed section: the title row is the tap target, the content opens below it. */
export function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between font-medium">
        {title}<span aria-hidden className="text-soft transition group-open:rotate-180">▾</span>
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

// English words inside Arabic text are isolated, so their order and punctuation stay correct.
const LATIN = /([A-Za-z][A-Za-z0-9'’ .,?!/_-]*[A-Za-z0-9'’]|[A-Za-z])/;
export function Ar({ text, className, as: Tag = "p" }: { text: string; className?: string; as?: "p" | "span" }) {
  return <Tag dir="rtl" className={className}>{text.split(LATIN).map((x, i) => i % 2 ? <bdi key={i} dir="ltr" lang="en">{x}</bdi> : x)}</Tag>;
}

/** Section title with a count, and one line saying what the section is for. */
function Heading({ icon, title, n, note }: { icon: string; title: string; n: number; note?: string }) {
  return <div>
    <h2 className="flex items-center gap-2 text-lg font-bold"><span aria-hidden>{icon}</span>{title}
      {n > 0 && <span className="rounded-full bg-ink px-2 text-sm text-white tabular-nums">{n}</span>}</h2>
    {note && <p className="mt-0.5 text-sm text-soft">{note}</p>}
  </div>;
}

export const NUM = ["①", "②", "③", "④", "⑤"];

/**
 * One mistake. The learner first tries to fix their own sentence (noticing it yourself sticks better),
 * then sees the correction with every change numbered and explained.
 */
function Correction({ c, t }: { c: StoredReport["corrections"][number]; t: Ui }) {
  const [shown, setShown] = useState(false);
  const d = diffWords(c.said, c.natural);
  const fixes = c.fixes?.filter((f) => f.whyAr) ?? [];
  const more = c.mistakeAr || c.causeAr || c.pattern || c.examples?.length || (fixes.length > 0 && c.tipAr);
  const said = numberPieces(d.said, fixes.map((f) => f.from)), natural = numberPieces(d.natural, fixes.map((f) => f.to));
  if (!shown) return (
    <article className="rounded-2xl bg-card p-4">
      <p dir="ltr" lang="en" className="flex gap-2 text-lg"><span aria-label={t.said} className="text-rose">✗</span><span>{c.said}</span></p>
      <button onClick={() => setShown(true)} className="mt-3 min-h-12 w-full rounded-xl bg-ink font-medium text-white">{t.showFix}</button>
    </article>
  );
  return (
    <article className="overflow-hidden rounded-2xl bg-card">
      <div className="p-4">
        <p dir="ltr" lang="en" className="flex gap-2 text-soft"><span aria-label={t.said} className="text-rose">✗</span><span><Numbered pieces={said} cls="text-rose line-through decoration-2" /></span></p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <p dir="ltr" lang="en" className="flex gap-2 text-lg font-medium"><span aria-label={t.natural} className="text-sea">✓</span><span><Numbered pieces={natural} cls="rounded bg-sea/15 px-0.5 text-sea" /></span></p>
          <Play text={c.natural} label={t.play} />
        </div>
        {fixes.length > 0 ? (
          <ol className="mt-3 space-y-2">
            {fixes.map((f, i) => (
              <li key={i} className="rounded-xl bg-paper px-3 py-2">
                <p className="flex items-start gap-2">
                  <span aria-hidden className="text-lg font-bold leading-6 text-sea">{NUM[i]}</span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span dir="ltr" lang="en">
                    {f.from && <span className="text-rose line-through decoration-2">{f.from}</span>}
                    {f.from && f.to && <span aria-hidden className="text-soft"> → </span>}
                    {f.to && <b className="text-sea">{f.to}</b>}
                  </span>
                  {i === 0 && fixes.length > 1 && <span className="rounded-full bg-sun/40 px-2 text-xs font-medium">{t.keyRule}</span>}
                  {i === 0 && c.rule && <span dir="ltr" lang="en" className="text-xs text-soft">{c.rule}</span>}
                  </span>
                </p>
                <Ar text={f.whyAr} className="mt-1" />
              </li>
            ))}
          </ol>
        ) : (
          <div className="mt-3 rounded-xl bg-paper px-3 py-2">
            {c.rule && <p dir="ltr" lang="en" className="text-start font-bold">{c.rule}</p>}
            <Ar text={c.tipAr} />
          </div>
        )}
      </div>
      {(more || c.quiz?.question) && <details className="group border-t border-line">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 text-sm font-medium text-sea">
          {t.learnMore}<span aria-hidden className="transition group-open:rotate-180">▾</span>
        </summary>
        <div className="space-y-3 px-4 pb-4">
          {fixes.length > 0 && c.tipAr && <Block title={t.theRule}>
            {c.pattern && <p dir="ltr" lang="en" className="mb-1 rounded-lg bg-paper px-3 py-2 text-sm">{c.pattern}</p>}
            <Ar text={c.tipAr} />
          </Block>}
          {c.mistakeAr && <Block title={t.whatWrong}><Ar text={c.mistakeAr} /></Block>}
          {c.causeAr && <Block title={t.whyArabic}><Ar text={c.causeAr} /></Block>}
          {c.pattern && !fixes.length && <Block title={c.kind === "phrasing" ? t.kind_phrasing : t.theRule}><p dir="ltr" lang="en" className="rounded-lg bg-paper px-3 py-2 text-sm">{c.pattern}</p></Block>}
          {!!c.examples?.length && <Block title={t.examples}>
            {c.examples.map((x, k) => <p key={k} dir="ltr" lang="en">{x}</p>)}
          </Block>}
          {c.quiz?.question && <Quiz q={c.quiz} t={t} />}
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

function NewCard({ x, t, known, onKnown }: { x: NewItem; t: Ui; known: boolean; onKnown?: (known: boolean) => void }) {
  return (
    <article className={`rounded-2xl bg-card p-4 ${known ? "opacity-60" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="flex flex-wrap items-center gap-2">
          {x.saved && <span className="rounded-full bg-sun/40 px-2 text-xs font-medium">⭐ {t.youSaved}</span>}
          <bdi dir="ltr" lang="en" className="text-lg font-bold">{x.text}</bdi>
          <span className="rounded-md bg-paper px-1.5 text-xs font-medium">{t[`k_${x.kind}`]} · <span dir="ltr">{x.cefr}</span></span>
        </p>
        <Play text={x.text} label={t.play} />
      </div>
      <Ar text={x.meaningAr} className="mt-1" />
      <p dir="ltr" lang="en" className="mt-2 border-s-2 border-line ps-3 text-soft">{x.example}</p>
      {onKnown && <div className="mt-1 flex justify-end text-sm">
        <button onClick={() => onKnown(!known)} className="min-h-11 px-1 text-soft underline">{known ? t.undo : `✕ ${t.iKnow}`}</button>
      </div>}
    </article>
  );
}

/** One of Nour's lines in the transcript, with a star to save it. */
function MentorLine({ text, star, t, onSave }: { text: string; star: boolean; t: Ui; onSave: () => Promise<boolean> }) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const save = async () => { setState("busy"); setState(await onSave().catch(() => false) ? "idle" : "error"); };
  return (
    <div className={`mt-2 flex items-start gap-2 rounded-xl ${star ? "bg-sun/25 p-2" : ""}`}>
      <p className="min-w-0 flex-1"><span className="text-xs text-soft">{t.mentor}</span><span dir="auto" className="block">{text}</span>
        {state === "error" && <span role="alert" className="block text-sm text-rose">{t.saveFailed}</span>}</p>
      {star
        ? <span role="img" aria-label={t.savedLine} className="grid size-11 shrink-0 place-items-center">⭐</span>
        : <button onClick={() => void save()} disabled={state === "busy"} aria-label={`${t.saveLine}: ${text}`}
            className="grid size-11 shrink-0 place-items-center rounded-lg text-xl text-soft disabled:animate-pulse">☆</button>}
    </div>
  );
}

function Target({ x, t }: { x: TargetResult; t: Ui }) {
  const [icon, tone] = x.status === "owned" ? ["🏆", "bg-sea/15 text-sea"] : x.status === "prompted" ? ["👍", "bg-sun/30"] : ["⏳", "bg-paper text-soft"];
  return (
    <li className="py-3">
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

/** Marked words with the number of the fix they belong to. */
function Numbered({ pieces, cls }: { pieces: NumberedPiece[]; cls: string }) {
  return <>{pieces.map((p, i) => <span key={i}>{i > 0 && " "}{p.changed
    ? <><mark className={`bg-transparent ${cls}`}>{p.text}</mark>{p.n && <sup aria-hidden className="ms-0.5 font-bold text-sea no-underline">{NUM[p.n - 1]}</sup>}</>
    : p.text}</span>)}</>;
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

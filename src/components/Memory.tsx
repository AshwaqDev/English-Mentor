"use client";
import { useState } from "react";
import type { Ui } from "@/content/ui";
import { cleanFacts, FACT_CHARS, MAX_FACTS, type Memory } from "@/lib/memory";
import { Fold } from "./ReportView";

const field = "min-h-11 w-full resize-none rounded-xl bg-paper px-3 py-2.5 [field-sizing:content]";

/** What Nour remembers, closed until opened. Every line can be changed or removed. */
export default function MemoryCard({ memory, t, onChange }: { memory: Memory; t: Ui; onChange: (m: Memory) => void }) {
  const [adding, setAdding] = useState("");
  const last = memory.last[0];
  const setFacts = (about: string[]) => onChange({ ...memory, about: cleanFacts(about) });
  const setLast = (x: Partial<typeof last>) => onChange({ ...memory, last: [{ ...last, ...x }, ...memory.last.slice(1)] });
  const remove = (onClick: () => void, what: string) =>
    <button onClick={onClick} aria-label={`${t.memRemove}: ${what}`} className="grid size-11 shrink-0 place-items-center text-soft">✕</button>;
  return (
    <section className="rounded-2xl bg-card px-4">
      <Fold title={`🧠 ${t.memTitle}`}>
        <p className="text-sm text-soft">{t.memNote}</p>
        <ul className="mt-3 space-y-2">
          {memory.about.map((f, i) => (
            <li key={f} className="flex items-center gap-1">
              <textarea dir="auto" rows={1} maxLength={FACT_CHARS} defaultValue={f} aria-label={t.memEdit} className={field}
                onBlur={(e) => { if (e.target.value.trim() !== f) setFacts(memory.about.map((x, k) => k === i ? e.target.value : x)); }} />
              {remove(() => setFacts(memory.about.filter((_, k) => k !== i)), f)}
            </li>
          ))}
        </ul>
        {memory.about.length < MAX_FACTS && <form className="mt-2 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (adding.trim()) { setFacts([...memory.about, adding]); setAdding(""); } }}>
          <input dir="auto" value={adding} maxLength={FACT_CHARS} onChange={(e) => setAdding(e.target.value)} placeholder={t.memAddHint} aria-label={t.memAddHint} className="min-h-11 w-full rounded-xl border border-line bg-card px-3" />
          <button disabled={!adding.trim()} className="min-h-11 shrink-0 rounded-xl bg-ink px-4 font-medium text-white disabled:opacity-40">{t.memAdd}</button>
        </form>}
        {last?.followUpAr && <div className="mt-3 flex items-center justify-between gap-1 text-sm">
          <p>{t.willAsk} <bdi className="font-medium">{last.followUpAr}</bdi></p>{remove(() => setLast({ followUpAr: "" }), last.followUpAr)}
        </div>}
        {(memory.about.length > 0 || memory.last.some((c) => c.topicAr || c.followUpAr)) &&
          <button onClick={() => onChange({ ...memory, about: [], last: memory.last.map((c) => ({ ...c, topicAr: "", followUpAr: "" })) })} className="mt-2 min-h-11 text-sm text-soft underline">{t.memClear}</button>}
      </Fold>
    </section>
  );
}

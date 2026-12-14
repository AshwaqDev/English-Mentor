"use client";
import { useEffect, useRef, useState } from "react";
import type { Ui } from "@/content/ui";
import type { useCall } from "@/hooks/useCall";
import { WARN_SECONDS } from "@/lib/limits";

export default function CallView({ call, t, title }: { call: ReturnType<typeof useCall>; t: Ui; title: string }) {
  const [text, setText] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const connecting = call.status === "connecting";
  const typing = call.mic !== "on";
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [call.turns]);

  const label = call.status === "idle" ? "" : call.status === "listening" && typing ? t.type : call.status === "listening" && call.muted ? t.mutedS : t[call.status];
  const glow = call.status === "listening" && !typing ? Math.min(1, call.level * 8) : 0;
  const notice = typing ? t[`mic_${call.mic}` as "mic_denied"] : call.quiet && call.status === "listening" ? t.quiet : null;

  return (
    <main className="flex h-[calc(100dvh-76px-max(1rem,env(safe-area-inset-bottom)))] min-h-[30rem] flex-col">
      <div className="flex justify-between text-sm text-soft">
        <span>{title}</span>
        <span className={call.left <= WARN_SECONDS ? "font-bold text-rose" : ""}>
          {t.timeLeft} <span dir="ltr" className="tabular-nums">{Math.floor(call.left / 60)}:{String(call.left % 60).padStart(2, "0")}</span>
        </span>
      </div>
      {call.demo && <p className="mt-2 rounded-lg bg-sun/30 px-3 py-2 text-center text-sm">{t.demo}</p>}

      <div className="py-6 text-center">
        <div className={`orb mx-auto size-28 rounded-full ${call.status === "speaking" ? "bg-sea" : "bg-sun"}`} data-status={call.status}
          style={{ transform: glow ? `scale(${1 + glow * 0.12})` : undefined, boxShadow: `0 0 0 ${8 + glow * 22}px ${call.status === "speaking" ? "#0d6b7026" : "#ffb23833"}` }} />
        <p role="status" className="mt-7 text-lg font-medium">{label}</p>
        {notice && <p role="alert" className="mt-1 text-sm text-rose">{notice}</p>}
      </div>

      <div ref={box} role="log" aria-label={t.transcript} tabIndex={0} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-1">
        {call.turns.map((x, i) => x.role === "user" ? (
          <div key={i}>
            <div className="text-xs text-soft">{t.you}</div>
            <p dir="auto" className="text-soft">{x.text}</p>
          </div>
        ) : (
          // Tapping Nour's line saves it to the notebook; the report explains it.
          <button key={i} onClick={() => call.toggleStar(i)} aria-pressed={!!x.star} aria-label={`${x.star ? t.savedLine : t.saveLine}: ${x.text}`}
            className={`block w-full rounded-xl px-2 py-1 text-start ${x.star ? "bg-sun/25" : "active:bg-line/60"}`}>
            <span className="flex items-center justify-between text-xs text-soft">{t.mentor}<span aria-hidden className={x.star ? "" : "opacity-40"}>{x.star ? "⭐" : "☆"}</span></span>
            <span dir="auto" className="block">{x.text}</span>
          </button>
        ))}
        {call.turns.some((x) => x.role === "mentor") && !call.turns.some((x) => x.star) && <p className="text-center text-xs text-soft">{t.saveHint}</p>}
      </div>

      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { call.send(text); setText(""); } }}>
        <input dir="auto" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} disabled={connecting || call.status === "reconnecting"}
          aria-label={t.type} placeholder={t.type} className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-card px-4 text-base" />
        <button disabled={!text.trim() || connecting || call.status === "reconnecting"} className="min-h-12 rounded-xl bg-sea px-4 font-medium text-white disabled:opacity-40">{t.send}</button>
      </form>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {connecting ? <button onClick={call.cancel} className="col-span-3 min-h-14 rounded-xl border border-line">{t.cancel}</button> : (<>
          <button onClick={call.toggleMute} disabled={typing} aria-pressed={call.muted} className="min-h-14 rounded-xl bg-card px-1 font-medium disabled:opacity-40">{call.muted ? t.unmute : t.mute}</button>
          <button onClick={call.interrupt} disabled={call.status !== "speaking"} className="min-h-14 rounded-xl bg-card px-1 font-medium disabled:opacity-40">{t.stop}</button>
          <button onClick={() => call.end()} className="min-h-14 rounded-xl bg-rose px-1 font-medium text-white">{t.end}</button>
        </>)}
      </div>
    </main>
  );
}

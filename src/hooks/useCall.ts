"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { pauseMs, type Level } from "@/content/levels";
import type { Mode } from "@/content/practice";
import type { Topic } from "@/content/topics";
import type { Goal, Learner } from "@/lib/memory";
import { CALL_SECONDS, START_CUE, WRAP_CUE, WRAP_SECONDS } from "@/lib/limits";
import { MAX_STARS, type Turn } from "@/lib/report-schema";
import { createVoice } from "@/lib/voice";
import { AudioEngine } from "@/lib/voice/audio";
import type { SessionGrant, VoiceSession } from "@/lib/voice/types";

export type Status = "idle" | "connecting" | "reconnecting" | "listening" | "thinking" | "speaking";
export type CallError = "no_key" | "limit" | "site_limit" | "provider" | "network" | "lost" | "audio";
export type MicState = "on" | "denied" | "missing" | "busy" | "off";
/** A call ends with text only: the learner's voice is streamed to Nour live and never recorded. */
export interface CallResult { level: Level; targets: string[]; goal?: Goal; turns: Turn[]; lost: boolean; demo: boolean }

export interface CallSetup {
  mode: Mode; level: Level; practiceId?: string; targets: string[];
  /** The one thing this call practises. `chosen` is true when the learner tapped "practise this". */
  goal?: Goal; chosen?: boolean;
  /** Old mistakes to bring up when there is no goal. */
  rules?: { topic: Topic; example: string }[];
  learner?: Learner;
}

interface Live { level: Level; targets: string[]; goal?: Goal; wrapped: boolean; engine: AudioEngine; voice?: VoiceSession; demo: boolean; ended: boolean }

export function useCall(onEnd: (r: CallResult) => void) {
  const [status, setStatusState] = useState<Status>("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [error, setError] = useState<CallError | null>(null);
  const [mic, setMic] = useState<MicState>("on");
  const [muted, setMuted] = useState(false);
  const [level, setLevel] = useState(0);
  const [left, setLeft] = useState(CALL_SECONDS);
  const [demo, setDemo] = useState(false);
  const [quiet, setQuiet] = useState(false);

  const live = useRef<Live | null>(null);
  const statusRef = useRef<Status>("idle");
  const turnsRef = useRef<Turn[]>([]);
  const mutedRef = useRef(false);
  const generating = useRef(false);
  const dropping = useRef(false);
  /** Nour's closing words start a new line instead of continuing her last one. */
  const newLine = useRef(false);
  const lastVoice = useRef(0);
  const heard = useRef(false);
  const deadline = useRef(0);
  const quietSince = useRef(0);
  const onEndRef = useRef(onEnd);
  useEffect(() => { onEndRef.current = onEnd; });

  const setStatus = useCallback((s: Status) => {
    if (statusRef.current === s) return;
    statusRef.current = s;
    quietSince.current = Date.now();
    setStatusState(s);
  }, []);

  const addText = useCallback((role: Turn["role"], text: string, whole = false) => {
    const prev = turnsRef.current;
    const last = prev.at(-1);
    let next = !whole && last?.role === role
      ? [...prev.slice(0, -1), { ...last, text: last.text + text }]
      : [...prev, { role, text: text.trimStart() }];
    // "Save that" / «احفظها» stars Nour's last line, as if the learner tapped it.
    if (role === "user" && asksToSave(next.at(-1)!.text)) next = starLast(next);
    turnsRef.current = next;
    setTurns(next);
  }, []);
  /** Tapping one of Nour's lines saves it (or un-saves it). */
  const toggleStar = useCallback((i: number) => {
    const t = turnsRef.current[i];
    if (t?.role !== "mentor" || (!t.star && turnsRef.current.filter((x) => x.star).length >= MAX_STARS)) return;
    turnsRef.current = turnsRef.current.map((x, k) => k === i ? { ...x, star: !x.star } : x);
    setTurns(turnsRef.current);
  }, []);

  const finish = useCallback((lost = false) => {
    const l = live.current;
    if (!l || l.ended) return;
    l.ended = true;
    live.current = null;
    l.voice?.close();
    l.engine.close();
    setStatus("idle");
    const clean = turnsRef.current.map((t) => ({ ...t, text: t.text.trim() })).filter((t) => t.text);
    onEndRef.current({ level: l.level, targets: l.targets, goal: l.goal, turns: clean, lost, demo: l.demo });
  }, [setStatus]);

  const start = useCallback(async ({ mode, level, practiceId, targets, goal, chosen, rules, learner }: CallSetup) => {
    if (live.current) return;
    setError(null); setMuted(false); mutedRef.current = false; setQuiet(false); setDemo(false);
    turnsRef.current = []; setTurns([]); setLeft(CALL_SECONDS); deadline.current = 0;
    generating.current = dropping.current = heard.current = newLine.current = false;
    let engine: AudioEngine;
    try { engine = new AudioEngine(); } catch { setError("audio"); return; }
    const l: Live = { level, targets, goal, wrapped: false, engine, demo: false, ended: false };
    live.current = l;
    setStatus("connecting");
    engine.onDrained = () => { if (statusRef.current === "speaking" && !generating.current) setStatus("listening"); };

    const point = goal && { topic: goal.topic, task: goal.task.slice(0, 400) };
    let ready = false;
    // Ask for the token while the microphone prompt is still on screen.
    const grant = fetch("/api/session", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, level, practiceId, targets, [chosen ? "focus" : "goal"]: point, rules, learner }), signal: AbortSignal.timeout(20_000),
    }).then(async (res) => {
      const data = await res.json().catch(() => ({ error: "provider" }));
      if (!res.ok) throw new Error(data.error ?? "provider");
      return data as SessionGrant;
    });
    grant.catch(() => {}); // handled where it is awaited
    try {
      // Microphone permission and the Gemini connection run at the same time:
      // the call can be ready by the time the learner taps Allow.
      const micReady = engine.startMic((pcm, rms) => {
          if (l.ended || !ready) return;
          if (mutedRef.current) { setLevel(0); return; }
          setLevel(rms);
          l.voice?.sendAudio(pcm);
          const now = Date.now();
          if (rms > 0.015 && !engine.playing) {
            lastVoice.current = now; heard.current = true; quietSince.current = now; setQuiet(false);
            if (statusRef.current === "thinking") setStatus("listening");
          } else if (heard.current && statusRef.current === "listening" && now - lastVoice.current > pauseMs[level]) {
            heard.current = false; setStatus("thinking");
          }
        }, () => { setMic("off"); setLevel(0); l.voice?.endAudio(); }).then((): MicState => "on", (e): MicState => {
        const n = e instanceof DOMException ? e.name : "";
        return n === "NotAllowedError" || n === "SecurityError" ? "denied" : n === "NotReadableError" ? "busy" : "missing";
      });
      const voiceReady = (async () => {
        const data = await grant;
        if (l.ended) return null;
        l.demo = data.provider === "mock";
        setDemo(l.demo);
        const voice = await createVoice(data, {
          onAudio: (pcm) => {
            if (l.ended) return;
            generating.current = true;
            if (dropping.current) return;
            heard.current = false; setQuiet(false); setStatus("speaking"); engine.play(pcm);
          },
          onText: (role, text) => { 
            if (l.ended || (role === "mentor" && dropping.current)) return;
            addText(role, text, role === "mentor" && newLine.current);
            if (role === "mentor") newLine.current = false;
          },
          onInterrupted: () => { if (l.ended) return; generating.current = dropping.current = false; engine.flush(); setStatus("listening"); },
          onGenerated: () => {
            if (l.ended) return;
            generating.current = dropping.current = false;
            if (!engine.playing && statusRef.current === "speaking") setStatus("listening");
          },
          onReconnecting: () => { if (l.ended) return; generating.current = dropping.current = false; engine.flush(); setStatus("reconnecting"); },
          onReady: () => { if (!l.ended) setStatus("listening"); },
          onLost: () => finish(true),
        });
        if (l.ended) { voice.close(); return null; }
        l.voice = voice;
        await voice.connect();
        return voice;
      })();
      voiceReady.catch(() => {}); // awaited below
      const micState = await micReady;
      if (l.ended) return;
      setMic(micState);
      const voice = await voiceReady;
      if (!voice || l.ended) { voice?.close(); return; }
      ready = true;
      deadline.current = Date.now() + CALL_SECONDS * 1000;
      voice.sendText(START_CUE);
      setStatus("thinking");
    } catch (e) {
      if (l.ended) return;
      l.ended = true; live.current = null;
      l.voice?.close(); engine.close(); setStatus("idle");
      const m = e instanceof Error ? e.message : "";
      setError(m === "no_key" || m === "limit" || m === "site_limit" || m === "provider" ? m : navigator.onLine ? "provider" : "network");
    }
  }, [addText, finish, setStatus]);

  const cancel = useCallback(() => {
    const l = live.current;
    if (!l) return;
    l.ended = true; live.current = null;
    l.voice?.close(); l.engine.close(); setStatus("idle");
  }, [setStatus]);

  const interrupt = useCallback(() => {
    if (generating.current) dropping.current = true;
    live.current?.engine.flush();
    setStatus("listening");
  }, [setStatus]);

  const toggleMute = useCallback(() => {
    mutedRef.current = !mutedRef.current;
    setMuted(mutedRef.current);
    heard.current = false;
    if (mutedRef.current) { setLevel(0); live.current?.voice?.endAudio(); }
  }, []);

  const send = useCallback((text: string) => {
    const t = text.trim();
    if (!t || !live.current?.voice) return;
    // A new typed turn makes the server interrupt itself, so stop discarding after it.
    live.current.engine.flush();
    addText("user", t, true);
    live.current.voice.sendText(t);
    setStatus("thinking");
  }, [addText, setStatus]);

  useEffect(() => {
    const t = setInterval(() => {
      if (!live.current || !deadline.current) return;
      const s = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) { finish(); return; }
      // Near the end, Nour says how it went. Wait for a quiet moment so the learner is not cut off.
      const l = live.current;
      if (!l.wrapped && s <= WRAP_SECONDS && s > 15 && statusRef.current === "listening" && !l.engine.playing && Date.now() - Math.max(lastVoice.current, quietSince.current) > 2500) {
        l.wrapped = newLine.current = true;
        l.voice?.sendText(WRAP_CUE);
      }
      const waited = Date.now() - quietSince.current;
      if (statusRef.current === "thinking" && waited > 10_000) setStatus("listening");
      if (statusRef.current === "listening") setQuiet(!mutedRef.current && waited > 12_000);
    }, 500);
    const visible = () => { if (!document.hidden) live.current?.engine.resume(); };
    document.addEventListener("visibilitychange", visible);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", visible); };
  }, [finish, setStatus]);
  useEffect(() => () => cancel(), [cancel]);

  return { status, turns, error, mic, muted, level, left, demo, quiet, start, end: finish, cancel, interrupt, toggleMute, send, toggleStar };
}

/** A short request to save, in English or Arabic. Longer sentences ("I save it in the bank every month") are ordinary talk. */
export const asksToSave = (text: string) =>
  text.trim().split(/\s+/).length <= 6 && /\bsave (that|it|this)\b|احفظ/i.test(text);
/**
 * Stars the mentor line just before the learner's request, if there is room. Nour's short
 * "Saved!" can arrive before the request's transcript, so lines of three words or fewer are skipped.
 */
export function starLast(turns: Turn[]): Turn[] {
  const i = turns.findLastIndex((t, k) => k < turns.length - 1 && t.role === "mentor" && t.text.trim().split(/\s+/).length > 3);
  if (i < 0 || turns[i].star || turns.filter((t) => t.star).length >= MAX_STARS) return turns;
  return turns.map((t, k) => k === i ? { ...t, star: true } : t);
}

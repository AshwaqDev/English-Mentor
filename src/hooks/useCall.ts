"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { pauseMs, type Level } from "@/content/levels";
import type { Mode } from "@/content/practice";
import { CALL_SECONDS, MAX_AUDIO_BYTES, RATE, START_CUE } from "@/lib/limits";
import type { Turn } from "@/lib/report-schema";
import { createVoice } from "@/lib/voice";
import { AudioEngine } from "@/lib/voice/audio";
import { SpeechRecorder } from "@/lib/voice/pcm";
import type { SessionGrant, VoiceSession } from "@/lib/voice/types";

export type Status = "idle" | "connecting" | "reconnecting" | "listening" | "thinking" | "speaking";
export type CallError = "no_key" | "limit" | "site_limit" | "provider" | "network" | "lost" | "audio";
export type MicState = "on" | "denied" | "missing" | "busy" | "off";
export interface CallResult { level: Level; targets: string[]; turns: Turn[]; audio: Blob | null; lost: boolean; demo: boolean }

interface Live { level: Level; targets: string[]; engine: AudioEngine; rec: SpeechRecorder; voice?: VoiceSession; demo: boolean; ended: boolean }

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
    turnsRef.current = !whole && last?.role === role
      ? [...prev.slice(0, -1), { role, text: last.text + text }]
      : [...prev, { role, text: text.trimStart() }];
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
    onEndRef.current({ level: l.level, targets: l.targets, turns: clean, audio: l.rec.wav(RATE), lost, demo: l.demo });
    l.rec.clear();
  }, [setStatus]);

  const start = useCallback(async (mode: Mode, level: Level, practiceId?: string, targets: string[] = []) => {
    if (live.current) return;
    setError(null); setMuted(false); mutedRef.current = false; setQuiet(false); setDemo(false);
    turnsRef.current = []; setTurns([]); setLeft(CALL_SECONDS); deadline.current = 0;
    generating.current = dropping.current = heard.current = false;
    let engine: AudioEngine;
    try { engine = new AudioEngine(); } catch { setError("audio"); return; }
    const l: Live = { level, targets, engine, rec: new SpeechRecorder(MAX_AUDIO_BYTES), demo: false, ended: false };
    live.current = l;
    setStatus("connecting");
    engine.onDrained = () => { if (statusRef.current === "speaking" && !generating.current) setStatus("listening"); };

    let ready = false;
    // Ask for the token while the microphone prompt is still on screen.
    const grant = fetch("/api/session", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, level, practiceId, targets }), signal: AbortSignal.timeout(20_000),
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
          // Skip recording while the mentor is audible unless the learner is clearly talking over them.
          if (!engine.playing || rms > 0.05) l.rec.push(pcm, rms);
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
          onText: (role, text) => { if (!l.ended && !(role === "mentor" && dropping.current)) addText(role, text); },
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
    l.voice?.close(); l.engine.close(); l.rec.clear(); setStatus("idle");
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
      const waited = Date.now() - quietSince.current;
      if (statusRef.current === "thinking" && waited > 10_000) setStatus("listening");
      if (statusRef.current === "listening") setQuiet(!mutedRef.current && waited > 12_000);
    }, 500);
    const visible = () => { if (!document.hidden) live.current?.engine.resume(); };
    document.addEventListener("visibilitychange", visible);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", visible); };
  }, [finish, setStatus]);
  useEffect(() => () => cancel(), [cancel]);

  return { status, turns, error, mic, muted, level, left, demo, quiet, start, end: finish, cancel, interrupt, toggleMute, send };
}

"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { isLevel, levels, type Level } from "@/content/levels";
import { findPractice, lessons, roleplays, type Mode } from "@/content/practice";
import { ui, type Lang } from "@/content/ui";
import { useCall, type CallResult } from "@/hooks/useCall";
import { preloadVoice } from "@/lib/voice";
import { clearHistory, loadHistory, saveHistory, type Saved } from "@/lib/history";
import { expressionsFrom } from "@/lib/expressions";
import { mistakesFrom } from "@/lib/mistakes";
import { reportSchema } from "@/lib/report-schema";
import CallView from "./CallView";
import ReportView, { Ar } from "./ReportView";
import Journey, { type Tab } from "./Journey";
import type { PlanState } from "./Plan";
import { LevelSummary } from "./Speaking";
import { progressFrom, verdictFor } from "@/lib/progress";
import { loadPlan, planInputFrom, planSchema, planStatus, savePlan, type PlanFocus, type StoredPlan } from "@/lib/plan";
import { topics } from "@/content/topics";

type Notice = "noSpeech" | "err_lost" | null;

export default function App() {
  const [lang, setLang] = useState<Lang>("ar");
  const [mode, setMode] = useState<Mode>("free");
  const [level, setLevel] = useState<Level>("intermediate");
  const [pick, setPick] = useState({ roleplay: roleplays[0].id, guided: lessons[0].id });
  const [history, setHistory] = useState<Saved[]>([]);
  const [open, setOpen] = useState<Saved | null>(null);
  const [pending, setPending] = useState<CallResult | null>(null);
  const [failed, setFailed] = useState<"error" | "busy" | "limit" | null>(null);
  const [lostNote, setLostNote] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [page, setPage] = useState<"home" | "journey">("home");
  const [startTab, setStartTab] = useState<Tab | undefined>();
  const [ready, setReady] = useState(false);
  const [plan, setPlan] = useState<StoredPlan | null>(null);
  const [planState, setPlanState] = useState<PlanState>("idle");
  const planFailed = useRef(false);
  const [focusRun, setFocusRun] = useState<PlanFocus | null>(null);
  const job = useRef<AbortController | null>(null);
  const t = ui[lang];
  const progress = progressFrom(history);
  const expressions = expressionsFrom(history);
  const mistakes = mistakesFrom(history);
  const practiceId = mode === "free" ? undefined : pick[mode];
  const practice = findPractice(mode, practiceId);
  const status = planStatus(history, plan);
  const title = focusRun
    ? { ar: `${ui.ar.practiceOn}: ${focusRun.titleAr}`, en: `${ui.en.practiceOn}: ${focusRun.topic === "other" ? "speaking" : topics[focusRun.topic].en}` }
    : { ar: practice?.ar ?? ui.ar.free, en: practice?.en ?? ui.en.free };
  const openJourney = (tab?: Tab) => { setStartTab(tab); setPage("journey"); };

  useEffect(() => {
    setHistory(loadHistory());
    setPlan(loadPlan());
    setReady(true);
    try { if (localStorage.getItem("english-mentor:lang") === "en") setLang("en"); const v = localStorage.getItem("english-mentor:level"); if (isLevel(v)) setLevel(v); } catch { /* blocked */ }
    return () => job.current?.abort();
  }, []);
  // Free Render instances sleep after 15 idle minutes. Keep it awake while the app is open,
  // and wake it as soon as someone comes back to the tab.
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500));
    idle(preloadVoice);
    const ping = () => { if (!document.hidden) void fetch("/api/ping", { cache: "no-store" }).catch(() => {}); };
    const timer = setInterval(ping, 4 * 60_000);
    document.addEventListener("visibilitychange", ping);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", ping); };
  }, []);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr"; }, [lang]);
  // Warn before closing the tab would lose an unfinished report.
  useEffect(() => {
    if (!pending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  const build = useCallback(async (r: CallResult, name: Saved["title"]) => {
    const ctl = (job.current = new AbortController());
    setFailed(null); setPending(r);
    const limit = setTimeout(() => ctl.abort("timeout"), 110_000);
    try {
      const form = new FormData();
      form.set("turns", JSON.stringify(r.turns.slice(-400).map((x) => ({ ...x, text: x.text.slice(0, 8000) }))));
      form.set("level", r.level);
      form.set("targets", JSON.stringify(r.targets));
      const res = await fetch("/api/report", { method: "POST", body: form, signal: ctl.signal });
      if (!res.ok) throw new Error(res.status === 503 ? "busy" : res.status === 429 ? "limit" : "report");
      const item: Saved = { id: crypto.randomUUID(), at: Date.now(), title: name, turns: r.turns, report: reportSchema.parse(await res.json()), demo: r.demo, level: r.level };
      setHistory(saveHistory(item));
      setLostNote(r.lost);
      setOpen(item);
      setPending(null);
    } catch (e) { if (ctl.signal.reason !== "left") setFailed(e instanceof Error && (e.message === "busy" || e.message === "limit") ? e.message : "error"); } finally { clearTimeout(limit); }
  }, []);

  // Writes the study plan from a summary of saved calls: every few calls, or when asked.
  const writePlan = useCallback(async (h: Saved[], lvl: Level) => {
    setPlanState("busy");
    try {
      const input = planInputFrom(h, lvl, mistakesFrom(h), expressionsFrom(h).active.map((e) => e.text));
      const res = await fetch("/api/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), signal: AbortSignal.timeout(110_000) });
      if (!res.ok) throw new Error("plan");
      const stored = { at: Date.now(), plan: planSchema.parse(await res.json()) };
      savePlan(stored); setPlan(stored); setPlanState("idle");
    } catch { planFailed.current = true; setPlanState("error"); }
  }, []);
  useEffect(() => {
    if (ready && status.due && planState === "idle" && !planFailed.current) void writePlan(history, level);
  }, [ready, status.due, planState, history, level, writePlan]);

  const call = useCall((r) => {
    if (!r.turns.some((x) => x.role === "user")) { setNotice(r.lost ? "err_lost" : "noSpeech"); return; }
    void build(r, title);
  });

  const toggleLang = () => {
    const l = lang === "ar" ? "en" : "ar";
    setLang(l);
    try { localStorage.setItem("english-mentor:lang", l); } catch { /* blocked */ }
  };
  const alertText = call.error ? t[`err_${call.error}`] : notice ? t[notice] : null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between py-4">
        <span dir="ltr" className="font-bold">English Mentor</span>
        <button onClick={toggleLang} lang={lang === "ar" ? "en" : "ar"} className="min-h-11 rounded-lg px-3 font-medium text-sea">{t.switch}</button>
      </header>

      {call.status !== "idle" ? <CallView call={call} t={t} title={`${title[lang]} · ${t[level]}`} /> : pending ? (
        <main className="my-auto text-center" aria-live="polite">
          {failed ? (<>
            <p role="alert" className="text-lg">{failed === "busy" ? t.buildBusy : failed === "limit" ? t.buildLimit : t.buildErr}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button onClick={() => void build(pending, title)} className="min-h-12 rounded-xl bg-ink px-6 font-medium text-white">{t.retry}</button>
              <button onClick={() => setPending(null)} className="min-h-12 rounded-xl border border-line px-6">{t.leave}</button>
            </div>
          </>) : (<>
            <div className="orb mx-auto mb-6 size-20 rounded-full bg-sun" data-status="thinking" />
            <p className="text-lg font-medium">{t.building}</p>
            <button onClick={() => { job.current?.abort("left"); setPending(null); }} className="mt-4 min-h-11 px-4 text-soft underline">{t.leave}</button>
          </>)}
        </main>
      ) : open ? (
        <ReportView saved={open} t={t} lang={lang} lost={lostNote} verdict={verdictFor(history, open)}
          focus={plan?.plan.focus[0]?.titleAr ?? (mistakes.find((m) => !m.improved) ? topics[mistakes.find((m) => !m.improved)!.topic][lang] : undefined)} next={open.id === history[0]?.id ? expressions.active.map((e) => e.text) : []} onClose={() => { setOpen(null); setLostNote(false); setPage("home"); }}
          onBack={page === "journey" ? () => setOpen(null) : undefined} />
      ) : page === "journey" ? (
        <Journey history={history} progress={progress} expressions={expressions} mistakes={mistakes} t={t} lang={lang} start={startTab}
          plan={{ stored: plan, status, state: planState,
            onRefresh: () => { planFailed.current = false; void writePlan(history, level); },
            onPractice: (f) => { setNotice(null); setFocusRun(f); void call.start("free", level, undefined, expressions.active.map((e) => e.text), { topic: f.topic, task: f.coachEn || f.taskAr }); } }}
          onOpen={setOpen} onClear={() => { clearHistory(); setHistory([]); savePlan(null); setPlan(null); planFailed.current = false; }} onBack={() => { setStartTab(undefined); setPage("home"); }} />
      ) : (
        <main className="flex flex-1 flex-col">
          <section className="pt-4 text-center">
            <h1 className="text-3xl font-bold text-balance">{t.title}</h1>
            <p className="mt-2 text-soft">{t.sub}</p>
            {progress ? (
              <button onClick={() => openJourney("progress")} aria-label={`${t.levelNow} ${progress.level}. ${t.seeProgress}`} className="mx-auto mt-5 block w-full max-w-sm rounded-2xl bg-card p-4 text-start">
                <LevelSummary p={progress} t={t} compact />
              </button>
            ) : <p className="mx-auto mt-5 max-w-sm rounded-2xl border-2 border-dashed border-line p-3 text-sm text-soft">{t.noLevelYet}</p>}
            {plan && status.unlocked && (
              <button onClick={() => openJourney("plan")} className="mx-auto mt-2 flex min-h-11 w-full max-w-sm items-center justify-center gap-1 rounded-xl bg-sun/25 px-3 text-sm">
                🎯 {t.focusNow}: <Ar as="span" text={plan.plan.focus[0].titleAr} className="font-bold" />
              </button>
            )}
            <button onClick={() => { setNotice(null); setFocusRun(null); void call.start(mode, level, practiceId, expressions.active.map((e) => e.text)); }}
              className="orb mx-auto mt-8 grid size-44 place-items-center rounded-full bg-sun text-2xl font-bold shadow-[0_0_0_14px_#ffb23833] hover:shadow-[0_0_0_20px_#ffb23833] active:scale-95">{t.start}</button>
            {alertText && <p role="alert" className="mt-8 rounded-xl bg-card p-4 text-rose">{alertText}</p>}
          </section>

          <fieldset className="mt-10">
            <legend className="mb-2 font-bold">{t.level}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {levels.map((l) => (
                <button key={l} aria-pressed={level === l} onClick={() => { setLevel(l); try { localStorage.setItem("english-mentor:level", l); } catch { /* blocked */ } }}
                  className={`min-h-12 rounded-xl border-2 bg-card px-2 ${level === l ? "border-sea font-medium" : "border-transparent"}`}>{t[l]}</button>
              ))}
            </div>
            <p className="mt-2 text-sm text-soft">{t[`${level}Hint`]}</p>
          </fieldset>

          <section className="mt-6" aria-label={t.choose}>
            <h2 className="mb-2 font-bold">{t.choose}</h2>
            <div className="grid grid-cols-3 gap-1 rounded-2xl bg-line/60 p-1">
              {(["free", "roleplay", "guided"] as const).map((m) => (
                <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}
                  className={`min-h-12 rounded-xl px-1 text-sm font-medium ${mode === m ? "bg-card" : "text-soft"}`}>{t[m]}</button>
              ))}
            </div>
            {mode !== "free" && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {(mode === "roleplay" ? roleplays : lessons).map((p) => (
                  <button key={p.id} aria-pressed={pick[mode] === p.id} onClick={() => setPick({ ...pick, [mode]: p.id })}
                    className={`min-h-12 rounded-xl border-2 bg-card px-4 text-start ${pick[mode] === p.id ? "border-sea font-medium" : "border-transparent"}`}>{p[lang]}</button>
                ))}
              </div>
            )}
          </section>

          {history.length > 0 && (
            <button onClick={() => openJourney()} className="mt-10 flex w-full items-center justify-between gap-4 rounded-2xl bg-card p-4 text-start">
              <span>
                <span className="block font-bold">📈 {t.journey}</span>
                <span className="mt-1 flex flex-wrap gap-x-3 text-sm text-soft">
                  {progress && <span>{t.levelChip} <b dir="ltr" className="text-ink">{progress.latest.cefr}</b></span>}
                  <span>{t.tab_calls} <b className="text-ink">{history.length}</b></span>
                  {mistakes.some((m) => !m.improved) && <span>{t.tab_mistakes} <b className="text-ink">{mistakes.filter((m) => !m.improved).length}</b></span>}
                  {expressions.active.length > 0 && <span>{t.tab_expr} <b className="text-ink">{expressions.active.length}</b></span>}
                </span>
              </span>
              <span aria-hidden className="text-xl text-soft">{lang === "ar" ? "‹" : "›"}</span>
            </button>
          )}
          <p className="mt-auto pt-10 text-center text-xs text-soft">{t.privacy}</p>
        </main>
      )}
    </div>
  );
}

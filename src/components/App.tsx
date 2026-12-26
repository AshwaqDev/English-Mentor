"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { isLevel, levels, type Level } from "@/content/levels";
import { findPractice, lessons, roleplays, type Mode } from "@/content/practice";
import { ui, type Lang } from "@/content/ui";
import { useCall, type CallResult } from "@/hooks/useCall";
import { preloadVoice } from "@/lib/voice";
import { clearHistory, loadHistory, saveHistory, updateHistory, type Saved } from "@/lib/history";
import { addItem, clearNotebook, dueCards, emptyNotebook, loadNotebook, nextDue, pickTargets, review, saveNotebook, setHidden, syncNotebook, type Card, type Notebook } from "@/lib/notebook";
import { mistakesFrom } from "@/lib/mistakes";
import { newItemSchema, reportSchema } from "@/lib/report-schema";
import { expressionKey } from "@/lib/expressions";
import CallView from "./CallView";
import ReportView, { Ar } from "./ReportView";
import Journey, { resetJourney, type PlanState } from "./Journey";
import { HomeLevel, ReviewRow } from "./Speaking";
import { ReviewView } from "./Notebook";
import { progressFrom, verdictFor } from "@/lib/progress";
import { loadPlan, planInputFrom, planSchema, planStatus, savePlan, type StoredPlan } from "@/lib/plan";
import { clearMemory, learnerFrom, loadMemory, memoryFrom, remember, saveMemory, type Goal, type Memory } from "@/lib/memory";
import { focusFrom, weekFrom, type NowFocus } from "@/lib/summary";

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
  const [page, setPage] = useState<"home" | "journey" | "review">("home");
  const [nb, setNb] = useState<Notebook>(emptyNotebook);
  const [reviewing, setReviewing] = useState<{ cards: Card[]; from: "home" | "journey" } | null>(null);
  const [memory, setMemory] = useState<Memory>(() => memoryFrom([]));
  const [ready, setReady] = useState(false);
  const [plan, setPlan] = useState<StoredPlan | null>(null);
  const [planState, setPlanState] = useState<PlanState>("idle");
  const planFailed = useRef(false);
  const [focusRun, setFocusRun] = useState<NowFocus | null>(null);
  const job = useRef<AbortController | null>(null);
  const t = ui[lang];
  const progress = progressFrom(history);
  const mistakes = mistakesFrom(history);
  const focus = focusFrom(history, mistakes, plan);
  const targets = pickTargets(nb);
  // Mistakes still showing up: Nour sets up chances to practise them.
  const rules = mistakes.filter((m) => !m.improved && m.topic !== "other").slice(0, 3).map((m) => ({ topic: m.topic, example: m.latest.natural.slice(0, 200) }));
  const due = dueCards(nb);
  const hiddenKeys = new Set(nb.cards.filter((c) => c.hidden).map((c) => c.key));
  const changeNb = (f: (n: Notebook) => Notebook) => setNb((n) => { const next = f(n); saveNotebook(next); return next; });
  const startReview = (from: "home" | "journey") => { setReviewing({ cards: due, from }); setPage("review"); };
  const practiceId = mode === "free" ? undefined : pick[mode];
  const practice = findPractice(mode, practiceId);
  const status = planStatus(history, plan);
  const title = focusRun
    ? { ar: `${ui.ar.practiceOn}: ${focusRun.titleAr}`, en: `${ui.en.practiceOn}: ${focusRun.titleEn}` }
    : { ar: practice?.ar ?? ui.ar.free, en: practice?.en ?? ui.en.free };
  const learner = learnerFrom(memory, progress, plan?.plan.nextLevelAr);
  const goalOf = (f: NowFocus): Goal => ({ topic: f.topic, titleAr: f.titleAr, titleEn: f.titleEn, task: f.coach });
  const startCall = () => {
    setNotice(null); setFocusRun(null);
    // A guided lesson has its own goal; every other call works on the current focus.
    const goal = mode !== "guided" && focus ? goalOf(focus) : undefined;
    void call.start({ mode, level, practiceId, targets, goal, rules: goal ? undefined : rules, learner });
  };
  const changeMemory = (m: Memory) => { saveMemory(m); setMemory(m); };
  const openJourney = () => { resetJourney(); setPage("journey"); };

  useEffect(() => {
    const h = loadHistory();
    setHistory(h);
    const n = syncNotebook(loadNotebook(), h);
    saveNotebook(n); setNb(n);
    setPlan(loadPlan());
    setMemory(loadMemory(h));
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
      const before = loadMemory(loadHistory());
      form.set("context", JSON.stringify({ about: before.about, goal: r.goal && { topic: r.goal.topic, task: r.goal.task.slice(0, 400) } }));
      const res = await fetch("/api/report", { method: "POST", body: form, signal: ctl.signal });
      if (!res.ok) throw new Error(res.status === 503 ? "busy" : res.status === 429 ? "limit" : "report");
      // What the call taught Nour goes to the memory only, so removing it there really removes it.
      const { memory: learned, ...full } = reportSchema.parse(await res.json());
      const goal = r.goal && { topic: r.goal.topic, titleAr: r.goal.titleAr, titleEn: r.goal.titleEn };
      const item: Saved = { id: crypto.randomUUID(), at: Date.now(), title: name, turns: r.turns, report: full, demo: r.demo, level: r.level, ...(goal ? { goal } : {}) };
      if (!r.demo) {
        // Read again: the learner may have edited it while the report was written.
        const next = remember(loadMemory(loadHistory()), item.at, learned, goal && { topic: goal.topic, status: full.goal.status });
        saveMemory(next); setMemory(next);
      }
      const all = saveHistory(item);
      setHistory(all);
      setNb((n) => { const next = syncNotebook(n, all); saveNotebook(next); return next; });
      setLostNote(r.lost);
      setOpen(item);
      setPending(null);
    } catch (e) { if (ctl.signal.reason !== "left") setFailed(e instanceof Error && (e.message === "busy" || e.message === "limit") ? e.message : "error"); } finally { clearTimeout(limit); }
  }, []);

  // Writes the study plan from a summary of saved calls: every few calls, or when asked.
  const writePlan = useCallback(async (h: Saved[], lvl: Level, practising: string[]) => {
    setPlanState("busy");
    try {
      const input = planInputFrom(h, lvl, mistakesFrom(h), practising);
      const res = await fetch("/api/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), signal: AbortSignal.timeout(110_000) });
      if (!res.ok) throw new Error("plan");
      const stored = { at: Date.now(), plan: planSchema.parse(await res.json()) };
      savePlan(stored); setPlan(stored); setPlanState("idle");
    } catch { planFailed.current = true; setPlanState("error"); }
  }, []);
  useEffect(() => {
    if (ready && status.due && planState === "idle" && !planFailed.current) void writePlan(history, level, targets);
    // targets comes from the notebook; the plan only needs the list at the moment it is written.
  }, [ready, status.due, planState, history, level, writePlan]);

  // Saves one of Nour's lines from a past report: asks for the part worth learning, then adds it to the report and notebook.
  const saveLine = async (item: Saved, i: number) => {
    const res = await fetch("/api/explain", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ level: item.level ?? level, sentence: item.turns[i].text.trim().slice(0, 600) }), signal: AbortSignal.timeout(110_000) });
    if (!res.ok) return false;
    const x = newItemSchema.parse(await res.json());
    // Read the call again: another line may have been saved while this one was waiting.
    const cur = loadHistory().find((h) => h.id === item.id) ?? item;
    const updated: Saved = { ...cur,
      turns: cur.turns.map((t, k) => k === i ? { ...t, star: true } : t),
      report: { ...cur.report, newForYou: [x, ...(cur.report.newForYou ?? []).filter((n) => expressionKey(n.text) !== expressionKey(x.text))] } };
    setHistory(updateHistory(updated));
    setOpen((o) => o?.id === updated.id ? updated : o);
    changeNb((n) => addItem(n, x));
    return true;
  };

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
          hidden={hiddenKeys} onHide={(k, v) => changeNb((n) => setHidden(n, k, v))} onSaveLine={(i) => saveLine(open, i)}
          focus={focus && !open.goal ? (lang === "ar" ? focus.titleAr : focus.titleEn) : undefined} followUp={open.id === history[0]?.id && !open.demo ? memory.last[0]?.followUpAr : undefined} next={open.id === history[0]?.id ? targets : []} onClose={() => { setOpen(null); setLostNote(false); setPage("home"); }}
          onBack={page === "journey" ? () => setOpen(null) : undefined} />
      ) : page === "review" && reviewing ? (
        <ReviewView cards={reviewing.cards} nextAt={nextDue(nb)} t={t} lang={lang}
          onAnswer={(key, knew) => changeNb((n) => review(n, key, knew))}
          onClose={() => { setPage(reviewing.from); setReviewing(null); }} />
      ) : page === "journey" ? (
        <Journey progress={progress} week={weekFrom(history)} focus={focus} due={due.length} t={t} lang={lang}
          plan={{ stored: plan, status, state: planState, onRefresh: () => { planFailed.current = false; void writePlan(history, level, targets); } }}
          archive={{ history, mistakes, nb, onHide: (k, v) => changeNb((n) => setHidden(n, k, v)), onOpen: setOpen,
            onClear: () => { clearHistory(); setHistory([]); clearNotebook(); setNb(emptyNotebook()); savePlan(null); setPlan(null); clearMemory(); setMemory(memoryFrom([])); planFailed.current = false; } }}
          memory={memory} onMemory={changeMemory}
          onReview={() => startReview("journey")}
          onPractice={(f) => { setNotice(null); setFocusRun(f); void call.start({ mode: "free", level, targets, goal: goalOf(f), chosen: true, learner }); }}
          onBack={() => setPage("home")} />
      ) : (
        <main className="flex flex-1 flex-col">
          <section className="pt-4 text-center">
            <h1 className="text-3xl font-bold text-balance">{t.title}</h1>
            <p className="mt-2 text-soft">{t.sub}</p>
            {progress
              ? <HomeLevel p={progress} t={t} lang={lang} onOpen={openJourney}
                  review={due.length} onReview={() => startReview("home")}
                  focus={focus ? (lang === "ar" ? <Ar as="span" text={focus.titleAr} className="truncate font-bold" /> : <span className="truncate font-bold">{focus.titleEn}</span>) : undefined} />
              : <>
                <p className="mx-auto mt-5 max-w-sm text-sm text-soft">{t.noLevelYet}</p>
                {due.length > 0 && <div className="mx-auto mt-3 max-w-sm overflow-hidden rounded-2xl bg-card"><ReviewRow n={due.length} t={t} lang={lang} onClick={() => startReview("home")} /></div>}
              </>}
            <button onClick={startCall}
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
            <button onClick={openJourney} className="mt-10 flex min-h-14 w-full items-center justify-between gap-4 rounded-2xl bg-card px-4 text-start">
              <span className="font-bold">📈 {t.journey}</span>
              <span aria-hidden className="text-xl text-soft">{lang === "ar" ? "‹" : "›"}</span>
            </button>
          )}
          <p className="mt-auto pt-10 text-center text-xs text-soft">{t.privacy}</p>
        </main>
      )}
    </div>
  );
}

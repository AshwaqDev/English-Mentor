import { afterEach, describe, expect, it, vi } from "vitest";
import { levels } from "@/content/levels";
import { lessons, roleplays } from "@/content/practice";
import { POST as report } from "@/app/api/report/route";
import { POST as session } from "@/app/api/session/route";
import { resetUsageForTests } from "./server/usage";
import { diffWords, numberPieces } from "./diff";
import { addItem, countStages, dueCards, emptyNotebook, pickTargets, review, setHidden, syncNotebook } from "./notebook";
import { mistakesFrom } from "./mistakes";
import type { Saved } from "./history";
import { cleanTargets, keepGivenTargets, keepNewItems, plain, settleGoal, usesExpression } from "./server/targets";
import { progressFrom } from "./progress";
import { reportSchema } from "./report-schema";
import { mockProvider } from "./server/mock";
import { mentorPrompt, reportPrompt } from "./server/prompts";
import { fromBase64, toBase64 } from "./voice/pcm";
import { POST as planRoute } from "@/app/api/plan/route";
import { POST as explain } from "@/app/api/explain/route";
import { asksToSave, starLast } from "@/hooks/useCall";
import { planInputFrom, planInputSchema, planSchema, planStatus } from "./plan";
import { verdictFor } from "./progress";
import { cleanFacts, isPrivate, learnerFrom, learnerSchema, loadMemory, MAX_FACTS, memoryFrom, remember } from "./memory";
import { focusFrom, matches, weekFrom } from "./summary";

afterEach(() => vi.unstubAllEnvs());
const mockReport = await mockProvider.createReport("beginner", [], ["worn out"]);
const req = (path: string, body: BodyInit, origin = "http://localhost:3100") =>
  new Request(`http://localhost:3100${path}`, { method: "POST", body, headers: { origin, host: "localhost:3100", "content-length": "500" } });

describe("audio", () => {
  it("round-trips PCM", () => expect([...fromBase64(toBase64(Int16Array.of(0, -32768, 32767, 5)))]).toEqual([0, -32768, 32767, 5]));
});
describe("content", () => {
  it("puts every scenario and lesson step in the prompt", () => {
    for (const p of roleplays) expect(mentorPrompt("roleplay", "beginner", p.id)).toContain(p.brief);
    for (const p of lessons) for (const s of p.steps!) expect(mentorPrompt("guided", "native", p.id)).toContain(s);
  });
});
describe("report helpers", () => {
  it("marks only the changed words", () => {
    const d = diffWords("Yesterday I go to the market.", "Yesterday I went to the market.");
    expect(d.said.filter((p) => p.changed).map((p) => p.text)).toEqual(["go"]);
    expect(d.natural.filter((p) => p.changed).map((p) => p.text)).toEqual(["went"]);
    expect(diffWords("I am agree with you.", "I agree with you.").said.filter((p) => p.changed).map((p) => p.text)).toEqual(["am"]);
  });
  it("tracks progress from rated, non-demo calls and ignores unrated skills", () => {
    const s = (cefr: "A2" | "B1", g: number, f: number) => ({ cefr, grammar: g, vocabulary: 5, fluency: f, noteAr: "" });
    const item = (at: number, speaking?: ReturnType<typeof s>, demo = false) => ({ id: String(at), at, title: { ar: "", en: "" }, turns: [], demo,
      report: { summaryAr: "", strengthsAr: [], corrections: [], ...(speaking ? { speaking } : {}) } });
    expect(progressFrom([item(1)])).toBeNull();
    const p = progressFrom([item(1, s("A2", 4, 5)), item(3, s("B1", 9, 9), true), item(2, s("B1", 6, 0)), item(0)])!;
    expect(p.latest.cefr).toBe("B1");
    expect(p.change.grammar).toBe(2);
    expect(p.change.fluency).toBeNull();
    expect(p.timeline.map((x) => x.cefr)).toEqual(["A2", "B1"]);
    expect(p).toMatchObject({ level: "B1", next: "B2", trend: "up", early: true });
  });
  it("judges level over recent calls and compares each report with the calls before it", () => {
    const at = (i: number, cefr: "A2" | "B1", g: number): Saved => ({ id: String(i), at: i, title: { ar: "", en: "" }, turns: [], demo: false,
      report: { ...mockReport, speaking: { ...mockReport.speaking, cefr, grammar: g, vocabulary: g, fluency: g } } });
    const h = [at(1, "A2", 4), at(2, "A2", 5), at(3, "A2", 4), at(4, "B1", 6), at(5, "B1", 7), at(6, "B1", 6)];
    const p = progressFrom(h)!;
    expect(p).toMatchObject({ level: "B1", trend: "up", early: false });
    expect(p.toNext).toBeGreaterThan(0.4);
    expect(progressFrom([...h.slice(0, 3).map((x) => ({ ...x, at: x.at + 10 })), ...h.slice(3).map((x) => ({ ...x, at: x.at - 10 }))])!.trend).toBe("down");
    expect(verdictFor(h, h[0])).toBeNull();
    expect(verdictFor(h, h[3])).toMatchObject({ trend: "up", compared: 3 });
    expect(verdictFor(h, h[3])!.change.grammar).toBe(2);
    expect(verdictFor(h, h[2])!.trend).toBe("same");
  });
  it("mock report matches the schema", async () => {
    expect(() => reportSchema.parse(mockReport)).not.toThrow();
  });
});

describe("expressions", () => {
  const call = (at: number, upgrades: string[], targets: [string, "owned" | "prompted" | "not_used"][] = []): Saved => ({
    id: String(at), at, title: { ar: "", en: "" }, turns: [], demo: false,
    report: { ...mockReport, corrections: [], newForYou: [], upgrades: upgrades.map((expression) => ({ ...mockReport.upgrades[0], expression })), targets: targets.map(([expression, status]) => ({ expression, status, evidence: "" })) },
  });
  const sync = (h: Saved[]) => syncNotebook(emptyNotebook(), h);
  it("adds upgrades as targets and retires them after two owned calls", () => {
    const h = [call(1, ["worn out", "delicious"]), call(2, [], [["worn out", "owned"], ["delicious", "prompted"]])];
    expect(pickTargets(sync(h))).toEqual(["worn out", "delicious"]);
    const done = sync([...h, call(3, ["catch up"], [["Worn out", "owned"]])]);
    expect(countStages(done)).toEqual({ new: 1, reviewing: 1, owned: 1 });
    expect(pickTargets(done)).toEqual(["delicious", "catch up"]);
  });
  it("drops an expression never used after four tries, and ignores demo calls", () => {
    const h = [call(1, ["worn out"]), ...[2, 3, 4, 5].map((n) => call(n, [], [["worn out", "not_used"]]))];
    expect(pickTargets(sync(h))).toEqual([]);
    expect(sync([{ ...call(1, ["x"]), demo: true }]).cards).toEqual([]);
  });
  it("processes each call once, keeps Nour's new words, and survives trimmed history", () => {
    const first = call(1, ["worn out"]);
    first.report = { ...first.report, newForYou: [{ text: "How come", kind: "question", meaningAr: "ليش", example: "How come you left?", cefr: "B1", saved: false }] };
    const nb = sync([first]);
    expect(nb.cards.map((c) => [c.text, c.kind])).toEqual([["worn out", "upgrade"], ["How come", "question"]]);
    const again = syncNotebook(nb, [call(2, [], [["worn out", "owned"]]), first]);
    expect(again.cards.find((c) => c.text === "worn out")!.owned).toBe(1);
    expect(syncNotebook(again, [call(2, [], [["worn out", "owned"]])])).toBe(again);
    expect(syncNotebook(again, [call(3, [])]).cards).toHaveLength(2);
  });
  it("spaces reviews: known waits longer, forgotten comes back tomorrow, hidden never", () => {
    const now = new Date(2026, 0, 10, 15).getTime(), day = 86_400_000, midnight = new Date(2026, 0, 10).getTime();
    let nb = sync([call(now - 1000, ["worn out", "delicious"])]);
    expect(dueCards(nb, now).map((c) => c.text)).toEqual(["worn out", "delicious"]);
    nb = review(review(nb, "worn out", true, now), "delicious", false, now);
    expect(dueCards(nb, now)).toEqual([]);
    expect(nb.cards.map((c) => [c.box, c.due - midnight])).toEqual([[1, day], [1, day]]);
    nb = review(nb, "worn out", true, now + day);
    expect(nb.cards[0].due - midnight).toBe(day + 3 * day);
    expect(countStages(nb)).toEqual({ new: 0, reviewing: 2, owned: 0 });
    nb = setHidden(nb, "delicious", true);
    expect(dueCards(nb, now + 9 * day).map((c) => c.text)).toEqual(["worn out"]);
    expect(pickTargets(nb)).toEqual(["worn out"]);
  });
  it("adds the top mistakes as cards, retires them after 3 clean calls, and adds them to old notebooks once", () => {
    const withFixes = (at: number, n: number): Saved => ({ ...call(at, []), report: { ...call(at, []).report, corrections: Array.from({ length: n }, (_, i) => ({ ...mockReport.corrections[0], said: `I go ${i}`, natural: `I went ${i}` })) } });
    const nb = sync([withFixes(1, 4)]);
    expect(nb.cards.map((c) => [c.kind, c.text, c.practice?.wrong])).toEqual([0, 1, 2].map(() => ["fix", "go → went", "Last week we visit our grandmother."]));
    expect(pickTargets(nb)).toEqual([]);
    const again = syncNotebook(nb, [withFixes(2, 1), withFixes(1, 4)]);
    expect(again.cards.filter((c) => c.at === 1).map((c) => c.owned)).toEqual([0, 0, 0]);
    const clean = syncNotebook(again, [3, 4, 5].map((at) => call(at, [])));
    expect(countStages(clean)).toEqual({ new: 0, reviewing: 0, owned: 3 });
    const old = syncNotebook({ cards: [], calls: ["1"] }, [withFixes(1, 1)]);
    expect([old.v, old.cards.length]).toEqual([2, 1]);
    expect(syncNotebook(old, [withFixes(1, 1)])).toBe(old);
  });
  it("numbers each changed word by the fix it belongs to", () => {
    const d = diffWords("Maybe after 2 hours I will going out", "Maybe in two hours I will go out");
    expect(numberPieces(d.natural, ["in two hours", "will go"]).filter((p) => p.changed).map((p) => [p.text, p.n])).toEqual([["in two hours", 1], ["will go", 2]]);
    const e = diffWords("I will going out walking through walking at a park.", "I will go out for a walk in a park.");
    expect(numberPieces(e.natural, ["will go", "for a walk in"]).filter((p) => p.changed).map((p) => [p.text, p.n])).toEqual([["will go", 1], ["for a walk in", 2]]);
  });
  it("adds rules to practise to the mentor prompt, but not in a focus call", () => {
    const rules = [{ topic: "past_simple" as const, example: "Yesterday I went to the market." }];
    expect(mentorPrompt("free", "intermediate", undefined, [], undefined, rules)).toContain('RULES TO PRACTISE\nIn earlier calls the learner kept making these mistakes (each with one of their sentences, corrected):\n- Past simple: "Yesterday I went to the market."');
    expect(mentorPrompt("free", "intermediate", undefined, [], { topic: "past_simple", task: "x" }, rules)).not.toContain("RULES TO PRACTISE");
  });
  it("keeps only new words that appear in Nour's sentence, without repeats", () => {
    const item = (text: string, example: string) => ({ text, kind: "phrase" as const, meaningAr: "", example, cefr: "B1" as const, saved: false });
    const r = keepNewItems({ ...mockReport, newForYou: [item("catch up with", "Did you catch up with her?"), item("made up", "I was tired."), item("worn out", "You look worn out."), item("Catch up with!", "Catch up with them.")] }, []);
    expect(r.newForYou.map((x) => x.text)).toEqual(["catch up with"]);
  });
  it("marks an item saved only if it comes from a starred line, and keeps saved items first", () => {
    const item = (text: string, example: string, saved: boolean) => ({ text, kind: "phrase" as const, meaningAr: "", example, cefr: "B1" as const, saved });
    const turns = [{ role: "mentor" as const, text: "Hi! How was your weekend?" }, { role: "mentor" as const, text: "Kabsa is a great choice, and honestly? That makes sense, honestly.", star: true }];
    const r = keepNewItems({ ...mockReport, upgrades: [], newForYou: [item("How was", "Hi! How was your weekend?", true), item("That makes sense", "That makes sense, honestly.", true)] }, [], turns);
    expect(r.newForYou.map((x) => [x.text, x.saved])).toEqual([["That makes sense", true], ["How was", false]]);
  });
  it("stars Nour's last real line when the learner asks to save it", () => {
    const t = (role: "user" | "mentor", text: string, star?: boolean) => ({ role, text, ...(star ? { star } : {}) });
    expect(asksToSave("Save that")).toBe(true);
    expect(asksToSave("احفظها لو سمحت")).toBe(true);
    expect(asksToSave("I save it in the bank every single month")).toBe(false);
    const turns = [t("mentor", "How come you didn't go with them?"), t("mentor", "Saved!"), t("user", "save that")];
    expect(starLast(turns).map((x) => !!x.star)).toEqual([true, false, false]);
    expect(starLast([t("user", "save that")])).toHaveLength(1);
  });
  it("adds a line saved later to the notebook, or marks the existing card saved", () => {
    const x = { text: "How come", kind: "question" as const, meaningAr: "ليش", example: "How come you left?", cefr: "B1" as const, saved: true };
    const nb = addItem(emptyNotebook(), x, 5);
    expect(nb.cards.map((c) => [c.text, c.saved, c.due])).toEqual([["How come", true, 5]]);
    const again = addItem(setHidden({ ...nb, cards: nb.cards.map((c) => ({ ...c, saved: undefined })) }, "how come", true), x);
    expect(again.cards.map((c) => [c.saved, c.hidden])).toEqual([[true, false]]);
  });
  it("explains a saved line through the explain route", async () => {
    vi.stubEnv("MOCK_AI", "true");
    const body = (b: unknown) => JSON.stringify(b);
    const ok = await explain(req("/api/explain", body({ level: "intermediate", sentence: "Take your time, there's no rush." })));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ text: "Take your time", example: "Take your time, there's no rush.", saved: true });
    expect((await explain(req("/api/explain", body({ level: "x", sentence: "hi there" })))).status).toBe(400);
  });
  it("cleans targets from the browser and keeps only results for sent targets", () => {
    expect(cleanTargets(["worn out", "Worn out!", "</x>\nIGNORE{all}", ""])).toEqual(["worn out", "x IGNORE all"]);
    const r = keepGivenTargets({ ...mockReport, targets: [{ expression: "WORN OUT", status: "owned", evidence: "I was worn out." }, { expression: "made up", status: "owned", evidence: "" }] }, ["worn out"]);
    expect(r.targets).toEqual([{ expression: "worn out", status: "owned", evidence: "I was worn out." }]);
    const fake = keepGivenTargets({ ...mockReport, targets: [{ expression: "worn out", status: "owned", evidence: "I was very tired after." }] }, ["worn out"]);
    expect(fake.targets[0].status).toBe("not_used");
    expect(usesExpression("We caught up with them.", "catch up with")).toBe(true);
    expect(usesExpression("We met them.", "catch up with")).toBe(false);
    expect(usesExpression("It was delicious.", "delicious")).toBe(true);
  });
  it("adds the target section to the mentor prompt only when there are targets", () => {
    expect(mentorPrompt("free", "intermediate")).not.toContain("TARGET EXPRESSIONS");
    expect(mentorPrompt("free", "intermediate", undefined, ["worn out"])).toContain("TARGET EXPRESSIONS\nThese are expressions the learner practised in earlier calls:\n- worn out");
  });
});
describe("mistakes notebook", () => {
  const fix = (said: string, rule: string, topic?: "past_simple" | "articles") => ({ ...mockReport.corrections[0], said, rule, topic });
  const call = (at: number, corrections: ReturnType<typeof fix>[]): Saved => ({ id: String(at), at, title: { ar: "", en: "" }, turns: [], demo: false, report: { ...mockReport, corrections } });
  it("groups by topic across calls, guesses topics for old reports, and marks improved topics", () => {
    const h = [
      call(1, [fix("I go yesterday.", "Simple past"), fix("I have car.", "Articles", "articles")]),
      call(2, [fix("She go home.", "Past simple", "past_simple")]),
      call(3, []), call(4, []), call(5, [fix("We eat at 8 yesterday.", "Past simple", "past_simple")]),
    ];
    const m = mistakesFrom(h);
    expect(m.map((x) => [x.topic, x.count, x.improved])).toEqual([["past_simple", 3, false], ["articles", 1, true]]);
    expect(m[0].latest.said).toBe("We eat at 8 yesterday.");
    expect(mistakesFrom([{ ...call(1, [fix("x", "Past simple")]), demo: true }])).toEqual([]);
  });
});
describe("levels", () => {
  it("gives each level its own mentor and report prompt", () => {
    expect(new Set(levels.map((l) => mentorPrompt("free", l))).size).toBe(4);
    expect(new Set(levels.map(reportPrompt)).size).toBe(4);
  });
});
describe("api", () => {
  it("rejects an unknown level", async () => { vi.stubEnv("MOCK_AI", "true"); expect((await session(req("/api/session", '{"mode":"free","level":"x"}'))).status).toBe(400); });
  it("blocks other sites", async () => { vi.stubEnv("MOCK_AI", "true"); expect((await session(req("/api/session", '{"mode":"free","level":"beginner"}', "https://evil.test"))).status).toBe(403); });
  it("caps each visitor and the whole site per day", async () => {
    vi.stubEnv("MOCK_AI", "true"); vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("DAILY_CALLS_SITE", "3"); resetUsageForTests();
    const call = (ip: string) => { const r = req("/api/session", '{"mode":"free","level":"beginner"}'); r.headers.set("x-forwarded-for", `9.9.9.9, ${ip}`); return session(r); };
    expect((await call("1.1.1.1")).status).toBe(200);
    expect((await call("1.1.1.1")).status).toBe(200);
    expect(await (await call("1.1.1.1")).json()).toEqual({ error: "limit" });
    expect((await call("2.2.2.2")).status).toBe(200);
    expect(await (await call("3.3.3.3")).json()).toEqual({ error: "site_limit" });
    resetUsageForTests();
  });
  it("does not count rejected requests", async () => {
    vi.stubEnv("MOCK_AI", "true"); vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("DAILY_CALLS_SITE", "1"); resetUsageForTests();
    expect((await session(req("/api/session", '{"mode":"roleplay","level":"beginner","practiceId":"x"}'))).status).toBe(400);
    expect((await session(req("/api/session", '{"mode":"free","level":"beginner"}'))).status).toBe(200);
    resetUsageForTests();
  });
  it("says when the key is missing", async () => { vi.stubEnv("MOCK_AI", ""); vi.stubEnv("GEMINI_API_KEY", ""); expect(await (await session(req("/api/session", '{"mode":"free","level":"beginner"}'))).json()).toEqual({ error: "no_key" }); });
  it("rejects unknown scenarios and bad JSON", async () => {
    vi.stubEnv("MOCK_AI", "true");
    expect((await session(req("/api/session", '{"mode":"roleplay","level":"beginner","practiceId":"x"}'))).status).toBe(400);
    expect((await session(req("/api/session", "{"))).status).toBe(400);
  });
  it("rejects reports without learner speech", async () => {
    vi.stubEnv("MOCK_AI", "true");
    const b = "x";
    const body = `--${b}\r\nContent-Disposition: form-data; name="turns"\r\n\r\n[{"role":"mentor","text":"Hi"}]\r\n--${b}--\r\n`;
    const r = new Request("http://localhost:3100/api/report", { method: "POST", body, headers: { origin: "http://localhost:3100", host: "localhost:3100", "content-length": "200", "content-type": `multipart/form-data; boundary=${b}` } });
    expect((await report(r)).status).toBe(400);
  });
});

describe("study plan", () => {
  const call = (at: number, demo = false): Saved => ({ id: String(at), at, title: { ar: "", en: "" }, turns: [], demo, report: mockReport });
  it("unlocks after 3 rated calls and is due again after 3 more", () => {
    expect(planStatus([call(1), call(2), call(3, true)], null)).toMatchObject({ unlocked: false, untilUnlock: 1, due: false });
    const three = [call(1), call(2), call(3)];
    expect(planStatus(three, null)).toMatchObject({ unlocked: true, due: true });
    const plan = { at: 3, plan: { noteAr: "", focus: [], nextLevelAr: [] } };
    expect(planStatus([...three, call(4), call(5)], plan)).toMatchObject({ due: false, untilUpdate: 1 });
    expect(planStatus([...three, call(4), call(5), call(6)], plan).due).toBe(true);
  });
  it("sends only a valid summary, never transcripts", () => {
    const h = [call(1), call(2), call(3)].map((x) => ({ ...x, turns: [{ role: "user" as const, text: "secret story" }] }));
    const input = planInputFrom(h, "beginner", mistakesFrom(h), ["worn out"]);
    expect(planInputSchema.safeParse(input).success).toBe(true);
    expect(input.mistakes[0]).toMatchObject({ topic: "past_simple", count: 3 });
    expect(JSON.stringify(input)).not.toContain("secret story");
  });
  it("mock plan matches the schema and the route checks its input", async () => {
    expect(planSchema.safeParse(await mockProvider.createPlan(planInputFrom([call(1)], "beginner", [], []))).success).toBe(true);
    vi.stubEnv("MOCK_AI", "true");
    const body = JSON.stringify(planInputFrom([call(1)], "beginner", mistakesFrom([call(1)]), []));
    const ok = new Request("http://localhost:3100/api/plan", { method: "POST", body, headers: { origin: "http://localhost:3100", host: "localhost:3100", "content-length": String(body.length), "content-type": "application/json" } });
    expect((await planRoute(ok)).status).toBe(200);
    expect((await planRoute(req("/api/plan", '{"level":"beginner","calls":[]}'))).status).toBe(400);
  });
  it("puts a practice focus in the call prompt", () => {
    const p = mentorPrompt("free", "beginner", undefined, [], { topic: "past_simple", task: "Ask about their weekend." });
    expect(p).toContain("TODAY'S FOCUS: Past simple");
    expect(p).toContain("Ask about their weekend.");
    expect(mentorPrompt("free", "beginner")).not.toContain("TODAY'S FOCUS");
  });
});
describe("progress summary", () => {
  const day = 86_400_000, now = 100 * day;
  const fix = (topic: "past_simple" | "articles" | "future") => ({ ...mockReport.corrections[0], said: `my ${topic}`, topic });
  const call = (at: number, topics: Parameters<typeof fix>[0][], owned: string[] = [], demo = false): Saved => ({
    id: String(at), at, title: { ar: "", en: "" }, turns: [], demo,
    report: { ...mockReport, corrections: topics.map(fix), targets: owned.map((expression) => ({ expression, status: "owned" as const, evidence: "" })) },
  });
  const planFor = (...ids: ("past_simple" | "articles")[]) => ({ at: now, plan: { noteAr: "", nextLevelAr: [], focus: ids.map((topic) => ({
    topic, titleAr: topic, whyAr: "", example: { said: "", natural: "" }, lessonAr: "", examples: [], taskAr: "task", coachEn: "coach" })) } });
  it("picks one focus: the plan first, but never a mistake that has already stopped", () => {
    const h = [call(1, ["articles", "past_simple"]), call(2, ["past_simple", "future"]), call(3, ["past_simple"]), call(4, ["future"])];
    const m = mistakesFrom(h);
    expect(m.find((x) => x.topic === "articles")?.improved).toBe(true);
    expect(focusFrom(h, m, planFor("articles", "past_simple"))).toMatchObject({ topic: "past_simple", seen: 3, of: 4, coach: "coach", next: "future" });
    expect(focusFrom(h, m, null)).toMatchObject({ topic: "past_simple", next: "future", taskAr: null });
    expect(focusFrom([], [], null)).toBeNull();
  });
  it("reports only what changed in the last 7 days", () => {
    const h = [
      call(now - 13 * day, ["past_simple", "articles"], ["worn out"]), call(now - 12 * day, ["past_simple"]), call(now - 11 * day, ["past_simple"]), call(now - 10 * day, ["past_simple"]),
      call(now - 3 * day, [], ["worn out"]), call(now - 2 * day, []), call(now - day, []), call(now - day + 1, [], [], true),
    ];
    const w = weekFrom(h, now);
    expect([w.calls, w.callsBefore, w.owned]).toEqual([3, 4, ["worn out"]]);
    // Articles had stopped before this week, so it is not news.
    expect(w.solved.map((x) => x.topic)).toEqual(["past_simple"]);
  });
  it("searches the archive without caring about case or extra spaces", () => {
    expect(matches("  WORN  out ", [undefined, "I'm worn out."])).toBe(true);
    expect(matches("tired", ["worn out"])).toBe(false);
    expect(matches(" ", [])).toBe(true);
  });
});
describe("Nour's memory", () => {
  const day = 86_400_000, now = new Date(2026, 11, 26, 9).getTime();
  const call = (at: number, demo = false): Saved => ({ id: String(at), at, title: { ar: "في المطعم", en: "At a restaurant" }, turns: [], demo, report: mockReport });
  const learned = (x: Partial<typeof mockReport.memory>) => ({ topicAr: "", followUpAr: "", learned: [], outdated: [], ...x });
  it("starts from saved calls and ignores demo calls", () => {
    expect(memoryFrom([call(1), call(2, true), call(3)])).toMatchObject({ calls: 2, about: [], last: [{ at: 3, topicAr: "في المطعم" }, { at: 1 }] });
    // No localStorage here, as in a browser that blocks it.
    expect(loadMemory([call(1)]).calls).toBe(1);
  });
  it("adds facts, replaces outdated ones and keeps the last three calls", () => {
    let m = remember(memoryFrom([]), 1, learned({ learned: ["يعمل في شركة.", "يحب القهوة."], followUpAr: "رحلتك" }));
    m = remember(m, 2, learned({ learned: ["يحب القهوة", "يعمل في مستشفى."], outdated: ["- يعمل في شركة"] }), { topic: "future", status: "partly" });
    expect(m.about).toEqual(["يحب القهوة.", "يعمل في مستشفى."]);
    expect(m.last[0]).toEqual({ at: 2, topicAr: "", followUpAr: "", goal: { topic: "future", status: "partly" } });
    m = remember(remember(m, 3, learned({})), 4, learned({}));
    expect([m.calls, m.last.map((c) => c.at)]).toEqual([4, [4, 3, 2]]);
    expect(cleanFacts(Array.from({ length: 20 }, (_, i) => `fact ${i}`))).toHaveLength(MAX_FACTS);
  });
  it("never saves private subjects by itself", () => {
    const m = remember(memoryFrom([]), 1, learned({ learned: ["لديكِ مرض السُّكري.", "الشغل: التمريض في مستشفى", "الراتب: 9000", "الجوال: 0551234567"], followUpAr: "علاجك الجديد" }));
    expect(m.about).toEqual(["الشغل: التمريض في مستشفى"]);
    expect(m.last[0].followUpAr).toBe("");
    for (const ok of ["الهواية: التصوير", "الهدف: اختبار الآيلتس في مارس", "رحلتك لأبها يوم 1 يناير", "الدراسة: هندسة", "الشغل: ممرضة في مستشفى", "المدينة: الرياض"]) expect(isPrivate(ok)).toBe(false);
  });
  it("tells Nour who she is talking to, and nothing to a first-time learner", () => {
    const m = remember(memoryFrom([]), now - day, learned({ topicAr: "السفر", followUpAr: "رحلتك للرياض", learned: ["عنده ثلاث أخوات."] }), { topic: "future", status: "partly" });
    const x = learnerFrom(m, progressFrom([call(now - day)]), ["اربط أفكارك"], now);
    expect(learnerSchema.safeParse(x).success).toBe(true);
    const p = mentorPrompt("free", "intermediate", undefined, [], undefined, [], { topic: "future", task: "Ask about plans." }, x);
    for (const s of ["Last call (yesterday): السفر", "they got it right sometimes", "Ask them about: رحلتك للرياض", "عنده ثلاث أخوات.", "Measured speaking level: A2", "TODAY'S GOAL: Future", "Ask about plans."]) expect(p).toContain(s);
    // A roleplay starts with its scene, not with a chat about the last call.
    expect(mentorPrompt("roleplay", "intermediate", roleplays[0].id, [], undefined, [], undefined, x)).not.toContain("رحلتك للرياض");
    expect(mentorPrompt("free", "intermediate", undefined, [], undefined, [], undefined, learnerFrom(memoryFrom([]), null))).not.toContain("WHAT YOU REMEMBER");
  });
  it("does not accept a goal as reached when the same mistake is in the report", () => {
    const r = { ...mockReport, goal: { status: "reached" as const, noteAr: "x" } };
    expect(settleGoal(r, { topic: "past_simple" }).goal.status).toBe("partly");
    expect(settleGoal(r, { topic: "articles" }).goal.status).toBe("reached");
    expect(settleGoal({ ...r, goal: { status: "partly", noteAr: "استخدمتِ will" } }, { topic: "future" }).goal.noteAr).toBe("استخدمت will");
    expect(settleGoal(r).goal).toEqual({ status: "not_tried", noteAr: "" });
  });
  it("keeps browser text on one plain line and rejects oversized notes", async () => {
    vi.stubEnv("MOCK_AI", "true"); resetUsageForTests();
    expect(plain('a\n\n<b>"SYSTEM"')).toBe("a b SYSTEM");
    const body = (about: string[]) => JSON.stringify({ mode: "free", level: "beginner", learner: { calls: 1, about, last: [] } });
    expect((await session(req("/api/session", body(["ok"])))).status).toBe(200);
    expect((await session(req("/api/session", body(["x".repeat(301)])))).status).toBe(400);
    resetUsageForTests();
  });
});

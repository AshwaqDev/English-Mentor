import { afterEach, describe, expect, it, vi } from "vitest";
import { levels } from "@/content/levels";
import { lessons, roleplays } from "@/content/practice";
import { POST as report } from "@/app/api/report/route";
import { POST as session } from "@/app/api/session/route";
import { resetUsageForTests } from "./server/usage";
import { diffWords } from "./diff";
import { expressionsFrom } from "./expressions";
import { mistakesFrom } from "./mistakes";
import type { Saved } from "./history";
import { cleanTargets, keepGivenTargets, usesExpression } from "./server/targets";
import { progressFrom } from "./progress";
import { reportSchema } from "./report-schema";
import { mockProvider } from "./server/mock";
import { mentorPrompt, reportPrompt } from "./server/prompts";
import { SpeechRecorder, fromBase64, toBase64 } from "./voice/pcm";

afterEach(() => vi.unstubAllEnvs());
const mockReport = await mockProvider.createReport("beginner", [], null, ["worn out"]);
const req = (path: string, body: BodyInit, origin = "http://localhost:3100") =>
  new Request(`http://localhost:3100${path}`, { method: "POST", body, headers: { origin, host: "localhost:3100", "content-length": "500" } });
const chunk = (v: number) => new Int16Array(640).fill(v);

describe("audio", () => {
  it("round-trips PCM", () => expect([...fromBase64(toBase64(Int16Array.of(0, -32768, 32767, 5)))]).toEqual([0, -32768, 32767, 5]));
  it("drops long silence but keeps padding round speech", async () => {
    const r = new SpeechRecorder(1e6);
    for (let i = 0; i < 100; i++) r.push(chunk(0), 0);
    expect(r.wav(16000)).toBeNull();
    r.push(chunk(9), 0.5);
    for (let i = 0; i < 100; i++) r.push(chunk(0), 0);
    const wav = new DataView(await r.wav(16000)!.arrayBuffer());
    expect(wav.byteLength).toBe(44 + (8 + 1 + 12) * 1280);
    expect(wav.getUint32(40, true)).toBe(wav.byteLength - 44);
  });
  it("never exceeds its cap", () => {
    const r = new SpeechRecorder(3000);
    for (let i = 0; i < 50; i++) r.push(chunk(9), 0.5);
    expect(r.wav(16000)!.size).toBeLessThanOrEqual(3044);
  });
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
    const s = (cefr: "A2" | "B1", g: number, f: number) => ({ cefr, grammar: g, vocabulary: 5, fluency: f, pronunciation: 5, noteAr: "" });
    const item = (at: number, speaking?: ReturnType<typeof s>, demo = false) => ({ id: String(at), at, title: { ar: "", en: "" }, turns: [], demo,
      report: { summaryAr: "", strengthsAr: [], corrections: [], pronunciation: [], ...(speaking ? { speaking } : {}) } });
    expect(progressFrom([item(1)])).toBeNull();
    const p = progressFrom([item(1, s("A2", 4, 5)), item(3, s("B1", 9, 9), true), item(2, s("B1", 6, 0)), item(0)])!;
    expect(p.latest.cefr).toBe("B1");
    expect(p.change.grammar).toBe(2);
    expect(p.change.fluency).toBeNull();
    expect(p.timeline.map((x) => x.cefr)).toEqual(["A2", "B1"]);
  });
  it("mock report matches the schema", async () => {
    expect(() => reportSchema.parse(mockReport)).not.toThrow();
  });
});

describe("expressions", () => {
  const call = (at: number, upgrades: string[], targets: [string, "owned" | "prompted" | "not_used"][] = []): Saved => ({
    id: String(at), at, title: { ar: "", en: "" }, turns: [], demo: false,
    report: { ...mockReport, upgrades: upgrades.map((expression) => ({ ...mockReport.upgrades[0], expression })), targets: targets.map(([expression, status]) => ({ expression, status, evidence: "" })) },
  });
  it("adds upgrades as targets and retires them after two owned calls", () => {
    const h = [call(1, ["worn out", "delicious"]), call(2, [], [["worn out", "owned"], ["delicious", "prompted"]])];
    expect(expressionsFrom(h).active.map((e) => e.text)).toEqual(["worn out", "delicious"]);
    const done = expressionsFrom([...h, call(3, ["catch up"], [["Worn out", "owned"]])]);
    expect(done.mastered.map((e) => e.text)).toEqual(["worn out"]);
    expect(done.active.map((e) => e.text)).toEqual(["delicious", "catch up"]);
  });
  it("drops an expression never used after four tries, and ignores demo calls", () => {
    const h = [call(1, ["worn out"]), ...[2, 3, 4, 5].map((n) => call(n, [], [["worn out", "not_used"]]))];
    expect(expressionsFrom(h).active).toEqual([]);
    expect(expressionsFrom([{ ...call(1, ["x"]), demo: true }]).active).toEqual([]);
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

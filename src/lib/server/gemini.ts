import { ApiError, EndSensitivity, GoogleGenAI, Modality, ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { topics } from "@/content/topics";
import { CALL_SECONDS } from "../limits";
import { newItemSchema, reportSchema } from "../report-schema";
import { planSchema } from "../plan";
import { explainPrompt, planPrompt, reportPrompt } from "./prompts";
import { ProviderBusyError } from "./errors";
import type { AiProvider } from "./provider";

// All attempts together stay inside the browser's 110-second wait.
const ATTEMPT_MS = 60_000;
const TOTAL_MS = 100_000;
/** If the current model has not answered by then, the next one starts alongside it. */
const HEDGE_MS = 15_000;
// gemini-3.6-flash with low thinking writes the report in about 10-15 s; 3.8 took 40-50 s with the same quality.
const reportModels = () => [...new Set(
  (process.env.GEMINI_REPORT_MODEL || "gemini-3.6-flash,gemini-3.8-flash,gemini-3.5-flash-lite").split(",").map((m) => m.trim()).filter(Boolean),
)].slice(0, 3);

// Reused across requests so the HTTPS connection to Google stays warm.
let cached: { key: string; ai: GoogleGenAI } | null = null;
const client = () => {
  const key = process.env.GEMINI_API_KEY ?? "";
  if (cached?.key !== key) cached = { key, ai: new GoogleGenAI({ apiKey: key, httpOptions: { apiVersion: "v1beta" } }) };
  return cached.ai;
};

export const geminiProvider: AiProvider = {
  async createSession(systemInstruction, { pauseMs }) {
    const model = process.env.GEMINI_LIVE_MODEL || "gemini-3.8-live";
    const token = await client().authTokens.create({
      config: {
        uses: 1,
        newSessionExpireTime: new Date(Date.now() + 60_000).toISOString(),
        expireTime: new Date(Date.now() + (CALL_SECONDS + 60) * 1000).toISOString(),
        // Locks model, prompt and voice into the token. Session resumption stays
        // unlocked so the browser can send its own handle when it reconnects.
        lockAdditionalFields: [],
        liveConnectConstraints: {
          model,
          config: {
            responseModalities: [Modality.AUDIO],
            systemInstruction,
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.GEMINI_VOICE || "Aoede" } } },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            // Gemini's default ends a turn at the first short pause, so it talked over
            // learners who stopped to think. Low sensitivity plus a per-level pause fixes that.
            realtimeInputConfig: { automaticActivityDetection: { endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW, silenceDurationMs: pauseMs } },
          },
        },
      },
    });
    if (!token.name) throw new Error("Gemini returned no token");
    return { provider: "gemini", token: token.name, model };
  },

  async createReport(level, turns, targets, context) {
    const transcript = turns.map((t) => `${t.role === "user" ? "LEARNER" : t.star ? "MENTOR ⭐" : "MENTOR"}: ${t.text}`).join("\n");
    const goal = context?.goal, today = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "Asia/Riyadh" }).format(new Date());
    const about = `<today>${today}</today>\n<call_goal>\n${goal ? `${goal.topic === "other" ? "Speaking skill" : topics[goal.topic].en} (topic: ${goal.topic}). ${goal.task}` : "(none)"}\n</call_goal>\n<known_about_learner>\n${context?.about.map((x) => `- ${x}`).join("\n") || "(nothing yet)"}\n</known_about_learner>`;
    const text = `${about}\n<target_expressions>\n${targets.map((x) => `- ${x}`).join("\n") || "(none)"}\n</target_expressions>\n<transcript>\n${transcript}\n</transcript>`;
    return generate("report", reportSchema, reportPrompt(level), text);
  },

  async explain(level, sentence) {
    return generate("explain", newItemSchema, explainPrompt(level), `<sentence>\n${sentence}\n</sentence>`);
  },

  async createPlan(input) {
    return generate("plan", planSchema, planPrompt(input.level), `<learner_data>\n${JSON.stringify(input)}\n</learner_data>`);
  },
};

/**
 * One structured answer from the report models. Google's speed varies a lot under load: if a model
 * is slow, the next one starts alongside it and the first good answer wins; a failure starts the
 * next model straight away.
 */
function generate<T>(label: string, schema: z.ZodType<T>, systemInstruction: string, text: string): Promise<T> {
  const stop = new AbortController();
  const request = (model: string, think: boolean) => client().models.generateContent({
    model,
    contents: [{ role: "user", parts: [{ text }] }],
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseJsonSchema: z.toJSONSchema(schema),
      // Low thinking makes the answer several times faster without losing accuracy.
      ...(think ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      abortSignal: AbortSignal.any([stop.signal, AbortSignal.timeout(ATTEMPT_MS)]),
    },
  });
  const attempt = async (model: string) => {
    let res;
    try { res = await request(model, true); } catch (e) {
      // A model that does not accept a thinking level answers 400; try it once without.
      if (!(e instanceof ApiError && e.status === 400)) throw e;
      res = await request(model, false);
    }
    return schema.parse(JSON.parse(res.text ?? ""));
  };

  const models = reportModels();
  return new Promise((resolve, reject) => {
    let started = 0, settled = 0, done = false, busy = false, last: unknown = new Error(`${label} timed out`);
    const timers: ReturnType<typeof setTimeout>[] = [];
    const finish = (fn: () => void) => { if (done) return; done = true; timers.forEach(clearTimeout); stop.abort(); fn(); };
    const fail = () => finish(() => reject(busy ? new ProviderBusyError() : last));
    const launch = () => {
      if (done || started >= models.length) return;
      const model = models[started++];
      timers.push(setTimeout(launch, HEDGE_MS));
      const t0 = Date.now();
      attempt(model).then((r) => finish(() => { console.info(`${label}: ${model} answered in ${((Date.now() - t0) / 1000).toFixed(1)}s`); resolve(r); }), (e) => {
        settled++;
        if (done) return;
        last = e;
        const status = e instanceof ApiError ? e.status : undefined;
        // Status and type only: messages can contain learner text.
        console.warn(`${label}: ${model} failed (${status ?? (e instanceof Error ? e.name : "unknown")})`);
        // A bad key fails the same way on every model.
        if (status === 401 || status === 403) return finish(() => reject(e));
        if (status === 429 || status === 503) busy = true;
        if (started < models.length) launch();
        else if (settled === started) fail();
      });
    };
    timers.push(setTimeout(fail, TOTAL_MS));
    launch();
  });
}

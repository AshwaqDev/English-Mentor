import { ApiError, GoogleGenAI, Modality } from "@google/genai";
import { z } from "zod";
import { CALL_SECONDS } from "../limits";
import { reportSchema } from "../report-schema";
import { reportPrompt } from "./prompts";
import { ProviderBusyError } from "./errors";
import type { AiProvider } from "./provider";

// Three attempts stay inside the browser's 110-second wait.
const ATTEMPT_MS = 32_000;
const reportModels = () => [...new Set(
  (process.env.GEMINI_REPORT_MODEL || "gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite").split(",").map((m) => m.trim()).filter(Boolean),
)].slice(0, 3);

const client = () => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { apiVersion: "v1beta" } });

export const geminiProvider: AiProvider = {
  async createSession(systemInstruction) {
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
          },
        },
      },
    });
    if (!token.name) throw new Error("Gemini returned no token");
    return { provider: "gemini", token: token.name, model };
  },

  async createReport(level, turns, wav) {
    const transcript = turns.map((t) => `${t.role === "user" ? "LEARNER" : "MENTOR"}: ${t.text}`).join("\n");
    const request = (model: string) => client().models.generateContent({
      model,
      contents: [{ role: "user", parts: [
        { text: `<transcript>\n${transcript}\n</transcript>\n${wav ? "Learner audio follows." : "No audio available."}` },
        ...(wav ? [{ inlineData: { mimeType: "audio/wav", data: Buffer.from(wav).toString("base64") } }] : []),
      ] }],
      config: {
        systemInstruction: reportPrompt(level),
        responseMimeType: "application/json",
        responseJsonSchema: z.toJSONSchema(reportSchema),
        abortSignal: AbortSignal.timeout(ATTEMPT_MS),
      },
    });
    let busy = false;
    let last: unknown;
    for (const model of reportModels()) {
      try {
        return reportSchema.parse(JSON.parse((await request(model)).text ?? ""));
      } catch (e) {
        last = e;
        const status = e instanceof ApiError ? e.status : undefined;
        // Status and type only: messages can contain report text.
        console.warn(`report: ${model} failed (${status ?? (e instanceof Error ? e.name : "unknown")})`);
        // A bad key or malformed request fails the same way on every model.
        if (status === 400 || status === 401 || status === 403) throw e;
        if (status === 429 || status === 503) busy = true;
      }
    }
    throw busy ? new ProviderBusyError() : last;
  },
};

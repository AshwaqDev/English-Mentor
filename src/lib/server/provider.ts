import type { Level } from "@/content/levels";
import type { Report, Turn } from "../report-schema";
import { geminiProvider } from "./gemini";
import { mockProvider } from "./mock";

/** Swap AI vendors by adding another implementation of this interface. */
export interface AiProvider {
  createSession(systemPrompt: string, opts: { pauseMs: number }): Promise<SessionGrant>;
  createReport(level: Level, turns: Turn[], wav: Uint8Array | null, targets: string[]): Promise<Report>;
}
export type SessionGrant = { provider: "gemini"; token: string; model: string } | { provider: "mock" };

export const getProvider = (): AiProvider => (process.env.MOCK_AI === "true" ? mockProvider : geminiProvider);

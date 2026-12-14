import type { Level } from "@/content/levels";
import type { Plan, PlanInput } from "../plan";
import type { NewItem, Report, Turn } from "../report-schema";
import { geminiProvider } from "./gemini";
import { mockProvider } from "./mock";

/** Swap AI vendors by adding another implementation of this interface. */
export interface AiProvider {
  createSession(systemPrompt: string, opts: { pauseMs: number }): Promise<SessionGrant>;
  createReport(level: Level, turns: Turn[], targets: string[]): Promise<Report>;
  createPlan(input: PlanInput): Promise<Plan>;
  /** Picks the part worth learning from one sentence Nour said, with its meaning. */
  explain(level: Level, sentence: string): Promise<NewItem>;
}
export type SessionGrant = { provider: "gemini"; token: string; model: string } | { provider: "mock" };

export const getProvider = (): AiProvider => (process.env.MOCK_AI === "true" ? mockProvider : geminiProvider);

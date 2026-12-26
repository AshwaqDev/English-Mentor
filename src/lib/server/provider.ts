import type { Level } from "@/content/levels";
import type { Topic } from "@/content/topics";
import type { Plan, PlanInput } from "../plan";
import type { NewItem, Report, Turn } from "../report-schema";
import { geminiProvider } from "./gemini";
import { mockProvider } from "./mock";

/** What the report needs to judge the call's goal and update what Nour remembers. */
export interface ReportContext { goal?: { topic: Topic; task: string }; about: string[] }

/** Swap AI vendors by adding another implementation of this interface. */
export interface AiProvider {
  createSession(systemPrompt: string, opts: { pauseMs: number }): Promise<SessionGrant>;
  createReport(level: Level, turns: Turn[], targets: string[], context?: ReportContext): Promise<Report>;
  createPlan(input: PlanInput): Promise<Plan>;
  /** Picks the part worth learning from one sentence Nour said, with its meaning. */
  explain(level: Level, sentence: string): Promise<NewItem>;
}
export type SessionGrant = { provider: "gemini"; token: string; model: string } | { provider: "mock" };

export const getProvider = (): AiProvider => (process.env.MOCK_AI === "true" ? mockProvider : geminiProvider);

import type { SessionGrant, VoiceEvents, VoiceSession } from "./types";

/** Starts downloading the Gemini library early, so Start does not wait for it. */
export function preloadVoice() { void import("./gemini-live").catch(() => {}); }

export async function createVoice(grant: SessionGrant, ev: VoiceEvents): Promise<VoiceSession> {
  if (grant.provider === "mock") return new (await import("./mock")).MockSession(ev);
  return new (await import("./gemini-live")).GeminiLiveSession(grant.token, grant.model, ev);
}

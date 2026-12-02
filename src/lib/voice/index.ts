import type { SessionGrant, VoiceEvents, VoiceSession } from "./types";

export async function createVoice(grant: SessionGrant, ev: VoiceEvents): Promise<VoiceSession> {
  if (grant.provider === "mock") return new (await import("./mock")).MockSession(ev);
  return new (await import("./gemini-live")).GeminiLiveSession(grant.token, grant.model, ev);
}

import type { SessionGrant } from "../server/provider";
export type { SessionGrant };

export interface VoiceEvents {
  onAudio(pcm24k: Int16Array): void;
  onText(role: "user" | "mentor", chunk: string): void;
  onInterrupted(): void;
  onGenerated(): void;
  /** The call cannot continue. */
  onLost(): void;
  onReconnecting(): void;
  onReady(): void;
}
/** The UI only knows this interface; each voice vendor gets one adapter. */
export interface VoiceSession {
  connect(): Promise<void>;
  sendAudio(pcm16k: Int16Array): void;
  sendText(text: string): void;
  /** Tells the model the mic stopped, so it does not wait for more speech. */
  endAudio(): void;
  close(): void;
}

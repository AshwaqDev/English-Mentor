import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from "@google/genai";
import { fromBase64, toBase64 } from "./pcm";
import type { VoiceEvents, VoiceSession } from "./types";

export class GeminiLiveSession implements VoiceSession {
  private session: Session | null = null;
  private handle?: string;
  private closed = false;
  private retries = 0;
  private generation = 0;
  constructor(private token: string, private model: string, private ev: VoiceEvents) {}

  async connect() {
    const gen = ++this.generation;
    const ai = new GoogleGenAI({ apiKey: this.token, httpOptions: { apiVersion: "v1beta" } });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const opening = ai.live.connect({
      model: this.model,
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        sessionResumption: this.handle ? { handle: this.handle } : {},
      },
      callbacks: {
        onmessage: (m) => { if (gen === this.generation && !this.closed) this.handleMessage(m); },
        onerror: () => {},
        onclose: () => { if (gen === this.generation && this.session) void this.recover(); },
      },
    });
    // A socket that opens after we gave up must not stay connected (and billed).
    void opening.then((s) => { if (this.closed || gen !== this.generation) s.close(); }, () => {});
    try {
      const s = await Promise.race([
        opening,
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), 12_000); }),
      ]);
      if (this.closed) throw new Error("closed");
      this.session = s;
    } catch (e) {
      if (gen === this.generation) this.generation++;
      throw e;
    } finally { clearTimeout(timer); }
  }

  private handleMessage(m: LiveServerMessage) {
    if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) this.handle = m.sessionResumptionUpdate.newHandle;
    const c = m.serverContent;
    if (c) {
      if (c.inputTranscription?.text) this.ev.onText("user", c.inputTranscription.text);
      if (c.interrupted) this.ev.onInterrupted();
      for (const p of c.modelTurn?.parts ?? []) if (p.inlineData?.data) this.ev.onAudio(fromBase64(p.inlineData.data));
      if (c.outputTranscription?.text) this.ev.onText("mentor", c.outputTranscription.text);
      if (c.generationComplete || c.turnComplete) this.ev.onGenerated();
    }
    // Server is about to drop this connection: move to a new one now.
    if (m.goAway) void this.recover();
  }

  private async recover() {
    if (this.closed) return;
    const old = this.session;
    this.session = null;
    this.generation++;
    old?.close();
    if (!this.handle || this.retries >= 3) { this.closed = true; this.ev.onLost(); return; }
    this.retries++;
    this.ev.onReconnecting();
    try {
      await new Promise((r) => setTimeout(r, 400 * this.retries));
      if (this.closed) return;
      await this.connect();
      this.ev.onReady();
    } catch { if (!this.closed) void this.recover(); }
  }

  sendAudio(pcm: Int16Array) { this.session?.sendRealtimeInput({ audio: { data: toBase64(pcm), mimeType: "audio/pcm;rate=16000" } }); }
  sendText(text: string) { this.session?.sendRealtimeInput({ text }); }
  endAudio() { this.session?.sendRealtimeInput({ audioStreamEnd: true }); }
  close() { this.closed = true; this.generation++; this.session?.close(); this.session = null; }
}

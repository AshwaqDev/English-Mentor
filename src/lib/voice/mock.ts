import { START_CUE } from "../limits";
import type { VoiceEvents, VoiceSession } from "./types";

/** Demo adapter: fixed lines and a soft tone, no network. Does not understand speech. */
export class MockSession implements VoiceSession {
  private n = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];
  constructor(private ev: VoiceEvents) {}
  async connect() { await new Promise((r) => setTimeout(r, 400)); }
  sendAudio() {}
  endAudio() {}
  sendText(text: string) {
    const lines = ["Nice to hear that! What did you do next?", "Great, you went there with your brother. كلمة «سوق» بالإنجليزي: market. Can you say it in a full sentence?"];
    const line = text === START_CUE ? "Hi! I'm Nour. How was your day?" : lines[this.n++ % lines.length];
    this.later(600, () => {
      this.ev.onAudio(tone(3));
      line.split(/(?<= )/).forEach((w, i) => this.later(i * 120, () => this.ev.onText("mentor", w)));
      this.later(1500, () => this.ev.onGenerated());
    });
  }
  private later(ms: number, f: () => void) { this.timers.push(setTimeout(f, ms)); }
  close() { this.timers.forEach(clearTimeout); }
}
function tone(sec: number) {
  return Int16Array.from({ length: 24000 * sec }, (_, i) => Math.sin(i * 0.06) * 900 * Math.abs(Math.sin(i / 2600)));
}

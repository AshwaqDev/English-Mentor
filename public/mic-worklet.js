// Captures the mic, resamples to 16 kHz mono and posts 40 ms PCM16 chunks with their loudness.
class Mic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.pos = 0; this.sum = 0; this.n = 0;
    this.out = new Int16Array(640); this.len = 0; this.energy = 0;
  }
  process(inputs) {
    const ch = inputs[0][0];
    if (!ch) return true;
    for (const s of ch) {
      this.sum += s; this.n++; this.pos++;
      while (this.pos >= this.ratio) {
        this.pos -= this.ratio;
        const v = Math.max(-1, Math.min(1, this.n ? this.sum / this.n : s));
        this.sum = 0; this.n = 0;
        this.out[this.len++] = v * 32767;
        this.energy += v * v;
        if (this.len === 640) {
          this.port.postMessage({ pcm: this.out, rms: Math.sqrt(this.energy / 640) });
          this.out = new Int16Array(640); this.len = 0; this.energy = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("mic", Mic);

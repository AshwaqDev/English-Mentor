export function toBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
export function fromBase64(b64: string): Int16Array {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length - (s.length % 2));
  for (let i = 0; i < bytes.length; i++) bytes[i] = s.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}
export function toWav(chunks: Int16Array[], rate: number): Blob {
  const size = chunks.reduce((n, c) => n + c.byteLength, 0);
  const v = new DataView(new ArrayBuffer(44));
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + size, true); str(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, size, true);
  return new Blob([v.buffer, ...(chunks as BlobPart[])], { type: "audio/wav" });
}

/** Keeps only voiced audio (plus short padding) so a whole call fits in one report request. */
export class SpeechRecorder {
  private kept: Int16Array[] = [];
  private pre: Int16Array[] = [];
  private tail = 0;
  private bytes = 0;
  constructor(private maxBytes: number, private threshold = 0.01) {}
  push(pcm: Int16Array, rms: number) {
    if (rms >= this.threshold) {
      this.pre.forEach((c) => this.keep(c));
      this.pre = [];
      this.tail = 12;
      this.keep(pcm);
    } else if (this.tail > 0) {
      this.tail--;
      this.keep(pcm);
    } else {
      this.pre.push(pcm);
      if (this.pre.length > 8) this.pre.shift();
    }
  }
  private keep(c: Int16Array) {
    if (this.bytes + c.byteLength > this.maxBytes) return;
    this.kept.push(c);
    this.bytes += c.byteLength;
  }
  wav(rate: number): Blob | null { return this.kept.length ? toWav(this.kept, rate) : null; }
  clear() { this.kept = []; this.pre = []; this.bytes = 0; this.tail = 0; }
}

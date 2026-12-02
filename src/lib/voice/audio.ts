/** Mic capture and gapless playback. Create it inside a tap handler (iPhone requirement). */
export class AudioEngine {
  ctx = new AudioContext();
  private stream?: MediaStream;
  private next = 0;
  private sources = new Set<AudioBufferSourceNode>();
  onDrained: () => void = () => {};

  constructor() { void this.ctx.resume(); }

  async startMic(onChunk: (pcm: Int16Array, rms: number) => void, onStopped: () => void) {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("No mic API", "NotFoundError");
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    if (this.ctx.state === "closed") { stream.getTracks().forEach((t) => t.stop()); return; }
    this.stream = stream;
    await this.ctx.audioWorklet.addModule("/mic-worklet.js");
    const mic = new AudioWorkletNode(this.ctx, "mic", { channelCount: 1, channelCountMode: "explicit" });
    mic.port.onmessage = (e) => onChunk(e.data.pcm, e.data.rms);
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    this.ctx.createMediaStreamSource(stream).connect(mic).connect(mute).connect(this.ctx.destination);
    stream.getAudioTracks()[0].onended = onStopped;
  }

  play(pcm: Int16Array) {
    if (this.ctx.state === "closed" || !pcm.length) return;
    if (this.ctx.state !== "running") void this.ctx.resume();
    const buf = this.ctx.createBuffer(1, pcm.length, 24000);
    const data = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) data[i] = pcm[i] / 32768;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.ctx.destination);
    this.next = Math.max(this.next, this.ctx.currentTime + 0.06);
    src.start(this.next);
    this.next += buf.duration;
    this.sources.add(src);
    src.onended = () => { if (this.sources.delete(src) && !this.sources.size) this.onDrained(); };
  }
  get playing() { return this.sources.size > 0; }

  flush() {
    const old = [...this.sources];
    this.sources.clear();
    old.forEach((s) => s.stop());
    this.next = 0;
  }
  resume() { if (this.ctx.state !== "closed") void this.ctx.resume(); }
  close() {
    this.flush();
    this.stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    if (this.ctx.state !== "closed") void this.ctx.close();
  }
}

// Synthesised sound: sea wash, gulls, a bell for each beacon, soft chimes
// for shards. No audio files — everything is oscillators and filtered noise.
export class SeaAudio {
  constructor() { this.ctx = null; this.muted = false; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Sea: looped noise through a slowly breathing low-pass filter.
    const len = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const white = Math.random() * 2 - 1; last = (last + 0.02 * white) / 1.02; data[i] = last * 3.2; }
    const sea = ctx.createBufferSource(); sea.buffer = buffer; sea.loop = true;
    this.seaFilter = ctx.createBiquadFilter(); this.seaFilter.type = "lowpass"; this.seaFilter.frequency.value = 420;
    this.seaGain = ctx.createGain(); this.seaGain.gain.value = 0.16;
    sea.connect(this.seaFilter).connect(this.seaGain).connect(this.master);
    sea.start();
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.07;
    lfo.connect(lfoGain).connect(this.seaGain.gain); lfo.start();
  }
  tone(freq, dur, gain, type = "sine", slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  chime() { this.tone(1180, 0.7, 0.10); this.tone(1770, 0.9, 0.06, "sine", null, 0.07); }
  bell() {
    for (const [f, g, d] of [[392, 0.22, 3.2], [587, 0.12, 2.4], [784, 0.08, 1.8], [1175, 0.05, 1.2]])
      this.tone(f, d, g, "sine");
  }
  flare() { this.tone(240, 0.45, 0.14, "sawtooth", 90); this.tone(920, 0.3, 0.05, "triangle", 1400); }
  hurt() { this.tone(150, 0.35, 0.18, "square", 80); }
  splash() { this.tone(300, 0.25, 0.05, "triangle", 120); }
  gull() { this.tone(1450, 0.28, 0.028, "sawtooth", 980); this.tone(1380, 0.22, 0.022, "sawtooth", 900, 0.32); }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}

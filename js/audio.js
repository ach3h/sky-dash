// WebAudio 合成音效：引擎声、穿墙声、撞墙声、升档声、道具声（§11 只要这些）
export class Sfx {
  constructor() { this.ctx = null; this.muted = localStorage.getItem('skydash.muted') === '1'; this.engine = null; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.5; this.master.connect(this.ctx.destination);
    const n = this.ctx.sampleRate; this.noiseBuf = this.ctx.createBuffer(1, n, n);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  setMuted(m) { this.muted = m; localStorage.setItem('skydash.muted', m ? '1' : '0'); if (this.master) this.master.gain.value = m ? 0 : 0.5; }
  engineOn(level = 1) {
    if (!this.ctx) return; this.engineOff();
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 520; g.gain.value = 0;
    g.gain.linearRampToValueAtTime(0.05, c.currentTime + 0.4);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(this.master); o.start(); o2.start();
    this.engine = { o, o2, g }; this.engineLevel(level);
  }
  engineLevel(level) {
    if (!this.engine) return; const t = this.ctx.currentTime, base = 70 * Math.pow(1.045, Math.min(level, 16) - 1);
    this.engine.o.frequency.setTargetAtTime(base, t, 0.3); this.engine.o2.frequency.setTargetAtTime(base * 1.502, t, 0.3);
  }
  engineOff() { if (!this.engine) return; const { o, o2, g } = this.engine, t = this.ctx.currentTime; g.gain.setTargetAtTime(0, t, 0.05); o.stop(t + 0.3); o2.stop(t + 0.3); this.engine = null; }
  _tone(freq, dur, type = 'square', vol = 0.15, slide = 0, when = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  _noise(dur, vol = 0.3, freq = 800) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(80, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur);
  }
  pass() { this._tone(880, 0.08, 'square', 0.08); this._tone(1320, 0.1, 'square', 0.06, 0, 0.05); this._noise(0.15, 0.08, 3000); }
  crash() { this._noise(0.8, 0.5, 1800); this._tone(160, 0.5, 'sawtooth', 0.2, -120); }
  shatter() { this._noise(0.4, 0.35, 4000); this._tone(600, 0.25, 'triangle', 0.12, -400); }
  levelUp() { [523, 659, 784, 1047].forEach((f, i) => this._tone(f, 0.14, 'square', 0.09, 0, i * 0.07)); }
  pickup() { this._tone(660, 0.08, 'triangle', 0.15, 0); this._tone(990, 0.16, 'triangle', 0.15, 300, 0.07); }
  tick(final) { this._tone(final ? 1046 : 523, final ? 0.25 : 0.12, 'square', 0.1); }
}

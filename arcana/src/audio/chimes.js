// The ritual's soundtrack, synthesised with Web Audio (no samples).
// Summons ring like bells whose pitch climbs with recursion depth; returns
// fall back down; each resolved node ticks softly; the finale is a chord.

const PENTA = [0, 2, 4, 7, 9];
const noteFreq = (step) => {
  const oct = Math.floor(step / 5);
  const semi = PENTA[((step % 5) + 5) % 5] + 12 * oct;
  return 220 * Math.pow(2, (semi + 3) / 12); // around C4
};

export class Chimes {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.lastTick = 0;
    this.budget = 0;
  }

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.32;
    const dry = ctx.createGain(); dry.gain.value = 0.75;
    const wet = ctx.createGain(); wet.gain.value = 0.45;
    const verb = ctx.createConvolver();
    verb.buffer = impulse(ctx, 2.8);
    this.master.connect(dry).connect(ctx.destination);
    this.master.connect(verb).connect(wet).connect(ctx.destination);
  }

  setEnabled(on) { this.enabled = on; }

  ready() { return this.enabled && this.ctx && this.ctx.state === 'running'; }

  bell(freq, gain = 0.5, decay = 1.6, partial = 2.76) {
    const { ctx } = this;
    const t = ctx.currentTime + 0.01;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0005, t + decay);
    env.connect(this.master);
    for (const [mul, amp] of [[1, 1], [partial, 0.35], [5.4, 0.12]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq * mul;
      g.gain.value = amp;
      o.connect(g).connect(env);
      o.start(t); o.stop(t + decay + 0.05);
    }
  }

  /** Play the sounds for events crossed during one animation step. */
  play(kind, info = {}) {
    if (!this.ready()) return;
    const now = this.ctx.currentTime;
    // cap density so fast playback stays musical rather than noisy
    if (now - this.lastTick > 0.12) { this.budget = 0; this.lastTick = now; }
    if (kind !== 'finale' && kind !== 'error' && ++this.budget > 3) return;
    switch (kind) {
      case 'call': this.bell(noteFreq(5 + Math.min(14, info.depth || 0)), 0.42, 1.8); break;
      case 'return': this.bell(noteFreq(3 + Math.min(14, info.depth || 0)) / 2, 0.3, 1.1, 2.0); break;
      case 'exit': this.bell(noteFreq(10 + ((info.ring || 0) % 6)), 0.07, 0.35, 3.0); break;
      case 'echo': { // a remembered answer: a glassy note and its fainter repeat
        const f = noteFreq(12 + Math.min(8, info.depth || 0) % 5);
        this.bell(f, 0.22, 1.4, 4.2);
        setTimeout(() => this.ready() && this.bell(f, 0.09, 1.6, 4.2), 170);
        break;
      }
      case 'finale': [0, 2, 4, 5, 7, 10].forEach((s, i) => setTimeout(() => this.ready() && this.bell(noteFreq(5 + s), 0.38, 3.2), i * 110)); break;
      case 'error': {
        const { ctx } = this;
        const t = ctx.currentTime;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
        env.connect(lp).connect(this.master);
        for (const f of [73.4, 77.8, 110]) {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
          o.connect(env); o.start(t); o.stop(t + 1.5);
        }
        break;
      }
      default: break;
    }
  }
}

function impulse(ctx, seconds) {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  return buf;
}

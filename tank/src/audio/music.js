/**
 * Original anime-style theme ("守夜炮 Theme"), fully synthesised.
 * D major, 160 BPM. Intro -> Verse (vi IV I V) -> Pre-chorus -> Chorus (royal road IV V iii vi), looping.
 * Layers: string pad, bell/piano arpeggio, octave-pumping bass, bright detuned lead, rock drums.
 * Combat intensity brings in drums and doubles the lead; the title screen plays a lighter mix.
 */
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

// chord = [bass root (MIDI), chord tones (MIDI, around octave 4/5)]
const CH = {
  Bm: [47, [71, 74, 78]], G: [43, [67, 71, 74]], D: [50, [74, 78, 81]], A: [45, [69, 73, 76]],
  Fm: [42, [66, 69, 73]], // F#m
  Em: [40, [67, 71, 76]],
};
// melody events per bar: [step, midi, lengthInSteps]  (16 steps per bar)
const VERSE = [
  ['Bm', [[0, 78, 2], [2, 78, 2], [4, 76, 2], [6, 74, 2], [8, 76, 4], [12, 78, 4]]],
  ['G', [[0, 79, 3], [3, 78, 1], [4, 76, 4], [8, 74, 2], [10, 71, 2], [12, 74, 4]]],
  ['D', [[0, 69, 2], [2, 74, 2], [4, 76, 2], [6, 78, 2], [8, 81, 6], [14, 78, 2]]],
  ['A', [[0, 76, 4], [4, 73, 2], [6, 76, 2], [8, 69, 8]]],
  ['Bm', [[0, 78, 2], [2, 78, 2], [4, 76, 2], [6, 74, 2], [8, 76, 4], [12, 78, 4]]],
  ['G', [[0, 79, 3], [3, 81, 1], [4, 83, 4], [8, 81, 2], [10, 79, 2], [12, 78, 4]]],
  ['D', [[0, 78, 2], [2, 76, 2], [4, 74, 4], [8, 76, 4], [12, 78, 4]]],
  ['A', [[0, 76, 12]]],
];
const PRE = [
  ['G', [[0, 71, 2], [2, 74, 2], [4, 79, 4], [8, 78, 4], [12, 76, 4]]],
  ['A', [[0, 73, 2], [2, 76, 2], [4, 81, 4], [8, 79, 4], [12, 78, 4]]],
  ['Fm', [[0, 81, 4], [4, 83, 4], [8, 85, 4], [12, 81, 4]]],
  ['Bm', [[0, 86, 8], [8, 85, 4], [12, 81, 4]]],
];
const CHORUS = [
  ['G', [[0, 86, 4], [4, 83, 2], [6, 81, 2], [8, 83, 4], [12, 86, 4]]],
  ['A', [[0, 85, 4], [4, 81, 2], [6, 79, 2], [8, 81, 8]]],
  ['Fm', [[0, 81, 2], [2, 81, 2], [4, 83, 2], [6, 85, 2], [8, 81, 4], [12, 78, 4]]],
  ['Bm', [[0, 83, 6], [6, 81, 2], [8, 78, 4], [12, 74, 4]]],
  ['G', [[0, 86, 4], [4, 83, 2], [6, 81, 2], [8, 83, 4], [12, 86, 2], [14, 88, 2]]],
  ['A', [[0, 88, 4], [4, 85, 4], [8, 81, 4], [12, 85, 4]]],
  ['Fm', [[0, 86, 4], [4, 85, 4], [8, 81, 2], [10, 78, 2], [12, 81, 4]]],
  ['Bm', [[0, 83, 16]]],
];
const INTRO = [['G', []], ['A', []], ['Fm', []], ['Bm', []]];
// song order; sections tagged so the arrangement can change per section
const SONG = [
  ...INTRO.map((b) => [...b, 'intro']),
  ...VERSE.map((b) => [...b, 'verse']),
  ...PRE.map((b, i) => [...b, i === 3 ? 'fill' : 'pre']),
  ...CHORUS.map((b, i) => [...b, i === 0 ? 'crash' : 'chorus']),
];
const LOOP_FROM = INTRO.length; // after the first pass skip the intro

export class Music {
  constructor(eng) {
    this.e = eng; this.step = 0; this.nextT = 0; this.bpm = 160;
    this.tones = CH.D[1]; // the chord that is sounding now
  }
  /** first sixteenth note of the score at or after t, so a sound effect can land on the beat */
  beat(t) { const s = 15 / this.bpm; return this.nextT ? this.nextT + Math.ceil((t - this.nextT) / s - 1e-6) * s : t; }
  get ctx() { return this.e.ctx; }
  tick() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.e.set.music <= 0.001) { if (ctx) this.nextT = Math.max(this.nextT, ctx.currentTime + 0.05); return; }
    const spb = 60 / this.bpm / 4;
    if (this.nextT < ctx.currentTime) this.nextT = ctx.currentTime + 0.05;
    while (this.nextT < ctx.currentTime + 0.15) { this._step(this.step, this.nextT, spb); this.step++; this.nextT += spb; }
  }
  _bar(barIdx) {
    if (barIdx < SONG.length) return SONG[barIdx];
    const loopLen = SONG.length - LOOP_FROM;
    return SONG[LOOP_FROM + ((barIdx - LOOP_FROM) % loopLen)];
  }
  // --- instruments ---------------------------------------------------------------------------
  _osc(type, f, t, dur, gain, dest, opts = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (opts.detune) o.detune.value = opts.detune;
    if (opts.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(dur, 0.25)); l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.1); }
    const g = ctx.createGain();
    const a = opts.a ?? 0.005, r = opts.r ?? 0.08;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + a);
    if (opts.sustain) g.gain.setValueAtTime(gain * opts.sustain, t + Math.max(a, dur - r));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + r);
    let node = o;
    if (opts.lp) { const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = opts.lp; f2.Q.value = opts.q || 0.7; o.connect(f2); node = f2; }
    node.connect(g);
    for (const d of dest) g.connect(d);
    o.start(t); o.stop(t + dur + r + 0.05);
  }
  _noise(t, dur, gain, type, f, q = 0.7) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.e.noiseBuf;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.e.musicBus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  _step(s, t, spb) {
    const E = this.e, bus = E.musicBus, dly = E.delay;
    const I = E.intensity, title = E.titleMode;
    const barIdx = Math.floor(s / 16), st = s % 16;
    const [chName, mel, sec] = this._bar(barIdx);
    const [root, tones] = CH[chName];
    this.tones = tones;
    const full = sec !== 'intro';
    const drums = full && (title ? 0.6 : Math.min(1, 0.35 + I));
    // string pad on each bar
    if (st === 0) {
      for (const n of tones) for (const det of [-7, 7]) this._osc('sawtooth', NOTE(n - 12), t, spb * 16, 0.016, [bus], { detune: det, a: 0.35, r: 0.5, sustain: 0.9, lp: 1400 });
    }
    // bell / piano arpeggio, 8ths (16ths in the chorus)
    const chorus = sec === 'chorus' || sec === 'crash';
    if (chorus || st % 2 === 0) {
      const pat = [0, 1, 2, 1, 2, 0, 1, 2];
      const n = tones[pat[(chorus ? st : st / 2) % 8]] + (st % 8 === 6 ? 12 : 0);
      this._osc('triangle', NOTE(n + 12), t, spb * 1.6, chorus ? 0.03 : 0.038, [bus, dly], { a: 0.002, r: 0.25 });
    }
    // bass: driving 8ths, octave pump on the off-beat
    if (full && st % 2 === 0) {
      const oct = (st % 4 === 2) ? 12 : 0;
      this._osc('sawtooth', NOTE(root - 12 + oct), t, spb * 1.7, 0.1, [bus], { a: 0.004, r: 0.05, lp: 520 + 500 * (title ? 0.3 : I), q: 3 });
      this._osc('square', NOTE(root - 24), t, spb * 1.7, 0.05, [bus], { a: 0.004, r: 0.05, lp: 200 });
    }
    // lead melody
    for (const [ms, n, len] of mel) {
      if (ms !== st) continue;
      const dur = len * spb * 0.92, g = 0.05 + (chorus ? 0.02 : 0);
      this._osc('square', NOTE(n), t, dur, g, [bus, dly], { detune: -6, a: 0.01, r: 0.12, sustain: 0.8, lp: 3600, vib: len >= 4 });
      this._osc('sawtooth', NOTE(n), t, dur, g * 0.7, [bus], { detune: 7, a: 0.01, r: 0.12, sustain: 0.8, lp: 2800, vib: len >= 4 });
      if (chorus && !title) this._osc('triangle', NOTE(n + 12), t, dur, 0.02, [bus], { a: 0.01, r: 0.15, sustain: 0.7 });
    }
    // drums
    if (drums > 0) {
      const kick = st % 4 === 0 || (chorus && st === 10);
      if (kick) this._kickDrop(t);
      if (st === 4 || st === 12) { this._noise(t, 0.16, 0.22 * drums, 'bandpass', 1900, 0.8); this._osc('triangle', 190, t, 0.08, 0.12 * drums, [bus], { a: 0.001, r: 0.04 }); }
      if (st % 2 === 0 || chorus) this._noise(t, 0.04, (st % 4 === 2 ? 0.07 : 0.04) * drums, 'highpass', 8000);
      if (sec === 'fill' && st >= 8) this._noise(t, 0.09, 0.14 * drums * (st / 16 + 0.4), 'bandpass', 1700, 0.9);
      if (sec === 'crash' && st === 0) this._noise(t, 1.4, 0.16 * drums, 'highpass', 5000);
    }
  }
  _kickDrop(t) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(0.55 * Math.min(1, 0.4 + this.e.intensity), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(this.e.musicBus); o.start(t); o.stop(t + 0.25);
  }
}

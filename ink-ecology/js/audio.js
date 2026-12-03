/* 墨迹生态 · audio — the ecosystem plays itself on a plucked-string pentatonic.
 * Births pluck a note (bigger body → lower pitch, position → stereo pan),
 * predation is a muffled drum, speciation a two-note chime, a new seal a gong. */
(function (G) {
  'use strict';
  const Ink = G.Ink;
  // D 宫调: 宫 商 角 徵 羽
  const SCALE = [0, 2, 4, 7, 9];
  const BASE = 146.83; // D3

  class Audio {
    constructor() {
      this.ctx = null;
      this.on = false;
      this.budget = 0;
      this.last = 0;
    }
    ensure() {
      if (this.ctx) return true;
      const AC = G.AudioContext || G.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
      } catch (e) { return false; }
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = 0.55;
      // a small hall: generated impulse response
      const len = Math.round(c.sampleRate * 2.6);
      const ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
      }
      this.verb = c.createConvolver();
      this.verb.buffer = ir;
      this.wet = c.createGain(); this.wet.gain.value = 0.32;
      this.dry = c.createGain(); this.dry.gain.value = 0.8;
      this.master.connect(this.dry).connect(c.destination);
      this.master.connect(this.verb).connect(this.wet).connect(c.destination);
      return true;
    }
    setOn(v) {
      this.on = v;
      if (v && this.ensure() && this.ctx.state === 'suspended') this.ctx.resume();
    }
    note(deg, oct) {
      const o = Math.floor(deg / 5) + (oct || 0);
      return BASE * Math.pow(2, o + SCALE[((deg % 5) + 5) % 5] / 12);
    }
    allow(cost) {
      if (!this.on || !this.ctx) return false;
      const now = this.ctx.currentTime;
      this.budget = Math.min(6, this.budget + (now - this.last) * 5);
      this.last = now;
      if (this.budget < cost) return false;
      this.budget -= cost;
      return true;
    }
    pan(x) {
      const p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      if (p) p.pan.value = Math.max(-0.9, Math.min(0.9, x * 2 - 1));
      return p;
    }
    /* plucked string: FM shimmer on attack, low-pass closing as it decays */
    pluck(freq, vel, xNorm, decay) {
      const c = this.ctx, t = c.currentTime + 0.01;
      const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain();
      const f = c.createBiquadFilter(), g = c.createGain();
      car.type = 'triangle'; car.frequency.value = freq;
      mod.type = 'sine'; mod.frequency.value = freq * 2.01;
      mg.gain.setValueAtTime(freq * 2.2, t);
      mg.gain.exponentialRampToValueAtTime(1, t + 0.35);
      mod.connect(mg).connect(car.frequency);
      f.type = 'lowpass';
      f.frequency.setValueAtTime(Math.min(9000, freq * 9), t);
      f.frequency.exponentialRampToValueAtTime(Math.max(200, freq * 1.5), t + (decay || 1.8));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22 * vel, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (decay || 1.8));
      const p = this.pan(xNorm === undefined ? 0.5 : xNorm);
      car.connect(f).connect(g);
      if (p) g.connect(p).connect(this.master); else g.connect(this.master);
      car.start(t); mod.start(t);
      car.stop(t + (decay || 1.8) + 0.05); mod.stop(t + (decay || 1.8) + 0.05);
    }
    thump(xNorm) {
      const c = this.ctx, t = c.currentTime + 0.01;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(48, t + 0.25);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      const p = this.pan(xNorm);
      o.connect(g);
      if (p) g.connect(p).connect(this.master); else g.connect(this.master);
      o.start(t); o.stop(t + 0.45);
    }

    /* ---- semantic hooks ---- */
    birth(R, xNorm) {
      if (!this.allow(1)) return;
      const deg = Math.max(0, Math.round(14 - (R - 10) / 3.2) + ((Math.random() * 3) | 0) - 1);
      this.pluck(this.note(deg), 0.55 + Math.random() * 0.3, xNorm, 1.6);
    }
    drawn(R, xNorm) {
      if (!this.on || !this.ensure()) return;
      const deg = Math.max(0, Math.round(12 - (R - 10) / 3.2));
      this.pluck(this.note(deg), 0.9, xNorm, 2.6);
      setTimeout(() => this.on && this.pluck(this.note(deg + 2), 0.6, xNorm, 2.4), 140);
    }
    kill(xNorm) { if (this.allow(1.5)) this.thump(xNorm); }
    speciate(xNorm) {
      if (!this.allow(2)) return;
      this.pluck(this.note(10), 0.7, xNorm, 2.8);
      setTimeout(() => this.on && this.pluck(this.note(13), 0.6, xNorm, 3), 180);
    }
    extinct() {
      if (!this.allow(2)) return;
      this.pluck(this.note(3, -1), 0.6, 0.5, 3.2);
    }
    season(q) {
      // a falling (autumn / winter) or rising (spring / summer) arpeggio
      if (!this.on || !this.ensure()) return;
      const seq = [[0, 2, 4, 7], [2, 4, 7, 9], [9, 7, 4, 2], [7, 4, 2, -1]][q] || [0, 2, 4];
      seq.forEach((d, i) => setTimeout(() => this.on && this.pluck(this.note(d + 5), 0.5 - i * 0.06, 0.2 + i * 0.2, 3.6), i * 260));
    }
    seal() {
      if (!this.on || !this.ensure()) return;
      this.pluck(this.note(0, -1), 1, 0.5, 4);
      this.pluck(this.note(4, -1), 0.6, 0.5, 4);
      setTimeout(() => this.on && this.pluck(this.note(10), 0.5, 0.5, 3.5), 220);
    }
  }

  Ink.Audio = Audio;
})(typeof window !== 'undefined' ? window : globalThis);

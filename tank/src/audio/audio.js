/**
 * Fully procedural audio (no sample files): layered cannon/explosion synthesis, generated convolution
 * reverb, stereo panning from world position, and an intensity-driven synthwave score.
 */
import { Music } from './music.js';
const rr = (a, b) => a + Math.random() * (b - a);
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  constructor(settings) {
    this.set = settings;
    this.ctx = null;
    this.last = {};
    this.intensity = 0;
    this.mstep = 0;
    this.nextT = 0;
  }

  /** must be called from a user-gesture handler (touchend / click / keydown) for iOS Safari */
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); this._unlock(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = this.ctx = new AC();
      this.master = ctx.createGain();
      this.comp = ctx.createDynamicsCompressor();
      this.comp.threshold.value = -16; this.comp.knee.value = 18; this.comp.ratio.value = 7; this.comp.attack.value = 0.003; this.comp.release.value = 0.2;
      this.master.connect(this.comp); this.comp.connect(ctx.destination);
      this.sfx = ctx.createGain(); this.sfx.connect(this.master);
      this.musicBus = ctx.createGain(); this.musicBus.connect(this.master);
      // noise buffer
      const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = nb.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = nb;
      // generated impulse response: dark exponentially decaying stereo noise
      const len = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const ch = ir.getChannelData(c); let lp = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          lp += ((Math.random() * 2 - 1) - lp) * (0.25 + 0.5 * (1 - t));
          ch[i] = lp * Math.pow(1 - t, 3.2);
        }
      }
      this.verb = ctx.createConvolver(); this.verb.buffer = ir;
      this.verbIn = ctx.createGain(); this.verbIn.gain.value = 1;
      this.verbOut = ctx.createGain(); this.verbOut.gain.value = 0.55;
      this.verbIn.connect(this.verb); this.verb.connect(this.verbOut); this.verbOut.connect(this.master);
      // music delay
      this.delay = ctx.createDelay(1); this.delay.delayTime.value = 0.27;
      this.fb = ctx.createGain(); this.fb.gain.value = 0.38;
      this.delay.connect(this.fb); this.fb.connect(this.delay); this.delay.connect(this.musicBus);
      // continuous layers
      this.engineOsc = ctx.createOscillator(); this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 34;
      this.engineOsc2 = ctx.createOscillator(); this.engineOsc2.type = 'square'; this.engineOsc2.frequency.value = 51;
      this.engineF = ctx.createBiquadFilter(); this.engineF.type = 'lowpass'; this.engineF.frequency.value = 160;
      this.engineG = ctx.createGain(); this.engineG.gain.value = 0;
      this.engineOsc.connect(this.engineF); this.engineOsc2.connect(this.engineF); this.engineF.connect(this.engineG); this.engineG.connect(this.sfx);
      this.engineOsc.start(); this.engineOsc2.start();
      this.chargeOsc = ctx.createOscillator(); this.chargeOsc.type = 'sawtooth'; this.chargeOsc.frequency.value = 110;
      this.chargeF = ctx.createBiquadFilter(); this.chargeF.type = 'lowpass'; this.chargeF.frequency.value = 600;
      this.chargeG = ctx.createGain(); this.chargeG.gain.value = 0;
      this.chargeOsc.connect(this.chargeF); this.chargeF.connect(this.chargeG); this.chargeG.connect(this.sfx);
      this.chargeOsc.start();
      this.windSrc = ctx.createBufferSource(); this.windSrc.buffer = nb; this.windSrc.loop = true;
      this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 500; this.windF.Q.value = 0.6;
      this.windG = ctx.createGain(); this.windG.gain.value = 0;
      this.windSrc.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.sfx); this.windSrc.start();
      // rain: a hiss of high noise plus a softer low patter
      this.rainSrc = ctx.createBufferSource(); this.rainSrc.buffer = nb; this.rainSrc.loop = true;
      this.rainF = ctx.createBiquadFilter(); this.rainF.type = 'highpass'; this.rainF.frequency.value = 1400;
      this.rainF2 = ctx.createBiquadFilter(); this.rainF2.type = 'lowpass'; this.rainF2.frequency.value = 7500;
      this.rainG = ctx.createGain(); this.rainG.gain.value = 0;
      this.rainSrc.connect(this.rainF); this.rainF.connect(this.rainF2); this.rainF2.connect(this.rainG); this.rainG.connect(this.sfx);
      this.rainSrc.start(0, 0.7);
      this.applyVolume();
      this.nextT = ctx.currentTime + 0.1;
      this.music = new Music(this);
      this.timer = setInterval(() => this.music.tick(), 30);
      this._unlock();
    } catch (e) { console.warn('audio init failed', e); this.ctx = null; }
  }
  _unlock() {
    // iOS: play a 1-sample silent buffer inside the gesture to fully unlock output
    try { const b = this.ctx.createBuffer(1, 1, 22050), src = this.ctx.createBufferSource(); src.buffer = b; src.connect(this.ctx.destination); src.start(0); } catch (e) { /* ignore */ }
  }
  applyVolume() {
    if (!this.ctx) return;
    this.master.gain.value = this.set.volume;
    this.musicBus.gain.value = this.set.music * 0.5;
  }

  // ---- building blocks -------------------------------------------------------------------------
  _dest(pan, rev) {
    const ctx = this.ctx;
    let out = this.sfx;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(this.sfx); out = p; }
    if (rev > 0) { const s = ctx.createGain(); s.gain.value = rev; out.connect(s); s.connect(this.verbIn); }
    return out;
  }
  _env(g, t, a, d, peak) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  noise(t, dur, o) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = o.type || 'lowpass'; f.Q.value = o.q || 0.7;
    f.frequency.setValueAtTime(o.f0, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + dur);
    const g = ctx.createGain(); this._env(g, t, o.a || 0.003, dur, o.gain);
    s.connect(f); f.connect(g); g.connect(this._dest(o.pan || 0, o.rev || 0));
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  tone(t, dur, o) {
    const ctx = this.ctx;
    const os = ctx.createOscillator(); os.type = o.type || 'sine';
    os.frequency.setValueAtTime(o.f0, t);
    if (o.f1) os.frequency.exponentialRampToValueAtTime(Math.max(10, o.f1), t + dur);
    const g = ctx.createGain(); this._env(g, t, o.a || 0.004, dur, o.gain);
    os.connect(g); g.connect(this._dest(o.pan || 0, o.rev || 0));
    os.start(t); os.stop(t + dur + 0.05);
  }
  _gate(name, ms) {
    const now = performance.now();
    if (now - (this.last[name] || 0) < ms) return false;
    this.last[name] = now; return true;
  }

  /** n-th tone of the chord the score is playing at this moment, climbing through the octaves */
  _chord(n) { const c = this.music.tones; return NOTE(c[n % 3] + 12 * Math.floor(n / 3)); }

  // ---- one-shots -------------------------------------------------------------------------------
  play(name, pan, a) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    switch (name) {
      case 'cannon': {
        const k = a.tier || 0, g = 0.5 + k * 0.12;
        this.tone(t, 0.34 + k * 0.1, { f0: 140, f1: 36, gain: g, pan, rev: 0.25 });
        this.noise(t, 0.32 + k * 0.05, { type: 'lowpass', f0: 3200, f1: 160, gain: g * 0.95, pan, rev: 0.35 });
        this.noise(t, 0.07, { type: 'highpass', f0: 1500, gain: g * 0.55, pan });
        this.tone(t, 0.18, { f0: 520, f1: 90, type: 'square', gain: 0.1, pan });
        break;
      }
      case 'explosion': {
        const s = Math.min(2.5, a.size || 1), d = 0.55 + s * 0.45;
        this.tone(t, d, { f0: 80, f1: 22, gain: 0.7, pan, rev: 0.3 });
        this.noise(t, d, { type: 'lowpass', f0: 2400, f1: 80, gain: 0.8, pan, rev: 0.5 });
        this.noise(t, 0.12, { type: 'bandpass', f0: 1800, q: 0.8, gain: 0.35, pan });
        for (let i = 0; i < 5; i++) this.noise(t + 0.04 + Math.random() * d * 0.7, 0.06, { type: 'highpass', f0: rr(1500, 4000), gain: 0.14, pan });
        break;
      }
      case 'flak': {
        const k = a.tier || 1;
        this.noise(t, 0.16, { type: 'bandpass', f0: 1700, q: 0.7, gain: 0.5, pan, rev: 0.3 });
        this.tone(t, 0.25, { f0: 110, f1: 40, gain: 0.5 + k * 0.08, pan, rev: 0.3 });
        for (let i = 0; i < 7; i++) this.noise(t + 0.03 + Math.random() * 0.35, 0.05, { type: 'highpass', f0: rr(2500, 6000), gain: 0.12, pan });
        break;
      }
      case 'mg': if (this._gate('mg', 55)) { this.noise(t, 0.035, { type: 'bandpass', f0: rr(1800, 2600), q: 1.1, gain: 0.16, pan }); this.tone(t, 0.025, { f0: 170, f1: 90, type: 'square', gain: 0.06, pan }); } break;
      case 'hit': if (this._gate('hit', 35)) { this.tone(t, 0.06, { f0: 1300 + Math.random() * 300, f1: 600, type: 'triangle', gain: 0.1 * (a.gain || 1), pan }); this.noise(t, 0.04, { type: 'highpass', f0: 3000, gain: 0.08, pan }); } break;
      case 'tankhit':
        this.noise(t, 0.18, { type: 'lowpass', f0: 1100, f1: 200, gain: 0.5 * (a.gain || 1), pan, rev: 0.2 });
        this.tone(t, 0.2, { f0: 120, f1: 50, gain: 0.5, pan });
        this.tone(t, 0.08, { f0: 2200, f1: 900, type: 'triangle', gain: 0.12, pan });
        break;
      case 'missile':
        this.noise(t, 0.7, { type: 'bandpass', f0: 500, f1: 2800, q: 1.2, gain: 0.3, pan, rev: 0.2 });
        this.tone(t, 0.6, { f0: 110, f1: 420, type: 'sawtooth', gain: 0.14, pan });
        break;
      case 'whistle': if (this._gate('whistle', 80)) this.tone(t, 0.95, { f0: 2400, f1: 850, gain: 0.05, pan }); break;
      case 'dive': this.tone(t, 1.1, { f0: 500, f1: 2600, type: 'sawtooth', gain: 0.045, pan }); this.noise(t, 1.1, { type: 'bandpass', f0: 800, f1: 3000, q: 2, gain: 0.08, pan }); break;
      case 'incoming': if (this._gate('incoming', 400)) { this.tone(t, 0.1, { f0: 330, type: 'square', gain: 0.035, pan }); this.tone(t + 0.16, 0.1, { f0: 330, type: 'square', gain: 0.035, pan }); } break;
      case 'ebullet': if (this._gate('eb', 60)) this.noise(t, 0.03, { type: 'bandpass', f0: 3200, q: 1.5, gain: 0.08, pan }); break;
      case 'jump': this.noise(t, 0.28, { type: 'lowpass', f0: 800, f1: 200, gain: 0.3, pan }); this.tone(t, 0.3, { f0: 70, f1: 180, type: 'sawtooth', gain: 0.12, pan }); break;
      case 'land': if (this._gate('land', 120)) { this.noise(t, 0.2, { type: 'lowpass', f0: 600, f1: 120, gain: 0.35, pan }); this.tone(t, 0.18, { f0: 70, f1: 36, gain: 0.35, pan }); } break;
      case 'chargeTier': {
        const k = a.tier || 1, f = 440 * (1 + k * 0.3);
        this.tone(t, 0.16, { f0: f, f1: f * 1.5, type: 'triangle', gain: 0.14, pan });
        this.tone(t + 0.05, 0.2, { f0: f * 2, f1: f * 2.5, type: 'sine', gain: 0.07, pan });
        break;
      }
      case 'combo': if (this._gate('combo', 70)) this.tone(t, 0.14, { f0: NOTE(72 + (a.n || 1) * 1.0), type: 'sine', gain: 0.1, pan: 0, rev: 0.2 }); break;
      case 'multikill':
        for (const [i, n] of [0, 4, 7, 12].entries()) this.tone(t + i * 0.05, 0.5, { f0: NOTE(67 + n), type: 'triangle', gain: 0.12, pan: 0, rev: 0.4 });
        this.noise(t, 0.4, { type: 'highpass', f0: 3000, f1: 8000, gain: 0.1 });
        break;
      case 'overdrive':
        this.tone(t, 0.9, { f0: 70, f1: 900, type: 'sawtooth', gain: 0.25, rev: 0.4 });
        this.noise(t, 0.9, { type: 'bandpass', f0: 300, f1: 5000, q: 1, gain: 0.3, rev: 0.4 });
        this.tone(t, 0.6, { f0: 55, f1: 30, gain: 0.6 });
        break;
      case 'odEnd': this.tone(t, 0.6, { f0: 600, f1: 90, type: 'sawtooth', gain: 0.12, rev: 0.3 }); break;
      case 'lightsOut':
        this.tone(t, 1.3, { f0: 220, f1: 55, type: 'triangle', gain: 0.3, pan, rev: 0.6 });
        this.noise(t, 0.8, { type: 'lowpass', f0: 1200, f1: 100, gain: 0.4, pan, rev: 0.5 });
        break;
      case 'overheat': this.tone(t, 0.22, { f0: 900, f1: 380, type: 'square', gain: 0.07, pan }); break;
      case 'zap': {
        const n = a.n || 2;
        this.tone(t, 0.16, { f0: 3200, f1: 700, type: 'triangle', gain: 0.1, pan });
        this.tone(t, 0.2, { f0: 240, f1: 60, type: 'sawtooth', gain: 0.16, pan, rev: 0.15 });
        for (let i = 0; i < 3 + n; i++) this.noise(t + Math.random() * 0.22, 0.04, { type: 'highpass', f0: rr(2500, 7000), gain: 0.16, pan });
        break;
      }
      case 'railCharge':
        this.tone(t, 0.8, { f0: 70, f1: 1400, type: 'sawtooth', gain: 0.1, rev: 0.3 });
        this.noise(t, 0.8, { type: 'bandpass', f0: 300, f1: 5000, q: 2, gain: 0.12 });
        break;
      case 'rail':
        this.tone(t, 0.7, { f0: 170, f1: 26, gain: 0.85, pan, rev: 0.4 });
        this.noise(t, 0.55, { type: 'lowpass', f0: 7000, f1: 160, gain: 0.8, pan, rev: 0.5 });
        this.tone(t, 0.45, { f0: 2600, f1: 180, type: 'sawtooth', gain: 0.12, pan });
        this.noise(t, 0.08, { type: 'highpass', f0: 3000, gain: 0.5, pan });
        break;
      case 'gravityLaunch': this.tone(t, 0.4, { f0: 260, f1: 90, gain: 0.16, pan }); this.noise(t, 0.35, { type: 'lowpass', f0: 1800, f1: 200, gain: 0.2, pan }); break;
      case 'gravityOpen':
        this.tone(t, 1.0, { f0: 64, f1: 28, gain: 0.5, pan, rev: 0.5 });
        this.noise(t, 0.8, { type: 'bandpass', f0: 4500, f1: 160, q: 1.5, gain: 0.3, pan, rev: 0.4 });
        break;
      case 'gravityHum': if (this._gate('gh', 160)) this.tone(t, 0.25, { f0: 48, f1: 40, gain: 0.1, pan }); break;
      case 'laserOn': this.tone(t, 0.35, { f0: 400, f1: 1900, type: 'sawtooth', gain: 0.07, pan, rev: 0.2 }); this.tone(t + 0.05, 0.3, { f0: 800, f1: 3000, type: 'sine', gain: 0.05, pan }); break;
      case 'laserHit': if (this._gate('lh', 90)) this.noise(t, 0.05, { type: 'highpass', f0: rr(3000, 7000), gain: 0.1, pan }); break;
      case 'fwLaunch': this.tone(t, 0.7, { f0: 420, f1: 2000, gain: 0.05, pan }); this.noise(t, 0.12, { type: 'lowpass', f0: 1500, f1: 300, gain: 0.2, pan }); break;
      case 'fwPop':
        this.noise(t, 0.18, { type: 'bandpass', f0: 1600, q: 0.8, gain: 0.45, pan, rev: 0.4 });
        this.tone(t, 0.22, { f0: 110, f1: 45, gain: 0.45, pan, rev: 0.3 });
        for (let i = 0; i < 10; i++) this.noise(t + 0.05 + Math.random() * 0.6, 0.04, { type: 'highpass', f0: rr(3000, 8000), gain: 0.1, pan });
        break;
      case 'drone': if (this._gate('dr', 120)) { this.tone(t, 0.18, { f0: 640, f1: 980, type: 'square', gain: 0.035, pan }); this.noise(t, 0.15, { type: 'bandpass', f0: 2400, q: 2, gain: 0.05, pan }); } break;
      case 'pulse':
        this.tone(t, 0.9, { f0: 100, f1: 22, gain: 0.85, pan, rev: 0.5 });
        this.noise(t, 0.6, { type: 'lowpass', f0: 900, f1: 60, gain: 0.6, pan, rev: 0.5 });
        this.tone(t, 0.3, { f0: 700, f1: 120, type: 'triangle', gain: 0.12, pan });
        break;
      case 'ionMark': for (let i = 0; i < 4; i++) this.tone(t + i * (0.34 - i * 0.05), 0.07, { f0: 1100 + i * 140, type: 'square', gain: 0.045, pan }); break;
      case 'ion':
        this.tone(t, 1.5, { f0: 76, f1: 18, gain: 0.95, pan, rev: 0.6 });
        this.noise(t, 1.2, { type: 'lowpass', f0: 5200, f1: 90, gain: 0.85, pan, rev: 0.7 });
        this.tone(t, 0.9, { f0: 2200, f1: 90, type: 'sawtooth', gain: 0.12, pan });
        break;
      case 'siren': for (let i = 0; i < 4; i++) { this.tone(t + i * 0.7, 0.35, { f0: 520, f1: 880, type: 'sawtooth', gain: 0.07, pan, rev: 0.3 }); this.tone(t + i * 0.7 + 0.35, 0.35, { f0: 880, f1: 520, type: 'sawtooth', gain: 0.07, pan, rev: 0.3 }); } break;
      case 'thunderCrack': {
        // a near strike: a dry tearing crack and a sub thump
        this.noise(t, 0.16, { type: 'highpass', f0: 2600, f1: 900, gain: 0.32, pan });
        this.noise(t + 0.02, 0.5, { type: 'bandpass', f0: 1400, f1: 220, q: 0.8, gain: 0.3, pan, rev: 0.5 });
        this.tone(t, 0.45, { f0: 70, f1: 30, gain: 0.4, pan });
        break;
      }
      case 'thunder': {
        // the long roll: several overlapping low noise swells that sag in pitch
        const g = a.near ? 1 : 0.6;
        for (let i = 0; i < 4; i++) {
          const t0 = t + i * rr(0.18, 0.42);
          this.noise(t0, rr(1.4, 2.6), { type: 'lowpass', f0: rr(500, 900), f1: rr(60, 110), q: 0.9, gain: 0.34 * g * (1 - i * 0.15), pan: pan * 0.6, a: 0.06, rev: 0.6 });
        }
        this.tone(t, 2.2, { f0: 46, f1: 28, gain: 0.3 * g, pan: 0, a: 0.05 });
        break;
      }
      case 'skill': {
        // signature skill: a rising power chord whose root depends on the chassis, over a whoosh
        const root = a.id === 'dome' ? 45 : a.id === 'spin' ? 57 : 52;
        [0, 7, 12, 19].forEach((n, i) => this.tone(t + i * 0.035, 0.6, { f0: NOTE(root + n), f1: NOTE(root + n + 12), type: i < 2 ? 'sawtooth' : 'triangle', gain: 0.07, pan: 0, rev: 0.5 }));
        this.noise(t, 0.5, { type: 'bandpass', f0: 400, f1: 4000, q: 1.2, gain: 0.14 });
        break;
      }
      case 'lock': if (this._gate('lock', 70)) this.tone(t, 0.05, { f0: a.hi ? 1760 : 1320, type: 'square', gain: 0.035, pan }); break;
      case 'eCannon': {
        // enemy armour: deeper and dirtier than the player's gun, with a metallic clank
        this.tone(t, 0.45, { f0: 95, f1: 28, gain: 0.5, pan, rev: 0.3 });
        this.noise(t, 0.4, { type: 'lowpass', f0: 1800, f1: 120, gain: 0.6, pan, rev: 0.4 });
        this.tone(t + 0.02, 0.12, { f0: 380, f1: 300, type: 'square', gain: 0.06, pan });
        this.tone(t + 0.4, 0.5, { f0: 900, f1: 1400, type: 'sine', gain: 0.025, pan }); // the shell whistling up
        break;
      }
      case 'retro': this.noise(t, 1.0, { type: 'bandpass', f0: 600, f1: 1400, q: 0.8, gain: 0.3, pan }); this.tone(t, 1.0, { f0: 60, f1: 90, type: 'sawtooth', gain: 0.1, pan }); break;
      case 'stomp':
        this.tone(t, 0.3, { f0: 120, f1: 30, gain: 0.6, pan, rev: 0.3 });
        this.noise(t, 0.25, { type: 'lowpass', f0: 1400, f1: 150, gain: 0.5, pan });
        this.tone(t, 0.12, { f0: 700, f1: 300, type: 'square', gain: 0.08, pan });
        [72, 76, 79].forEach((n, i) => this.tone(t + 0.04 + i * 0.04, 0.2, { f0: NOTE(n), type: 'triangle', gain: 0.07, pan: 0 }));
        break;
      case 'cardOpen': [523, 659, 784].forEach((f, i) => this.tone(t + i * 0.07, 0.25, { f0: f, type: 'triangle', gain: 0.09, pan: 0, rev: 0.3 })); break;
      case 'cardPick': [523, 659, 784, 1047].forEach((f, i) => this.tone(t + i * 0.05, 0.5, { f0: f, type: 'triangle', gain: 0.11, pan: 0, rev: 0.4 })); this.noise(t, 0.3, { type: 'highpass', f0: 4000, f1: 9000, gain: 0.08 }); break;
      // ---- evolved weapons: everything pitched is tuned to the chord of the score -----------------
      case 'starChart': for (let i = 0; i < 9; i++) this.tone(t + i * 0.065, 0.7, { f0: this._chord(i % 6) * 2, gain: 0.03, pan, rev: 0.7 }); break;
      case 'starHit': {
        const big = a.last;
        this.noise(t, big ? 0.7 : 0.26, { type: 'lowpass', f0: 2800, f1: 150, gain: big ? 0.7 : 0.32, pan, rev: 0.4 });
        this.tone(t, big ? 0.9 : 0.26, { f0: big ? 88 : 125, f1: big ? 25 : 44, gain: big ? 0.75 : 0.3, pan, rev: 0.3 });
        this.tone(t, 0.7, { f0: this._chord(a.n % 9), type: 'triangle', gain: 0.075, pan, rev: 0.6 });
        break;
      }
      case 'whiteHole': // a collapse played backwards: the swell opens into the chord
        this.noise(t, 1.2, { type: 'bandpass', f0: 220, f1: 6500, q: 1.1, gain: 0.26, pan, a: 0.25, rev: 0.6 });
        this.tone(t, 1.3, { f0: 38, f1: 120, gain: 0.34, pan, a: 0.06 });
        for (let i = 0; i < 4; i++) this.tone(t + 0.12 + i * 0.05, 1.5, { f0: this._chord(i), type: 'triangle', gain: 0.045, pan, a: 0.12, rev: 0.7 });
        break;
      case 'shard': if (this._gate('shard', 70)) this.tone(t, 0.16, { f0: this._chord(a.n % 9) * 2, type: 'triangle', gain: 0.028, pan, rev: 0.4 }); break;
      case 'kaleido': // light finding its way from mirror to mirror
        for (let i = 0; i < 7; i++) { this.tone(t + i * 0.06, 0.55, { f0: this._chord([0, 2, 1, 3, 5, 4, 6][i]) * 2, gain: 0.035, pan, rev: 0.6 }); }
        this.tone(t, 0.6, { f0: 300, f1: 1500, type: 'sawtooth', gain: 0.03, pan, rev: 0.3 });
        break;
      case 'glass':
        this.noise(t, 0.45, { type: 'highpass', f0: 5200, f1: 2600, gain: 0.3, pan, rev: 0.4 });
        this.tone(t, 0.3, { f0: 150, f1: 48, gain: 0.35, pan });
        for (let i = 0; i < 9; i++) this.tone(t + Math.random() * 0.35, 0.18, { f0: rr(2600, 6800), gain: 0.03, pan: Math.max(-1, Math.min(1, pan + rr(-0.4, 0.4))), rev: 0.5 });
        break;
      case 'kiku':
        this.noise(t, 0.3, { type: 'lowpass', f0: 2200, f1: 140, gain: 0.6, pan, rev: 0.6 });
        this.tone(t, 0.5, { f0: 100, f1: 30, gain: 0.6, pan, rev: 0.5 });
        for (let i = 0; i < 12; i++) this.noise(t + 0.15 + Math.random() * 1.3, 0.04, { type: 'highpass', f0: rr(3500, 8500), gain: 0.07, pan, rev: 0.3 });
        break;
      case 'fwCrackle': if (this._gate('fwc', 50)) {
        this.noise(t, 0.12, { type: 'bandpass', f0: 1900, q: 0.8, gain: 0.26, pan, rev: 0.4 }); this.tone(t, 0.14, { f0: 150, f1: 60, gain: 0.22, pan });
        for (let i = 0; i < 3; i++) this.noise(t + 0.06 + Math.random() * 0.35, 0.03, { type: 'highpass', f0: rr(4000, 8000), gain: 0.07, pan });
      } break;
      case 'net': for (let i = 0; i < 6; i++) this.tone(t + i * 0.055, 0.1, { f0: this._chord(i) * 2, type: 'square', gain: 0.022, pan, rev: 0.2 }); break;
      case 'netClose': // winding up while the web is drawn shut
        this.tone(t, 1.45, { f0: 90, f1: 420, type: 'sawtooth', gain: 0.06, pan, a: 0.2 });
        this.noise(t, 1.45, { type: 'bandpass', f0: 700, f1: 5200, q: 3, gain: 0.13, pan, a: 0.3 });
        break;
      case 'netSnap':
        this.tone(t, 0.5, { f0: 160, f1: 34, gain: 0.7, pan, rev: 0.4 });
        this.noise(t, 0.3, { type: 'highpass', f0: 2400, f1: 6000, gain: 0.34, pan, rev: 0.4 });
        for (let i = 0; i < 3; i++) this.tone(t, 0.9, { f0: this._chord(i + 3), type: 'triangle', gain: 0.06, pan, rev: 0.6 });
        break;
      case 'echo': { // three swells, each softer and a chord tone higher
        const k = [1, 0.62, 0.42][a.n];
        this.tone(t, 0.8, { f0: 100, f1: 24, gain: 0.8 * k, pan, rev: 0.5 });
        this.noise(t, 0.5, { type: 'lowpass', f0: 900, f1: 70, gain: 0.5 * k, pan, rev: 0.5 });
        for (const q of [a.n, a.n + 2]) this.tone(t, 0.9, { f0: this._chord(q), type: 'triangle', gain: 0.075 * k + 0.02, pan, rev: 0.6 });
        break;
      }
      case 'note': { // hits queue up on the sixteenth-note grid of the score: a volley becomes a run in its harmony
        const s = 15 / this.music.bpm, at = Math.max(this.music.beat(t), (this.noteT || 0) + s);
        if (at > t + 0.5) break; // the queue is full, let this one pass in silence
        this.noteT = at;
        const f = this._chord([0, 1, 2, 3, 4, 5, 4, 3, 2, 1][a.n % 10]) * (a.big ? 0.5 : 1);
        this.tone(at, 0.55, { f0: f, type: 'triangle', gain: 0.12, pan, rev: 0.5 });
        this.tone(at, 0.25, { f0: f * 2, gain: 0.05, pan, rev: 0.5 });
        if (a.big) this.tone(at, 0.3, { f0: f / 2, f1: f / 4, gain: 0.3, pan });
        break;
      }
      case 'aurora': // a curtain of slow glassy fifths
        for (let i = 0; i < 6; i++) this.tone(t + i * 0.11, 2.4, { f0: this._chord(i) * (1 + rr(-0.003, 0.003)), gain: 0.035, pan: Math.max(-1, Math.min(1, pan + (i - 2.5) * 0.2)), a: 0.5, rev: 0.9 });
        this.noise(t, 2.0, { type: 'bandpass', f0: 1200, f1: 5200, q: 2, gain: 0.07, pan, a: 0.6, rev: 0.6 });
        break;
      case 'auroraTap': if (this._gate('atap', 60)) this.tone(t, 0.4, { f0: this._chord((Math.random() * 6) | 0) * 2, gain: 0.05, pan, rev: 0.7 }); break;
      case 'sunUp':
        for (let i = 0; i < 6; i++) this.tone(t + i * 0.04, 2.0, { f0: this._chord(i) / 2, type: 'triangle', gain: 0.05, pan: 0, a: 0.2, rev: 0.7 });
        this.noise(t, 1.4, { type: 'lowpass', f0: 300, f1: 4200, gain: 0.24, pan, a: 0.3, rev: 0.5 });
        this.tone(t, 0.8, { f0: 60, f1: 36, gain: 0.5, pan });
        break;
      case 'sunFall': this.tone(t, 0.9, { f0: 1500, f1: 180, type: 'sawtooth', gain: 0.05, pan, rev: 0.3 }); this.noise(t, 0.9, { type: 'bandpass', f0: 3000, f1: 300, q: 1.2, gain: 0.24, pan, a: 0.1 }); break;
      default: break;
    }
  }

  // ---- continuous layers + music --------------------------------------------------------------
  update(g, dt) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime, tank = g.tank;
    const eng = tank.dead ? 0 : tank.engine;
    this.engineG.gain.setTargetAtTime(g.state === 'paused' ? 0 : 0.045 + eng * 0.07, t, 0.1);
    this.engineOsc.frequency.setTargetAtTime(32 + eng * 26, t, 0.1);
    this.engineOsc2.frequency.setTargetAtTime(48 + eng * 40, t, 0.1);
    this.engineF.frequency.setTargetAtTime(140 + eng * 220, t, 0.1);
    const ch = tank.charging && tank.charge > 0.12 ? Math.min(1, tank.charge / 1.7) : 0;
    this.chargeG.gain.setTargetAtTime(ch * 0.05, t, 0.05);
    this.chargeOsc.frequency.setTargetAtTime(90 + ch * 520, t, 0.05);
    this.chargeF.frequency.setTargetAtTime(300 + ch * 2600, t, 0.05);
    const wx = g.weather, sand = wx ? wx.sand : 0, rain = wx ? wx.rain : 0;
    const howl = sand * (0.6 + 0.4 * Math.sin(g.time * 1.3));
    this.windG.gain.setTargetAtTime(0.012 + Math.abs(g.wind.v) * 0.05 + howl * 0.05, t, 0.4);
    this.windF.frequency.setTargetAtTime(380 + Math.abs(g.wind.v) * 700 + howl * 500, t, 0.4);
    this.rainG.gain.setTargetAtTime(g.state === 'paused' ? 0 : rain * 0.075, t, 0.6);
    const enemies = g.enemies.length;
    const target = Math.min(1, enemies * 0.12 + g.combo.n * 0.04 + g.combo.odBlend * 0.5 + (g.state === 'title' ? 0.35 : 0));
    this.intensity += (target - this.intensity) * Math.min(1, dt * 0.8);
    this.titleMode = g.state === 'title';
  }
}

function ctx0(ctx, type, f, t, dur) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); o.stop(t + dur + 0.05);
  return o;
}

/** silent stand-in until the first user gesture */
export class NullAudio { play() {} update() {} init() {} applyVolume() {} }

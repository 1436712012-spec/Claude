/** Every hit, graze and burst: made of paper, skin and bronze, and always a note of the harmony that is sounding. */
import type { Happening, P3, World } from '../game/world';
import type { Band } from './band';
import type { Desk, Say, Voice } from './desk';
import { ladder, nearest, rootNear, strings21 } from './notes';

const side = (x: number) => Math.max(-0.85, Math.min(0.85, x / 8 * 0.8));
/** 0 at the lamp … 1 at the curtain */
const far = (z: number) => Math.max(0, Math.min(1, -z / 110));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export class Foley {
  world: World | null = null; private last = new Map<string, number>(); private string = 3; private dir = 1; private glint = 0; private glintAt = -9; private breath: (Voice | null)[] = []; private busy: number[] = [];
  constructor(private desk: Desk, private band: Band) {}

  /** not more often than every `gap` seconds: fifty lanterns bursting at once are one sound, not fifty */
  private ok(kind: string, gap: number) { const t = this.desk.clock(); if (t - (this.last.get(kind) ?? -9) < gap) return false; this.last.set(kind, t); return true; }
  private p(inst: string, midi: number | null, say: Say, after = 0, always = false) { const t = this.desk.clock(); if (this.busy.length > 34) { this.busy = this.busy.filter((e) => e > t); if (this.busy.length > 34 && !always) return null; } const v = this.desk.play('fx', inst, midi, t + after, say); if (v) this.busy.push(v.end); return v; }
  private tones(lo: number, hi: number) { const c = this.band.chord(), L = c ? ladder(c, lo, hi) : []; return L.length ? L : strings21(lo, hi); }
  private five(lo: number, hi: number) { const c = this.band.chord(), L = c ? ladder(c, lo, hi, true) : []; return L.length > 2 ? L : strings21(lo, hi); }
  private root(near: number) { const c = this.band.chord(); return c ? rootNear(c, near) : nearest(strings21(near - 6, near + 6), near); }
  /** a figure on the grid of the music, so that echoes fall into its rhythm */
  private figure(inst: string, notes: number[], say: Say, step = 0.25, swell = 0) { const t = this.desk.clock(), at = Math.max(t, this.band.grid(t, 0.25)) - t, g = Math.min(0.14, Math.max(0.055, this.band.spb * step)); notes.forEach((m, i) => this.p(inst, m, { ...say, vel: (say.vel ?? 0.5) * (1 + swell * i) }, at + i * g)); }
  private roll(inst: string, n: number, from: number, to: number, vel: number, after = 0) { let t = after; for (let i = 0; i < n; i++) { this.p(inst, null, { vel: vel * (0.45 + 0.55 * i / n) }, t, true); t += mix(from, to, i / n); } }

  hear(h: Happening) {
    switch (h.type) {
      case 'shot': {
        // every shot plucks the next string: a volley becomes a run up and down the harmony
        const x = side(h.aim[0]) * 0.7, n = h.beads, L = this.tones(59, 84); this.string += this.dir; if (this.string >= L.length - 1) { this.string = L.length - 1; this.dir = -1; } if (this.string <= 0) { this.string = 0; this.dir = 1; }
        if (h.twin && !this.ok('twin', 0.02)) return; this.p('snap', null, { vel: h.auto ? 0.5 : 0.76, pan: x, rate: 1.04 - 0.035 * n }, 0, true); this.p('zheng', L[this.string], { vel: (h.auto ? 0.42 : 0.62) + 0.05 * n, dur: 0.3 + 0.25 * n, release: 0.4, pan: x }, 0, true);
        if (n) { this.p('tang', null, { vel: 0.45 + 0.08 * n, rate: 1.12 - 0.05 * n, pan: x }); this.p('zheng', this.root(47), { vel: 0.6 + 0.05 * n, dur: 0.5 + 0.2 * n, release: 0.5 }); } if (n >= 3) this.p('odaiko', null, { vel: 0.22 + 0.075 * n, dur: 0.5, release: 0.35 }); if (n >= 5) this.p('bell', nearest(this.tones(61, 76), 68), { vel: 0.3 + 0.06 * n, dur: 1.4, release: 1.2 });
        if (!h.hit) { const f = far(h.depth ? -Math.abs(h.depth) : h.to[2]); this.p('puncture', null, { vel: 0.4 + 0.05 * n, pan: side(h.aim[0]), rate: 0.9 + 0.16 * Math.random() - 0.05 * n, low: mix(5200, 2200, f) }, 0.03 + 0.08 * f); } break;
      }
      case 'hit': { if (!this.ok('hit', 0.028)) return; const f = far(h.at[2]), x = side(h.at[0]); this.p('puncture', null, { vel: Math.min(1, 0.46 + 0.06 * h.dmg), pan: x, rate: (h.weak ? 1.18 : 1) * (0.93 + 0.14 * Math.random()), low: mix(12000, 3600, f) }, 0.018 + 0.05 * f); if (h.weak && this.ok('weak', 0.07)) this.p('chime', nearest(this.tones(78, 92), 84), { vel: 0.5, pan: x, dur: 0.5, release: 0.5 }, 0.02); break; }
      case 'block': if (this.ok('block', 0.05)) { this.p('ban', null, { vel: 0.7, pan: side(h.at[0]), rate: 0.86 }); this.p('muyu', this.root(47), { vel: 0.62, pan: side(h.at[0]) }); } break;
      case 'kill': {
        if (!this.ok('kill', 0.04)) return; const f = far(h.at[2]), x = side(h.at[0]), big = Math.min(1, h.size / 3), n = Math.min(this.world?.chain ?? 0, 24); this.p('crumple', null, { vel: 0.55 + 0.4 * big, pan: x, rate: 1.18 - 0.38 * big, low: mix(14000, 4500, f) }, 0.02);
        if (this.ok('run', 0.11)) { const L = this.five(71, 95), k = Math.min(L.length - 3, Math.floor(n / 3)); this.figure('zheng', L.slice(k, k + 3), { vel: 0.44, pan: x, dur: 0.5, release: 0.4 }, 0.25, 0.12); } if (big > 0.45) { this.p('tang', null, { vel: 0.5 + 0.3 * big, pan: x }); this.p('bo', null, { vel: 0.4, pan: x, dur: 0.25, release: 0.3 }); } break;
      }
      case 'boom': if (this.ok('boom', 0.09)) { const x = side(h.at[0]), f = far(h.at[2]); this.p('odaiko', null, { vel: 0.85, pan: x * 0.4, dur: 0.8, release: 0.5, rate: 1.1 }); this.p('crumple', null, { vel: 0.9, pan: x, rate: 0.72, low: mix(12000, 5000, f) }); this.p('bo', null, { vel: 0.5, pan: x, dur: 0.4, release: 0.4 }); } break;
      case 'crackle': if (this.ok('crackle', 0.022)) { const x = side(h.at[0]); this.p('snap', null, { vel: 0.8, pan: x, rate: 1.25 + 0.5 * Math.random() }); this.p('puncture', null, { vel: 0.55, pan: x, rate: 1.4 + 0.3 * Math.random() }); } break;
      case 'pop': if (this.ok('pop', 0.032)) { const x = side(h.at[0]); this.p('puff', null, { vel: 0.5, pan: x, rate: 0.85 + 0.4 * Math.random() }); if (this.ok('spark', 0.085)) { const L = this.five(83, 95); this.p('handbell', L[Math.floor(Math.random() * L.length)], { vel: 0.26, pan: x, dur: 0.25, release: 0.3 }); } } break;
      case 'graze': { if (!this.ok('graze', 0.045)) return; const t = this.desk.clock(), L = this.five(78, 97); this.glint = t - this.glintAt < 1.3 ? Math.min(L.length - 1, this.glint + 1) : 0; this.glintAt = t; this.p('handbell', L[this.glint], { vel: 0.46, pan: side(h.at[0]), dur: 0.35, release: 0.5 }); this.p('wind', null, { vel: 0.5, pan: side(h.at[0]), rate: 2.2, skip: Math.random() * 2, attack: 0.03, dur: 0.06, release: 0.16 }); break; }
      case 'touch': this.p('skin', null, { vel: 0.8, rate: 0.9 }); this.p('puff', null, { vel: 0.7 }); break;
      case 'hurt': { const r = this.root(40); this.p('odaiko', null, { vel: 1 }, 0, true); this.p('shatter', null, { vel: 0.75, pan: side(h.at[0]) }, 0, true); this.p('crumple', null, { vel: 0.8, rate: 0.8, pan: side(h.at[0]) }, 0.02, true); for (const m of [r, r + 1, r + 7]) this.p('strings', m, { vel: 0.55, attack: 0.02, dur: 0.5, release: 1.1, to: -2, toAt: 0.12, slide: 0.9, low: 1600 }, 0, true); if (h.left === 1) this.p('gong', null, { vel: 0.45 }, 0.05, true); this.desk.duck(0.6, 1.8); break; }
      case 'gather': this.breathe(true); break;
      case 'burst': { const g = h.power, x = side(h.at[0]) * 0.5; this.breathe(false); this.p('wind', null, { vel: 0.9, rate: 1.7, attack: 0.03, dur: 0.18 + 0.2 * g, release: 0.7, pan: x }, 0, true); this.p('odaiko', null, { vel: 0.55 + 0.45 * g, dur: 0.9, release: 0.5 }, 0, true); this.p('gong', null, { vel: 0.3 + 0.4 * g, dur: 1.4 + 2 * g, release: 1.6 }, 0, true); this.p('sweep', null, { vel: 0.4 + 0.35 * g, name: 'up', rate: 1, dur: 0.7 + 0.8 * g, release: 0.5, skip: 0.5 }, 0.01, true); if (g > 0.4) this.p('tree', null, { vel: 0.35 + 0.3 * g, skip: 0.3 }, 0.08); break; }
      case 'window': { this.breathe(false); this.p('swell', null, { vel: 0.5, skip: 1.2 }, 0, true); this.p('sweep', null, { vel: 0.8, name: 'up' }, 0, true); this.p('odaiko', null, { vel: 1 }, 0, true); this.p('gong', null, { vel: 0.75 }, 0.02, true); this.p('bell', nearest(this.tones(61, 74), 66), { vel: 0.8 }, 0.04, true); for (const m of this.tones(59, 80).slice(0, 6)) this.p('strings', m, { vel: 0.5, attack: 0.25, dur: 1.6, release: 1.6, peak: 0.4 }, 0.05, true); this.p('tree', null, { vel: 0.5 }, 0.4, true); break; }
      case 'full': this.figure('chime', this.tones(71, 92).slice(-5), { vel: 0.42, dur: 0.9, release: 0.9 }, 0.25, 0.08); break;
      case 'bead': { const L = this.five(76, 97); this.p('chime', L[Math.min(L.length - 1, h.n - 1)], { vel: 0.20 + 0.045 * h.n, dur: 0.16, release: 0.4 }); if (h.n === 6) this.p('ling', null, { vel: 0.55 }); break; }
      case 'cut': if (this.ok('cut', 0.045)) { const x = side(h.at[0]); this.p('tear', null, { vel: 0.7, pan: x, rate: 0.9 + 0.35 * Math.random() }); if (this.ok('edge', 0.16)) { this.p('ling', null, { vel: 0.42, pan: x, dur: 0.7, release: 0.6 }); const L = this.tones(71, 90); this.p('zheng', L[Math.floor(Math.random() * L.length)], { vel: 0.5, pan: x, dur: 0.3 }); } } break;
      case 'dry': this.p('skin', null, { vel: 0.5, rate: 0.7 }); this.p('puff', null, { vel: 0.6, rate: 0.6 }); break;
      case 'fire': { if (!this.ok(h.heavy ? 'heavy' : 'fire', h.heavy ? 0.09 : 0.06)) return; const f = far(h.at[2]), x = side(h.at[0] * 0.7); this.p('puff', null, { vel: h.heavy ? 0.85 : 0.5, pan: x, rate: h.heavy ? 0.55 : 0.8 + 0.3 * Math.random(), low: mix(6000, 1800, f) }); if (h.heavy) this.p('tang', null, { vel: 0.4, pan: x, rate: 0.82, low: 1400 }); break; }
      case 'warn': { if (h.text === 'below') { this.p('rub', null, { vel: 0.7, dur: 1.2, release: 0.8 }); this.p('horn', this.root(40), { vel: 0.55, attack: 0.2, dur: 1, release: 0.8, from: -2, slide: 0.5, low: 900 }); } else if (h.text === 'moon') { this.p('scrape', null, { vel: 0.9 }); this.p('gong', null, { vel: 0.3 }, 0.6); } else if (h.text === 'peng') { this.p('sweep', null, { vel: 0.8, name: 'up' }); this.p('swell', null, { vel: 0.5, skip: 1 }); } else { this.p('sweep', null, { vel: 0.5, name: 'slow' }); this.p('bell', nearest(this.tones(61, 74), 66), { vel: 0.5 }, 0.1); } break; }
      case 'boss': this.p('gong', null, { vel: 1 }, 0, true); this.p('odaiko', null, { vel: 1 }, 0, true); this.roll('tang', 12, 0.13, 0.05, 0.8, 0.5); break;
      case 'phase': this.p('gong', null, { vel: 0.55, dur: 2, release: 1.5 }); this.roll('tangh', 7, 0.09, 0.05, 0.85); this.p('sweep', null, { vel: 0.5, name: 'down', dur: 1.2, release: 0.6 }); break;
      case 'bossdown': for (let i = 0; i < 6; i++) this.p('crumple', null, { vel: 0.9 - 0.08 * i, rate: 0.62 + 0.07 * i, pan: Math.sin(i * 2.4) * 0.6 }, i * 0.21, true); this.p('gong', null, { vel: 0.85 }, 0, true); this.p('odaiko', null, { vel: 1 }, 0, true); this.p('odaiko', null, { vel: 0.8 }, 0.42, true); this.p('sweep', null, { vel: 0.7, name: 'down' }, 0.3, true); this.p('bell', nearest(this.tones(61, 74), 66), { vel: 0.7 }, 1.0, true); this.tones(71, 95).forEach((m, i) => this.p('chime', m, { vel: 0.36, dur: 1.2, release: 1 }, 1.0 + i * 0.09, true)); break;
      case 'roar': this.roar(h.power); break;
      case 'chain': { const L = this.five(76, 97), k = Math.min(L.length - 2, h.n); this.figure('chime', [L[k - 1 < 0 ? 0 : k - 1], L[k + 1] ?? L[k]], { vel: 0.44, dur: 0.6, release: 0.6 }, 0.25, 0.1); break; }
      // carving a shadow plays its way up through the five tones; a whole one rings, and burns
      case 'carve': { const x = side(h.at[0] / 14); if (this.ok('carve', 0.05)) this.p('tear', null, { vel: 0.34 + 0.03 * h.power, pan: x, rate: 1.25 + 0.3 * Math.random(), low: 5200 }, 0.05); if (this.ok('carved', 0.12)) { const L = this.five(66, 95); this.p('chime', L[Math.min(L.length - 1, Math.floor(h.k * L.length))], { vel: 0.30 + 0.02 * h.power, pan: x, dur: 0.5, release: 0.8 }, 0.07); } break; }
      case 'lit': this.p('gong', null, { vel: 0.5, dur: 2.4, release: 2 }, 0, true); this.p('tree', null, { vel: 0.6, skip: 0.2 }, 0.05, true); this.p('bell', nearest(this.tones(61, 76), 68), { vel: 0.7, dur: 2, release: 1.6 }, 0.08, true); this.figure('zheng', this.tones(59, 88).slice(0, 9), { vel: 0.46, dur: 0.6, release: 0.6 }, 0.25, 0.05); for (let i = 0; i < 4; i++) this.p('crumple', null, { vel: 0.7 - 0.1 * i, rate: 0.7 + 0.08 * i, low: 5200, pan: Math.sin(i * 2.4) * 0.5 }, 1.75 + i * 0.24); break;
      case 'home': { const L = this.tones(64, 90), k = Math.min(L.length - 4, h.n * 2); this.figure('chime', L.slice(k, k + 4), { vel: 0.34, dur: 1.2, release: 1.2, pan: h.n % 2 ? -0.4 : 0.4 }, 0.5, 0.06); this.p('strings', L[k], { vel: 0.34, attack: 0.5, dur: 1.6, release: 1.6 }, 0, true); break; }
      case 'star': if (this.ok('star', 0.10)) { const L = this.five(88, 96); this.p('chime', L[Math.floor(Math.random() * L.length)], { vel: 0.2, pan: side(h.x), dur: 0.3, release: 0.5 }, 0.09); } break;
      case 'life': this.figure('zheng', this.tones(59, 84).slice(0, 7), { vel: 0.5 }, 0.25, 0.05); this.figure('chime', this.tones(76, 92).slice(0, 4), { vel: 0.4 }, 0.5); break;
      case 'out': this.breathe(false); break;
    }
  }

  /** the fist closes: air is drawn in, and something begins to sing under it */
  private breathe(on: boolean) { const t = this.desk.clock(); for (const v of this.breath) v?.stop(t, on ? 0.1 : 0.18); this.breath = []; if (!on) return; const r = this.root(56); this.breath = [this.p('wind', null, { vel: 0.8, attack: 1.6, dur: 4.4, release: 0.3, rate: 0.8 }, 0, true), this.p('bowed', r + 12, { vel: 0.5, attack: 1.3, dur: 4.4, release: 0.4 }, 0, true), this.p('strings', r, { vel: 0.42, attack: 1.8, dur: 4.4, release: 0.4, low: 1200 }, 0, true)]; }

  private roar(power: number) {
    const v = 0.45 + 0.5 * power, r = this.root(42);
    switch (this.world?.stage ?? 0) {
      // the kite: a hundred bamboo legs rattle, the reed on its back whistles
      case 0: for (let i = 0; i < 16; i++) this.p(i % 3 ? 'ban' : 'bang', null, { vel: v * (0.35 + 0.5 * Math.sin(i / 16 * Math.PI)), rate: 0.75 + 0.5 * (i % 5) / 5, pan: Math.sin(i * 1.7) * 0.6 }, i * 0.043 + 0.012 * Math.random(), true); this.p('flute', nearest(this.tones(80, 92), 87), { vel: v * 0.8, attack: 0.06, dur: 0.9, release: 0.5, to: -7, toAt: 0.12, slide: 0.8 }, 0, true); this.p('erhu', nearest(this.tones(70, 82), 78), { vel: v * 0.7, attack: 0.05, dur: 0.9, release: 0.4, to: -5, toAt: 0.15, slide: 0.8 }, 0.02, true); break;
      // the great fish: a call that climbs an octave through dark water
      case 1: this.p('horn', r - 5, { vel: v, attack: 0.25, dur: 1.9, release: 1.4, to: 12, toAt: 0.3, slide: 1.2, low: 850, peak: 0.6 }, 0, true); this.p('strings', r + 7, { vel: v * 0.8, attack: 0.4, dur: 1.9, release: 1.6, to: 12, toAt: 0.3, slide: 1.3, low: 1500, peak: 0.6 }, 0.05, true); this.p('bowed', r + 19, { vel: v * 0.6, attack: 0.5, dur: 1.6, release: 1.8, to: 7, toAt: 0.5, slide: 1 }, 0.1, true); break;
      // the New Year beast: a rubbed drum skin and two horns that do not agree
      case 2: this.p('rub', null, { vel: Math.min(1, v + 0.2) }, 0, true); this.p('horn', r, { vel: v, attack: 0.05, dur: 0.9, release: 0.5, from: -3, slide: 0.25, to: -4, toAt: 0.5, low: 2200 }, 0, true); this.p('horn', r + 1, { vel: v * 0.8, attack: 0.05, dur: 0.9, release: 0.5, from: -3, slide: 0.25, to: -4, toAt: 0.5, low: 2200 }, 0.02, true); this.p('bo', null, { vel: 0.5 }, 0.05, true); break;
      // the hound: a howl up to the moon and down again
      default: for (const [inst, up, g] of [['horn', 9, 1], ['erhu', 21, 0.7], ['strings', 9, 0.6]] as const) { this.p(inst, r + up, { vel: v * g, attack: 0.10, dur: 1.15, release: 0.25, to: 7, toAt: 0.10, slide: 0.5, low: 3000 }, 0, true); this.p(inst, r + up + 7, { vel: v * g * 0.9, attack: 0.12, dur: 0.8, release: 0.7, to: -9, toAt: 0.25, slide: 0.8, low: 2400 }, 1.12, true); }
    }
  }

  touch(kind: 'aim' | 'choose' | 'letter' | 'card' | 'mark', i = 0) {
    if (kind === 'aim') { if (this.ok('aim', 0.07)) { this.p('ban', null, { vel: 0.3, rate: 1.5 }); this.p('zheng', nearest(this.tones(71, 84), 78), { vel: 0.24, dur: 0.2 }); } }
    if (kind === 'choose') { this.p('snap', null, { vel: 0.8 }); this.p('puncture', null, { vel: 0.7 }, 0.03); for (const [k, m] of this.tones(59, 80).slice(1, 5).entries()) this.p('zheng', m, { vel: 0.5, dur: 1 }, 0.01 + k * 0.022); }
    if (kind === 'mark') this.figure('chime', this.tones(76, 95).slice(0, 3), { vel: 0.42, dur: 0.7, release: 0.7 }, 0.25, 0.1);
    // four strokes, one per letter: 6 1 2 3, and the sky rings after the last
    if (kind === 'letter') { const m = [68, 71, 73, 75][i] ?? 68; this.p('snap', null, { vel: 0.9 }, 0, true); this.p('puncture', null, { vel: 1, rate: 0.72 }, 0.03, true); this.p('odaiko', null, { vel: 0.55 + 0.13 * i, dur: 1.2, release: 0.8 }, 0.03, true); for (const [o, v] of [[0, 0.95], [-12, 0.8], [-24, 0.6]]) this.p('zheng', m + o, { vel: v }, 0.03, true); this.p('chime', m + 12, { vel: 0.4 }, 0.05, true); if (i === 3) { this.p('gong', null, { vel: 0.5 }, 0.04, true); this.p('sweep', null, { vel: 0.5, name: 'up' }, 0.3, true); this.p('tree', null, { vel: 0.4 }, 0.5, true); } }
    // the night watchman walks past: one slow stroke for the hour, then quick ones to count it
    if (kind === 'card') { const t = this.desk.clock(), at = Math.max(0.35, this.band.grid(t, 1) - t), u = 0.46; const S = [[0, 1.6], [0, 0.8, 2.4, 3.2], [0, 1.6, 2.4], [0, 1.6, 2.4, 3.2], [0, 1.6, 2.4, 3.2, 4]][i] ?? [0]; S.forEach((b, k) => { this.p('bang', null, { vel: k ? 0.8 : 1, rate: 0.78, pan: -0.25 }, at + b * u, true); if (k === 0 || (i === 1 && k === 2)) this.p('luo', null, { vel: 0.55, rate: 0.9, pan: 0.2 }, at + b * u + 0.02, true); }); }
  }
}

/** what the night sounds like when nobody plays: wind, crickets, water, birds */
export type Weather = 'hush' | 'pines' | 'water' | 'fair' | 'sky' | 'dawn' | 'none';
const SKY: Record<Weather, { type: BiquadFilterType; f: number; swing: number; q: number; gain: number; call?: [string, number, number] }> = {
  hush: { type: 'bandpass', f: 380, swing: 0.5, q: 0.7, gain: 0.30, call: ['cricket', 0.75, 0.6] }, pines: { type: 'bandpass', f: 520, swing: 0.6, q: 0.8, gain: 0.26, call: ['cricket', 0.9, 0.6] }, water: { type: 'lowpass', f: 210, swing: 0.4, q: 0.6, gain: 0.42, call: ['bubble', 1.7, 0.6] }, fair: { type: 'bandpass', f: 300, swing: 0.3, q: 0.8, gain: 0.10 }, sky: { type: 'bandpass', f: 1050, swing: 0.7, q: 1.6, gain: 0.26 }, dawn: { type: 'bandpass', f: 700, swing: 0.4, q: 0.6, gain: 0.10, call: ['bird', 0.8, 0.8] }, none: { type: 'lowpass', f: 200, swing: 0, q: 0.5, gain: 0 },
};
export class Air {
  private filter: BiquadFilterNode; private gain: GainNode; private kind: Weather = 'none'; private next = 0; private call = 0;
  constructor(private desk: Desk) { const c = desk.ctx, t = desk.bank.pick('wind', null), s = c.createBufferSource(); this.filter = c.createBiquadFilter(); this.gain = c.createGain(); this.gain.gain.value = 0; s.buffer = t?.buffer ?? null; s.loop = true; s.connect(this.filter).connect(this.gain).connect(desk.fx); s.start(); }
  set(k: Weather) { if (k === this.kind) return; this.kind = k; const S = SKY[k]; this.filter.type = S.type; this.filter.Q.value = S.q; this.next = 0; }
  update() { const t = this.desk.clock(), S = SKY[this.kind]; if (t >= this.next) { this.next = t + 0.5; const g = 0.5 + 0.5 * Math.sin(t * 0.31) * Math.sin(t * 0.127 + 1); this.filter.frequency.setTargetAtTime(S.f * (1 + S.swing * (g - 0.5)), t, 0.9); this.gain.gain.setTargetAtTime(S.gain * (0.55 + 0.45 * g), t, 0.9); } if (S.call && t >= this.call) { this.call = t + S.call[1] * (0.4 + 1.2 * Math.random()); this.desk.play('fx', S.call[0], null, t + 0.02, { vel: S.call[2] * (0.5 + 0.5 * Math.random()), pan: Math.random() * 1.6 - 0.8, rate: 0.94 + 0.12 * Math.random() }); } }
}
export type { P3 };

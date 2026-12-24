/** The band: reads the score bar by bar, just ahead of time, and listens to how hot the evening is. */
import type { Desk, Say } from './desk';
import { type Bars, type Chord, type Note, harmony, ladder, nearest, rootNear, strings21, tune } from './notes';

export interface Bar { /** in the section */ n: number; count: number; beats: number; heat: number; last: boolean; /** how often this section came round */ pass: number; total: number; dark: boolean; harmony: { at: number; chord: Chord }[]; at(beat: number): Chord; rnd(): number }
export interface Cue { at: number; inst: string; midi: number | null; say: Say; /** beats */ len?: number }
export type Player = (b: Bar) => Cue[];
/** joins in from this heat on, leaves above `to`; `dark` parts stay when the moon is eaten */
export interface Part { from: number; to?: number; in?: string; dark?: boolean; play: Player }
export interface Voicing { who: string; text: string; up?: number; vel?: number; from?: number; to?: number }
export interface Section { chords: string; tunes?: Voicing[] }
export interface Piece { name: string; bpm: number; beats: number; form: string; /** the section to come back to after the last one; what stands before it is heard once */ back?: number; sections: Record<string, Section>; parts: Part[]; /** seconds of silence before the first bar */ breath?: number }

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/* ------------------------------------------------------------------ hands of the players */
/** a pattern of rungs, climbed on the notes of the harmony; the last bar of a section ends in a run over the strings */
export function strum(o: { inst?: string; shapes: number[][]; step?: number; lo: number; hi: number; vel: number; rest?: number; color?: boolean; run?: boolean }): Player {
  return (b) => {
    const step = o.step ?? 0.5, shape = o.shapes[(b.n + b.pass) % o.shapes.length], out: Cue[] = [], n = Math.round(b.beats / step), run = o.run && b.last, until = run ? n - Math.round(1 / step) : n; const breath = 0.86 + 0.14 * Math.sin((b.n + 0.5) / b.count * Math.PI);
    for (let i = 0; i < until; i++) { const at = i * step, on = at % 1 < 1e-6, half = (at * 2) % 1 < 1e-6; if (!on && b.rnd() < (o.rest ?? 0)) continue; const L = ladder(b.at(at), o.lo, o.hi, o.color), k = shape[i % shape.length]; if (k < 0) continue; out.push({ at, inst: o.inst ?? 'zheng', midi: L[Math.min(k, L.length - 1)], say: { vel: o.vel * breath * (i === 0 ? 1.12 : on ? 1 : half ? 0.8 : 0.66) * (0.94 + 0.12 * b.rnd()) } }); }
    if (run) { const up = b.pass % 2 === 0, S = strings21(o.lo + 5, o.hi + 6), m = Math.min(S.length, 12), pick = up ? S.slice(-m) : S.slice(-m).reverse(); pick.forEach((midi, i) => out.push({ at: b.beats - 1 + 0.94 * (i / m) ** 0.88, inst: o.inst ?? 'zheng', midi, say: { vel: o.vel * (0.55 + 0.4 * i / m) } })); }
    return out;
  };
}
/** r root, 5 fifth, o octave; one letter per half beat unless `step` says otherwise */
export function bass(o: { inst: string; pattern: string; vel: number; step?: number; low?: number; hold?: number }): Player {
  const bars = o.pattern.split('|').map((s) => s.replace(/\s/g, '')); return (b) => { const step = o.step ?? 0.5, p = bars[b.n % bars.length], out: Cue[] = []; for (let i = 0; i < p.length; i++) { if (p[i] === '.') continue; const c = b.at(i * step), r = rootNear(c, o.low ?? 40), midi = p[i] === 'o' ? r + 12 : p[i] === '5' ? nearest(ladder(c, r + 4, r + 9, true), r + 7) : r; out.push({ at: i * step, inst: o.inst, midi, say: { vel: o.vel * (i === 0 ? 1 : 0.8) * (0.95 + 0.1 * b.rnd()), release: 0.3 }, len: o.hold }); } return out; };
}
/** long tones, every voice walks to the nearest note of the next harmony */
export function pads(o: { inst: string; voices: [number, number][]; vel: number; attack?: number; release?: number; root?: number }): Player {
  const last: number[] = o.voices.map(([a, z]) => (a + z) / 2); return (b) => { const out: Cue[] = []; for (const [i, h] of b.harmony.entries()) { const end = b.harmony[i + 1]?.at ?? b.beats, used = new Set<number>(); o.voices.forEach(([lo, hi], v) => { const L = ladder(h.chord, lo, hi).filter((m) => !used.has(m)); if (!L.length) return; const m = nearest(L, last[v] * 0.7 + (lo + hi) / 2 * 0.3); used.add(m); last[v] = m; out.push({ at: h.at, inst: o.inst, midi: m, len: end - h.at, say: { vel: o.vel, attack: o.attack ?? 0.5, release: o.release ?? 0.9 } }); }); if (o.root) out.push({ at: h.at, inst: o.inst, midi: rootNear(h.chord, o.root), len: end - h.at, say: { vel: o.vel, attack: (o.attack ?? 0.5) * 0.6, release: o.release ?? 0.9 } }); } return out; };
}
/** drums: one sign per step, 1-9 is how hard, bars divided by |, after // comes what is played at the end of a section */
export function beat(inst: string, pattern: string, o: { vel?: number; midi?: number; name?: string; dur?: number } = {}): Player {
  const [main, fill] = pattern.split('//').map((p) => p.split('|').map((s) => s.replace(/\s/g, ''))); return (b) => { const p = b.last && fill ? fill[b.pass % fill.length] : main[b.n % main.length], out: Cue[] = []; for (let i = 0; i < p.length; i++) if (p[i] !== '.') out.push({ at: i * b.beats / p.length, inst, midi: o.midi ?? null, say: { vel: Number(p[i]) / 9 * (o.vel ?? 1) * (0.93 + 0.14 * b.rnd()), name: o.name, dur: o.dur } }); return out; };
}
/** now and then a single high note, never on the beat */
export function sparkle(o: { inst: string; lo: number; hi: number; vel: number; chance: number }): Player { return (b) => { const out: Cue[] = []; for (let i = 0; i < b.beats * 2; i++) if (b.rnd() < o.chance / b.beats) { const L = ladder(b.at(i / 2), o.lo, o.hi, true); out.push({ at: i / 2 + 0.25 * Math.floor(b.rnd() * 2), inst: o.inst, midi: L[Math.floor(b.rnd() * L.length)], say: { vel: o.vel * (0.6 + 0.4 * b.rnd()) } }); } return out; }; }
/** one stroke at the beginning of every n-th bar */
export function toll(inst: string, o: { every: number; at?: number; vel: number; near?: number; name?: string }): Player { return (b) => (b.total % o.every === (o.at ?? 0) ? [{ at: 0, inst, midi: o.near ? nearest(ladder(b.at(0), o.near - 7, o.near + 7), o.near) : null, say: { vel: o.vel, name: o.name } }] : []); }
/** something that grows into the next section */
export function rise(inst: string, vel: number, lead: number): Player { return (b) => (b.last ? [{ at: b.beats - lead, inst, midi: null, say: { vel } }] : []); }

/** how each instrument sings a line */
const VOICE: Record<string, { attack: number; tie: number; vib: number; vibAt: number; release: number; peak: number; bend: number }> = {
  xiao: { attack: 0.05, tie: 0.09, vib: 0.16, vibAt: 0.45, release: 0.22, peak: 0.35, bend: 0.8 }, flute: { attack: 0.03, tie: 0.06, vib: 0, vibAt: 0, release: 0.18, peak: 0.3, bend: 0.4 }, erhu: { attack: 0.06, tie: 0.05, vib: 0, vibAt: 0, release: 0.20, peak: 0.45, bend: 1 },
  strings: { attack: 0.16, tie: 0.12, vib: 0, vibAt: 0, release: 0.4, peak: 0.5, bend: 0.25 }, horn: { attack: 0.07, tie: 0.10, vib: 0, vibAt: 0, release: 0.3, peak: 0.4, bend: 0 }, bowed: { attack: 0.3, tie: 0.3, vib: 0, vibAt: 0, release: 0.8, peak: 0.5, bend: 0 },
};
function sing(v: Voicing, bars: Note[][]): Player {
  let prev: { midi: number; end: number } | null = null; const up = (v.up ?? 0) * 12, V = VOICE[v.who];
  return (b) => {
    const notes = bars[b.n] ?? [], out: Cue[] = []; if (b.n === 0) prev = null;
    for (const n of notes) {
      const midi = n.midi + up, at = b.n * b.beats + n.at, tied = !!prev && Math.abs(prev.end - at) < 0.02, vel = (v.vel ?? 0.6) * (0.93 + 0.1 * b.rnd()) * (n.at === 0 ? 1.03 : 1);
      if (!V) { // plucked and struck: grace notes and the press of the left hand behind the bridge
        if (n.grace !== null) out.push({ at: n.at - 0.11, inst: v.who, midi: n.grace + up, say: { vel: vel * 0.6, dur: 0.12 } });
        out.push({ at: n.at, inst: v.who, midi, len: n.len + 1.5, say: { vel, from: n.slide ? -2 : undefined, slide: 0.14 } }); if (n.len >= 2 && v.who === 'zheng') { const c = ladder(b.at(n.at), midi - 13, midi - 3); if (c.length) out.push({ at: n.at + 0.03, inst: v.who, midi: c[c.length - 1], say: { vel: vel * 0.5 } }); }
      } else {
        const step = prev ? prev.midi - midi : 0, bend = tied && Math.abs(step) <= 5 && (n.slide || b.rnd() < V.bend * 0.55) ? Math.max(-2.2, Math.min(2.2, step)) : n.slide ? -1 : !tied && V.bend > 0.5 ? -0.35 : 0;
        if (n.grace !== null) out.push({ at: n.at - 0.10, inst: v.who, midi: n.grace + up, len: 0.12, say: { vel: vel * 0.8, attack: 0.012, release: 0.05, skip: 0.06 } });
        out.push({ at: n.at, inst: v.who, midi, len: n.len - (n.len > 2.5 ? 0.35 : 0), say: { vel, attack: tied ? V.tie : V.attack, release: V.release, vib: n.len >= 1.4 ? V.vib : 0, vibAt: V.vibAt, peak: V.peak, from: bend || undefined, slide: Math.abs(bend) > 1 ? 0.11 : 0.08, skip: tied && v.who !== 'strings' ? 0.09 : 0 } });
      }
      prev = { midi, end: at + n.len };
    }
    return out;
  };
}

interface Plan { piece: Piece; order: string[]; sections: Map<string, { bars: Bars; parts: Part[] }> }
export function prepare(piece: Piece): Plan {
  const order = piece.form.trim().split(/\s+/), sections: Plan['sections'] = new Map(); for (const k of new Set(order)) {
    const s = piece.sections[k]; if (!s) throw new Error(`${piece.name}: no section ${k}`); const bars = harmony(s.chords, piece.beats), parts = piece.parts.filter((p) => !p.in || p.in.split(' ').includes(k));
    for (const t of s.tunes ?? []) { let read: Note[][]; try { read = tune(t.text, piece.beats); } catch (e) { throw new Error(`${piece.name}, section ${k}, ${t.who}: ${(e as Error).message}`); } if (read.length !== bars.length) throw new Error(`${piece.name}, section ${k}, ${t.who}: ${read.length} bars of tune over ${bars.length} bars of harmony`); parts.push({ from: t.from ?? 0, to: t.to, play: sing(t, read) }); }
    sections.set(k, { bars, parts });
  }
  return { piece, order, sections };
}

export class Band {
  /** 0 alone with the zither … 3 everybody */ heat = 0; dark = false; piece: Piece | null = null; onBar: ((b: Bar, at: number, sec: number) => void) | null = null;
  private plan: Plan | null = null; private queue: { t: number; c: Cue; sec: number }[] = []; private next = 0; private at = 0; private place = 0; private n = 0; private total = 0; private passes = new Map<string, number>(); private seed = 12345; private history: { t: number; chord: Chord }[] = []; private barAt = 0;
  constructor(private desk: Desk) {}
  private rnd = () => { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; };
  get spb() { return this.piece ? 60 / this.piece.bpm : 0.6; }

  /** change the piece on the next beat (or bar); whatever is still sounding fades under it */
  play(piece: Piece | null, o: { on?: 'now' | 'beat' | 'bar'; fade?: number } = {}) {
    const now = this.desk.clock(); let t = now + 0.04; if (this.piece && o.on !== 'now') { const g = this.spb * (o.on === 'bar' ? this.piece.beats : 1); if (this.barAt <= now + 1) t = this.barAt + Math.ceil((now + 0.06 - this.barAt) / g) * g; }
    this.queue = this.queue.filter((q) => q.t < t - 0.01); this.desk.hush(t, o.fade ?? 0.9); this.piece = piece; if (!piece) { this.plan = null; return; }
    this.plan = prepare(piece); this.next = t + (piece.breath ?? 0); this.at = 0; this.place = 0; this.n = 0; this.total = 0; this.passes.clear();
  }
  /** call often: writes the next bars and hands the notes over shortly before they are due */
  pump(ahead = 0.22) {
    const now = this.desk.clock(); if (this.plan) { if (this.next < now - 0.15) { const lost = now + 0.08 - this.next; this.next += lost; this.queue = []; } while (this.next < now + ahead + 0.12) this.write(); }
    if (this.queue.length && this.queue[0].t < now + ahead) { let i = 0; while (i < this.queue.length && this.queue[i].t < now + ahead) { const q = this.queue[i++]; const s = q.c.say; this.desk.play('music', q.c.inst, q.c.midi, q.t, q.c.len ? { ...s, dur: s.dur ?? q.c.len * q.sec } : s); } this.queue.splice(0, i); }
  }
  private write() {
    const P = this.plan!, piece = P.piece, key = P.order[this.place], S = P.sections.get(key)!, sec = 60 / piece.bpm, H = S.bars[this.n], b: Bar = { n: this.n, count: S.bars.length, beats: piece.beats, heat: this.heat, last: this.n === S.bars.length - 1, pass: this.passes.get(key) ?? 0, total: this.total, dark: this.dark, harmony: H, at: (x) => { let c = H[0].chord; for (const h of H) if (h.at <= x + 1e-6) c = h.chord; return c; }, rnd: this.rnd };
    for (const h of H) this.history.push({ t: this.next + h.at * sec, chord: h.chord }); if (this.history.length > 40) this.history.splice(0, 20);
    for (const p of S.parts) { if (this.dark && !p.dark) continue; if (p.to !== undefined && this.heat > p.to) continue; const k = p.from <= 0 ? 1 : clamp((this.heat - p.from + 0.12) / 0.4); if (k <= 0) continue; for (const c of p.play(b)) { const drum = c.midi === null, t = this.next + c.at * sec + (this.rnd() + this.rnd() - 1) * (drum ? 0.004 : 0.009); this.queue.push({ t, c: { ...c, say: { ...c.say, vel: (c.say.vel ?? 0.6) * (0.68 + 0.32 * k) } }, sec }); } }
    this.queue.sort((x, y) => x.t - y.t); this.onBar?.(b, this.next, sec); this.barAt = this.next; this.next += piece.beats * sec; this.n++; this.total++; if (this.n >= S.bars.length) { this.n = 0; this.passes.set(key, b.pass + 1); if (++this.place >= P.order.length) this.place = piece.back ?? 0; }
  }
  /** the harmony that is sounding right now: hits and grazes borrow their pitch from it */
  chord(t = this.desk.clock()): Chord | null { let c: Chord | null = null; for (const h of this.history) if (h.t <= t + 0.03) c = h.chord; return c; }
  /** the next moment that sits on the grid of sixteenths, for echoes that may wait a little */
  grid(t = this.desk.clock(), step = 0.25) { if (!this.piece) return t; const g = this.spb * step; return this.barAt + Math.ceil((t - this.barAt) / g - 0.12) * g; }
}

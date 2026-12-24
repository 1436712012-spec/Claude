/**
 * Numbered notation, the way Chinese music is written down: 1 2 3 5 6 are the five notes, 1 = B like the strings of the zither.
 *   6, one octave lower   3' one octave higher   _ half as long   = a quarter as long   . dotted   - one beat longer
 *   0 rest   ~3 slide into it   [2]3 grace note first   | bar line (checked: a bar with a missing beat is an error)
 */
export const DO = 59;
const STEP: Record<string, number> = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 };
export interface Note { at: number; len: number; midi: number; slide: boolean; grace: number | null }
const TOKEN = /^(?:\[([1-7])([,']*)\])?(~)?([0-7])([,']*)([_=]*)(\.?)(-*)$/;
const octave = (m: string) => 12 * ((m.match(/'/g)?.length ?? 0) - (m.match(/,/g)?.length ?? 0));

export function tune(text: string, beats: number): Note[][] {
  const bars: Note[][] = []; for (const [n, bar] of text.trim().split('|').entries()) {
    const out: Note[] = []; let at = 0; for (const tok of bar.trim().split(/\s+/)) {
      const m = TOKEN.exec(tok); if (!m) throw new Error(`bar ${n + 1}: cannot read "${tok}"`); const [, g, go, sl, d, o, cut, dot, hold] = m; let len = 1; for (const c of cut) len *= c === '_' ? 0.5 : 0.25; if (dot) len *= 1.5; len += hold.length;
      if (d !== '0') out.push({ at, len, midi: DO + STEP[d] + octave(o), slide: !!sl, grace: g ? DO + STEP[g] + octave(go) : null }); at += len;
    }
    if (Math.abs(at - beats) > 1e-6) throw new Error(`bar ${n + 1} has ${at} beats instead of ${beats}: ${bar.trim()}`); bars.push(out);
  }
  return bars;
}

/** a harmony made of the same five notes; only the ground under them moves (4 = E is allowed in the bass) */
export interface Chord { root: number; tones: number[]; color: number[] }
const H = (root: number, tones: string, color: string): Chord => ({ root, tones: [...tones].map((d) => STEP[d]), color: [...color].map((d) => STEP[d]) });
const CHORDS: Record<string, Chord> = { 1: H(0, '135', '62'), 2: H(2, '263', '51'), 3: H(4, '351', '26'), 4: H(5, '613', '52'), 5: H(7, '521', '63'), 6: H(9, '613', '52'), '6s': H(9, '623', '51'), '3s': H(4, '356', '21'), '1/3': H(4, '135', '62') };
export type Bars = { at: number; chord: Chord }[][];
export function harmony(text: string, beats: number): Bars { return text.trim().split(/\s+/).map((bar) => { const p = bar.split(':'); return p.map((name, i) => { const chord = CHORDS[name]; if (!chord) throw new Error('unknown harmony ' + name); return { at: i * beats / p.length, chord }; }); }); }

const FIVE = [0, 2, 4, 7, 9];
const rungs = (pcs: number[], lo: number, hi: number) => { const out: number[] = []; for (let m = Math.ceil(lo); m <= hi; m++) if (pcs.includes((((m - DO) % 12) + 12) % 12)) out.push(m); return out; };
/** the notes of a harmony between two pitches */
export const ladder = (c: Chord, lo: number, hi: number, color = false) => rungs(color ? [...c.tones, ...c.color] : c.tones, lo, hi);
/** all five notes between two pitches */
export const strings21 = (lo: number, hi: number) => rungs(FIVE, lo, hi);
export const nearest = (list: number[], m: number) => list.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));
export const rootNear = (c: Chord, m: number) => { const pc = c.root; let r = DO + pc; while (r - m > 6) r -= 12; while (m - r > 6) r += 12; return r; };

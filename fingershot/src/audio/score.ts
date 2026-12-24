/**
 * The music of one night, in the five notes of the old tuning. The five watches walk through its five modes:
 * yu (6), shang (2), zhi (5), jue (3) and at last gong (1), the bright one: the melody that was alone in the dark on the
 * first watch comes home in daylight on the last.
 * Heat: 0 = a zither and somebody humming … 3 = everybody. Parts enter and leave at bar lines only.
 */
import { type Bar, type Cue, type Piece, type Player, bass, beat, pads, rise, sparkle, strum, toll } from './band';
import { ladder, rootNear } from './notes';

/* ------------------------------------------------------------------ tunes that are used more than once */
const THEME = `6,. 2_ 3- | 1 2_ 1_ 6,- | 6,. 2_ 3 5 | ~3-- 0 | 6. 5_ 3- | 2 3_ 2_ 1- | 6, 1 2 3 | 6,---`;
/** the same tune with the flowers a zither player adds */
const FLOWERS = `6,_ 1_ 2_ 3_ 3- | [3]2_ 3_ 2_ 1_ 6,- | 6,_ 1_ 2_ 3_ 5_ 6_ 5 | [2]3-- 0 | 6_ 1'_ 6_ 5_ 3- | 2_ 3_ 5_ 2_ 1- | 6,_ 1_ 2_ 1_ 2_ 3_ 5_ 3_ | 6,---`;
const THEME_H = '6 4 1/3 5 6 4 2:5 6s';
const ANSWER = `0 0 0 3_ 5_ | 6-- 5 | 3- 2- | 0_ 5_ 6_ 1'_ 2'- | 3'- 2'_ 1'_ 6 | 1'-- 6 | 6- 5- | 3---`;
const CLIMB = `6 1' 2'- | 3'. 2'_ 1' 6 | 5- 6 1' | ~2'--- | 3'. 5'_ 3' 2' | 1'. 2'_ 1' 6 | 5 6 3 5 | ~6---`;
const CLIMB_H = '4 6 1 5 1/3 4 3s:5 6';
const UNDER = `1- 6,- | 1- 3- | 3- 2- | 5--- | 5- 3- | 3- 1- | 3- 2- | 3---`;
/** the theme in the bright mode */
const HOME = `1. 3_ 5- | 3 5_ 3_ 1- | 1. 3_ 5 6 | ~5-- 0 | 1'. 6_ 5- | 3 5_ 3_ 2- | 6, 1 2 3 | 1---`;
const HOME_H = '1 6 1/3 5 4 1/3 2:5 1';
const SUNRISE = `6 1' 2'- | 3'. 2'_ 1' 6 | 5- 6 1' | ~2'--- | 3'. 5'_ 3' 2' | 1'. 2'_ 3' 5' | 6' 5' 3' 2' | ~1'---`;
const SUNRISE_H = '4 6 1 5 1/3 4 2:5 1';

/* ------------------------------------------------------------------ a few players that do only one thing */
/** something very large calls from below: a horn that slides, answered a fifth higher */
const whale = (every: number, vel: number): Player => (b) => { const k = b.total % every; if (k !== 1 && k !== 3) return []; const r = rootNear(b.at(0), 45), up = k === 1 ? 7 : 5; return [{ at: 0.2, inst: 'horn', midi: r, len: b.beats * 0.95, say: { vel, attack: 0.5, release: 1.4, to: up, toAt: 0.7, slide: 1.1, low: 900, peak: 0.45 } }, { at: 0.35, inst: 'strings', midi: r + 12, len: b.beats * 0.9, say: { vel: vel * 0.55, attack: 0.7, release: 1.6, to: up, toAt: 0.6, slide: 1.2, low: 1400, peak: 0.5 } }]; };
/** two soft strokes, like the thing in your chest */
const heartbeat = (vel: number, gap = 0.5): Player => (b) => { const out: Cue[] = []; for (let i = 0; i < b.beats; i += 2) out.push({ at: i, inst: 'odaiko', midi: null, say: { vel, rate: 0.94, dur: 0.4 } }, { at: i + gap, inst: 'odaiko', midi: null, say: { vel: vel * 0.62, rate: 0.9, dur: 0.4 } }); return out; };
/** a tone that leans on the note below before it arrives */
const drone = (inst: string, near: number, vel: number, every = 1): Player => (b) => (b.total % every ? [] : [{ at: 0, inst, midi: rootNear(b.at(0), near), len: b.beats * every, say: { vel, attack: 1.2, release: 1.6, peak: 0.5 } }]);
/** a fast tremolo of one finger on one string, only on long bars: the lute player's trick lent to the zither */
const shiver = (lo: number, hi: number, vel: number, every: number): Player => (b: Bar) => { if (b.total % every !== every - 1) return []; const L = ladder(b.at(0), lo, hi), m = L[Math.floor(L.length / 2)], out: Cue[] = [], n = b.beats * 4; for (let i = 0; i < n; i++) out.push({ at: i / 4, inst: 'zheng', midi: i % 8 === 0 && L[0] ? L[0] : m, say: { vel: vel * (0.45 + 0.55 * i / n), dur: 0.35 } }); return out; };
/** a tumble of drums before the door opens */
const tumble = (inst: string, vel: number, beats = 1): Player => (b) => { if (!b.last) return []; const n = beats * 8; return Array.from({ length: n }, (_, i) => ({ at: b.beats - beats + beats * (i / n) ** 0.92, inst, midi: null, say: { vel: vel * (0.35 + 0.65 * (i / n) ** 1.4) } })); };

const WALK = [[0, 2, 4, 5, 6, 5, 4, 2], [0, 3, 4, 6, 5, 4, 3, 2], [0, 2, 3, 5, 7, 5, 3, 2], [0, 3, 5, 4, 6, 4, 5, 3]];
const SOFT = { voices: [[51, 61], [56, 66], [63, 73]] as [number, number][] };

/* ================================================================== around the game */
export const TITLE: Piece = {
  name: '题 · 夜未央', bpm: 63, beats: 4, form: 'I A B A2 C', back: 1, breath: 0.2,
  sections: {
    I: { chords: '6 6s' }, A: { chords: THEME_H, tunes: [{ who: 'zheng', text: THEME, up: 1, vel: 0.62 }] }, B: { chords: CLIMB_H, tunes: [{ who: 'xiao', text: CLIMB, vel: 0.62 }, { who: 'strings', text: UNDER, vel: 0.34 }] },
    A2: { chords: THEME_H, tunes: [{ who: 'xiao', text: THEME, up: 1, vel: 0.6 }, { who: 'zheng', text: FLOWERS, up: 1, vel: 0.42 }] }, C: { chords: '4 5 6 6s 4 5 1/3 6s', tunes: [{ who: 'erhu', text: `3'-- 2'_ 1'_ | 2'- 5- | 6-- 1' | ~6--- | 3'-- 5' | 2'- 1'_ 6_ 5 | 6- 5- | ~3---`, vel: 0.5 }] },
  },
  parts: [
    { from: 0, play: strum({ shapes: [[0, 2, 4, 5, 6, 5, 4, 5], [0, 3, 5, 6, 7, 6, 5, 3]], lo: 44, hi: 72, vel: 0.36, rest: 0.12 }) },
    { from: 0, play: pads({ inst: 'strings', ...SOFT, vel: 0.26, attack: 1.4, release: 1.6, root: 40 }) },
    { from: 0, in: 'I A2 C', play: pads({ inst: 'glass', voices: [[73, 80]], vel: 0.3, attack: 1.6, release: 2 }) }, { from: 0, play: sparkle({ inst: 'chime', lo: 80, hi: 92, vel: 0.26, chance: 0.35 }) }, { from: 0, play: toll('gong', { every: 16, vel: 0.2 }) },
  ],
};
export const LENS: Piece = {
  name: '对光', bpm: 84, beats: 4, form: 'A B', sections: { A: { chords: '1 6 4 5' }, B: { chords: '1/3 4 2 5' } },
  parts: [{ from: 0, play: strum({ shapes: [[0, 3, 5, 6, 7, 6, 5, 6], [0, 4, 5, 7, 6, 5, 4, 5]], lo: 47, hi: 78, vel: 0.36, rest: 0.1 }) }, { from: 0, play: pads({ inst: 'strings', ...SOFT, vel: 0.22, attack: 1.2, release: 1.4 }) }, { from: 0, play: sparkle({ inst: 'chime', lo: 80, hi: 92, vel: 0.24, chance: 0.6 }) }, { from: 0, play: bass({ inst: 'pizz', pattern: 'r.....5.', vel: 0.4 }) }],
};
export const LESSON: Piece = {
  name: '拜师', bpm: 90, beats: 4, form: 'I A B A C', back: 1,
  sections: {
    I: { chords: '1 5' }, A: { chords: '1 6 4 5 1 6 2:5 1', tunes: [{ who: 'xiao', text: `5 3_ 5_ 6 5 | 3. 2_ 1- | 2 1_ 2_ 3 5 | ~2--- | 5 3_ 5_ 1' 6 | 5. 3_ 6,- | 2_ 3_ 5 2_ 1_ 6, | 1---`, up: 1, vel: 0.42 }] },
    B: { chords: '4 1/3 2 5', tunes: [{ who: 'zheng', text: `6_ 1'_ 6 3_ 5_ 6 | 5_ 6_ 5 3- | 2_ 3_ 5_ 3_ 2 6, | 5,_ 6,_ 1_ 2_ 5-`, up: 1, vel: 0.5 }] }, C: { chords: '4 5 6 1/3 4 5 2:5 1' },
  },
  parts: [
    { from: 0, play: strum({ shapes: [[0, -1, 4, 5, -1, 5, 4, -1], [0, -1, 5, 6, -1, 5, 4, 3]], lo: 47, hi: 76, vel: 0.36 }) }, { from: 0, play: bass({ inst: 'pizz', pattern: 'r..r5.o.|r...5.r.', vel: 0.5 }) }, { from: 0, play: beat('muyu', '6..3..4.|6..3.34.', { vel: 0.55 }) }, { from: 0, play: pads({ inst: 'strings', ...SOFT, vel: 0.18, attack: 0.9 }) }, { from: 0, play: beat('sha', '3.2.4.2.', { vel: 0.5 }) },
  ],
};
export const REST: Piece = {
  name: '歇', bpm: 66, beats: 4, form: 'A B', breath: 0.6,
  sections: { A: { chords: '4 5 6 6s', tunes: [{ who: 'zheng', text: `3'-- 2'_ 1'_ | 2'- 5- | 6-- 1' | ~6---`, vel: 0.5 }] }, B: { chords: '4 5 1/3 1', tunes: [{ who: 'zheng', text: `3'-- 5' | 2'- 1'_ 6_ 5 | 5- 3- | ~1'---`, vel: 0.5 }] } },
  parts: [{ from: 0, play: strum({ shapes: [[0, -1, 4, 5, 6, -1, 5, 4], [0, -1, 5, 6, 7, -1, 6, 5]], lo: 44, hi: 72, vel: 0.32 }) }, { from: 0, play: pads({ inst: 'glass', voices: [[73, 79], [78, 85]], vel: 0.26, attack: 1.6, release: 2 }) }, { from: 0, play: pads({ inst: 'strings', ...SOFT, vel: 0.2, attack: 1.2, release: 1.6, root: 40 }) }, { from: 0, play: sparkle({ inst: 'chime', lo: 80, hi: 92, vel: 0.26, chance: 0.5 }) }],
};
export const OUT: Piece = {
  name: '灯灭', bpm: 54, beats: 4, form: 'A B', back: 1, breath: 1.2,
  sections: { A: { chords: '6 4 2 6s', tunes: [{ who: 'xiao', text: `6'- 5'_ 3'_ 2' | 3'- 1'- | 2'. 1'_ 6 5 | ~6---`, vel: 0.5 }] }, B: { chords: '4 6s 2 6', tunes: [{ who: 'xiao', text: `0--- | 3-- 2_ 1_ | 2- 6,- | ~6,---`, up: 1, vel: 0.34 }] } },
  parts: [{ from: 0, play: drone('strings', 32, 0.4) }, { from: 0, play: pads({ inst: 'strings', voices: [[51, 60], [56, 64]], vel: 0.2, attack: 1.8, release: 2.2 }) }, { from: 0, in: 'B', play: strum({ shapes: [[0, -1, -1, 3, -1, -1, 5, -1], [0, -1, -1, 4, -1, -1, 3, -1]], lo: 44, hi: 68, vel: 0.3 }) }, { from: 0, play: toll('gong', { every: 4, vel: 0.2 }) }],
};

/* ================================================================== first watch: a pine wood, the moon comes up (yu) */
export const PINES: Piece = {
  name: '一更 · 松山', bpm: 92, beats: 4, form: 'I A B T A2 B2 C', back: 1,
  sections: {
    I: { chords: '6 6s 6 5' },
    A: { chords: THEME_H, tunes: [{ who: 'xiao', text: THEME, up: 1, vel: 0.66 }, { who: 'erhu', text: ANSWER, vel: 0.42, from: 1.3 }] },
    B: { chords: CLIMB_H, tunes: [{ who: 'flute', text: CLIMB, vel: 0.6 }, { who: 'strings', text: CLIMB, vel: 0.42, from: 1.6 }, { who: 'horn', text: UNDER, vel: 0.42, from: 1.9 }, { who: 'zheng', text: CLIMB, vel: 0.5, to: 1.6 }] },
    T: { chords: '6s 5 6s 5', tunes: [{ who: 'zheng', text: `6_ 5_ 3_ 5_ 6- | 0--- | 3'_ 2'_ 1'_ 2'_ 3'- | 0---`, vel: 0.68 }, { who: 'xiao', text: `0--- | 5'_ 3'_ 2'_ 3'_ 5'- | 0--- | 2'_ 1'_ 6_ 1'_ 2'-`, vel: 0.54 }] },
    A2: { chords: THEME_H, tunes: [{ who: 'erhu', text: THEME, up: 1, vel: 0.62 }, { who: 'zheng', text: FLOWERS, up: 1, vel: 0.5 }, { who: 'horn', text: `6,--- | 1--- | 3--- | 2--- | 3--- | 1--- | 2- 2- | 3---`, vel: 0.36, from: 1.8 }] },
    B2: { chords: CLIMB_H, tunes: [{ who: 'erhu', text: CLIMB, vel: 0.62 }, { who: 'flute', text: CLIMB, vel: 0.5, from: 1.2 }, { who: 'strings', text: CLIMB, vel: 0.5, from: 1.5 }, { who: 'horn', text: UNDER, vel: 0.46, from: 1.9 }] },
    C: { chords: '6 4 6 5', tunes: [{ who: 'xiao', text: `6'- 5'_ 3'_ 2' | ~3'--- | 6'- 5'_ 3'_ 2' | ~2'---`, vel: 0.46 }] },
  },
  parts: [
    { from: 0, play: strum({ shapes: WALK, lo: 44, hi: 72, vel: 0.44, run: true, rest: 0.06 }) }, { from: 2, play: strum({ shapes: [[0, 1, 2, 3], [3, 2, 1, 2]], step: 0.25, lo: 68, hi: 83, vel: 0.26, rest: 0.25 }) },
    { from: 0, play: pads({ inst: 'strings', ...SOFT, vel: 0.24, attack: 0.9, release: 1.2 }) }, { from: 1.1, play: pads({ inst: 'strings', voices: [[63, 71], [68, 78]], vel: 0.24, attack: 0.7, release: 1, root: 32 }) },
    { from: 0.25, play: bass({ inst: 'pizz', pattern: 'r..r5.o.|r..r5.5.', vel: 0.62 }) }, { from: 0.35, play: beat('muyu', '6..3..4.|6..3.34.//6..3.456', { vel: 0.55 }) }, { from: 0.55, play: beat('sha', '4.3.5.3.4.3.5.3.', { vel: 0.6 }) },
    { from: 0.9, play: beat('skin', '....6.......6..3|....6..3....6...', { vel: 0.7 }) }, { from: 1.1, play: beat('tang', '7...3.6.......2.|7...3.6...4.3.2.//7...3.6.7.7.8.9.', { vel: 0.72 }) }, { from: 1.5, play: beat('tangh', '....4.....5.4...|....4..3..5.4.33//....4..3..5.5677', { vel: 0.66 }) },
    { from: 1.9, play: beat('odaiko', '8.........5.....|8.....4...5.....//8.....4...6...8.', { vel: 0.85 }) }, { from: 1.7, play: beat('spic', '6.43564365435643', { midi: 56, vel: 0.35 }) }, { from: 2.1, play: toll('bo', { every: 8, vel: 0.55 }) }, { from: 1.4, play: rise('swell', 0.42, 2.7) },
    { from: 0, play: sparkle({ inst: 'chime', lo: 80, hi: 92, vel: 0.24, chance: 0.22 }) }, { from: 0, play: toll('gong', { every: 32, vel: 0.24 }) },
  ],
};
const HUNT = `6,. 2_ 3- | 1 2_ 1_ 6,- | 6,. 2_ 3 5 | 3--- | 6. 5_ 3- | 2 3_ 2_ 1- | 6, 1 2 3 | 6,---`;
export const KITE: Piece = {
  name: '百足鸢', bpm: 138, beats: 4, form: 'I A A2 B T A3 B2 T', back: 1,
  sections: {
    I: { chords: '6 6' }, A: { chords: THEME_H, tunes: [{ who: 'horn', text: HUNT, vel: 0.66 }, { who: 'strings', text: HUNT, up: -1, vel: 0.62 }] }, A2: { chords: THEME_H, tunes: [{ who: 'horn', text: HUNT, vel: 0.6 }, { who: 'erhu', text: ANSWER, vel: 0.62 }, { who: 'strings', text: HUNT, up: -1, vel: 0.55 }] },
    B: { chords: CLIMB_H, tunes: [{ who: 'erhu', text: CLIMB, vel: 0.72 }, { who: 'strings', text: CLIMB, vel: 0.6 }, { who: 'horn', text: UNDER, vel: 0.55 }] }, T: { chords: '6s 6s 5 5', tunes: [{ who: 'zheng', text: `6'= 5'= 3'= 2'= 3'_ 5'_ 6'= 5'= 3'= 2'= 1'_ 6_ | 0--- | 5'= 3'= 2'= 1'= 2'_ 3'_ 5'= 3'= 2'= 1'= 6_ 5_ | 0---`, vel: 0.72 }, { who: 'flute', text: `0--- | 3'_ 2'_ 3'_ 5'_ 6'- | 0--- | 2'_ 1'_ 2'_ 3'_ 5'-`, vel: 0.5 }] },
    A3: { chords: THEME_H, tunes: [{ who: 'horn', text: HUNT, vel: 0.68 }, { who: 'flute', text: THEME, up: 1, vel: 0.5 }, { who: 'zheng', text: FLOWERS, up: 1, vel: 0.6 }] }, B2: { chords: CLIMB_H, tunes: [{ who: 'erhu', text: CLIMB, vel: 0.72 }, { who: 'strings', text: CLIMB, vel: 0.62 }, { who: 'strings', text: CLIMB, up: 1, vel: 0.36 }, { who: 'horn', text: UNDER, vel: 0.6 }] },
  },
  parts: [
    { from: 0, play: strum({ inst: 'spic', shapes: [[0, 1, 2, 1, 0, 1, 3, 2], [0, 1, 2, 1, 3, 2, 1, 2]], step: 0.5, lo: 44, hi: 64, vel: 0.62 }) }, { from: 1.4, play: strum({ inst: 'spic', shapes: [[-1, 1, -1, 2, -1, 1, -1, 2, -1, 1, -1, 2, -1, 3, -1, 2]], step: 0.25, lo: 56, hi: 70, vel: 0.42 }) },
    { from: 0.8, play: strum({ shapes: WALK, lo: 56, hi: 80, vel: 0.42, run: true }) }, { from: 0, play: bass({ inst: 'pizz', pattern: 'r..r..r.|r..r..5.', vel: 0.75 }) }, { from: 0.6, play: pads({ inst: 'strings', ...SOFT, vel: 0.3, attack: 0.4, release: 0.6, root: 32 }) },
    { from: 0, play: beat('odaiko', '9.....6...6.....|9.....6...6...4.//9.....6.6.6.8.9.', { vel: 0.95, dur: 0.42 }) }, { from: 0.4, play: beat('tang', '..4.6.4...4.6.44|..4.6.4.5.4.6.55//..4.6.4.67678999', { vel: 0.72 }) }, { from: 1, play: beat('tangh', '....7.......7...|....7.......7.45', { vel: 0.7 }) }, { from: 0.8, play: beat('sha', '5.3.5.3.5.3.5.3.', { vel: 0.7 }) },
    { from: 0.3, play: toll('bo', { every: 4, vel: 0.6 }) }, { from: 0, play: rise('swell', 0.55, 3.4) }, { from: 0, in: 'I', play: toll('gong', { every: 64, vel: 0.9 }) }, { from: 0, in: 'I', play: tumble('tang', 0.8, 2) },
  ],
};

/* ================================================================== second watch: deep water, a swaying six (shang) */
const TIDE = `2-- 5- 6 | 1'-- 6-- | 5- 6 5- 3 | ~2----- | 1- 2 3- 5 | 6-- 5- 3 | 2- 3 1- 6, | ~2-----`, TIDE_H = '2 4 5 2 1 6 4:5 2';
const FAR = `2'-- 1'- 6 | 5-- 6-- | 1'- 6 5- 3 | ~5----- | 6-- 1'- 2' | 3'-- 2'- 1' | 6- 1' 5- 3 | ~2-----`, FAR_H = '2 1 4 5 6 1/3 4:5 2';
const ROCK = [[0, 2, 3, 4, 3, 2], [0, 2, 4, 5, 4, 2], [0, 3, 4, 6, 4, 3]];
export const WATER: Piece = {
  name: '二更 · 深水', bpm: 162, beats: 6, form: 'I A B T A2 B2', back: 1,
  sections: {
    I: { chords: '2 2 5 5' }, A: { chords: TIDE_H, tunes: [{ who: 'xiao', text: TIDE, up: 1, vel: 0.62 }] }, B: { chords: FAR_H, tunes: [{ who: 'flute', text: FAR, vel: 0.58 }, { who: 'zheng', text: FAR, vel: 0.44 }, { who: 'strings', text: FAR, vel: 0.36, from: 1.5 }] },
    T: { chords: '2 4 2 5', tunes: [{ who: 'zheng', text: `2'_ 3'_ 5'_ 3'_ 2'_ 1'_ 6-- | 0----- | 2'_ 1'_ 6_ 5_ 3_ 5_ 2-- | 0-----`, vel: 0.56 }] },
    A2: { chords: TIDE_H, tunes: [{ who: 'erhu', text: TIDE, up: 1, vel: 0.56 }, { who: 'xiao', text: `0----- | 0-- 6'- 5' | 0----- | 0-- 3'- 2' | 0----- | 0-- 5'- 6' | 0----- | 0-- 2'--`, vel: 0.36 }] }, B2: { chords: FAR_H, tunes: [{ who: 'erhu', text: FAR, vel: 0.58 }, { who: 'flute', text: FAR, vel: 0.44, from: 1 }, { who: 'strings', text: FAR, vel: 0.44, from: 1.4 }] },
  },
  parts: [
    { from: 0, play: strum({ shapes: ROCK, step: 1, lo: 44, hi: 74, vel: 0.44, run: true }) }, { from: 1.3, play: strum({ shapes: [[0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1], [3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2]], step: 0.5, lo: 66, hi: 83, vel: 0.24, rest: 0.2 }) },
    { from: 0, play: pads({ inst: 'bowed', voices: [[61, 70], [68, 76]], vel: 0.3, attack: 1.2, release: 1.8 }) }, { from: 0, play: pads({ inst: 'strings', voices: [[49, 58], [56, 66]], vel: 0.26, attack: 1.1, release: 1.4, root: 37 }) }, { from: 0, in: 'I T A2', play: whale(8, 0.46) },
    { from: 0.3, play: bass({ inst: 'pizz', pattern: 'r..5..|r..o..', step: 1, vel: 0.6 }) }, { from: 0.45, play: beat('muyu', '5..3.3|5..3..', { vel: 0.5, midi: 49 }) }, { from: 0.7, play: beat('sha', '4.23.24.23.2', { vel: 0.55 }) }, { from: 1, play: beat('skin', '...6..|...6.4', { vel: 0.66 }) },
    { from: 1.3, play: beat('tang', '7.....4.....|7.....4...3.//7.....6.6777', { vel: 0.7 }) }, { from: 1.9, play: beat('odaiko', '8.....|8....4//8..5.6', { vel: 0.85, dur: 0.42 }) }, { from: 1.4, play: rise('swell', 0.4, 5.2) }, { from: 2.2, play: toll('cymbal', { every: 8, vel: 0.42 }) },
    { from: 0, play: sparkle({ inst: 'chime', lo: 78, hi: 90, vel: 0.26, chance: 0.4 }) }, { from: 0, play: toll('tree', { every: 16, at: 12, vel: 0.3 }) },
  ],
};
const SURGE = `2-- 5- 6 | 1'-- 6-- | 5- 6 5- 3 | 2----- | 1- 2 3- 5 | 6-- 5- 3 | 2- 3 1- 6, | 2-----`;
export const KUN: Piece = {
  name: '鲲', bpm: 222, beats: 6, form: 'I A B T A2 B2 T', back: 1,
  sections: {
    I: { chords: '2 2' }, A: { chords: TIDE_H, tunes: [{ who: 'horn', text: SURGE, vel: 0.68 }, { who: 'strings', text: SURGE, up: -1, vel: 0.62 }] }, B: { chords: FAR_H, tunes: [{ who: 'erhu', text: FAR, vel: 0.7 }, { who: 'strings', text: FAR, vel: 0.6 }] }, T: { chords: '2 5 2 5', tunes: [{ who: 'xiao', text: `6'_ 5'_ 3'_ 5'_ 3'_ 2'_ 3'-- | 0----- | 5'_ 3'_ 2'_ 3'_ 2'_ 1'_ 2'-- | 0-----`, vel: 0.56 }, { who: 'zheng', text: `0----- | 2'_ 3'_ 5'_ 6'_ 5'_ 3'_ 2'-- | 0----- | 6_ 1'_ 2'_ 3'_ 5'_ 3'_ 5'--`, vel: 0.66 }] },
    A2: { chords: TIDE_H, tunes: [{ who: 'horn', text: SURGE, vel: 0.66 }, { who: 'flute', text: TIDE, up: 1, vel: 0.5 }, { who: 'strings', text: SURGE, up: -1, vel: 0.62 }] }, B2: { chords: FAR_H, tunes: [{ who: 'erhu', text: FAR, vel: 0.7 }, { who: 'strings', text: FAR, vel: 0.62 }, { who: 'strings', text: FAR, up: 1, vel: 0.34 }, { who: 'horn', text: `6,----- | 3----- | 1----- | 2----- | 3----- | 5----- | 1-- 2-- | 2-----`, vel: 0.5 }] },
  },
  parts: [
    { from: 0, play: strum({ inst: 'spic', shapes: [[0, 1, 2, 3, 2, 1], [0, 2, 1, 3, 1, 2]], step: 1, lo: 37, hi: 62, vel: 0.62 }) }, { from: 0.7, play: strum({ shapes: ROCK, step: 1, lo: 56, hi: 80, vel: 0.42, run: true }) }, { from: 0.4, play: pads({ inst: 'strings', voices: [[49, 58], [56, 66], [63, 73]], vel: 0.32, attack: 0.5, release: 0.8, root: 30 }) }, { from: 0, play: bass({ inst: 'pizz', pattern: 'r..r..|r..5..', step: 1, vel: 0.75 }) },
    { from: 0, play: beat('odaiko', '9..6..|9..6.5//9..6.8', { vel: 0.95, dur: 0.42 }) }, { from: 0.4, play: beat('tang', '..5.....5...|..5.....5.55//..5...678899', { vel: 0.72 }) }, { from: 0.9, play: beat('tangh', '...7..|...7.5', { vel: 0.7 }) }, { from: 0.8, play: beat('sha', '5.35.35.35.3', { vel: 0.6 }) },
    { from: 0.2, play: toll('bo', { every: 8, vel: 0.6 }) }, { from: 0, play: rise('swell', 0.55, 7) }, { from: 0, in: 'I T', play: whale(4, 0.6) }, { from: 0, in: 'I', play: toll('gong', { every: 64, vel: 0.9 }) },
  ],
};

/* ================================================================== third watch: the lantern fair (zhi) */
const FAIR = `5 5_ 6_ 1' 2' | 3'_ 2'_ 1'_ 6_ 5- | 6 6_ 1'_ 2' 3' | 2'_ 1'_ 6_ 1'_ 2'- | 5' 3'_ 2'_ 3' 1' | 2'_ 3'_ 2'_ 1'_ 6- | 5_ 6_ 1'_ 2'_ 3'_ 1'_ 2'_ 6_ | 5-- 0`, FAIR_H = '5 1 4 5 1/3 4 2:5 5';
const DANCE = `2'- 3'_ 2'_ 1' | 6- 5- | 3. 5_ 6 1' | ~2'--- | 3'- 5'_ 3'_ 2' | 1'- 6- | 5. 6_ 1' 2' | ~5---`, DANCE_H = '5 4 6 5 1 4 2:5 5';
export const FAIRNIGHT: Piece = {
  name: '三更 · 灯市', bpm: 120, beats: 4, form: 'I A B T A2 B2 T2', back: 1,
  sections: {
    I: { chords: '5 5 5 5' }, A: { chords: FAIR_H, tunes: [{ who: 'flute', text: FAIR, vel: 0.62 }, { who: 'zheng', text: FAIR, vel: 0.6 }] }, B: { chords: DANCE_H, tunes: [{ who: 'erhu', text: DANCE, vel: 0.62 }, { who: 'strings', text: DANCE, vel: 0.4, from: 1.5 }] },
    T: { chords: '5 2 5 2', tunes: [{ who: 'zheng', text: `5'= 3'= 2'= 3'= 5'_ 6'_ 5'- | 0--- | 2'= 1'= 6= 1'= 2'_ 3'_ 2'- | 0---`, vel: 0.68 }, { who: 'flute', text: `0--- | 6'_ 5'_ 3'_ 5'_ 2'- | 0--- | 3'_ 2'_ 1'_ 2'_ 6-`, vel: 0.52 }] },
    A2: { chords: FAIR_H, tunes: [{ who: 'erhu', text: FAIR, vel: 0.62 }, { who: 'flute', text: FAIR, vel: 0.5 }, { who: 'zheng', text: FAIR, vel: 0.56 }, { who: 'strings', text: FAIR, vel: 0.36, from: 1.7 }] }, B2: { chords: DANCE_H, tunes: [{ who: 'flute', text: DANCE, vel: 0.56 }, { who: 'strings', text: DANCE, vel: 0.48, from: 0.9 }, { who: 'horn', text: `2- 2- | 1--- | 3--- | 2--- | 3--- | 1--- | 2--- | 2---`, vel: 0.4, from: 1.5 }] }, T2: { chords: '5 5' },
  },
  parts: [
    { from: 0, play: strum({ shapes: [[0, 3, 4, 3, 5, 3, 4, 3], [0, 4, 3, 5, 4, 3, 5, 4]], lo: 42, hi: 71, vel: 0.44, run: true }) }, { from: 1.2, play: strum({ shapes: [[0, 1, 2, 1, 3, 1, 2, 1]], step: 0.25, lo: 66, hi: 83, vel: 0.26, rest: 0.15 }) }, { from: 0, play: bass({ inst: 'pizz', pattern: 'r.5.r.5.|r.5.o.5.', vel: 0.62 }) }, { from: 0, play: pads({ inst: 'strings', ...SOFT, vel: 0.22, attack: 0.5, release: 0.6 }) },
    { from: 0, play: beat('muyu', '6.446.446.446.44|6.446.446.446466', { vel: 0.5, midi: 54 }) }, { from: 0, play: beat('skin', '....6.......6...|....6..4....6.4.', { vel: 0.66 }) }, { from: 0.4, play: beat('sha', '5.3.5.3.5.3.5.3.', { vel: 0.6 }) }, { from: 0.55, play: beat('tang', '8..5..5.8.5.5...|8..5..5.8.5.6.6.//8.8.8.8.88889999', { vel: 0.7 }) },
    { from: 0.9, play: beat('bo', '....5.......5...|....5.......5.5.', { vel: 0.7, dur: 0.16 }) }, { from: 0.7, play: beat('luo', '7.......4.......|7.......4...4...', { vel: 0.55 }) }, { from: 1.4, play: beat('tangh', '..4..4....4..4..|..4..4....4..455', { vel: 0.62 }) }, { from: 1.8, play: beat('odaiko', '8.......6.......|8.....5.6.......', { vel: 0.85, dur: 0.42 }) }, { from: 1.3, play: rise('swell', 0.42, 3.4) },
    { from: 0, play: sparkle({ inst: 'handbell', lo: 83, hi: 95, vel: 0.24, chance: 0.4 }) },
  ],
};
export const NIAN: Piece = {
  name: '年兽', bpm: 144, beats: 4, form: 'I A T B A2 T B2', back: 1,
  sections: {
    I: { chords: '5 5' }, A: { chords: FAIR_H, tunes: [{ who: 'horn', text: FAIR, up: -1, vel: 0.68 }, { who: 'strings', text: FAIR, up: -1, vel: 0.6 }, { who: 'zheng', text: FAIR, vel: 0.5 }] }, T: { chords: '5 5', tunes: [{ who: 'horn', text: `5_ 5_ 0 5_ 6_ 0 | 5_ 5_ 0 2-`, up: -1, vel: 0.7 }] }, B: { chords: DANCE_H, tunes: [{ who: 'erhu', text: DANCE, vel: 0.7 }, { who: 'strings', text: DANCE, vel: 0.58 }] },
    A2: { chords: FAIR_H, tunes: [{ who: 'flute', text: FAIR, vel: 0.58 }, { who: 'erhu', text: FAIR, vel: 0.62 }, { who: 'horn', text: FAIR, up: -1, vel: 0.6 }, { who: 'strings', text: FAIR, up: -1, vel: 0.55 }] }, B2: { chords: DANCE_H, tunes: [{ who: 'strings', text: DANCE, vel: 0.62 }, { who: 'strings', text: DANCE, up: 1, vel: 0.34 }, { who: 'horn', text: `2- 2- | 1--- | 3--- | 2--- | 3--- | 1--- | 2--- | 2---`, vel: 0.56 }, { who: 'flute', text: DANCE, vel: 0.5 }] },
  },
  parts: [
    { from: 0, play: strum({ inst: 'spic', shapes: [[0, 1, 2, 1, 3, 1, 2, 1]], step: 0.5, lo: 42, hi: 62, vel: 0.6 }) }, { from: 0.8, play: strum({ shapes: [[0, 3, 4, 3, 5, 3, 4, 3]], lo: 54, hi: 80, vel: 0.42, run: true }) }, { from: 0, play: bass({ inst: 'pizz', pattern: 'r.r.5.r.|r.r.5.o.', vel: 0.72 }) }, { from: 0.5, play: pads({ inst: 'strings', ...SOFT, vel: 0.28, attack: 0.3, release: 0.5, root: 30 }) },
    { from: 0, play: beat('tang', '9..69.6.9.669.6.|9..69.6.9.6.7777//9.9.99999.9.9999', { vel: 0.85 }) }, { from: 0, play: beat('odaiko', '9.......8.......|9.....6.8.......', { vel: 0.95, dur: 0.42 }) }, { from: 0, play: beat('bo', '....7.......7...|....7...7...7.7.//7...7...7.7.7777', { vel: 0.8, dur: 0.14 }) }, { from: 0, play: beat('luo', '8.......6.......|8...5...6...5...', { vel: 0.62 }) }, { from: 0.8, play: beat('tangh', '..6..6....6..6..|..6..6....6.6677', { vel: 0.66 }) }, { from: 0.6, play: beat('muyu', '6.446.446.446.44', { vel: 0.5, midi: 54 }) },
    { from: 0.2, play: rise('swell', 0.55, 3.6) }, { from: 0, in: 'I', play: toll('gong', { every: 64, vel: 0.9 }) }, { from: 0, in: 'I', play: tumble('tangh', 0.8, 3) },
  ],
};

/* ================================================================== fourth watch: above the clouds, very little air (jue) */
const LONE = `3-- 5 | 6- 5_ 3_ 2 | ~3--- | 0- 1 2 | 3- 6- | 1'- 6_ 5_ 6 | 5_ 3_ 2 1 2 | ~3---`, LONE_H = '3s 4 3s 5 3s 4 1:2 3s';
const HIGH = `6- 1'- | 2'. 1'_ 6- | 1'- 5 6 | ~3--- | 6- 2'- | 3'. 2'_ 1'- | 6 5 3 2 | ~3---`, HIGH_H = '4 2 6 3s 4 1/3 4:5 3s';
export const PALACE: Piece = {
  name: '四更 · 天阙', bpm: 76, beats: 4, form: 'I A B T A2 B2', back: 1,
  sections: {
    I: { chords: '3s 3s 4 3s' }, A: { chords: LONE_H, tunes: [{ who: 'erhu', text: LONE, up: 1, vel: 0.58 }] }, B: { chords: HIGH_H, tunes: [{ who: 'xiao', text: HIGH, vel: 0.56 }, { who: 'strings', text: HIGH, vel: 0.4, from: 1.2 }] }, T: { chords: '3s 5 3s 2', tunes: [{ who: 'zheng', text: `3'_ 5'_ 6'- 5'_ 3'_ | 0--- | 3'_ 2'_ 1'- 6_ 5_ | 0---`, vel: 0.54 }, { who: 'chime', text: `0--- | 5'- 2'- | 0--- | 6- 2'-`, vel: 0.4 }] },
    A2: { chords: LONE_H, tunes: [{ who: 'erhu', text: LONE, up: 1, vel: 0.58 }, { who: 'flute', text: `0--- | 0- 3'- | 5'--- | 2'--- | 0--- | 3'--- | 0- 2'- | 0---`, vel: 0.4 }, { who: 'horn', text: `3,--- | 1--- | 3,--- | 2--- | 3--- | 1--- | 1- 2- | 3,---`, vel: 0.44, from: 1.3 }] }, B2: { chords: HIGH_H, tunes: [{ who: 'erhu', text: HIGH, vel: 0.6 }, { who: 'strings', text: HIGH, vel: 0.5, from: 0.8 }, { who: 'strings', text: HIGH, up: 1, vel: 0.3, from: 1.8 }] },
  },
  parts: [
    { from: 0, dark: true, play: pads({ inst: 'tremolo', voices: [[63, 71], [70, 78]], vel: 0.32, attack: 1.4, release: 1.6 }) }, { from: 0, dark: true, play: drone('strings', 39, 0.46, 2) }, { from: 0, dark: true, play: pads({ inst: 'glass', voices: [[73, 80]], vel: 0.3, attack: 1.8, release: 2 }) },
    { from: 0, play: strum({ shapes: [[0, -1, 4, 5, 6, -1, 5, -1], [0, -1, 5, 6, 7, -1, 4, -1]], lo: 39, hi: 75, vel: 0.44, run: true }) }, { from: 0, dark: true, play: toll('bell', { every: 8, vel: 0.5, near: 63 }) }, { from: 0, dark: true, play: toll('scrape', { every: 16, at: 10, vel: 0.4 }) }, { from: 0.3, dark: true, play: heartbeat(0.42) },
    { from: 0.6, play: bass({ inst: 'pizz', pattern: 'r...r.5.', vel: 0.6 }) }, { from: 0.8, play: beat('muyu', '5...3...4..3....', { vel: 0.46, midi: 51 }) }, { from: 1, play: beat('tang', '7..4..4.7.4.....|7..4..4.7.4.4544//7..4..4.77778899', { vel: 0.66 }) }, { from: 1.2, play: beat('sha', '4.3.4.3.4.3.4.3.', { vel: 0.5 }) }, { from: 1.4, play: strum({ inst: 'spic', shapes: [[0, 1, 2, 1, 0, 1, 2, 3], [0, 2, 1, 2, 0, 2, 3, 2]], step: 0.25, lo: 51, hi: 66, vel: 0.36 }) }, { from: 1.7, play: beat('tangh', '....6.......6...|....6.......6.44', { vel: 0.64 }) }, { from: 1.9, play: beat('odaiko', '9.......7.......|9.....5.7.......', { vel: 0.85, dur: 0.42 }) }, { from: 1.4, play: rise('swell', 0.4, 2) },
    { from: 0, play: sparkle({ inst: 'handbell', lo: 82, hi: 94, vel: 0.24, chance: 0.4 }) },
  ],
};
const HOUND = `3-- 5 | 6- 5_ 3_ 2 | 3--- | 0- 1 2 | 3- 6- | 1'- 6_ 5_ 6 | 5_ 3_ 2 1 2 | 3---`;
export const HOWL: Piece = {
  name: '天狗', bpm: 126, beats: 4, form: 'I A B T A2 B2', back: 1,
  sections: {
    I: { chords: '3s 3s' }, A: { chords: LONE_H, tunes: [{ who: 'horn', text: HOUND, vel: 0.68 }, { who: 'strings', text: HOUND, up: -1, vel: 0.62 }] }, B: { chords: HIGH_H, tunes: [{ who: 'erhu', text: HIGH, vel: 0.72 }, { who: 'strings', text: HIGH, vel: 0.6 }] }, T: { chords: '3s 5 3s 2', tunes: [{ who: 'horn', text: `3_ 3_ 5 3- | 0--- | 3_ 3_ 6 5- | 0---`, vel: 0.66 }, { who: 'zheng', text: `0--- | 6'= 5'= 3'= 2'= 3'_ 5'_ 2'- | 0--- | 3'= 2'= 1'= 6= 1'_ 2'_ 6-`, vel: 0.68 }] },
    A2: { chords: LONE_H, tunes: [{ who: 'erhu', text: LONE, up: 1, vel: 0.7 }, { who: 'horn', text: HOUND, vel: 0.62 }, { who: 'strings', text: HOUND, up: -1, vel: 0.58 }] }, B2: { chords: HIGH_H, tunes: [{ who: 'strings', text: HIGH, vel: 0.62 }, { who: 'strings', text: HIGH, up: 1, vel: 0.38 }, { who: 'flute', text: HIGH, vel: 0.5 }, { who: 'horn', text: `1- 3- | 2--- | 3--- | 3--- | 1- 2- | 3--- | 1- 2- | 3---`, vel: 0.58 }] },
  },
  parts: [
    { from: 0, dark: true, play: strum({ inst: 'spic', shapes: [[0, 0, 1, 0, 2, 0, 1, 0, 0, 0, 1, 0, 3, 0, 2, 0]], step: 0.25, lo: 39, hi: 60, vel: 0.5 }) }, { from: 0, dark: true, play: pads({ inst: 'tremolo', voices: [[63, 71], [70, 78]], vel: 0.4, attack: 0.5, release: 0.8 }) }, { from: 0, dark: true, play: heartbeat(0.7) }, { from: 0.4, play: pads({ inst: 'strings', voices: [[51, 60], [58, 66]], vel: 0.32, attack: 0.4, release: 0.6, root: 30 }) }, { from: 0, dark: true, play: bass({ inst: 'pizz', pattern: 'r..r..r.|r..r.5.5', vel: 0.72 }) },
    { from: 0, play: beat('odaiko', '9.....7...7.....|9.....7...7.6...//9.....7.8.8.9.9.', { vel: 0.95, dur: 0.42 }) }, { from: 0.3, play: beat('tang', '..5.7.5.5.5.7.55|..5.7.5.5.5.7675//..5.7.5.78789999', { vel: 0.74 }) }, { from: 0.8, play: beat('tangh', '....7.......7...|....7.......7.66', { vel: 0.7 }) }, { from: 0.8, play: strum({ shapes: WALK, lo: 56, hi: 80, vel: 0.4, run: true }) }, { from: 0.2, play: toll('bo', { every: 4, vel: 0.6 }) }, { from: 0, dark: true, play: toll('bell', { every: 8, vel: 0.62, near: 63 }) }, { from: 0, play: rise('swell', 0.55, 3) }, { from: 0, in: 'I', play: toll('gong', { every: 64, vel: 0.9 }) }, { from: 0, dark: true, in: 'I T', play: toll('scrape', { every: 6, vel: 0.5 }) },
  ],
};

/* ================================================================== fifth watch: the tune comes home (gong) */
export const DAYBREAK: Piece = {
  name: '五更 · 破晓', bpm: 96, beats: 4, form: 'I A B A2 B2', back: 1,
  sections: {
    I: { chords: '6 5 4 5' }, A: { chords: HOME_H, tunes: [{ who: 'xiao', text: HOME, up: 1, vel: 0.62 }, { who: 'zheng', text: HOME, up: 1, vel: 0.5, from: 0.5 }] }, B: { chords: SUNRISE_H, tunes: [{ who: 'flute', text: SUNRISE, vel: 0.6 }, { who: 'strings', text: SUNRISE, vel: 0.5, from: 0.7 }, { who: 'horn', text: UNDER.replace('| 3---', '| 1---'), vel: 0.46, from: 1.3 }] },
    A2: { chords: HOME_H, tunes: [{ who: 'erhu', text: HOME, up: 1, vel: 0.62 }, { who: 'flute', text: HOME, up: 1, vel: 0.44, from: 1 }, { who: 'strings', text: HOME, vel: 0.42, from: 1.2 }] }, B2: { chords: SUNRISE_H, tunes: [{ who: 'strings', text: SUNRISE, vel: 0.62 }, { who: 'strings', text: SUNRISE, up: 1, vel: 0.36, from: 1.5 }, { who: 'erhu', text: SUNRISE, vel: 0.6 }, { who: 'flute', text: SUNRISE, vel: 0.5 }, { who: 'horn', text: UNDER.replace('| 3---', '| 1---'), vel: 0.52 }] },
  },
  parts: [
    { from: 0, play: strum({ shapes: WALK, lo: 47, hi: 78, vel: 0.46, run: true }) }, { from: 1.2, play: strum({ shapes: [[0, 1, 2, 3, 2, 1, 2, 3]], step: 0.25, lo: 71, hi: 83, vel: 0.26, rest: 0.15 }) }, { from: 0, play: pads({ inst: 'strings', ...SOFT, vel: 0.26, attack: 0.8, release: 1.1, root: 35 }) }, { from: 1, play: pads({ inst: 'strings', voices: [[66, 74], [71, 80]], vel: 0.26, attack: 0.7, release: 1 }) },
    { from: 0.2, play: bass({ inst: 'pizz', pattern: 'r..r5.o.|r..5r.5.', vel: 0.62 }) }, { from: 0.4, play: beat('sha', '4.3.5.3.4.3.5.3.', { vel: 0.6 }) }, { from: 0.6, play: beat('skin', '....6.......6..3', { vel: 0.66 }) }, { from: 0.9, play: beat('tang', '8.....4.8.......|8.....4.8...4.4.//8...8.8.8.8.8999', { vel: 0.72 }) }, { from: 1.3, play: beat('tangh', '....6.......6...|....6.......6.45', { vel: 0.66 }) }, { from: 1.6, play: beat('odaiko', '8.......6.......|8.....5.6.......//8...6...7...9...', { vel: 0.9, dur: 0.42 }) },
    { from: 0.4, play: toll('bell', { every: 4, vel: 0.5, near: 71 }) }, { from: 1.2, play: toll('bo', { every: 8, vel: 0.55 }) }, { from: 0.8, play: rise('swell', 0.5, 3) }, { from: 0, play: sparkle({ inst: 'chime', lo: 80, hi: 94, vel: 0.28, chance: 0.5 }) },
  ],
};
/** the window is open: once in full light, then the street wakes up */
export const MORNING: Piece = {
  name: '天明', bpm: 84, beats: 4, form: 'F C D', back: 1, breath: 0.1,
  sections: {
    F: { chords: SUNRISE_H, tunes: [{ who: 'strings', text: SUNRISE, vel: 0.66 }, { who: 'strings', text: SUNRISE, up: 1, vel: 0.42 }, { who: 'erhu', text: SUNRISE, vel: 0.6 }, { who: 'flute', text: SUNRISE, vel: 0.55 }, { who: 'horn', text: UNDER.replace('| 3---', '| 1---'), vel: 0.6 }] },
    C: { chords: HOME_H, tunes: [{ who: 'xiao', text: HOME, up: 1, vel: 0.52 }] }, D: { chords: '4 5 1/3 6 4 5 1 1', tunes: [{ who: 'zheng', text: `3'-- 2'_ 1'_ | 2'- 5- | 5-- 6 | ~3'--- | 3'-- 5' | 2'- 1'_ 6_ 5 | 3- 2- | ~1---`, vel: 0.52 }, { who: 'erhu', text: `0--- | 0--- | 0--- | 0--- | 1'--- | 2'--- | ~1'--- | 0---`, vel: 0.36 }] },
  },
  parts: [
    { from: 0, play: strum({ shapes: [[0, 2, 4, 5, 6, 7, 6, 4], [0, 3, 4, 6, 7, 6, 5, 4]], lo: 47, hi: 78, vel: 0.42 }) }, { from: 0, in: 'F', play: pads({ inst: 'strings', voices: [[51, 60], [58, 68], [66, 75]], vel: 0.4, attack: 0.5, release: 1.2, root: 35 }) }, { from: 0, in: 'C D', play: pads({ inst: 'strings', ...SOFT, vel: 0.24, attack: 1.2, release: 1.6, root: 35 }) },
    { from: 0, in: 'F', play: beat('odaiko', '9.......6.......', { vel: 0.9, dur: 0.42 }) }, { from: 0, in: 'F', play: beat('tang', '..........4.6.44|......4.6.4.6.66', { vel: 0.66 }) }, { from: 0, in: 'F', play: toll('bell', { every: 2, vel: 0.62, near: 71 }) }, { from: 0, in: 'F', play: toll('bo', { every: 4, vel: 0.6 }) }, { from: 0, in: 'F', play: strum({ shapes: [[0, 1, 2, 3, 4, 3, 2, 1]], step: 0.25, lo: 66, hi: 83, vel: 0.3 }) },
    { from: 0, in: 'C D', play: pads({ inst: 'glass', voices: [[75, 82]], vel: 0.24, attack: 1.8, release: 2 }) }, { from: 0, play: sparkle({ inst: 'chime', lo: 80, hi: 94, vel: 0.26, chance: 0.5 }) }, { from: 0, in: 'C D', play: toll('bell', { every: 8, vel: 0.34, near: 71 }) },
  ],
};

export const WATCHES = [PINES, WATER, FAIRNIGHT, PALACE, DAYBREAK], GUARDS = [KITE, KUN, NIAN, HOWL, DAYBREAK];
export const EVERYTHING: Record<string, Piece> = { title: TITLE, lens: LENS, lesson: LESSON, rest: REST, out: OUT, pines: PINES, kite: KITE, water: WATER, kun: KUN, fair: FAIRNIGHT, nian: NIAN, palace: PALACE, howl: HOWL, daybreak: DAYBREAK, morning: MORNING };
void shiver;

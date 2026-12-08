// The film's score and sound, built from cues.js so sound and picture share one clock.
// node tools/score.mjs [out.wav] [--from s --to s]   (a window is cut out of the full mix, sample-exact)
import fs from 'node:fs';
import { SR, Bus, nn, db, rng, reverb, limit, truePeak, writeWav } from '../src/audio/dsp.mjs';
import * as I from '../src/audio/instruments.mjs';
import { DURATION, CUE, SHOTS } from '../src/film/cues.js';

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith('--') && !/^[\d.]+$/.test(a)) || 'out/score.wav';
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? +args[i + 1] : d; };
const FROM = opt('from', 0), TO = opt('to', DURATION);
const shot = (id) => { const s = SHOTS.find((x) => x[0] === id); return { a: s[1], b: s[2] }; };

const T = DURATION;
// buses: dry, hall send (music), room send (foley); 'memory' is everything that lives behind the glass of memory
const dry = new Bus(T), hallIn = new Bus(T), roomIn = new Bus(T);

// ---------- 07 → 15: the memory ----------
{
  const s07 = shot('07');
  // the crack becomes knife marks: three strokes accelerating into the print
  [[s07.a + 0.6, 0.55, 1], [s07.a + 1.5, 0.45, 2], [s07.a + 2.2, 0.38, 3], [s07.a + 2.65, 0.3, 4]].forEach(([t, d, k]) => roomIn.add(I.knife(d, { seed: 20 + k }), t, db(-13 + k), (k % 2 ? -0.3 : 0.3)));
  // the crowd behind thick glass: rises under 07, holds through the judgement, drops out for the ice's flight
  const c0 = s07.a + 0.8, c1 = CUE.ICE_RELEASE;
  dry.add(I.crowd(c1 - c0 + 0.05, { seed: 31, surge: 0.55 }), c0, db(-15));
  // the sealed door of the control centre finishes rolling open as the picture arrives at it (08)
  const roll = 2.7;
  dry.add(I.doorRoll(roll, { seed: 61 }), CUE.DOOR_STOP - roll, db(-15));
  dry.add(I.doorStop(62), CUE.DOOR_STOP, db(-9));
  hallIn.add(I.doorStop(62), CUE.DOOR_STOP, db(-17));
  // after the hit the sound comes back, then recedes toward the sea
  dry.add(I.crowd(shot('13').b - CUE.ICE_HIT, { seed: 32, surge: 0.4 }), CUE.ICE_HIT, db(-17));
  // the motif, first time: low strings, E–D–C–A, under shot 08
  const s08 = shot('08');
  [['E3', 0.4, 1.9], ['D3', 2.2, 1.9], ['C3', 4.0, 1.9], ['A2', 5.8, 4.2]].forEach(([n, o, d], k) => {
    const v = I.strings(nn(n), d, { seed: 100 + k, cutoff: 1150 });
    const b = I.strings(nn(n) - 12, d, { seed: 110 + k, cutoff: 650, voices: 4 });
    dry.add(v, s08.a + o, db(-17), -0.15); dry.add(b, s08.a + o, db(-19), 0.1);
    hallIn.add(v, s08.a + o, db(-17)); hallIn.add(b, s08.a + o, db(-21));
  });
  // a low pedal on A holds the tension until the ice leaves her hand
  dry.add(I.strings(nn('A1'), CUE.ICE_RELEASE - (s08.a + 9.5), { seed: 120, cutoff: 420, voices: 5, att: 2.5, rel: 0.4 }), s08.a + 9.5, db(-21));
  // 09: ice and fists against padded suits, heard through the glass
  const r = rng(7); const s09 = shot('09');
  for (let k = 0; k < 9; k++) { const t = s09.a + 0.4 + r() * (s09.b - s09.a - 0.8); dry.add(I.iceCrack(40 + k, { big: 0.25 }), t, db(-26 - r() * 6), r() * 1.4 - 0.7); }
  // 10: one scream, pressed down into the low frequencies
  const s10 = shot('10');
  dry.add(I.scream(1.6, { seed: 51 }), s10.b - 1.9, db(-15), 0.25);
}

// ---------- mix ----------
const hall = reverb(hallIn, { decay: 3.6, damp: 4600, size: 1.15 });
const room = reverb(roomIn, { decay: 0.8, damp: 7000, size: 0.5 });
const mix = new Bus(T);
mix.mix(dry); mix.mix(hall, 0.85); mix.mix(roomIn); mix.mix(room, 0.35);

// the white flash: everything before it stops on one sample (15 ms raised-cosine ramp ending exactly at FLASH).
// sounds that belong after the flash are mixed in afterwards (post bus), so the cut cannot touch them.
{
  const c = Math.round(CUE.FLASH * SR), rmp = Math.round(0.015 * SR);
  for (let i = c - rmp; i < mix.n; i++) {
    if (i < 0) continue;
    const g = i >= c ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * (i - (c - rmp)) / rmp);
    mix.L[i] *= g; mix.R[i] *= g;
  }
}
// the shot-11 vacuum: the ice's flight is silent but for the air it cuts
{
  const a = Math.round(CUE.ICE_RELEASE * SR), b = Math.round(CUE.ICE_HIT * SR), rmp = Math.round(0.06 * SR);
  for (let i = a - rmp; i < b; i++) { const g = i < a ? 0.5 + 0.5 * Math.cos(Math.PI * (i - (a - rmp)) / rmp) : 0; mix.L[i] *= g; mix.R[i] *= g; }
}

let pk = Math.max(truePeak(mix.L), truePeak(mix.R));
const makeup = Math.min(db(-1.2 + 1.5) / pk, db(6));
for (let i = 0; i < mix.n; i++) { mix.L[i] *= makeup; mix.R[i] *= makeup; }
limit(mix, -1.2);
pk = Math.max(truePeak(mix.L), truePeak(mix.R));

const a = Math.round(FROM * SR), b = Math.round(TO * SR);
const win = new Bus((b - a) / SR); win.L = mix.L.slice(a, b); win.R = mix.R.slice(a, b); win.n = b - a;
fs.mkdirSync(out.replace(/\/[^/]+$/, ''), { recursive: true });
writeWav(out, win, fs);
console.log(`wrote ${out} [${FROM}s, ${TO}s) true peak ${(20 * Math.log10(pk)).toFixed(2)} dBTP`);

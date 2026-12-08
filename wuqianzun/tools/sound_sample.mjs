// 30-second sound sample: the film's sound language in miniature.
// node tools/sound_sample.mjs out/sound_sample.wav
import fs from 'node:fs';
import { SR, Bus, nn, db, reverb, limit, truePeak, writeWav } from '../src/audio/dsp.mjs';
import * as I from '../src/audio/instruments.mjs';

const out = process.argv[2] || 'out/sound_sample.wav';
const T = 30, CUT = 20.0;
const pre = new Bus(T), preWet = new Bus(T), post = new Bus(T), postWet = new Bus(T), fx = new Bus(T), room = new Bus(T);

// 0–4 s: sub rises; three lines carved; the seal
pre.add(I.sub(CUT + .5, 38, { att: 3.5, rel: .5 }), 0, db(-14));
[[0.6, .55, -.3, 1], [2.05, .5, .2, 2], [3.3, .62, -.1, 3]].forEach(([t, d, p, s]) => room.add(I.knife(d, { seed: s }), t, db(-11), p));
room.add(I.stamp(), 4.15, db(-12), .45);

// 4.5–11 s: wind, the motif in the low strings (E–D–C–A), basses an octave below
pre.add(I.wind(7.5), 4.2, db(-24), -.2);
const motif = [['E3', 4.6, 1.95], ['D3', 6.45, 1.95], ['C3', 8.3, 1.95], ['A2', 10.15, 2.6]];
motif.forEach(([s, t, d], k) => {
  const v = I.strings(nn(s), d, { seed: 10 + k, cutoff: 1250 });
  const b = I.strings(nn(s) - 12, d, { seed: 20 + k, cutoff: 700, voices: 4 });
  pre.add(v, t, db(-16), -.15); pre.add(b, t, db(-18), .1);
  preWet.add(v, t, db(-18)); preWet.add(b, t, db(-22));
});

// 9–20 s: the crowd behind glass; the hymn swells to its most certain chord, then: nothing
pre.add(I.crowd(CUT - 9 + .3, { surge: .5 }), 9, db(-17), 0);
const hymn = [
  [[45, 52, 60, 64], 11.0, 2.35, -16],
  [[43, 50, 59, 62], 13.2, 2.35, -14],
  [[41, 48, 57, 60], 15.4, 2.35, -12],
  [[45, 52, 61, 69], 17.6, 2.6, -7],          // A major: the certainty
];
hymn.forEach(([ch, t, d, g], k) => {
  const c = I.choirChord(ch, d + (k === 3 ? .4 : 0), { seed: 40 + k, voices: 6 });
  pre.addSt(c.L, c.R, t, db(g)); preWet.addSt(c.L, c.R, t, db(g - 1));
});
// strings double the hymn bass under the choir
hymn.forEach(([ch, t, d], k) => { const v = I.strings(ch[0] - 12, d, { seed: 60 + k, cutoff: 600, voices: 4 }); pre.add(v, t, db(-15)); preWet.add(v, t, db(-19)); });
fx.add(I.heart(), 16.2, db(-12)); fx.add(I.heart(), 17.15, db(-11));

// 20 s: hard cut (15 ms ramp) -> tinnitus; the sub grows back from underneath
post.add(I.tinnitus(5.8, { rel: 2.4 }), CUT, db(-26), 0);
post.add(I.sub(8.5, 36, { att: 4, rel: 2.5 }), 21.3, db(-15));

// 23.5–30 s: the motif reversed, rising, on bowed glass. It stops on E: unresolved.
[['A4', 23.6, 1.5], ['C5', 25.0, 1.4], ['D5', 26.35, 1.4], ['E5', 27.7, 1.9]].forEach(([s, t, d], k) => {
  const g = I.glass(nn(s), d, { seed: 80 + k, rel: k === 3 ? 2.6 : 1.8 });
  post.add(g, t, db(-20), (k - 1.5) * .12); postWet.add(g, t, db(-15));
});
room.add(I.knife(1.25, { seed: 7, push: .8 }), 24.9, db(-15), -.5);   // the knife sweeping the picture back into print
room.add(I.knife(.45, { seed: 11 }), 29.25, db(-13), .3);

// ---- mix ----
const hall = reverb(preWet, { decay: 3.4, damp: 4800, size: 1.1 });
const hall2 = reverb(postWet, { decay: 4.2, damp: 6500, size: 1.2 });
const roomR = reverb(room, { decay: .7, damp: 7000, size: .5 });
const mix = new Bus(T);
const cutI = Math.round(CUT * SR), ramp = Math.round(.015 * SR);
const preAll = new Bus(T); preAll.mix(pre); preAll.mix(hall, .9); preAll.mix(fx);
for (let i = 0; i < mix.n; i++) {
  const g = i < cutI - ramp ? 1 : i >= cutI ? 0 : .5 + .5 * Math.cos(Math.PI * (i - (cutI - ramp)) / ramp);
  mix.L[i] = preAll.L[i] * g; mix.R[i] = preAll.R[i] * g;
}
mix.mix(post); mix.mix(hall2, .8); mix.mix(room); mix.mix(roomR, .35);

let pk = Math.max(truePeak(mix.L), truePeak(mix.R));
console.log('pre-limit true peak dBTP', (20 * Math.log10(pk)).toFixed(2));
const makeup = db(-1.2 + 1.5) / pk;                 // the climax leans 1.5 dB into the limiter
for (let i = 0; i < mix.n; i++) { mix.L[i] *= makeup; mix.R[i] *= makeup; }
limit(mix, -1.2);
pk = Math.max(truePeak(mix.L), truePeak(mix.R));
console.log('final true peak dBTP', (20 * Math.log10(pk)).toFixed(2));
const per = [];
for (let s = 0; s < T; s++) { let m = 0; for (let i = s * SR; i < (s + 1) * SR; i++) m = Math.max(m, Math.abs(mix.L[i]), Math.abs(mix.R[i])); per.push((20 * Math.log10(m + 1e-9)).toFixed(1)); }
console.log('per-second sample peak dBFS', per.join(' '));
fs.mkdirSync(out.replace(/\/[^/]+$/, ''), { recursive: true });
writeWav(out, mix, fs);
console.log('wrote', out);

// Instruments for 五千尊. Every function returns mono Float32Array (or {L,R}) starting at t=0.
import { SR, rng, midi, saw, sine, noise, pink, lp, hp, bp, biquad, env, mul, scale, sum, drift } from './dsp.mjs';

const N = (s) => Math.round(s * SR);

// ---- the carving knife: a gouge pushed through wood ----
// stick-slip: the blade catches and releases on the fibres -> a train of tiny impulses whose rate follows
// the push speed; each release excites the wood (resonant band) and the blade edge (high band).
export function knife(dur = .5, { seed = 1, bright = 1, push = 1 } = {}) {
  const r = rng(seed), n = N(dur), x = new Float32Array(n);
  let t = 0;
  while (t < n) {
    const u = t / n; const speed = Math.sin(Math.PI * Math.min(u * 1.15, 1)) * push;
    const rate = 70 + 260 * speed * (.6 + .8 * r());             // fibre catches per second
    x[t] += (r() * .8 + .2) * (u < .08 ? u / .08 : 1);
    t += Math.max(1, Math.round(SR / rate * (.5 + r())));
  }
  const sc = noise(n, r); mul(sc, env(n, .02, .08));
  sum(x, lp(sc, 7000), .25);                                     // continuous scrape under the catches
  const wood = bp(x, (s) => 900 + 600 * s / dur, 3.5);           // body of the block
  const edge = bp(x, (s) => (2600 + 1800 * s / dur) * bright, 1.6);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = wood[i] * .9 + edge[i] * 1.1;
  mul(out, env(n, .01, .06));
  // the chip leaves the block: a dry flick at the end
  const fl = N(.03), f0 = n - fl - N(.01);
  const flick = mul(bp(noise(fl, r), 5200, 2.5), env(fl, .001, .025));
  for (let i = 0; i < fl; i++) if (f0 + i >= 0) out[f0 + i] += flick[i] * .8;
  return hp(out, 180);
}

// ---- seal stamp: wood on paper, a soft thud with a papery tail ----
export function stamp(seed = 3) {
  const r = rng(seed), n = N(.6);
  const th = mul(sine(n, (t) => 95 * Math.exp(-t * 9) + 52), env(n, .002, .5, 3));
  const pap = mul(bp(noise(n, r), 1800, .8), env(n, .001, .25, 4));
  return sum(scale(th, 1.1), pap, .35);
}

// ---- bowed low strings: section of detuned saws, slow bow, dark filter ----
export function strings(note, dur, { seed = 1, voices = 6, cutoff = 1400, att = .7, rel = 1.4, vib = 1 } = {}) {
  const r = rng(seed), n = N(dur + rel), out = new Float32Array(n);
  const f0 = midi(note);
  for (let v = 0; v < voices; v++) {
    const det = (r() - .5) * 18, vr = 4.6 + r() * 1.2, vp = r() * 6.28, dr = drift(n, 1.5, r);
    const fFn = (t) => f0 * Math.pow(2, (det + 7 * vib * Math.sin(2 * Math.PI * vr * t + vp) * Math.min(t / .8, 1) + 4 * dr[Math.min(n - 1, Math.round(t * SR))]) / 1200);
    sum(out, saw(n, fFn, r()), 1 / voices);
  }
  // bow noise: rosin on string, follows the bow pressure
  const bn = bp(noise(n, r), f0 * 6, 1.2); sum(out, bn, .05);
  let y = lp(lp(out, (t) => cutoff * (.55 + .45 * Math.min(t / att, 1)), .6), cutoff * 1.6, .5);
  y = biquad(y, 'peak', 250, 1, 3);
  return mul(y, env(n, att, rel, 1.3));
}

// ---- wordless choir: glottal-ish source through vowel formants, many voices ----
const VOWEL = { a: [[800, 1, 7], [1150, .5, 9], [2900, .22, 11], [3900, .1, 12]], o: [[450, 1, 7], [800, .45, 9], [2830, .12, 11], [3800, .06, 12]], u: [[325, 1, 7], [700, .3, 9], [2530, .06, 11], [3500, .03, 12]] };
export function choirVoice(note, dur, { seed = 1, vowel = 'a', voices = 5, att = 1.1, rel = 1.6, breath = .06 } = {}) {
  const r = rng(seed), n = N(dur + rel), src = new Float32Array(n);
  const f0 = midi(note);
  for (let v = 0; v < voices; v++) {
    const det = (r() - .5) * 22, vr = 5.2 + r() * .9, vp = r() * 6.28, dr = drift(n, 2.3, r);
    const fFn = (t) => f0 * Math.pow(2, (det + 16 * Math.sin(2 * Math.PI * vr * t + vp) * Math.min(t / 1.2, 1) + 6 * dr[Math.min(n - 1, Math.round(t * SR))]) / 1200);
    const s = saw(n, fFn, r());
    const am = drift(n, 3, r); for (let i = 0; i < n; i++) s[i] *= 1 + .12 * am[i];
    sum(src, s, 1 / voices);
  }
  sum(src, noise(n, r), breath);
  const tilt = lp(src, 2200, .5);                                // soft glottal spectrum
  const out = new Float32Array(n);
  for (const [f, g, q] of VOWEL[vowel]) sum(out, bp(tilt, f, q), g * 2.2);
  return mul(out, env(n, att, rel, 1.2));
}
// a chord for SATB; ranges keep each part in its own register
export function choirChord(notes, dur, opt = {}) {
  const outs = notes.map((m, k) => {
    const vowel = m < 52 ? 'o' : m < 60 ? (opt.vowelLow || 'o') : (opt.vowel || 'a');
    return choirVoice(m, dur, { ...opt, seed: (opt.seed || 1) * 31 + k * 7 + m, vowel });
  });
  const n = Math.max(...outs.map((o) => o.length)); const L = new Float32Array(n), R = new Float32Array(n);
  outs.forEach((o, k) => { const p = ((k / Math.max(1, outs.length - 1)) - .5) * .7, a = (p + 1) * Math.PI / 4; for (let i = 0; i < o.length; i++) { L[i] += o[i] * Math.cos(a); R[i] += o[i] * Math.sin(a); } });
  return { L, R };
}

// ---- bowed glass: nearly-pure partials, slow swell, a faint beating shimmer ----
export function glass(note, dur, { seed = 1, att = 1.2, rel = 2.2 } = {}) {
  const r = rng(seed), n = N(dur + rel), f0 = midi(note), out = new Float32Array(n);
  const parts = [[1, 1], [2.003, .32], [3.011, .14], [4.18, .05], [5.43, .025]];
  for (const [k, g] of parts) {
    const beat = .6 + r() * .8;
    const s = sine(n, (t) => f0 * k * (1 + .0007 * Math.sin(2 * Math.PI * beat * t)), r());
    sum(out, s, g);
  }
  const bowN = mul(bp(noise(n, r), f0 * 2, 4), env(n, att * .6, rel));
  sum(out, bowN, .03);
  return mul(out, env(n, att, rel, 1.6));
}

// ---- sub-bass swell ----
export function sub(dur, f = 34, { att = 3, rel = 2 } = {}) {
  const n = N(dur), s = sine(n, () => f), h = sine(n, () => f * 2), h3 = sine(n, () => f * 3);
  sum(s, h, .32); sum(s, h3, .08);              // harmonics let small speakers imply the fundamental
  return mul(s, env(n, att, rel, 1.5));
}

// ---- tinnitus: a pure high tone with a slow beat ----
export function tinnitus(dur, { f = 6150, att = .02, rel = 1.5 } = {}) {
  const n = N(dur), a = sine(n, () => f), b = sine(n, () => f + 3.2);
  for (let i = 0; i < n; i++) a[i] = (a[i] + b[i] * .6) * .5;
  return mul(a, env(n, att, rel));
}

// ---- crowd behind thick glass: many voices -> heavy lowpass, slow surges ----
export function crowd(dur, { seed = 5, surge = .35 } = {}) {
  const r = rng(seed), n = N(dur), base = pink(n, r);
  const shouts = new Float32Array(n);
  for (let k = 0; k < 90; k++) {
    const t0 = Math.floor(r() * n), len = N(.25 + r() * .7); const f = 180 + r() * 260;
    const s = mul(saw(len, (t) => f * (1 + .15 * Math.sin(t * 9))), env(len, .05, .2));
    for (let i = 0; i < len && t0 + i < n; i++) shouts[t0 + i] += s[i] * (.3 + .7 * r());
  }
  sum(base, bp(shouts, 650, .7), .6);
  const sw = drift(n, .6, r); const y = lp(lp(base, 520, .7), 900, .5);
  for (let i = 0; i < n; i++) y[i] *= 1 + surge * sw[i];
  return mul(y, env(n, 1.5, 1.5));
}

// ---- wind over ice ----
export function wind(dur, { seed = 9 } = {}) {
  const r = rng(seed), n = N(dur), x = pink(n, r), d = drift(n, .25, r), d2 = drift(n, .9, r);
  const y = bp(x, (t) => 380 + 260 * d[Math.min(n - 1, Math.round(t * SR))], .9);
  const whistle = bp(x, (t) => 1500 + 500 * d2[Math.min(n - 1, Math.round(t * SR))], 9);
  sum(y, whistle, .25);
  for (let i = 0; i < n; i++) y[i] *= .7 + .3 * d[i];
  return mul(y, env(n, 1.2, 1.2));
}

// ---- battery latch: plastic click with a tiny metallic ring ----
export function click(seed = 4, { pitch = 1 } = {}) {
  const r = rng(seed), n = N(.25);
  const c = mul(bp(noise(n, r), 3200 * pitch, 3), env(n, .0005, .01, 6));
  const ring = mul(sine(n, () => 4200 * pitch), env(n, .0005, .2, 5));
  const body = mul(sine(n, () => 520 * pitch), env(n, .0005, .06, 4));
  sum(c, ring, .05); sum(c, body, .3);
  return c;
}

// ---- power-down: the battery's hum falling away ----
export function powerDown(dur = 1.6) {
  const n = N(dur), s = sine(n, (t) => 120 * Math.exp(-t * 1.6) + 18), h = sine(n, (t) => 240 * Math.exp(-t * 1.6) + 36);
  sum(s, h, .3);
  return mul(s, env(n, .005, dur * .9, 1.5));
}

// ---- ice crack: a sharp transient with a dispersive tail (chirp) ----
export function iceCrack(seed = 6, { big = 1 } = {}) {
  const r = rng(seed), n = N(1.2 * big);
  const tr = mul(hp(noise(n, r), 900), env(n, .0005, .05, 5));
  const chirp = mul(sine(n, (t) => 2600 * Math.exp(-t * 7) + 140), env(n, .001, 1 * big, 3));
  const boom = mul(sine(n, (t) => 48 + 30 * Math.exp(-t * 4)), env(n, .002, 1.1 * big, 2));
  sum(tr, chirp, .35); sum(tr, boom, .9 * big);
  return tr;
}

// ---- heartbeat ----
export function heart(seed = 8) {
  const n = N(.6), a = mul(sine(n, (t) => 55 * Math.exp(-t * 6) + 40), env(n, .004, .14, 3));
  const b = new Float32Array(n); const bb = mul(sine(N(.3), (t) => 50 * Math.exp(-t * 6) + 36), env(N(.3), .004, .12, 3));
  for (let i = 0; i < bb.length; i++) b[i + N(.22)] = bb[i] * .7;
  return sum(a, b);
}

// ---- a scream pressed down into the low frequencies: as if heard through water, or remembered ----
export function scream(dur = 1.6, { seed = 51, pitch = 0.42 } = {}) {
  const r = rng(seed), n = N(dur);
  const f = (t) => (620 + 180 * Math.sin(Math.min(t / dur, 1) * Math.PI) - 160 * (t / dur)) * pitch * (1 + 0.025 * Math.sin(2 * Math.PI * 6.5 * t));
  const src = saw(n, f, r());
  sum(src, noise(n, r), 0.12);
  const out = new Float32Array(n);
  for (const [fr, g, q] of [[900, 1, 6], [1300, 0.6, 8], [2600, 0.25, 10]]) sum(out, bp(src, fr * pitch * 1.25, q), g);
  const y = lp(lp(out, 700, 0.7), 1100, 0.5);
  return mul(y, env(n, 0.06, 0.7, 1.4));
}

// ---- the sealed door of the control centre, rolling open on its rails ----
// a slab of steel the size of a house: a sub tone that slows with it, rollers knocking over rail joints
// (the knocks space out as it decelerates), and a thin scrape of steel on steel above it all.
export function doorRoll(dur = 2.6, { seed = 61 } = {}) {
  const r = rng(seed), n = N(dur);
  const slow = (t) => Math.max(0, 1 - t / dur);                     // speed: 1 -> 0 at the stop
  const tone = sine(n, (t) => 24 + 9 * slow(t)), h2 = sine(n, (t) => 2 * (24 + 9 * slow(t)) + .7);
  sum(tone, h2, .35);
  const rumble = lp(lp(pink(n, r), 95, .8), 140, .6);
  // roller knocks: a phase that advances with the speed, one knock per rail joint
  const knocks = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, v = slow(t); ph += (1.2 + 3.4 * v) / SR;
    if (ph >= 1) { ph -= 1; const len = N(.09); for (let k = 0; k < len && i + k < n; k++) knocks[i + k] += Math.sin(2 * Math.PI * 58 * k / SR) * Math.exp(-k / (SR * .022)) * (.5 + .5 * v); }
  }
  const scrape = bp(noise(n, r), 520, 7); const sw = drift(n, 5, r);
  for (let i = 0; i < n; i++) scrape[i] *= .18 * Math.max(0, sw[i] + .3) * slow(i / SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = slow(i / SR); out[i] = tone[i] * .55 * (.4 + .6 * v) + rumble[i] * 2.4 * (.3 + .7 * v) + knocks[i] * .5 + scrape[i]; }
  return mul(out, env(n, .7, .08, 1.2));
}
// the stop: the leaf meets its buffers. A dead thump, the slab ringing low, a short rattle of the rail.
// every part decays exponentially from the instant of impact, so the hit itself is the loudest moment.
export function doorStop(seed = 62) {
  const r = rng(seed), n = N(3.2);
  const dec = (tau) => { const e = new Float32Array(n); for (let i = 0; i < n; i++) e[i] = Math.exp(-i / (SR * tau)) * Math.min(1, i / (SR * .002)); return e; };
  const thump = mul(sine(n, (t) => 32 + 40 * Math.exp(-t * 9)), dec(.32));
  sum(thump, mul(lp(noise(n, r), 260, .7), dec(.05)), .9);
  [[71, .3, .9], [113, .18, .6], [187, .1, .4], [263, .05, .25]].forEach(([f, a, tau]) => sum(thump, mul(sine(n, () => f * (1 + .003 * (r() - .5))), dec(tau)), a));
  for (let k = 0; k < 5; k++) {
    const t0 = N(.08 + k * .07 + r() * .04), len = N(.05);
    for (let i = 0; i < len && t0 + i < n; i++) thump[t0 + i] += (r() * 2 - 1) * Math.exp(-i / (SR * .006)) * .25 * (1 - k / 6);
  }
  return mul(thump, env(n, 0, .2));
}

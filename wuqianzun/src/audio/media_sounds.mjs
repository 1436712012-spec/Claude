// The sounds of the archive's other media. Each recorder in the film has its own instrument:
// the state's poster marches, the street plinks, the academy beeps and types, the rumour snips and copies,
// the thermal record counts heartbeats, the escort's sketch is a pen on paper.
// Every function returns a mono Float32Array starting at t = 0.
import { SR, rng, midi, saw, sine, noise, pink, lp, hp, bp, env, mul, scale, sum } from './dsp.mjs';

const N = (s) => Math.round(s * SR);

// ---- the state: a constructivist march ----
export function kick(seed = 1) {
  const n = N(0.42);
  const b = mul(sine(n, (t) => 46 + 90 * Math.exp(-t * 28)), env(n, 0.001, 0.38, 3));
  const c = mul(lp(noise(n, rng(seed)), 2400), env(n, 0.0005, 0.012, 4));
  return sum(b, c, 0.4);
}
export function snare(seed = 2) {
  const r = rng(seed), n = N(0.3);
  const body = mul(sine(n, (t) => 185 + 40 * Math.exp(-t * 40)), env(n, 0.0008, 0.09, 3));
  const wires = mul(bp(noise(n, r), 3400, 0.7), env(n, 0.0008, 0.22, 3));
  return sum(scale(body, 0.8), wires, 0.9);
}
// a brass-like stab: stacked saws through a filter that opens on the attack
export function brass(note, dur, { seed = 3, bright = 1 } = {}) {
  const n = N(dur), f = midi(note), r = rng(seed), o = new Float32Array(n);
  for (let v = 0; v < 3; v++) { const d = 1 + (r() - 0.5) * 0.006; sum(o, saw(n, () => f * d, r()), 0.33); }
  const e = env(n, 0.02, Math.min(0.25, dur * 0.4), 2);
  const filt = new Float32Array(n);
  const lo = lp(o, (t) => (700 + 2600 * bright * Math.exp(-t * 7)));
  for (let i = 0; i < n; i++) filt[i] = lo[i] * e[i];
  return filt;
}

// ---- the street: plucks and a marimba ----
export function marimba(note, dur = 0.9, { seed = 4 } = {}) {
  const n = N(dur), f = midi(note);
  const a = mul(sine(n, () => f), env(n, 0.001, dur * 0.9, 3));
  const b = mul(sine(n, () => f * 3.93), env(n, 0.001, dur * 0.25, 5));
  const c = mul(sine(n, () => f * 9.2), env(n, 0.0005, dur * 0.06, 6));
  const k = mul(bp(noise(n, rng(seed)), f * 4, 1.2), env(n, 0.0005, 0.01, 6));
  sum(a, b, 0.35); sum(a, c, 0.12); sum(a, k, 0.3);
  return a;
}
// the "ding" of a thing landing exactly where it should
export function ding(note = 84) {
  const n = N(1.6), f = midi(note);
  const a = mul(sine(n, () => f), env(n, 0.001, 1.5, 4));
  const b = mul(sine(n, () => f * 2.76), env(n, 0.001, 0.5, 5));
  const c = mul(sine(n, () => f * 5.4), env(n, 0.001, 0.15, 6));
  sum(a, b, 0.4); sum(a, c, 0.18);
  return a;
}
export function pluck(note, dur = 0.8, { seed = 5, damp = 0.5 } = {}) {      // Karplus–Strong
  const n = N(dur), p = Math.max(2, Math.round(SR / midi(note))), r = rng(seed), buf = new Float32Array(p), o = new Float32Array(n);
  for (let i = 0; i < p; i++) buf[i] = r() * 2 - 1;
  for (let i = 0, j = 0; i < n; i++, j = (j + 1) % p) { const nx = buf[(j + 1) % p]; o[i] = buf[j]; buf[j] = (buf[j] * (1 - damp) + nx * damp) * 0.996; }
  return mul(o, env(n, 0.001, dur * 0.8, 2));
}
// a little rubber "pop" for each head that bounces up
export function pop(seed = 6, pitch = 1) {
  const n = N(0.12);
  return mul(sine(n, (t) => (320 + 700 * Math.min(1, t * 40)) * pitch), env(n, 0.001, 0.09, 3));
}

// ---- the academy: data ----
export function blip(f = 1760, dur = 0.06) {
  const n = N(dur); return mul(sine(n, () => f), env(n, 0.001, dur * 0.8, 1.5));
}
export function typeTick(seed = 7) {
  const r = rng(seed), n = N(0.05);
  const c = mul(bp(noise(n, r), 2600 + 1600 * r(), 4), env(n, 0.0003, 0.02, 5));
  const t = mul(sine(n, () => 820 + 200 * r()), env(n, 0.0003, 0.012, 5));
  return sum(c, t, 0.25);
}
export function monitorBeep(f = 988, dur = 0.14) {                // the hospital-monitor tone of the thermal record
  const n = N(dur), a = mul(sine(n, () => f), env(n, 0.004, 0.02, 1)), h = mul(sine(n, () => f * 2), env(n, 0.004, 0.02, 1));
  for (let i = 0; i < n; i++) { const k = i / n; const g = k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2; a[i] = (a[i] + h[i] * 0.15) * g; }
  return a;
}

// ---- the rumour: scissors, paste, the copier ----
export function snip(seed = 8) {
  const r = rng(seed), n = N(0.09);
  const shear = mul(bp(noise(n, r), 4300, 2.2), env(n, 0.002, 0.05, 3));
  const ring = mul(sine(n, () => 3100 + 300 * r()), env(n, 0.0005, 0.06, 5));
  const thunk = mul(sine(n, () => 260), env(n, 0.0005, 0.03, 4));
  sum(shear, ring, 0.12); sum(shear, thunk, 0.5);
  return shear;
}
export function scissors(dur, seed = 9) {                           // a run of snips at the speed of a hand cutting round a circle
  const n = N(dur), o = new Float32Array(n), r = rng(seed);
  for (let t = 0.02; t < dur - 0.1; t += 0.16 + r() * 0.06) { const s = snip(seed * 31 + Math.round(t * 100)); for (let i = 0; i < s.length && N(t) + i < n; i++) o[N(t) + i] += s[i] * (0.7 + 0.3 * r()); }
  return o;
}
export function slap(seed = 10) {                                    // paper slapped down on paper
  const r = rng(seed), n = N(0.35);
  const air = mul(lp(noise(n, r), 1800), env(n, 0.001, 0.12, 3));
  const crack = mul(hp(noise(n, r), 2500), env(n, 0.0005, 0.03, 5));
  const thud = mul(sine(n, (t) => 120 * Math.exp(-t * 10) + 60), env(n, 0.001, 0.2, 3));
  sum(air, crack, 0.6); sum(air, thud, 0.8);
  return air;
}
export function copier(dur = 0.6, seed = 11) {                     // the light bar: a motorised sweep and its hum
  const r = rng(seed), n = N(dur);
  const sweep = mul(bp(pink(n, r), (t) => 600 + 2400 * (t / dur), 1.8), env(n, 0.03, 0.1, 2));
  const hum = mul(sine(n, () => 100), env(n, 0.03, 0.1, 2)), hum2 = mul(sine(n, () => 300), env(n, 0.03, 0.1, 2));
  sum(sweep, hum, 0.35); sum(sweep, hum2, 0.12);
  return sweep;
}

// ---- the escort's sketch: a pen ----
export function pen(dur, { seed = 12, speed = 1 } = {}) {           // graphite on paper: stick-slip noise riding the stroke speed
  const r = rng(seed), n = N(dur), o = hp(bp(pink(n, r), 3800, 0.9), 1500), m = new Float32Array(n);
  let lvl = 0;
  for (let i = 0; i < n; i++) {
    if (i % 240 === 0) lvl = 0.35 + 0.65 * r() * speed * (0.6 + 0.4 * Math.sin(i / SR * 9 + r()));
    m[i] = o[i] * lvl;
  }
  return mul(m, env(n, 0.05, 0.12, 2));
}

// ---- the hour: five thousand voices, one per person in the formation ----
// Each voice is a sine held from the start of the thermal record until that person's warmth goes out (hour.js), then
// released in 40 ms. Outer ones go first, and they are panned by column, so the chord thins and the stereo field
// closes in on the centre until a single E4 is left, the old man's, and stops. A slow make-up gain keeps the last
// voices audible as the crowd of them disappears: (N / alive)^comp, smoothed so a voice leaving does not click.
export function fiveThousand(times, midis, pans, dur, { fadeIn = 0.8, release = 0.04, comp = 0.42, smooth = 0.08 } = {}) {
  const n = N(dur), L = new Float32Array(n), R = new Float32Array(n), V = times.length, a0 = 1 / Math.sqrt(V), rel = N(release);
  for (let k = 0; k < V; k++) {
    const f = midi(midis[k]), w = 2 * Math.PI * f / SR, c2 = 2 * Math.cos(w), amp = a0 * Math.pow(220 / f, 0.35);
    const ang = (pans[k] + 1) * Math.PI / 4, gl = Math.cos(ang) * amp, gr = Math.sin(ang) * amp, end = Math.min(n, N(times[k]));
    const ph = (Math.sin(k * 91.7) * 43758.5453 % 1) * 2 * Math.PI; let y1 = Math.sin(ph - w), y2 = Math.sin(ph - 2 * w);
    const stop = Math.min(n, end + rel);
    for (let i = 0; i < stop; i++) {
      const y = c2 * y1 - y2; y2 = y1; y1 = y;
      const g = i < end ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (i - end) / rel);
      L[i] += y * gl * g; R[i] += y * gr * g;
    }
  }
  const sorted = Float64Array.from(times).sort(), fi = N(fadeIn), sm = Math.exp(-1 / (smooth * SR));
  let dead = 0, gs = 1;
  for (let i = 0; i < n; i++) {
    const t = i / SR; while (dead < V && sorted[dead] <= t) dead++;
    const alive = Math.max(1, V - dead), target = Math.pow(V / alive, comp);
    gs = target + (gs - target) * sm;
    const e = (i < fi ? 0.5 - 0.5 * Math.cos(Math.PI * i / fi) : 1) * gs;
    L[i] *= e; R[i] *= e;
  }
  return { L, R };
}
// ---- 37: the same five thousand notes, two octaves up, struck once each as their point lands in the title ----
export function landings(times, midis, pans, dur, { up = 24, decay = 0.5 } = {}) {
  const n = N(dur), L = new Float32Array(n), R = new Float32Array(n), V = times.length, len = N(decay * 1.6), a0 = 1 / Math.sqrt(V) * 0.6;
  for (let k = 0; k < V; k++) {
    const f = midi(midis[k] + up), w = 2 * Math.PI * f / SR, c2 = 2 * Math.cos(w), i0 = N(times[k]);
    const ang = (pans[k] * 0.7 + 1) * Math.PI / 4, amp = a0 * Math.pow(660 / f, 0.4), gl = Math.cos(ang) * amp, gr = Math.sin(ang) * amp;
    let y1 = Math.sin(-w), y2 = Math.sin(-2 * w); const kd = 1 / (decay * SR);
    for (let i = 0; i < len && i0 + i < n; i++) { const y = c2 * y1 - y2; y2 = y1; y1 = y; const g = Math.exp(-i * kd * 3) * Math.min(1, i / 48); L[i0 + i] += y * gl * g; R[i0 + i] += y * gr * g; }
  }
  return { L, R };
}
// ---- 13: one knife flick per stroke of the tally ----
export function flick(seed = 13) {
  const r = rng(seed), n = N(0.025);
  return mul(bp(noise(n, r), 3000 + 2000 * r(), 2.5), env(n, 0.0004, 0.02, 4));
}

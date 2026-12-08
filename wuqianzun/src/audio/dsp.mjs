// Offline DSP toolkit: deterministic, sample-accurate, no dependencies.
export const SR = 48000;

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
export const db = (x) => Math.pow(10, x / 20);
export const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const nn = (s) => { const m = s.match(/^([A-G])(#|b)?(-?\d)$/); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };

// stereo bus
export class Bus {
  constructor(seconds) { this.n = Math.ceil(seconds * SR); this.L = new Float32Array(this.n); this.R = new Float32Array(this.n); }
  add(mono, t0, gain = 1, pan = 0) {             // equal-power pan, pan in [-1,1]
    const i0 = Math.round(t0 * SR); const a = (pan + 1) * Math.PI / 4; const gl = Math.cos(a) * gain, gr = Math.sin(a) * gain;
    for (let i = 0; i < mono.length; i++) { const j = i0 + i; if (j < 0 || j >= this.n) continue; this.L[j] += mono[i] * gl; this.R[j] += mono[i] * gr; }
  }
  addSt(L, R, t0, gain = 1) {
    const i0 = Math.round(t0 * SR);
    for (let i = 0; i < L.length; i++) { const j = i0 + i; if (j < 0 || j >= this.n) continue; this.L[j] += L[i] * gain; this.R[j] += R[i] * gain; }
  }
  mix(b, gain = 1) { for (let i = 0; i < this.n; i++) { this.L[i] += b.L[i] * gain; this.R[i] += b.R[i] * gain; } }
}

// band-limited sawtooth via polyBLEP; freq may be a function of time (seconds)
export function saw(len, freqFn, phase0 = 0) {
  const out = new Float32Array(len); let ph = phase0;
  for (let i = 0; i < len; i++) {
    const f = freqFn(i / SR); const dt = f / SR;
    let v = 2 * ph - 1;
    if (ph < dt) { const t = ph / dt; v -= t + t - t * t - 1; }
    else if (ph > 1 - dt) { const t = (ph - 1) / dt; v -= t * t + t + t + 1; }
    out[i] = v; ph += dt; if (ph >= 1) ph -= 1;
  }
  return out;
}
export function sine(len, freqFn, phase0 = 0) {
  const out = new Float32Array(len); let ph = phase0;
  for (let i = 0; i < len; i++) { out[i] = Math.sin(2 * Math.PI * ph); ph += freqFn(i / SR) / SR; if (ph > 1) ph -= 1; }
  return out;
}
export function noise(len, r) { const o = new Float32Array(len); for (let i = 0; i < len; i++) o[i] = r() * 2 - 1; return o; }
export function pink(len, r) {                    // Paul Kellet's economy pink
  const o = new Float32Array(len); let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) { const w = r() * 2 - 1; b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; o[i] = (b0 + b1 + b2 + w * .1848) * .2; }
  return o;
}

// RBJ biquad, coefficients may be recomputed per block for sweeps
export function biquad(x, type, fFn, Q = .707, gainDb = 0, block = 64) {
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; let b0, b1, b2, a1, a2;
  const coef = (f) => {
    f = Math.min(Math.max(f, 10), SR * .45);
    const w = 2 * Math.PI * f / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * Q), A = Math.pow(10, gainDb / 40);
    let B0, B1, B2, A0, A1, A2;
    if (type === 'lp') { B0 = (1 - c) / 2; B1 = 1 - c; B2 = (1 - c) / 2; A0 = 1 + al; A1 = -2 * c; A2 = 1 - al; }
    else if (type === 'hp') { B0 = (1 + c) / 2; B1 = -(1 + c); B2 = (1 + c) / 2; A0 = 1 + al; A1 = -2 * c; A2 = 1 - al; }
    else if (type === 'bp') { B0 = al; B1 = 0; B2 = -al; A0 = 1 + al; A1 = -2 * c; A2 = 1 - al; }
    else if (type === 'peak') { B0 = 1 + al * A; B1 = -2 * c; B2 = 1 - al * A; A0 = 1 + al / A; A1 = -2 * c; A2 = 1 - al / A; }
    else if (type === 'ls') { const sq = 2 * Math.sqrt(A) * al; B0 = A * ((A + 1) - (A - 1) * c + sq); B1 = 2 * A * ((A - 1) - (A + 1) * c); B2 = A * ((A + 1) - (A - 1) * c - sq); A0 = (A + 1) + (A - 1) * c + sq; A1 = -2 * ((A - 1) + (A + 1) * c); A2 = (A + 1) + (A - 1) * c - sq; }
    b0 = B0 / A0; b1 = B1 / A0; b2 = B2 / A0; a1 = A1 / A0; a2 = A2 / A0;
  };
  const fixed = typeof fFn === 'number'; if (fixed) coef(fFn);
  for (let i = 0; i < x.length; i++) {
    if (!fixed && i % block === 0) coef(fFn(i / SR));
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
export const lp = (x, f, Q) => biquad(x, 'lp', f, Q);
export const hp = (x, f, Q) => biquad(x, 'hp', f, Q);
export const bp = (x, f, Q) => biquad(x, 'bp', f, Q);

// envelope: attack/hold/release with smooth (raised-cosine) edges, total length in seconds
export function env(len, a, r, curve = 1) {
  const o = new Float32Array(len); const A = Math.max(1, a * SR), R = Math.max(1, r * SR);
  for (let i = 0; i < len; i++) {
    let v = 1;
    if (i < A) v = .5 - .5 * Math.cos(Math.PI * i / A);
    const k = len - i; if (k < R) v *= .5 - .5 * Math.cos(Math.PI * k / R);
    o[i] = Math.pow(v, curve);
  }
  return o;
}
export function mul(a, b) { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) a[i] *= b[i]; return a; }
export function scale(a, g) { for (let i = 0; i < a.length; i++) a[i] *= g; return a; }
export function sum(a, b, g = 1) { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) a[i] += b[i] * g; return a; }
// slow random walk in [-1,1], for drift / jitter
export function drift(len, rate, r) {
  const o = new Float32Array(len); const step = Math.max(1, Math.round(SR / rate)); let a = r() * 2 - 1, b = r() * 2 - 1;
  for (let i = 0; i < len; i++) { const k = i % step; if (k === 0 && i) { a = b; b = r() * 2 - 1; } const t = k / step; o[i] = a + (b - a) * (t * t * (3 - 2 * t)); }
  return o;
}

// 8-line feedback delay network reverb, stereo in/out
export function reverb(bus, { decay = 3.2, damp = 5200, pre = .025, size = 1, mixGain = 1 } = {}) {
  const lens = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2797].map((v) => Math.round(v * size * SR / 44100));
  const N = 8, lines = lens.map((l) => new Float32Array(l)), idx = new Array(N).fill(0), lpS = new Float32Array(N);
  const g = lens.map((l) => Math.pow(10, -3 * l / SR / decay));
  const dampK = Math.exp(-2 * Math.PI * damp / SR);
  const preN = Math.round(pre * SR); const outL = new Float32Array(bus.n), outR = new Float32Array(bus.n);
  const o = new Float32Array(N), f = new Float32Array(N);
  for (let i = 0; i < bus.n; i++) {
    const j = i - preN; const inL = j >= 0 ? bus.L[j] : 0, inR = j >= 0 ? bus.R[j] : 0;
    for (let k = 0; k < N; k++) o[k] = lines[k][idx[k]];
    // Householder feedback matrix
    let s = 0; for (let k = 0; k < N; k++) s += o[k]; s *= 2 / N;
    for (let k = 0; k < N; k++) {
      let v = (o[k] - s) * g[k];
      lpS[k] = v * (1 - dampK) + lpS[k] * dampK; v = lpS[k];
      f[k] = v + (k & 1 ? inR : inL) * .35;
      lines[k][idx[k]] = f[k]; idx[k] = (idx[k] + 1) % lens[k];
    }
    outL[i] = (o[0] + o[2] + o[4] + o[6]) * .5 * mixGain; outR[i] = (o[1] + o[3] + o[5] + o[7]) * .5 * mixGain;
  }
  const r = new Bus(bus.n / SR); r.L = outL; r.R = outR; return r;
}

// 4x windowed-sinc oversampling for true-peak estimation (ITU-R BS.1770 style)
const OS = 4, TAPS = 48;
const KERN = (() => { const k = []; for (let p = 0; p < OS; p++) { const row = []; for (let t = -TAPS / 2; t < TAPS / 2; t++) { const x = t - p / OS; const w = .42 + .5 * Math.cos(Math.PI * x / (TAPS / 2)) + .08 * Math.cos(2 * Math.PI * x / (TAPS / 2)); row.push(x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x) * w); } k.push(row); } return k; })();
// the largest of |x[i]| and the three interpolated values between x[i] and x[i+1] (at i + 1/4, 2/4, 3/4)
export function truePeakAt(x, i) {
  let m = Math.abs(x[i]);
  for (let p = 1; p < OS; p++) { let s = 0; const row = KERN[p]; for (let t = 0; t < TAPS; t++) { const j = i + t - TAPS / 2; if (j >= 0 && j < x.length) s += x[j] * row[t]; } m = Math.max(m, Math.abs(s)); }
  return m;
}
// an inter-sample peak between two samples can sit several dB above both of them when the content is near Nyquist,
// so the gate looks at both neighbours and opens well below the running maximum
const pair = (x, i) => Math.max(Math.abs(x[i]), i + 1 < x.length ? Math.abs(x[i + 1]) : 0);
export function truePeak(x) { let m = 0; for (let i = 0; i < x.length; i++) { if (pair(x, i) > m * .5) m = Math.max(m, truePeakAt(x, i)); } return m; }

// look-ahead peak limiter driven by the true-peak envelope; ceiling in dBTP
export function limit(bus, ceilingDb = -1.2, { look = .005, release = .12 } = {}) {
  const c = db(ceilingDb), n = bus.n, la = Math.round(look * SR);
  const need = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const m = Math.max(pair(bus.L, i), pair(bus.R, i));
    let p = Math.max(Math.abs(bus.L[i]), Math.abs(bus.R[i])); if (m > c * .5) p = Math.max(truePeakAt(bus.L, i), truePeakAt(bus.R, i));
    need[i] = p > c ? c / p : 1;
  }
  // minimum over the look-ahead window, then smooth release
  const g = new Float32Array(n); const rel = Math.exp(-1 / (release * SR)); let cur = 1;
  const dq = []; // monotonic deque for sliding min
  for (let i = 0; i < n + la; i++) {
    if (i < n) { while (dq.length && need[dq[dq.length - 1]] >= need[i]) dq.pop(); dq.push(i); }
    const k = i - la; if (k < 0) continue;
    while (dq[0] < k) dq.shift();
    const target = need[dq[0]];
    cur = target < cur ? target : target + (cur - target) * rel;
    g[k] = cur;
  }
  // ramp the attack across the look-ahead so the gain is already down when the peak arrives
  const sm = new Float32Array(n); let acc = 0; const W = la + 1; const q = [];
  for (let i = 0; i < n; i++) { q.push(g[i]); acc += g[i]; if (q.length > W) acc -= q.shift(); sm[i] = acc / q.length; }   // mean of a window-min stays below every peak it covers
  for (let i = 0; i < n; i++) { bus.L[i] *= sm[i]; bus.R[i] *= sm[i]; }
  return bus;
}

export function writeWav(path, bus, fs) {
  const n = bus.n, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  const r = rng(99);
  for (let i = 0; i < n; i++) {
    const d = (r() - r()) / 32768;                // TPDF dither
    const l = Math.max(-1, Math.min(1, bus.L[i] + d)), rr = Math.max(-1, Math.min(1, bus.R[i] + d));
    buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(rr * 32767), 46 + i * 4);
  }
  fs.writeFileSync(path, buf);
}

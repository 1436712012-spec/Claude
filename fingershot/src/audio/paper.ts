/**
 * Sounds nobody recorded: a night made of paper. Written sample by sample when the game starts, several versions of each,
 * so that the hundredth hole does not sound like the first.
 */
type Make = (sr: number) => Float32Array<ArrayBuffer>[];
const dice = (seed: number) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const TAU = Math.PI * 2;

/** two-pole resonator, struck by whatever is fed into it */
function ring(sr: number, freq: number, decay: number) { const r = Math.exp(-1 / (decay * sr)), a = 2 * r * Math.cos(TAU * freq / sr), b = -r * r, g = 1 - r; let y1 = 0, y2 = 0; return (x: number) => { const y = g * x + a * y1 + b * y2; y2 = y1; y1 = y; return y; }; }
function level(x: Float32Array<ArrayBuffer>, peak = 0.9, sr = 44100) { let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v)); const f = Math.min(x.length, Math.round(sr * 0.004)); for (let i = 0; i < x.length; i++) x[i] *= peak / m; for (let i = 0; i < f; i++) x[x.length - 1 - i] *= i / f; return x; }
const several = (n: number, seed: number, make: (r: () => number, k: number) => Float32Array<ArrayBuffer>) => Array.from({ length: n }, (_, k) => make(dice(seed + k * 7717), k));

export const PAPER: Record<string, Make> = {
  /** a hole punched by a fingertip of light: click, the sheet booms like a small drum, fibres settle */
  puncture: (sr) => several(6, 101, (r, k) => {
    const n = Math.round(sr * 0.26), y = new Float32Array(n), f0 = 300 + 46 * k + r() * 40, skin = ring(sr, f0, 0.030), upper = ring(sr, f0 * 2.31, 0.016), crisp = ring(sr, 3300 + r() * 900, 0.004); let low = 0;
    for (let i = 0; i < n; i++) { const t = i / sr, w = r() * 2 - 1, hit = t < 0.0035 ? w * (1 - t / 0.0035) : 0, dust = r() < 0.10 * Math.exp(-t * 26) ? w * Math.exp(-t * 20) : 0; low += (w - low) * 0.25; y[i] = skin(hit * 60) * 0.9 + upper(hit * 40) * 0.6 + crisp(hit * 22 + dust * 3) * 1.1 + (w - low) * 0.22 * Math.exp(-t * 95); }
    return level(y, 0.9, sr);
  }),
  /** the thumb comes down: finger against finger */
  snap: (sr) => several(6, 211, (r, k) => {
    const n = Math.round(sr * 0.11), y = new Float32Array(n), a = ring(sr, 1500 + 70 * k + r() * 120, 0.0055), b = ring(sr, 2700 + r() * 300, 0.0035), c = ring(sr, 620 + r() * 60, 0.010);
    for (let i = 0; i < n; i++) { const t = i / sr, w = r() * 2 - 1, hit = (t < 0.0018 ? 1 : 0) * w + (t > 0.0065 && t < 0.0080 ? 0.55 * w : 0); y[i] = a(hit * 26) + b(hit * 22) * 0.8 + c(hit * 22) * 0.55 + w * 0.10 * Math.exp(-t * 170); }
    return level(y, 0.9, sr);
  }),
  /** a puppet folds up and burns: hundreds of tiny creases, dense at first */
  crumple: (sr) => several(6, 307, (r) => {
    const T = 0.62, n = Math.round(sr * T), y = new Float32Array(n), grains = 95 + Math.floor(r() * 40);
    for (let g = 0; g < grains; g++) { const at = Math.floor(n * 0.82 * r() ** 2.1), len = Math.round(sr * (0.0008 + 0.006 * r() ** 2)), f = 900 + 7600 * r() ** 1.4, res = ring(sr, f, 0.0012 + 0.003 * r()), amp = (0.25 + r()) * Math.exp(-at / sr * 3.4); for (let i = 0; i < len * 4 && at + i < n; i++) y[at + i] += res(i < len ? (r() * 2 - 1) * amp * 18 : 0); }
    return level(y, 0.9, sr);
  }),
  /** a blade runs through paper: the rip climbs while it goes */
  tear: (sr) => several(5, 401, (r) => {
    const T = 0.24 + r() * 0.10, n = Math.round(sr * T), y = new Float32Array(n); let next = 0, amp = 0, lp = 0, hp = 0;
    for (let i = 0; i < n; i++) { const k = i / n, w = r() * 2 - 1; if (i >= next) { next = i + sr / (150 + 420 * k + 160 * r()); amp = 0.35 + 0.65 * r(); } amp *= 0.9975; const c = 0.24 + 0.42 * k; lp += (w - lp) * c; hp += (lp - hp) * 0.05; y[i] = (lp - hp) * amp * Math.sin(Math.PI * Math.min(1, k * 5) / 2) * (1 - k) ** 0.7; }
    return level(y, 0.8, sr);
  }),
  /** one lantern bullet goes out */
  puff: (sr) => several(4, 503, (r) => {
    const n = Math.round(sr * 0.13), y = new Float32Array(n); let lp = 0, l2 = 0; for (let i = 0; i < n; i++) { const t = i / sr, w = r() * 2 - 1, c = 0.10 + 0.20 * Math.exp(-t * 34); lp += (w - lp) * c; l2 += (lp - l2) * c; y[i] = l2 * Math.min(1, t * 260) * Math.exp(-t * 34); } return level(y, 0.8, sr);
  }),
  /** a cricket somewhere under the pines: three or four strokes of the wing */
  cricket: (sr) => several(4, 701, (r, k) => {
    const strokes = 3 + (k % 2), n = Math.round(sr * (strokes * 0.036 + 0.05)), y = new Float32Array(n), f = 4100 + 260 * k + r() * 120; for (let s = 0; s < strokes; s++) for (let i = 0; i < sr * 0.022; i++) { const t = i / sr, a = Math.sin(Math.PI * t / 0.022) ** 1.5 * (0.6 + 0.4 * s / strokes); y[Math.round(s * 0.036 * sr) + i] += a * (Math.sin(TAU * f * t) + 0.25 * Math.sin(TAU * f * 2.01 * t)) * (0.75 + 0.25 * Math.sin(TAU * 310 * t)); } return level(y, 0.6, sr);
  }),
  /** the first birds of the day, each with a phrase of its own */
  bird: (sr) => several(5, 809, (r, k) => {
    const calls = 2 + Math.floor(r() * 4), gap = 0.07 + r() * 0.10, n = Math.round(sr * (calls * gap + 0.2)), y = new Float32Array(n), base = 2500 + 520 * k + r() * 300; for (let c = 0; c < calls; c++) { const T = 0.035 + r() * 0.075, a = base * (0.9 + 0.35 * r()), b = base * (0.9 + 0.5 * r()), o = Math.round(c * gap * sr); let ph = 0; for (let i = 0; i < T * sr; i++) { const q = i / (T * sr), f = a + (b - a) * q + base * 0.12 * Math.sin(Math.PI * q * 2); ph += TAU * f / sr; y[o + i] += Math.sin(ph) * Math.sin(Math.PI * q) ** 1.2 * (0.6 + 0.4 * r()); } } return level(y, 0.6, sr);
  }),
  /** air on its way up */
  bubble: (sr) => several(5, 907, (r, k) => { const n = Math.round(sr * 0.16), y = new Float32Array(n), f = 260 + 90 * k + r() * 80; let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * f * (1 + 5.5 * t) / sr; y[i] = Math.sin(ph) * Math.min(1, t * 400) * Math.exp(-t * 30); } return level(y, 0.7, sr); }),
  /** plain wind, looped; filters give it a shape */
  wind: (sr) => several(1, 601, (r) => { const n = Math.round(sr * 5), y = new Float32Array(n), f = Math.round(sr * 0.8); let b0 = 0, b1 = 0, b2 = 0; const raw = new Float32Array(n + f); for (let i = 0; i < n + f; i++) { const w = r() * 2 - 1; b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913; raw[i] = b0 + b1 + b2 + w * 0.1848; } for (let i = 0; i < n; i++) y[i] = i < f ? raw[i] * Math.sin(i / f * Math.PI / 2) + raw[n + i] * Math.cos(i / f * Math.PI / 2) : raw[i]; let m = 0; for (const v of y) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) y[i] *= 0.7 / m; return y; }),
};

/** a valley at night: bright first echoes, then a tail that darkens while it fades */
export function valley(ctx: BaseAudioContext, seconds = 3.4): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.round(sr * seconds), b = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const r = dice(9001 + c * 77), y = b.getChannelData(c); let lp = 0, dc = 0;
    for (let i = 0; i < n; i++) { const t = i / sr, k = 0.62 * Math.exp(-t * 1.7) + 0.055, w = r() * 2 - 1, grow = Math.min(1, t / 0.035); lp += (w - lp) * k; dc += (lp - dc) * 0.012; y[i] = (lp - dc) * grow * (Math.exp(-t * 6.91 / seconds * 1.15) + 0.35 * Math.exp(-t * 9)); }
    for (const [t, g] of [[0.013, 0.5], [0.021, 0.38], [0.034, 0.42], [0.047, 0.28], [0.061, 0.30], [0.083, 0.2]]) { const i = Math.round((t * (1 + (c ? 0.13 : -0.04))) * sr); y[i] += g * (c ? -1 : 1) * 0.6; }
    let e = 0; for (const v of y) e += v * v; const g = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) y[i] *= g;
  }
  return b;
}

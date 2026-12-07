// Deterministic helpers: every visual is a pure function of film time.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const sm = (t, a, b) => { const x = seg(t, a, b); return x * x * (3 - 2 * x); };
export const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeOut = (x) => 1 - Math.pow(1 - x, 3);
export const easeIn = (x) => x * x * x;

// mulberry32 seeded PRNG
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// cheap 1D value noise for camera shake etc.
function h1(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }
export function noise1(x) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(h1(i), h1(i + 1), u) * 2 - 1;
}

// field heat model shared by JS (hero) and GLSL (instances)
export function fieldHeat(clock, radial, seed) {
  const thr = 0.06 + 0.78 * (1 - radial) + seed * 0.14;
  const dead = sm(clock, thr, thr + 0.07);
  const frost = sm(clock, thr, thr + 0.45);
  return { heat: lerp(0.92, 0.08, dead), frost, dead };
}

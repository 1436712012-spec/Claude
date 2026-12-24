'use strict';
// Maths, easing, deterministic randomness and keyframes. Everything is a pure function of time,
// so any frame can be rendered on its own, in any order, by any worker.
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const inv = (a, b, x) => clamp((x - a) / (b - a));
const smooth = (a, b, x) => { const t = inv(a, b, x); return t * t * (3 - 2 * t); };
const hump = (a, b, x) => { const t = (x - a) / (b - a); return t <= 0 || t >= 1 ? 0 : Math.sin(t * Math.PI); };
const mod = (a, n) => ((a % n) + n) % n;

const E = {
  lin: t => t,
  in: t => t * t, out: t => 1 - (1 - t) * (1 - t), io: t => (t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  in3: t => t * t * t, out3: t => 1 - (1 - t) ** 3, io3: t => (t < .5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3),
  out5: t => 1 - (1 - t) ** 5, in5: t => t ** 5,
  back: t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  backIn: t => 2.7 * t ** 3 - 1.7 * t ** 2,
  elastic: t => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2 ** (-10 * t) * Math.sin((t * 10 - .75) * TAU / 3)),
  bounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; },
  step: t => (t >= 1 ? 1 : 0), hold: () => 0,
};

// Keyframes: K(t, [[t0, v0], [t1, v1, 'ease'], ...]). Values may be numbers or arrays.
function K(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i];
    if (t < b[0]) {
      const a = keys[i - 1], u = (E[b[2]] || E.io)((t - a[0]) / (b[0] - a[0]));
      return Array.isArray(a[1]) ? a[1].map((v, j) => lerp(v, b[1][j], u)) : lerp(a[1], b[1], u);
    }
  }
  return keys[keys.length - 1][1];
}

const hash = (n, s = 0) => { let h = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((s | 0) + 0x5bd1, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; h = Math.imul(h, 0x27d4eb2d); return ((h ^ (h >>> 14)) >>> 0) / 4294967296; };
function rng(seed) { let a = (seed * 2654435761) >>> 0; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.r = (a0, b0) => a0 + (b0 - a0) * f(); f.i = (a0, b0) => Math.floor(f.r(a0, b0 + 1)); f.pick = l => l[Math.floor(f() * l.length)]; f.s = () => f() * 2 - 1; f.n = () => (f() + f() + f() - 1.5) / 1.5; return f; }
const noise1 = (x, s = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i, s), hash(i + 1, s), u) * 2 - 1; };
const noise2 = (x, y, s = 0) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => hash(a + b * 7919, s); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v) * 2 - 1; };
const fbm1 = (x, s = 0, o = 4) => { let a = .5, r = 0; for (let i = 0; i < o; i++) { r += a * noise1(x, s + i); x *= 2.03; a *= .5; } return r; };
const fbm2 = (x, y, s = 0, o = 4) => { let a = .5, r = 0; for (let i = 0; i < o; i++) { r += a * noise2(x, y, s + i); x *= 2.03; y *= 2.03; a *= .5; } return r; };

// Colour helpers
const hex = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const rgba = (c, a = 1) => { const v = typeof c === 'string' ? hex(c) : c; return `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${a})`; };
const mix = (a, b, t) => { const x = typeof a === 'string' ? hex(a) : a, y = typeof b === 'string' ? hex(b) : b; return '#' + [0, 1, 2].map(i => Math.round(clamp(lerp(x[i], y[i], t), 0, 255)).toString(16).padStart(2, '0')).join(''); };
const lighten = (c, t) => mix(c, '#ffffff', t), darken = (c, t) => mix(c, '#000000', t);

module.exports = { TAU, DEG, clamp, lerp, inv, smooth, hump, mod, E, K, hash, rng, noise1, noise2, fbm1, fbm2, hex, rgba, mix, lighten, darken };

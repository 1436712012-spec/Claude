/* 墨迹生态 · util — math, seeded randomness, gradient noise, colour helpers.
 * Plain script: attaches to the global `Ink` namespace so it runs from file://,
 * inside an artifact, and under Node (for the headless simulation tests). */
(function (G) {
  'use strict';
  const Ink = G.Ink || (G.Ink = {});

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const wrapAngle = (a) => {
    a = (a + Math.PI) % TAU;
    if (a < 0) a += TAU;
    return a - Math.PI;
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  /* ---------- seeded RNG (mulberry32) ---------- */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  let _rand = Math.random;
  const rand = () => _rand();
  const setSeed = (s) => { _rand = mulberry32(s); };
  const range = (a, b) => a + (b - a) * _rand();
  const pick = (arr) => arr[(_rand() * arr.length) | 0];
  let _spare = null;
  function gauss() {
    if (_spare !== null) { const s = _spare; _spare = null; return s; }
    let u = 0, v = 0;
    while (u === 0) u = _rand();
    v = _rand();
    const m = Math.sqrt(-2 * Math.log(u));
    _spare = m * Math.sin(TAU * v);
    return m * Math.cos(TAU * v);
  }
  /* deterministic small hash for names / per-plant variety */
  function hash32(n) {
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return (n ^ (n >>> 16)) >>> 0;
  }

  /* ---------- 3D gradient noise (improved Perlin) ---------- */
  const perm = new Uint8Array(512);
  (function initPerm() {
    const r = mulberry32(20261127);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = (r() * (i + 1)) | 0;
      const t = p[i]; p[i] = p[j]; p[j] = t;
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  })();
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function grad(h, x, y, z) {
    const g = h & 15;
    const u = g < 8 ? x : y;
    const v = g < 4 ? y : g === 12 || g === 14 ? x : z;
    return ((g & 1) ? -u : u) + ((g & 2) ? -v : v);
  }
  function noise3(x, y, z) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z;
    const B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
    return lerp(
      lerp(lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u),
           lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u),
           lerp(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u), v),
      w);
  }
  /* fractal noise mapped roughly into 0..1 */
  function fbm01(x, y, z) {
    const n = noise3(x, y, z) * 0.62 + noise3(x * 2.03, y * 2.03, z * 1.7) * 0.28 + noise3(x * 4.1, y * 4.1, z * 2.3) * 0.1;
    return clamp(0.5 + n * 0.9, 0, 1);
  }

  /* ---------- colour ---------- */
  const hsl = (h, s, l, a) =>
    a === undefined || a >= 1
      ? `hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}%)`
      : `hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}% / ${a.toFixed(3)})`;

  /* time formatting for the in-world clock: 光阴 mm:ss */
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }
  const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  /* 1..9999 → 中文数字 (used in the chronicle and the mounted scroll) */
  function cnNum(n) {
    n = Math.floor(n);
    if (n <= 0) return '零';
    if (n < 10) return CN_DIGITS[n];
    if (n < 20) return '十' + (n % 10 ? CN_DIGITS[n % 10] : '');
    const units = ['', '十', '百', '千'];
    const s = String(Math.min(n, 9999));
    let out = '', zero = false;
    for (let i = 0; i < s.length; i++) {
      const d = +s[i], u = units[s.length - 1 - i];
      if (d === 0) { zero = true; continue; }
      if (zero && out) out += '零';
      zero = false;
      out += CN_DIGITS[d] + u;
    }
    return out;
  }

  Ink.util = {
    TAU, clamp, lerp, smoothstep, wrapAngle, easeOutCubic, easeInOut,
    mulberry32, rand, setSeed, range, pick, gauss, hash32,
    noise3, fbm01, hsl, fmtTime, cnNum,
  };
})(typeof window !== 'undefined' ? window : globalThis);

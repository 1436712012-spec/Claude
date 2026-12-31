'use strict';
// One camera, one take. It never cuts: it only leans in when something happens to him.
// Everything is drawn through this transform, so whatever is close stays sharp.
const { S: KS } = require('../core/gfx'), { clamp, lerp, smooth, noise1 } = require('../core/util'), S = require('./script');
const WD = 1920, HT = 1080, at = (id, d) => S.LEAD + S.T0[S.I[id]] + d;
// [time, zoom, the point it looks at, where that point sits on screen]
const KEYS = [
  [0, 3.1, 868, 706, 900, 560], [.55, 3.1, 868, 706, 900, 560], [2.0, 1, 960, 540, 960, 540],
  [at('rainforest', 2.2), 1, 960, 540, 960, 540], [at('rainforest', 2.62), 1.42, 900, 720, 900, 620], [at('rainforest', 3.0), 1.42, 900, 720, 900, 620], [at('treetop', 1.0), 1, 960, 540, 960, 540],
  [at('savanna', .55), 1, 960, 540, 960, 540], [at('savanna', 1.0), 1.3, 900, 700, 900, 610], [at('savanna', 1.5), 1.16, 880, 540, 900, 540], [at('savanna', 2.5), 1.08, 900, 560, 920, 540], [at('ice', .7), 1, 960, 540, 960, 540],
  [at('song', .3), 1, 960, 540, 960, 540], [at('song', 1.2), 1.22, 1040, 420, 960, 470], [at('song', 2.75), 1.22, 1000, 420, 960, 470], [at('renaissance', .2), 1, 960, 540, 960, 540],
  [at('sea', 3.0), 1, 960, 540, 960, 540], [at('sea', 3.6), 1.14, 860, 640, 900, 590], [at('sea', 4.3), 1.14, 860, 640, 900, 590], [at('steam', .4), 1, 960, 540, 960, 540],
  [at('war', .2), 1, 960, 540, 960, 540], [at('war', 1.7), 1.42, 930, 690, 930, 590], [at('war', 2.6), 1.62, 930, 560, 940, 520], [at('tv', .35), 1.16, 900, 600, 900, 560], [at('tv', .95), 1, 960, 540, 960, 540],
  [at('moon', 1.4), 1, 960, 540, 960, 540], [at('moon', 2.1), 1.7, 880, 500, 930, 520], [at('moon', 2.85), 1.7, 880, 500, 930, 520], [at('moon', 3.7), 1, 960, 540, 960, 540],
  [at('phone', .4), 1, 960, 540, 960, 540], [at('phone', 3.0), 1.3, 900, 600, 920, 540], [at('window', .5), 1, 960, 540, 960, 540],
  [at('machine', 1.5), 1, 960, 540, 960, 540], [at('machine', 2.15), 1.34, 870, 560, 900, 540], [at('machine', 3.1), 1.34, 870, 560, 900, 540], [at('tonight', .3), 1.12, 900, 560, 920, 540],
  [at('tonight', 1.5), 1.55, 900, 480, 900, 500], [at('tonight', 2.4), 1.3, 940, 480, 940, 500], [at('tonight', 3.3), 1.62, 900, 480, 900, 510], [at('tonight', 5.5), 1.75, 900, 490, 900, 520], [at('tonight', 6.05), 1.6, 890, 500, 900, 520], [at('tonight', 7.0), 1, 960, 540, 960, 540],
];
const ease = u => u * u * u * (u * (u * 6 - 15) + 10), SH = []; // knocks: [time, how hard]
const cam = { z: 1, x: 0, y: 0, SH, KEYS,
  aim(t) {
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= t) i++; const a = KEYS[i], b = KEYS[i + 1], u = ease(clamp((t - a[0]) / (b[0] - a[0]))), z = Math.exp(lerp(Math.log(a[1]), Math.log(b[1]), u)), L = k => lerp(a[k], b[k], u);
    let x = L(4) - z * L(2), y = L(5) - z * L(3); for (const [s, h] of SH) { const d = t - s; if (d > 0 && d < .7) { const q = h * Math.exp(-d * 8); y += q * Math.cos(d * 62); x += q * .35 * Math.sin(d * 51); } }
    cam.z = z; cam.x = clamp(x, WD - z * WD, 0); cam.y = clamp(y, HT - z * HT, 0); return cam;
  },
  on(c) { const k = KS * cam.z; c.setTransform(k, 0, 0, k, KS * cam.x, KS * cam.y); return c; },          // world units
  off(c) { c.setTransform(KS, 0, 0, KS, 0, 0); return c; },                                                // screen units
  scr(p) { return [cam.z * p[0] + cam.x, cam.z * p[1] + cam.y]; }, dev(p) { return [KS * (cam.z * p[0] + cam.x), KS * (cam.z * p[1] + cam.y)]; },
};
module.exports = cam;

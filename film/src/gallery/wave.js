'use strict';
// The sea: Hokusai, Under the Wave off Kanagawa, c. 1830-32, set up like a toy theatre. The wave has fingers. He offers it five.
const U = require('../core/util'), G = require('../core/gfx'), K = require('./kit'), M = require('./walk'), { him } = require('./bits');
const { clamp, lerp, smooth, hash, TAU } = U, D = 'hokusai/', k = .84, GR = { sat: 1.2, con: 1.07, bri: .015 }, X0 = -486, Y0 = -262;
// what the wave is doing, in radians: it looms, it draws itself up, it gets its high five, it is delighted
const lean = t => U.K(t, [[8, -.04], [9.4, 0], [10.4, -.05], [11.0, -.1], [11.2, -.1], [11.5, .345, 'in3'], [11.56, .35], [11.95, -.04, 'out3'], [12.4, .03], [12.9, 0]]) + .012 * Math.sin(t * 2.2);
const drop = (c, x, y, r, a = 1) => { c.globalAlpha = a; c.fillStyle = '#fbf6e6'; c.strokeStyle = '#1d3f63'; c.lineWidth = Math.max(1.4, r * .26); c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.fill(); c.globalAlpha = 1; };
// the wave had fingers all along; when it claps, they come off as little hands
const S = require('./star'), _glove = {};
const glove = n => _glove[n] || (_glove[n] = (() => { const s = G.surface(200, 170), c = s.ctx, R = U.rng(n + 5); c.translate(84, 90); const puff = [[-22, -20, 17], [-34, -2, 20], [-24, 18, 17], [-50, 10, 13], [-52, -14, 14], [-66, 0, 9]]; for (const o of [1, 0]) for (const [x, y, r] of puff) { c.fillStyle = o ? '#1d3f63' : '#fbf6e6'; c.beginPath(); c.arc(x, y, r + o * 3.6, 0, TAU); c.fill(); } S.hand(c, [-10, 0], R.r(-.15, .15), 62, 'open', '#fbf6e6', '#1d3f63', 3.6, n & 1 ? -1 : 1, '#5fa3bd'); for (const [x, y, r] of puff.slice(0, 5)) { c.fillStyle = '#fbf6e6'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.strokeStyle = '#9fc6d2'; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, r * .58, .3, 2.2); c.stroke(); } return s; })());
function draw(c, t, cx) {
  const far = K.pic(D + 'far', k, { sat: 1.3, con: 1.08, bri: .02 }), fu = K.pic(D + 'fuji', k * 1.16, GR), wv = K.pic(D + 'wave', k, GR), sea = K.pic(D + 'sea', k, GR), bt = K.pic(D + 'boat', k, GR), v = t - M.T.slap;
  K.strip(c, far, X0 - 40 - cx * .12, Y0 - 10); c.fillStyle = G.lg(c, 0, 0, 0, 760, [[0, 'rgba(236,150,110,.34)'], [.42, 'rgba(250,226,180,0)'], [1, 'rgba(60,90,130,.18)']]); c.fillRect(0, 0, K.W, K.H);
  K.moon(c, 1610 - cx * .1, 176, 74, { col: '#fff0b4', deep: '#eab64e', rot: -.85, glow: .4, gc: '255,240,190' }); const fx = X0 + 1463 * k + 240 - cx * .25, fy = Y0 + 1254 * k + fu.h + 26;
  // the far sea, before the mountain and on to the left of it
  c.fillStyle = '#1b3b68'; c.beginPath(); c.moveTo(fx - 900, fy + 60); c.lineTo(fx - 900, fy - 190); c.bezierCurveTo(fx - 620, fy - 196, fx - 260, fy - 150, fx + 40, fy - 119); c.lineTo(fx + 60, fy + 60); c.fill(); c.strokeStyle = '#4f7ea6'; c.lineWidth = 3; for (let i = 0; i < 7; i++) { c.beginPath(); const wx0 = fx - 600 + i * 88, wy0 = fy - 160 + i * 7 + 14 * (i % 3); c.moveTo(wx0, wy0); c.quadraticCurveTo(wx0 + 44, wy0 - 10, wx0 + 96, wy0 + 4); c.stroke(); }
  K.put(c, fu, fx + fu.w * .5, fy, {});
    const wx = X0 - cx, wy = Y0 + 5 * Math.sin(t * 1.5); K.bend(c, wv, wx, wy, wx + 886, 949, 949, 300, lean(t));
  const h = M.at(t, 'edo'), b = M.boat(t); him(c, h, { tint: ['#fffaf0', '#c3d3df'], rim: ['#fffdf0', 4, -4, .8, .5], halo: .3, haloC: '#142b45', shade: '16,40,70', ground: t < M.T.land ? .3 : 0 });
  c.save(); c.translate(b.x + 260, b.y); c.rotate(b.r); c.drawImage(bt.cv, -260, -272 * k / .825, bt.w, bt.h); c.restore();
  c.save(); c.translate(14 * Math.sin(t * 1.1 + 1), 8 * Math.sin(t * 1.9 + .6)); K.strip(c, sea, X0 - cx, Y0 + 26); c.restore();
  // spray under the prow, foam falling like the first snow
  for (let i = 0; i < 26; i++) { const p = (t * 1.5 + hash(i, 1)) % 1, a = -2.7 + 1.1 * hash(i, 2), s = 90 + 130 * hash(i, 3); if (t > M.T.land - .05) drop(c, b.x + 90 + 420 * hash(i, 6) + Math.cos(a) * s * p, b.y + 88 + Math.sin(a) * s * p + 230 * p * p, 3 + 5 * hash(i, 4) * (1 - p), 1 - p * p); }
  for (let i = 0; i < 54; i++) { const p = (t * (.16 + .1 * hash(i, 7)) + hash(i, 1)) % 1, x = 120 + 1150 * hash(i, 2) - cx * .7 + 30 * Math.sin(t * 1.6 + i), y = 160 + 700 * p; drop(c, x, y, 2.6 + 4.4 * hash(i, 3), Math.min(1, 6 * p, 6 * (1 - p))); }
  // the high five
  if (v > -.02 && v < 1.4) { const g = U.E.out3(clamp(v / .3)), H0 = [M.sx(M.T.slap) - 78, 610];
    if (v < .36) { c.save(); c.translate(H0[0], H0[1]); c.globalAlpha = 1 - smooth(.14, .36, v); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + .1, r = 90 + 230 * g; c.strokeStyle = '#1d3f63'; c.lineWidth = 17 * (1 - g * .7); for (const p of [0, 1]) { c.beginPath(); c.moveTo(Math.cos(a) * r * .6, Math.sin(a) * r * .6); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); c.stroke(); c.strokeStyle = i % 2 ? '#fffdf2' : '#e2553f'; c.lineWidth = 10 * (1 - g * .7); } } c.restore(); }
    for (let i = 0; i < 24; i++) { const a = -Math.PI * (-.06 + 1.12 * ((i * .618) % 1)), s = 320 + 860 * hash(i, 22), z = hash(i, 23), x = H0[0] + Math.cos(a) * s * v, y = H0[1] + Math.sin(a) * s * v + 1050 * v * v, r = (.42 + .62 * z * z) * (1 + v * .8 * z) * clamp(v * 7), q = glove(i % 6); if (Math.hypot(x - h.x - h.P.head.c[0] * h.k, (y - h.y + h.air - h.P.head.c[1] * h.k) * .8) < 118 + 60 * r) continue; K.put(c, q, x, y, { ay: .5, r: a + v * (3 - 6 * z), k: r, a: 1 - smooth(.9, 1.35, v) }); }
    for (let i = 0; i < 70; i++) { const a = -Math.PI * hash(i, 31), s = 300 + 900 * hash(i, 32), dx = H0[0] + Math.cos(a) * s * v, dy = H0[1] + Math.sin(a) * s * v + 1150 * v * v; if (Math.hypot(dx - h.x - h.P.head.c[0] * h.k, dy - h.y + h.air - h.P.head.c[1] * h.k) > 96) drop(c, dx, dy, 2.5 + 6 * hash(i, 33), 1 - smooth(.8, 1.3, v)); } }
}
module.exports = { draw, card: ['1831 年 · 江户', '场景取自 葛饰北斋《神奈川冲浪里》'], brush: { swirl: 1.6 } };

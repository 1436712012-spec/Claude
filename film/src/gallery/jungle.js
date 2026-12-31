'use strict';
// The forest: Henri Rousseau, The Repast of the Lion, c. 1907. The lion has gone vegetarian; the ape has noticed.
const U = require('../core/util'), G = require('../core/gfx'), K = require('./kit'), S = require('./star'), M = require('./walk'), R = require('../core/rig'), { him, nana } = require('./bits');
const { TAU, clamp, lerp, smooth, hash } = U, D = 'rousseau/', k = .78, GR = { sat: 1.42, con: 1.2, bri: .075, gam: .82 };
const px = x => x * k - 188, py = y => y * k - 178, LX = 820, LY = 642;
// where the canvas runs out, a piece of its own thicket is painted over the edge
let _graft; function graft(w) { if (!_graft) { _graft = G.surface(460, w.h, w.k); const q = _graft.ctx; q.drawImage(w.cv, -1440, 0, w.w, w.h); q.globalCompositeOperation = 'destination-in'; q.fillStyle = G.lg(q, 0, 0, 460, 0, [[0, 'rgba(0,0,0,0)'], [.26, '#000'], [.74, '#000'], [1, 'rgba(0,0,0,0)']]); q.fillRect(0, 0, 460, w.h); } return _graft; }
function back(c, t, cx) {
  const s = K.pic(D + 'sky', k * 1.16, { sat: 1.25, con: 1.12, bri: .06, gam: .82 }), w = K.pic(D + 'wood', k, GR), ox = -cx - 188; c.fillStyle = '#93a9bd'; c.fillRect(0, 0, K.W, K.H); K.strip(c, s, -cx * .3 - 180, -190);
  c.fillStyle = G.lg(c, 0, 0, 0, 420, [[0, 'rgba(38,72,130,.42)'], [.6, 'rgba(120,140,190,.05)'], [1, 'rgba(255,206,140,.55)']]); c.fillRect(0, 0, K.W, 420); K.moon(c, 806 - cx * .78, 148, 56, { rot: -.8 }); K.strip(c, w, ox, py(0)); c.drawImage(graft(w).cv, ox + w.w - 118, py(0), 460, w.h);
  for (const [n, x, y, sd] of [['ban3', 482, 710, 1], ['ban7', 1881, 1001, 2], ['ban8', 2330, 967, 3]]) { const b = K.pic(D + n, k, { ...GR, bri: .1 }); K.put(c, b, px(x) + b.w * .5 - cx, py(y) + 4, { ay: .02, r: .05 * Math.sin(t * 1.7 + sd * 2) }); }
  c.save(); c.globalCompositeOperation = 'screen'; c.fillStyle = G.lg(c, 0, 420, 0, 1000, [[0, 'rgba(150,190,200,0)'], [.62, 'rgba(120,175,150,.1)'], [1, 'rgba(120,175,185,0)']]); c.fillRect(0, 420, K.W, 580);
  for (let i = 0; i < 6; i++) { const x = 690 + i * 58 - cx * .78, a = .11 + .06 * Math.sin(t * .8 + i * 1.7); c.fillStyle = G.lg(c, x, 170, x - 260 + i * 110, 920, [[0, 'rgba(255,232,160,0)'], [.16, `rgba(255,232,160,${a})`], [1, 'rgba(255,236,170,0)']]); c.beginPath(); c.moveTo(x - 12, 160); c.lineTo(x + 26, 160); c.lineTo(x - 190 + i * 130, 920); c.lineTo(x - 360 + i * 130, 920); c.fill(); } c.restore();
}
const lionAt = cx => LX - cx;
function lion(c, t, cx) {
  const s = K.pic(D + 'lion', .92, { sat: 1.36, con: 1.14, bri: .1, gam: .84 }), x = lionAt(cx), y = LY, pat = Math.max(U.hump(2.25, 2.42, t), U.hump(2.45, 2.62, t)), q = s.w / s.iw; K.shadow(c, x + s.w * .5, y + s.h * .97, 210, .5); c.save(); c.translate(x + s.w * .5, y + s.h); c.scale(1 + pat * .025, 1 + .012 * Math.sin(t * 2.4) - pat * .035); c.drawImage(s.cv, -s.w / 2, -s.h, s.w, s.h); c.translate(-s.w / 2, -s.h); c.scale(q, q);
  // eyes: on the thief, then crossed at the hand on his nose, then on the empty place, then, slowly, on us
  const L = U.K(t, [[0, [-1, -.5]], [1.2, [-.9, -.7]], [2.1, [-.3, -1]], [2.25, [.1, .9]], [2.7, [.1, .9]], [2.95, [.3, 1]], [3.35, [.3, 1]], [3.5, [1, -.7]], [3.8, [1, -.7]], [3.98, [0, 0]]]), cross = U.smooth(2.2, 2.28, t) * (1 - U.smooth(2.66, 2.76, t)), lid = lerp(.5, 0, smooth(2.2, 2.26, t)) + .85 * smooth(3.98, 4.1, t), bl = 1 - Math.max(U.hump(.7, .9, t), U.hump(4.35, 4.55, t));
  [[253, 167], [298, 163]].forEach(([ex, ey], i) => { const gx = lerp(L[0], i ? -.9 : .9, cross), big = 1 + .3 * cross; c.save(); c.translate(ex, ey); c.scale(big, big); c.fillStyle = '#2a160c'; c.beginPath(); c.ellipse(0, 0, 14.5, 12.5 * Math.max(.16, bl) + 1.5, 0, 0, TAU); c.fill(); if (bl > .2) { c.fillStyle = '#ffe9a6'; c.beginPath(); c.ellipse(0, 0, 12, 10.5 * bl, 0, 0, TAU); c.fill(); c.clip(); c.fillStyle = '#1b0d08'; c.beginPath(); c.arc(gx * 5.6, L[1] * 4.8, 4.9 - cross * 1.2, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(gx * 5.6 - 1.6, L[1] * 4.8 - 1.8, 1.6, 0, TAU); c.fill(); if (lid > .02) { c.fillStyle = '#7a4c26'; c.fillRect(-15, -14, 30, 14 * lid + 1.5); c.fillStyle = '#2a160c'; c.fillRect(-15, -14 + 14 * lid, 30, 2); } } c.restore(); }); c.restore();
  return p => [x + s.w * .5 + (p[0] * q - s.w / 2), y + p[1] * q];
}
// his arm, which is as long as it needs to be
function arm(c, t, h, at, half) {
  if (t < 1.75 || t > 3.62) return; const f = S.FUR, a = h.P.arms.L.sh, q = [h.x + a[0] * h.k - 8, h.y + a[1] * h.k + 8], home = [h.x + 96, h.y - 190], over = at([322, 40]), nose = at([276, 206]), nana0 = at([286, 312]);
  const pat = Math.max(U.hump(2.25, 2.42, t), U.hump(2.45, 2.62, t)), to = U.K(t, [[1.75, home], [2.05, [over[0], over[1] - 26]], [2.25, nose], [2.42, [nose[0] + 2, nose[1] - 22]], [2.5, nose], [2.66, [nose[0], nose[1] - 26]], [2.95, nana0], [3.12, nana0], [3.4, [home[0] + 10, home[1] - 40]], [3.62, home]]); const in_ = smooth(2.02, 2.25, t) * (1 - smooth(3.14, 3.34, t));
  // out from under his chin, up over the lion's brow, down to the nose
  const H = h.P.head, chin = [h.x + (H.c[0] + H.R * .78) * h.k, h.y + (H.c[1] + H.R * 1.1) * h.k], e = [Math.min(chin[0], lerp(q[0], to[0], .6)), lerp(lerp(q[1], to[1], .5), chin[1], smooth(1.85, 2.05, t) * (1 - smooth(3.34, 3.55, t)))], top = [lerp(lerp(e[0], to[0], .5), over[0] - 6, in_), lerp(lerp(e[1], to[1], .5), over[1] - 44, in_)];
  const pts = G.spline([q, e, [lerp(e[0], top[0], .55), lerp(e[1], top[1], .62)], top, [lerp(top[0], to[0], .62) + 26 * in_, lerp(top[1], to[1], .36)], to], false, 9), n = pts.length, ang = Math.atan2(to[1] - pts[n - 4][1], to[0] - pts[n - 4][0]);
  c.save(); if (half) { c.beginPath(); c.rect(h.x + (H.c[0] + H.R * 1.02) * h.k, 0, 2000, K.H); c.rect(chin[0], chin[1] - 4, 2000, K.H); c.clip(); } const st = (w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); }; if (t > 3.02) nana(c, to[0] + Math.cos(ang) * 22, to[1] + Math.sin(ang) * 22, 34, ang + 1.2); st(40, '#2a130d'); st(33, f); c.save(); c.translate(-4, -6); st(9, U.mix(f, '#ffe3b0', .28)); c.restore(); S.hand(c, to, ang, 32, t > 3.0 ? 'fist' : pat > .1 ? 'open' : 'reach', S.PEACH, '#2a130d', 4); c.restore();
}
function front(c, t, cx) {
  const f = K.pic(D + 'front', k * 1.12, { ...GR, bri: .05 }), y = K.H - f.h + 40, x = -cx * 1.25 - 240; K.sway(c, f, x, y, t, { amp: .022 }); if (x + f.w < K.W) K.sway(c, f, x + f.w, y + 6, t, { amp: .022, seed: 4 });
  for (let i = 0; i < 18; i++) { const p = hash(i, 4) * 40, X = U.mod(hash(i, 1) * 2300 + Math.sin(t * .5 + p) * 90 - cx * .9, 2100) - 90, Y = 400 + hash(i, 2) * 480 + Math.sin(t * .8 + p * 2) * 40, a = Math.max(0, Math.sin(t * 1.7 + p)) ** 2; c.fillStyle = G.rg(c, X, Y, 15, [[0, `rgba(240,255,150,${a})`], [.25, `rgba(220,255,120,${a * .5})`], [1, 'rgba(200,255,120,0)']]); c.fillRect(X - 15, Y - 15, 30, 30); }
  K.butterfly(c, 1420 - cx * .9 + Math.sin(t * .9) * 120, 500 + Math.sin(t * 2.1) * 46, 24, t); K.butterfly(c, 330 - cx * .9 + Math.sin(t * .7 + 2) * 60, 330 + Math.sin(t * 1.8 + 1) * 40, 17, t, '#58b7f0', 2);
}
const LIGHT = { tint: ['#fff6dc', '#a9bdb0'], rim: ['#fff0b8', 4, -5, .85, .6], halo: .55, haloC: '#0c1c18' };
function draw(c, t, cx) {
  back(c, t, cx); const h = M.at(t, 'ape'), out = t > 1.75 && t < 3.62; const spot = p => { const s = .92 * 479 / 479; return [lionAt(cx) + p[0] * s, LY + p[1] * s]; }; if (out) arm(c, t, h, spot, false); him(c, h, LIGHT, { noArm: false, noFar: out, hold: t >= 3.62 ? { R: { under: (q, a) => nana(q, a.ha[0] + 16, a.ha[1] - 20, 32, -.5) } } : null }); const at = lion(c, t, cx); if (out) arm(c, t, h, at, true); front(c, t, cx);
}
module.exports = { draw, card: ['约 700 万年前', '场景取自 亨利·卢梭《狮子的盛宴》约 1907'] };

'use strict';
// The supporting cast of objects. The banana is billed separately.
const U = require('../core/util'), G = require('../core/gfx'), P = require('./pen');
const { TAU, clamp, lerp, mix, rgba, darken, lighten, hash, noise1 } = U, { rib, shape, line, union } = P, { ell } = G;
const Y = { skin: '#ffd21f', lit: '#ffee7a', dark: '#e09a12', tip: '#6a4420', flesh: '#fff3cf', fleshD: '#f0d79a' };
const u1 = (k, o = {}) => ({ k, lk: 1 / k, ...o });
// a peel: five pointed flaps hanging from one stem. flap 0 = lying limp .. 1 = thrown open; k = half span in film units
const LEAF = z => (z < .3 ? .5 + .5 * Math.sin(z / .3 * Math.PI / 2) : Math.pow(1 - (z - .3) / .7, .72));
function peel(c, S, x, y, k, r = 0, { flap = 0, stem = 1 } = {}) {
  c.save(); c.translate(x, y); c.rotate(r); c.scale(k, k); const tip = e => { c.fillStyle = Y.tip; c.fill(ell(e[0], e[1], .045, .03)); };
  const F = (d, l, a, w, inside) => { const u = flap, p = [[d * .02, -.46], [d * l * .3, -.47 + a * .4 - .04 * u], [d * l * .62, -.24 + a - .22 * u], [d * l * .88, .0 + a * .5 - .5 * u], [d * l * 1.04, .06 + a * .2 - .78 * u]]; if (!inside) S.part(c, rib(p.map(q => [q[0] - d * .012, q[1] + .055]), w * 1.02, LEAF, 12), Y.flesh, u1(k, { soft: .08, shadeC: Y.fleshD, lw: .8 })); S.part(c, rib(p, w, LEAF, 12), inside ? Y.flesh : Y.skin, u1(k, { soft: .12, shade: .55, shadeC: inside ? Y.fleshD : Y.dark })); if (!inside) { c.strokeStyle = rgba(Y.dark, .55); c.lineWidth = .02; c.stroke(line(p.slice(0, 4).map(q => [q[0], q[1] + .03]))); c.strokeStyle = rgba(Y.lit, .95); c.lineWidth = .04; c.stroke(line(p.slice(0, 4).map(q => [q[0], q[1] - .07]))); } tip(p[4]); };
  F(-1, .74, -.14, .16, 1); F(1, .78, -.14, .16, 1); F(-1, .98, .05, .185, 0); F(1, 1.0, .03, .185, 0);
  { const g = [[0, -.46], [.05, -.3], [.09, -.1 - .1 * flap], [.1, .12 - .3 * flap]]; S.part(c, rib(g, .17, LEAF, 12), Y.skin, u1(k, { soft: .1, shade: .5, shadeC: Y.dark })); c.strokeStyle = rgba(Y.lit, .9); c.lineWidth = .035; c.stroke(line(g.slice(0, 3).map(q => [q[0] + .05, q[1]]))); tip(g[3]); }
  if (stem) { S.part(c, rib([[0, -.4], [.0, -.56], [.05, -.72]], .085, z => 1.3 - .62 * z), Y.skin, u1(k, { soft: .05, shadeC: Y.dark })); c.fillStyle = Y.tip; c.fill(ell(.055, -.73, .055, .03, .3)); } c.restore();
}
// the whole fruit, curving upward like a smile. peeled 0..1 opens it from the top, bite 0..1 shortens it
function banana(c, S, x, y, k, r = 0, { peeled = 0, bite = 0, lw } = {}) {
  c.save(); c.translate(x, y); c.rotate(r); c.scale(k, k); const pts = [[-.98, -.36], [-.72, .02], [-.28, .24], [.24, .24], [.7, 0], [.95, -.38]], W = .235, prof = z => .34 + .66 * Math.pow(Math.sin(Math.PI * clamp(z * .94 + .03)), .6), o = u1(k, { soft: .12, shadeC: Y.dark, ...(lw ? { lw } : {}) });
  if (!peeled) { S.part(c, rib(pts, W, prof), Y.skin, o); c.strokeStyle = rgba(Y.dark, .55); c.lineWidth = .022; c.stroke(line(pts.map(([a, b], i) => [a * .96, b + .05 - .02 * i * (5 - i) * .2]))); c.strokeStyle = rgba(Y.lit, .95); c.lineWidth = .05; c.lineCap = 'round'; c.stroke(line(pts.slice(1, 5).map(([a, b]) => [a * .94, b - .1]))); S.part(c, rib([[.92, -.32], [1.0, -.5], [1.08, -.6]], .07, () => 1), '#c9b03a', u1(k, { soft: .04 })); c.fillStyle = Y.tip; c.fill(ell(1.09, -.62, .075, .04, .7)); c.fill(ell(-.99, -.39, .06, .045, -.6)); }
  else { const cut = lerp(1, .42, bite), n = 5, fl = pts.slice(2).map(([a, b]) => [lerp(.0, a, cut) , lerp(.24, b, cut)]); S.part(c, rib([[-.1, .26], ...fl], W * .8, z => z > .9 ? Math.sqrt(Math.max(0, 1 - ((z - .9) / .1) ** 2)) : 1 - .16 * z), Y.flesh, u1(k, { soft: .12, shadeC: Y.fleshD })); S.part(c, rib(pts.slice(0, 4), W, z => .34 + .66 * Math.min(1, z * 2.4)), Y.skin, o); for (const [dx, dy, l] of [[-.16, -.4, .8], [.34, .34, .9], [.08, .5, 1]]) S.part(c, rib([[.08, .22 + dy * .12], [.2 + dx * .5, .24 + dy * .7], [.14 + dx * 1.25, .3 + dy * 1.3 * peeled]], W * .7, LEAF, 12), dy < 0 ? Y.flesh : Y.skin, o); c.fillStyle = Y.tip; c.fill(ell(-.99, -.39, .06, .045, -.6)); }
  c.restore();
}
// Fire: tongues inside tongues, dark red outside, cream at the heart, plus the light it throws.
const FL = z => Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, z * .93 + .07), .62)), 1.15);
function fire(c, x, y, z, t, { n = 5, seed = 1, a = 1, glow = 1, sparks = 7, wind = 0 } = {}) {
  c.save(); if (glow) { c.globalCompositeOperation = 'screen'; const r = z * 5.2, f = .8 + .2 * noise1(t * 7, seed); c.fillStyle = G.rg(c, x, y - z * .7, r, [[0, `rgba(255,170,80,${.55 * a * glow * f})`], [.35, `rgba(255,120,50,${.22 * a * glow * f})`], [1, 'rgba(255,90,40,0)']]); c.fillRect(x - r, y - r - z, r * 2, r * 2); c.globalCompositeOperation = 'source-over'; } c.globalAlpha *= a;
  for (const [col, k] of [['#c8362c', 1], ['#f0642a', .84], ['#ff9c34', .64], ['#ffd66a', .43], ['#fff6cf', .24]]) { const p = new G.Path2D(); for (let i = 0; i < n; i++) { const q = n > 1 ? (i / (n - 1) - .5) * 2 : 0, dx = q * z * .52, h = z * (1.75 + .6 * noise1(t * 2.6 + i * 7.3, seed)) * (1 - .42 * Math.abs(q)) * (.35 + .65 * k), sw = (noise1(t * 2.1 + i * 3.1, seed + 5) * .5 + wind) * z; p.addPath(rib([[x + dx * k, y + z * .06], [x + dx * (.55 + .5 * k) + sw * .12, y - h * .3], [x + dx * .72 + sw * .45, y - h * .66], [x + dx * .5 + sw, y - h]], z * (.33 - .07 * Math.abs(q)) * k, FL, 7)); } c.fillStyle = col; c.fill(p); }
  for (let i = 0; i < sparks; i++) { const u = (hash(i, seed) + t * (.5 + .5 * hash(i, seed + 1))) % 1, xx = x + (hash(i, seed + 2) - .5) * z * 1.2 + Math.sin(t * 5 + i * 2) * z * .16 + wind * z * u * 2, yy = y - z * (.7 + u * 3); c.fillStyle = `rgba(255,${210 - u * 90 | 0},120,${1 - u})`; c.fill(ell(xx, yy, z * .028 * (1.3 - u) + .6, z * .028 * (1.3 - u) + .6)); } c.restore();
}
module.exports = { peel, banana, fire, Y };

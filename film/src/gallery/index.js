'use strict';
// The road through the pictures: which one is up, and how each is painted over the last.
const G = require('../core/gfx'), U = require('../core/util'), K = require('./kit'), M = require('./walk'), S = require('./star'), { label } = require('./bits');
const SC = [
  { id: 'jungle', wear: 'ape', a: 0, b: 5.2, ref: 3, seed: 11, front: 730 },
  { id: 'harvest', wear: 'reaper', a: 3.85, b: 8.75, ref: 7.5, seed: 12 },
  { id: 'wave', wear: 'edo', a: 7.55, b: 12.85, ref: 11.5, seed: 13 },
  { id: 'wheat', wear: 'steam', a: 11.55, b: 17.7, ref: 15, seed: 14 },
  { id: 'lane', wear: 'y1985', a: 16.4, b: 23.7, ref: 20.5, seed: 15 },
  { id: 'night', wear: 'now', a: 22.35, b: 32.01, ref: 27, seed: 16 },
];
for (const s of SC) Object.defineProperty(s, 'm', { get() { return this._m || (this._m = require('./' + this.id)); } });
const IN = 1.3; // seconds a picture takes to be painted
const page = n => G.scratch('page' + n);
/** a finished frame of scene s */
function scene(s, t, p) { p.ctx.save(); s.m.draw(p.ctx, t, M.cam(t) - M.cam(s.ref), p); p.ctx.restore(); return p; }
/** the cards on the wall: one slides out as the last of its picture goes, the next pops in */
function cards(p, t) {
  SC.forEach((s, i) => { const n = SC[i + 1], a = i ? s.a + IN * .78 : -9, b = n ? n.a + IN * .3 : 99; if (t < a || t > b + .3) return; const u = U.clamp((t - a) / .4), v = U.clamp((t - b) / .3), dy = (1 - U.E.back(u)) * 170 + v * v * 170; p.ctx.save(); p.ctx.translate(0, dy); label(p.ctx, ...s.m.card); p.ctx.restore(); }); return p;
}
/** his outline in the clothes he still has on, half size; below y1 somebody else is standing in front of him */
let _m; function outline(t, w, y1 = 9999) {
  if (!_m) _m = [G.surface(960, 540, 1), G.surface(960, 540, 1)]; const [a, b] = _m; for (const q of _m) { q.ctx.setTransform(1, 0, 0, 1, 0, 0); q.ctx.clearRect(0, 0, 960, 540); }
  { const h = M.at(t, w); a.ctx.setTransform(h.k / 2, 0, 0, h.k / 2, h.x / 2, (h.y - h.air) / 2); S.draw(a.ctx, h.P, h.f, h.W, h.o); }
  for (let i = 0; i < 8; i++) b.ctx.drawImage(a.cv, 1.5 * Math.cos(i * Math.PI / 4), 1.5 * Math.sin(i * Math.PI / 4)); const d = b.ctx.getImageData(0, 0, 960, 540).data, m = new Uint8Array(960 * 540); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] * U.clamp((y1 - 2 * Math.floor(i / 960)) / 60); return m;
}
function render(t, o = {}) {
  const on = SC.filter(s => t >= s.a && t < s.b && (!o.only || o.only === s.id)); let A = scene(on[0], t, page(0));
  for (let i = 1; i < on.length; i++) { const s = on[i], p = U.clamp((t - s.a) / IN), B = scene(s, t, page(i)); A = K.repaint(A, B, p, s.seed, { ...(s.m.brush || {}), him: p > 0 && p < 1 ? outline(t, on[i - 1].wear, on[i - 1].front) : undefined }); }
  cards(A, t); if (on[on.length - 1].m.finish) on[on.length - 1].m.finish(A, t);
  return A;
}
module.exports = { render, scene, cards, SC, TOTAL: M.END, eras: [{ t0: 0, t1: M.END }] };

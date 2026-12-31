'use strict';
// Three ways to put the same drawing on screen. Geometry never knows which one is holding the brush.
const U = require('../core/util'), G = require('../core/gfx');
const { lerp, mix, rgba, lighten, darken } = U, { Path2D } = G;
// (a slightly crooked frame: a true rectangle around a rectangle sends the blur down a path a hundred times slower)
const outer = p => { const q = new Path2D(); q.moveTo(-9000, -9010); q.lineTo(9000, -8990); q.lineTo(8980, 9000); q.lineTo(-9020, 9010); q.closePath(); q.addPath(p); return q; };
// Soft inner shadow: paint what lies outside the shape, and let only its blurred shadow fall inside.
function inner(c, O, col, blur, dx, dy) { c.shadowColor = col; c.shadowBlur = blur; c.shadowOffsetX = dx; c.shadowOffsetY = dy; c.fill(O, 'evenodd'); }

// Feature animation: tinted hairlines, one soft terminator, a warm edge where the light leaves the form.
function light(o = {}) {
  const L = { dir: [.75, -.6], shade: '#3a2a5a', shadeA: .42, warm: '#e8705a', soft: 18, rim: '#ffe2b0', rimA: 0, rimW: 3, lw: 1.25, k: 1, ...o };
  return { name: 'light', L, part(c, p, col, q = {}) {
    const k = L.k * G.S * (q.k || 1), sf = q.soft == null ? L.soft : q.soft, sa = q.shade == null ? L.shadeA : q.shade, ra = q.rim == null ? L.rimA : q.rim, lw = q.lw == null ? L.lw : q.lw; c.fillStyle = q.fill || col; c.fill(p);
    if (sa || ra) { c.save(); c.clip(p); const O = outer(p); c.fillStyle = '#000'; if (sa) { const sc = q.shadeC || mix(darken(col, .38), L.shade, .38); inner(c, O, rgba(sc, sa), sf * 1.7 * k, L.dir[0] * sf * .8 * k, L.dir[1] * sf * .8 * k); inner(c, O, rgba(sc, sa * .75), sf * .55 * k, L.dir[0] * sf * .34 * k, L.dir[1] * sf * .34 * k); }
      if (ra) { const w = q.rimW || L.rimW; c.globalCompositeOperation = 'screen'; inner(c, O, rgba(q.rimC || L.rim, ra), w * 1.4 * k, -L.dir[0] * w * 1.5 * k, -L.dir[1] * w * 1.5 * k); } c.restore(); }
    if (lw) { c.strokeStyle = q.line || rgba(mix(darken(col, .55), '#4a2030', .3), .85); c.lineWidth = lw * (q.lk || 1); c.lineJoin = c.lineCap = 'round'; c.stroke(p); } },
    line(c, p, col, w = 1.3, a = .7) { c.strokeStyle = rgba(mix(darken(col, .5), '#4a2030', .3), a); c.lineWidth = w; c.lineCap = 'round'; c.stroke(p); } };
}
// Picture book: transparent washes with a tide line, and a pencil that does not press hard.
function water(o = {}) {
  const L = { pencil: '#6a4a44', lw: 1.5, edge: .4, k: 1, dir: [.7, -.6], cool: '#5a6ab0', ...o };
  return { name: 'water', L, part(c, p, col, q = {}) {
    const k = L.k * G.S * (q.k || 1), sf = q.soft == null ? 16 : q.soft, sa = q.shade == null ? 1 : q.shade; c.fillStyle = q.fill || col; c.fill(p); c.save(); c.clip(p); const O = outer(p); c.fillStyle = '#000';
    if (sa) inner(c, O, rgba(q.shadeC || mix(darken(col, .3), L.cool, .4), .5 * sa), sf * 1.1 * k, L.dir[0] * sf * .85 * k, L.dir[1] * sf * .85 * k), inner(c, O, rgba('#ffffff', .55 * sa), sf * .7 * k, -L.dir[0] * sf * .5 * k, -L.dir[1] * sf * .5 * k);
    inner(c, O, rgba(darken(col, .36), L.edge), 4 * k, 0, 0); c.restore(); const w = q.lw == null ? L.lw : q.lw; if (w) { c.strokeStyle = rgba(q.pencil || L.pencil, .82); c.lineWidth = w * (q.lk || 1); c.lineJoin = c.lineCap = 'round'; c.stroke(p); } },
    line(c, p, col, w = 1.3, a = .7) { c.strokeStyle = rgba(L.pencil, a); c.lineWidth = w; c.lineCap = 'round'; c.stroke(p); } };
}
// Paper theatre: cut card with a lit edge, standing a few millimetres off whatever is behind it.
function paper(o = {}) {
  const L = { dir: [.6, -.7], lift: 8, k: 1, sh: '#1a1420', shA: .42, ...o };
  return { name: 'paper', L, part(c, p, col, q = {}) {
    const k = L.k * G.S * (q.k || 1), z = q.lift == null ? L.lift : q.lift; c.save(); if (z) { c.shadowColor = rgba(L.sh, L.shA); c.shadowBlur = z * 1.6 * k; c.shadowOffsetX = -L.dir[0] * z * .9 * k; c.shadowOffsetY = -L.dir[1] * z * .9 * k; } c.fillStyle = q.fill || col; c.fill(p); c.restore();
    c.save(); c.clip(p); const O = outer(p); c.fillStyle = '#000'; inner(c, O, rgba('#ffffff', .8), 1.5 * k, -L.dir[0] * 1.8 * k, -L.dir[1] * 1.8 * k); inner(c, O, rgba('#000000', .3), 2 * k, L.dir[0] * 1.8 * k, L.dir[1] * 1.8 * k); c.restore(); },
    line(c, p, col, w = 1.6, a = .5) { c.strokeStyle = rgba(darken(col, .4), a); c.lineWidth = w; c.lineCap = 'round'; c.stroke(p); } };
}
module.exports = { light, water, paper, outer, inner };

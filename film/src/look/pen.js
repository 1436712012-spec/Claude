'use strict';
// Geometry for the new hand. Works at any unit scale: no minimum widths, no pixel assumptions.
const U = require('../core/util'), G = require('../core/gfx');
const { clamp, lerp, TAU } = U, { Path2D, spline, poly } = G;
const NX = require('@napi-rs/canvas');
// tapered ribbon along a curve; w is half-width, prof(t) its multiplier
function rib(pts, w, prof = t => Math.sin(Math.PI * t), seg = 9) {
  const c = spline(pts, false, seg), n = c.length, L = [], R = [];
  for (let i = 0; i < n; i++) { const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, q = Math.max(0, w * prof(i / (n - 1))); L.push([c[i][0] + dy / l * q, c[i][1] - dx / l * q]); R.push([c[i][0] - dy / l * q, c[i][1] + dx / l * q]); }
  return poly([...L, ...R.reverse()]);
}
// closed outline with chosen corners: [x, y] is smooth, [x, y, 1] is a corner
function shape(pts, seg = 8, ten = .5) {
  const n = pts.length, o = []; for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n], k = ten, m1 = p1[2] ? [(p2[0] - p1[0]) * .5, (p2[1] - p1[1]) * .5] : [(p2[0] - p0[0]) * k, (p2[1] - p0[1]) * k], m2 = p2[2] ? [(p2[0] - p1[0]) * .5, (p2[1] - p1[1]) * .5] : [(p3[0] - p1[0]) * k, (p3[1] - p1[1]) * k];
    for (let j = 0; j < seg; j++) { const t = j / seg, a = t * t, b = a * t; o.push([(2 * b - 3 * a + 1) * p1[0] + (b - 2 * a + t) * m1[0] + (-2 * b + 3 * a) * p2[0] + (b - a) * m2[0], (2 * b - 3 * a + 1) * p1[1] + (b - 2 * a + t) * m1[1] + (-2 * b + 3 * a) * p2[1] + (b - a) * m2[1]]); }
  } return poly(o);
}
const line = (pts, seg = 8) => poly(spline(pts, false, seg), false);
const union = (...ps) => { const q = new Path2D(ps[0]); for (let i = 1; i < ps.length; i++) q.op(ps[i], NX.PathOp.Union); return q; };
const minus = (a, b) => { const q = new Path2D(a); q.op(b, NX.PathOp.Difference); return q; };
const inter = (a, b) => { const q = new Path2D(a); q.op(b, NX.PathOp.Intersect); return q; };
module.exports = { rib, shape, line, union, minus, inter };

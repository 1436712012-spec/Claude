'use strict';
// Everybody else. The same hand draws them, so the street belongs to him.
const U = require('../core/util'), G = require('../core/gfx'), R = require('../core/rig'), K = require('./kit'), S = require('./star'), P = require('../look/pen'), { HAT, RED } = require('./wear');
const { hash, lerp, TAU, mix } = U, closed = S.closed, INK = '#38190f';
const line = (c, p, w) => { c.strokeStyle = INK; c.lineWidth = w * 2; c.stroke(p); }, fill = (c, p, k) => { c.fillStyle = k; c.fill(p); };
// hair, in head space
const HAIR = {
  tails: (k, bow) => ({ hatBack: (c, { lw, t }) => { for (const [x, d] of [[-.86, -1], [.5, 1]]) { const w = Math.sin(t * 7 + d) * .08, q = P.rib([[x, .1], [x - .34 + w, .34], [x - .42 + w * 2, .78], [x - .3 + w * 2, 1.12]], .2, v => 1.05 - v * .75); line(c, q, lw); fill(c, q, k); fill(c, G.ell(x - .08, .12, .14, .14), bow); } } }),
  pony: k => ({ hatBack: (c, { lw, t }) => { const w = Math.sin(t * 6.3) * .1, q = P.rib([[-.7, -.5], [-1.2, -.5 + w], [-1.46, .1 + w], [-1.34, .74 + w * 2]], .24, v => .8 + .5 * Math.sin(v * 3) - v * .55); line(c, q, lw); fill(c, q, k); fill(c, G.ell(-.84, -.52, .13, .16), RED); } }),
  bob: k => ({ hatBack: (c, { lw }) => { const q = closed([[-1.08, -.5], [-1.24, .3], [-1.14, .94], [-.5, 1.02], [.2, .8], [.4, -.4]]); line(c, q, lw); fill(c, q, k); } }),
  long: k => ({ hatBack: (c, { lw, t }) => { const w = Math.sin(t * 6.3) * .06, q = closed([[-1.04, -.6], [-1.3, .4], [-1.36 + w, 1.5], [-1.0 + w, 2.0], [-.4 + w, 1.9], [.1, 1.2], [.3, -.4]]); line(c, q, lw); fill(c, q, k); } }),
  bun: k => ({ hat: (c, { line: l, fill: f }) => { const q = G.ell(-.62, -1.02, .4, .36); l(q); f(q, k); f(G.ell(-.54, -1.12, .16, .1), mix(k, '#ffffff', .2)); } }),
  perm: k => ({ hat: (c, { line: l, fill: f }) => { const b = []; for (let i = 0; i < 11; i++) { const a = -2.95 + i * .275; b.push([Math.cos(a) * 1.02 - .06, Math.sin(a) * 1.0 - .12, .33 + .05 * hash(i, 4)]); } for (const q of [[-1.12, .3, .32], [-1.04, .66, .28], [-.66, -.5, .4], [0, -.72, .42]]) b.push(q); for (const [x, y, r] of b) l(G.ell(x, y, r, r)); for (const [x, y, r] of b) f(G.ell(x, y, r, r), k); for (const [x, y, r] of b) { c.strokeStyle = mix(k, '#ffe0b0', .22); c.lineWidth = .045; c.beginPath(); c.arc(x, y, r * .55, -2.4, .4); c.stroke(); } } }),
  helmet: k => ({ hat: (c, { line: l, fill: f, lw }) => { const q = closed([[-1.12, .1], [-1.12, -.6], [-.6, -1.2], [.2, -1.24], [.86, -.86], [1.04, -.36], [.4, -.42], [-.3, -.3], [-.7, .2]]); l(q); f(q, k); f(closed([[-.5, -1.0], [.1, -1.12], [.5, -.9], [0, -.94]]), 'rgba(255,255,255,.55)'); } }),
};
const J = (...a) => Object.assign({ noLick: true }, ...a);
/** one person: {x, y, k, W, dir, face, ...} ; pose from solve() options or a ready P */
function one(c, t, p, light) {
  const W = p.W, e = 1, v = p.v == null ? 150 : p.v, k = p.k || 1, P0 = p.P || R.solve(t, { ...S.body(e), ...(p.B || {}) }, R.pace(v, p.cad || 2, -v * t, p.ph || 0), { ...S.GAIT, ...(p.g || {}) }, p.a || {}), f = S.blend(p.face || 'calm', p.face2 || p.face || 'calm', p.fq || 0); if (p.x < -260 || p.x > K.W + 260) return P0;
  if (p.shade !== 0) K.shadow(c, p.x + 4, p.y + 3, 84 * k, p.shade || .4, light.shade); const d = p.dir || 1; c.save(); c.translate(p.x, 0); c.scale(d, 1); c.translate(-p.x, 0); const y = p.y - (p.air || 0); K.cast(c, [p.x - 380, y - 610, 760, 760], q => { q.translate(p.x, y); q.scale(k, k); if (p.under) p.under(q, P0); S.draw(q, P0, f, W, { t: t + (p.ph || 0) * 3.7, gaze: p.gaze || [.4, 0], blink: p.blink, hold: p.hold, headOver: p.headOver }); if (p.over) p.over(q, P0); }, { ...light, name: 'folk', ...(p.light || {}) }); c.restore(); return P0;
}
module.exports = { HAIR, HAT, RED, J, one, line, fill, INK };

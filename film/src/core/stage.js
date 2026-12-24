'use strict';
// Small stagecraft shared by the eras: captions, gates, seams, crowds of props.
const U = require('./util'), G = require('./gfx');
const { TAU, clamp, lerp, smooth, hump, E, noise1, fbm1, hash, rng } = U, { W, H, poly, ell, stroke } = G;
const gate = (lt, a, b, f = .3) => smooth(a, a + f, lt) * (1 - smooth(b - f, b, lt));
const pop = (lt, t0, d = .32) => (lt < t0 ? 0 : E.back(clamp((lt - t0) / d)));
// say(text, from, to, x, y, size, font, colour, options)
const words = (c, lt) => (s, a, b, x, y, z, font, col, o = {}) => { const q = gate(lt, a, b, o.f || .3); if (q > 0) G.text(c, s, x, y + (1 - q) * (o.rise || 0), z, font, col, { a: q, ...o }); return q; };
// seam outlines: list of [x, y] from top to bottom
const seam = (sx, fn, n = 60) => { const p = []; for (let i = 0; i <= n; i++) { const y = -30 + i / n * (H + 60); p.push([sx + fn(y, i), y]); } return p; };
const right = p => poly([...p, [W + 900, H + 40], [W + 900, -40]]);
const torn = (s1, amp = 26) => y => fbm1(y * .017, s1) * amp * 1.6 + noise1(y * .09, s1 + 3) * amp * .35;
const strokeText = (c, s, x, y, z, font, col, line, w, o = {}) => G.text(c, s, x, y, z, font, col, { ...o, stroke: line, sw: w });
const STILL = { x: () => 0, phi: () => .3, tOf: () => 0 };
// a walker of the crowd: same metronome, his own offset
const mover = (x, ph, v, t0 = 0) => ({ x: t => x + v * (t - t0), phi: t => t * 2 + ph, tOf: p => (p - ph) / 2 });
const burst = (c, x, y, n, r0, r1, u, col, w, seed = 1) => { c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = w * (1 - u) + .5; c.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * TAU + hash(i, seed) * .5, a0 = lerp(r0, r1 * .8, u), a1 = lerp(r0 + 10, r1, Math.min(1, u * 1.6)) * (.8 + hash(i, seed + 1) * .4); c.moveTo(x + Math.cos(a) * a0, y + Math.sin(a) * a0); c.lineTo(x + Math.cos(a) * a1, y + Math.sin(a) * a1); } c.stroke(); };
const star = (x, y, r, n = 5, k = .42, a0 = -Math.PI / 2) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = a0 + i * Math.PI / n, q = i % 2 ? r * k : r; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); } return poly(p); };
const rrect = (x, y, w, h, r) => { const p = new G.Path2D(); r = Math.min(r, w / 2, h / 2); p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r); p.lineTo(x + w, y + h - r); p.quadraticCurveTo(x + w, y + h, x + w - r, y + h); p.lineTo(x + r, y + h); p.quadraticCurveTo(x, y + h, x, y + h - r); p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y); p.closePath(); return p; };
const bubble = (c, s, x, y, z, font, o = {}) => { const a = o.a == null ? 1 : o.a; if (a <= 0) return; const L = String(s).split('\n'), w = Math.max(...L.map(q => G.measure(c, q, z, font))) + z * 1.1, h = L.length * z * 1.25 + z * .7, k = o.k == null ? 1 : o.k, d = o.dir || 1; c.save(); c.globalAlpha *= a; c.translate(x, y); c.scale(k, k); const bx = o.align === 'right' ? -w + 40 : o.align === 'center' ? -w / 2 : -40, p = new G.Path2D(); p.addPath(rrect(bx, -h - 34, w, h, o.r == null ? z * .6 : o.r)); const tail = poly([[-14 * d, -37], [16 * d, -37], [-8 * d, 0]]); c.lineJoin = 'round'; if (o.ink) { c.strokeStyle = o.ink; c.lineWidth = (o.lw || 3) * 2; c.stroke(p); c.stroke(tail); } c.fillStyle = o.bg || '#fff'; c.fill(p); c.fill(tail); L.forEach((q, i) => G.text(c, q, bx + w / 2, -h - 34 + z * 1.14 + i * z * 1.25, z, font, o.col || '#222', { align: 'center' })); c.restore(); };
// anyone who is not him: a posed figure from the same skeleton
const person = (c, o) => { const R = require('./rig'), A = require('./actor'), p = R.solve(o.t || 0, o.B || R.BODY.sapiens, o.M || STILL, { lean: 2, hunch: 4, ...(o.G || {}) }, { ...(o.A || {}), head: { yaw: 40, ...((o.A || {}).head || {}) } }); A.drawActor(c, p, A.getEx(o.face || 'neutral'), o.look, o.wear || {}, { x: o.x || 0, y: o.y || 0, k: o.k || 1, flip: o.flip || 1 }); return p; };
module.exports = { person, gate, pop, words, seam, right, torn, strokeText, STILL, mover, burst, star, rrect, bubble };

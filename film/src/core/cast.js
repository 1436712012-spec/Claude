'use strict';
// The regulars. The cat joins in Egypt and never pays rent; the plucked chicken joins in Athens as a counter-argument.
const U = require('./util'), G = require('./gfx'), A = require('./actor');
const { TAU, DEG, clamp, lerp, smooth, noise1, mix, darken } = U, { poly, blob, ell, stroke, limb, spline } = G, { mass } = A;
const CAT = { ink: '#2a1c18', lw: 3, fur: '#3d3339', furD: '#2a2228', light: null, eye: '#a9c86a', pupil: '#17110f', pink: '#d98a86', wh: 'rgba(255,255,255,.7)', far: .8 };
const CHICK = { ink: '#4a2a22', lw: 3, skin: '#f0b99c', skinD: '#d8937a', comb: '#cf3f35', beak: '#e08a3a', leg: '#d9853c', eye: '#1c1210', eyeW: '#fff', plume: '#fbf6ec' };

function catHead(c, st, x, y, o = {}) {
  const e = { yaw: .35, blink: 0, lid: .42, look: .2, op: 0, roll: 0, ...o }, d = e.yaw; c.save(); c.translate(x, y); c.rotate(e.roll);
  const ear = s => poly(spline([[s * 30 + d * 6, -10], [s * 31 + d * 4, -52], [s * 21 + d * 6, -47], [s * 5 + d * 10, -26]], true, 4));
  mass(c, st, [[ear(-1), st.fur], [ear(1), st.fur]]); c.fillStyle = st.pink; for (const s of [-1, 1]) { c.save(); c.translate(s * 21 + d * 6, -33); c.scale(.46, .52); c.translate(-(s * 21 + d * 6), 33); c.fill(ear(s)); c.restore(); }
  mass(c, st, [[blob([[-35, 2], [-28, -24], [0, -32], [28, -24], [35, 2], [24, 22], [0, 28], [-24, 22]], 6), st.fur]]);
  if (st.light) { c.fillStyle = st.light; c.fill(ell(d * 12, 13, 17, 12)); }
  if (st.stripe) { c.strokeStyle = st.stripe; c.lineWidth = 4; c.beginPath(); for (const s of [-1, 0, 1]) { c.moveTo(d * 8 + s * 9, -29); c.lineTo(d * 8 + s * 7, -18); } c.stroke(); }
  for (const s of [-1, 1]) { const ex = s * 14.5 + d * 9, ey = -1, w = 10.5 * (1 - (s === Math.sign(d) ? Math.abs(d) * .22 : 0)), h = 9.5 * (1 - e.blink); if (h < 1.6) { c.strokeStyle = st.ink; c.lineWidth = st.lw; c.beginPath(); c.moveTo(ex - w, ey); c.quadraticCurveTo(ex, ey + 6, ex + w, ey); c.stroke(); continue; } const p = ell(ex, ey, w, h); c.save(); c.clip(p); c.fillStyle = st.eye; c.fillRect(ex - 20, ey - 20, 40, 40); c.fillStyle = st.pupil; c.fill(ell(ex + e.look * 4, ey + 1, e.big ? 6.5 : 3, e.big ? 7.5 : 8)); c.fillStyle = st.furD; if (e.lid > 0) c.fill(poly([[ex - 20, ey - 20], [ex + 20, ey - 20], [ex + 20, ey - h + h * 2 * e.lid - s * 2.5], [ex - 20, ey - h + h * 2 * e.lid + s * 2.5]])); c.restore(); c.strokeStyle = st.ink; c.lineWidth = st.lw * .75; c.stroke(p); c.fillStyle = 'rgba(255,255,255,.9)'; c.fill(ell(ex + 3, ey - 2.4 + e.lid * 3, 1.9)); }
  const nx = d * 13; c.fillStyle = st.pink; c.fill(poly([[nx - 5, 9], [nx + 5, 9], [nx, 14]])); c.strokeStyle = st.ink; c.lineWidth = st.lw * .7; c.beginPath(); c.moveTo(nx - 8, 17); c.quadraticCurveTo(nx - 3, 21, nx, 15); c.quadraticCurveTo(nx + 3, 21, nx + 8, 17); c.stroke(); if (e.op > .05) { c.fillStyle = '#7a2a2c'; c.fill(ell(nx, 20 + e.op * 4, 5, 6 * e.op)); }
  c.strokeStyle = st.wh; c.lineWidth = 1.7; c.beginPath(); for (const s of [-1, 1]) for (const q of [-1, 0, 1]) { c.moveTo(nx + s * 11, 14 + q * 2.4); c.quadraticCurveTo(nx + s * 28, 11 + q * 5, nx + s * 44, 12 + q * 8); } c.stroke(); c.restore();
}

function cat(c, x, y, s, o = {}) {
  const st = { ...CAT, ...(o.look || {}) }, t = o.t || 0, ph = (o.ph || 0) * Math.PI, pose = o.pose || 'sit', sw = Math.sin(t * 2.6); c.save(); c.translate(x, y); c.scale(s * (o.flip ? -1 : 1), s); c.lineJoin = c.lineCap = 'round'; const h = { blink: (t * .37) % 1 < .035 ? 1 : 0, ...(o.head || {}) };
  if (pose === 'sit') {
    mass(c, st, [[stroke([[-30, -12], [-62, -6], [-84, -26 - sw * 5], [-76, -58 - sw * 14], [-94, -78 - sw * 18]], 8, { prof: q => 1.05 - .3 * q }), st.fur]]);
    const L = (dx, k) => { const u = k ? clamp(o.paw || 0) : 0; return poly(limb([12 + dx * .4, -62], [lerp(17 + dx, 44, u), lerp(-34, -66, u)], [lerp(18 + dx, 76, u), lerp(-3, -58 + 10 * Math.sin(t * 20) * u, u)], [13, 10, 8, 8, 8.5], .3)); };
    mass(c, st, [[L(11, 0), st.furD]]); const B = blob([[-42, 1], [-50, -30], [-36, -72], [-14, -100], [12, -102], [26, -76], [23, -40], [16, 1]], 6); mass(c, st, [[B, st.fur]]); if (st.light) { c.fillStyle = st.light; c.fill(blob([[8, -96], [24, -80], [22, -44], [10, -40], [4, -70]], 5)); } if (st.stripe) { c.save(); c.clip(B); c.strokeStyle = st.stripe; c.lineWidth = 6; c.beginPath(); for (let i = 0; i < 5; i++) { c.moveTo(-60, -84 + i * 18); c.quadraticCurveTo(-34, -84 + i * 18, -22, -74 + i * 18); } c.stroke(); c.restore(); }
    mass(c, st, [[L(0, 1), st.fur]]); c.strokeStyle = st.ink; c.lineWidth = st.lw * .8; c.beginPath(); c.moveTo(-40, -4); c.quadraticCurveTo(-34, -40, -8, -36); c.quadraticCurveTo(6, -28, 0, -2); c.stroke();
    if (o.collar) o.collar(c, st); catHead(c, st, 10, -122 + Math.sin(t * 2) * .8, h);
  } else if (pose === 'loaf') {
    mass(c, st, [[stroke([[-44, -10], [-70, -4], [-60, 2 + sw], [-20, 1]], 7, { prof: () => 1 }), st.fur], [blob([[-52, 2], [-58, -26], [-34, -54], [6, -58], [40, -40], [46, -10], [38, 2]], 6), st.fur]]); if (st.stripe) { c.strokeStyle = st.stripe; c.lineWidth = 6; c.beginPath(); for (let i = 0; i < 4; i++) { c.moveTo(-40 + i * 16, -50); c.lineTo(-36 + i * 16, -34); } c.stroke(); } catHead(c, st, 32, -58 + Math.sin(t * 2) * .8, h);
  } else { // walk: tail like a question that has already been answered
    const run = o.run || 0, b = Math.sin(ph * 2) * (2 + run * 5), leg = (hx, p, col) => { const a = Math.sin(ph + p), l = Math.max(0, Math.cos(ph + p)); mass(c, st, [[poly(limb([hx, -52 + b], [hx - 4 + a * 14, -28 + b * .5], [hx + a * (22 + run * 22), -4 - l * (12 + run * 14)], [11, 9.5, 7.5, 7, 8], .3)), col]]); };
    mass(c, st, [[stroke([[-48, -66 + b], [-70, -84], [-70, -118 + sw * 6], [-88 + sw * 6, -136]], 7.5, { prof: q => 1.05 - .3 * q }), st.fur]]); leg(-40, Math.PI * .9, st.furD); leg(34, Math.PI * 1.9, st.furD);
    const B = blob([[-54, -62 + b], [-34, -84 + b], [20, -82 + b], [50, -78 + b], [50, -52 + b], [18, -42 + b], [-34, -40 + b], [-54, -48 + b]], 6); mass(c, st, [[B, st.fur]]); if (st.stripe) { c.save(); c.clip(B); c.strokeStyle = st.stripe; c.lineWidth = 6; c.beginPath(); for (let i = 0; i < 5; i++) { c.moveTo(-40 + i * 17, -90 + b); c.lineTo(-36 + i * 17, -64 + b); } c.stroke(); c.restore(); } leg(-34, -.1, st.fur); leg(42, Math.PI, st.fur);
    catHead(c, st, 62, -98 + b * 1.2, h);
  } c.restore();
}

function chicken(c, x, y, s, o = {}) { // featherless and two-legged, therefore, by the book, a man
  const st = { ...CHICK, ...(o.look || {}) }, ph = (o.ph || 0) * Math.PI, b = -Math.abs(Math.sin(ph)) * 6, nod = Math.sin(ph * 2 + 1) * 5, t = o.t || 0; c.save(); c.translate(x, y); c.scale(s * (o.flip ? -1 : 1), s); c.rotate(o.rot || 0); c.lineJoin = c.lineCap = 'round';
  const leg = (q, k) => { const a = Math.sin(ph + q), l = Math.max(0, Math.cos(ph + q)), f = [a * 26 + 6, -l * 20 - 2], kn = [a * 10 - 8, -24 - l * 9]; for (const [col, w] of [[st.ink, 9 + st.lw], [k ? st.leg : darken(st.leg, .25), 6.4]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(-2, -48 + b); c.lineTo(...kn); c.lineTo(...f); for (const d of [18, 8, -10]) { c.moveTo(...f); c.lineTo(f[0] + d, f[1] + (d === 8 ? 5 : 2)); } c.stroke(); } };
  leg(Math.PI, 0); if (o.plume !== 0) for (const [a, l] of [[-2.6, 34], [-2.3, 42], [-2.0, 34]]) mass(c, st, [[stroke([[-34, -84 + b], [-34 + Math.cos(a) * l * .6, -84 + b + Math.sin(a) * l * .6], [-34 + Math.cos(a) * l, -84 + b + Math.sin(a) * l + 6]], 6, { prof: q => .4 + Math.sin(q * 3) * .8 }), st.plume]], st.lw * .8);
  const N = [[24, -92 + b], [38, -116 + b], [46 + nod, -142 + b]]; mass(c, st, [[stroke(N, 11, { prof: q => 1.35 - .5 * q }), st.skin], [blob([[-44, -76 + b], [-30, -104 + b], [4, -112 + b], [34, -98 + b], [42, -70 + b], [22, -46 + b], [-14, -42 + b], [-38, -54 + b]], 6), st.skin]]);
  c.strokeStyle = st.skinD; c.lineWidth = 2.2; c.beginPath(); for (let i = 0; i < 13; i++) { const a = i * 2.4, r = 8 + i * 2.1, px = -4 + Math.cos(a) * r, py = -78 + b + Math.sin(a) * r * .8; c.moveTo(px - 2.6, py); c.quadraticCurveTo(px, py - 3.4, px + 2.6, py); } c.stroke();
  const fl = o.flap ? Math.sin(t * 34) * .7 : Math.sin(ph) * .12; c.save(); c.translate(6, -88 + b); c.rotate(-fl); mass(c, st, [[blob([[-4, -8], [-30, -2], [-44, 12], [-28, 14], [-8, 12], [6, 4]], 5), st.skin]]); c.restore(); leg(0, 1);
  const hx = 50 + nod, hy = -152 + b; if (o.curl) A.tuft(c, { ink: st.ink, lw: st.lw, hair: o.curl }, { P: () => [hx - 2, hy - 13], R: 30, ro: 0, sn: 1 }, 0, 1.1); else mass(c, st, [[blob([[hx - 14, hy - 10], [hx - 13, hy - 25], [hx - 5, hy - 19], [hx - 1, hy - 30], [hx + 5, hy - 19], [hx + 12, hy - 24], [hx + 11, hy - 8]], 4), st.comb]]);
  mass(c, st, [[poly([[hx + 12, hy - 5], [hx + 34, hy + 3], [hx + 12, hy + 9]]), st.beak], [ell(hx + 9, hy + 15, 5, 8), st.comb]]); mass(c, st, [[ell(hx, hy, 17, 16), st.skin]]); c.fillStyle = st.eyeW; c.fill(ell(hx + 4, hy - 3, 6.6)); c.fillStyle = st.eye; c.fill(ell(hx + 4 + (o.look2 == null ? 2 : o.look2), hy - 3, o.shock ? 2 : 3.3)); if (o.lid) { c.fillStyle = st.skinD; c.fillRect(hx - 4, hy - 11, 16, 6); } c.restore();
}
module.exports = { cat, catHead, chicken, CAT, CHICK };

'use strict';
// White eyes on a black head. Everything else about these people is outline, so the eyes do the acting:
// for sixty million years his are on the same thing in the sky.
const U = require('../core/util'), G = require('../core/gfx'), P = require('../look/pen'), { T3 } = require('../look/face'), { headSpace } = require('../core/actor'), CAM = require('./cam');
const { DEG, TAU, clamp, lerp, smooth, hash } = U, WHITE = '#fffaf0', BLACK = '#0c0a14';

// open: 0 shut .. 1.5 wide. half: how far the lid has come down. lid: its tilt, + sad, - fierce. ps: pupil size.
// glint: the crescent is reflected in the pupil. joy, shut, wince, squint, kohl: eyes that are drawn as lines.
const D0 = { open: 1, half: 0, lid: 0, ps: 1, a: 1, smile: 0, gape: 0 };
const MOOD = {
  calm: {}, wide: { open: 1.32, ps: .82, gape: .42 }, shock: { open: 1.52, ps: .42, gape: 1 }, soft: { open: .96, half: .32 }, tired: { open: .92, half: .5, lid: .24 }, sad: { half: .24, lid: .46, smile: -.7 }, sleepy: { open: .9, half: .6 },
  firm: { half: .26, lid: -.42 }, sly: { open: .95, half: .42, lid: -.2 }, moon: { open: 1.3, ps: 1.16, glint: 1, gape: .34 }, joy: { joy: 1, smile: 1, gape: .8 }, shut: { shut: 1 }, wince: { wince: 1, smile: -.5, gape: .7 }, squint: { squint: 1 }, kohl: { kohl: 1 }, none: { a: 0 },
};
const full = m => ({ ...D0, ...(typeof m === 'string' ? MOOD[m] : m) });
const LINES = ['joy', 'shut', 'wince', 'squint', 'kohl', 'glint'];
const blend = (a, b, w) => { const A = full(a), B = full(b), o = {}; for (const k in D0) o[k] = lerp(A[k], B[k], w); for (const k of LINES) o[k] = (w < .5 ? A : B)[k]; return o; };
// blinks come at uneven intervals, now and then in pairs
const blink = (t, seed = 0) => { const n = 2.7, k = Math.floor(t / n), a = k * n + .3 + 1.9 * hash(k, seed + 31), one = d => (d < 0 || d > .2 ? 0 : d < .07 ? d / .07 : 1 - (d - .07) / .13); return Math.max(one(t - a), hash(k, seed + 32) < .28 ? one(t - a - .26) : 0); };

function eye(c, x, y, hw, hh, m, lx, ly, bl, near, white) {
  if (hw < .035) return; const d = near ? 1 : -1, arc = s => c.stroke(P.line([[x - hw * 1.02, y + hh * .16], [x - hw * .5, y + hh * (.16 + .46 * s)], [x + hw * .5, y + hh * (.16 + .46 * s)], [x + hw * 1.02, y + hh * .16]])); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = white; c.lineWidth = .07;
  if (m.wince) return void c.stroke(P.line([[x - hw * d, y - hh * .55], [x + hw * .8 * d, y], [x - hw * d, y + hh * .55]], 1)); if (m.joy) return void arc(-1); if (m.shut || bl > .8 || (m.squint && near)) return void arc(1); if (m.squint) return;
  if (m.kohl) { c.fillStyle = white; c.fill(P.shape([[x - .24, y + .03, 1], [x - .06, y - .14], [x + .13, y - .09], [x + .21, y + .04, 1], [x + .06, y + .12], [x - .1, y + .11]])); c.lineWidth = .045; c.stroke(P.line([[x - .22, y + .03], [x - .38, y + .05], [x - .54, y + .01]])); c.stroke(P.line([[x - .02, y + .14], [x - .05, y + .27], [x - .16, y + .35], [x - .24, y + .29]])); c.stroke(P.line([[x - .3, y - .2], [x - .02, y - .29], [x + .24, y - .2]])); c.fillStyle = BLACK; c.fill(G.ell(x + .0 + lx * .06, y - .01 + ly * .03, .088, .1)); return; }
  const o = m.open, q = clamp(o - 1, 0, .5) * 2, H = hh * lerp(1, 1.16, q) * Math.min(1, .35 + .65 * o), W = hw * lerp(1, 1.12, q), b = G.ell(x, y, W, H), hf = Math.max(m.half, bl);
  c.save(); if (hf > .01 || m.lid) { const y0 = y - H + 2 * H * hf, z = H * .9 * m.lid * d; c.clip(G.poly([[x - W * 1.5, y0 + z], [x + W * 1.5, y0 - z], [x + W * 1.5, y + H * 1.5], [x - W * 1.5, y + H * 1.5]])); }
  c.fillStyle = white; c.fill(b); c.save(); c.clip(b); const pr = Math.min(hw * .98, hh * .64) * m.ps, px = x + lx * (W - pr * .55), py = y + ly * (H - pr * .75);
  if (m.ps > 0) { c.fillStyle = BLACK; c.fill(G.ell(px, py, pr * .94, pr * 1.12)); if (m.glint) { c.save(); c.translate(px + pr * .06, py - pr * .08); c.rotate(-.1); c.fillStyle = '#ffd21f'; const r = pr * .7; c.fill(P.minus(G.ell(0, 0, r, r * 1.12), G.ell(-r * .42, -r * .46, r * .92, r * 1.02))); c.restore(); } else { c.fillStyle = white; c.fill(G.ell(px + pr * .3, py - pr * .42, pr * .27, pr * .3)); } }
  c.restore(); c.restore();
}
/** Goes into the space of a solved figure, exactly as the figure itself is drawn. */
function mount(c, p, { x = 0, y = 0, k = 1, flip = 1 } = {}) { const q = p.squash == null ? 1 : p.squash; c.translate(x, y + (p.dy || 0)); c.scale(k * flip * (q > 1 ? 1 / Math.sqrt(q) : 1 + (1 - q) * .6), k * q); if (p.spin) { const m = p.spinAt || p.hip; c.translate(m[0], m[1]); c.rotate(p.spin); c.translate(-m[0], -m[1]); } }
/** p: solved pose. at: where the figure stands. o: { mood, look: [x, y], blink, mouth, ape, dog, dot, a, white } */
function eyes(c, p, at, o) {
  const hd = p.head, m = full(o.mood), A = (o.a == null ? 1 : o.a) * m.a; if (A < .02) return; const flip = (hd.yaw || 0) < 0 ? -1 : 1, yw = Math.min(90, Math.abs(hd.yaw || 0)), sn = Math.sin(yw * DEG), cs = Math.cos(yw * DEG), sl = (hd.pitch || 0) / 90 * cs, rot = (o.ape ? (hd.roll || 0) : (hd.roll || 0) + (hd.pitch || 0) * sn * .8) * DEG, white = o.white || WHITE, bl = o.blink || 0;
  c.save(); c.globalAlpha *= A; mount(c, p, at); c.translate(hd.c[0], hd.c[1]); c.scale(flip * hd.R, hd.R); c.rotate(rot);
  let lx = .4, ly = 0; if (o.look) { const T = c.getTransform(), D = CAM.dev(o.look), X = D[0] - T.e, Y = D[1] - T.f, d = T.a * T.d - T.b * T.c, u = (X * T.d - Y * T.c) / d, v = (Y * T.a - X * T.b) / d, l = Math.hypot(u, v) || 1, z = clamp(l / 2.4); lx = u / l * z; ly = v / l * z; }
  if (o.dog) { const h = headSpace({ ...hd, roll: 0, yaw: yw }), n = o.dog; for (const s of [-1, 1]) { const q = h.on(.12, s * .37, 1), vis = clamp((q[2] + .02) / .6); if (vis > .02) eye(c, (q[0] - h.cx) / h.R, (q[1] - h.cy) / h.R, .2 * n * Math.sqrt(vis), .225 * n, m, lx, ly, bl, s > 0, white); } }
  else if (o.dot) { const r = o.dot; for (const [x, n] of o.one ? [[.34, 1]] : [[.62, 0], [.02, 1]]) eye(c, x, -.06, r * .86, r, m, lx, ly, bl, !!n, white); }
  else if (o.ape) { const pt = (hd.pitch || 0) * DEG, cp = Math.cos(pt), sp = Math.sin(pt), Q = (f, u, s) => { const f2 = f * cp + u * sp, u2 = u * cp - f * sp; return [f2 * sn - s * cs, -u2, f2 * cs + s * sn]; }; for (const s of [-1, 1]) { const q = Q(.84, .1, s * .36), vis = clamp((q[2] + .02) / .7); if (vis > .02) eye(c, q[0], q[1], .235 * Math.sqrt(vis), .25, m, lx, ly, bl, s > 0, white); } }
  else { const y = .15 + sl * .34; if (!m.kohl) eye(c, T3([.335, .455, .6], yw), y, yw > 78 ? 0 : T3([.19, .125, .0], yw), .215, m, lx, ly, bl, false, white); eye(c, m.kohl ? .3 : T3([-.335, .05, .4], yw), y, T3([.19, .178, .115], yw), .215, m, lx, ly, bl, true, white); }
  if (o.mouth && (m.gape > .05 || Math.abs(m.smile) > .05)) mouth(c, o.ape ? [.8 * sn, .47, .3] : [T3([0, .335, .53], yw), .6 + sl * .3, T3([.2, .165, .1], yw)], m, white);
  c.restore();
}
// only when it matters: a gasp, a grin, a wobble
function mouth(c, [x, y, w], m, white) { const g = m.gape, s = m.smile; c.lineCap = c.lineJoin = 'round'; if (g > .05) { const h = .24 * g, W = w * (s > 0 ? 1 : .62 + .1 * g); c.fillStyle = '#a8323a'; c.fill(s > .3 ? P.shape([[x - W, y - .05, 1], [x, y - .01], [x + W, y - .05, 1], [x + W * .6, y + h * .8], [x, y + h], [x - W * .6, y + h * .8]]) : G.ell(x, y + .02, W * .7, Math.max(.04, h * .62))); if (s > .3) { c.fillStyle = white; c.fill(P.shape([[x - W * .86, y - .035, 1], [x, y], [x + W * .86, y - .035, 1], [x + W * .7, y + .035], [x, y + .06], [x - W * .7, y + .035]])); } } else { c.strokeStyle = white; c.lineWidth = .05; c.stroke(P.line([[x - w * .7, y - s * .06], [x, y + s * .05], [x + w * .7, y - s * .06]])); } }
/** Two lit squares on a screen for a face. */
function led(c, p, at, { mood = 'calm', t = 0, a = 1, col = '#8ff4ff' } = {}) { const hd = p.head; c.save(); c.globalAlpha *= a; mount(c, p, at); c.translate(hd.c[0], hd.c[1]); c.rotate((hd.pitch || 0) * .8 * DEG); c.scale(hd.R, hd.R); c.lineCap = c.lineJoin = 'round'; c.fillStyle = c.strokeStyle = col; c.lineWidth = .13; c.shadowColor = col; c.shadowBlur = 12 * G.S; const b = blink(t, 7); for (const x of [.08, .7]) { if (mood === 'joy') c.stroke(P.line([[x - .16, .02], [x, -.2], [x + .16, .02]], 1)); else if (mood === 'flat') c.stroke(P.line([[x - .16, -.08], [x + .16, -.08]], 1)); else { c.beginPath(); c.roundRect(x - .13, -.32 + .22 * b, .26, .46 * (1 - .9 * b), .08); c.fill(); } } c.restore(); }
/** A head with nothing but a place and a size, for things that never had a skeleton. */
const face = (x, y, R, yaw = 40) => ({ head: { c: [x, y], R, yaw, pitch: 0, roll: 0 }, dy: 0, squash: 1, hip: [0, 0] });
module.exports = { eyes, face, led, mount, blend, blink, full, MOOD, WHITE };

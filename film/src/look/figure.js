'use strict';
// The walker, dressed. Skeleton comes from core/rig; this file turns joints into cloth, skin and hands.
// All colours are plain hex; every surface goes through S.part so one drawing serves every kind of light.
const U = require('../core/util'), G = require('../core/gfx'), P = require('./pen'), F = require('./face');
const { DEG, clamp, lerp, smooth, mix, rgba, darken, lighten, noise1, hash } = U, { rib, shape, line, union, inter } = P, { ell } = G;
const YOUTH = { thigh: 121, shin: 118, foot: 47, fh: 14, torso: 118, neck: 15, up: 76, fore: 71, hand: 25, R: 46, muz: 0, brow: 0, ear: 1, eye: 1, wThigh: 22, wKnee: 13.5, wCalf: 13.5, wAnk: 7.4, wHip: 24, wBelly: 22, wChest: 28.5, wNeck: 9.4, wSh: 12.6, wElb: 8.4, wFore: 8.8, wWr: 6, tail: 0, crouch: .977, turn: 7, shw: 7 };
const FAR = (S, col) => mix(darken(col, .16), S.L.far || '#4a4a7a', .14);
const norm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
// centre line of a bent limb, with a soft joint
function bent(a, b, c, r = .3, n = 7) { const o = [], m1 = [lerp(b[0], a[0], r), lerp(b[1], a[1], r)], m2 = [lerp(b[0], c[0], r), lerp(b[1], c[1], r)]; for (let i = 0; i < n; i++) o.push([lerp(a[0], m1[0], i / n), lerp(a[1], m1[1], i / n)]); for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * m1[0] + 2 * u * t * b[0] + t * t * m2[0], u * u * m1[1] + 2 * u * t * b[1] + t * t * m2[1]]); } for (let i = 1; i <= n; i++) o.push([lerp(m2[0], c[0], i / n), lerp(m2[1], c[1], i / n)]); return o; }
// tube of cloth or skin around a centre line. w: [[t, left, right], ...]; left is the side the joint opens to
function sleeve(cl, w, { from = 0, to = 1, cap0 = true, cap1 = false, bow = 0 } = {}) {
  const n = cl.length, len = [0]; for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(cl[i][0] - cl[i - 1][0], cl[i][1] - cl[i - 1][1])); const T = len[n - 1], at = t => { const d = clamp(t) * T; let i = 0; while (i < n - 2 && len[i + 1] < d) i++; const f = (d - len[i]) / (len[i + 1] - len[i] || 1); return [lerp(cl[i][0], cl[i + 1][0], f), lerp(cl[i][1], cl[i + 1][1], f)]; };
  const wa = (t, k) => { let i = 0; while (i < w.length - 2 && w[i + 1][0] < t) i++; const f = clamp((t - w[i][0]) / (w[i + 1][0] - w[i][0] || 1)), s = f * f * (3 - 2 * f); return lerp(w[i][k], w[i + 1][k], s); }, L = [], R = [], M = 26; for (let i = 0; i <= M; i++) { const t = lerp(from, to, i / M), q = at(t), a = at(Math.max(0, t - .03)), b = at(Math.min(1, t + .03)), [dx, dy] = norm(a, b); L.push([q[0] + dy * wa(t, 1), q[1] - dx * wa(t, 1)]); R.push([q[0] - dy * wa(t, 2), q[1] + dx * wa(t, 2)]); }
  const arc = (p, q, k) => { const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1], o = []; for (let i = 1; i < 8; i++) { const a = Math.PI * i / 8; o.push([mx - Math.cos(a) * dx / 2 + Math.sin(a) * dy / 2 * k, my - Math.cos(a) * dy / 2 - Math.sin(a) * dx / 2 * k]); } return o; };
  const path = G.poly([...L, ...(cap1 ? arc(L[M], R[M], 1) : bow ? arc(L[M], R[M], bow) : []), ...R.slice().reverse(), ...(cap0 ? arc(R[0], L[0], 1) : [])]); path.simplify();
  return { path, at, w: wa, L, R, p: (t, u) => { const q = at(t), [dx, dy] = norm(at(Math.max(0, t - .03)), at(Math.min(1, t + .03))), k = u < 0 ? wa(t, 1) * -u : -wa(t, 2) * u; return [q[0] + dy * k, q[1] - dx * k]; } }; // p(t,u): u -1..1 across
}
// a fold: a valley that starts at the edge of the cloth and dies away inside it, with a lit lip beside it
const VAL = z => Math.pow(1 - z, .75) * (z < .08 ? .4 + z * 7.5 : 1);
const fold = (c, col, pts, w = 3.4, a = .34) => { const dk = mix(darken(col, .5), '#33204a', .3), n = pts.length, dx = pts[n - 1][0] - pts[0][0], dy = pts[n - 1][1] - pts[0][1], l = Math.hypot(dx, dy) || 1, ox = -dy / l, oy = dx / l, s = oy < 0 ? 1 : -1; c.fillStyle = rgba(dk, a * .4); c.fill(rib(pts.map(q => [q[0] - ox * w * .5 * s, q[1] - oy * w * .5 * s]), w * 1.5, VAL)); c.fillStyle = rgba(dk, a * .85); c.fill(rib(pts, w * .55, VAL)); c.fillStyle = rgba(lighten(col, .5), a * .42); c.fill(rib(pts.map(q => [q[0] + ox * w * .95 * s, q[1] + oy * w * .95 * s]), w * .5, VAL)); };

// ---------- hands ----------
// base (x, y) on the palm, then two bends per finger, in units of hand length; +y is the little-finger side
const HANDS = {
  relax: { f: [[.42, -.17, 12, 26], [.45, -.05, 18, 32], [.43, .07, 24, 36], [.38, .17, 30, 40]], t: [.1, -.2, -12, 26] },
  open: { f: [[.44, -.18, -14, 2], [.48, -.06, -4, 2], [.46, .07, 6, 4], [.4, .18, 17, 6]], t: [.1, -.2, -52, 10] },
  flat: { f: [[.44, -.16, 0, 0], [.48, -.05, 0, 0], [.46, .06, 1, 0], [.41, .16, 3, 0]], t: [.12, -.2, -20, 16] },
  point: { f: [[.44, -.17, -3, 0], [.42, -.05, 78, 92], [.4, .06, 82, 92], [.36, .16, 84, 92]], t: [.12, -.2, 14, 44] },
  fist: { f: [[.42, -.16, 72, 96], [.44, -.05, 76, 96], [.42, .06, 78, 96], [.38, .16, 80, 96]], t: [.14, -.2, 24, 62] },
  grip: { f: [[.42, -.16, 52, 82], [.44, -.05, 56, 84], [.42, .06, 60, 84], [.38, .16, 64, 84]], t: [.12, -.2, -8, 48] },
};
HANDS.knuckle = HANDS.fist;
function hand(c, S, a, len, col, o = {}) { // a: arm {ha, ang, pose, spread}
  const h = HANDS[a.pose] || HANDS.relax, sg = o.sg || 1; c.save(); c.translate(a.ha[0], a.ha[1]); c.rotate(a.ang); c.scale(len, len * sg); const pp = [shape([[-.1, -.17], [.12, -.23], [.42, -.23], [.52, -.02], [.44, .22], [.14, .23], [-.1, .16]])], ls = [];
  const fing = ([x, y, b1, b2], l1, l2, w) => { const s = b2 > 60 ? .75 : 1, p1 = [x, y], p2 = [x + Math.cos(b1 * DEG) * l1 * s, y + Math.sin(b1 * DEG) * l1 * s], p3 = [p2[0] + Math.cos((b1 + b2) * DEG) * l2 * s, p2[1] + Math.sin((b1 + b2) * DEG) * l2 * s]; return rib([[x - .1, y], p1, p2, p3], w, z => (z > .86 ? Math.sqrt(clamp(1 - ((z - .86) / .14) ** 2)) : 1 - z * .16)); };
  h.f.forEach((f, i) => { const g = fing(f, [.24, .27, .25, .19][i], [.2, .22, .2, .15][i], [.072, .075, .072, .062][i]); pp.push(g); ls.push(g); }); const th = fing(h.t, .24, .18, .08); const all = union(...pp); S.part(c, all, col, { k: len, lk: 1 / len, soft: .2, rimW: .05, shadeC: '#c9736a', shade: .4 });
  c.lineWidth = .032; c.strokeStyle = rgba('#8a4a3e', .5); c.save(); c.clip(all); for (const g of ls) c.stroke(g); c.restore(); S.part(c, th, col, { k: len, lk: .8 / len, soft: .1, rimW: .04, shadeC: '#c9736a', shade: .4 }); c.restore();
}

// ---------- shoes, drawn round the ankle ----------
function shoe(c, S, l, w, far) { // l: leg {an, a}
  const col = far ? FAR(S, w.col) : w.col, sole = far ? FAR(S, w.sole || '#f2ead8') : w.sole || '#f2ead8', k = w.k || 1; c.save(); c.translate(l.an[0], l.an[1]); c.rotate(l.a * DEG); c.scale(k, k); const bend = l.a > 6 ? smooth(6, 58, l.a) : 0; const b = (x, y) => { if (!bend || x < 17) return [x, y]; const a = -bend * 42 * DEG, dx = x - 17, dy = y - 12; return [17 + dx * Math.cos(a) - dy * Math.sin(a), 12 + dx * Math.sin(a) + dy * Math.cos(a)]; };
  if (w.type === 'bare') { S.part(c, shape([b(-9, -10), b(8, -10), b(18, -2), b(30, 4), b(35, 9), b(33, 14), b(16, 14), b(4, 12), b(-8, 14), b(-14, 9), b(-13, -2)]), col, { soft: 7, shadeC: '#c9736a' }); c.strokeStyle = rgba('#8a4a3e', .6); c.lineWidth = 1.1; c.stroke(line([b(29, 6), b(31, 10)])); }
  else { const hi = w.high || 0, up = shape([b(-12, -9 - hi), b(10, -9 - hi), b(12, -4), b(20, 0), b(31, 4), b(36, 9), b(36, 13), b(17, 13), b(-14, 13), b(-15.5, 4)]); S.part(c, up, col, { soft: 8 }); S.part(c, shape([[...b(-15.5, 9), 1], b(0, 10.2), b(17, 10.4), [...b(36.5, 8.6), 1], b(37.4, 13), b(34, 15.6), b(17, 15), b(-12, 15.6), b(-16, 13)]), sole, { soft: 3, shade: .3 }); if (w.toe) S.part(c, shape([b(26, 3), b(33, 5.6), b(36.4, 9.4), b(29, 10.4), b(24.5, 9.6)]), far ? FAR(S, w.toe) : w.toe, { soft: 2, shade: .2, lw: .8 }); if (w.lace !== 0) { c.strokeStyle = far ? FAR(S, w.lace || '#ffffff') : w.lace || '#fff'; c.lineWidth = 1.7; for (let i = 0; i < 3; i++) c.stroke(line([b(9.5 + i * 4.6, -4 + i * 2.5), b(14.6 + i * 4.6, -5 + i * 3)])); } }
  c.restore();
}

// ---------- garments ----------
const LEG = { slim: [[0, 21, 22], [.25, 18.5, 20], [.5, 13, 14.5], [.72, 12.6, 12.6], [1, 11, 12]], straight: [[0, 22, 23], [.25, 20, 21.5], [.5, 16, 17], [.75, 15.5, 15.5], [1, 15.5, 16.5]], wide: [[0, 24, 25], [.3, 24, 25], [.55, 22, 23], [1, 23, 25]], bare: [[0, 20, 21], [.28, 17, 18], [.5, 11.5, 12.5], [.68, 12.8, 9.6], [.9, 7, 7], [1, 7, 7]] };
function leg(c, S, p, side, w, skin) {
  const l = p.legs[side], far = side === 'L', cl = bent(l.hip, l.kn, [l.an[0], l.an[1] + 3], .26), sc = w.skinK || 1; const sk = far ? FAR(S, skin) : skin;
  if (w.bare || (w.len != null && w.len < 1)) S.part(c, sleeve(cl, LEG.bare, { cap1: true }).path, sk, { soft: 12, shadeC: '#c9736a' }); if (w.under) w.under(c, S, l, far);
  if (w.shoes) shoe(c, S, l, w.shoes, far); if (w.bare) return null; const col = far ? FAR(S, w.col) : w.col, W = (typeof w.cut === 'string' ? LEG[w.cut] : w.cut) || LEG.straight, to = w.len || 1, t = sleeve(cl, W, { to, bow: .16 });
  const kb = clamp(1 - Math.hypot(l.hip[0] - l.an[0], l.hip[1] - l.an[1]) / (p.B.thigh + p.B.shin), 0, .3) / .3; S.part(c, t.path, col, { soft: w.soft || 14 }); c.save(); c.clip(t.path); // folds gather behind the knee and break over the shoe
  if (w.deco) w.deco(c, S, t, far); const f = w.folds == null ? 1 : w.folds; if (f) { const A = .16 + .3 * kb; fold(c, col, [t.p(.42, -1), t.p(.475, -.2), t.p(.49, .55)], 3.2 * f, A); fold(c, col, [t.p(.53, -1), t.p(.52, -.3), t.p(.5, .4)], 3.6 * f, A * 1.1); fold(c, col, [t.p(.62, -1), t.p(.575, -.2), t.p(.55, .3)], 2.6 * f, A * .8); if (to === 1) { fold(c, col, [t.p(.955, 1), t.p(.93, .1), t.p(.9, -.7)], 2.8 * f, .26); fold(c, col, [t.p(.9, 1), t.p(.88, .3), t.p(.855, -.2)], 2.2 * f, .2); } fold(c, col, [t.p(.03, .9), t.p(.1, .3), t.p(.17, -.3)], 2.8 * f, .2); } c.restore();
  if (w.cuff) { const q = sleeve(cl, W.map(([a, b, d]) => [a, b + 1.6, d + 1.6]), { from: to - (w.cuffH || .05), to, cap0: false, bow: .16 }); S.part(c, q.path, far ? FAR(S, w.cuff) : w.cuff, { soft: 4 }); } return t;
}
// torso frame: v 0 at the hips .. 1 at the base of the neck, u -1 back .. +1 front
function torsoFrame(p, W) {
  const s = p.spine, n = 16, cl = G.spline([s[0], s[1], s[2], s[3]], false, n), m = cl.length - 1, wa = (v, k) => { let i = 0; while (i < W.length - 2 && W[i + 1][0] < v) i++; const f = clamp((v - W[i][0]) / (W[i + 1][0] - W[i][0])), e = f * f * (3 - 2 * f); return lerp(W[i][k], W[i + 1][k], e); };
  const at = v => { const q = clamp(v) * m, i = Math.min(m - 1, Math.floor(q)), f = q - i, b = v < 0 ? v : v > 1 ? v - 1 : 0, [dx, dy] = norm(cl[Math.max(0, i - 1)], cl[Math.min(m, i + 2)]); return { p: [lerp(cl[i][0], cl[i + 1][0], f) + dx * b * p.B.torso, lerp(cl[i][1], cl[i + 1][1], f) + dy * b * p.B.torso], d: [dx, dy] }; };
  return { at, w: wa, p: (v, u) => { const q = at(v), k = u < 0 ? u * wa(clamp(v), 1) : u * wa(clamp(v), 2); return [q.p[0] - q.d[1] * k, q.p[1] + q.d[0] * k]; } };
}
const TORSO = { slim: [[0, 23, 22], [.32, 20, 20.5], [.68, 26, 27.5], [.88, 24, 22], [1, 13, 11]], loose: [[0, 27, 27], [.3, 25.5, 26], [.68, 29, 31], [.88, 25, 24], [1, 14, 12]] };
function torso(c, S, p, w) {
  const f = torsoFrame(p, TORSO[w.fit] || w.fit || TORSO.slim), v0 = w.v0 == null ? -.06 : w.v0, N = 9, B = [], R = []; for (let i = 0; i <= N; i++) { const v = lerp(v0, .97, i / N); B.push(f.p(v, -1)); R.push(f.p(v, 1)); } const hem = [f.p(v0 - .035, .55), f.p(v0 - .05, 0), f.p(v0 - .035, -.55)], path = shape([...B, f.p(1.02, -.5), f.p(1.03, 0), f.p(1.02, .5), ...R.reverse(), ...hem], 6);
  S.part(c, path, w.col, { soft: w.soft || 17 }); c.save(); c.clip(path); if (w.deco) w.deco(c, S, f, p); if (w.folds !== 0) { const k = w.folds || 1; fold(c, w.col, [f.p(.1, 1), f.p(.15, .2), f.p(.26, -.5)], 3.2 * k, .2); fold(c, w.col, [f.p(.02, -.9), f.p(.09, -.3), f.p(.13, .25)], 3 * k, .22); fold(c, w.col, [f.p(.3, .95), f.p(.36, .4), f.p(.47, -.05)], 2.6 * k, .15); fold(c, w.col, [f.p(.74, .9), f.p(.66, .55), f.p(.62, .1)], 2.6 * k, .13); } c.restore(); return f;
}
const ARM = { slim: [[0, 13.5, 14], [.3, 12.5, 12.5], [.52, 10.4, 11], [.78, 9.8, 9.8], [1, 8, 8]], loose: [[0, 15, 16], [.3, 15, 15.5], [.52, 13.4, 14], [.8, 13, 13], [1, 10.5, 10.5]], wide: [[0, 16, 17], [.4, 20, 20], [.7, 26, 26], [1, 34, 34]], bare: [[0, 11.6, 12], [.3, 9.6, 10], [.5, 8, 8.4], [.66, 8.6, 8.2], [1, 5.6, 5.8]] };
function arm(c, S, p, side, w, skin) {
  const a = p.arms[side], far = side === 'L', cl = bent(a.sh, a.el, a.ha, .24), sk = far ? FAR(S, skin) : skin, bare = w.len != null && w.len < 1, H = () => hand(c, S, a, p.B.hand * 1.24, w.glove ? (far ? FAR(S, w.glove) : w.glove) : sk, { sg: w.sg || 1 });
  if (bare || w.bare) S.part(c, sleeve(cl, ARM.bare, { cap1: false }).path, sk, { soft: 9, shadeC: '#c9736a' }); H(); if (w.bare) return null; const col = far ? FAR(S, w.col) : w.col, W = (typeof w.cut === 'string' ? ARM[w.cut] : w.cut) || ARM.slim, to = w.len || 1, t = sleeve(cl, W, { to, bow: .22 }); S.part(c, t.path, col, { soft: w.soft || 10 }); c.save(); c.clip(t.path); if (w.deco) w.deco(c, S, t, far);
  if (to > .6) { const v1 = norm(a.sh, a.el), v2 = norm(a.el, a.ha), kb = clamp(1 - (v1[0] * v2[0] + v1[1] * v2[1]), 0, 1), A = .14 + .34 * kb; fold(c, col, [t.p(.44, 1), t.p(.49, .2), t.p(.5, -.5)], 2.6, A); fold(c, col, [t.p(.56, 1), t.p(.535, .2), t.p(.515, -.4)], 2.8, A); fold(c, col, [t.p(.64, 1), t.p(.6, .3), t.p(.58, -.1)], 2, A * .7); } fold(c, col, [t.p(.05, .9), t.p(.12, .3), t.p(.2, -.2)], 2.4, .2); c.restore();
  if (w.cuff) { const q = sleeve(cl, W.map(([m, b, d]) => [m, b + 1.4, d + 1.4]), { from: to - (w.cuffH || .07), to, cap0: false, bow: .22 }); S.part(c, q.path, far ? FAR(S, w.cuff) : w.cuff, { soft: 4 }); } return t;
}

/** wear: { top:{col,fit,deco,…}, sleeve:{…}, legs:{…}, shoes, look:{…}, back(c,S,p), over(c,S,p,frame), neck(c,S,p), front(c,S,p) } */
function figure(c, S, p, e, wear, { x = 0, y = 0, k = 1, flip = 1, zoom = 1 } = {}) {
  const lk = { ...F.LOOK, ...(wear.look || {}) }, skin = lk.skin, kk = S.L.k; S.L.k = kk * k * zoom; c.save(); c.translate(x, y + p.dy); const q = p.squash; c.scale(k * flip * (q > 1 ? 1 / Math.sqrt(q) : 1 + (1 - q) * .6), k * q); if (p.spin) { const m = p.spinAt || p.hip; c.translate(m[0], m[1]); c.rotate(p.spin); c.translate(-m[0], -m[1]); } c.lineJoin = c.lineCap = 'round';
  const L = { ...wear.legs, shoes: wear.shoes }, SL = { ...(wear.sleeve || {}), col: (wear.sleeve && wear.sleeve.col) || (wear.top && wear.top.col) || skin }; if (!wear.top) SL.bare = true; const top = wear.top || { col: skin };
  if (wear.back) wear.back(c, S, p); arm(c, S, p, 'L', SL, skin); if (wear.mid) wear.mid(c, S, p); leg(c, S, p, 'L', L, skin);
  if (!L.bare) { const f0 = torsoFrame(p, TORSO.slim); S.part(c, shape([f0.p(-.13, -.6), f0.p(-.02, -1.06), f0.p(.12, -1), f0.p(.12, 1), f0.p(-.02, 1.04), f0.p(-.12, .7), f0.p(-.19, 0)]), L.col, { soft: 12, lw: 0 }); } leg(c, S, p, 'R', L, skin);
  { const n = p.neckTop, s3 = p.spine[3], h = p.head.c; S.part(c, rib([[s3[0] - 3, s3[1] + 12], [lerp(s3[0], n[0], .5) - 2, lerp(s3[1], n[1], .5)], [n[0] - 1, n[1] - 8], [h[0] - 5, h[1]]], 10.4, () => 1), skin, { soft: 8, shadeC: lk.shade, fill: mix(skin, lk.shade, .3) }); }
  const f = torso(c, S, p, top); if (wear.belt) wear.belt(c, S, p, f); if (wear.over) wear.over(c, S, p, f); if (wear.neck) wear.neck(c, S, p, f);
  const hd = p.head, H = () => F.head(c, S, { x: hd.c[0], y: hd.c[1], R: hd.R, yaw: hd.yaw, pitch: hd.pitch, roll: hd.roll, e, look: lk, t: p.t, sway: (hd.sway || 0) - p.bobv * .05, hat: wear.hat }); if (wear.armOverHead) { H(); arm(c, S, p, 'R', SL, skin); } else { arm(c, S, p, 'R', SL, skin); H(); } if (wear.front) wear.front(c, S, p, f); c.restore(); S.L.k = kk;
}
module.exports = { YOUTH, figure, fold, sleeve, bent, torsoFrame, shoe, hand, leg, arm, torso, FAR, HANDS, LEG, ARM, TORSO };

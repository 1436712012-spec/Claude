'use strict';
// The dog: joined 30,000 years ago for one bone, never left. Trots two steps to the man's one.
const { TAU, DEG, clamp, lerp, smooth, mix, darken } = require('./util');
const { ik, rot, add } = require('./rig');
const { mass, fur, headSpace, getEx, look, eye } = require('./actor');
const G = require('./gfx'); const { poly, limb, tube, spline, ell, stroke, blob } = G;

const DOG = { R: 33, len: 92, leg: 62, wC: 27, wH: 22, neck: 26, ear: 1, curl: 1, muz: 1 };
const WOLF = { R: 34, len: 112, leg: 80, wC: 32, wH: 24, neck: 34, ear: 1.05, curl: 0, muz: 1.35 };
const COAT = { fur: '#c9813f', furD: '#9c5b2a', cream: '#f4dfbf', skin: '#f4dfbf', nose: '#2a1712', furry: true };

function solveDog(t, D, M, A = {}) {
  const phi = M.phi(t), root = M.x(t), run = A.run || 0, bob = 3.2 * Math.cos(TAU * phi) + run * 9 * Math.sin(Math.PI * phi), by = -(D.leg + D.wC * .55) + bob - (A.jump || 0), pit = (A.pitch || 0) * DEG + run * .12 * Math.cos(Math.PI * phi);
  const hipP = [-D.len / 2, by + 3 + Math.sin(-pit) * D.len / 2 * -1], cheP = [D.len / 2, by - 3 - Math.sin(pit) * D.len / 2 * 1 + (A.sit || 0) * -6];
  const legs = [], sg = run ? .9 : 1.12, L = D.leg * .54;
  for (const [i, f, front, near] of [[0, 1, 1, 0], [1, 0, 0, 0], [2, 0, 1, 1], [3, 1, 0, 1]]) { // diagonal trot
    const F = run ? (front ? f * .35 : 1 + f * .35) : f, k = Math.floor((phi - F) / 2) * 2 + F, u = phi - k, at = front ? cheP : hipP, off = at[0] + (front ? -4 : 2); const px = q => M.x(M.tOf(q + sg / 2)) - root + off;
    let x, y = 0; if (u < sg) x = px(k); else { const s = (u - sg) / (2 - sg), e = s * s * (3 - 2 * s); x = lerp(px(k), px(k + 2), e); y = -Math.sin(Math.PI * s) * (13 + run * 14); }
    if (A.jump) { x = lerp(x, at[0] + (front ? 34 : -34), clamp(A.jump / 26)); y -= A.jump * .92; }
    if (A.legs && A.legs[i]) { x = at[0] + A.legs[i][0]; y = at[1] + A.legs[i][1]; }
    const top = [at[0] + (front ? -4 : 3), at[1] + D.wC * .15], r = ik(top, [x, y - 5], L, L, front ? -1 : 1); legs.push({ top, j: r.j, e: r.e, front, near });
  }
  const H = { yaw: 52, pitch: 0, roll: 0, dx: 0, dy: 0, ...(A.head || {}) };
  const nb = [cheP[0] + 6, cheP[1] - D.wC * .35], hc = [nb[0] + D.neck * .62 + H.dx, nb[1] - D.neck * .95 + 1.6 * Math.sin(TAU * phi - .7) + H.dy];
  return { t, phi, D, hipP, cheP, legs, nb, head: { c: hc, R: D.R, ...H }, wag: A.wag == null ? 1 : A.wag, spin: A.spin || 0, tailUp: A.tailUp, squash: A.squash || 1 };
}

function drawDogHead(ctx, st, H, e, D, t, wear) {
  const h = headSpace(H), { P, on, wide, R } = h, near = h.sn >= 0 ? 1 : -1, c = st;
  if (wear.headBack) wear.headBack(ctx, h, st);
  const earP = s => { const fold = e.ear || 0, b0 = on(.55, s * .78, 1), b1 = on(.86, s * .22, 1), tp = P(-.12 - fold * .55, 1.42 - fold * .5, s * (.72 + fold * .3)); return { p: poly(spline([[b0[0], b0[1]], [lerp(b0[0], tp[0], .55) - .06 * R * s, lerp(b0[1], tp[1], .5)], [tp[0], tp[1]], [lerp(b1[0], tp[0], .55), lerp(b1[1], tp[1], .5)], [b1[0], b1[1]]], true, 4, .28)), b0, b1, tp }; };
  const ears = (s, inner) => { const E = earP(s); mass(ctx, st, [[E.p, c.fur]]); if (inner) { ctx.fillStyle = c.earIn || mix(c.furD, '#e9a08c', .35); const m = [(E.b0[0] + E.b1[0]) / 2, (E.b0[1] + E.b1[1]) / 2]; ctx.fill(poly([[lerp(E.b0[0], m[0], .4), lerp(E.b0[1], m[1], .4)], [lerp(m[0], E.tp[0], .78), lerp(m[1], E.tp[1], .78)], [lerp(E.b1[0], m[0], .4), lerp(E.b1[1], m[1], .4)]])); } };
  if (!wear.noEars) { ears(-near, h.ct > -.2); }
  const m = D.muz, op = clamp(e.op), sk = P(-.02, .02, 0), mz = P(.72 + .16 * m, -.26, 0), jw = P(.6 + .16 * m, -.42 - op * .22, 0);
  const skull = ell(sk[0], sk[1], wide(1.0, 1.02) * R, .93 * R, h.ro), muz = ell(mz[0], mz[1], wide(.42 + .12 * m, .44) * R, .3 * R, h.ro), jaw = ell(jw[0], jw[1], wide(.36 + .1 * m, .34) * R, (.2 + op * .06) * R, h.ro);
  const cheek = P(.12, -.35, near * .78), chk = ell(cheek[0], cheek[1], R * .52, R * .46, h.ro);
  mass(ctx, st, [[skull, c.fur], [chk, c.fur], [jaw, op > .1 ? c.mouthD || '#7a2026' : c.cream], [muz, c.cream]]);
  if (op > .1) { ctx.save(); ctx.clip(jaw); ctx.fillStyle = '#6d1a20'; ctx.fill(jaw); ctx.fillStyle = st.tongue; const q = P(.84 + .14 * m, -.52 - op * .24, 0); ctx.fill(ell(q[0], q[1], R * .2, R * .13)); ctx.restore(); }
  ctx.save(); ctx.clip(G.join(skull, chk)); ctx.fillStyle = c.cream; const cb = P(.35, -.5, near * .55); ctx.fill(ell(cb[0], cb[1], R * .62, R * .42, h.ro)); for (const s of [-.33, .33]) { const q = on(.47, s, 1); if (q[2] > 0) ctx.fill(ell(q[0], q[1], R * .15 * Math.max(.4, q[2]), R * .1)); } ctx.restore();
  ctx.fillStyle = c.cream; ctx.fill(muz); if (op > .1 && e.tgOut) { const q = P(.9 + .12 * m, -.44, .1); const L = R * (.4 + .06 * Math.sin(t * 16)); mass(ctx, st, [[blob([[q[0] - R * .13, q[1]], [q[0] + R * .13, q[1]], [q[0] + R * .15, q[1] + L * .7], [q[0] + R * .02, q[1] + L], [q[0] - R * .13, q[1] + L * .7]], 4), st.tongue]], st.fine * .6); }
  for (const s of [-1, 1]) eye(ctx, { ...st, eyeW: c.eyeW || '#fff8ec', pupilK: 1.45 }, h, e, s, { eye: .92 });
  if (e.ba > .25 || e.ba < -.25) for (const s of [-1, 1]) { const a = on(.46 - e.ba * .1, s * .16, 1.02), b = on(.46 + e.ba * .08, s * .52, 1.02); if (a[2] > 0 && b[2] > -.1) { ctx.strokeStyle = st.ink || c.furD; ctx.lineWidth = st.fine; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } }
  const n = P(1.13 + .24 * m, -.12, 0); ctx.fillStyle = c.nose; ctx.fill(ell(n[0], n[1], R * .15 * (.75 + .25 * Math.abs(h.ct)), R * .115, h.ro)); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill(ell(n[0] - R * .04, n[1] - R * .045, R * .04, R * .025));
  const a = P(1.02 + .22 * m, -.3, 0); ctx.strokeStyle = st.ink || c.furD; ctx.lineWidth = st.fine * .9; ctx.beginPath(); ctx.moveTo(n[0], n[1] + R * .08); ctx.lineTo(a[0], a[1]); for (const s of [-1, 1]) { const z = P(.7 + .1 * m, -.36 + e.sm * .12, s * .36); if (z[2] > -.1) { const k = P(.92 + .16 * m, -.44 - e.sm * .03, s * .2); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(k[0], k[1], z[0], z[1]); } } ctx.stroke();
  if (!wear.noEars) ears(near, true);
  if (wear.head) wear.head(ctx, h, st, e);
  return h;
}

function drawDog(ctx, p, face, st, wear = {}, { x = 0, y = 0, k = 1, flip = 1 } = {}) {
  const D = p.D, c = st, e = getEx(face); if (typeof face === 'object' && face.tgOut != null) e.tgOut = face.tgOut; if (face.ear != null) e.ear = face.ear;
  ctx.save(); ctx.translate(x, y); ctx.scale(k * flip, k * p.squash); if (p.spin) { ctx.translate(0, p.cheP[1]); ctx.rotate(p.spin); ctx.translate(0, -p.cheP[1]); } ctx.lineJoin = ctx.lineCap = 'round';
  if (wear.back) wear.back(ctx, p, st);
  const leg = (l, col, sock) => { const w = l.front ? [D.wC * .42, D.wC * .36, 8.5, 7, 6.2] : [D.wH * .72, D.wH * .6, 9, 7, 6.2], s = poly(limb(l.top, l.j, l.e, w, .3)); const paw = ell(l.e[0] + 4, l.e[1] + 1, 10.5, 6.4); mass(ctx, st, [[paw, sock], [s, col]]); ctx.save(); ctx.clip(s); ctx.fillStyle = sock; ctx.fillRect(l.e[0] - 30, l.e[1] - 15, 60, 30); ctx.restore(); };
  p.legs.filter(l => !l.near).forEach(l => leg(l, darken(c.fur, .24), darken(c.cream, .2)));
  // tail
  const tb = [p.hipP[0] - D.wH * .55, p.hipP[1] - D.wH * .45], wg = Math.sin(p.t * TAU * 3) * .22 * p.wag, T = [tb]; let a = D.curl ? -2.2 + wg : -2.75 + (p.tailUp || 0) + wg; for (let i = 0; i < 9; i++) { a += D.curl ? .42 : .06 - (p.tailUp || 0) * .02; T.push([T[i][0] + Math.cos(a) * (D.curl ? 10.5 : 12), T[i][1] + Math.sin(a) * (D.curl ? 10.5 : 12)]); }
  const tl = stroke(T, D.curl ? 11.5 : 12, { prof: q => .72 + .45 * Math.sin(q * Math.PI) - .35 * q }); mass(ctx, st, [[tl, c.fur]]); ctx.fillStyle = c.cream; if (D.curl) ctx.fill(stroke(T.slice(4), 6, { prof: q => .5 + .5 * Math.sin(q * Math.PI) }));
  const body = spline([p.hipP, [lerp(p.hipP[0], p.cheP[0], .5), lerp(p.hipP[1], p.cheP[1], .5) + 1], p.cheP, [p.nb[0], p.nb[1] - 4], [lerp(p.nb[0], p.head.c[0], .7), lerp(p.nb[1], p.head.c[1], .7)]], false, 6), tw = [[D.wH * 1.02, D.wH * .92], [D.wC * .86, D.wC * .82], [D.wC * .95, D.wC * 1.08], [D.wC * .8, D.wC * .92], [D.wC * .7, D.wC * .7]];
  let tr = tube(body, tw); if (D === WOLF || st.shag) tr = fur(tr, 7, 12, 15, (x, y, nx, ny) => (ny < 0 ? .7 : 1)); const TP = poly(tr); const near = p.legs.filter(l => l.near); near.forEach(l => leg(l, c.fur, c.cream)); mass(ctx, st, [[TP, c.fur]]);
  ctx.save(); ctx.clip(TP); ctx.fillStyle = c.cream; ctx.fill(ell(p.cheP[0] + D.wC * .62, p.cheP[1] + D.wC * .1, D.wC * .7, D.wC * 1.3, -.35)); ctx.fill(ell(0, p.cheP[1] + D.wC * 1.15, D.len * .5, D.wC * .45)); ctx.restore();
  near.forEach(l => { ctx.fillStyle = c.fur; const w = l.front ? D.wC * .36 : D.wH * .62; ctx.fill(ell(l.top[0], l.top[1] + 2, w, w * .95)); });
  if (wear.body) wear.body(ctx, p, st);
  const h = drawDogHead(ctx, st, p.head, e, D, p.t, wear); if (wear.front) wear.front(ctx, p, st, h); ctx.restore(); return h;
}
const dogLook = o => look({ ...COAT, lw: 3.8, fine: 2.1, ...o });
module.exports = { DOG, WOLF, COAT, solveDog, drawDog, drawDogHead, dogLook };

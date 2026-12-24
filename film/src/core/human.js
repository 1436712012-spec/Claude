'use strict';
// The human head. A small set of spheres (cranium, cheeks, jaw, chin) is turned in space and wrapped in a hull, so the
// face keeps a real contour at every angle. Eyes have lids, irises and catchlights; hair is built lock by lock.
const { TAU, DEG, clamp, lerp, smooth, mix, darken, lighten, rgba, noise1 } = require('./util');
const G = require('./gfx');
const { poly, spline, ell, stroke, blob, curve } = G;

// Convex hull of circles [x, y, r]
function hull(cs, n = 34) {
  const p = []; for (const [x, y, r] of cs) for (let i = 0; i < n; i++) { const a = i / n * TAU; p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = q => { const h = []; for (const v of q) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], v) <= 0) h.pop(); h.push(v); } h.pop(); return h; };
  return [...half(p), ...half(p.slice().reverse())];
}
const bez = (a, b, c, d, t) => { const u = 1 - t; return [0, 1].map(i => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]); };

// ---------- the eye ----------
// g: {x, y, ro rotation, hw, hh half sizes, fs foreshortening, out screen direction of the outer corner, R head radius, gaze}
function drawEye(ctx, st, g, e, t = 0) {
  const { hh, out: d, R } = g, w = g.hw * g.fs, inkc = st.lash || st.ink || st.pupil, k = st.lashK == null ? 1 : st.lashK; ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.ro);
  if (e.mode === 'norm') {
    const o = clamp(e.eo, 0, 1.4), o1 = Math.min(1, o), ba = clamp(e.ba, -1.2, 1.2) * o1, low = 1.04 - e.ll * .95, top = lerp(low * .98, -1.2, o1) - Math.max(0, o - 1) * .7;
    const U = [[-d * w, hh * (.14 + ba * .26)], [-d * w * .74, hh * (top + ba * .44)], [d * w * .6, hh * (top * 1.03 - ba * .12)], [d * w * 1.02, hh * (.0 - ba * .16)]], L = [U[3], [d * w * .82, hh * low], [-d * w * .62, hh * low * 1.04], U[0]];
    const sh = new G.Path2D(); sh.moveTo(...U[0]); sh.bezierCurveTo(...U[1], ...U[2], ...U[3]); sh.bezierCurveTo(...L[1], ...L[2], ...L[3]); sh.closePath();
    if (o1 > .1) {
      ctx.fillStyle = st.eyeW; ctx.fill(sh); ctx.save(); ctx.clip(sh);
      const ps = e.ps, big = st.iris ? .72 : .5, ir = hh * big * (ps < .7 ? lerp(.4, 1, ps) : Math.min(1.14, .3 + .7 * ps)) * (st.pupilK || 1), ix = clamp(e.lx * .34 + (g.gaze || 0), -.52, .52) * w, iy = clamp(e.ly, -1, 1) * hh * .3 + hh * .04, sx = Math.max(.62, Math.pow(g.fs, .7));
      if (st.iris) { const gr = ctx.createLinearGradient(0, iy - ir * 1.1, 0, iy + ir * 1.1), c = st.iris; gr.addColorStop(0, darken(c, .62)); gr.addColorStop(.5, c); gr.addColorStop(1, lighten(c, .38)); ctx.fillStyle = gr; const I = ell(ix, iy, ir * sx, ir * 1.08); ctx.fill(I); ctx.strokeStyle = darken(c, .72); ctx.lineWidth = R * .022; ctx.stroke(I); ctx.fillStyle = st.pupil; ctx.fill(ell(ix, iy - ir * .04, ir * .5 * sx, ir * .56)); }
      else { ctx.fillStyle = st.pupil; ctx.fill(ell(ix, iy, ir * sx, ir * 1.06)); }
      ctx.fillStyle = st.iris ? 'rgba(60,40,80,.2)' : 'rgba(0,0,0,0)'; const S = new G.Path2D(); S.moveTo(-w * 2, -hh * 2); S.lineTo(w * 2, -hh * 2); S.lineTo(w * 2, hh * (top * .75 + .42)); S.quadraticCurveTo(0, hh * (top * .75 + .1), -w * 2, hh * (top * .75 + .42)); ctx.fill(S);
      if (ps > .55) { ctx.fillStyle = '#fffdf6'; ctx.fill(ell(ix - ir * .3 * sx, iy - ir * .4, ir * .3 * sx, ir * .34)); ctx.fill(ell(ix + ir * .36 * sx, iy + ir * .42, ir * .15, ir * .16)); if (ps > 1.1) ctx.fill(ell(ix + ir * .4 * sx, iy - ir * .2, ir * .13)); }
      ctx.restore();
    }
    const pts = [], n = 10; for (let i = 0; i <= n; i++) pts.push(bez(...U, i / n)); pts.push([d * w * 1.2, hh * (-.13 - ba * .2)]); ctx.fillStyle = inkc; ctx.fill(stroke(pts, R * .062 * k, { prof: q => .34 + .78 * Math.pow(q, .8) * (q > .9 ? (1.02 - q) * 9 : 1) }));
    if (st.lowLash !== 0) { const lo = []; for (let i = 0; i <= 5; i++) lo.push(bez(...L, i / 5 * .5)); ctx.globalAlpha *= .75; ctx.fill(stroke(lo, R * .019 * k, { prof: q => 1 - .8 * q })); ctx.globalAlpha /= .75; }
    if (o1 > .55 && st.crease !== 0) { const cr = []; for (let i = 1; i <= 8; i++) { const q = bez(...U, i / 9); cr.push([q[0] * .96, q[1] - hh * .27]); } ctx.globalAlpha *= .5; ctx.fill(stroke(cr, R * .015, { prof: q => Math.sin(Math.PI * q) })); }
  } else {
    ctx.strokeStyle = ctx.fillStyle = inkc; ctx.lineCap = ctx.lineJoin = 'round'; const lw = R * .075 * k, q = hh;
    if (e.mode === 'happy') ctx.fill(stroke([[-w * 1.05, q * .32], [-w * .5, -q * .32], [w * .05, -q * .46], [w * .58, -q * .3], [w * 1.08, q * .34]], lw * .66, { prof: v => .5 + .62 * Math.sin(Math.PI * v) }));
    else if (e.mode === 'closed') { ctx.fill(stroke([[-w * 1.02, 0], [-w * .4, q * .34], [w * .3, q * .36], [w * 1.04, q * .02]], lw * .6, { prof: v => .5 + .62 * Math.sin(Math.PI * v) })); ctx.fill(stroke([[d * w * .92, q * .1], [d * w * 1.24, q * .2]], lw * .3, { prof: v => 1 - .6 * v })); }
    else if (e.mode === 'x') { const s = -d; ctx.lineWidth = lw * 1.1; ctx.beginPath(); ctx.moveTo(-w * .8 * s, -q * .5); ctx.lineTo(w * .72 * s, 0); ctx.lineTo(-w * .8 * s, q * .5); ctx.stroke(); }
    else if (e.mode === 'spiral') { const E0 = ell(0, 0, w * 1.05, q * .98); ctx.fillStyle = st.eyeW; ctx.fill(E0); ctx.lineWidth = lw * .55; ctx.stroke(E0); ctx.lineWidth = lw * .5; ctx.beginPath(); for (let i = 0; i <= 42; i++) { const a = i * .33 - t * 9, r = i / 42; ctx.lineTo(Math.cos(a) * r * w * .86, Math.sin(a) * r * q * .82); } ctx.stroke(); }
    else { const z = q * 1.18, p = new G.Path2D(); if (e.mode === 'heart') { p.moveTo(0, z * .9); p.bezierCurveTo(-z * 1.5, -z * .1, -z * .75, -z * 1.15, 0, -z * .4); p.bezierCurveTo(z * .75, -z * 1.15, z * 1.5, -z * .1, 0, z * .9); } else for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? z * .46 : z * 1.1; p[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } p.closePath(); ctx.scale(Math.max(.62, g.fs), 1); ctx.fillStyle = e.mode === 'heart' ? '#ec3f55' : (st.starC || '#fff6d8'); ctx.fill(p); ctx.lineWidth = lw * .55; ctx.stroke(p); ctx.fillStyle = 'rgba(255,255,255,.8)'; if (e.mode === 'heart') ctx.fill(ell(-z * .38, -z * .4, z * .2, z * .15, -.6)); }
  }
  ctx.restore();
}

// ---------- hair ----------
// Each lock: root, mid, tip in head space (f, u, s) and a width. s > 0 is his right.
const HAIR = {
  tousled: { vol: 1.05, nape: 1, back: [[[-.72, .55, .32], [-1.02, .02, .4], [-1.02, -.5, .3], .17], [[-.74, .5, 0], [-1.1, -.1, 0], [-1.12, -.66, .02], .18], [[-.72, .55, -.32], [-1.02, .02, -.4], [-1.0, -.5, -.3], .17], [[-.62, .78, .2], [-1.04, .46, .22], [-1.16, .06, .2], .15], [[-.5, .92, -.05], [-.92, .8, -.02], [-1.16, .5, 0], .14]], side: [[[-.18, .86, .62], [-.16, .4, 1.0], [-.06, .02, .99], .15], [[-.42, .7, .66], [-.5, .1, .94], [-.4, -.5, .84], .17], [[.02, .88, .56], [.24, .42, .95], [.31, -.24, .93], .13]], front: [[[.1, 1.04, .34], [.62, .92, .6], [.72, .2, .78], .16], [[.1, 1.06, .32], [.84, .94, .44], [.98, .42, .34], .14], [[.12, 1.08, .26], [.92, .98, .1], [1.05, .24, -.1], .18], [[.1, 1.08, .2], [.8, .98, -.24], [.94, .14, -.45], .18], [[.06, 1.06, .1], [.54, .94, -.56], [.62, .02, -.83], .17]] },
};
HAIR.wild = { vol: 1.14, nape: 1.18, back: [[[-.7, .5, .4], [-1.14, -.1, .5], [-1.24, -.78, .4], .2], [[-.74, .5, 0], [-1.24, -.2, 0], [-1.36, -.95, .02], .22], [[-.7, .5, -.4], [-1.14, -.1, -.5], [-1.2, -.8, -.4], .2], [[-.6, .8, .2], [-1.16, .5, .26], [-1.46, .12, .24], .17], [[-.45, .98, -.05], [-1.04, .98, -.02], [-1.42, .7, 0], .16]], side: [[[-.2, .86, .66], [-.2, .3, 1.1], [-.16, -.14, 1.12], .17], [[-.42, .7, .7], [-.52, .0, 1.02], [-.5, -.86, .96], .2], [[.02, .9, .6], [.22, .42, 1.02], [.26, -.46, 1.0], .15]], front: [[[.1, 1.1, .34], [.66, .98, .64], [.72, .1, .84], .17], [[.1, 1.12, .3], [.9, 1.0, .44], [1.08, .38, .4], .16], [[.12, 1.14, .24], [.98, 1.02, .08], [1.12, .2, -.1], .19], [[.1, 1.14, .16], [.84, 1.04, -.28], [.96, .08, -.5], .19], [[.06, 1.12, .06], [.56, 1.0, -.62], [.6, -.08, -.92], .18]] };
HAIR.long = { vol: 1.07, nape: 1.12, back: [[[-.6, .5, .5], [-.9, -.3, .62], [-.72, -1.02, .5], .24], [[-.74, .4, 0], [-1.12, -.4, 0], [-.98, -1.16, .02], .26], [[-.6, .5, -.5], [-.9, -.3, -.62], [-.7, -1.02, -.5], .24], [[-.7, .6, .26], [-1.08, .0, .3], [-1.08, -.8, .28], .2]], side: [[[-.18, .86, .64], [-.2, .2, 1.06], [-.14, -.6, 1.02], .17], [[-.4, .7, .7], [-.52, -.1, 1.0], [-.42, -.96, .86], .21], [[.04, .9, .58], [.26, .4, .97], [.3, -.44, .92], .13]], front: HAIR.tousled.front };
HAIR.curly = { vol: 1.08, nape: .98, curl: 1, back: [[[-.7, .4, .3], [-1.06, .1, .36], [-1.0, -.3, .3], .2], [[-.7, .3, 0], [-1.1, -.1, 0], [-1.04, -.5, .02], .2], [[-.6, .8, 0], [-1.02, .72, 0], [-1.12, .36, 0], .19]], side: [[[-.2, .86, .62], [-.18, .4, 1.02], [-.1, .06, .98], .18], [[-.42, .6, .7], [-.52, .1, .98], [-.42, -.32, .86], .18], [[.04, .88, .58], [.26, .5, .96], [.32, .06, .9], .15]], front: [[[.1, 1.04, .4], [.6, .92, .66], [.78, .44, .7], .19], [[.1, 1.08, .3], [.86, 1.0, .42], [1.02, .56, .3], .19], [[.12, 1.1, .2], [.94, 1.04, .04], [1.08, .54, -.06], .2], [[.1, 1.08, .1], [.82, 1.02, -.32], [.96, .48, -.4], .19], [[.06, 1.06, .04], [.56, .96, -.62], [.7, .36, -.74], .19]] };
HAIR.tied = { vol: .99, nape: .8, back: [], side: [[[-.2, .8, .6], [-.3, .5, .9], [-.5, .3, .86], .12], [[-.3, .6, .7], [-.5, .1, .88], [-.6, -.16, .74], .14], [[.06, .86, .54], [.26, .36, .92], [.3, -.3, .9], .1]], front: [[[.1, 1.0, .3], [.66, .9, .56], [.74, .16, .74], .11], [[.1, 1.02, .1], [.6, .92, -.5], [.68, .1, -.78], .11], [[.12, 1.04, .2], [.9, .94, .1], [1.0, .5, -.02], .08]] };
const mirror = l => [[l[0][0], l[0][1], -l[0][2]], [l[1][0], l[1][1], -l[1][2]], [l[2][0], l[2][1], -l[2][2]], l[3]];

function drawHumanHead(ctx, st, H, e, B, wear, t, A) {
  const h = A.headSpace(H), { P, R } = h, { ink, mass, tuft } = A; h.t = t; const sn = h.sn, ct = h.ct, near = sn >= 0 ? 1 : -1, asn = Math.abs(sn), sway = H.sway || 0, fine = st.fine; ctx.lineJoin = ctx.lineCap = 'round';
  const C = (f, u, s, r) => { const q = P(f, u, s); return [q[0], q[1], r * R]; }, op = clamp(e.op, 0, 1.3), jd = op * (.1 + .08 * e.o), hw = wear.hair || st.hairStyle || 'tousled', hs = HAIR[hw] || HAIR.tousled, hasHair = !wear.noHair, hcol = st.hair, hD = st.hairD || darken(hcol, .3), hL = st.hairL || lighten(hcol, .22);
  const lock = (l, k = 1) => { const pr = l.slice(0, 3).map(q => P(...q)); pr[1][1] += sway * R * .05; pr[2][0] -= sway * R * .28; pr[2][1] += Math.abs(sway) * R * .1; return { p: stroke(pr.map(q => [q[0], q[1]]), l[3] * R * k, { prof: q => (q < .5 ? .72 + .56 * q : 1.0 * Math.pow(clamp((1 - q) / .5), .72) + .03) }), z: pr[1][2], pr }; };
  if (wear.headBack) wear.headBack(ctx, h, st, e);
  const hairHull = poly(hull([C(-.1, .24, 0, hs.vol), C(-.46, -.2, 0, .54 * hs.nape), C(.2, .4, 0, .76)])), backL = [], sideL = [];
  if (hasHair) { hs.back.forEach(l => backL.push(lock(l))); [...hs.side, ...hs.side.map(mirror)].forEach(l => sideL.push(lock(l))); mass(ctx, st, [...backL.filter(l => l.z < .25).map(l => [l.p, hcol]), [hairHull, hcol]]); }
  const earAt = s => { const c = P(-.1, -.12, s * .87), z = c[2]; return { c, z, s }; }, drawEar = E => { const x = E.c[0], y = E.c[1], rx = R * .2 * (.42 + .58 * asn), ry = R * .255, a = h.ro + .14 * near; mass(ctx, st, [[ell(x, y, rx, ry, a), st.skin]], st.lw * .85); ctx.strokeStyle = rgba(st.ink || st.skinD, .75); ctx.lineWidth = fine * .8; ctx.beginPath(); ctx.ellipse(x + rx * .1, y + ry * .02, rx * .54, ry * .6, a, near > 0 ? Math.PI * .7 : -Math.PI * .85, near > 0 ? Math.PI * 1.85 : Math.PI * .3); ctx.stroke(); ctx.fillStyle = rgba(st.skinD, .55); ctx.fill(ell(x + rx * .12 * near, y + ry * .08, rx * .34, ry * .4, a)); };
  if (!wear.noEars) for (const s of [1, -1]) { const E = earAt(s); if (E.z <= .05) drawEar(E); }
  if (!wear.noTuft) tuft(ctx, st, h, sway, (wear.tuftK || 1) * 1.22, .8);
  // face: hull of cranium, cheeks, jaw and chin, with the nose joining the contour in profile
  const back = ct < -.3, nf = lerp(.86, .95, smooth(.74, .98, asn)), face = hull([C(-.1, .17, 0, .92), C(.2, .14, 0, .725), C(.3, -.27, .33, .43), C(.3, -.27, -.33, .43), C(.06, -.4 - jd * .4, .35, .3), C(.06, -.4 - jd * .4, -.35, .3), C(.34, -.5 - jd * .6, .19, .36), C(.34, -.5 - jd * .6, -.19, .36), C(.43, -.72 - jd, 0, .245)]), FP = poly(face), parts = [];
  if (asn > .8) parts.push([poly(hull([C(nf - .17, .1, 0, .06), C(nf, -.225, 0, .06), C(nf - .15, -.33, 0, .08)], 16)), st.skin]); parts.push([FP, st.skin]);
  let Z = null; if (hasHair) { ctx.save(); // skin shows only where the hairline leaves it free
    const zone = []; const loop = s => [[.82, .66, s * .02], [.76, .67, s * .24], [.62, .56, s * .5], [.48, .28, s * .7], [.35, .04, s * .84], [.27, -.16, s * .92], [.08, -.06, s * .95], [.0, -.32, s * .92], [-.1, -.6, s * .86], [-.2, -1.8, s * .8]]; const pr = q => { const v = P(...q); if (v[2] < -.02) { const dx = v[0] - h.cx, dy = v[1] - h.cy, l = Math.hypot(dx, dy) || 1; return [h.cx + dx / l * R * 1.6, h.cy + dy / l * R * 1.6]; } return [v[0], v[1]]; };
    zone.push(...loop(1).map(pr), ...loop(-1).reverse().map(pr)); Z = back ? poly([[h.cx - 1e4, h.cy], [h.cx - 1e4, h.cy + 1], [h.cx - 1e4, h.cy + 2]]) : poly(spline(zone, true, 5)); ctx.clip(Z); mass(ctx, st, parts); ctx.restore(); ctx.save(); ctx.clip(FP); ctx.strokeStyle = rgba(hD, .55); ctx.lineWidth = fine * 1.1; ctx.stroke(Z); ctx.restore(); }
  else mass(ctx, st, parts);
  // soft modelling: shade under the fringe, on the turned-away cheek and under the nose
  if (st.shade !== 0) { ctx.save(); ctx.clip(FP); const cy = P(.6, .5, 0); if (hasHair) { ctx.fillStyle = rgba(st.skinD, .5); ctx.fill(blob([[cy[0] - R * 1.3, cy[1] - R * .8], [cy[0] + R * 1.3, cy[1] - R * .8], [cy[0] + R * 1.2, cy[1] + R * .16], [cy[0] + R * .4, cy[1] + R * .02], [cy[0] - R * .1, cy[1] + R * .2], [cy[0] - R * .7, cy[1] + R * .06], [cy[0] - R * 1.2, cy[1] + R * .4]], 5)); } const b = P(-.55, -.45, near * .6); ctx.fillStyle = rgba(st.skinD, .38 * smooth(.08, .5, asn)); ctx.fill(ell(b[0] - near * R * .1, b[1] + R * .06, R * .5, R * .7, .3 * near)); ctx.restore(); }
  if (wear.face) wear.face(ctx, h, st, e);
  if (st.modelling) st.modelling(ctx, h, { skull: FP, jawP: FP, muz: FP });
  if (e.bl > .02) { ctx.save(); ctx.clip(FP); for (const s of [-1, 1]) { const q = P(.62, -.36, s * .5); if (q[2] > -.12) { const r = R * .24; ctx.fillStyle = G.rg(ctx, q[0], q[1], r, [[0, rgba(st.blush, .62 * Math.min(1, e.bl))], [.6, rgba(st.blush, .3 * Math.min(1, e.bl))], [1, rgba(st.blush, 0)]]); ctx.fillRect(q[0] - r, q[1] - r, r * 2, r * 2); } } ctx.restore(); }
  // eyes and brows sit on a slightly flattened face plane
  const yaw = Math.atan2(sn, ct), es = st.eyeK || 1; for (const s of [-1, 1]) {
    const an = yaw * 1 + (s === near ? -1 : 1) * near * 22 * DEG, c = Math.cos(an); if (c < .03) continue; const fs = Math.pow(c, .5), q = P(.66, -.06, s * .365), out = s > 0 ? -1 : 1;
    ctx.save(); if (asn > .5) ctx.clip(poly(hull([C(-.1, .17, 0, 1.2), C(.2, .1, 0, .78), C(.34, -.3, 0, .8)]))); if (!wear.noEyes) drawEye(ctx, st, { x: q[0], y: q[1], ro: h.ro + (st.eyeTilt || .04) * out * -1, hw: R * .205 * es, hh: R * .258 * es, fs, out, R, gaze: sn * .1 }, e, t);
    const bu = .335 + e.br * .13 + (s === near ? e.asym * .1 : 0), bp = [.16, .3, .47, .6].map((v, i) => P(.68 - v * .16, bu + [-.02, .03, .035, -.045][i] - e.ba * .16 * (1 - i / 3) + e.ba * .05 * (i / 3) + (e.eo > 1 ? .04 : 0), s * v)).map(v => [v[0], v[1]]); if (st.noBrow !== true && !wear.noBrows) { ctx.fillStyle = st.browC || hD; ctx.fill(stroke(bp, R * .05 * (st.browK || 1) * (1 + B.brow * .75), { prof: v => (v < .3 ? .7 + v * 1.0 : 1.0 - .82 * (v - .3) / .7) })); } ctx.restore();
  }
  // nose
  { const d = near * (asn < .12 ? .4 : 1), b = P(nf - .06, -.06, 0), n = P(nf, -.27, 0), z = P(nf - .1, -.34, 0); ctx.strokeStyle = st.noseInk || rgba(mix(st.ink || st.skinD, st.skinD, .45), .95); ctx.lineWidth = fine * .95; ctx.beginPath(); if (asn < .8) { ctx.moveTo(n[0] - d * R * .045, n[1] - R * .11); ctx.quadraticCurveTo(n[0] + d * R * .055, n[1] - R * .01, n[0] - d * R * .03, n[1] + R * .035); ctx.stroke(); if (st.shade !== 0) { ctx.fillStyle = rgba(st.skinD, .4); ctx.fill(ell(n[0] - d * R * .03, n[1] + R * .06, R * .085, R * .035)); } } else { ctx.moveTo(z[0] - d * R * .05, z[1] - R * .05); ctx.quadraticCurveTo(z[0] - d * R * .1, z[1] + R * .02, z[0] - d * R * .01, z[1] + R * .035); ctx.stroke(); } }
  // mouth
  if (!wear.noMouth) {
    const half = lerp((.2 + .09 * Math.abs(e.sm)) * e.mw + op * .03, .14 + op * .02, e.o * .9), rec = lerp(.13, .36, smooth(.6, 1, asn)), M = (v, u) => { const q = P(.72 - rec * Math.pow(Math.abs(v), 1.6) - .1 * Math.max(0, -.55 - u), u, v * half * (asn > .9 ? 1.2 : 1)); return q; }, um = -.555, up = [], lo = [], N = 8;
    for (let i = -N; i <= N; i++) { const v = i / N, c = 1 - v * v, k = e.sm * .085 * v * v * (1 + e.asym * .8 * v * near) + e.asym * .02 * v * near, u0 = um + k + (e.sm > 0 ? -e.sm * .02 * c : 0) + e.o * op * .07 * c, dn = op * (.17 + .2 * e.o + (e.sm > .2 ? .06 : 0)) * Math.pow(c, e.o > .4 ? .5 : .62); up.push(M(v, u0)); lo.push(M(v, u0 - dn)); }
    const I = []; for (let j = 0, pv = -1e9; j <= 2 * N; j++) { const i = near > 0 ? 2 * N - j : j, x = up[i][0] * near; if (up[i][2] < -.2 || x < pv - .4) break; pv = x; I.push(i); } if (near > 0) I.reverse(); if (I.length > 3) { ctx.save(); ctx.clip(poly(hull([C(-.1, .17, 0, .92), C(.2, .14, 0, .74), C(.3, -.27, .33, .45), C(.3, -.27, -.33, .45), C(.5, -.8 - jd, 0, .2)])));
      if (op > .05) { const p = poly(spline([...I.map(i => up[i]), ...I.slice(1, -1).reverse().map(i => lo[i])], true, 3)); ctx.fillStyle = st.mouth; ctx.fill(p); ctx.save(); ctx.clip(p); if (e.tg) { const b = lo[Math.round((I[0] + I[I.length - 1]) / 2)]; ctx.fillStyle = st.tongue; ctx.fill(ell(b[0], b[1] + R * .015, half * R * .72, R * .13 * (.5 + op))); } if (e.th) { ctx.strokeStyle = st.teeth; ctx.lineWidth = R * .13; ctx.stroke(curve(I.map(i => [up[i][0], up[i][1] + R * .03]))); } ctx.restore(); ctx.strokeStyle = st.ink || st.mouth; ctx.lineWidth = fine; ctx.stroke(p); }
      else { ctx.fillStyle = st.ink || st.mouth; ctx.fill(stroke(I.map(i => up[i]), fine * .82, { prof: q => .5 + .62 * Math.sin(Math.PI * q) })); }
      if (e.sm > .45) for (const i of [I[0], I[I.length - 1]]) { const q = up[i], g = i === I[0] ? -1 : 1; ctx.strokeStyle = rgba(st.ink || st.mouth, .8); ctx.lineWidth = fine * .7; ctx.beginPath(); ctx.moveTo(q[0] + g * R * .02, q[1] - R * .035); ctx.quadraticCurveTo(q[0] + g * R * .035, q[1], q[0] + g * R * .005, q[1] + R * .035); ctx.stroke(); }
      if (op < .3 && st.shade !== 0) { const q = M(0, um - .13 - op * .2); ctx.strokeStyle = rgba(st.skinD, .8); ctx.lineWidth = fine * .9; ctx.beginPath(); ctx.moveTo(q[0] - R * .06, q[1]); ctx.quadraticCurveTo(q[0], q[1] + R * .025, q[0] + R * .06, q[1]); ctx.stroke(); } ctx.restore(); }
  }
  // fringe and side locks fall over the face and ears
  const nearEars = () => { if (!wear.noEars && !back) for (const s of [1, -1]) { const E = earAt(s); if (E.z > .05) drawEar(E); } }; if (!hasHair) nearEars();
  if (hasHair) {
    const fr = hs.front.map(l => lock(l)), all = [...sideL.filter(l => l.z > .12), ...backL.filter(l => l.z >= .25), ...fr.filter(l => l.z > -.22)]; const out = new G.Path2D(); out.rect(h.cx - R * 6, h.cy - R * 6, R * 12, R * 12); out.addPath(Z);
    if (st.ink) { ctx.strokeStyle = st.ink; ctx.lineWidth = st.lw * 1.5; for (const l of all) ctx.stroke(l.p); } ctx.fillStyle = hcol; for (const l of all) ctx.fill(l.p); ctx.save(); ctx.clip(out, 'evenodd'); ctx.fill(hairHull); ctx.restore();
    ctx.save(); ctx.clip(G.join(hairHull, ...all.map(l => l.p))); // strands and sheen
    if (st.shade !== 0) { const q = new G.Path2D(); q.rect(h.cx - R * 6, h.cy - R * 6, R * 12, R * 12); q.addPath(hairHull, { a: 1, b: 0, c: 0, d: 1, e: near * R * .2, f: -R * .13 }); ctx.save(); ctx.clip(out, 'evenodd'); ctx.fillStyle = rgba(hD, .62); ctx.fill(q, 'evenodd'); ctx.restore(); }
    ctx.restore(); nearEars(); for (const l of [sideL[0], sideL[hs.side.length]]) if (l && l.z > .12) { ctx.save(); ctx.beginPath(); ctx.rect(l.pr[2][0] - R * .4, lerp(l.pr[1][1], l.pr[2][1], .2), R * .8, R); ctx.clip(); mass(ctx, st, [[l.p, hcol]], st.lw * .7); ctx.restore(); ctx.fillStyle = hcol; ctx.fill(l.p); } ctx.save(); ctx.clip(G.join(hairHull, ...all.map(l => l.p)));
    ctx.fillStyle = rgba(hL, st.shine == null ? .8 : st.shine); if (st.shine !== 0) for (let i = 0; i < 9; i++) { const a = (-62 + i * 17) * DEG, el = (47 + (i % 2) * 6) * DEG, q = (E, k = 1.07) => P(Math.cos(E) * Math.cos(a) * k, Math.sin(E) * k, Math.cos(E) * Math.sin(a) * k), m = q(el); if (m[2] < .1) continue; ctx.fill(stroke([q(el - .16), m, q(el + (.14 + (i % 3) * .05))], R * .045, { prof: v => Math.sin(Math.PI * v) })); }
    ctx.strokeStyle = rgba(st.ink || hD, .55); ctx.lineWidth = fine * .62; for (const l of all) { ctx.beginPath(); ctx.moveTo(lerp(l.pr[0][0], l.pr[1][0], .55), lerp(l.pr[0][1], l.pr[1][1], .55)); ctx.quadraticCurveTo(l.pr[1][0] - R * .02, l.pr[1][1], lerp(l.pr[1][0], l.pr[2][0], .75), lerp(l.pr[1][1], l.pr[2][1], .75)); ctx.stroke(); } ctx.restore();
    if (!wear.noTuft && wear.tuftFront !== 0) tuft(ctx, st, h, sway, (wear.tuftK || 1) * 1.22, .8);
  }
  if (wear.head) wear.head(ctx, h, st, e);
  return h;
}
module.exports = { drawHumanHead, drawEye, hull, HAIR };

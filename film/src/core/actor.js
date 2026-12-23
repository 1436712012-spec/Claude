'use strict';
// Draws a solved pose as a character: ink-outlined parts, a head with real yaw/pitch, acting eyes and mouth.
const { TAU, DEG, clamp, lerp, smooth, mod, hash, mix, darken, lighten, rgba, noise1 } = require('./util');
const G = require('./gfx');
const { poly, limb, tube, spline, ell, stroke, blob, curve } = G;

// ---------- expressions ----------
// eo eye open, lx/ly gaze, ps pupil size, br brow raise, ba brow angle (+angry -sad), sm smile, op mouth open, mw mouth width, th teeth, tg tongue, bl blush, ll lower lid
const N0 = { eo: 1, lx: .35, ly: 0, ps: 1, br: 0, ba: 0, asym: 0, sm: .18, op: 0, mw: 1, th: 0, tg: 0, bl: 0, ll: 0, mode: 'norm', o: 0 };
const EX = {
  neutral: {}, happy: { sm: .95, op: .22, br: .15, ll: .15, bl: .3, tg: 1 }, joy: { mode: 'happy', sm: 1, op: .7, br: .35, bl: .7, tg: 1, th: 1 },
  shock: { eo: 1.38, ps: .42, br: .75, sm: -.15, op: .75, mw: .62, o: 1, lx: 0 }, wow: { eo: 1.25, ps: 1.15, br: .6, sm: .3, op: .55, mw: .75, o: .7 },
  angry: { eo: .72, ba: 1, br: -.35, sm: -.7, op: .12, th: 1 }, sad: { eo: .82, ba: -1, br: .15, sm: -.8, ly: .3 }, smug: { eo: .5, ba: .1, br: .25, asym: 1, sm: .75, mw: .8 },
  tired: { eo: .36, ba: -.35, sm: -.35, ly: .35 }, love: { mode: 'heart', sm: 1, op: .55, bl: 1, br: .4, tg: 1 }, star: { mode: 'star', sm: 1, op: .5, bl: .6, br: .5, tg: 1 },
  dizzy: { mode: 'spiral', sm: -.2, op: .35, o: .6, br: .3, tg: 1 }, think: { eo: .85, lx: .55, ly: -.75, ba: .35, asym: .7, sm: -.25, mw: .7 }, sus: { eo: .5, ll: .3, ba: .5, asym: .5, sm: -.3, mw: .8 },
  scream: { eo: 1.3, ps: .3, br: .6, ba: -.7, sm: -.1, op: 1.15, mw: .55, o: 1, lx: 0 }, pain: { mode: 'x', ba: .8, sm: -.9, op: .4, th: 1 }, closed: { mode: 'closed', sm: .3 }, chew: { mode: 'closed', sm: .5, bl: .4 },
  yuck: { eo: .6, ba: .3, asym: .4, sm: -.8, op: .3, tg: 1 }, proud: { mode: 'closed', sm: .8, br: .4, bl: .2 }, effort: { mode: 'x', ba: .7, sm: -.5, op: .2, th: 1, mw: .8 }, blank: { eo: 1, ps: .8, sm: 0, lx: 0, mw: .5 }, awe: { eo: 1.2, ps: 1.3, br: .5, sm: .15, op: .28, mw: .55, o: .6, ly: -.4 }, tears: { eo: 1, ps: 1.3, br: .3, ba: -.7, sm: .5, op: .1 },
};
const getEx = e => ({ ...N0, ...(typeof e === 'string' ? EX[e] : { ...(EX[e.is] || {}), ...e }) });
// list: [[time, expression, blend seconds]]
function express(t, list) {
  let a = getEx(list[0][1]);
  for (let i = 1; i < list.length; i++) { const [t0, e, d = .12] = list[i]; if (t < t0) break; const b = getEx(e), u = d <= 0 ? 1 : clamp((t - t0) / d), k = u * u * (3 - 2 * u), o = {}; for (const f in b) o[f] = typeof b[f] === 'number' ? lerp(a[f], b[f], k) : (k > .5 ? b[f] : a[f]); a = o; }
  const c = Math.floor(t / 2.7), bt = c * 2.7 + .4 + hash(c, 77) * 1.8, d = Math.abs(t - bt); // natural blinks
  if (a.mode === 'norm' && a.eo > .3 && a.eo < 1.3 && !a.noblink) a.eo *= smooth(.02, .085, d);
  return a;
}

// ---------- looks ----------
const LOOK = {
  ink: '#2c1a12', lw: 4.4, fine: 2.4, far: .8,
  skin: '#e2ab85', skinD: '#c5855f', fur: '#6f4733', furD: '#4a2c1f', hair: '#4a2c1f', eyeW: '#fff9ee', pupil: '#1d110b', mouth: '#6d1a20', tongue: '#e2807a', teeth: '#fff6e6', blush: '#dd5b4a', iris: null,
  furry: true, belly: true, spikes: 1,
};
const look = o => ({ ...LOOK, ...o });
const ink = (ctx, st, p, w = st.lw) => { if (!st.ink || w <= 0) return; ctx.strokeStyle = st.ink; ctx.lineWidth = w; ctx.stroke(p); };
// Parts of one mass share a single outline: ink every part first, then fill every part.
function mass(ctx, st, parts, w = st.lw) { if (st.ink && w > 0) { ctx.strokeStyle = st.ink; ctx.lineWidth = w * 2; for (const [p] of parts) ctx.stroke(p); } for (const [p, c] of parts) if (c) { ctx.fillStyle = c; ctx.fill(p); } }

// Turns an outline into fur: irregular clumps that lean with gravity.
function fur(pts, amp, seed = 1, step = 15, pick = () => 1) {
  const o = [], n = pts.length; let len = 0, area = 0; const L = [0]; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); L.push(len); area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1, m = Math.max(8, Math.round(len / step)), d = len / m; let j = 0;
  const at = q => { q = mod(q, len); while (L[j + 1] < q) j++; while (L[j] > q) j--; const a = pts[j % n], b = pts[(j + 1) % n], l = L[j + 1] - L[j] || 1, u = (q - L[j]) / l; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), (b[1] - a[1]) / l * sg, -(b[0] - a[0]) / l * sg]; };
  for (let k = 0; k < m; k++) { const q = k * d, A = at(q), M = at(q + d * .55), r = hash(k, seed), h = r < .26 ? 0 : amp * (.35 + r * .85) * pick(M[0], M[1], M[2], M[3]); o.push([A[0], A[1]], [lerp(A[0], M[0], .5), lerp(A[1], M[1], .5)]); if (h > .6) o.push([M[0] + M[2] * h * .8, M[1] + M[3] * h * .55 + h * .75]); else o.push([M[0], M[1]]); }
  return o;
}

// ---------- head ----------
// f forward, u up, s towards his right. Units of head radius. yaw 0 faces camera, 90 faces right.
function headSpace(H) {
  const th = H.yaw * DEG, pi = (H.pitch || 0) * DEG, ro = (H.roll || 0) * DEG, R = H.R, [cx, cy] = H.c, ct = Math.cos(th), sn = Math.sin(th), cp = Math.cos(pi), sp = Math.sin(pi), cr = Math.cos(ro), sr = Math.sin(ro);
  const P = (f, u, s) => { const a = f * cp - u * sp, b = f * sp + u * cp, x = a * sn - s * ct, y = -b; return [cx + (x * cr - y * sr) * R, cy + (x * sr + y * cr) * R, a * ct + s * sn]; };
  const wide = (rf, rs) => Math.sqrt((rf * sn) ** 2 + (rs * ct) ** 2);
  const on = (u, s, k = 1) => P(Math.sqrt(Math.max(0, 1 - u * u - s * s)) * k, u * k, s * k);
  // spherical polygon, folded onto the rim where it passes behind the head
  const patch = pts => pts.map(([s, u]) => { const q = on(u, s); if (q[2] < 0) { const dx = q[0] - cx, dy = q[1] - cy, l = Math.hypot(dx, dy) || 1; return [cx + dx / l * R * .985, cy + dy / l * R * .985]; } return q; });
  return { P, on, wide, patch, R, ro, th, sn, ct, cx, cy, top: P(0, 1, 0) };
}

function eye(ctx, st, h, e, side, B) {
  const R = h.R, es = B.eye, sx = (B.eye > 1.3 ? .46 : .35) * side, uy = .1 + (B.eye > 1.3 ? .06 : 0), c = h.on(uy, sx, 1.0); const ang = h.th - Math.atan2(sx, .93), fs = Math.sqrt(Math.max(0, Math.cos(ang)) ** 2 + .1); if (Math.cos(ang) < -.12) return;
  const rx = .225 * es * R * fs, ry = .28 * es * R * (e.eo > 1 ? lerp(1, e.eo, .75) : 1), lw = st.fine; ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(h.ro);
  const E0 = ell(0, 0, rx, ry);
  if (e.mode === 'norm') {
    ctx.fillStyle = st.eyeW; ctx.fill(E0); ctx.save(); ctx.clip(E0);
    const pr = .135 * es * R * e.ps * (st.pupilK || 1), px = clamp(e.lx + h.sn * .12, -1, 1) * rx * .5, py = -(-e.ly) * ry * .48;
    if (st.iris) { ctx.fillStyle = st.iris; ctx.fill(ell(px, py, pr * 1.45 * Math.max(.55, fs), pr * 1.45)); }
    ctx.fillStyle = st.pupil; ctx.fill(ell(px, py, pr * Math.max(.6, fs), pr)); if (e.ps > .5) { ctx.fillStyle = st.eyeW; ctx.fill(ell(px - pr * .32, py - pr * .38, pr * .33)); if (e.ps > 1.1) ctx.fill(ell(px + pr * .35, py + pr * .35, pr * .2)); }
    const o = clamp(e.eo, 0, 1), tilt = clamp(e.ba, -1.2, 1.2) * .34 * -side * (h.ct >= 0 ? 1 : 1), ly = lerp(ry * 1.05, -ry * 1.02, o), lid = st.lid || st.skinD;
    if (o < .985 || Math.abs(e.ba) > .3) { const k = Math.abs(e.ba) > .3 && o > .8 ? ry * .3 : 0; ctx.save(); ctx.translate(0, ly + k); ctx.rotate(tilt); ctx.fillStyle = lid; ctx.fillRect(-rx * 2, -ry * 3, rx * 4, ry * 3); ctx.strokeStyle = st.ink || st.pupil; ctx.lineWidth = lw * 1.25; ctx.beginPath(); ctx.moveTo(-rx * 2, 0); ctx.lineTo(rx * 2, 0); ctx.stroke(); ctx.restore(); }
    if (e.ll > .02) { ctx.fillStyle = lid; const y = ry - e.ll * ry * 1.3; ctx.beginPath(); ctx.ellipse(0, y + ry, rx * 1.5, ry, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = st.ink || st.pupil; ctx.lineWidth = lw * .8; ctx.stroke(); }
    ctx.restore(); if (st.ink) { ctx.strokeStyle = st.ink; ctx.lineWidth = lw; ctx.stroke(E0); }
  } else {
    ctx.strokeStyle = st.ink || st.pupil; ctx.lineWidth = lw * 1.7; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; const w = rx * 1.05, q = ry * .75; ctx.beginPath();
    if (e.mode === 'happy') { ctx.moveTo(-w, q * .45); ctx.quadraticCurveTo(0, -q * 1.25, w, q * .45); ctx.stroke(); }
    else if (e.mode === 'closed') { ctx.moveTo(-w, 0); ctx.quadraticCurveTo(0, q * .8, w, 0); ctx.stroke(); }
    else if (e.mode === 'x') { const d = side * (h.ct > 0 ? -1 : 1); ctx.moveTo(-w * .8 * -d, -q * .7); ctx.lineTo(w * .7 * -d, 0); ctx.lineTo(-w * .8 * -d, q * .7); ctx.stroke(); }
    else if (e.mode === 'spiral') { ctx.fillStyle = st.eyeW; ctx.fill(E0); ctx.lineWidth = lw; ctx.stroke(E0); ctx.lineWidth = lw * .9; ctx.beginPath(); for (let i = 0; i <= 40; i++) { const a = i * .33 - (h.t || 0) * 9, r = i / 40; ctx.lineTo(Math.cos(a) * r * rx * .85, Math.sin(a) * r * ry * .85); } ctx.stroke(); }
    else { const k = ry * 1.12; ctx.fillStyle = e.mode === 'heart' ? '#e23a4c' : (st.starC || '#fff'); const p = new G.Path2D(); if (e.mode === 'heart') { p.moveTo(0, k * .9); p.bezierCurveTo(-k * 1.5, -k * .1, -k * .75, -k * 1.15, 0, -k * .4); p.bezierCurveTo(k * .75, -k * 1.15, k * 1.5, -k * .1, 0, k * .9); } else for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? k * .45 : k * 1.05; p[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } p.closePath(); ctx.save(); ctx.scale(Math.max(.6, fs), 1); ctx.fill(p); ctx.lineWidth = lw; ctx.stroke(p); ctx.restore(); }
  }
  ctx.restore();
}

function tuft(ctx, st, h, sway, k = 1) { // the one curl he keeps for sixty million years
  const [x, y] = h.P(.12, .93, 0), R = h.R * k, a = h.ro + sway, r = (px, py) => [x + (px * Math.cos(a) - py * Math.sin(a)) * R, y + (px * Math.sin(a) + py * Math.cos(a)) * R], d = h.sn >= 0 ? 1 : -1;
  const S1 = stroke([[-.02, .12], [-.06, -.2], [.1, -.47], [.36, -.5], [.44, -.32], [.32, -.24]].map(p => r(p[0] * d, p[1])), R * .115, { prof: t => (t < .12 ? .6 + t * 3.3 : 1.02 - .72 * t) });
  const S2 = stroke([[-.1, .1], [-.2, -.14], [-.16, -.36], [-.02, -.46]].map(p => r(p[0] * d, p[1])), R * .085, { prof: t => 1 - .85 * t });
  const S3 = stroke([[-.16, .12], [-.32, -.03], [-.38, -.2]].map(p => r(p[0] * d, p[1])), R * .07, { prof: t => 1 - .85 * t });
  mass(ctx, st, [[S3, st.hair], [S2, st.hair], [S1, st.hair]], st.lw * .8);
}

function ear(ctx, st, h, side, B, front) {
  const c = h.P(-.08, .06, side * .93), z = c[2]; if (front !== z > 0) return; const r = .37 * B.ear * h.R, rx = r * (.5 + .5 * Math.abs(h.sn)), out = side * -(h.ct) * r * .42, x = c[0] + out, y = c[1];
  mass(ctx, st, [[ell(x, y, rx, r * 1.02, h.ro), st.furry ? st.skin : st.skin]]);
  ctx.fillStyle = st.skinD; ctx.fill(ell(x + (front ? 0 : 0), y + r * .05, rx * .62, r * .66, h.ro));
  if (st.ink && front) { ctx.strokeStyle = st.ink; ctx.lineWidth = st.fine * .8; ctx.beginPath(); ctx.ellipse(x + rx * .08, y + r * .05, rx * .5, r * .55, h.ro, Math.PI * .75, Math.PI * 1.9); ctx.stroke(); }
}

function drawHead(ctx, st, H, e, B, wear = {}, t = 0) {
  const h = headSpace(H); h.t = t; const { P, on, wide, patch, R } = h, m = B.muz, sway = (H.sway || 0), fine = st.fine; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (wear.headBack) wear.headBack(ctx, h, st, e);
  if (!wear.noEars) { ear(ctx, st, h, 1, B, false); ear(ctx, st, h, -1, B, false); }
  if (!wear.noTuft) tuft(ctx, st, h, sway, wear.tuftK || 1);
  // skull, jaw, muzzle
  const op = clamp(e.op, 0, 1.3), jd = op * .2, base = st.furry ? st.fur : st.skin;
  const sk = P(-.05, .02, 0), W1 = wide(1.04, .97) * R, H1 = (st.furry ? .97 : 1.03) * R; const skull = ell(sk[0], sk[1], W1, H1, h.ro);
  const jaw = P(st.furry ? .2 : .26, -.42 - jd * .8, 0), jw = wide(st.furry ? .6 : .56, .66) * R, jh = (st.furry ? .5 : .54 + jd * .5) * R; const jawP = ell(jaw[0], jaw[1], jw, jh, h.ro);
  const mz = P(.5 + .36 * m, -.4 - jd * .45, 0), mw = wide(.3 + .2 * m, .5) * R, mh = (.37 + .03 * m + jd * .62) * R, muz = ell(mz[0], mz[1], mw, mh, h.ro);
  let sil = skull, jw2 = jawP;
  if (st.furry && st.spikes) { const pts = []; for (let i = 0; i < 60; i++) { const a = i / 60 * TAU; pts.push([sk[0] + Math.cos(a) * W1, sk[1] + Math.sin(a) * H1]); } sil = poly(fur(pts, 9 * st.spikes * R / 60, 3, 13, (x, y) => (y > sk[1] - R * .1 && x < sk[0] + W1 * .1 ? 1.25 : .3))); }
  mass(ctx, st, [[sil, base], [jw2, base], ...(m > .3 ? [[muz, st.skin]] : [])]);
  if (st.furry) { // bare face
    const f = patch(spline([[0, .36], [.18, .53], [.46, .55], [.72, .36], [.83, .06], [.7, -.16], [.8, -.42], [.56, -.72], [0, -.9], [-.56, -.72], [-.8, -.42], [-.7, -.16], [-.83, .06], [-.72, .36], [-.46, .55], [-.18, .53]], true, 5)); ctx.fillStyle = st.skin; ctx.fill(poly(f)); ctx.fill(muz);
    if (st.shadeFace !== 0) { ctx.save(); ctx.clip(poly(f)); ctx.fillStyle = rgba(st.skinD, .55); const a = on(.13, -.35), b = on(.13, .35); for (const q of [a, b]) if (q[2] > -.2) ctx.fill(ell(q[0], q[1], R * .34 * Math.max(.5, q[2]), R * .4)); ctx.restore(); }
  } else if (m > .3) { ctx.fillStyle = st.skin; ctx.fill(muz); }
  if (wear.face) wear.face(ctx, h, st, e);
  if (st.modelling) st.modelling(ctx, h, { skull, jawP, muz });
  // cheeks
  if (e.bl > .02) { ctx.save(); ctx.globalAlpha *= .5 * e.bl; ctx.fillStyle = st.blush; for (const s of [-.52, .52]) { const q = on(-.2, s, 1.01); if (q[2] > .1) ctx.fill(ell(q[0], q[1], R * .17 * Math.max(.4, q[2]), R * .11)); } ctx.restore(); }
  // hair cap for bare-skinned humans
  if (!st.furry && !wear.noHair) { const hp = patch(spline([[0, .55], [.13, .68], [.22, .5], [.36, .66], [.47, .45], [.6, .55], [.72, .3], [.78, .06], [.86, -.2], [.98, -.05], [1.05, .3], [.7, .85], [0, 1.02], [-.7, .85], [-1.05, .3], [-.98, -.05], [-.86, -.2], [-.78, .06], [-.72, .3], [-.6, .55], [-.47, .45], [-.36, .66], [-.22, .5], [-.13, .68]], true, 5));
    // back of the head: hair wraps behind the near ear
    const bk = []; for (let i = 0; i <= 40; i++) { const a = -Math.PI * .5 - (h.sn >= 0 ? 1 : -1) * i / 40 * Math.PI * .86; bk.push([sk[0] + Math.cos(a + h.ro) * W1 * 1.025, sk[1] + Math.sin(a + h.ro) * H1 * 1.025]); } const near = P(-.02, -.2, h.sn >= 0 ? .97 : -.97), tp = P(.2, .62, h.sn >= 0 ? .74 : -.74); const back = poly([...bk, [near[0], near[1]], [tp[0], tp[1]]]);
    const cap = poly(hp); if (Math.abs(h.sn) > .3) mass(ctx, st, [[back, st.hair], [cap, st.hair]], st.lw * .55); else mass(ctx, st, [[cap, st.hair]], st.lw * .55); }
  // eyes and brows
  const ord = h.ct >= 0 || true ? [-1, 1] : [1, -1]; for (const s of ord) eye(ctx, st, h, e, s, B);
  const bu = .1 + .27 * B.eye + .05, bh = k => bu + e.br * .16 + (k ? e.asym * .13 : 0) - (e.ba > 0 ? e.ba * .05 : 0);
  if (B.brow > .4) { const pts = []; for (let i = -6; i <= 6; i++) { const s = i / 6 * .76, a = Math.abs(s) / .76; pts.push(on(Math.min(.8, bh(s > 0) - e.ba * .15 * (1 - a) + e.ba * .1 * a - .1 * a * a), s, 1.07)); } const vis = pts.filter(q => q[2] > -.05); if (vis.length > 2) { const p = stroke(vis, R * .095 * (.6 + B.brow * .5), { prof: x => .75 + .25 * Math.sin(Math.PI * x) }); mass(ctx, st, [[p, st.furry ? st.furD : st.hair]], fine * .7); } }
  else if (!st.noBrow) for (const s of [-1, 1]) { const pts = [.1, .22, .38, .54].map((q, i) => on(Math.min(.8, bh(s > 0) - e.ba * .2 * (1 - i / 3) + e.ba * .06 * (i / 3) - .06 * (i / 3) ** 2 + .02), s * q, 1.04)).filter(q => q[2] > -.02); if (pts.length > 2) { ctx.fillStyle = st.hair; ctx.fill(stroke(pts, R * .062, { prof: x => 1 - .55 * x })); } }
  // nose
  if (m > .3) { const k = .5 + .36 * m + (.3 + .2 * m) * .82; ctx.fillStyle = st.ink || st.furD; for (const s of [-.1, .1]) { const q = P(k, -.27, s); if (q[2] > -.35) ctx.fill(ell(q[0], q[1], R * .052, R * .04, .3 * s * 10)); } const a = P(k * .9, -.12, 0), b = P(k * 1.0, -.2, 0); ctx.strokeStyle = rgba(st.ink || st.furD, .55); ctx.lineWidth = fine * .8; ctx.beginPath(); ctx.moveTo(a[0] - R * .1, a[1]); ctx.quadraticCurveTo(b[0], b[1] - R * .1, a[0] + R * .12, a[1] + R * .03); ctx.stroke(); }
  else { const n = P(1.05, -.12, 0), rx = R * .175, ry = R * .15; ctx.fillStyle = st.nose || mix(st.skin, st.blush, .22); const np = ell(n[0], n[1], rx, ry, h.ro); if (Math.abs(h.sn) > .82 && st.ink) { ctx.strokeStyle = st.ink; ctx.lineWidth = st.lw * 1.6; ctx.stroke(np); } ctx.fill(np); if (st.ink) { ctx.strokeStyle = st.ink; ctx.lineWidth = fine * 1.1; ctx.beginPath(); const d = h.sn >= 0 ? 0 : Math.PI; ctx.ellipse(n[0], n[1], rx, ry, h.ro, d - 1.5, d + 2.5); ctx.stroke(); } }
  // mouth, wrapped around the muzzle
  if (!wear.noMouth) {
    const cx = .5 + .36 * m, rf = (.3 + .2 * m) * 1.0, rs = .5, w = (.95 + .15 * m) * e.mw * (.72 + .28 * Math.min(1, Math.abs(e.sm) + .2)), um = -.5 - .02 * m, up = [], lo = [], q = a => { const c = Math.cos(a), sn = Math.sin(a); return [cx + rf * c, sn * rs]; };
    for (let i = -8; i <= 8; i++) { const v = i / 8, a = v * w, [f, s] = q(a), k = e.sm * .16 * v * v * (1 + e.asym * .5 * v) - e.o * op * .1 * (v * v - .4), u0 = um + k + e.o * op * .1 * (1 - v * v), dn = op * (.2 + .26 * e.o) * Math.sqrt(Math.max(0, 1 - v * v)) + (e.sm > .2 ? op * .12 * (1 - v * v) : 0); up.push(P(f, u0, s)); lo.push(P(f - op * .04, u0 - dn, s)); }
    const vis = i => up[i][2] > -.28; const I = up.map((_, i) => i).filter(vis);
    if (I.length > 2) {
      if (op > .06) { const pts = [...I.map(i => up[i]), ...I.slice().reverse().map(i => lo[i])], p = poly(spline(pts, true, 3)); ctx.fillStyle = st.mouth; ctx.fill(p); ctx.save(); ctx.clip(p); if (e.tg) { const b = lo[Math.round((I[0] + I[I.length - 1]) / 2)]; ctx.fillStyle = st.tongue; ctx.fill(ell(b[0], b[1] + R * .02, R * .26, R * .15 * (.5 + op))); } if (e.th) { ctx.strokeStyle = st.teeth; ctx.lineWidth = R * .13; ctx.stroke(curve(I.map(i => [up[i][0], up[i][1] + R * .035]))); if (st.ink && m > .3) { ctx.strokeStyle = rgba(st.ink, .5); ctx.lineWidth = 1; ctx.beginPath(); for (const i of I) { ctx.moveTo(up[i][0], up[i][1]); ctx.lineTo(up[i][0], up[i][1] + R * .1); } ctx.stroke(); } } ctx.restore(); ctx.strokeStyle = st.ink || st.mouth; ctx.lineWidth = fine * 1.1; ctx.stroke(p); }
      else { ctx.fillStyle = st.ink || st.mouth; ctx.fill(stroke(I.map(i => up[i]), fine * .85, { prof: x => .55 + .45 * Math.sin(Math.PI * x) })); if (e.sm > .4) { const c = up[I[I.length - 1]]; ctx.strokeStyle = st.ink || st.mouth; ctx.lineWidth = fine * .7; } }
    }
  }
  if (!wear.noEars) { ear(ctx, st, h, -1, B, true); ear(ctx, st, h, 1, B, true); }
  if (wear.head) wear.head(ctx, h, st, e);
  return h;
}

// ---------- hands and feet ----------
function hand(ctx, st, p, ang, h, pose, col, side, spread = 1) {
  const c = Math.cos(ang), s = Math.sin(ang), L = (x, y) => [p[0] + (x * c - y * s) * h, p[1] + (x * s + y * c) * h], fl = side === 'R' ? 1 : 1, parts = [];
  const F = (a, b, cc, w = .13) => parts.push([stroke([L(...a), L(...b), L(...cc)], w * h, { prof: x => 1 - .18 * x }), col]);
  if (pose === 'open') { parts.push([ell(...L(.42, 0), .44 * h, .4 * h, ang), col]); for (let i = 0; i < 4; i++) { const a = (-.42 + i * .28) * spread, x0 = .68, y0 = (-.24 + i * .16); F([x0, y0], [x0 + .32 * Math.cos(a), y0 + .32 * Math.sin(a)], [x0 + .62 * Math.cos(a), y0 + .62 * Math.sin(a)]); } F([.2, -.25], [.4, -.58], [.58, -.78], .14); }
  else if (pose === 'point') { parts.push([ell(...L(.42, .02), .44 * h, .4 * h, ang), col]); F([.6, -.2], [1.0, -.24], [1.36, -.25], .13); for (let i = 1; i < 4; i++) F([.66, -.18 + i * .17], [.86, -.14 + i * .16], [.7, -.08 + i * .14], .13); F([.2, -.25], [.45, -.42], [.62, -.36], .13); }
  else if (pose === 'fist' || pose === 'knuckle' || pose === 'grip') { parts.push([ell(...L(.42, 0), .46 * h, .42 * h, ang), col]); for (let i = 0; i < 4; i++) F([.58, -.28 + i * .18], [.86, -.27 + i * .18], [.7, -.22 + i * .16], .125); F([.22, -.28], [.5, -.42], [.74, -.3], .13); }
  else if (pose === 'flat') { parts.push([ell(...L(.4, 0), .42 * h, .34 * h, ang), col]); for (let i = 0; i < 4; i++) F([.62, -.22 + i * .14], [.95, -.2 + i * .13], [1.22 - Math.abs(i - 1.4) * .07, -.18 + i * .12], .105); F([.2, -.22], [.44, -.44], [.66, -.5], .11); }
  else { parts.push([ell(...L(.4, 0), .43 * h, .37 * h, ang), col]); for (let i = 0; i < 4; i++) F([.62, -.22 + i * .15], [.9, -.18 + i * .15], [1.02, -.04 + i * .13], .12); F([.2, -.22], [.46, -.42], [.68, -.4], .125); }
  mass(ctx, st, parts, st.lw * .8); if (st.ink && pose !== 'open') { ctx.strokeStyle = st.ink; ctx.lineWidth = st.fine * .6; ctx.beginPath(); for (let i = 1; i < 4; i++) { const a = L(.7, -.3 + i * .17), b = L(pose === 'relax' || pose === 'flat' ? .98 : .88, -.27 + i * .16); ctx.moveTo(...a); ctx.lineTo(...b); } ctx.stroke(); }
}
function foot(ctx, st, leg, B, col, ape) {
  const F = B.foot, fh = B.fh, a = leg.a * DEG, [x, y] = leg.an, r = (px, py) => { if (px > .42 * F && leg.a > 0) { const dx = px - .42 * F, dy = py - fh, q = -a * .85; px = .42 * F + dx * Math.cos(q) - dy * Math.sin(q); py = fh + dx * Math.sin(q) + dy * Math.cos(q); } return [x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a)]; };
  const s = [[-.12 * F, -.35 * fh], [-.3 * F, .25 * fh], [-.27 * F, .95 * fh], [.1 * F, .9 * fh], [.44 * F, fh], [.74 * F, .98 * fh], [.82 * F, .62 * fh], [.66 * F, .3 * fh], [.32 * F, -.05 * fh], [.14 * F, -.55 * fh]].map(p => r(...p)); const parts = [[blob(s, 5), col]];
  if (ape) parts.unshift([stroke([r(.12 * F, .5 * fh), r(.32 * F, .72 * fh), r(.5 * F, 1.02 * fh)], fh * .34, { prof: q => 1 - .3 * q }), col]);
  mass(ctx, st, parts, st.lw * .85); if (st.ink) { ctx.strokeStyle = st.ink; ctx.lineWidth = st.fine * .65; ctx.beginPath(); for (const q of [.62, .7]) { ctx.moveTo(...r(q * F, .5 * fh)); ctx.lineTo(...r((q + .015) * F, .8 * fh)); } ctx.stroke(); }
}

// ---------- body ----------
function legShape(l, B, st, k = 1) { const w = [B.wThigh * k, B.wThigh * .92 * k, [B.wKnee * .95 * k, B.wKnee * 1.05 * k], [B.wCalf * 1.12 * k, B.wCalf * .82 * k], B.wAnk * k]; return limb(l.hip, l.kn, l.an, w, .34); }
function armShape(a, B, k = 1) { return limb(a.sh, a.el, a.ha, [B.wSh * .92 * k, B.wSh * k, B.wElb * k, B.wFore * 1.1 * k, B.wWr * k], .3); }
function torsoShape(p, B, k = 1) { const c = spline([p.spine[0], p.spine[1], p.spine[2], p.spine[3], p.neckTop], false, 8); return tube(c, [[B.wHip * .96 * k, B.wHip * .8 * k], [B.wBelly * .74 * k, B.wBelly * 1.06 * k], [B.wChest * .9 * k, B.wChest * 1.0 * k], [B.wChest * .72 * k, B.wChest * .74 * k], [B.wNeck * k, B.wNeck * .8 * k], [B.wNeck * .8, B.wNeck * .7]]); }

function drawArm(ctx, st, p, k, wear) {
  const a = p.arms[k], B = p.B, far = k === 'L', sh = c => (far && st.far < 1 ? darken(c, 1 - st.far) : c), col = sh(st.furry ? st.fur : st.skin); let s = armShape(a, B); if (st.furry && st.spikes) s = fur(s, 10 * st.spikes, far ? 5 : 8, 16, (x, y, nx, ny) => (nx < .05 ? 1 : .12));
  if (!(wear.hideArm && wear.hideArm(k))) { if (!far || true) hand(ctx, st, a.ha, a.ang, B.hand, a.pose, sh(st.skin), k, a.spread == null ? 1 : a.spread); mass(ctx, st, [[poly(s), col]]); if (!far && st.ink) { const q = B.wSh * .98; ctx.fillStyle = col; ctx.fill(ell(a.sh[0] - q * .1, a.sh[1] - q * .55, q * (st.furry ? 1.12 : .9), q * .95)); } }
  if (wear.arm) wear.arm(ctx, p, k, st, sh);
}
function drawLeg(ctx, st, p, k, wear) {
  const l = p.legs[k], B = p.B, far = k === 'L', sh = c => (far && st.far < 1 ? darken(c, 1 - st.far) : c), col = sh(st.furry ? st.fur : st.skin); let s = legShape(l, B, st); if (st.furry && st.spikes) s = fur(s, 8 * st.spikes, far ? 6 : 9, 17, (x, y, nx) => (nx < 0 ? 1 : .1));
  if (wear.shoe) wear.shoe(ctx, p, k, st, sh); else foot(ctx, st, l, B, sh(st.skin), st.furry && B.muz > .6);
  if (k === 'L' || st.furry) mass(ctx, st, [[poly(s), col]]); if (k === 'L' && wear.leg) wear.leg(ctx, p, k, st, sh); return poly(s);
}
function drawBody(ctx, st, p, wear, legR) {
  const B = p.B; let s = torsoShape(p, B); if (st.furry && st.spikes) s = fur(s, 11 * st.spikes, 4, 18, (x, y, nx) => (nx < -.2 ? 1.1 : .05)); const T = poly(s); if (st.furry) mass(ctx, st, [[T, st.fur]]); else { mass(ctx, st, [[legR, st.skin], [T, st.skin]]); if (st.ink) { ctx.strokeStyle = st.ink; ctx.lineWidth = st.fine * .8; const h = p.hipR, w = p.B.wThigh; ctx.beginPath(); ctx.moveTo(h[0] + w * .95, h[1] + w * .25); ctx.quadraticCurveTo(h[0] + w * .35, h[1] + w * .95, h[0] - w * .25, h[1] + w * .9); ctx.stroke(); } } if (wear.leg) wear.leg(ctx, p, 'R', st, c => c);
  if (st.furry && st.belly) { ctx.save(); ctx.clip(T); const c = p.spine[1], q = p.spine[2], a = Math.atan2(q[1] - c[1], q[0] - c[0]); ctx.fillStyle = mix(st.skin, st.fur, .25); ctx.fill(ell(lerp(c[0], q[0], .35) + B.wBelly * .82 * Math.cos(a + Math.PI / 2), lerp(c[1], q[1], .35) + B.wBelly * .82 * Math.sin(a + Math.PI / 2), B.torso * .43, B.wBelly * .66, a)); ctx.restore(); ctx.strokeStyle = st.ink || 'transparent'; }
}

/** Draw a whole character at its solved pose, standing on (x, y) at the given scale. */
function drawActor(ctx, p, face, st, wear = {}, { x = 0, y = 0, k = 1, flip = 1 } = {}) {
  ctx.save(); ctx.translate(x, y + p.dy); ctx.scale(k * flip * (p.squash > 1 ? 1 / Math.sqrt(p.squash) : 2 - p.squash > 1 ? 1 + (1 - p.squash) * .6 : 1), k * p.squash);
  if (p.spin) { const c = p.spinAt || p.hip; ctx.translate(c[0], c[1]); ctx.rotate(p.spin); ctx.translate(-c[0], -c[1]); }
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (wear.back) wear.back(ctx, p, st);
  drawArm(ctx, st, p, 'L', wear); drawLeg(ctx, st, p, 'L', wear);
  if (p.tail && p.B.tail > 2) { const T = stroke(p.tail, p.B.wHip * .27, { prof: q => 1 - .55 * q + .25 * Math.sin(q * Math.PI) }); mass(ctx, st, [[T, st.fur]]); }
  drawBody(ctx, st, p, wear, drawLeg(ctx, st, p, 'R', wear));
  if (wear.torso) wear.torso(ctx, p, st);
  const H = { ...p.head, sway: (p.head.sway || 0) - p.bobv * .028 }; let h;
  if (wear.neck) wear.neck(ctx, p, st);
  if (wear.armOverHead === false) { drawArm(ctx, st, p, 'R', wear); h = drawHead(ctx, st, H, face, p.B, wear, p.t); } else { h = drawHead(ctx, st, H, face, p.B, wear, p.t); drawArm(ctx, st, p, 'R', wear); }
  if (wear.front) wear.front(ctx, p, st, h);
  ctx.restore(); return h;
}

module.exports = { EX, getEx, express, LOOK, look, mass, ink, fur, headSpace, drawHead, hand, foot, legShape, armShape, torsoShape, drawActor, drawArm, drawLeg, drawBody, tuft, eye };

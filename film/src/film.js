'use strict';
// One continuous tracking shot. Eras are stretches of the same road; the seam between two eras is a line in the
// world that sweeps across the walker, so for a moment he is drawn in two centuries at once.
const fs = require('fs'), path = require('path');
const U = require('./core/util'), G = require('./core/gfx'), R = require('./core/rig'), D = require('./core/dog');
const { clamp, lerp, smooth, K } = U;
const { W, H, S } = G;

const ORDER = ['strata', 'plate', 'savanna', 'cave', 'pottery', 'egypt', 'greek', 'scroll', 'manuscript', 'leonardo', 'wave', 'starry', 'silent', 'guernica', 'pop', 'moon', 'pixel', 'desktop', 'phone', 'captcha', 'finale', 'credits'];
const DUR = { strata: 16, plate: 16, savanna: 18, cave: 16, pottery: 10, egypt: 14, greek: 14, scroll: 16, manuscript: 14, leonardo: 14, wave: 12, starry: 16, silent: 16, guernica: 12, pop: 12, moon: 12, pixel: 14, desktop: 12, phone: 18, captcha: 26, finale: 28, credits: 20 };
const AX = 800, GY = 880; // walker's anchor on screen, ground line at zoom 1

const stub = (id, i) => ({ id, draw(ctx, e) { ctx.fillStyle = `hsl(${i * 47 % 360},30%,60%)`; ctx.fillRect(0, 0, W, H); G.text(ctx, id, 300 - e.camL * .4 % 400 + 400, 300, 90, 'FBangers', '#0004'); ctx.save(); e.world(ctx); ctx.fillStyle = '#0003'; ctx.fillRect(-4000, 0, 14000, 400); for (let k = -10; k < 60; k++) ctx.fillRect(k * 200, 0, 8, 30); e.walker(ctx); e.dog(ctx); ctx.restore(); } });
const eras = []; let T = 0;
ORDER.forEach((id, i) => { const f = path.join(__dirname, 'eras', id + '.js'); const m = fs.existsSync(f) ? require(f) : stub(id, i); eras.push({ ...m, id, i, t0: T, t1: T + DUR[id], dur: DUR[id] }); T += DUR[id]; });
const TOTAL = T;
const eraAt = t => { for (let i = eras.length - 1; i >= 0; i--) if (t >= eras[i].t0) return eras[i]; return eras[0]; };

// ---------- motion of the walker: speed and cadence tracks integrated once ----------
const DT = 1 / 120, PRE = 6, N = Math.ceil((TOTAL + PRE * 2) / DT), X = new Float64Array(N + 1), PH = new Float64Array(N + 1);
for (let i = 0, x = 0, p = -PRE * 2; i <= N; i++) { X[i] = x; PH[i] = p; const t = i * DT - PRE, e = eraAt(clamp(t, 0, TOTAL - 1e-6)), lt = clamp(t, 0, TOTAL) - e.t0; x += K(lt, e.speed || [[0, 290]]) * DT; p += (t < 0 ? 2 : K(lt, e.cad || [[0, 2]])) * DT; }
const samp = (A, t) => { const q = clamp((t + PRE) / DT, 0, N - 1e-6), i = Math.floor(q); return lerp(A[i], A[i + 1], q - i); };
const walkX = t => samp(X, t), phi = t => samp(PH, t);
const tOf = p => { let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; PH[m] <= p ? (a = m) : (b = m); } return (a + (p - PH[a]) / (PH[b] - PH[a] || 1)) * DT - PRE; };
const M = { x: walkX, phi, tOf };
eras.forEach(e => { e.x0 = walkX(e.t0); e.len = walkX(e.t1) - e.x0; });

// ---------- acting: owned by the era he stands in, blended across the seam ----------
const blend = (a, b, u) => { if (a === undefined) return b; if (b === undefined) return a; if (typeof a === 'number' && typeof b === 'number') return lerp(a, b, u); if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((v, i) => blend(v, b[i], u)); if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = blend(a[k], b[k], u); return o; } return u > .5 ? b : a; };
const NORM = { B: R.BODY.sapiens, G: { ...R.GAIT }, A: { hip: [0, 0], lean: null, hunch: null, jump: 0, squash: 1, spin: 0, dy: 0, head: { yaw: 42, pitch: 0, roll: 0, dx: 0, dy: 0, sway: 0 }, hands: {}, feet: {} }, face: require('./core/actor').getEx('neutral') };
const { getEx } = require('./core/actor');
function actOf(e, t) { const r = e.act ? e.act(t - e.t0, { t, M, phi: phi(t), era: e }) : {}; const G1 = { ...NORM.G, ...(r.G || {}) }, A1 = { ...NORM.A, ...(r.A || {}), head: { ...NORM.A.head, ...((r.A || {}).head || {}) } }; if (A1.lean == null) A1.lean = G1.lean; if (A1.hunch == null) A1.hunch = G1.hunch; return { B: r.B || NORM.B, G: G1, A: A1, face: r.face ? getEx(r.face) : NORM.face }; }
const fadeHands = (h, w) => { const o = {}; for (const k in h) o[k] = { ...h[k], w: (h[k].w == null ? 1 : h[k].w) * w }; return o; };
const XF = .28;
const memo = fn => { let kt = NaN, v; return t => (t === kt ? v : ((kt = t), (v = fn(t)))); };
const walkerAct = memo(t => {
  const e = eraAt(t), p = eras[e.i - 1], n = eras[e.i + 1]; let a = actOf(e, t);
  const mixIn = (x, y, u) => { const hx = fadeHands(x.A.hands, 1 - u), hy = fadeHands(y.A.hands, u), o = blend(x, y, u); o.A.hands = u < .5 ? { ...hy, ...hx } : { ...hx, ...hy }; o.A.feet = u < .5 ? x.A.feet : y.A.feet; return o; };
  if (p && t < e.t0 + XF) a = mixIn(actOf(p, t), a, smooth(-XF, XF, t - e.t0)); else if (n && t > e.t1 - XF) a = mixIn(a, actOf(n, t), smooth(-XF, XF, t - e.t1)); return a;
});
const walkerPose = memo(t => { const a = walkerAct(t); return { pose: R.solve(t, a.B, M, a.G, a.A), face: a.face }; });
const dogOf = (e, t) => (e.dogAct ? e.dogAct(t - e.t0, { t, M, era: e }) : null);
const dogState = memo(t => { const e = eraAt(t); const d = dogOf(e, t); if (!d) return null; const off = q => { const w = eraAt(q), z = dogOf(w, q); let o = z ? z.off : d.off; const p = eras[w.i - 1]; if (p && q < w.t0 + .7) { const y = dogOf(p, q); if (y) o = lerp(y.off, o, smooth(0, .7, q - w.t0)); } return o; }; const m = { x: q => walkX(q) + off(q), phi: q => phi(q) * 2, tOf: q => tOf(q / 2) }; return { pose: D.solveDog(t, d.D || D.DOG, m, d.A || {}), face: d.face || 'happy', off: off(t), y: d.y || 0, k: d.k || 1 }; });

// ---------- camera ----------
const camOf = (e, t) => { const c = e.cam ? e.cam(t - e.t0, { t, era: e }) : {}; return { z: 1, ox: 0, oy: 0, r: 0, ...c }; };
const camera = memo(t => { const e = eraAt(t), p = eras[e.i - 1], n = eras[e.i + 1]; let c = camOf(e, t); const w = 1.1; const mixC = (a, b, u) => ({ z: Math.exp(lerp(Math.log(a.z), Math.log(b.z), u)), ox: lerp(a.ox, b.ox, u), oy: lerp(a.oy, b.oy, u), r: lerp(a.r, b.r, u) }); if (p && t < e.t0 + w) c = mixC(camOf(p, t), c, smooth(-w, w, t - e.t0)); else if (n && t > e.t1 - w) c = mixC(c, camOf(n, t), smooth(-w, w, t - e.t1)); return { ...c, x: walkX(t) + c.ox }; });

// Everything an era needs to draw one frame.
function envFor(e, t, qt = t) {
  const c = camera(qt), camL = c.x - e.x0, lt = qt - e.t0, gy = GY + c.oy, wx = walkX(qt) - e.x0;
  const env = {
    t: qt, lt, era: e, dur: e.dur, len: e.len, cam: c, camL, gy, x: wx, phi: phi(qt), M, W, H, AX, GY,
    // world plane: walker's own plane, origin at the era's first step on the ground
    world(ctx) { if (c.r) { ctx.translate(AX, gy); ctx.rotate(c.r); ctx.translate(-AX, -gy); } ctx.translate(AX, gy); ctx.scale(c.z, c.z); ctx.translate(-camL, 0); },
    // parallax plane: p 0 = sky, 1 = walker's plane, above 1 = foreground
    layer(ctx, p, zk = .35 + .65 * p) { const z = 1 + (c.z - 1) * zk; if (c.r) { ctx.translate(AX, gy); ctx.rotate(c.r * Math.min(1, .3 + p)); ctx.translate(-AX, -gy); } ctx.translate(AX, lerp(GY, gy, Math.min(1.2, .4 + .6 * p))); ctx.scale(z, z); ctx.translate(-camL * p, 0); return z; },
    sx: (x, p = 1) => AX + (x - camL * p) * (1 + (c.z - 1) * (p === 1 ? 1 : .35 + .65 * p)), sy: y => gy + y * c.z,
    get pose() { return walkerPose(qt).pose; }, get face() { return walkerPose(qt).face; }, get dogS() { return dogState(qt); },
    seamVisible: true,
    walker(ctx, look, wear, o = {}) { const A = require('./core/actor'), s = walkerPose(qt); return A.drawActor(ctx, s.pose, o.face || s.face, look || A.look({}), wear || {}, { x: wx + (o.dx || 0), y: o.dy || 0, k: o.k || 1 }); },
    dog(ctx, look, wear, o = {}) { const s = dogState(qt); if (!s) return null; return D.drawDog(ctx, s.pose, o.face || s.face, look || D.dogLook({}), wear || {}, { x: wx + s.off, y: s.y + (o.dy || 0), k: s.k }); },
    dogX: () => { const s = dogState(qt); return s ? wx + s.off : 0; },
  };
  return env;
}

const strips = {};
// A long pre-painted background strip for one parallax layer. draw(ctx, x0, x1) paints in layer units; y=0 is the ground.
function strip(e, name, p, y0, y1, draw, k = S) {
  const key = e.era.id + '/' + name; let s = strips[key];
  if (!s) { const x0 = -AX - 2600 * p - 200, x1 = (e.len + 2400) * p + (W - AX) + 300; s = strips[key] = G.surface(x1 - x0, y1 - y0, k); s.x0 = x0; s.y0 = y0; s.ctx.translate(-x0, -y0); draw(s.ctx, x0, x1); }
  return s;
}
const drawStrip = (ctx, s, dx = 0, dy = 0) => ctx.drawImage(s.cv, s.x0 + dx, s.y0 + dy, s.w, s.h);

const main = G.surface();
let inited = {};
function drawEra(e, t, surf) { if (!inited[e.id]) { inited[e.id] = 1; if (e.init) e.init(envFor(e, e.t0), API); } const qt = e.fps ? Math.floor(t * e.fps + 1e-4) / e.fps : t; const env = envFor(e, t, qt); surf.ctx.save(); e.draw(surf.ctx, env, API, surf); surf.ctx.restore(); return env; }

function render(t) {
  t = clamp(t, 0, TOTAL - 1e-4); const c = main.ctx, i = eraAt(t).i, cam = camera(t); const seam = e => AX + (e.x0 - cam.x) * cam.z; main.clear();
  let a = i, b = i; const mR = k => (eras[k].margin || 260); if (i > 0 && !eras[i].cut && seam(eras[i]) > -mR(i)) a = i - 1; if (eras[i + 1] && !eras[i + 1].cut && seam(eras[i + 1]) < W + mR(i + 1)) b = i + 1;
  if (b > i && a < i) a = i; // never more than two worlds at once
  drawEra(eras[a], t, main);
  for (let k = a + 1; k <= b; k++) {
    const e = eras[k], s = G.scratch('era2'), sx = seam(e); const env = drawEra(e, t, s); env.seam = sx;
    c.save(); c.clip(e.edge ? e.edge(env, sx) : G.poly([[sx, -10], [W + 10, -10], [W + 10, H + 10], [sx, H + 10]])); c.drawImage(s.cv, 0, 0, W, H); c.restore();
    if (e.edgeArt) { c.save(); e.edgeArt(c, env, sx, API); c.restore(); }
  }
  for (const e of eras) if (e.overlay && t >= e.t0 - 4 && t < e.t1 + 4) { c.save(); e.overlay(c, envFor(e, t), API); c.restore(); }
  return main;
}

const API = { U, G, R, D, A: require('./core/actor'), strip, drawStrip, eras, render, walkX, phi, tOf, M, envFor, camera, walkerPose, dogState, TOTAL };
module.exports = { ...API, TOTAL, ORDER, DUR, AX, GY };

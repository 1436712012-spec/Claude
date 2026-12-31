'use strict';
// Shared cast of objects: the banana, its peel, bones, plants, dust.
const { TAU, DEG, clamp, lerp, smooth, hash, rng, noise1, mix, darken, lighten, rgba } = require('./util');
const G = require('./gfx'); const { poly, spline, ell, stroke, blob, tube, curve } = G;

const YEL = '#ffd21c', YELD = '#dd9f08', YELL = '#fff09a';
const place = (ctx, x, y, s, r, fn, sx = 1) => { ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.scale(s * sx, s); ctx.lineJoin = ctx.lineCap = 'round'; fn(); ctx.restore(); };

// Banana: unit size is roughly 100 px long, curving upward at both ends.
function banana(ctx, x, y, size = 100, r = 0, o = {}) {
  const s = size / 100, c = o.col || YEL, d = o.dark || YELD, l = o.light === undefined ? YELL : o.light, k = o.ink === undefined ? '#3a2205' : o.ink, lw = (o.lw || 3.2) / s;
  place(ctx, x, y, s, r, () => {
    const body = blob([[-47, -17], [-38, 5], [-18, 21], [8, 24], [32, 13], [46, -10], [44, -18], [36, -8], [20, 0], [0, 3], [-18, -1], [-32, -12], [-42, -24]], 6);
    const stem = poly([[-44, -14], [-52, -31], [-46, -34], [-37, -20]]);
    if (k) { ctx.strokeStyle = k; ctx.lineWidth = lw * 2; ctx.stroke(body); ctx.stroke(stem); }
    ctx.fillStyle = c; ctx.fill(body); ctx.fillStyle = o.stem || mix(d, '#4a3208', .35); ctx.fill(stem);
    ctx.save(); ctx.clip(body); ctx.fillStyle = d; ctx.fill(blob([[-50, 0], [-20, 17], [8, 20], [36, 8], [50, -20], [60, 30], [0, 44], [-50, 30]], 5)); if (l) { ctx.fillStyle = l; ctx.fill(stroke([[-34, -9], [-16, 6], [6, 9], [26, 3]], 3.2)); } ctx.restore();
    ctx.fillStyle = o.tip || '#4a3208'; ctx.fill(ell(45.5, -15, 3.8, 3, .9)); if (k) { ctx.strokeStyle = rgba(k, .55); ctx.lineWidth = lw * .7; ctx.stroke(curve([[-41, -13], [-18, 11], [8, 13], [34, 2]])); }
  });
}
// Peel lying on the ground: flaps droop from the crown. open 0..1
function peel(ctx, x, y, size = 100, r = 0, o = {}) {
  const s = size / 100, c = o.col || YEL, d = o.dark || YELD, k = o.ink === undefined ? '#3a2205' : o.ink, lw = (o.lw || 3.2) / s, f = o.flap || 0, inn = o.inner || '#fff3c4';
  place(ctx, x, y, s, r, () => {
    const flaps = [[-1, 48, 6 + f * 10], [1, 50, 4 - f * 8], [-.45, 34, 20 + f * 6], [.5, 32, 21 - f * 6]];
    for (const [q, w, h] of flaps) { const p = blob([[q * 4 - 5, -26], [q * w * .55, -26 + h * .2], [q * w, h * .55 - 4], [q * (w + 7), h + 3], [q * (w - 7), h + 2], [q * w * .5, -4], [q * 3 + 5, -13]], 5); if (k) { ctx.strokeStyle = k; ctx.lineWidth = lw * 2; ctx.stroke(p); } ctx.fillStyle = Math.abs(q) < 1 ? inn : c; ctx.fill(p); if (Math.abs(q) === 1) { ctx.save(); ctx.clip(p); ctx.fillStyle = d; ctx.fill(ell(q * w * .7, h + 8, w * .6, 9, q * .4)); ctx.restore(); } }
    const st = blob([[-7, -20], [-5, -36], [-3, -47], [4, -47], [6, -36], [8, -20], [0, -14]], 5); if (k) { ctx.strokeStyle = k; ctx.lineWidth = lw * 2; ctx.stroke(st); } ctx.fillStyle = c; ctx.fill(st); ctx.fillStyle = '#5a3d0c'; ctx.fill(ell(.5, -47, 3.8, 2.6));
  });
}

function bone(ctx, a, b, w, st) {
  const an = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(an), ny = Math.cos(an), P = [poly(tube([a, [lerp(a[0], b[0], .5), lerp(a[1], b[1], .5)], b], [w * .62, w * .42, w * .6]))];
  for (const q of [a, b]) for (const s of [-1, 1]) P.push(ell(q[0] + nx * w * .52 * s, q[1] + ny * w * .52 * s, w * .66));
  ctx.strokeStyle = st.ink; ctx.lineWidth = st.lw * 2; for (const p of P) ctx.stroke(p); ctx.fillStyle = st.bone; for (const p of P) ctx.fill(p);
  ctx.strokeStyle = st.shade; ctx.lineWidth = w * .3; ctx.beginPath(); ctx.moveTo(lerp(a[0], b[0], .15) + nx * w * .22, lerp(a[1], b[1], .15) + ny * w * .22); ctx.lineTo(lerp(a[0], b[0], .85) + nx * w * .22, lerp(a[1], b[1], .85) + ny * w * .22); ctx.stroke();
}

// ---------- botany (ink line plus flat wash, tinted by the caller) ----------
function leaf(ctx, x, y, len, wid, ang, bend, c) { // c: {fill, ink, lw, vein}
  const pt = (t, s) => { const a = ang + bend * t, r = len * t, w = Math.sin(Math.PI * Math.pow(t, .75)) * wid * s; return [x + Math.cos(a) * r - Math.sin(a) * w, y + Math.sin(a) * r + Math.cos(a) * w]; };
  const L = [], Q = []; for (let i = 0; i <= 10; i++) { L.push(pt(i / 10, 1)); Q.push(pt(i / 10, -1)); } const p = poly([...L, ...Q.reverse()]); if (c.fill) { ctx.fillStyle = c.fill; ctx.fill(p); } if (c.ink) { ctx.strokeStyle = c.ink; ctx.lineWidth = c.lw || 1.5; ctx.stroke(p); if (c.vein !== 0) { ctx.beginPath(); ctx.moveTo(x, y); for (let i = 1; i <= 9; i++) ctx.lineTo(...pt(i / 10, 0)); if (c.vein > 1) for (let i = 2; i < 9; i++) for (const s of [-.72, .72]) { ctx.moveTo(...pt(i / 10, 0)); ctx.lineTo(...pt(Math.min(1, i / 10 + .13), s)); } ctx.lineWidth = (c.lw || 1.5) * .6; ctx.stroke(); } }
  return pt;
}
function fern(ctx, x, y, len, ang, bend, c, seed = 1) { // arching frond with leaflets
  const at = t => { const a = ang + bend * t * t; return [x + Math.cos(ang + bend * t * .45) * len * t, y + Math.sin(ang + bend * t * .45) * len * t + 0, a]; }; const n = Math.max(9, Math.round(len / 13));
  for (let i = 1; i < n; i++) { const t = i / n, [px, py, a] = at(t), l = len * .27 * Math.sin(Math.PI * Math.pow(t, .62)) + 5; for (const s of [-1, 1]) leaf(ctx, px, py, l, l * .17, a + s * (1.12 - t * .35), -s * .22, { ...c, vein: 0 }); }
  const q = []; for (let i = 0; i <= 12; i++) q.push(at(i / 12)); ctx.fillStyle = c.stem || c.ink || c.fill; ctx.fill(stroke(q.map(v => [v[0], v[1]]), Math.max(1.2, len * .011), { prof: t => 1 - .8 * t }));
}
function palm(ctx, x, y, h, c, seed = 1, fr = 11) { const r = rng(seed), lean = r.s() * h * .13, top = [x + lean, y - h]; const tr = [[x, y], [x + lean * .2, y - h * .35], [x + lean * .6, y - h * .7], top]; const T = poly(tube(spline(tr, false, 10), [h * .034, h * .022, h * .019])); ctx.fillStyle = c.bark || c.fill; ctx.fill(T); if (c.ink) { ctx.strokeStyle = c.ink; ctx.lineWidth = c.lw; ctx.stroke(T); ctx.beginPath(); for (let i = 1; i < 26; i++) { const t = i / 26, xx = x + lean * t * t * 1.0, yy = y - h * t, w = h * .024; ctx.moveTo(xx - w, yy); ctx.quadraticCurveTo(xx, yy + 5, xx + w, yy - 1); } ctx.lineWidth = c.lw * .5; ctx.stroke(); } for (let i = 0; i < fr; i++) { const a = -Math.PI + (i + .5) / fr * Math.PI + r.s() * .15, l = h * (.36 + r() * .14); fern(ctx, top[0], top[1], l, a, (a < -Math.PI / 2 ? -1 : 1) * (1.0 + r() * .5), c, seed + i); } }
function trunk(ctx, x, y0, y1, w, c, seed = 1) { // buttressed rainforest trunk with bark hatching
  const r = rng(seed), n = 14, L = [], Q = []; for (let i = 0; i <= n; i++) { const t = i / n, y = lerp(y1, y0, t), fl = 1 + 1.5 * Math.pow(1 - t, 7), d = noise1(i * .6, seed) * w * .12; L.push([x - w * .5 * fl + d, y]); Q.push([x + w * .5 * fl + d * .7, y]); } const p = poly(spline([...L], false, 5).concat(spline(Q.reverse(), false, 5))); ctx.fillStyle = c.fill; ctx.fill(p); if (c.shade) { ctx.save(); ctx.clip(p); ctx.fillStyle = c.shade; ctx.fillRect(x + w * .08, y0, w * 2.4, y1 - y0); ctx.restore(); }
  if (c.ink) { ctx.save(); ctx.clip(p); ctx.strokeStyle = c.ink; ctx.lineWidth = c.lw * .55; ctx.beginPath(); for (let i = 0; i < w * .42; i++) { const xx = x + r.s() * w * .75, ya = lerp(y0, y1, r()), l = 24 + r() * 90; for (let q = 0; q <= 6; q++) { const yy = ya + l * q / 6, xo = xx + noise1(yy * .03, seed + i) * 5; q ? ctx.lineTo(xo, yy) : ctx.moveTo(xo, yy); } } ctx.stroke(); ctx.restore(); ctx.strokeStyle = c.ink; ctx.lineWidth = c.lw; ctx.stroke(p); } }
function vine(ctx, a, b, sag, c, w = 3, leaves = 0, seed = 1) { const p = []; for (let i = 0; i <= 14; i++) { const t = i / 14; p.push([lerp(a[0], b[0], t) + noise1(t * 5, seed) * 6, lerp(a[1], b[1], t) + Math.sin(Math.PI * t) * sag]); } ctx.fillStyle = c.ink || c.fill; ctx.fill(stroke(p, w, { prof: () => 1, wob: .2, seed })); const r = rng(seed); for (let i = 0; i < leaves; i++) { const q = p[1 + Math.floor(r() * 12)]; leaf(ctx, q[0], q[1], 16 + r() * 20, 6 + r() * 4, Math.PI / 2 + r.s() * .8, r.s() * .4, { ...c, vein: 1 }); } }
function grass(ctx, x, y, h, n, col, seed = 1, sway = 0, w = 2.2) { const r = rng(seed); ctx.fillStyle = col; for (let i = 0; i < n; i++) { const xx = x + r.s() * n * 2.6, l = h * (.5 + r() * .6), b = r.s() * .5 + sway * (.6 + r() * .6); ctx.beginPath(); ctx.moveTo(xx - w, y); ctx.quadraticCurveTo(xx + b * l * .2, y - l * .6, xx + b * l, y - l); ctx.quadraticCurveTo(xx + b * l * .2 + w, y - l * .55, xx + w, y); ctx.fill(); } }

// Free particles as a pure function of time. emit(i, r) -> {t0, life, x, y, vx, vy, g, size}
function particles(ctx, t, n, seed, emit, draw) { for (let i = 0; i < n; i++) { const r = rng(seed * 1000 + i), p = emit(i, r), a = t - p.t0; if (a < 0 || a > p.life) continue; const dr = p.drag || 0, q = dr ? (1 - Math.exp(-dr * a)) / dr : a; draw(ctx, p.x + p.vx * q, p.y + p.vy * q + .5 * (p.g || 0) * a * a, a / p.life, p, i, r); } }

module.exports = { YEL, YELD, YELL, place, banana, peel, bone, leaf, fern, palm, trunk, vine, grass, particles };

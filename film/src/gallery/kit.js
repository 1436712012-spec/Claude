'use strict';
// Paintings as places. Each picture is a stack of cut layers; the camera slides through them, light and all.
const fs = require('fs'), path = require('path'), U = require('../core/util'), G = require('../core/gfx'), NX = require('@napi-rs/canvas'), koffi = require('koffi');
const { TAU, clamp, lerp, smooth, hash, noise1 } = U, W = G.W, H = G.H;
const DIR = path.join(G.ROOT, 'assets/gallery');

// ---------- pictures ----------
const _pic = {};
/** a layer from disk at `k` times its size, graded once: {sat, con, bri, warm, tint:[r,g,b], flip} */
function pic(file, k = 1, g = null) {
  const key = file + k + JSON.stringify(g); if (_pic[key]) return _pic[key];
  const im = new NX.Image(); im.src = fs.readFileSync(path.join(DIR, file + '.webp')); const w = im.width * k, h = im.height * k, s = G.surface(w, h, G.S); s.ctx.imageSmoothingQuality = 'high';
  if (g && g.flip) { s.ctx.translate(w, 0); s.ctx.scale(-1, 1); } s.ctx.drawImage(im, 0, 0, w, h); if (g) grade(s, g); s.iw = im.width; return (_pic[key] = s);
}
/** colour, before the picture is ever drawn; works on straight alpha */
function grade(s, { sat = 1, con = 1, bri = 0, gam = 1, tint = [1, 1, 1], lift = [0, 0, 0] }) {
  const d = s.ctx.getImageData(0, 0, s.cv.width, s.cv.height), p = d.data, L = [0, 1, 2].map(c => { const t = new Float32Array(256); for (let i = 0; i < 256; i++) { let v = Math.pow(i / 255, gam); v = (v - .5) * con + .5 + bri; t[i] = (v * tint[c] + lift[c]) * 255; } return t; });
  for (let i = 0; i < p.length; i += 4) { if (!p[i + 3]) continue; const r = L[0][p[i]], g = L[1][p[i + 1]], b = L[2][p[i + 2]], y = .3 * r + .59 * g + .11 * b; p[i] = y + (r - y) * sat; p[i + 1] = y + (g - y) * sat; p[i + 2] = y + (b - y) * sat; }
  s.ctx.putImageData(d, 0, 0); return s;
}
/** the scan shows the edge of the canvas as a dark line; cover it with the paint next to it */
function trim(s, b = 16) {
  if (s.trimmed) return s; const q = G.surface(s.w, s.h, s.k), c = s.ctx, n = Math.round(b * s.k), h = s.cv.height, w = s.cv.width; q.ctx.drawImage(s.cv, 0, 0, s.w, s.h); c.save();
  c.setTransform(-1, 0, 0, 1, 2 * n, 0); c.drawImage(q.cv, n, 0, n, h, n, 0, n, h); c.setTransform(-1, 0, 0, 1, 2 * (w - n), 0); c.drawImage(q.cv, w - 2 * n, 0, n, h, w - 2 * n, 0, n, h); c.restore(); s.trimmed = true; return s;
}
/** repeat a layer sideways, every other copy mirrored so the seams meet */
function strip(ctx, s, x, y, a = 1) { const i0 = Math.floor(-x / s.w), i1 = Math.floor((W * 1.2 - x) / s.w); for (let i = i0; i <= i1; i++) { ctx.save(); ctx.globalAlpha *= a; if (i & 1) { ctx.translate(x + (i + 1) * s.w, y); ctx.scale(-1, 1); } else ctx.translate(x + i * s.w, y); ctx.drawImage(s.cv, 0, 0, s.w + .6, s.h); ctx.restore(); } }
/** one layer on its own; ax, ay anchor, r radians */
function put(ctx, s, x, y, { k = 1, kx = k, ky = k, r = 0, ax = .5, ay = 1, a = 1, op } = {}) { ctx.save(); ctx.globalAlpha *= a; if (op) ctx.globalCompositeOperation = op; ctx.translate(x, y); if (r) ctx.rotate(r); ctx.scale(kx, ky); ctx.drawImage(s.cv, -ax * s.w, -ay * s.h, s.w, s.h); ctx.restore(); }
/** plants lean in the wind: columns sheared from their foot, neighbours almost alike so no seam opens */
function sway(ctx, s, x, y, t, { amp = .02, n = 110, base = 1, speed = 1.6, seed = 1, a = 1 } = {}) { const w = s.w / n; for (let i = 0; i < n; i++) { const X = x + i * w; if (X > W + 80 || X + w < -80) continue; const q = amp * (Math.sin(t * speed + i * 11.8 / n + seed) + .5 * Math.sin(t * speed * 1.7 + i * 6.4 / n)); ctx.save(); ctx.globalAlpha *= a; ctx.translate(X, y + s.h * base); ctx.transform(1, 0, -q, 1, 0, 0); ctx.drawImage(s.cv, i * w * s.k, 0, (w + 2.4) * s.k, s.cv.height, 0, -s.h * base, w + 2.4, s.h); ctx.restore(); } }

// ---------- putting him into the light ----------
/**
 * Draws `fn` (him, or anyone) as if lit by the picture around him.
 * tint multiplies, rim [colour, dx, dy, alpha] catches an edge, halo keeps him clear of a busy ground, edge thickens the outer line, tex lays the picture's own surface over him
 */
function cast(ctx, box, fn, { tint, rim, halo = .34, haloC = '#1a0c10', edge = 2.6, edgeC = '#2a130d', glow, tex, sat, name = 'cast' } = {}) {
  const [x, y, w, h] = box, s = G.scratch(name, 760, 760), q = G.scratch(name + '2', 760, 760), sx = -x, sy = -y; s.ctx.save(); s.ctx.translate(sx, sy); fn(s.ctx); s.ctx.restore();
  const m = (c, op, f) => { c.save(); c.setTransform(s.k, 0, 0, s.k, 0, 0); c.globalCompositeOperation = op; f(c); c.restore(); };
  if (tint) m(s.ctx, 'source-atop', c => { c.globalCompositeOperation = 'multiply'; const keep = G.scratch(name + '3', 760, 760); keep.ctx.save(); keep.ctx.setTransform(1, 0, 0, 1, 0, 0); keep.ctx.drawImage(s.cv, 0, 0); keep.ctx.restore(); c.fillStyle = Array.isArray(tint) ? G.lg(c, 0, 0, 0, h, [[0, tint[0]], [1, tint[1]]]) : tint; c.fillRect(0, 0, 760, 760); c.globalCompositeOperation = 'destination-in'; c.drawImage(keep.cv, 0, 0, 760, 760); });
  if (tex) m(s.ctx, 'source-atop', c => { const keep = G.scratch(name + '3', 760, 760); keep.ctx.save(); keep.ctx.setTransform(1, 0, 0, 1, 0, 0); keep.ctx.drawImage(s.cv, 0, 0); keep.ctx.restore(); c.globalCompositeOperation = tex.op || 'overlay'; c.globalAlpha = tex.a == null ? .8 : tex.a; c.drawImage(tex.s.cv, tex.x || 0, tex.y || 0, tex.s.w, tex.s.h); c.globalAlpha = 1; c.globalCompositeOperation = 'destination-in'; c.drawImage(keep.cv, 0, 0, 760, 760); });
  if (rim) { const [col, dx, dy, a = .85, soft = 0] = rim; m(q.ctx, 'source-over', c => { c.drawImage(s.cv, 0, 0, 760, 760); c.globalCompositeOperation = 'destination-out'; c.drawImage(s.cv, -dx, -dy, 760, 760); c.globalCompositeOperation = 'source-in'; c.fillStyle = col; c.fillRect(0, 0, 760, 760); }); m(s.ctx, 'source-atop', c => { c.globalAlpha = a; if (soft) c.filter = `blur(${soft * s.k}px)`; c.drawImage(q.cv, 0, 0, 760, 760); }); }
  if (edge || halo) { q.clear(); m(q.ctx, 'source-over', c => { c.drawImage(s.cv, 0, 0, 760, 760); c.globalCompositeOperation = 'source-in'; c.fillStyle = edgeC; c.fillRect(0, 0, 760, 760); }); }
  if (halo) { ctx.save(); ctx.globalAlpha *= halo; ctx.shadowColor = haloC; ctx.shadowBlur = 34 * G.S; ctx.shadowOffsetX = 5000; ctx.drawImage(q.cv, x - 5000 / G.S, y, 760, 760); ctx.restore(); }
  if (glow) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= glow[1]; ctx.shadowColor = glow[0]; ctx.shadowBlur = (glow[2] || 40) * G.S; ctx.shadowOffsetX = 5000; ctx.drawImage(q.cv, x - 5000 / G.S, y, 760, 760); ctx.restore(); }
  if (edge) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; ctx.drawImage(q.cv, x + Math.cos(a) * edge, y + Math.sin(a) * edge, 760, 760); }
  ctx.drawImage(s.cv, x, y, 760, 760);
}
const shadow = (ctx, x, y, w, a = .4, col = '20,10,20') => { ctx.save(); ctx.translate(x, y); ctx.scale(1, .16); ctx.fillStyle = G.rg(ctx, 0, 0, w, [[0, `rgba(${col},${a})`], [.55, `rgba(${col},${a * .7})`], [1, `rgba(${col},0)`]]); ctx.beginPath(); ctx.arc(0, 0, w, 0, TAU); ctx.fill(); ctx.restore(); };

// ---------- the moon that looks like a banana ----------
function moon(ctx, x, y, r, { col = '#ffe89a', deep = '#f0b53c', rot = -.5, glow = .55, gc = '255,226,140' } = {}) {
  ctx.save(); ctx.translate(x, y); if (glow) { ctx.fillStyle = G.rg(ctx, 0, 0, r * 4.2, [[0, `rgba(${gc},${glow})`], [.3, `rgba(${gc},${glow * .34})`], [1, `rgba(${gc},0)`]]); ctx.fillRect(-r * 4.2, -r * 4.2, r * 8.4, r * 8.4); }
  ctx.rotate(rot); const p = G.poly(G.spline([[-.96, -.42], [-.8, .2], [-.36, .72], [.24, .82], [.74, .52], [1.02, .02], [.98, -.1], [.62, .2], [.16, .32], [-.32, .14], [-.68, -.24], [-.86, -.52]].map(([a, b]) => [a * r, b * r]), true, 9)); ctx.fillStyle = G.lg(ctx, 0, -r * .3, 0, r * .85, [[0, '#fff6cf'], [.45, col], [1, deep]]); ctx.fill(p); ctx.restore();
}

// ---------- the brush that repaints the world ----------
// The next picture falls onto the last one in strokes, from the way ahead: loose ones first, carrying only its colours,
// then finer ones that bring the drawing. Their order is mixed, so there is never an edge between two times.
const lib = koffi.load(path.join(G.ROOT, 'native/libgallery.so')), N = {};
for (const sig of ['void brush_map(float*,float*,float*,int,int,int,float,float,float,float,float,float,int,float,float,uint32_t)', 'void repaint(uint8_t*,uint8_t*,int,int,float*,float*,float*,float*,float*,int,int,float,float,float,uint8_t*)', 'void flowsky(uint8_t*,int,int,uint8_t*,int,int,uint8_t*,int,int,float,float,float,float,float)', 'void relief(uint8_t*,uint8_t*,int,int,int,float)', 'void oil(uint8_t*,int,int,int,float*,float,float,float,float,float,uint32_t)', 'void bend(uint8_t*,int,int,uint8_t*,int,int,float,float,float,float,float,float,float)']) { const n = sig.match(/void (\w+)/)[1]; N[n] = lib.func(sig); }
const MW = 960, MH = 540, _map = {}, NOBODY = new Uint8Array(MW * MH);
function strokes(seed, o = {}) {
  const key = seed + JSON.stringify(o); if (_map[key]) return _map[key]; const { dir = 1, x = 0, y = 0, spread = .56, swirl = 1, size = 1 } = o, mk = (n, l0, l1, w0, w1, sd) => { const a = new Float32Array(MW * MH), c = new Float32Array(MW * MH * 2), h = new Float32Array(MW * MH); N.brush_map(a, c, h, MW, MH, n, l0 * size, l1 * size, w0 * size, w1 * size, spread, swirl, dir, x * MW / W, y * MH / H, sd); return [a, c, h]; };
  return (_map[key] = [mk(Math.round(1500 / size / size), 44, 120, 9, 24, seed * 3 + 1), mk(Math.round(5200 / size / size), 20, 58, 4, 11, seed * 3 + 2)]);
}
/** draw B over A as far as p (0..1) says; the result is in A */
function repaint(A, B, p, seed = 1, o = {}) {
  if (p <= 0) return A; if (p >= 1) { A.ctx.save(); A.ctx.setTransform(1, 0, 0, 1, 0, 0); A.ctx.drawImage(B.cv, 0, 0); A.ctx.restore(); return A; }
  const { him = NOBODY, lag = .2, ...so } = o, [m1, m2] = strokes(seed, so), w = A.cv.width, h = A.cv.height, a = A.ctx.getImageData(0, 0, w, h), b = B.ctx.getImageData(0, 0, w, h); N.repaint(new Uint8Array(a.data.buffer), new Uint8Array(b.data.buffer), w, h, m1[0], m1[1], m1[2], m2[0], m2[2], MW, MH, p * (1.06 + lag) - .03, lag, .016, him); A.ctx.putImageData(a, 0, 0); return A;
}
const _flow = {};
/** a painted sky moving along its own strokes, straight onto the page down to y1 */
function flowsky(ctx, file, s, ox, oy, t, { speed = .3, amp = 34, y1 = H } = {}) {
  if (!_flow[file]) { const im = new NX.Image(); im.src = fs.readFileSync(path.join(DIR, file + '.png')); const c = NX.createCanvas(im.width, im.height).getContext('2d'); c.drawImage(im, 0, 0); const d = c.getImageData(0, 0, im.width, im.height).data, f = new Uint8Array(im.width * im.height); for (let i = 0; i < f.length; i++) f[i] = d[i * 4]; _flow[file] = { f, w: im.width, h: im.height, src: new Uint8Array(s.ctx.getImageData(0, 0, s.cv.width, s.cv.height).data.buffer), sw: s.cv.width, sh: s.cv.height }; }
  const F = _flow[file], k = G.S, w = Math.round(W * k), h = Math.round(Math.min(H, y1) * k), im = F.im && F.im.height === h ? F.im : (F.im = ctx.createImageData(w, h)); N.flowsky(F.src, F.sw, F.sh, new Uint8Array(im.data.buffer), w, h, F.f, F.w, F.h, ox * k, oy * k, 1, t * speed, amp * k); ctx.putImageData(im, 0, 0);
}
const _raw = new Map(), bytes = s => { let d = _raw.get(s); if (!d) _raw.set(s, d = new Uint8Array(s.ctx.getImageData(0, 0, s.cv.width, s.cv.height).data.buffer)); return d; };
/** layer s laid at (ox, oy) and bowed by `th` about (px, py): all of it above y = h1, none of it below y = h0 */
function bend(ctx, s, ox, oy, px, py, h0, h1, th) { const k = G.S, o = G.scratch('bend'), w = o.cv.width, h = o.cv.height, im = o.im || (o.im = o.ctx.createImageData(w, h)); N.bend(bytes(s), s.cv.width, s.cv.height, new Uint8Array(im.data.buffer), w, h, ox * k, oy * k, px * k, py * k, h0 * k, h1 * k, th); o.ctx.putImageData(im, 0, 0); G.blit(ctx, o); }
/** paint a drawing over in oils, in place: wide brush to fine */
function oil(s, { r = [9, 4.5, 2.4], t = 30, len = 5, jit = .1, relief = .4, lean = -.4, seed = 1 } = {}) { const w = s.cv.width, h = s.cv.height, d = s.ctx.getImageData(0, 0, w, h); N.oil(new Uint8Array(d.data.buffer), w, h, r.length, new Float32Array(r.map(v => v * s.k)), t, len, jit, relief, lean, seed); s.ctx.putImageData(d, 0, 0); return s; }
/** the ground, seen edge-on: every row slides at its own speed, near ones fastest */
function ground(ctx, s, x, y, cx, y0, y1, p0, p1, step = 3) { for (let Y = y0; Y < y1; Y += step) { const p = lerp(p0, p1, (Y - y0) / (y1 - y0)); ctx.drawImage(s.cv, 0, (Y - y) * s.k, s.cv.width, (step + .8) * s.k, x - cx * p, Y, s.w, step + .8); } }
/** the grain of a painting's surface as an overlay for figures who were not there when it was painted */
function skin(s, r = 9, amt = 1.1) { const d = s.ctx.getImageData(0, 0, s.cv.width, s.cv.height), o = G.surface(s.w, s.h, s.k), q = o.ctx.createImageData(s.cv.width, s.cv.height); N.relief(new Uint8Array(d.data.buffer), new Uint8Array(q.data.buffer), s.cv.width, s.cv.height, Math.round(r * s.k), amt); o.ctx.putImageData(q, 0, 0); return o; }

// ---------- small lives ----------
function butterfly(ctx, x, y, s, t, col = '#3f8fe0', seed = 0) { const f = Math.abs(Math.sin(t * 13 + seed * 5)); ctx.save(); ctx.translate(x, y); ctx.rotate(-.3 + .2 * Math.sin(t * 2 + seed)); for (const [m, k] of [[-1, .8], [1, 1]]) { ctx.save(); ctx.scale(m * (.25 + .75 * f) * k, 1); const w = G.poly(G.spline([[0, 0], [s * .5, -s * .8], [s * 1.1, -s * .7], [s * .9, -s * .1], [s * .75, s * .5], [s * .25, s * .55]], true, 6)); ctx.fillStyle = col; ctx.fill(w); ctx.strokeStyle = 'rgba(10,14,40,.85)'; ctx.lineWidth = s * .13; ctx.stroke(w); ctx.fillStyle = 'rgba(200,240,255,.75)'; ctx.beginPath(); ctx.arc(s * .55, -s * .36, s * .14, 0, 7); ctx.fill(); ctx.restore(); } ctx.fillStyle = '#1a1420'; ctx.beginPath(); ctx.ellipse(0, 0, s * .09, s * .42, 0, 0, 7); ctx.fill(); ctx.restore(); }

module.exports = { W, H, DIR, pic, grade, trim, strip, put, sway, cast, shadow, moon, repaint, strokes, flowsky, bend, oil, ground, skin, butterfly };

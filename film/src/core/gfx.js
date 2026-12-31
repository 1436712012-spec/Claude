'use strict';
// Canvas helpers, procedural textures, organic paths and brushes.
const path = require('path'), fs = require('fs');
const { createCanvas, Path2D, GlobalFonts, loadImage, ImageData } = require('@napi-rs/canvas');
const koffi = require('koffi');
const U = require('./util');
const { TAU, clamp, lerp, rng, noise1, hash, rgba } = U;

const S = +(process.env.FILM_SCALE || 1);           // output scale: 1 = 1080p, 2 = 4K, .5 = preview
const W = 1920, H = 1080, PW = Math.round(W * S), PH = Math.round(H * S);

const ROOT = path.join(__dirname, '../..');
for (const f of fs.readdirSync(path.join(ROOT, 'assets/fonts'))) if (f.endsWith('.ttf')) GlobalFonts.registerFromPath(path.join(ROOT, 'assets/fonts', f), 'F' + f.replace('.ttf', ''));

const lib = koffi.load(path.join(ROOT, 'native/libpost.so'));
const C = {};
for (const sig of [
  'void tex_fbm(uint8_t*,int,int,int,int,int,float,uint32_t,float,float,int,uint32_t)',
  'void tex_paper(uint8_t*,int,int,uint32_t,float,float,float,uint32_t)',
  'void displace(uint8_t*,uint8_t*,int,int,float,float,uint32_t)',
  'void grain(uint8_t*,int,int,float,uint32_t,float)',
  'void vignette(uint8_t*,int,int,float,float,float)',
  'void bloom(uint8_t*,int,int,float,float,int)',
  'void texmul(uint8_t*,int,int,uint8_t*,int,int,int,int,float)',
  'void halftone(uint8_t*,int,int,float,float,uint32_t,float,float,int)',
  'void engrave(uint8_t*,int,int,float,float,float,uint32_t,uint32_t,float,uint32_t)',
  'void crt(uint8_t*,uint8_t*,int,int,float,float,float,float)',
  'void grade(uint8_t*,int,int,float,float,float,float,float,float)',
  'void tex_relief(uint8_t*,int,int,int,int,float,uint32_t,uint32_t,uint32_t,float,float)',
  'void pigment(uint8_t*,int,int,float,float,float,int,int,uint32_t)',
  'void monochrome(uint8_t*,int,int,float,float,float,float,int)',
  'void pot(uint8_t*,int,int,uint8_t*,int,int,float,float,float,float,float,float*,uint32_t)',
]) { const n = sig.match(/void (\w+)/)[1]; C[n] = lib.func(sig); }
const num = c => { const v = U.hex(c); return (v[0] << 16 | v[1] << 8 | v[2]) >>> 0; };

// A drawing surface in film units (1920x1080), whatever the output scale.
function surface(w = W, h = H, k = S) {
  const cv = createCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), ctx = cv.getContext('2d');
  ctx.setTransform(k, 0, 0, k, 0, 0); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  return { cv, ctx, w, h, k, clear() { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore(); return this; } };
}
const _scratch = {};
const scratch = (name, w, h) => (_scratch[name] = _scratch[name] || surface(w, h)).clear();
const blit = (ctx, s, x = 0, y = 0, a = 1, op = 'source-over') => { ctx.save(); ctx.globalAlpha *= a; ctx.globalCompositeOperation = op; ctx.drawImage(s.cv, x, y, s.w, s.h); ctx.restore(); };

// Runs a native filter over a whole surface.
function filter(s, fn) {
  const c = s.ctx, w = s.cv.width, h = s.cv.height;
  const im = c.getImageData(0, 0, w, h), b = Buffer.from(im.data.buffer, im.data.byteOffset, im.data.length);
  const r = fn(b, w, h) || b;
  if (r !== b) b.set(r);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.putImageData(im, 0, 0); c.restore();
}
const boil = (s, amp, scale, seed) => filter(s, (b, w, h) => { const o = Buffer.allocUnsafe(b.length); C.displace(b, o, w, h, amp * S, scale * S, seed); return o; });

// Tiling textures, built once per process.
const _tex = {};
function tex(name, w, h, fn) {
  if (_tex[name]) return _tex[name];
  const cv = createCanvas(w, h), c = cv.getContext('2d'), im = c.createImageData(w, h), b = Buffer.from(im.data.buffer);
  fn(b, w, h); c.putImageData(im, 0, 0);
  return (_tex[name] = { cv, w, h, buf: b });
}
const paper = (name, col, cloud = 14, tooth = 10, fibre = 1, seed = 1, sz = 1024) => tex(name, sz, sz, (b, w, h) => C.tex_paper(b, w, h, num(col), cloud, tooth, fibre, seed));
const fbmTex = (name, sz, cells, oct, gain, seed, mid = 128, amp = 128) => tex(name, sz, sz, (b, w, h) => C.tex_fbm(b, w, h, cells, cells, oct, gain, seed, mid, amp, 0, 0));
const cloudTex = (name, sz, cells, oct, gain, seed, mid, amp, col) => tex(name, sz, sz, (b, w, h) => C.tex_fbm(b, w, h, cells, cells, oct, gain, seed, mid, amp, 1, num(col)));
const relief = (name, sz, cells, oct, gain, seed, lo, hi, bump = 9, tone = 1.2) => tex(name, sz, sz, (b, w, h) => C.tex_relief(b, w, h, cells, oct, gain, seed, num(lo), num(hi), bump, tone));
// Tiles a texture over a rectangle; ox/oy scroll it with the world.
function tile(ctx, t, ox = 0, oy = 0, { k = 1, a = 1, op = 'source-over', x = 0, y = 0, w = W, h = H } = {}) {
  // a repeating pattern, so blend modes never double up along tile seams
  const tw = t.w * k, th = t.h * k, px = x - U.mod(ox, tw), py = y - U.mod(oy, th);
  ctx.save(); ctx.globalAlpha *= a; ctx.globalCompositeOperation = op; ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(px, py); ctx.scale(k, k); ctx.fillStyle = t.pat || (t.pat = ctx.createPattern(t.cv, 'repeat')); ctx.fillRect(0, 0, (w + tw) / k, (h + th) / k); ctx.restore();
}

// ---------- paths ----------
// Catmull-Rom through points, as a list of dense samples or a Path2D.
function spline(p, closed = false, seg = 8, ten = .5) {
  const n = p.length, o = []; if (n < 3) return p.slice();
  const at = i => (closed ? p[U.mod(i, n)] : p[clamp(i, 0, n - 1)]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    const sg = Math.min(48, Math.max(seg > 0 ? Math.min(seg, 8) : 3, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 7)));
    for (let k = 0; k < sg; k++) { const t = k / sg, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(j => { const m0 = (c[j] - a[j]) * ten, m1 = (d[j] - b[j]) * ten; return (2 * t3 - 3 * t2 + 1) * b[j] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[j] + (t3 - t2) * m1; })); }
  }
  if (!closed) o.push(p[n - 1]);
  return o;
}
function poly(p, closed = true) { const q = new Path2D(); p.forEach((v, i) => (i ? q.lineTo(v[0], v[1]) : q.moveTo(v[0], v[1]))); if (closed) q.closePath(); return q; }
const blob = (p, seg = 8, ten = .5) => poly(spline(p, true, seg, ten));
const curve = (p, seg = 8) => poly(spline(p, false, seg), false);
const ell = (x, y, rx, ry = rx, a = 0) => { const q = new Path2D(); q.ellipse(x, y, Math.max(.01, rx), Math.max(.01, ry), a, 0, TAU); return q; };
const join = (...ps) => { const q = new Path2D(); for (const p of ps) q.addPath(p); return q; };

// Outline of a tube along a centreline with varying half-widths [left,right] or a single number.
function tube(c, w, { cap0 = 1, cap1 = 1 } = {}) {
  const n = c.length, L = [], R = [];
  const wa = i => { const f = i / (n - 1) * (w.length - 1), a = Math.floor(f), b = Math.min(w.length - 1, a + 1), u = f - a, s = u * u * (3 - 2 * u); const g = (z, k) => (Array.isArray(z) ? z[k] : z); return [lerp(g(w[a], 0), g(w[b], 0), s), lerp(g(w[a], 1), g(w[b], 1), s)]; };
  for (let i = 0; i < n; i++) {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l, [wl, wr] = wa(i);
    L.push([c[i][0] + nx * wl, c[i][1] + ny * wl]); R.push([c[i][0] - nx * wr, c[i][1] - ny * wr]);
  }
  const cap = (from, to, k) => { const o = [], N = Math.max(6, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 4)); const mx = (from[0] + to[0]) / 2, my = (from[1] + to[1]) / 2, r = Math.hypot(to[0] - from[0], to[1] - from[1]) / 2, a = Math.atan2(from[1] - my, from[0] - mx); for (let i = 1; i < N; i++) { const t = a + Math.PI * i / N; const ux = Math.cos(a + Math.PI / 2), uy = Math.sin(a + Math.PI / 2), px = Math.cos(t) * r, py = Math.sin(t) * r, d = px * ux + py * uy; o.push([mx + px + ux * d * (k - 1), my + py + uy * d * (k - 1)]); } return o; };
  return [...L, ...cap(L[n - 1], R[n - 1], cap1), ...R.reverse(), ...cap(R[n - 1], L[0], cap0)];
}
// Two-bone limb with a softly rounded joint.
function limb(a, b, c, w, r = .38, seg = 0, caps) {
  seg = seg || Math.max(7, Math.ceil((Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / 16));
  const p = [a], m1 = [lerp(b[0], a[0], r), lerp(b[1], a[1], r)], m2 = [lerp(b[0], c[0], r), lerp(b[1], c[1], r)];
  for (let i = 1; i < seg; i++) p.push([lerp(a[0], m1[0], i / seg), lerp(a[1], m1[1], i / seg)]);
  for (let i = 0; i <= seg; i++) { const t = i / seg, u = 1 - t; p.push([u * u * m1[0] + 2 * u * t * b[0] + t * t * m2[0], u * u * m1[1] + 2 * u * t * b[1] + t * t * m2[1]]); }
  for (let i = 1; i <= seg; i++) p.push([lerp(m2[0], c[0], i / seg), lerp(m2[1], c[1], i / seg)]);
  return tube(p, w, caps);
}
// Pressure-sensitive brush line. prof: half-width multiplier along 0..1.
const TAPER = t => Math.sin(Math.PI * Math.pow(t, .8)) ** .55;
function stroke(pts, w, { seg = 8, prof = TAPER, wob = 0, seed = 1, closed = false } = {}) {
  const c = spline(pts, closed, seg), n = c.length;
  const ws = c.map((_, i) => Math.max(.12, w * prof(i / (n - 1)) * (1 + wob * noise1(i * .55, seed)))), cc = wob ? c.map((v, i) => [v[0] + noise1(i * .3, seed + 9) * w * wob, v[1] + noise1(i * .3, seed + 19) * w * wob]) : c;
  return poly(tube(cc, ws, { cap0: .6, cap1: .6 }));
}
const brush = (ctx, pts, w, col, o) => { ctx.fillStyle = col; ctx.fill(stroke(pts, w, o)); };
// Parallel hatching clipped to a shape.
function hatch(ctx, p, box, { ang = .8, sp = 7, w = 1.1, col = '#000', wob = 1.5, seed = 1, a = 1, broken = .12 } = {}) {
  ctx.save(); ctx.clip(p); ctx.globalAlpha *= a; ctx.strokeStyle = col; ctx.lineWidth = w;
  const [x0, y0, x1, y1] = box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = Math.hypot(x1 - x0, y1 - y0) / 2, c = Math.cos(ang), s = Math.sin(ang);
  ctx.beginPath();
  for (let d = -r, i = 0; d < r; d += sp, i++) { const j = noise1(i * .7, seed) * wob; let on = false; for (let q = -r; q <= r; q += 14) { const e = d + j + noise1(q * .03 + i, seed + 3) * wob, x = cx + q * c - e * s, y = cy + q * s + e * c; if (hash(i * 131 + Math.round(q / 14), seed) < broken) { on = false; continue; } on ? ctx.lineTo(x, y) : ctx.moveTo(x, y); on = true; } }
  ctx.stroke(); ctx.restore();
}
const bbox = p => p.reduce((b, v) => [Math.min(b[0], v[0]), Math.min(b[1], v[1]), Math.max(b[2], v[0]), Math.max(b[3], v[1])], [1e9, 1e9, -1e9, -1e9]);

const lg = (ctx, x0, y0, x1, y1, st) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); st.forEach(([p, c]) => g.addColorStop(p, c)); return g; };
const rg = (ctx, x, y, r, st, r0 = 0) => { const g = ctx.createRadialGradient(x, y, r0, x, y, r); st.forEach(([p, c]) => g.addColorStop(p, c)); return g; };

// ---------- type ----------
function text(ctx, s, x, y, size, font, col, { align = 'left', base = 'alphabetic', track = 0, stroke: st, sw = 4, rot = 0, a = 1 } = {}) {
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.font = `${size}px ${font}`; ctx.textBaseline = base; ctx.textAlign = 'left';
  const ch = track ? [...s] : [s], ws = ch.map(c => ctx.measureText(c).width + track), tw = ws.reduce((p, q) => p + q, 0) - track;
  let px = align === 'center' ? -tw / 2 : align === 'right' ? -tw : 0;
  ch.forEach((c, i) => { if (st) { ctx.strokeStyle = st; ctx.lineWidth = sw; ctx.lineJoin = 'round'; ctx.strokeText(c, px, 0); } if (col) { ctx.fillStyle = col; ctx.fillText(c, px, 0); } px += ws[i]; });
  ctx.restore(); return tw;
}
const measure = (ctx, s, size, font, track = 0) => { ctx.save(); ctx.font = `${size}px ${font}`; const w = [...s].reduce((p, c) => p + ctx.measureText(c).width + track, 0) - track; ctx.restore(); return w; };

module.exports = { S, W, H, PW, PH, ROOT, C, num, surface, scratch, blit, filter, boil, tex, paper, fbmTex, cloudTex, relief, tile, spline, poly, blob, curve, ell, join, tube, limb, TAPER, stroke, brush, hatch, bbox, lg, rg, text, measure, createCanvas, Path2D, loadImage, ImageData };

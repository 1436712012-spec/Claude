'use strict';
// Set building: planes at true depths around the walker, all sharing one horizon, plus figures with light on them.
const G = require('../core/gfx'), U = require('../core/util'), Air = require('./air'), ST = require('./styles'), B = require('./figure');
const { W, H, S } = G, { clamp, lerp, rgba } = U, AX = 800, GY = 880;
function view(c, e, { hz = 610, d0 = 1400 } = {}) {
  const z = e.cam.z, frame = fn => { c.save(); if (e.cam.r) { c.translate(AX, e.gy); c.rotate(e.cam.r); c.translate(-AX, -e.gy); } c.translate(AX, e.gy); c.scale(z, z); c.translate(-AX, -GY); fn(c); c.restore(); }, yAt = p => hz + (GY - hz) * p;
  const V = { c, z, hz, d0, e, frame, yAt,
    // plane: drawing units are film pixels as seen at zoom 1, y = 0 on the ground at that depth
    plane: (p, fn, dx = 0) => frame(() => { c.translate(AX - e.camL * p + dx, yAt(p)); fn(c); }),
    // deep: drawing units are the walker's own, shrunk by distance
    deep: (p, fn) => frame(() => { c.translate(AX, yAt(p)); c.scale(p, p); c.translate(-e.camL, 0); fn(c); }),
    // painted strip: draw(c, x0, x1) in plane units, remembered on disk
    strip(name, p, y0, y1, draw, { brush = 4, q = 8, an = 1, k = S, x0 = -AX - 1500 * p - 60, x1 = (e.len + 800) * p + W - AX + 60, blur = 0, a = 1, op, dx = 0, dy = 0, sh = 0, dep = '' } = {}) {
      const key = e.era.id + '-' + name, s = V.keep(key, () => Air.plate(key, x1 - x0, y1 - y0, (q0, sf) => { q0.translate(-x0, -y0); draw(q0, x0, x1); if (blur) { const t = G.surface(x1 - x0, y1 - y0, k); t.ctx.save(); t.ctx.setTransform(1, 0, 0, 1, 0, 0); t.ctx.filter = `blur(${blur * k}px)`; t.ctx.drawImage(sf.cv, 0, 0); t.ctx.restore(); sf.clear(); sf.ctx.save(); sf.ctx.setTransform(1, 0, 0, 1, 0, 0); sf.ctx.drawImage(t.cv, 0, 0); sf.ctx.restore(); } }, { k, brush, q, an, dep: dep + draw.toString() + [x0, x1, y0, y1, blur] }));
      V.plane(p, () => { if (sh) c.transform(1, 0, sh, 1, 0, 0); c.globalAlpha *= a; if (op) c.globalCompositeOperation = op; c.drawImage(s.cv, x0 + dx, y0 + dy, s.w, s.h); }); },
    keep: (key, fn) => STORE[key] || (STORE[key] = fn()),
    floor(name, tw, th, draw, { tk = .5, v0 = 300, fog = '#ffffff', fogk = 0, camx = e.camL, brush = 3, far = .02 } = {}) { const key = e.era.id + '-' + name, g = V.keep(key, () => Air.ground(key, tw, th, draw, { brush, dep: draw.toString() })); return b => Air.L.floor3(b.b, b.w, b.h, S, g.buf, g.w, g.h, hz, GY, AX, camx, d0, tk, v0, z, e.gy, fogk, Air.num(fog), far); },
    // run native passes on the whole picture
    pix(...fns) { const s = V.surf, b = Air.bytes(s); for (const f of fns) if (f) f(b); Air.put(s, b.im); },
  }; return V;
}
const STORE = {}; const flush = keep => { for (const k in STORE) if (!keep.some(id => k.startsWith(id + '-'))) delete STORE[k]; };
// Everything alive is drawn on its own sheet first, so that light can fall on it as one body.
// lights: tint (multiply gradient), dapple(c) painted inside the silhouette, rim [colour, width, dx, dy, alpha], shadow on the ground {dx, sy, a, col, blur}
function lit(V, draw, { tint, inside, insideOp = 'overlay', rims = [], shadow, mirror, a = 1, box } = {}) {
  const c = V.c, s = G.scratch('lit'), q = s.ctx, keep = V.c, cut = x => { if (box) { x.beginPath(); x.rect(...box); x.clip(); } }; if (box && (box[0] > W || box[0] + box[2] < 0)) return; c.save(); cut(c); q.save(); cut(q); V.c = q; const V2 = view(q, V.e, { hz: V.hz, d0: V.d0 }); draw(q, V2); V.c = keep; q.restore(); const k = V.z;
  if (shadow) { const t = G.scratch('sil'), d = t.ctx; d.save(); cut(d); d.drawImage(s.cv, 0, 0, W, H); d.save(); d.globalCompositeOperation = 'source-in'; d.fillStyle = shadow.col || '#1c1838'; d.fillRect(0, 0, W, H); d.restore(); d.restore(); c.save(); const gy = V.e.gy + (shadow.dy || 0) * k, x0 = AX; c.globalAlpha = shadow.a == null ? .4 : shadow.a; c.globalCompositeOperation = 'multiply'; if (shadow.blur) c.filter = `blur(${shadow.blur * S}px)`; c.transform(1, 0, shadow.dx, -shadow.sy, -shadow.dx * gy, gy * (1 + shadow.sy)); c.drawImage(t.cv, 0, 0, W, H); c.restore(); }
  if (mirror) { c.save(); const gy = V.e.gy + (mirror.dy || 0) * k; c.globalAlpha = mirror.a == null ? .4 : mirror.a; if (mirror.blur) c.filter = `blur(${mirror.blur * S}px)`; c.transform(1, 0, 0, -(mirror.sy || 1), 0, gy * (1 + (mirror.sy || 1))); c.drawImage(s.cv, 0, 0, W, H); c.restore(); }
  q.save(); q.globalCompositeOperation = 'source-atop'; if (tint) { q.save(); q.globalCompositeOperation = 'multiply'; const t = G.scratch('mask'), d = t.ctx; d.drawImage(s.cv, 0, 0, W, H); d.globalCompositeOperation = 'source-in'; d.fillStyle = typeof tint === 'function' ? tint(d) : tint; d.fillRect(0, 0, W, H); d.globalCompositeOperation = 'source-over'; q.drawImage(t.cv, 0, 0, W, H); q.restore(); } q.restore();
  if (inside) { const t = G.scratch('mask'), d = t.ctx; d.save(); cut(d); inside(d, V2); d.globalAlpha = 1; d.globalCompositeOperation = 'destination-in'; d.drawImage(s.cv, 0, 0, W, H); d.restore(); q.save(); q.globalCompositeOperation = insideOp; q.drawImage(t.cv, 0, 0, W, H); q.restore(); }
  for (const [col, w, dx, dy, al] of rims) { const t = G.scratch('mask'), d = t.ctx; d.save(); cut(d); d.drawImage(s.cv, 0, 0, W, H); d.globalCompositeOperation = 'destination-out'; d.filter = `blur(${w * .5 * k * S}px)`; d.drawImage(s.cv, dx * w * k, dy * w * k, W, H); d.filter = 'none'; d.globalCompositeOperation = 'source-in'; d.fillStyle = col; d.fillRect(0, 0, W, H); d.restore(); q.save(); q.globalCompositeOperation = 'source-atop'; q.globalAlpha = al; q.drawImage(t.cv, 0, 0, W, H); q.restore(); }
  c.save(); c.globalAlpha *= a; c.drawImage(s.cv, 0, 0, W, H); c.restore(); c.restore();
}
module.exports = { view, lit, flush, AX, GY, STORE };

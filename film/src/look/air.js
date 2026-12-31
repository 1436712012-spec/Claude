'use strict';
// Bindings for native/light.c, plus a disk cache for painted scenery (painting is slow, looking at it is not).
const path = require('path'), fs = require('fs'), crypto = require('crypto'), koffi = require('koffi');
const G = require('../core/gfx'), U = require('../core/util');
const { S, W, H, num } = G, { clamp, lerp } = U;
const lib = koffi.load(path.join(G.ROOT, 'native/liblight.so')), L = {};
for (const sig of ['void paint(uint8_t*,int,int,float,float,float)', 'void mips(uint8_t*,int,int,uint8_t*)', 'void floor3(uint8_t*,int,int,float,uint8_t*,int,int,float,float,float,float,float,float,float,float,float,float,uint32_t,float)', 'void rays(uint8_t*,int,int,float,float,float,float,float,uint32_t,float,float)', 'void cumulus(uint8_t*,int,int,float*,int,float,float,float,float,uint32_t,uint32_t,uint32_t,uint32_t,float)', 'void tone(uint8_t*,int,int,uint8_t*,float)', 'void bleed(uint8_t*,uint8_t*,int,int,float,float,float,float,float,float,uint32_t,float,uint32_t)', 'void wet(uint8_t*,int,int,float,float,float,float,float,float,uint32_t)']) { const n = sig.match(/void (\w+)/)[1]; L[n] = lib.func(sig); }
const bytes = s => { const im = s.ctx.getImageData(0, 0, s.cv.width, s.cv.height); return { im, b: Buffer.from(im.data.buffer, im.data.byteOffset, im.data.length), w: s.cv.width, h: s.cv.height }; };
const put = (s, im) => { s.ctx.save(); s.ctx.setTransform(1, 0, 0, 1, 0, 0); s.ctx.putImageData(im, 0, 0); s.ctx.restore(); };
const brushwork = (s, r = 4, q = 8, an = 1) => { const z = bytes(s); L.paint(z.b, z.w, z.h, r * s.k, q, an); put(s, z.im); return s; };
const DIR = path.join(G.ROOT, 'out/cache'), REV = 1;
// A painted surface remembered on disk. draw(ctx, s) paints in film units; the key follows the drawing code itself.
function plate(name, w, h, draw, { k = S, brush = 0, q = 8, an = 1, dep = '' } = {}) {
  const key = name.replace(/\W/g, '_') + '-' + crypto.createHash('md5').update([REV, w, h, k, brush, q, an, dep, draw.toString()].join('|')).digest('hex').slice(0, 10), f = path.join(DIR, key + '.png'), s = G.surface(w, h, k);
  if (fs.existsSync(f)) { const im = new (require('@napi-rs/canvas').Image)(); im.src = fs.readFileSync(f); s.ctx.save(); s.ctx.setTransform(1, 0, 0, 1, 0, 0); s.ctx.drawImage(im, 0, 0); s.ctx.restore(); return s; }
  draw(s.ctx, s); if (brush) brushwork(s, brush, q, an); fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(f + '.' + process.pid, s.cv.toBuffer('image/png')); fs.renameSync(f + '.' + process.pid, f); return s;
}
// print curve: lift / gamma / gain per channel plus a gentle S
function curve({ lift = [0, 0, 0], gain = [1, 1, 1], gamma = [1, 1, 1], s = .25 } = {}) { const b = Buffer.alloc(768); for (let c = 0; c < 3; c++) for (let i = 0; i < 256; i++) { let x = i / 255; x = Math.pow(x, 1 / gamma[c]); x = lerp(x, x * x * (3 - 2 * x), s); b[c * 256 + i] = clamp(Math.round((lift[c] + x * (gain[c] - lift[c])) * 255), 0, 255); } return b; }
const ground = (name, tw, th, draw, o = {}) => { const s = plate(name, tw, th, draw, { k: 1, ...o }), z = bytes(s), buf = Buffer.alloc(Math.ceil(z.b.length * 1.34) + 64); L.mips(z.b, tw, th, buf); return { buf, w: tw, h: th }; };
module.exports = { L, bytes, put, brushwork, plate, curve, ground, num };

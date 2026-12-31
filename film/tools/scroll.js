// node tools/scroll.js OUT.jpg — the whole road as one long painting: six moments of the film, brushed into each other
process.env.FILM_SCALE = process.env.FILM_SCALE || '1';
const fs = require('fs'), G = require('../src/core/gfx'), K = require('../src/gallery/kit'), I = require('../src/gallery'), { label } = require('../src/gallery/bits');
// [picture, second, window of the frame that is shown, how the seam before it is brushed]
const AT = [['jungle', 3.02, 470, 1330], ['harvest', 6.98, 560, 1420], ['wave', 11.56, 520, 1400, { swirl: 1.6 }], ['wheat', 15.95, 520, 1400, { swirl: 2.2 }], ['lane', 20.72, 400, 1420, { swirl: 1.4 }], ['night', 26.3, 420, 1440, { swirl: .8 }]];
const SPREAD = +(process.argv[3] || .2), LAG = .05, s = G.S, TW = AT.reduce((a, q) => a + q[3] - q[2], 0), out = G.surface(TW, K.H, s), page = AT.map(([id, t], i) => I.scene(I.SC.find(q => q.id === id), t, G.surface(K.W, K.H, s)));
let X = 0; const xs = AT.map(q => { const a = X; X += q[3] - q[2]; return a; });
AT.forEach((q, i) => { out.ctx.save(); out.ctx.beginPath(); out.ctx.rect(xs[i], 0, q[3] - q[2] + 1, K.H); out.ctx.clip(); out.ctx.drawImage(page[i].cv, xs[i] - q[2], 0, K.W, K.H); out.ctx.restore(); });
// every seam: both pictures moved so that they meet in the middle of a page, then painted over as far as that middle.
// the order of the strokes says how far that is, and how wide the ragged edge runs to either side
function front(seed, o) {
  const [m, f] = K.strokes(seed, o), w = 960, h = 540, col = x => { const v = []; for (let y = 0; y < h; y += 3) for (let d = -20; d <= 20; d += 5) v.push(m[0][y * w + x + d]); return v.sort((a, b) => a - b)[v.length >> 1]; }, thr = col(480), share = (q, x, th) => { let n = 0; for (let y = 0; y < h; y++) n += q[0][y * w + x] < th; return n / h; };
  let a = 480, b = 480; while (a > 2 && share(m, a, thr) > .001) a--; while (b < 957 && (share(m, b, thr) < .999 || share(f, b, thr - LAG) < .999)) b++; return { p: (thr + .03) / (1.06 + LAG), a: a * 2 - 40, b: b * 2 + 40 };
}
for (let i = 1; i < AT.length; i++) {
  const A = G.surface(K.W, K.H, s), B = G.surface(K.W, K.H, s), c = K.W / 2, p = AT[i - 1], q = AT[i], o = { spread: SPREAD, ...(q[4] || {}) }, f = front(20 + i, o); A.ctx.drawImage(page[i - 1].cv, c - p[3], 0, K.W, K.H); B.ctx.drawImage(page[i].cv, c - q[2], 0, K.W, K.H);
  K.repaint(A, B, f.p, 20 + i, { ...o, lag: LAG }); console.log(q[0], 'p', f.p.toFixed(3), 'edge', f.a - c, f.b - c); out.ctx.drawImage(A.cv, f.a * s, 0, (f.b - f.a) * s, K.H * s, xs[i] - c + f.a, 0, f.b - f.a, K.H);
}
AT.forEach((q, i) => label(out.ctx, I.SC[i].m.card[0], I.SC[i].m.card[1].split('，')[0], { x: xs[i] + (i ? 130 : 48) }));
fs.writeFileSync(process.argv[2], out.cv.toBuffer(process.argv[2].endsWith('.png') ? 'image/png' : 'image/jpeg', 92)); console.log(TW, K.H, process.argv[2]);

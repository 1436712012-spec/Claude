// node tools/cover.js OUT.jpg back|walk wide|tall — two covers, each lying down and standing up; everything redrawn for the cover, no film stills
process.env.FILM_SCALE = '2';
const fs = require('fs'), U = require('../src/core/util'), G = require('../src/core/gfx'), R = require('../src/core/rig'), K = require('../src/gallery/kit'), S = require('../src/gallery/star'), bits = require('../src/gallery/bits'), F = require('../src/gallery/folk');
const [, , OUT, WHICH = 'back', SHAPE = 'wide'] = process.argv, back = WHICH === 'back', wide = SHAPE === 'wide';
// the pictures without him: he is drawn again, large. On the march nobody else gets in the way either
bits.him = () => {}; if (!back || !wide) { const one = F.one, off = G.surface(10, 10, 1).ctx; F.one = (c, ...a) => one(off, ...a); }
const M = require('../src/gallery/walk'), { WEAR } = require('../src/gallery/wear'), I = require('../src/gallery'), { nana } = bits, INK = '#2a120c';
const W = wide ? 1920 : 1080, H = wide ? 1080 : 1440, Z = H / K.H, out = G.surface(W, H, 2), c = out.ctx;
const page = (id, t) => I.scene(I.SC.find(q => q.id === id), t, G.surface(K.W, K.H, 2));
const phone = (q, a) => { q.save(); q.translate(a.ha[0] + 17, a.ha[1] - 27); q.rotate(.3); const b = new G.Path2D(); b.roundRect(-22, -40, 44, 80, 8); q.strokeStyle = INK; q.lineWidth = 7; q.stroke(b); q.fillStyle = '#23222e'; q.fill(b); q.fillStyle = G.lg(q, 0, -34, 0, 34, [[0, '#f4fdff'], [1, '#a9dcff']]); q.fillRect(-17, -34, 34, 68); q.fillStyle = '#ff6a88'; q.fillRect(-12, -26, 24, 19); q.fillStyle = '#ffd25a'; q.fillRect(-12, -2, 11, 11); q.fillStyle = '#59c5a0'; q.fillRect(1, -2, 11, 11); q.restore(); };
const HOLD = { ape: (q, a) => nana(q, a.ha[0] + 16, a.ha[1] - 24, 38, -.5), now: phone }, LIT = { tint: ['#fffaf0', '#d9cfe0'], rim: ['#fff2c0', 5, -5, .95, .5], halo: .5, haloC: '#160c18', edge: 4 };
function hero(id, x, y, z, k, face, t, act = {}, lit = {}) {
  const Wr = WEAR[id], e = Wr.e == null ? 1 : Wr.e, P = R.solve(t, S.body(e), R.pace(M.V / k, 2, -M.V / k * t, 0), { ...S.GAIT, lift: 34, ...(e < .5 ? { lean: 10, hunch: 6 } : {}), ...(act.g || {}) }, { head: { yaw: 42, pitch: 0, ...(act.head || {}) }, hands: act.hand ? { R: { p: act.hand, pose: 'fist', w: 1, a: -40 } } : {} });
  c.save(); c.translate(x, y); c.scale(z, z); if (!lit.clean) K.shadow(c, 4, 4, 130 * k, .5); K.cast(c, [-380, -640, 760, 760], q => { q.scale(k, k); S.draw(q, P, S.FACE[face], Wr, { t, gaze: act.gaze || [.5, 0], blink: 1, ...(act.hand && HOLD[id] ? { hold: { R: { under: HOLD[id] } } } : {}) }); }, { ...LIT, ...lit, ...(lit.clean ? { halo: 0 } : {}), name: 'cover' }); c.restore(); return [x + P.arms.R.ha[0] * k * z, y + P.arms.R.ha[1] * k * z];
}
/** pictures side by side, every seam brushed: the same trick as the film */
function road(list, xs) {
  const col = (m, x) => { const v = []; for (let y = 0; y < 540; y += 3) v.push(m[0][y * 960 + x]); return v.sort((a, b) => a - b)[90]; }; let A = null;
  list.forEach(([pg, x0, swirl], i) => { const L = xs[i], B = G.surface(W, H, 2); B.ctx.fillStyle = '#3a3040'; B.ctx.fillRect(0, 0, W, H); B.ctx.drawImage(pg.cv, L - x0 * Z, 0, K.W * Z, H); if (!i) { A = B; return; } const o = { spread: back ? .2 : .07, size: back ? 1 : .7, swirl }, [m] = K.strokes(40 + i, o); K.repaint(A, B, (col(m, Math.round(L / W * 960)) + .03) / 1.11, 40 + i, { ...o, lag: .05 }); }); c.drawImage(A.cv, 0, 0, W, H);
}
/** big letters: ink round the outside, a paper edge, then colour */
function title(s, x, y, size, col, o = {}) {
  const chars = [...s], font = `${size}px ${o.font || 'FHuangYou'}`; c.save(); c.font = font; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; const w = chars.map(q => c.measureText(q).width + (o.track || 0)), all = w.reduce((a, b) => a + b, 0); let X = (o.left ? x : x - all / 2); const at = w.map(v => { X += v; return X - v / 2; });
  const each = f => chars.forEach((q, i) => { c.save(); c.translate(at[i], y + (o.dy ? o.dy(i, chars.length) : 0)); c.rotate(o.rot ? o.rot(i, chars.length) : 0); f(q); c.restore(); });
  each(q => { c.shadowColor = 'rgba(10,4,14,.65)'; c.shadowBlur = size * .16; c.shadowOffsetY = size * .09; c.strokeStyle = INK; c.lineWidth = size * .2; c.strokeText(q, 0, 0); }); each(q => { c.fillStyle = INK; c.fillText(q, 0, size * .055); c.strokeStyle = INK; c.lineWidth = size * .2; c.strokeText(q, 0, size * .045); }); each(q => { c.fillStyle = G.lg(c, 0, -size * .85, 0, size * .1, o.gold && q === o.gold[o.gi || 0] ? (o.gi = (o.gi || 0) + 1, GOLD) : col); c.fillText(q, 0, 0); }); c.restore(); return all;
}
const CREAM = [[0, '#ffffff'], [1, '#ffe9b8']], GOLD = [[0, '#fff27a'], [1, '#ffae1f']];
function strip(s, x, y, size, r = 0) { c.save(); c.translate(x, y); c.rotate(r); c.font = `${size}px FSansBlack`; const w = c.measureText(s).width + size * 1.3; c.shadowColor = 'rgba(10,4,14,.5)'; c.shadowBlur = 18; c.shadowOffsetY = 7; c.fillStyle = '#d8342a'; c.beginPath(); c.moveTo(-w / 2, -size * .82); c.lineTo(w / 2 + 10, -size * .92); c.lineTo(w / 2 - 6, size * .74); c.lineTo(-w / 2 - 12, size * .84); c.fill(); c.shadowColor = 'transparent'; c.fillStyle = '#fffaf0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 0, -size * .04); c.restore(); }
const veil = (a, b) => { c.fillStyle = G.lg(c, 0, 0, 0, H * .46, [[0, `rgba(14,8,30,${a})`], [1, 'rgba(14,8,30,0)']]); c.fillRect(0, 0, W, H * .46); c.fillStyle = G.lg(c, 0, H * .78, 0, H, [[0, 'rgba(14,8,30,0)'], [1, `rgba(14,8,30,${b})`]]); c.fillRect(0, H * .78, W, H); };

if (back) { // the same stoop, sixty million years apart
  road([[page('jungle', .6), wide ? 60 : 330, 1], [page('night', 26.4), wide ? 500 : 560, .8]], [0, W * .5]); veil(.62, .45);
  const z = wide ? 1.12 : 1.16, y = wide ? 1052 : 1370, G1 = { hunch: 16, lean: 12, arm: 8 }, k = 1.36;
  let hx, hy; for (const clean of [false, true]) { // everybody's shadow first, then everybody
  hero('ape', W * (wide ? .26 : .24), y, z * 1.12, k, 'love', .62, { hand: [84, 26], gaze: [.8, .8], head: { pitch: 14 }, g: G1 }, { clean });
  [hx, hy] = hero('now', W * (wide ? .7 : .71), y, z * 1.06, k, 'tired', .62, { hand: [92, 44], gaze: [.8, .9], head: { pitch: 16 }, g: G1 }, { rim: ['#8fe0ff', 5, -4, .95, .5], clean }); }
  c.save(); c.globalCompositeOperation = 'screen'; c.fillStyle = G.rg(c, hx + 20, hy - 50, 210, [[0, 'rgba(150,215,255,.6)'], [.4, 'rgba(150,215,255,.2)'], [1, 'rgba(150,215,255,0)']]); c.fillRect(hx - 200, hy - 270, 440, 440); c.restore();
  if (wide) { title('好不容易直起腰', W / 2, 222, 206, CREAM, { track: 6, gold: '直起腰' }); strip('怎么又弯下去了？', W / 2, 330, 66, -.02); } else { title('好不容易', W / 2, 232, 214, CREAM, { track: 4 }); title('直起腰', W / 2, 446, 226, GOLD, { track: 10 }); strip('怎么又弯下去了？', W / 2, 548, 60, -.02); }
} else { // the march, one costume to a picture
  const all = [['jungle', .6, 700, 'ape', 'love', 1], ['harvest', 6.3, 700, 'reaper', 'happy', 1], ['wave', 10.3, 420, 'edo', 'laugh', 1.6], ['wheat', 13, 800, 'steam', 'proud', 2.2], ['lane', 18.4, 880, 'y1985', 'wow', 1.4], ['night', 26.4, 690, 'now', 'tired', .8]], use = wide ? all : [all[0], all[2], all[4], all[5]], n = use.length, w = W / n;
  road(use.map(q => [page(q[0], q[1]), q[2], q[5]]), use.map((q, i) => i * w)); veil(.6, .5);
  for (const clean of [false, true]) use.forEach(([, , , id, face], i) => hero(id, w * (i + .4), H - (wide ? 54 : 90), wide ? 1.13 : 1.02, id === 'ape' ? .98 : 1.02, face, .12 + i * .25, id === 'ape' ? { hand: [84, 26], gaze: [.9, .4] } : id === 'now' ? { hand: [88, 44], gaze: [.8, .9], head: { pitch: 16 }, g: { hunch: 16, lean: 12 } } : {}, { clean }));
  if (wide) { title('走了六千万年', W / 2, 262, 250, GOLD, { track: 10 }); strip('一口气，从猿走到今晚', W / 2, 376, 62, -.015); } else { title('走了', W / 2, 262, 250, CREAM, { track: 10 }); title('六千万年', W / 2, 500, 256, GOLD); strip('一口气，从猿走到今晚', W / 2, 610, 60, -.015); }
}
const fin = G.surface(W, H, wide ? 4 / 3 : 1.5); fin.ctx.imageSmoothingQuality = 'high'; fin.ctx.drawImage(out.cv, 0, 0, W, H); fs.writeFileSync(OUT, fin.cv.toBuffer('image/jpeg', 93)); console.log(OUT, fin.cv.width, fin.cv.height);

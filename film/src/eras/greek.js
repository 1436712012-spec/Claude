'use strict';
// 387 BC, red-figure ware. Plato defines a human being; Diogenes brings a counter-example, plucked.
const U = require('../core/util'), G = require('../core/gfx'), R = require('../core/rig'), A = require('../core/actor'), P = require('../core/props'), D = require('../core/dog'), T = require('../core/stage'), CS = require('../core/costumes'), Q = require('../core/cast'), W = require('../core/wardrobe');
const { TAU, DEG, clamp, lerp, smooth, hump, K, E, rng, noise1, hash, mix, rgba, darken } = U, { ell, poly, spline, stroke, blob, limb } = G;
const F = () => require('../film'), wx = (e, t) => e.at(t);
const BLK = '#14100f', CLAY = '#d9793f', LT = '#eda265', WH = '#f7ead2', PUR = '#8d2f3c';
const BASE = { ink: BLK, lw: 3.6, fine: 2.4, skin: CLAY, skinD: '#c0632f', cel: null, shade: 0, shine: 0, iris: null, hair: BLK, hairD: BLK, hairL: CLAY, blush: '#b8452c', mouth: '#5a1c12', tongue: '#b8452c', teeth: WH, eyeW: WH, pupil: BLK, browC: BLK, noseInk: BLK };
const HERO = CS.costume('greek', { w: WH, r: PUR, b: BLK, gr: '#e9d7b4' }, BASE), OLD = { ...HERO.look, hair: WH, hairD: '#cbb994', browC: WH, hairStyle: 'curly' };
const toga = (col, band) => W.compose(W.skirt(col, 168, { flare: 1.25, folds: 6, up: 20 }), W.top(col, { sleeve: 'none' }), { front(c, p, st) { const s = p.spine[3], h = p.hip; A.mass(c, st, [[stroke([[s[0] - 36, s[1] - 2], [s[0] + 2, s[1] + 22], [s[0] + 32, s[1] + 74], [h[0] + 26, h[1] + 30], [h[0] - 20, h[1] + 96]], 23, { prof: t => .8 + .5 * Math.sin(t * 3) }), band || col]], st.lw * .8); } });
const PLATO = W.compose(toga(CLAY, LT), CS.beard(WH, .55)), PUPIL = W.compose(toga(LT, CLAY)), DIO = W.compose(W.top(CLAY, { sleeve: 'none' }), CS.beard('#b9a88c', .8));
const DOG = D.dogLook({ ink: BLK, lw: 3.2, fur: CLAY, furD: '#b85f30', cream: WH, eyeW: WH });
const THROW = 4.0, LAND = 4.6, LOOK = 6.0;

const meander = (k, x0, x1, y, s, col) => { k.strokeStyle = col; k.lineWidth = s * .17; k.lineJoin = 'miter'; k.lineCap = 'butt'; k.beginPath(); for (let x = Math.floor(x0 / s) * s; x < x1; x += s) { const q = (a, b) => [x + a * s, y + b * s]; k.moveTo(...q(0, .9)); k.lineTo(...q(0, .1)); k.lineTo(...q(.8, .1)); k.lineTo(...q(.8, .7)); k.lineTo(...q(.36, .7)); k.lineTo(...q(.36, .42)); k.lineTo(...q(.56, .42)); k.moveTo(...q(0, .9)); k.lineTo(...q(1, .9)); } k.stroke(); k.lineJoin = k.lineCap = 'round'; };
function runner(c, x, y, s, ph, i) { // the Olympic frieze: they have been running since 776 BC and nobody has won
  c.save(); c.translate(x, y); c.scale(s, s); const a = Math.sin(ph * Math.PI), b = Math.cos(ph * Math.PI), up = -Math.abs(b) * 7; c.fillStyle = CLAY; const limbq = (p, w) => c.fill(stroke(p, w, { prof: t => 1.1 - .45 * t }));
  for (const d of [1, -1]) { limbq([[0, -46 + up], [d * a * 26 + 6, -30 + up - Math.max(0, d * b) * 12], [d * a * 34 - (d * a < 0 ? 16 : 0), -4 - Math.max(0, d * b) * 18]], 6.4); limbq([[6, -82 + up], [d * a * -24 + 4, -70 + up], [d * a * -24 + 20, -88 + up]], 4.6); }
  c.fill(stroke([[8, -88 + up], [2, -66 + up], [0, -44 + up]], 10.5, { prof: t => 1.15 - .3 * t })); c.fill(ell(14, -104 + up, 11, 12)); c.strokeStyle = BLK; c.lineWidth = 2; c.beginPath(); c.moveTo(-3, -78 + up); c.lineTo(8, -70 + up); c.moveTo(15, -106 + up); c.lineTo(19, -106 + up); c.stroke(); c.fillStyle = WH; c.fill(stroke([[5, -113 + up], [14, -117 + up], [24, -110 + up]], 2.4, { prof: () => 1 })); c.restore();
}
function ware(k, x0, x1) {
  k.fillStyle = CLAY; k.fillRect(x0, -806, x1 - x0, 7); k.fillRect(x0, -790, x1 - x0, 3); k.fillRect(x0, -660, x1 - x0, 7); k.fillRect(x0, -646, x1 - x0, 3); for (let x = Math.floor(x0 / 34) * 34; x < x1; x += 34) { k.fillStyle = CLAY; k.fill(blob([[x + 4, -812], [x + 30, -812], [x + 27, -846], [x + 17, -858], [x + 7, -846]], 4)); k.fillStyle = BLK; k.fill(blob([[x + 11, -814], [x + 23, -814], [x + 21, -838], [x + 17, -844], [x + 13, -838]], 4)); }
  k.fillStyle = CLAY; k.fillRect(x0, 5, x1 - x0, 7); k.fillRect(x0, 78, x1 - x0, 5); k.fillRect(x0, 92, x1 - x0, 200); meander(k, x0, x1, 21, 48, CLAY); k.fillStyle = BLK; for (let x = Math.floor(x0 / 120) * 120; x < x1; x += 120) { for (let i = -3; i < 4; i++) { const a = i * .38 - Math.PI / 2; k.fill(stroke([[x + 60, 186], [x + 60 + Math.cos(a) * 34, 176 + Math.sin(a) * 38], [x + 60 + Math.cos(a) * 52, 170 + Math.sin(a) * 58]], 8, { prof: t => .4 + 1.1 * Math.sin(t * 2.4) })); } k.lineWidth = 5; k.strokeStyle = BLK; k.beginPath(); k.arc(x, 176, 24, 0, Math.PI, true); k.stroke(); }
}
function agora(k, x0, x1) { // a colonnade and an olive tree, one brush, no shading
  const col = '#7d4526', dk = '#4a2a1b'; for (let x = Math.floor(x0 / 1500) * 1500 + 260; x < x1; x += 1500) { k.fillStyle = dk; k.strokeStyle = col; k.lineWidth = 4; const r0 = poly([[x - 60, -470], [x + 330, -590], [x + 720, -470], [x + 720, -440], [x - 60, -440]]); k.fill(r0); k.stroke(r0); k.stroke(poly([[x + 30, -482], [x + 330, -572], [x + 630, -482]])); for (let i = 0; i < 6; i++) { const cx = x + i * 132; k.beginPath(); k.rect(cx - 34, -440, 68, 16); k.rect(cx - 26, -14, 52, 18); k.stroke(); const s = poly([[cx - 20, -424], [cx + 20, -424], [cx + 25, -14], [cx - 25, -14]]); k.stroke(s); k.lineWidth = 2; k.beginPath(); for (let j = -2; j < 3; j++) { k.moveTo(cx + j * 7, -420); k.lineTo(cx + j * 9, -16); } k.stroke(); k.lineWidth = 4; } }
  const r = rng(4); for (let x = Math.floor(x0 / 1500) * 1500 + 1240; x < x1; x += 1500) { k.fillStyle = col; k.fill(stroke([[x, 4], [x - 14, -120], [x + 16, -230], [x + 4, -330]], 17, { prof: t => 1.2 - .6 * t })); for (let i = 0; i < 74; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 170, lx = x + Math.cos(a) * d * 1.05, ly = -390 + Math.sin(a) * d * .7; k.save(); k.translate(lx, ly); k.rotate(r() * TAU); k.fill(ell(0, 0, 20, 6)); if (i % 7 === 0) { k.fillStyle = dk; k.fill(ell(8, 9, 6)); k.fillStyle = col; } k.restore(); } }
}

module.exports = {
  margin: 60,
  speed: [[0, 285], [3.6, 262], [4.6, 235], [6.6, 235], [8, 285]],
  cam: lt => ({ z: K(lt, [[0, 1], [3.4, 1.03], [5.6, 1.1], [7, 1.06], [8, 1]]), oy: K(lt, [[0, 0], [3.6, 6], [5.6, 24], [8, 0]]), ox: K(lt, [[0, 60], [2.4, 110], [3.8, 90], [4.8, -40], [6.8, -40], [8, 60]]) }),
  act(lt) {
    const th = lt > 1.4 && lt < 3.8 ? gate(lt, 1.5, 3.7) : 0, sh = gate(lt, LOOK + .55, LOOK + 1.2, .15);
    return { G: { lean: 3, hunch: 5 }, A: { shrug: sh * 16, hands: { R: th > sh ? { p: [74, -22], w: th, from: 'sh', pose: 'point', a: -96 } : { p: [94, 14], w: sh, pose: 'open', a: -10 }, L: { p: [110, 8], w: sh, pose: 'open', a: -10 } },
      head: { yaw: K(lt, [[0, 44], [1.3, 48], [1.7, 62], [3.7, 62], [THROW + .1, 54], [LAND - .1, 4], [LAND + .15, -42], [5.6, -46], [LOOK - .1, -46], [LOOK, 2], [LOOK + .5, 2], [LOOK + .62, -44], [LOOK + 1.1, -40], [LOOK + 1.4, 46]]), pitch: K(lt, [[1.3, 0], [1.8, 6], [3.6, 6], [THROW + .15, 16], [LAND, 0], [LAND + .3, -10], [5.8, -10], [LOOK, 2]]) } },
    face: A.express(lt, [[0, 'neutral'], [1.6, { is: 'think' }], [2.7, { is: 'happy' }], [THROW + .05, { is: 'wow' }, .06], [LAND + .2, { is: 'sus' }], [5.5, { is: 'blank', eo: 1.1 }], [LOOK + .02, { is: 'blank', eo: 1.2, ps: .7 }, .05], [LOOK + .62, { is: 'think' }], [7.2, { is: 'smug' }]]) };
  },
  dogAct: lt => ({ off: K(lt, [[0, -235], [4.4, -235], [5.2, -400], [8, -390]]), A: { wag: 1, head: { yaw: K(lt, [[0, 60], [4.6, 60], [5, 40], [6, 6], [6.6, 40]]) } }, face: A.express(lt, [[0, 'happy'], [4.4, { is: 'awe' }], [LOOK, { is: 'blank' }], [LOOK + .7, 'happy']]) }),
  edge: (e, sx) => T.right(T.seam(sx, y => 46 * Math.sin(y * .0058 - .3) + 6 * noise1(y * .04, 3))),
  edgeArt(c, e, sx) { const f = o => T.seam(sx + o, y => 46 * Math.sin(y * .0058 - .3) + 6 * noise1(y * .04, 3)); for (const [a, b, col] of [[-46, 0, CLAY], [-34, -26, BLK], [-16, -10, BLK]]) { c.fillStyle = col; c.fill(poly([...f(a), ...f(b).reverse()])); } c.strokeStyle = BLK; c.lineWidth = 5; c.stroke(poly(f(-46), false)); c.strokeStyle = 'rgba(255,240,220,.35)'; c.lineWidth = 3; c.stroke(poly(f(-41), false)); },
  draw(c, e) {
    const { strip, drawStrip } = F(), lt = e.lt; c.fillStyle = BLK; c.fillRect(0, 0, G.W, G.H);
    c.save(); e.layer(c, .55); c.globalAlpha = .62; drawStrip(c, strip(e, 'agora', .55, -640, 30, agora)); c.restore();
    c.save(); e.world(c); drawStrip(c, strip(e, 'ware', 1, -900, 330, ware)); for (let i = Math.floor((e.camL - 1100) / 150); i < (e.camL + 1500) / 150; i++) runner(c, i * 150 + (e.phi * 75) % 150, -664, .98, e.phi + i * .5, i);
    // the academy
    const px = wx(e, 2.35) + 250, talk = T.gate(lt, 1.2, 3.8), tq = Math.sin(lt * 9) * 10, plato = { ...OLD }, stop = lt > THROW + .1;
    c.fillStyle = CLAY; c.fill(poly([[px - 80, 4], [px - 80, -34], [px + 84, -34], [px + 84, 4]])); c.fillStyle = BLK; c.fillRect(px - 70, -26, 144, 4);
    T.person(c, { t: lt, x: px, y: -34, k: .98, flip: -1, look: plato, wear: PLATO, face: stop ? { is: 'shock' } : lt > 3.1 ? 'proud' : { is: 'happy', op: talk * (.3 + .3 * Math.abs(Math.sin(lt * 11))) }, G: { lean: 0, hunch: 2 }, A: { head: { yaw: stop ? 30 : 34, pitch: 4 }, hands: { R: { p: [70, -62 + tq], pose: 'point', a: -92 + tq }, L: { p: [40, 46], pose: 'flat', a: 30 } } } });
    for (const [i, dx] of [[0, 190], [1, 310]]) T.person(c, { t: lt, x: px + dx, k: .9, flip: -1, look: { ...HERO.look, hairStyle: i ? 'curly' : 'long' }, wear: PUPIL, face: stop ? 'wow' : lt > 2.9 ? 'joy' : 'awe', G: { lean: 2 }, A: { head: { yaw: 40, pitch: 8 }, hands: lt > 2.85 && !stop ? { R: { p: [84, 2 + 10 * Math.sin(lt * 26 + i)], pose: 'flat', a: -40 }, L: { p: [84, 2 - 10 * Math.sin(lt * 26 + i)], pose: 'flat', a: -40 } } : { R: { p: [70, 30], pose: 'relax' } } } });
    // the jar at the edge of the market, and its tenant
    const jx = wx(e, THROW) + 330, up = T.pop(lt, THROW - .62, .4) * (1 - smooth(6.6, 7.0, lt)), sw = smooth(THROW - .3, THROW, lt), jar = blob([[jx - 66, -210], [jx + 66, -210], [jx + 78, -186], [jx + 124, -130], [jx + 118, -50], [jx + 62, 4], [jx - 62, 4], [jx - 118, -50], [jx - 124, -130], [jx - 78, -186]], 6, .45);
    if (up > 0) { c.save(); c.beginPath(); c.rect(jx - 400, -900, 800, 694); c.clip(); T.person(c, { t: lt, x: jx, y: 172 - 118 * up, flip: -1, look: { ...OLD, hair: '#b9a88c', hairStyle: 'wild' }, wear: DIO, face: lt < THROW ? { is: 'smug' } : { is: 'joy' }, G: { lean: 4, hunch: 6 }, A: { head: { yaw: 36, pitch: 6, roll: 3 * Math.sin(lt * 8) }, hands: { R: lt < THROW + .9 ? { p: [lerp(-70, 118, sw), lerp(-110, -76, sw)], pose: lt < THROW ? 'grip' : 'open', a: lerp(-130, -30, sw) } : { p: [118, -48 + 6 * Math.sin(lt * 14)], pose: 'point', a: -14 }, L: { p: [66, 40], pose: 'grip', a: 10 } } } }); c.restore(); }
    A.mass(c, { ink: CLAY, lw: 3 }, [[jar, BLK]]); c.save(); c.clip(jar); c.fillStyle = CLAY; c.fillRect(jx - 140, -176, 280, 7); c.fillRect(jx - 140, -60, 280, 7); c.restore(); c.fillStyle = CLAY; c.fill(G.poly([[jx - 72, -212], [jx + 72, -212], [jx + 64, -198], [jx - 64, -198]])); G.text(c, '非卖品', jx, -98, 46, 'FMaShan', CLAY, { align: 'center' });
    // Exhibit A
    const cu = (lt - THROW) / (LAND - THROW), gait = e.phi, cl = { ink: BLK, lw: 3.4, skin: LT, skinD: CLAY, comb: PUR, beak: WH, leg: WH, eyeW: WH, eye: BLK, plume: WH }, lk = lt > LOOK && lt < LOOK + .5;
    const from = [jx - 120, -330], to = x => e.x + x, off = K(lt, [[LAND, -150], [5.4, -196], [8, -196]]); if (lt > THROW - .3 && lt < THROW) Q.chicken(c, lerp(jx + 70, from[0], sw), lerp(-300, from[1], sw), 1.18, { t: lt, flap: 1, shock: 1, flip: 1, look: cl });
    else if (cu >= 0 && cu < 1) { const x = lerp(from[0], to(off), cu), y = lerp(from[1], 0, cu) - Math.sin(cu * Math.PI) * 210; c.save(); c.translate(x, y - 70); c.rotate(-cu * TAU * 1.0); Q.chicken(c, 0, 70, 1.24, { t: lt, flap: 1, shock: 1, ph: lt * 6, look: cl }); c.restore(); }
    e.dog(c, DOG); if (cu >= 1) { const q = 1 - .2 * hump(LAND, LAND + .25, lt); c.save(); c.translate(to(off), 0); c.scale(2 - q, q); Q.chicken(c, 0, 0, 1.24, { t: lt, ph: gait, look: cl, shock: lk, look2: lk ? -2 : lt > LOOK + .5 && lt < LOOK + 1.2 ? 3 : 2, curl: lt > 5.0 ? BLK : null, lid: lt > LOOK + 1.2 }); c.restore(); if (lt < LAND + .3) T.burst(c, to(off), -6, 9, 40, 120, (lt - LAND) / .3, LT, 6); }
    e.walker(c, HERO.look, HERO.wear); c.restore();
    const say = T.words(c, lt), o = { stroke: BLK, sw: 14 }; say('公元前 387 年', .5, 3.9, 110, 356, 92, 'FXiaoWei', LT, o); say('开始思考：人到底是什么？', .85, 3.9, 114, 430, 50, 'FXiaoWei', WH, o);
    { const x = e.sx(px + 60), y = e.sy(-548); say('柏拉图：人，就是没有羽毛的两足动物。', 1.3, 4.0, x, y, 46, 'FXiaoWei', WH, { ...o, align: 'center' }); }
    { const q = T.gate(lt, THROW + .08, 6.9), k = E.back(clamp((lt - THROW - .08) / .25)); if (q > 0) { c.save(); c.translate(1230, 330); c.scale(k, k); c.rotate(-.03); G.text(c, '第欧根尼：', 0, 0, 52, 'FXiaoWei', WH, { ...o, a: q }); G.text(c, '看！这就是人！', 0, 92, 96, 'FMaShan', LT, { ...o, a: q }); c.restore(); } }
    say('柏拉图补充：', 5.6, 8.8, 110, 340, 46, 'FXiaoWei', WH, o); say('“……还得指甲是平的。”', 5.9, 8.8, 104, 414, 62, 'FXiaoWei', LT, o);
    // the glaze catches the light
    c.globalCompositeOperation = 'screen'; c.fillStyle = G.lg(c, 0, 0, 0, G.H, [[0, 'rgba(255,220,190,.10)'], [.18, 'rgba(255,220,190,.02)'], [.5, 'rgba(255,220,190,.07)'], [.62, 'rgba(255,220,190,0)'], [1, 'rgba(255,220,190,.05)']]); c.fillRect(0, 0, G.W, G.H); c.globalCompositeOperation = 'source-over';
    c.save(); e.world(c); G.tile(c, G.fbmTex('glaze', 1024, 9, 6, .6, 77, 128, 90), e.camL - 1100, -1000, { op: 'overlay', a: .4, x: e.camL - 1100, y: -1000, w: 2500, h: 1500 }); drawStrip(c, strip(e, 'craze', 1, -900, 330, (k, x0, x1) => { const r = rng(31); k.strokeStyle = 'rgba(200,130,90,.32)'; for (let i = 0; i < 30; i++) { let x = r.r(x0, x1), y = r.r(-880, 300), a = r() * TAU; k.lineWidth = .8 + r() * 1.3; k.beginPath(); k.moveTo(x, y); for (let j = 0; j < 18; j++) { a += r.s() * .7; x += Math.cos(a) * 24; y += Math.sin(a) * 24; k.lineTo(x, y); } k.stroke(); } }, G.S * .75)); c.restore();
  },
  cues: [[.3, 'lyre'], [2.9, 'applause'], [THROW - .6, 'pop'], [THROW, 'whoosh'], [THROW + .05, 'cluck'], [LAND, 'land'], [LOOK, 'cricket'], [LOOK + .6, 'hm']],
};
const gate = T.gate;

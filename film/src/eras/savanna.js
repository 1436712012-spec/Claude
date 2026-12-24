'use strict';
// 4 to 2.4 million years ago, in widescreen. The most important step in history, and what he stepped on.
const U = require('../core/util'), G = require('../core/gfx'), R = require('../core/rig'), A = require('../core/actor'), P = require('../core/props'), { beast } = require('../core/fauna');
const { TAU, DEG, clamp, lerp, smooth, hump, K, E, rng, noise1, fbm1, hash, mix, rgba, darken, lighten } = U; const { W, H, ell, poly, spline, stroke, blob, curve } = G;
const F = () => require('../film');
const SLIP = 6, LAND = 7.5, HAT = 8.15, GRAB = 10, LICK = 10.85, HIT = [13.5, 14, 14.5], BOLT = 16.25, TORCH = 17.1;
const DARK = A.look({ ink: '#0c0509', lw: 3.2, fine: 2, fur: '#22101a', furD: '#0f060b', skin: '#55292a', skinD: '#3a1b20', hair: '#0f060b', eyeW: '#ffe6c2', pupil: '#0c0509', mouth: '#2b0a10', tongue: '#b0403e', teeth: '#ffe6c2', blush: '#ff6a3c', far: .7 });

const mixStops = (a, b, u) => a.map(([p, c], i) => [p, mix(c, b[i][1], u)]);
const SKY = [[0, [[0, '#2a1038'], [.32, '#7b2145'], [.6, '#d9502f'], [.8, '#ff9a4a'], [1, '#ffd6a0']]], [6, [[0, '#4a1a4a'], [.3, '#b5383f'], [.58, '#f2793a'], [.8, '#ffb56b'], [1, '#ffe6bd']]], [11, [[0, '#6b2f4e'], [.3, '#d65f45'], [.58, '#f79a55'], [.8, '#ffc88a'], [1, '#ffe9c8']]], [14.6, [[0, '#231238'], [.3, '#5a2350'], [.58, '#a63e48'], [.8, '#d96a45'], [1, '#f0a066']]], [16.2, [[0, '#0b0b1c'], [.3, '#171631'], [.58, '#2a2140'], [.8, '#44304c'], [1, '#6b4450']]], [18, [[0, '#07070f'], [.3, '#0e0e1e'], [.58, '#191428'], [.8, '#291c2c'], [1, '#3a2428']]]];
const skyAt = lt => { let i = 0; while (i < SKY.length - 2 && lt >= SKY[i + 1][0]) i++; return mixStops(SKY[i][1], SKY[i + 1][1], smooth(SKY[i][0], SKY[i + 1][0], lt)); };

function acacia(c, x, y, h, seed, col, burnt = 0) {
  const r = rng(seed), lean = r.s() * .12, w = h * .036; c.fillStyle = col; const top = [], br = (a, ang, l, wd, d) => { const b = [a[0] + Math.sin(ang) * l, a[1] - Math.cos(ang) * l], m = [lerp(a[0], b[0], .5) + r.s() * l * .08, lerp(a[1], b[1], .5)]; c.fill(poly(G.tube(spline([a, m, b], false, 5), [wd, wd * .78, wd * .6]))); if (d) { const n = d === 3 ? 3 : 2; for (let i = 0; i < n; i++) br(b, ang + (i - (n - 1) / 2) * (.72 - d * .06) + r.s() * .12, l * (.62 + r() * .16), wd * .58, d - 1); } else top.push(b); };
  br([x, y + 6], lean, h * .36, w, 3); if (burnt) return top;
  for (const b of top) for (let i = 0; i < 5; i++) c.fill(ell(b[0] + r.s() * h * .13, b[1] - h * .02 + r.s() * h * .025, h * (.07 + r() * .07), h * (.026 + r() * .02))); return top;
}
const ridge = (c, x0, x1, y, amp, f, s, col) => { const p = [[x0, 500]]; for (let x = x0; x <= x1 + 40; x += 40) p.push([x, y - amp * (.5 + .5 * fbm1(x * f, s, 4))]); p.push([x1 + 40, 500]); c.fillStyle = col; c.fill(poly(p)); };

const M0 = () => ({ x: 0 });
function monkeyShadow() {}

module.exports = {
  warp: [[0, 1.3], [1.2, 3.1], [2.9, 5.4], [3.5, 6], [5, 7.5], [5.7, 8.2], [6.6, 9.6], [7.0, 10.05], [7.6, 10.85], [8.5, 11.9], [9.0, 12.8], [9.5, 13.5], [9.75, 14], [10, 14.5], [11, 16.25], [11.5, 17.1], [12, 18]], speedN: [[0, 250], [3.2, 250], [3.55, 130], [4.9, 110], [5.1, 60], [5.9, 90], [6.6, 170], [7, 130], [8.2, 130], [8.7, 250], [12, 285]],
  speed: [[0, 250], [5.7, 250], [6.05, 130], [7.4, 110], [7.6, 60], [8.4, 90], [9.4, 170], [10, 130], [11.8, 120], [12.4, 250], [16, 262], [18, 285]],
  cad: [[0, 2]],
  cam: lt => ({ z: K(lt, [[0, 1], [3.4, .94], [5.6, .98], [6.1, 1.22, 'out'], [7.4, 1.12], [8.2, 1.18], [9.6, 1.24], [10.9, 1.66], [12, 1.6], [12.8, 1.16], [14.4, 1.32], [15.6, 1.08], [18, 1]]), oy: K(lt, [[0, 0], [2.6, 10], [4, 50], [5.8, 0], [6.6, 40], [7.5, 0], [8.2, 26], [9.6, 30], [10.9, 60], [12, 50], [13, 0], [14.4, 20], [15.6, 0], [18, 0]]), ox: K(lt, [[0, 40], [5.4, 90], [6.6, 10], [8, 10], [12, 60], [13, 80], [18, 40]]), r: lt > 14.49 && lt < 14.9 ? .006 * Math.sin(lt * 80) * (14.9 - lt) / .4 : lt > BOLT && lt < BOLT + .5 ? .005 * Math.sin(lt * 90) * (BOLT + .5 - lt) * 2 : 0 }),
  act(lt, { phi }) {
    const s = clamp((lt - SLIP) / (LAND - SLIP)), air = lt > SLIP && lt < LAND, up = lt >= LAND, B = up ? R.mixBody(R.BODY.ape, R.BODY.lucy, E.elastic(clamp((lt - LAND) / .6))) : R.BODY.ape, B2 = R.mixBody(B, R.BODY.erectus, smooth(12.2, 17.5, lt) * .55);
    const G0 = up ? { lean: K(lt, [[LAND, -2], [8.4, 10], [9.4, 2], [12.4, 6], [18, 7]]), hunch: K(lt, [[LAND, 0], [9.4, 14], [13, 16], [18, 12]]), arm: K(lt, [[LAND, 8], [12, 14], [12.6, 28]]), bob: K(lt, [[LAND, 2], [9, 4], [12.6, 8]]), lift: K(lt, [[LAND, 12], [12.6, 22]]) } : { quad: 1, lean: 52, hunch: 12, reach: 26, bias: -8, bob: 5.5, lift: 18 };
    const flail = Math.sin(lt * 26), hands = {}, feet = {}, A0 = { head: {} };
    if (air) { // backwards somersault, in the time an orchestra needs
      const h = Math.sin(Math.PI * Math.pow(s, .86)); A0.jump = 250 * h; A0.spin = -TAU * E.io(clamp((s - .06) / .94)); A0.lean = lerp(40, 0, s); G0.quad = 1 - smooth(0, .12, s); A0.freeHip = 1;
      feet.R = { p: [lerp(90, 40, s), lerp(60, 128, s * s)], w: smooth(0, .08, s) * (1 - smooth(.93, 1, s)), a: -40 }; feet.L = { p: [lerp(50, 10, s), lerp(112, 134, s * s)], w: smooth(0, .12, s) * (1 - smooth(.93, 1, s)), a: 20 };
      hands.R = { p: [-60 + flail * 34, -128 + flail * 22], w: smooth(0, .1, s), pose: 'open', a: -110, dir: 1 }; hands.L = { p: [66 - flail * 30, -120 + flail * 26], w: smooth(0, .1, s), pose: 'open', a: -70 }; A0.head = { yaw: 24, pitch: 10 };
    } else if (up && lt < 12.4) {
      const ta = smooth(LAND - .02, LAND + .12, lt) * (1 - smooth(8.3, 8.6, lt)), look = smooth(8.55, 8.8, lt) * (1 - smooth(9.75, 9.95, lt)), wig = Math.sin(lt * 22) * .18, bal = Math.sin(lt * 7) * 14, grab = smooth(9.9, 10.12, lt) * (1 - smooth(10.2, 10.45, lt)), hold = smooth(10.2, 10.45, lt) * (1 - smooth(12.0, 12.35, lt));
      A0.squash = lt < 8.1 ? 1 - .24 * hump(LAND, LAND + .2, lt) + .1 * hump(LAND + .18, LAND + .5, lt) : 1;
      if (ta > 0) { hands.R = { p: [-104, -78 - bal], w: ta, pose: 'open', a: -140, dir: 1 }; hands.L = { p: [116, -78 + bal], w: ta, pose: 'open', a: -40 }; }
      if (look > ta) { hands.R = { p: [74, -8], w: look, pose: 'open', a: -62 + wig * 40, spread: 1 + wig }; hands.L = { p: [104, -26], w: look, pose: 'open', a: -76 - wig * 40, spread: 1 - wig }; }
      if (grab > 0) hands.R = { p: [16, -74], from: 'head', w: grab, pose: 'grip', a: -80 };
      if (hold > 0) { const li = smooth(LICK - .3, LICK - .05, lt) * (1 - smooth(LICK + .35, LICK + .6, lt)); hands.R = { p: [lerp(112, 82, li), lerp(24, 18, li)], from: 'head', w: hold, pose: 'grip', a: -66 }; }
      A0.head = { yaw: K(lt, [[LAND, 20], [8.3, 20], [8.7, 40], [9.2, 34], [9.45, 4], [9.8, 14], [10.3, 48], [LICK + .5, 48], [11.3, 8], [11.9, 10], [12.2, 56]]), pitch: K(lt, [[LAND, 6], [8.5, 0], [8.8, -20], [9.3, -20], [9.5, 2], [9.7, 20], [10.1, 16], [10.4, -4], [LICK - .1, 4], [LICK + .15, 20], [LICK + .5, 2], [12, 0]]) };
    } else if (up) { // two stones, one thumb
      const work = smooth(12.7, 12.95, lt) * (1 - smooth(14.5, 14.54, lt)), nx = HIT.reduce((v, h) => Math.max(v, 1 - clamp(Math.abs(lt - h) / .2)), 0), th = smooth(14.5, 14.55, lt) * (1 - smooth(15.9, 16.2, lt)), blow = smooth(15.0, 15.2, lt), tr = smooth(TORCH - .25, TORCH, lt);
      if (work > 0) { hands.L = { p: [104, 26], w: work, pose: 'grip', a: -10 }; hands.R = { p: [lerp(44, 92, nx * nx), lerp(-92, 0, nx * nx)], w: work, pose: 'grip', a: lerp(-70, 10, nx) }; }
      if (th > 0) { hands.L = { p: [lerp(118, 70, blow), lerp(-46, 16, blow) + Math.sin(lt * 44) * 9 * (1 - blow)], from: blow > .5 ? 'head' : 'sh', w: th, pose: 'point', a: -80 }; hands.R = { p: [74, 4], w: th * (1 - blow), pose: 'grip', a: 0 }; }
      if (tr > 0) hands.R = { p: [128, -52], w: tr, pose: 'grip', a: -58 };
      A0.head = { yaw: K(lt, [[12.4, 56], [12.8, 46], [14.4, 40], [14.56, 6], [15.0, 12], [15.3, 40], [16.1, 40], [16.3, 58]]), pitch: K(lt, [[12.4, 4], [12.9, -16], [14.45, -18], [14.6, 14], [15.1, 0], [15.9, 0], [16.35, 14], [17, 2]]) }; A0.squash = lt > 14.5 && lt < 15 ? 1 + .14 * hump(14.5, 14.8, lt) : 1; A0.jump = lt > 14.52 && lt < 15 ? 0 : 0;
    } else { A0.head = { yaw: K(lt, [[0, 46], [3.4, 46], [3.8, 60], [5, 52]]), pitch: K(lt, [[0, 2], [1.6, 10], [3, 6]]) }; }
    return { B: B2, G: G0, A: { ...A0, hands, feet }, face: A.express(lt, [[0, 'neutral'], [1.2, { is: 'proud', bl: 0 }], [3, 'neutral'], [SLIP + .04, { is: 'shock' }, .04], [LAND, { is: 'effort' }, .04], [LAND + .28, { is: 'shock', op: .3 }, .1], [8.7, { is: 'awe', ly: .5 }], [9.25, { is: 'joy' }], [9.7, { is: 'think', ly: -1, eo: 1.1 }], [10.3, { is: 'sus' }], [LICK - .1, { is: 'yuck', eo: .3, tg: 1, op: .5 }], [LICK + .42, { is: 'blank', eo: 1.2, ps: .8 }, .06], [LICK + .75, { is: 'star' }, .06], [12.1, { is: 'happy', eo: .95, ba: .4, op: .1 }], [12.8, { is: 'think', ly: .5, lx: .8, sm: .3 }], [14.5, { is: 'scream', ps: .25 }, .03], [15.02, { is: 'tears', sm: -.6, op: .35, o: 1, mw: .4 }], [16.0, { is: 'neutral' }], [16.3, { is: 'awe' }, .06], [TORCH + .1, { is: 'happy' }]]) };
  },
  margin: 420,
  edge(e, sx) { const p = [[W + 500, -20]]; for (let i = 0; i <= 80; i++) { const y = -20 + i / 80 * (H + 40); p.push([sx + 40 * Math.sin(y * .004 + 2) + fbm1(y * .011, 13) * 110 + noise1(y * .09, 14) * 13, y]); } p.push([W + 500, H + 20]); return poly(p); },
  edgeArt(c, e, sx) { // the page is scorched away by the sun
    const f = (o, k, s) => { const q = []; for (let i = 0; i <= 80; i++) { const y = -20 + i / 80 * (H + 40); q.push([sx + 40 * Math.sin(y * .004 + 2) + fbm1(y * .011, 13) * 110 + noise1(y * .09, 14) * 13 + o + noise1(y * .03 + e.t * .5, s) * k, y]); } return q; };
    for (const [o, k, col, a] of [[-86, 30, '#8a4a1e', .16], [-56, 24, '#6b3212', .3], [-32, 16, '#3b170a', .6], [-14, 8, '#160705', .95]]) { c.fillStyle = rgba(col, a); c.fill(poly([...f(o, k, 5), ...f(3, 0, 1).reverse()])); }
    c.save(); c.globalCompositeOperation = 'lighter'; for (const [w, a] of [[26, .12], [12, .3], [4, .9]]) { c.strokeStyle = `rgba(255,${120 + w},40,${a})`; c.lineWidth = w; c.stroke(poly(f(0, 0, 1), false)); } const r = rng(4); for (let i = 0; i < 60; i++) { const q = (r() + e.t * (.12 + r() * .2)) % 1, y = r() * H * 1.1 - q * 320, x = sx + r.s() * 90 + q * 130 + Math.sin(e.t * 4 + i) * 16; c.fillStyle = `rgba(255,${130 + r() * 90 | 0},60,${(1 - q) * .9})`; c.fill(ell(x, y, 1.4 + r() * 3)); } c.restore();
  },
  draw(c, e) {
    const { strip, drawStrip } = F(), lt = e.lt, storm = smooth(14.8, 16.2, lt), hor = e.gy - 6, flash = lt > BOLT ? Math.exp(-(lt - BOLT) * 7) + (lt > BOLT + .16 ? .7 * Math.exp(-(lt - BOLT - .16) * 9) : 0) : 0;
    c.fillStyle = G.lg(c, 0, -40, 0, hor + 10, skyAt(lt)); c.fillRect(0, 0, W, H);
    // sun: rises behind the walk, stands exactly behind his head when he does
    const sunY = K(lt, [[0, hor + 90], [6, hor - 300], [8.6, hor - 372], [12, hor - 330], [15.6, hor + 120]]), sunX = K(lt, [[0, 1180], [6, 960], [8.4, 852], [12, 800], [16, 620]]), sr = K(lt, [[0, 215], [6, 235], [8, 262], [12, 240], [16, 200]]);
    if (storm < 1) { c.save(); c.globalAlpha = 1 - storm; c.globalCompositeOperation = 'screen'; c.fillStyle = G.rg(c, sunX, sunY, sr * 4.2, [[0, 'rgba(255,190,120,.75)'], [.25, 'rgba(255,130,70,.42)'], [1, 'rgba(255,90,60,0)']]); c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; c.fillStyle = G.lg(c, 0, sunY - sr, 0, sunY + sr, [[0, '#fff3dc'], [.55, '#ffdcb0'], [1, '#ff9f63']]); c.fill(ell(sunX, sunY, sr)); c.save(); c.clip(ell(sunX, sunY, sr)); c.fillStyle = rgba(mix('#ff9f63', '#d9502f', .3), .5); for (let i = 0; i < 5; i++) { const y = sunY + sr * (.25 + i * .16); c.fillRect(sunX - sr, y + Math.sin(lt * .8 + i) * 2, sr * 2, 3 + i * 3.4); } c.restore(); c.restore(); }
    // cloud bars, lit from below
    for (let i = 0; i < 15; i++) { const z = .3 + hash(i, 2) * .7, x = U.mod(hash(i, 1) * 3400 - e.camL * .04 * z - lt * 5, 2900) - 480, y = 150 + hash(i, 3) * 360, w = 240 + hash(i, 4) * 420, h = 7 + hash(i, 5) * 17; const p = blob([[x, y], [x + w * .2, y - h], [x + w * .5, y - h * 1.5], [x + w * .8, y - h * .7], [x + w, y], [x + w * .7, y + h * .5], [x + w * .3, y + h * .45]], 6); c.fillStyle = rgba(mix('#7d2a48', '#12101f', storm), .42); c.fill(p); if (storm < .9) { c.save(); c.clip(p); c.translate(0, h * .75); c.fillStyle = `rgba(255,205,150,${.5 * (1 - storm)})`; c.fill(p); c.restore(); } }
    if (storm > 0) for (let i = 0; i < 22; i++) { const x = U.mod(hash(i, 21) * 2700 - lt * 34 - e.camL * .05, 2700) - 380, y = 90 + hash(i, 22) * 190 - (1 - storm) * 330, r = 150 + hash(i, 23) * 190; c.fillStyle = G.rg(c, x, y, r, [[0, `rgba(${22 + flash * 120 | 0},${18 + flash * 110 | 0},${34 + flash * 130 | 0},.95)`], [.6, `rgba(${18 + flash * 60 | 0},${15 + flash * 50 | 0},${28 + flash * 70 | 0},.8)`], [1, 'rgba(18,15,28,0)']]); c.fill(ell(x, y, r, r * .55)); }
    const hz = skyAt(lt)[4][1], tone = d => mix(mix('#1b0a10', '#07060b', storm), hz, d);
    const L = (p, d, fn) => { c.save(); e.layer(c, p); fn(d); c.restore(); };
    L(.05, .62, d => { c.fillStyle = tone(d); c.fill(poly([[-3000, 40], [150, 40], [330, -46], [470, -118], [560, -152], [680, -156], [760, -128], [900, -60], [1080, 20], [1100, 40]])); c.fillStyle = rgba('#fff1dc', .5 * (1 - storm)); c.fill(poly([[520, -138], [560, -152], [680, -156], [742, -134], [700, -126], [672, -138], [640, -122], [602, -138], [570, -124]])); });
    L(.12, .5, d => ridge(c, -1200, 3600, 14, 62, .004, 3, tone(d)));
    L(.2, .4, d => { ridge(c, -1400, 4600, 24, 34, .006, 8, tone(d)); const r = rng(5); for (let i = 0; i < 16; i++) acacia(c, -900 + i * 270 + r.s() * 90, 6, 74 + r() * 44, i, tone(d)); for (let i = 0; i < 4; i++) beast(c, 'elephant', 760 + i * 92 + lt * 13, 8, i === 3 ? .42 : .74 + (i % 2) * .1, lt * .5 + i * .3, { col: tone(d - .04) }); });
    c.fillStyle = G.lg(c, 0, hor - 170, 0, hor + 20, [[0, rgba(hz, 0)], [1, rgba(hz, .5 * (1 - storm * .7))]]); c.fillRect(0, hor - 170, W, 200);
    L(.42, .24, d => { ridge(c, -1800, 7000, 28, 30, .005, 12, tone(d)); const r = rng(15); for (let i = 0; i < 13; i++) acacia(c, -900 + i * 520 + r.s() * 160, 8, 200 + r() * 110, 30 + i, tone(d)); for (let i = 0; i < 2; i++) beast(c, 'giraffe', 700 + i * 190 - lt * 9, 6, 1.32 - i * .3, lt * .45 + i * .4, { col: tone(d - .03), flip: -1 });
      // an unexplained black slab; two apes are already fond of it
      const mx = 372; c.fillStyle = '#050308'; c.fillRect(mx, -196, 88, 206); c.fillStyle = 'rgba(255,220,170,.55)'; c.fillRect(mx, -196, 2.5, 206); for (const [dx, f, k] of [[-56, 1, 0], [146, -1, 1]]) { const q = R.solve(k * .7, R.BODY.ape, { x: () => 0, phi: () => .3 + k * .5, tOf: () => 0 }, { lean: 20, hunch: 24, quad: 0 }, { hands: { R: { p: [92, -30 + Math.sin(lt * 8 + k * 2) * 22], pose: 'flat', a: -40 } }, head: { yaw: 70, pitch: 14 } }); A.drawActor(c, q, A.getEx({ mode: 'closed' }), A.look({ ...DARK, ink: tone(d), fur: tone(d - .05), furD: tone(d - .05), skin: tone(d - .05), skinD: tone(d - .05), hair: tone(d - .05), eyeW: tone(d - .05), lw: 0 }), {}, { x: mx + dx, y: 6, k: .4, flip: f }); } });
    // his own plane
    c.save(); e.world(c); const g = strip(e, 'ground', 1, -160, 420, (k, x0, x1) => { const p = [[x0, 420]]; for (let x = x0; x <= x1 + 30; x += 30) p.push([x, 2 + noise1(x * .01, 4) * 3]); p.push([x1 + 30, 420]); k.fillStyle = '#12070c'; k.fill(poly(p)); const r = rng(6); for (let x = x0; x < x1; x += 13 + r() * 26) P.grass(k, x, 6, 16 + r() * 44, 4 + r.i(0, 4), '#12070c', x | 0, .12, 1.8); for (let i = 0; i < 500; i++) { const x = r.r(x0, x1), y = r.r(16, 380); k.fillStyle = `rgba(255,150,90,${r() * .07})`; k.fill(ell(x, y, 8 + r() * 36, 1 + r() * 2.4)); } }); drawStrip(c, g);
    const wx = e.at;
    // footprints in ash, three and a half million years before anyone photographs them
    c.fillStyle = 'rgba(255,170,110,.26)'; for (let k = 0; k < 24; k++) { const st = LAND + .5 + k * .5; if (st > lt - .55 || st > 16.5) break; c.fill(ell(wx(st + .3) - 4, 13, 21, 4.4)); }
    // the tree that will volunteer
    const bx = wx(TORCH) + 128; acacia(c, bx, 8, 330, 91, '#0d060a', lt > BOLT ? 1 : 0); 
    c.restore();
    // fire
    const fire = (x, y, z, n, sd) => { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = G.rg(c, x, y - z * .4, z * 3.4, [[0, 'rgba(255,140,50,.5)'], [1, 'rgba(255,80,20,0)']]); c.fillRect(x - z * 4, y - z * 4.4, z * 8, z * 8); for (let i = 0; i < n; i++) { const q0 = (hash(i, sd) + lt * (1.1 + hash(i, sd + 1))) % 1, xx = x + (hash(i, sd + 2) - .5) * z * 1.1 * (1 - q0 * .6) + Math.sin(lt * 9 + i) * z * .1, yy = y - q0 * z * 2.2, r = z * .34 * (1 - q0) * (.5 + hash(i, sd + 3)); c.fillStyle = `rgba(255,${200 - q0 * 150 | 0},${90 - q0 * 80 | 0},${.75 * (1 - q0)})`; c.fill(ell(xx, yy, r, r * 1.6)); } c.restore(); };
    c.save(); e.world(c);
    if (lt > BOLT) { const u = smooth(BOLT, BOLT + .35, lt), top = [[-92, -262], [-40, -292], [20, -300], [70, -276], [112, -250], [-10, -210], [46, -190]]; top.forEach(([x, y], i) => fire(bx + x, y + 6, 40 * u * (.8 + .4 * hash(i, 4)), 15, i * 9)); }
    c.restore();
    // actor with a rim of sun
    const s = G.scratch('act'), a = s.ctx, p = e.pose; a.save(); e.world(a);
    const pk = (x, y, z, r, o) => P.peel(a, x, y, z, r, { ink: '#2a1604', lw: 2.6, ...o });
    const hr = [e.x + p.arms.R.ha[0], p.arms.R.ha[1]], hl = [e.x + p.arms.L.ha[0], p.arms.L.ha[1]], hd = [e.x + p.head.c[0], p.head.c[1]];
    A.drawActor(a, p, e.face, DARK, { back(q) { if (lt > 12.8 && lt < 15) { q.fillStyle = '#8a7f86'; q.strokeStyle = DARK.ink; q.lineWidth = 3; } } }, { x: e.x });
    const rock = (x, y, r, z) => { a.save(); a.translate(x, y); a.rotate(r); const q = poly([[-20 * z, -6 * z], [-9 * z, -19 * z], [11 * z, -17 * z], [21 * z, 0], [10 * z, 17 * z], [-12 * z, 14 * z]]); a.strokeStyle = DARK.ink; a.lineWidth = 6; a.stroke(q); a.fillStyle = '#7b6a72'; a.fill(q); a.fillStyle = 'rgba(255,220,190,.35)'; a.fill(poly([[-17 * z, -5 * z], [-8 * z, -16 * z], [8 * z, -14 * z], [-2 * z, -3 * z]])); a.restore(); };
    if (lt > 12.85 && lt < 14.52) { rock(hl[0] + 22, hl[1] - 4, .2, 1.05); rock(hr[0] + 12, hr[1] - 2, lt * .6, .9); } else if (lt >= 14.52 && lt < 15.6) { const q = lt - 14.52; rock(hl[0] - 50 * q + 30, Math.min(-12, -190 + 1500 * q * q), q * 7, 1.05); rock(lerp(hr[0], hr[0] - 90, q) + 12, Math.min(-10, -210 + 1300 * q * q - 90 * q), -q * 6, .9); }
    if (lt > 14.5 && lt < 16.4) { const q = 1 + .22 * Math.sin(lt * 15), al = 1 - smooth(15.9, 16.4, lt), an = p.arms.L.ang, tx = hl[0] + Math.cos(an) * 34, ty = hl[1] + Math.sin(an) * 34 - 6; a.fillStyle = `rgba(255,70,50,${al})`; a.strokeStyle = DARK.ink; a.lineWidth = 3; a.fill(ell(tx, ty, 17 * q, 15 * q)); a.stroke(ell(tx, ty, 17 * q, 15 * q)); a.fillStyle = `rgba(255,180,160,${al})`; a.fill(ell(tx - 5, ty - 5, 4 * q, 3 * q)); }
    a.restore();
    const rim = G.scratch('rim'), q = rim.ctx; q.drawImage(s.cv, 0, 0, W, H); q.save(); q.globalCompositeOperation = 'source-in'; q.fillStyle = mix('#ffb070', '#8fa6d8', storm); q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'destination-out'; const rd = lerp(3.4, -3.2, smooth(12, 16.3, lt)) * e.cam.z; q.drawImage(s.cv, rd, 2.6 * e.cam.z, W, H); q.restore();
    G.blit(c, s); G.blit(c, rim, 0, 0, lerp(.95, .5 + flash * .5, storm));
    // the peel: falls out of an empty sky, trips him, rides his head, changes everything
    c.save(); e.world(c); const drop = clamp((lt - 3.3) / 2.1), px = wx(SLIP + .02) + 62, pkc = (x, y, z, r, o) => P.peel(c, x, y, z, r, { ink: '#3a2205', lw: 2.6, ...o });
    if (lt > 3.3 && lt < SLIP + .02) { const y = lerp(-900, -13, drop < 1 ? drop * drop * .35 + drop * .65 : 1), sway = Math.sin(drop * 15) * 74 * (1 - drop), b = drop >= 1 ? 1 - .35 * Math.exp(-(lt - 5.4) * 9) * Math.cos((lt - 5.4) * 30) : 1; c.save(); c.translate(px + sway, y); c.scale(1 / b, b); pkc(0, 0, 66, drop < 1 ? Math.sin(drop * 15 + 1) * .7 : 0, { flap: Math.sin(lt * 14) * (1 - drop) }); c.restore(); if (drop < 1) { c.save(); c.globalCompositeOperation = 'lighter'; const tw = .5 + .5 * Math.sin(lt * 21); c.fillStyle = `rgba(255,230,120,${.8 * tw})`; for (const an of [0, Math.PI / 2]) c.fill(ell(px + sway - 20, y - 18, an ? 2 : 34 * tw, an ? 34 * tw : 2)); c.restore(); } }
    else if (lt < HAT) { const u = (lt - SLIP) / (HAT - SLIP), hx = hd[0] - 6, hy = hd[1] - p.head.R * 1.06; pkc(lerp(px, hx, E.io(u)), lerp(-13, hy, u) - Math.sin(u * Math.PI) * 470, 66, u * TAU * 2.5, { flap: Math.sin(lt * 20) }); }
    else if (lt < GRAB + .1) { const w = lt - HAT, b = 1 - .3 * Math.exp(-w * 8) * Math.cos(w * 28); c.save(); c.translate(hd[0] - 4, hd[1] - p.head.R * 1.1); c.rotate((p.head.roll || 0) * DEG + .05 * Math.sin(lt * 6)); c.scale(1 / b, b); pkc(0, 8, 74, 0, { flap: .3 + .2 * Math.sin(lt * 6) }); c.restore(); }
    else if (lt < 12.25) { const an = -.35 + .1 * Math.sin(lt * 5); pkc(hr[0] + 12, hr[1] - 4, 64, an, { flap: .5 + .3 * Math.sin(lt * 5) }); }
    else if (lt < 13.6) { const w = lt - 12.25, x0 = wx(12.25) + 80; pkc(x0 - w * 190, Math.min(-10, -190 - 210 * w + 900 * w * w), 64, -w * 6, {}); }
    // dust, stars, sparks
    P.particles(c, lt, 46, 9, (i, r) => ({ t0: LAND + r() * .06, life: .5 + r() * .5, x: wx(LAND) + r.s() * 40, y: -4, vx: r.s() * 420, vy: -r() * 130, drag: 4, s: 8 + r() * 22 }), (k, x, y, u, z) => { k.fillStyle = `rgba(255,196,140,${.4 * (1 - u)})`; k.fill(ell(x, y, z.s * (.5 + u))); });
    for (const [i, h] of HIT.entries()) if (lt > h && lt < h + .3) { const u = (lt - h) / .3, x = hl[0] + 16, y = hl[1] - 20; c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = i === 2 ? `rgba(255,90,70,${1 - u})` : `rgba(255,220,150,${1 - u})`; c.lineWidth = i === 2 ? 7 : 4; c.beginPath(); for (let k = 0; k < 9; k++) { const an = k / 9 * TAU + i, r0 = 14 + u * (i === 2 ? 120 : 54), r1 = r0 + (i === 2 ? 46 : 20) * (1 - u); c.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0); c.lineTo(x + Math.cos(an) * r1, y + Math.sin(an) * r1); } c.stroke(); c.restore(); }
    if (lt > LICK + .7 && lt < 12.2) { const u = smooth(LICK + .7, LICK + .9, lt) * (1 - smooth(11.9, 12.2, lt)); c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 14; i++) { const an = i / 14 * TAU + lt * .7; c.fillStyle = `rgba(255,214,130,${.13 * u})`; c.fill(poly([[hd[0], hd[1]], [hd[0] + Math.cos(an - .1) * 560, hd[1] + Math.sin(an - .1) * 560], [hd[0] + Math.cos(an + .1) * 560, hd[1] + Math.sin(an + .1) * 560]])); } c.restore(); for (let i = 0; i < 9; i++) { const an = i / 9 * TAU + lt * 1.4, d = 112 + 18 * Math.sin(lt * 5 + i), z = (5 + 7 * Math.abs(Math.sin(lt * 7 + i * 2))) * u; const x = hd[0] + Math.cos(an) * d, y = hd[1] + Math.sin(an) * d * .8; c.fillStyle = '#fff4d8'; c.fill(ell(x, y, z * 1.6, z * .2)); c.fill(ell(x, y, z * .2, z * 1.6)); } }
    if (lt > TORCH - .08) { const an = p.arms.R.ang - .35, x = hr[0], y = hr[1], ex = x + Math.cos(an) * 74, ey = y + Math.sin(an) * 74; c.fillStyle = '#2b1510'; c.fill(stroke([[x - Math.cos(an) * 34, y - Math.sin(an) * 34], [x, y], [ex, ey]], 7, { prof: () => 1 })); fire(ex, ey + 6, 34, 22, 77); }
    c.restore();
    if (lt > BOLT && lt < BOLT + .34) { const bs = e.sx(bx + 20), by = e.sy(-300); c.save(); c.globalCompositeOperation = 'lighter'; for (let b = 0; b < 3; b++) { const pts = []; for (let i = 0; i <= 13; i++) { const u = i / 13; pts.push([lerp(bs + 190 - b * 150, bs, u) + (i && i < 13 ? noise1(i * 1.7 + b * 9 + Math.floor(lt * 24), 5) * 74 : 0), lerp(-20, by, u)]); } if (b && lt > BOLT + .1) break; const q = poly(b ? pts.slice(0, 8) : pts, false); for (const [w, al] of [[34, .12], [14, .35], [5, 1]]) { c.strokeStyle = `rgba(214,226,255,${al})`; c.lineWidth = w * (b ? .5 : 1); c.stroke(q); } } c.restore(); }
    // foreground grass
    c.save(); e.layer(c, 1.6); drawStrip(c, strip(e, 'fg', 1.6, -380, 420, (k, x0, x1) => { const r = rng(9); for (let x = x0; x < x1; x += 60 + r() * 420) P.grass(k, x, 330, 170 + r() * 210, 10 + r.i(0, 9), '#0a0307', x | 0, .1, 5); }, G.S * .5)); c.restore();
    if (flash > .02) { c.fillStyle = `rgba(214,222,255,${.55 * flash})`; c.fillRect(0, 0, W, H); }
    // warm haze and widescreen bars
    c.save(); c.globalCompositeOperation = 'soft-light'; c.fillStyle = G.rg(c, sunX, sunY, 1300, [[0, `rgba(255,214,160,${.5 * (1 - storm)})`], [1, 'rgba(60,10,40,.35)']]); c.fillRect(0, 0, W, H); c.restore();
    const bar = 134 * smooth(-1.2, .9, lt) * (1 - smooth(16.4, 18.2, lt)); c.fillStyle = '#040203'; c.fillRect(0, 0, W, bar); c.fillRect(0, H - bar, W, bar);
    const say = (s, a0, b, y, z, o = {}) => { const q = smooth(a0, a0 + .4, lt) * (1 - smooth(b - .3, b, lt)); if (q > 0) G.text(c, s, o.x || 130, y, z, o.f || 'FSerifBlack', o.col || '#fff1da', { track: o.tr == null ? 4 : o.tr, a: q, align: o.al || 'left', stroke: 'rgba(30,8,14,.42)', sw: o.sw || 8 }); };
    say('400 万年前', .5, 5.6, 262, 86); say('非洲。天气很好，宜出门。', .8, 5.6, 330, 42, { f: 'FSerifMed', tr: 3 });
    say('人类站起来了', LAND + .02, 9.6, 292, 128, { x: W / 2, al: 'center', tr: 26, sw: 12 }); say('官方说法：', LAND + .6, 10.2, 520, 40, { x: 1130, f: 'FSerifMed', tr: 5 }); say('为了看得更远。', LAND + .75, 10.2, 576, 40, { x: 1130, f: 'FSerifMed', tr: 5 });
    say('他舔了一口皮，', 11.1, 13.45, 260, 60, { f: 'FSerifMed' }); say('决定去找皮里面的东西。', 11.4, 13.45, 338, 60, { f: 'FSerifMed' });
    say('240 万年前', 13.45, 16.1, 262, 86); say('发明了工具，', 13.6, 16.1, 330, 42, { f: 'FSerifMed', tr: 3 }); say('以及工伤。', 14.55, 16.1, 330, 42, { f: 'FSerifMed', tr: 3, x: 400 });
  },
  cues: [[.3, 'ember'], [3.3, 'twinkle'], [5.4, 'plop'], [SLIP, 'slip'], [LAND, 'tada'], [HAT, 'plop'], [9.3, 'giggle'], [LICK, 'lick'], [LICK + .75, 'heaven'], [13.5, 'clack'], [14, 'clack'], [14.5, 'thumb'], [BOLT, 'thunder'], [BOLT + .2, 'fire'], [TORCH, 'whoosh']],
};

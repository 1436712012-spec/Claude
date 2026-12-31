'use strict';
// One man, one road, one take. Where he is, how he moves and what he makes of it all, at any moment.
// 120 beats a minute, two steps a second: every footfall lands on a beat, and so does every joke.
const U = require('../core/util'), R = require('../core/rig'), S = require('./star'), { WEAR } = require('./wear');
const { clamp, lerp, smooth, hump, K, TAU } = U, V = 178, END = 32;
const T = { belly: 7.5, land: 8.5, slap: 11.5, bang: 20.5, zoom: 29.6 };

// smooth curve through keys, no corners: the camera is a person on a dolly, not a machine
function curve(t, k) { let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++; const a = k[i], b = k[i + 1], h = b[0] - a[0], u = clamp((t - a[0]) / h), s = j => (k[Math.min(k.length - 1, j + 1)][1] - k[Math.max(0, j - 1)][1]) / (k[Math.min(k.length - 1, j + 1)][0] - k[Math.max(0, j - 1)][0]) * h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * s(i) + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * s(i + 1); }
const SX = [[0, 470], [2, 690], [4, 960], [5.3, 640], [6.4, 780], [7.5, 985], [8.5, 730], [10, 880], [11.5, 1050], [12.9, 660], [14.6, 780], [16.4, 960], [17.7, 650], [20.5, 745], [22.4, 1010], [23.8, 640], [26.4, 730], [28.8, 800], [32, 830]];
const sx = t => curve(t, SX), cam = t => V * t - sx(t);
// the deck of Hokusai's boat, measured along it from the prow
const DECK = [[0, 0], [45, 23], [130, 58], [230, 62], [290, 60], [417, 46], [470, 23], [525, -2], [590, -29], [730, -109], [860, -269]];
const deckX = t => 44 + V * (t - T.land), deck = x => { for (let i = 1; i < DECK.length; i++) if (x < DECK[i][0]) return lerp(DECK[i - 1][1], DECK[i][1], clamp((x - DECK[i - 1][0]) / (DECK[i][0] - DECK[i - 1][0]))); return -269; };
const boat = t => { const dip = 46 * Math.exp(-3.2 * (t - T.land)) * Math.sin((t - T.land) * 8) * (t > T.land ? 1 : 0); return { x: sx(t) - deckX(t), y: 868 + 10 * Math.sin(t * 1.9) + dip, r: .02 + .03 * Math.sin(t * 1.7 + 1) + .05 * (t > T.land ? Math.exp(-3 * (t - T.land)) * Math.sin((t - T.land) * 7) : 0) }; };
const onBoat = t => { const b = boat(t), x = deckX(t), y = deck(x) + 10; return b.y + y * Math.cos(b.r) + (x - 260) * Math.sin(b.r); };

function ground(t) { const w = smooth(7.7, 8.5, t) - smooth(11.9, 12.9, t), g = K(t, [[0, 862], [4, 862], [5.2, 938], [12, 938], [13, 950], [16.6, 950], [17.6, 962]]); return w > 0 ? lerp(g, onBoat(clamp(t, T.land - .02, 12.4)), w) : g; }
const size = t => K(t, [[0, 1.12], [4, 1.12], [5.2, .9], [7.7, .9], [8.4, .82], [11.8, .82], [12.9, .95], [16.6, .95], [17.6, .94], [22.4, .94], [23.6, .98]]);
const leap = t => { const u = (t - T.belly) / (T.land - T.belly), a = u > 0 && u < 1 ? 4 * 330 * u * (1 - u) : 0, v = (t - 11.36) / .3, b = v > 0 && v < 1 ? 4 * 34 * v * (1 - v) : 0, w = (t - T.bang) / .42, c = w > 0 && w < 1 ? 4 * 70 * w * (1 - w) : 0; return a + b + c; };

const seg = (t, a, b, f = .16) => smooth(a, a + f, t) * (1 - smooth(b - f, b, t));
function act(t) {
  const g = { ...S.GAIT }, a = { head: { yaw: 42, pitch: 0, roll: 0 }, hands: {} }, o = { gaze: [.5, 0] }; let f = 'happy', f2 = 'happy', q = 0; const face = (x, y, u) => { f = x; f2 = y; q = u; }, h = (k, p, pose, w, x = {}) => { a.hands[k] = { p, pose, w, ...x }; }, hip = x => { a.hip = x; };
  if (t < 4.7) { // on tiptoe past a lion
    Object.assign(g, { lean: 13, hunch: 15, arm: 22, lift: 40, bob: 5, bias: -8 }); const sn = seg(t, 1.0, 3.5, .4); g.lift = lerp(30, 46, sn); g.lean = lerp(12, 20, sn);
    if (t < 1.1) face('love', 'love', 0); else if (t < 3.4) face('love', 'sly', smooth(1.1, 1.35, t)); else face('sly', 'proud', smooth(3.4, 3.6, t)); o.gaze = [lerp(.5, .9, smooth(1, 1.3, t)), lerp(-.2, .75, smooth(1, 1.3, t)) - smooth(3.4, 3.6, t) * .8];
    a.head.pitch = 10 * sn - 12 * smooth(3.45, 3.7, t); const up = smooth(3.35, 3.6, t); h('R', [30 + Math.sin(t * 6.28) * 4, -30], 'fist', up, { a: -70 }); h('L', [70, 26 + 6 * Math.sin(t * 12.6)], 'open', sn, { a: -30 });
  } else if (t < T.belly) { // a man with a harvest to bring in
    const s = smooth(6.5, 6.9, t); face('happy', 'sly', s); g.lift = lerp(26, 52, s); g.lean = lerp(5, 11, s); g.bob = lerp(8, 4, s); o.gaze = [.5 + .3 * s, .85 * s]; a.head.pitch = 12 * s; h('R', [44, 62 + 3 * Math.sin(t * 12.6)], 'fist', smooth(4.7, 5.1, t), { a: 6 }); h('L', [52, -40], 'point', seg(t, 6.75, 7.5, .2), { from: 'sh', a: -84 });
  } else if (t < T.land) { // boing
    const u = t - T.belly, m = smooth(0, .1, u) * (1 - smooth(.82, 1, u)), fl = Math.sin(t * 34) * 12; face('wow', 'laugh', smooth(.5, .68, u)); o.gaze = [.4, lerp(-.7, .8, smooth(.45, .7, u))]; h('R', [-64 + fl, -78 - fl], 'fist', m, { a: -130 }); h('L', [84 - fl, -74 + fl], 'open', m, { a: -50 }); a.feet = { R: { p: [-52, 98 + fl * .6], w: m, a: 24 }, L: { p: [60, 86 - fl * .6], w: m, a: -18 } }; a.head.roll = 7 * Math.sin(t * 9) * m; a.spin = -.16 * Math.sin(u * Math.PI) ;
  } else if (t < 12.4) { // a boat is only a road that moves
    const u = t - T.land, bal = seg(t, T.land, 10.6, .12), wb = Math.sin(t * 8.2) * 16, see = smooth(10.05, 10.4, t) * (1 - smooth(11.95, 12.3, t)), hi = smooth(10.95, 11.36, t) * (1 - smooth(11.75, 12, t)), wet = smooth(T.slap, T.slap + .05, t);
    g.lean = 5 + 5 * Math.sin(t * 4.1) * bal; hip([0, 26 * Math.exp(-6 * u) * Math.cos(u * 14)]); if (t < 10.05) face('laugh', 'happy', smooth(8.9, 9.2, t)); else if (t < 10.95) face('happy', 'wow', see); else if (t < T.slap) face('wow', 'happy', smooth(10.95, 11.15, t)); else face('happy', 'laugh', smooth(T.slap, T.slap + .08, t));
    o.gaze = [lerp(.5, -.8, see), lerp(.2, -.75, see)]; a.head.yaw = lerp(42, -40, see); a.head.pitch = -10 * see; h('L', [92, 6 + wb], 'open', bal, { a: -8 + wb }); h('R', [-88, 4 - wb], 'open', bal, { a: 188 - wb }); if (t > 10.7) { h('L', [-92, -80], 'open', hi, { a: -132 }); h('R', [-40, 74], 'open', seg(t, 10.9, 12, .3), { a: 130 }); }
  } else if (t < 17) { // he has seen the train and would like to be one
    const see = seg(t, 13.3, 14.5, .25), c = smooth(14.6, 14.9, t) * (1 - smooth(16.6, 17, t)), w = t * TAU; g.lean = lerp(7, 3, see); if (t < 14.5) face('happy', 'wow', see); else face('wow', 'proud', smooth(14.5, 14.7, t)); if (t > 15.6) face('proud', 'laugh', smooth(15.6, 15.8, t)); a.head.yaw = lerp(42, 4, see * .7); o.gaze = [lerp(.5, -.5, see), lerp(0, -.35, see)]; g.bob = 8 + 5 * c;
    h('R', [36 + 22 * Math.cos(w), 34 + 13 * Math.sin(w)], 'fist', c, { a: 8 }); h('L', [42 - 22 * Math.cos(w), 34 - 13 * Math.sin(w)], 'fist', c, { a: 8 }); if (see > .02 && c === 0) h('L', [70, -86 + 10 * Math.sin(t * 14)], 'open', seg(t, 13.6, 14.6, .2), { a: -78 + 14 * Math.sin(t * 14) }); a.head.pitch = -7 * c;
  } else if (t < 23) { // the loudest snack in China
    const see = seg(t, 18.4, T.bang, .3), b = t - T.bang, boo = b > 0 ? 1 - smooth(.42, .62, b) : 0, eat = smooth(21.35, 21.6, t); if (t < T.bang) face('happy', 'hmm', see); else if (b < .62) face('scared', 'wow', smooth(.36, .6, b)); else face('wow', 'love', smooth(.62, .85, b)); if (t > 21.7) face('love', 'laugh', smooth(21.7, 21.9, t)); o.gaze = [lerp(.5, .95, see), .3 * see - .95 * smooth(.6, .8, b)]; a.head.pitch = -16 * smooth(.6, .8, b);
    if (boo) { const j = Math.sin(t * 60) * 5; h('R', [-54 + j, -80], 'open', boo, { a: -128 }); h('L', [78 - j, -84], 'open', boo, { a: -52 }); a.feet = { R: { p: [-34, 116], w: boo * (b < .42 ? 1 : 0), a: 26 }, L: { p: [34, 112], w: boo * (b < .42 ? 1 : 0), a: 18 } }; } else if (t > T.bang) h('L', [66, -16 + 5 * Math.sin(t * 12.6)], 'open', eat, { a: -20 });
  } else { // seven million years, and the back is bending again
    const b = smooth(23.4, 25, t) * (1 - smooth(28.3, 28.8, t)), show = smooth(28.4, 28.95, t); Object.assign(g, { lean: lerp(5, 12, b), hunch: lerp(0, 16, b), arm: lerp(32, 14, b), lift: lerp(26, 16, b) }); h('R', [lerp(54, 90, show), lerp(56, 20, show) + 2 * Math.sin(t * 12.6)], 'fist', smooth(23.2, 23.7, t), { a: lerp(-38, -12, show) }); h('L', [38, 50], 'fist', smooth(23.8, 24.2, t) * (1 - show), { a: 10 }); a.head.pitch = 14 * b; a.head.yaw = lerp(42, 6, show); o.gaze = [lerp(.62, .25, show), lerp(.85, .1, show)]; if (t < 26) face('happy', 'tired', b); else if (t < 28.3) face('tired', 'laugh', smooth(26, 26.3, t)); else face('laugh', 'happy', smooth(28.3, 28.6, t));
  }
  return { g, a, o, f: S.blend(f, f2, q) };
}
/** him at time t in the clothes of `w` */
function at(t, w) { const W = typeof w === 'string' ? WEAR[w] : w, e = W.e == null ? 1 : W.e, x = sx(t), m = act(t), P = R.solve(t, S.body(e), R.pace(V / size(t), 2, -V / size(t) * t, 0), e < .5 ? { ...m.g, lean: m.g.lean + 4 } : m.g, m.a); return { t, x, y: ground(t), k: size(t), air: leap(t), P, f: m.f, o: { t, ...m.o }, W }; }
module.exports = { V, END, T, sx, cam, boat, deckX, deck, ground, size, leap, at, curve };

'use strict';
// 60 million years ago: nobody was there to draw it, so it is drawn by the only witness left, the rock.
const U = require('../core/util'), G = require('../core/gfx'), R = require('../core/rig'), A = require('../core/actor'), P = require('../core/props');
const { TAU, DEG, clamp, lerp, smooth, hump, K, rng, noise1, fbm1, hash, mix, rgba, darken, lighten } = U; const { W, H, ell, poly, spline, stroke, blob, curve } = G;

const scaleBody = (B, k) => { const o = { ...B }; for (const f in o) if (!['muz', 'brow', 'ear', 'eye', 'crouch'].includes(f)) o[f] *= k; return o; };
const CRIT = scaleBody(R.BODY.archi, .72);
const BONE = { bone: '#f0e4c8', shade: '#cdb78f', ink: '#4a2f1a', lw: 2.3 };
const REX = 1700, RS = 8.3, RY = -100; // skull position and scale; the snout ends under his feet

const rexTop = x => K((x - REX) / RS, [[2, 0, 'lin'], [6, 4, 'lin'], [14, 42, 'lin'], [24, 67, 'lin'], [31, 93, 'lin'], [38, 76, 'lin'], [46, 67, 'lin'], [56, 54, 'lin'], [68, 38, 'lin'], [80, 17, 'lin'], [87, 0, 'lin']]);

function fossils(c, r, x, y, s, a, kind) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); c.lineCap = c.lineJoin = 'round'; const dk = 'rgba(62,38,20,.75)', lt = '#e2cfa6';
  if (kind === 0) { const pts = []; for (let i = 0; i < 90; i++) { const q = i * .21, rr = 2 + Math.pow(i / 90, 1.5) * 44; pts.push([Math.cos(q) * rr, Math.sin(q) * rr]); } c.fillStyle = dk; c.fill(stroke(pts, 12.5, { prof: t => .1 + t * 1.02 })); c.fillStyle = lt; c.fill(stroke(pts, 10, { prof: t => .1 + t })); c.strokeStyle = 'rgba(94,62,34,.8)'; c.lineWidth = 1.7; c.beginPath(); for (let i = 26; i < 89; i += 2) { const q = i * .21, rr = 2 + Math.pow(i / 90, 1.5) * 44, w = 9.4 * i / 90; c.moveTo(Math.cos(q) * (rr - w), Math.sin(q) * (rr - w)); c.lineTo(Math.cos(q + .06) * (rr + w), Math.sin(q + .06) * (rr + w)); } c.stroke(); }
  else if (kind === 1) { c.strokeStyle = dk; c.lineWidth = 5.4; for (const [col, w, d] of [[dk, 5.6, 1.4], [lt, 3, 0]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(-52, d); c.quadraticCurveTo(0, -5 + d, 46, d); for (let i = -8; i < 9; i++) { const l = 19 * Math.sqrt(Math.max(0, 1 - (i / 10) ** 2)) - (i < -4 ? (-4 - i) * 2 : 0), xx = i * 5; c.moveTo(xx, -2 + d); c.lineTo(xx - 6, -l + d); c.moveTo(xx, -2 + d); c.lineTo(xx - 6, l + d); } c.moveTo(-52, d); c.lineTo(-74, -18 + d); c.moveTo(-52, d); c.lineTo(-74, 16 + d); c.stroke(); } c.fillStyle = dk; c.fill(blob([[42, -14], [66, -9], [78, 2], [62, 11], [42, 13]])); c.fillStyle = lt; c.fill(blob([[44, -11], [65, -7], [74, 2], [61, 8], [44, 10]])); c.fillStyle = dk; c.fill(ell(59, -2, 3.6)); }
  else if (kind === 2) P.fern(c, -50, 20, 118, -.35, .5, { fill: 'rgba(70,44,24,.55)', ink: 'rgba(62,38,20,.55)', lw: .8 }, 3);
  else { c.fillStyle = dk; c.fill(ell(0, 0, 25, 35)); c.fillStyle = lt; c.fill(ell(-.8, -.8, 22.4, 32)); c.strokeStyle = 'rgba(94,62,34,.85)'; c.lineWidth = 1.8; c.beginPath(); for (let i = -4; i < 7; i++) { c.moveTo(-21 * Math.sqrt(Math.max(0, 1 - (i * 4.6 / 34) ** 2)), i * 4.6 - 1); c.quadraticCurveTo(0, i * 4.6 + 4, 21 * Math.sqrt(Math.max(0, 1 - (i * 4.6 / 34) ** 2)), i * 4.6 - 1); } c.moveTo(-7, -22); c.lineTo(-6, 28); c.moveTo(7, -22); c.lineTo(6, 28); c.stroke(); }
  c.restore();
}

function rock(c, x0, x1) {
  const r = rng(11), cols = ['#6b4a30', '#8a6340', '#a47a4e', '#7d5838', '#b98f5e', '#94693f', '#c7a06c', '#a87c4d', '#8b6038', '#b3885a'], low = ['#5d483a', '#6d5746', '#52402f', '#614b3a', '#473629', '#3a2b20'];
  const band = (ya, yb, col, s) => { const e = (y, k) => { const o = []; for (let x = x0; x <= x1; x += 26) o.push([x, y + fbm1(x * .0021, k, 4) * 42 + noise1(x * .03, k + 7) * 3]); return o; }; const t = e(ya, s), b = e(yb, s + 1), p = poly([...t, ...b.slice().reverse()]); c.fillStyle = col; c.fill(p); c.save(); c.clip(p); for (let i = 0; i < 9; i++) { const f = (i + .5 + r.s() * .3) / 9; c.strokeStyle = i % 3 ? rgba(darken(col, .42), .28) : rgba(lighten(col, .35), .3); c.lineWidth = .8 + r() * 1.8; c.beginPath(); let on = 0; t.forEach((q, k) => { const y = lerp(q[1], b[k][1], f) + noise1(k * .22 + i * 9, s) * 3.2; if (hash(k * 7 + i, s) < .09) { on = 0; return; } on ? c.lineTo(q[0], y) : c.moveTo(q[0], y); on = 1; }); c.stroke(); }
    for (let i = 0; i < (x1 - x0) / 46; i++) { const x = r.r(x0, x1), y = r.r(ya - 10, yb + 20), a = 2 + r() * r() * 13; c.fillStyle = rgba(r() < .5 ? darken(col, .3) : lighten(col, .22), .6); c.fill(ell(x, y, a * 1.5, a, r.s() * .4)); if (a > 6) { c.strokeStyle = rgba(darken(col, .55), .6); c.lineWidth = 1.2; c.stroke(ell(x, y, a * 1.5, a, 0)); } } c.restore(); c.strokeStyle = rgba(darken(col, .6), .55); c.lineWidth = 2.6; c.stroke(poly(t, false)); c.strokeStyle = rgba(lighten(col, .5), .35); c.lineWidth = 1.6; c.save(); c.translate(0, 3); c.stroke(poly(t, false)); c.restore(); };
  c.fillStyle = '#d3bd98'; c.fillRect(x0, -1000, x1 - x0, 1010); c.fillStyle = '#8d8274'; c.fillRect(x0, 10, x1 - x0, 760); let y = -960, i = 0; while (y < -20) { const h = 62 + r() * 92; band(y, Math.min(y + h, 8), cols[i % cols.length], i * 2 + 1); y += h; i++; }
  y = 4; i = 0; while (y < 760) { const h = 90 + r() * 120; band(y, y + h, low[Math.min(i, low.length - 1)], 60 + i * 2); y += h; i++; }
  // the iridium line: the day the dinosaurs went offline
  const e = []; for (let x = x0; x <= x1; x += 18) e.push([x, 11 + noise1(x * .012, 5) * 4]); c.fillStyle = '#17110f'; c.fill(poly(G.tube(e, [6.5, 5, 7.5, 4.5, 7, 5]))); c.strokeStyle = 'rgba(205,92,48,.75)'; c.lineWidth = 2; c.save(); c.translate(0, 9); c.stroke(poly(e, false)); c.restore();
  for (let k = 0; k < 34; k++) { const x = r.r(x0, x1); let px = x, py = r.r(-900, 500); c.strokeStyle = 'rgba(28,17,10,.5)'; c.beginPath(); c.moveTo(px, py); let a = r() * TAU; for (let q = 0; q < 14; q++) { a += r.s() * .7; px += Math.cos(a) * 17; py += Math.sin(a) * 17; c.lineTo(px, py); } c.lineWidth = .8 + r() * 1.5; c.stroke(); }
  [[-420, -300, 1.5, .3, 0], [150, -560, 1.05, -.4, 1], [420, -120, .9, 0, 3], [1010, -720, 1.2, 1, 2], [1560, -150, 1.15, .2, 1], [2130, -480, 1.6, 2.2, 0], [1960, -700, 1.0, .5, 3], [2560, -520, 1.5, -.2, 1], [2900, -210, 1.1, .8, 0], [3330, -430, 1.7, .1, 2], [3740, -250, 1.2, .3, 3], [260, 180, 1.4, .2, 0], [980, 240, 1.6, -.3, 1], [1460, 230, 1.0, 1.2, 0], [3160, 250, 1.5, .2, 0], [3900, 190, 1.6, -.1, 1]].forEach(f => fossils(c, r, ...f));
  G.tile(c, G.fbmTex('rockA', 1024, 7, 7, .62, 4, 128, 118), x0, 0, { op: 'overlay', a: .72, x: x0, y: -1000, w: x1 - x0, h: 1800 }); G.tile(c, G.fbmTex('rockB', 512, 60, 3, .6, 9, 128, 110), x0, 0, { op: 'soft-light', a: .6, x: x0, y: -1000, w: x1 - x0, h: 1800 });
}

// Letters set into the stone like bone.
function inlay(c, s, x, y, size, font, track, a = 1) {
  const o = { align: 'center', track }; c.save(); c.globalAlpha *= a; G.text(c, s, x + size * .03, y + size * .04, size, font, 'rgba(22,12,6,.8)', { ...o, stroke: 'rgba(22,12,6,.55)', sw: size * .07 }); G.text(c, s, x, y, size, font, null, { ...o, stroke: '#4a2f1a', sw: size * .05 }); G.text(c, s, x, y, size, font, '#f3e8cd', o); G.text(c, s, x + size * .008, y + size * .012, size * 1, font, 'rgba(190,160,112,.35)', o); c.restore();
}

function rex(c, lt) { // skull in units of RS, facing right
  const awake = smooth(11.75, 12.0, lt), inh = smooth(13.45, 14.35, lt) * (1 - smooth(14.42, 14.5, lt)), blow = lt > 14.45 ? Math.exp(-(lt - 14.45) * 3.2) : 0, tw = awake * smooth(13.0, 13.2, lt) * (1 - smooth(13.5, 13.6, lt)) * Math.sin(lt * 34) * .5, fall = clamp((lt - 14.75) / 1.1), jaw = .02 + inh * .16 + blow * .2 + fall * .1;
  c.save(); c.translate(REX, RY); c.scale(RS, RS); c.rotate((-inh * 3.2 + blow * 4.4) * DEG); const ink = '#33200f', F = '#e9dab6', S = '#bfa375', lw = .55; c.lineJoin = c.lineCap = 'round'; const pt = (p, f, w = lw) => { c.strokeStyle = ink; c.lineWidth = w * 2; c.stroke(p); if (f) { c.fillStyle = f; c.fill(p); } };
  const tooth = (x, y, l, d, dx = 0, rot = 0) => { c.save(); c.translate(x, y); c.rotate(rot); const p = new G.Path2D(); p.moveTo(-1.35, 0); p.quadraticCurveTo(-1.2 + dx, l * .7 * d, dx * 1.9 - .5, l * d); p.quadraticCurveTo(1.1 + dx, l * .6 * d, 1.35, 0); p.closePath(); pt(p, '#fbf3de', .32); c.restore(); };
  c.save(); c.translate(12, 40); c.rotate(jaw); c.translate(-12, -40); // jaw
  for (let i = 0; i < 12; i++) tooth(90 - i * 3.6, 50.5 + i * .12, 4.6 - (i % 3) * 1.1, -1, -.25);
  const J = blob([[6, 41], [14, 40], [26, 47], [46, 51], [70, 51], [90, 49], [95, 52], [92, 57], [70, 61], [44, 64], [24, 62], [10, 54]], 6); pt(J, F); c.save(); c.clip(J); c.fillStyle = S; c.fill(blob([[4, 60], [30, 58], [60, 58], [96, 54], [98, 72], [4, 74]])); c.restore(); pt(blob([[23, 54], [30, 53], [33, 56], [26, 58]], 4), ink, .3); c.restore();
  for (let i = 0; i < 14; i++) { const f = clamp(fall * 1.6 - i * .05), dy = f * f * 46; c.save(); c.translate(0, dy); tooth(93.5 - i * 3.75, 40.5 + (i > 9 ? (i - 9) * .5 : 0) + (i < 2 ? -1 : 0), 6.6 - (i % 3) * 1.5 - (i > 9 ? 1.5 : 0), 1, -.4, f * (i % 2 ? 1 : -1.4)); c.restore(); }
  const top = blob([[5, 13], [14, 7], [24, 4], [31, .5], [38, 3], [46, 4], [56, 5.5], [68, 7.5], [80, 10], [90, 15], [96.5, 23], [98, 32], [96, 40], [88, 41], [74, 41], [60, 43], [48, 46], [38, 42], [28, 44], [18, 45], [9, 43], [5, 33], [3, 22]], 6); pt(top, F); c.save(); c.clip(top); c.fillStyle = S; c.globalAlpha = .75; c.fill(blob([[0, 40], [30, 36], [60, 35], [90, 34], [100, 30], [100, 60], [0, 60]])); c.globalAlpha = .5; c.fill(blob([[0, 8], [12, 14], [10, 40], [-4, 44]])); c.strokeStyle = 'rgba(90,60,30,.5)'; c.lineWidth = .28; for (let i = 0; i < 46; i++) { const x = hash(i, 3) * 96, y = 4 + hash(i, 4) * 40, l = 2 + hash(i, 5) * 7; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l * .5, y - .6 + hash(i, 6), x + l, y + hash(i, 7) * 1.4 - .4); c.stroke(); } c.restore();
  pt(blob([[53, 16], [64, 14], [72, 20], [73, 30], [60, 33], [51, 27]], 6), '#2a1a10', .5); pt(blob([[77, 21], [82, 22], [82.5, 28], [77.5, 28]], 6), '#2a1a10', .4); pt(blob([[11, 15], [20, 14], [23, 24], [19, 36], [12, 34], [9, 24]], 6), '#2a1a10', .5);
  const nk = 1 + inh * .25 + tw * .25 + blow * .5; pt(ell(89.5, 21.5 + tw * .5, 4.6 * nk, 3.0 * nk, .55), '#2a1a10', .5); // nostril
  pt(blob([[30, 11], [40, 10.5], [44, 17], [41, 25], [38, 33], [34, 34], [31.5, 26], [28, 18]], 6), '#1b100a', .5);
  if (awake > 0 && fall < .9) { const o = awake * (1 - inh * .45), gx = lerp(-1.2, 1.9, smooth(11.9, 13.4, lt)); c.fillStyle = '#f7ead0'; c.fill(ell(36 + gx * .3, 17.5, 4.3, 4.3 * o)); c.fillStyle = '#160d08'; c.fill(ell(36 + gx, 17 - .9, 1.7, 1.9 * o)); if (inh > .3) { c.strokeStyle = '#f7ead0'; c.lineWidth = .7; c.beginPath(); c.moveTo(31, 8.6); c.lineTo(42, 10.8); c.stroke(); } }
  c.restore();
}

function critter(c, p, e, lt, curl = 0) { // the lead as a living fossil
  const B = p.B, L = BONE, k = .72; c.lineJoin = c.lineCap = 'round'; const J = (a, b, w) => P.bone(c, a, b, w * k, L);
  const arm = q => { J(q.sh, q.el, 6); J(q.el, q.ha, 5); for (const d of [-.5, 0, .5]) { c.strokeStyle = L.ink; c.lineWidth = 4.6 * k; const a = Math.PI * .28 + d * .5, z = [q.ha[0] + Math.cos(a) * 13 * k, q.ha[1] + Math.sin(a) * 9 * k + 3]; c.beginPath(); c.moveTo(...q.ha); c.lineTo(...z); c.stroke(); c.strokeStyle = L.bone; c.lineWidth = 2.4 * k; c.stroke(); } }, leg = l => { J(l.hip, l.kn, 7); J(l.kn, l.an, 6); J(l.an, [l.an[0] + 20 * k, l.an[1] + 7 * k], 4.6); };
  arm(p.arms.L); leg(p.legs.L);
  const sp = spline([...p.tail.slice().reverse(), p.spine[1], p.spine[2], p.spine[3], p.neckTop, p.head.c], false, 6), n = sp.length; for (let i = 0; i < n; i += 1.0) { const q = sp[Math.floor(i)], t = i / n, w = (t < .62 ? lerp(1.3, 5.2, t / .62) : 5.4) * k * 1.25; c.fillStyle = L.ink; c.fill(ell(q[0], q[1], w + 1.7, w + 1.7)); } for (let i = 0; i < n; i += 2) { const q = sp[i], t = i / n, w = (t < .62 ? lerp(1.3, 5.2, t / .62) : 5.4) * k * 1.25; c.fillStyle = i % 4 ? L.bone : L.shade; c.fill(ell(q[0], q[1], w, w)); }
  const [a, b] = [p.spine[1], p.spine[3]], an = Math.atan2(b[1] - a[1], b[0] - a[0]); for (let i = 0; i < 6; i++) { const t = .15 + i * .15, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), l = (24 + 9 * Math.sin(t * Math.PI)) * k, q = [[x, y], [x + Math.cos(an + 1.9) * l * .7, y + Math.sin(an + 1.9) * l * .7], [x + Math.cos(an + 1.35) * l * 1.25, y + Math.sin(an + 1.35) * l * 1.25]]; c.fillStyle = L.ink; c.fill(stroke(q, 4 * k, { prof: () => 1 })); c.fillStyle = L.bone; c.fill(stroke(q, 2.4 * k, { prof: () => 1 })); }
  leg(p.legs.R); arm(p.arms.R);
  const h = A.headSpace(p.head), R0 = h.R; A.tuft(c, { ink: L.ink, lw: L.lw, hair: L.bone }, h, -p.bobv * .05, 1.1);
  const sk = h.P(0, .02, 0), mz = h.P(.86, -.3, 0), jw = h.P(.7, -.52 - e.op * .25, 0), jaw = ell(jw[0], jw[1], h.wide(.44, .34) * R0, .17 * R0, h.ro + e.op * .15), skull = ell(sk[0], sk[1], h.wide(1.06, .98) * R0, .93 * R0, h.ro), muz = ell(mz[0], mz[1], h.wide(.36, .34) * R0, .27 * R0, h.ro);
  A.mass(c, { ink: L.ink, lw: L.lw }, [[jaw, L.shade], [skull, L.bone], [muz, L.bone]]); c.save(); c.clip(skull); c.fillStyle = L.shade; c.globalAlpha = .55; c.fill(ell(sk[0] - R0 * .25, sk[1] + R0 * .75, R0 * 1.2, R0 * .6)); c.restore();
  for (const s of [-1, 1]) { const q = h.on(.04, s * .47, 1), an2 = h.th - Math.atan2(s * .47, .88), fs = Math.max(0, Math.cos(an2)); if (fs < .05) continue; const rx = R0 * .37 * Math.sqrt(fs * fs + .08), ry = R0 * .39 * Math.max(.12, e.eo); c.fillStyle = L.ink; c.fill(ell(q[0], q[1], rx + 1.5, ry + 1.5)); c.fillStyle = '#1b100a'; c.fill(ell(q[0], q[1], rx, ry)); if (e.eo > .25) { const pr = R0 * .15 * e.ps; c.fillStyle = '#fff3d4'; c.fill(ell(q[0] + e.lx * rx * .4, q[1] + e.ly * ry * .4, pr * Math.max(.6, fs), pr)); } }
  const n0 = h.P(1.18, -.2, 0); c.fillStyle = L.ink; c.fill(ell(n0[0], n0[1], R0 * .06, R0 * .045)); c.strokeStyle = L.ink; c.lineWidth = 1.5; c.beginPath(); for (let i = -4; i <= 4; i++) { const s = i / 4 * .22, q = h.P(1.0 - Math.abs(i) * .05, -.47, s), z = h.P(1.0 - Math.abs(i) * .05, -.56, s); if (q[2] > -.35) { c.moveTo(q[0], q[1]); c.lineTo(z[0], z[1]); } } c.stroke();
}

module.exports = {
  warp: [[0, .75], [1.2, 2.5], [3.0, 5.4], [3.9, 8.9], [4.4, 9.9], [5.3, 12.0], [6.4, 13.75], [7.0, 14.45], [8.0, 16.0]], cadN: [[0, 2], [3.99, 2], [4, 12, 'step'], [8, 12]],
  speed: [[0, 260], [2.4, 260], [3.4, 110], [6.6, 110], [7.6, 240], [8.5, 26], [9.6, 26], [10, 220], [11, 220], [11.4, 300], [13.4, 300], [13.7, 55], [14.42, 55], [14.5, 900, 'out'], [16, 660]],
  cad: [[0, 2], [9.45, 2], [9.5, 8, 'step'], [14.45, 8], [16, 8]],
  cam: lt => ({ z: K(lt, [[0, 1], [8, 1], [9.4, 1.75], [10.8, 1.62], [12.3, 1.06], [14.35, 1.16], [14.6, 1.0, 'out'], [16, 1]]), oy: K(lt, [[0, -40], [8, -40], [9.4, -170], [10.8, -190], [12.3, -370], [14.4, -390], [16, -120]]), ox: K(lt, [[0, 0], [8, 0], [9.4, 0], [10.8, 60], [12.4, 110], [13.7, 40], [14.4, 30], [16, 160]]), r: lt > 14.45 && lt < 15.1 ? Math.sin(lt * 90) * .006 * (15.1 - lt) : 0 }),
  act(lt, { phi }) {
    const wake = smooth(8.5, 9.4, lt), fly = lt > 14.48 ? (lt - 14.48) : 0, wx = require('../film').walkX(require('../film').eras[0].iw(lt)), rise = smooth(13.45, 14.35, lt) * (wx > REX + 60 ? 1 : 0) * 10, h = (rexTop(wx) + rise) * (1 - smooth(14.4, 14.6, lt)), look = K(lt, [[9.2, 50], [9.5, 8], [10.2, 8], [10.5, 55], [13.55, 55], [13.75, -38], [14.15, -38], [14.3, 4]]), slope = clamp((rexTop(wx + 14) - rexTop(wx - 14)) / 28, -.6, .6), nap = 1 - wake;
    return { B: CRIT, G: { quad: 1, lean: 72, reach: 6, bob: 3, lift: 9, bias: -6, tailUp: lerp(1.0, -.5, smooth(12.7, 13.2, lt) * (1 - smooth(14.45, 14.6, lt))) - nap * 1.1, tailCurl: lerp(.16, -.03, smooth(12.7, 13.2, lt) * (1 - smooth(14.45, 14.6, lt))) - nap * .5, headBob: .8 }, A: { dy: -h, crouch: lerp(.32, .72, wake), jump: fly ? 230 * Math.sin(clamp(fly / 2.1) * Math.PI) : 0, spin: fly ? -clamp(fly / 1.75) * TAU : -Math.atan(slope) * .6, squash: lt < 9.6 ? 1 + .1 * Math.sin((lt - 8.6) * 9) * hump(8.6, 9.6, lt) : 1, head: { yaw: look, dy: nap * 17, roll: nap * 14, pitch: K(lt, [[8.4, -30], [9.3, 8], [13.5, 4], [13.8, -10], [14.2, -4]]) } }, face: A.express(lt, [[0, { is: 'closed', eo: .1 }], [8.7, { eo: .5 }, .2], [9.15, { eo: 1.2 }, .1], [9.6, { is: 'happy', op: 0 }], [13.7, { is: 'sus', eo: .8 }], [14.2, { is: 'shock' }, .06]]) };
  },
  margin: 300,
  init(e) { this.rock = null; },
  draw(c, e) {
    const lt = e.lt; const s = P && require('../film').strip(e, 'rock', 1, -1000, 720, rock);
    c.save(); e.world(c); require('../film').drawStrip(c, s);
    // the carved title, waiting in the rock where the camera will pass
    const tx = 1150; inlay(c, '散步六千万年', tx, -430, 208, 'FSerifBlack', 12); inlay(c, 'A  60-MILLION-YEAR  WALK', tx + 4, -318, 52, 'FCinzel', 9);
    rex(c, lt);
    // signage from a museum that does not exist yet
    const lab = (x, y, a, b, al) => { if (al <= 0) return; c.save(); c.globalAlpha = al; G.text(c, a, x, y, 40, 'FSerifBlack', '#fdf3da', { stroke: 'rgba(30,17,9,.85)', sw: 8 }); G.text(c, b, x, y + 42, 27, 'FSerifMed', '#f1dfb8', { stroke: 'rgba(30,17,9,.85)', sw: 6 }); c.restore(); };
    { const q = smooth(12.0, 12.35, lt), f = Math.max(0, lt - 14.52); if (q > 0 && f < .55) { c.save(); c.globalAlpha = 1 - smooth(.15, .5, f); c.translate(REX + 880 + f * 2600, 165 + f * 500); c.rotate(f * 5.2); c.scale(1 + f * .5, 1 + f * .5); lab(0, 0, '霸王龙', '6600 万年前下线。', q); G.text(c, '但仍然对你过敏。', 0, 80, 27, 'FSerifMed', '#f1dfb8', { stroke: 'rgba(30,17,9,.85)', sw: 6, a: q }); c.restore(); } }
    const p = e.pose, sh = c; if (lt > 7) { c.save(); c.translate(e.x, 0); if (lt < 9.4) c.globalAlpha = 1; c.translate(0, p.dy); if (p.spin) { c.translate(0, p.hip[1]); c.rotate(p.spin); c.translate(0, -p.hip[1]); } c.scale(1 / Math.sqrt(p.squash), p.squash); critter(c, p, e.face, lt); c.restore(); }
    // breath in, breath out
    const nx = REX + 89.5 * RS, ny = RY + 21.5 * RS; P.particles(c, lt, 70, 5, (i, r) => { const a = r.r(-1.3, .9), d = r.r(120, 330); return { t0: 13.5 + r() * .6, life: .42, x: nx + Math.cos(a) * d, y: ny + Math.sin(a) * d, vx: -Math.cos(a) * d / .42, vy: -Math.sin(a) * d / .42 }; }, (q, x, y, u) => { q.fillStyle = `rgba(240,222,180,${.7 * u})`; q.fill(ell(x, y, 3.2 * (1 - u * .6))); });
    P.particles(c, lt, 420, 6, (i, r) => { const a = r.r(-.85, .4), v = r.r(500, 3300); return { t0: 14.44 + r() * .3, life: .6 + r() * .95, x: nx, y: ny, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.1, g: 200, s: 4 + r() * r() * 46 }; }, (q, x, y, u, z, i) => { q.fillStyle = i % 5 ? `rgba(236,214,168,${.5 * (1 - u)})` : `rgba(90,58,32,${.8 * (1 - u)})`; q.fill(ell(x, y, z.s * (i % 5 ? .6 + u * 1.7 : .35))); });
    if (lt > 14.44 && lt < 15.7) { const q = lt - 14.44, k = U.E.back(clamp(q / .16)), al = 1 - smooth(.8, 1.2, q); c.save(); c.translate(REX + 89.5 * RS + 250 + q * 260, RY + 21.5 * RS + 90); c.rotate(-.12 + .012 * Math.sin(lt * 60)); c.scale(k * (1 + q * .15), k * (1 + q * .15)); inlay(c, '阿嚏！', 60, 40, 176, 'FMaShan', 6, al); c.restore(); }
    c.restore();
    // light: a single lamp drifting over stone
    const on = smooth(.7, 2.4, lt), f = 1 + .025 * noise1(lt * 7, 2), lx = K(lt, [[0, 240], [2.6, 330], [4.3, 900], [7.6, 980], [9, 800], [12.3, 900], [16, 900]]), ly = K(lt, [[0, 420], [7.4, 430], [9, 640], [12.3, 560], [16, 520]]), rad = K(lt, [[0, 420], [3, 560], [4.5, 1300], [7.4, 1200], [9.4, 760], [11, 900], [12.4, 1300], [16, 1800]]) * f;
    c.globalCompositeOperation = 'multiply'; c.fillStyle = G.rg(c, lx, ly, rad, [[0, 'rgba(255,238,206,1)'], [.35, 'rgba(214,170,120,1)'], [.72, 'rgba(92,60,42,1)'], [1, `rgba(${lerp(24, 105, smooth(13, 16, lt)) | 0},${lerp(15, 76, smooth(13, 16, lt)) | 0},${lerp(12, 58, smooth(13, 16, lt)) | 0},1)`]]); c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
    c.globalCompositeOperation = 'screen'; c.fillStyle = G.rg(c, lx, ly, rad * .55, [[0, 'rgba(255,196,116,.22)'], [1, 'rgba(255,170,90,0)']]); c.fillRect(0, 0, W, H); for (let i = 0; i < 46; i++) { const z = hash(i, 1), x = U.mod(hash(i, 2) * 2300 - e.camL * (.5 + z * .8) + noise1(lt * .4 + i, 3) * 50, 2100) - 90, y = U.mod(hash(i, 3) * 1080 + lt * (6 + z * 14), 1080), d = Math.hypot(x - lx, y - ly); c.fillStyle = `rgba(255,220,160,${.55 * clamp(1 - d / rad) * on})`; c.fill(ell(x, y, 1.2 + z * 2.4)); } c.globalCompositeOperation = 'source-over';
    if (on < 1) { c.fillStyle = `rgba(5,3,2,${1 - on})`; c.fillRect(0, 0, W, H); }
    // two lines of narration, then he takes over
    const say = (s, a, b, y, z) => { const q = smooth(a, a + .45, lt) * (1 - smooth(b - .3, b, lt)); if (q > 0) G.text(c, s, W / 2, y - (1 - q) * 8, z, 'FSerifMed', '#f6e9cd', { align: 'center', track: 10, a: q, stroke: `rgba(8,4,2,.6)`, sw: 7 }); };
    say('很久很久以前。准确地说，是六千万年前。', 1.0, 6.2, 930, 54);
    const q = smooth(9.4, 9.8, lt) * (1 - smooth(12.6, 13.0, lt)); if (q > 0) { c.save(); c.globalAlpha = q; G.text(c, '6000 万年前', 1050, 250, 92, 'FSerifBlack', '#fbf0d6', { stroke: 'rgba(20,11,6,.75)', sw: 12 }); G.text(c, '你的祖先。体重约等于半个鸡蛋。', 1054, 318, 42, 'FSerifMed', '#f2dfb7', { stroke: 'rgba(20,11,6,.75)', sw: 8 }); G.text(c, '一步 ＝ 100 万年', 1054, 380, 32, 'FSerifMed', '#d9b987', { stroke: 'rgba(20,11,6,.75)', sw: 7 }); c.restore(); }
  },
  post(b, w, h, e) { },
  cues: [[.6, 'rumble'], [2.5, 'drip'], [3.6, 'title'], [8.7, 'bones'], [9.15, 'pop'], [11.8, 'rexwake'], [13.45, 'inhale'], [14.45, 'sneeze'], [14.8, 'teeth']],
};

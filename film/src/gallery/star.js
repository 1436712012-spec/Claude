'use strict';
// The one who walks. A heart-shaped face, ears a size too big and a cowlick that has never once lain flat.
// Same face from the forest to the phone: `e` runs from 0 (ape) to 1 (us) and the drawing follows it.
// Head space: one unit is the radius of his skull, x to the right, y down, the chin near y = 1.
const U = require('../core/util'), G = require('../core/gfx'), R = require('../core/rig'), P = require('../look/pen');
const { TAU, DEG, clamp, lerp, smooth, mix } = U, { Path2D, spline, poly } = G;

const L2 = (a, b, t) => a.map((p, i) => [lerp(p[0], b[i][0], t), lerp(p[1], b[i][1], t)]);
const closed = (pts, seg = 10) => poly(spline(pts, true, seg));
const open = (pts, seg = 10) => poly(spline(pts, false, seg), false);

// ---------- build ----------
const BODY = {
  ape: { thigh: 46, shin: 44, foot: 50, fh: 15, torso: 104, neck: 2, up: 66, fore: 66, hand: 27, R: 74, wThigh: 27, wKnee: 20, wCalf: 18, wAnk: 13, wHip: 44, wBelly: 50, wChest: 43, wNeck: 30, wSh: 22, wElb: 16, wFore: 16, wWr: 12, tail: 0, crouch: .87, turn: 13, shw: 14 },
  early: { thigh: 58, shin: 56, foot: 48, fh: 14, torso: 102, neck: 4, up: 60, fore: 58, hand: 24, R: 73, wThigh: 24, wKnee: 17, wCalf: 16, wAnk: 11, wHip: 35, wBelly: 39, wChest: 38, wNeck: 23, wSh: 18, wElb: 13, wFore: 13, wWr: 10, tail: 0, crouch: .93, turn: 13, shw: 14 },
  man: { thigh: 72, shin: 69, foot: 46, fh: 14, torso: 98, neck: 8, up: 55, fore: 52, hand: 21, R: 72, wThigh: 21, wKnee: 15, wCalf: 14, wAnk: 9.5, wHip: 28, wBelly: 29, wChest: 32, wNeck: 15, wSh: 15, wElb: 11, wFore: 11, wWr: 8, tail: 0, crouch: .965, turn: 12, shw: 12 },
};
const body = e => (e < .5 ? R.mixBody(BODY.ape, BODY.early, e * 2) : R.mixBody(BODY.early, BODY.man, e * 2 - 1));
const GAIT = { sigma: 1.18, lift: 26, bob: 8, arm: 32, elbow: 26, lean: 5, sway: 1.05, headBob: .6, bias: -14 };

// ---------- head outlines, front and three-quarter, point for point ----------
const HF = [[0, -1.12], [.55, -1], [.9, -.62], [.99, -.18], [.98, .06], [.94, .34], [.74, .7], [.38, .95], [0, 1.02], [-.38, .95], [-.74, .7], [-.94, .34], [-.99, -.18], [-.9, -.62], [-.55, -1]];
const HQ = [[.02, -1.12], [.55, -1], [.85, -.62], [.88, -.2], [.825, .02], [.9, .32], [.8, .67], [.52, .94], [.27, 1.01], [-.1, .92], [-.44, .68], [-.76, .32], [-1.03, -.14], [-.98, -.64], [-.56, -1.02]];
// the pale mask an ape wears; its two lobes become the hairline of a man
const MQ = [[.4, -.36], [.6, -.6], [.84, -.46], [.9, -.1], [.98, .26], [.98, .62], [.72, .92], [.3, .98], [-.06, .78], [-.24, .42], [-.27, .04], [-.3, -.34], [-.08, -.62], [.2, -.6]];
const MF = [[0, -.36], [.28, -.62], [.64, -.5], [.72, -.1], [.74, .26], [.7, .62], [.42, .92], [0, 1], [-.42, .92], [-.7, .62], [-.74, .26], [-.72, -.1], [-.64, -.5], [-.28, -.62]];

// ---------- colour ----------
const INK = '#38190f';
const SKIN = '#f6c79c', PEACH = '#f4cda3', FUR = '#7b4a2a', HAIR = '#3a2018';

// ---------- faces ----------
// bi/bo inner and outer brow height, o eye opening, sm smiling lower lid, pu pupil, m mouth [width, smile, open], x sideways mouth, bl blush
const FACE = {
  calm: { bi: 0, bo: 0, o: 1, sm: 0, pu: 1, m: [.24, .35, 0], x: 0, bl: .5 },
  happy: { bi: .1, bo: .02, o: .96, sm: .35, pu: 1.08, m: [.34, .75, .34], x: 0, bl: .9 },
  laugh: { bi: .14, bo: .04, o: 0, sm: 1, pu: 1, m: [.42, .8, .62], x: 0, bl: 1 },
  wow: { bi: .26, bo: .2, o: 1.24, sm: 0, pu: .72, m: [.16, 0, .56], x: 0, bl: .4 },
  scared: { bi: .3, bo: -.08, o: 1.22, sm: 0, pu: .5, m: [.4, -.5, .34], x: 0, bl: 0, grit: 1 },
  sly: { bi: -.12, bo: .1, o: .62, sm: .3, pu: 1, m: [.32, .7, 0], x: .12, bl: .5, one: .16 },
  sad: { bi: .22, bo: -.1, o: .86, sm: 0, pu: 1.12, m: [.22, -.7, 0], x: 0, bl: .3 },
  tired: { bi: .06, bo: -.06, o: .42, sm: 0, pu: .9, m: [.2, -.25, .1], x: 0, bl: .1, bag: 1 },
  proud: { bi: -.02, bo: .1, o: 0, sm: 1, pu: 1, m: [.3, .8, 0], x: 0, bl: .9 },
  cross: { bi: -.2, bo: .12, o: .82, sm: .1, pu: .85, m: [.26, -.6, .12], x: 0, bl: .3, grit: 1 },
  love: { bi: .16, bo: .04, o: 1.06, sm: .2, pu: 1.3, m: [.3, .8, .26], x: 0, bl: 1.1 },
  hmm: { bi: -.04, bo: .02, o: .84, sm: 0, pu: .95, m: [.16, -.1, 0], x: .1, bl: .4, one: .22 },
};
const NUM = ['bi', 'bo', 'o', 'sm', 'pu', 'x', 'bl'];
const blend = (a, b, t) => { const p = FACE[a] || a, q = FACE[b] || b, o = {}; for (const k of [...NUM, 'grit', 'one', 'bag']) o[k] = lerp(p[k] || 0, q[k] || 0, t); o.m = p.m.map((v, i) => lerp(v, q.m[i], t)); return o; };
const blink = (t, seed = 3) => { let v = 1; for (let i = 0; i < 2; i++) { const w = 2.7 + i * 1.9, n = Math.floor(t / w), c = (n + .25 + .5 * U.hash(n, seed + i)) * w, d = Math.abs(t - c); if (d < .085) v = Math.min(v, smooth(.03, .085, d)); } return v; };

// ---------- the head ----------
/** head(c, look, f, {yaw,pitch,gaze,t,hat}) in head space. yaw 0 faces us, 1 is his walking three-quarter, -1 looks back. */
function head(c, L, f, o = {}) {
  const e = L.e == null ? 1 : L.e, t = o.t || 0, yw = o.yaw == null ? 1 : o.yaw, flip = yw < 0 ? -1 : 1, y = Math.min(1, Math.abs(yw)), pit = o.pitch || 0, gz = o.gaze || [0, 0];
  const skin = L.skin || mix(PEACH, SKIN, smooth(.2, .9, e)), fur = L.fur || FUR, hair = L.hair || mix(fur, HAIR, smooth(.4, 1, e)), ink = L.ink || INK, lw = L.lw || .062, hum = smooth(.45, .95, e), ape = e < .5, apeN = ape ? 1 : 1 - smooth(.5, .92, e);
  const pp = (x, yy, z) => [x * (1 - .28 * y) + z * .58 * y, yy + pit * z * .2]; // a point on the face, turned
  c.save(); c.scale(flip, 1); c.lineJoin = c.lineCap = 'round';
  const gx = gz[0] * flip, gy = gz[1];
  const H = closed(L2(HF, HQ, y)), wob = k => Math.sin(t * 5.2 + k) * .02 + (o.wind || 0) * .04 * Math.sin(t * 9 + k * 1.7);
  const line = (p, w = lw, col = ink) => { c.strokeStyle = col; c.lineWidth = w * 2; c.stroke(p); };
  const fill = (p, col) => { c.fillStyle = col; c.fill(p); };
  const shadeSkin = mix(skin, '#b5563c', .42), hsh = mix(hair, '#12060a', .5), hli = mix(hair, '#ffb066', .36);

  // hair or fur behind everything
  const back0 = ape
    ? P.shape([[.04, -1.24], [.6, -1.11], [.95, -.68], [1.0, -.14], [.99, .34], [.88, .76], [.58, 1.03], [.2, 1.11], [-.24, 1.08], [-.44, 1.19, 1], [-.58, .98], [-.86, 1.03, 1], [-.9, .74], [-1.17, .7, 1], [-1.1, .38], [-1.19, -.02], [-1.13, -.5], [-.92, -.9], [-.5, -1.17]].map(([a, b, k]) => [lerp(a - .02, a, y), b, k]), 8)
    : P.shape([[.82, -.6], [.66, -1.06], [.26, -1.33], [-.26, -1.36], [-.74, -1.16], [-1.13, -.74], [-1.28, -.2], [-1.24, .2], [-1.36 + wob(1), .46, 1], [-1.13, .44], [-1.2 + wob(2), .74, 1], [-.94, .62], [-.92 + wob(3), .92, 1], [-.66, .7], [-.5, .3], [.2, -.3]].map(([a, b, k]) => [lerp(a * .92 + .1, a, y), b, k]), 8);
  // the cowlick grows out of the crown, one outline with the rest
  const sw = Math.sin(t * 7.6) * .07 + (o.lag || 0), kx = lerp(-.02, -.12, y), lick = o.noLick ? null : [[[kx + .02, -1.12], [kx - .1, -1.44], [kx + .06 + sw * .5, -1.7], [kx + .4 + sw * 1.2, -1.69 + sw * .4]], [[kx - .06, -1.12], [kx - .24, -1.36], [kx - .5 + sw * .6, -1.45], [kx - .66 + sw, -1.34 - sw * .3]]].map((q, i) => P.rib(q, i ? .125 : .15, v => Math.pow(1 - v, .62) * (.82 + .3 * Math.sin(Math.PI * v)), 9));
  const back = lick ? P.union(back0, ...lick) : back0;
  if (!o.noBack) { line(back); fill(back, hair); if (!ape) { c.save(); c.clip(back); fill(closed([[-1.5, .1], [-1.1, -.1], [-.7, .2], [-.4, .9], [-1.4, 1.2]]), hsh); c.restore(); } }

  // the far ear peeps out only when he faces us
  const ear = (ex, ey, s, far) => {
    const r = lerp(.36, .27, hum), pt = closed([[ex, ey - r * 1.05], [ex - s * r * .75, ey - r * .95], [ex - s * r * 1.12, ey - r * .1], [ex - s * r * .72, ey + r * .74], [ex - s * r * .05, ey + r * .95], [ex + s * r * .3, ey]]);
    line(pt); fill(pt, skin); c.save(); c.clip(pt); fill(closed([[ex + s * r * .4, ey - r * .55], [ex - s * r * .52, ey - r * .56], [ex - s * r * .72, ey], [ex - s * r * .4, ey + r * .5], [ex + s * r * .4, ey + r * .6]]), mix(skin, '#d9674e', .5)); c.restore();
    if (hum > .5) { c.strokeStyle = mix(skin, ink, .62); c.lineWidth = lw * .8; c.stroke(open([[ex - s * r * .3, ey - r * .5], [ex - s * r * .62, ey - r * .1], [ex - s * r * .3, ey + r * .3]])); }
  };
  if (y < .55) ear(lerp(1.0, .86, y), .16, -1, 1);

  // skull
  if (ape) { c.save(); c.clip(back); c.fillStyle = G.lg(c, .3, -1.3, -.6, 1.1, [[0, U.rgba(mix(fur, '#ffb566', .5), .75)], [.35, U.rgba(fur, 0)], [.6, U.rgba('#2a0f0a', 0)], [1, U.rgba('#2a0f0a', .42)]]); c.fillRect(-2, -2, 4, 4); c.restore(); }
  else { line(H); fill(H, skin); c.save(); c.clip(H); fill(closed([[-1.3, .22], [-1.3, -1.4], [.9, -1.4], [1.1, -.62], [.5, -.72], [-.1, -.66], [-.5, -.34], [-.72, .16]].map(([a, b]) => [lerp(a - .1, a, y), b])), mix(hair, hsh, .45)); c.restore(); }
  // the pale mask, fading out as fur leaves the face
  const M = closed(L2(MF, MQ, y).map(([a, b]) => [a, b]));
  if (apeN > .02) { c.save(); c.globalAlpha *= clamp(apeN * 2); if (ape) { c.strokeStyle = mix(fur, '#1c0a06', .35); c.lineWidth = lw * .9; c.stroke(M); } fill(M, skin); c.restore(); }
  // soft light: cheek warmth, brow shade, jaw shade
  c.save(); c.clip(ape ? M : H);
  c.fillStyle = G.lg(c, .5, -1, -.35, 1.1, [[0, U.rgba('#fff1d2', .5)], [.45, U.rgba('#fff1d2', 0)], [.7, U.rgba(shadeSkin, .1)], [1, U.rgba(shadeSkin, .62)]]); c.fillRect(-2, -2, 4, 4);
  if (!ape) fill(closed([[-1.2, -.6], [.1, -.62], [1.1, -.7], [1.1, -.46], [.62, -.4], [.1, -.38], [-.35, -.1], [-.6, .6], [-1.3, .6]]), U.rgba(shadeSkin, .42)); // shade under the fringe
  const bl = (f.bl || 0) * .55; for (const q of [[-.56, .47, .22], [.6, .47, .17]]) { const [bx, by] = pp(q[0], q[1], .72); c.fillStyle = G.rg(c, bx, by, q[2] * 1.25, [[0, U.rgba('#ff5a3c', bl)], [.55, U.rgba('#ff5a3c', bl * .55)], [1, U.rgba('#ff5a3c', 0)]]); c.fillRect(bx - .4, by - .4, .8, .8); }
  c.restore();

  // muzzle: a soft pillow that flattens into a mouth
  if (apeN > .02) { const [mx, my] = pp(0, .53, .84), m = G.ell(mx, my, .53, .37); c.save(); if (!ape) c.clip(H); c.globalAlpha *= clamp(apeN * 1.6); c.fillStyle = G.rg(c, mx + .1, my - .2, .75, [[0, '#fff0d8'], [.6, mix(skin, '#fff0d8', .5)], [1, U.rgba(mix(skin, '#fff0d8', .2), .0)]]); c.fill(m); c.restore(); }

  // near ear sits over the head
  const enx = lerp(-1.0, -.74, y); ear(enx, .14, 1, 0);

  // ---- eyes ----
  const lid = clamp(f.o * (o.blink == null ? 1 : o.blink), 0, 1.4), EY = [];
  for (const s of [-1, 1]) {
    const near = s < 0, [ex, ey] = pp(s * .4, .11, .645), w = near ? lerp(.225, .235, y) : lerp(.225, .175, y), h = .3 * lerp(1.0, 1.02, e);
    EY.push([ex, ey, w, h, near]); const hh = h * clamp(lid, 0, 1.25);
    if (hh < .055) { // shut: a happy arch or a sleepy one
      const up = f.sm > .5 || o.blink == null ? 1 : -1, a = up > 0 ? -.17 : .1; c.strokeStyle = ink; c.lineWidth = lw * 1.75; c.stroke(open([[ex - w * 1.02, ey + .07 * up], [ex, ey + a], [ex + w * 1.02, ey + .07 * up]])); continue;
    }
    const top = ey - hh * .94, bot = ey + h * .78 * lerp(1, .52, f.sm) * Math.min(1, lid * 1.4);
    const E = P.shape([[ex - w, lerp(top, bot, .5)], [ex - w * .72, top + hh * .22], [ex, top], [ex + w * .72, top + hh * .22], [ex + w, lerp(top, bot, .5)], [ex + w * .68, bot - .03], [ex, bot], [ex - w * .68, bot - .03]], 7);
    c.save(); fill(E, '#fffaf0'); c.clip(E);
    const ir = Math.min(w * .84, .205) * lerp(1, 1.06, f.pu - 1 + 1), ix = ex + (gx * .1 + .02 * y) * (near ? 1 : .8), iy = ey + gy * .1 + .01, ic = L.iris || '#9a5418';
    c.fillStyle = G.lg(c, 0, iy - ir * 1.25, 0, iy + ir * 1.25, [[0, mix(ic, '#1a0805', .68)], [.5, ic], [1, mix(ic, '#ffcf6a', .55)]]); c.fill(G.ell(ix, iy, ir * .98, ir * 1.24));
    c.fillStyle = '#1c0a07'; c.fill(G.ell(ix, iy, ir * .5 * f.pu, ir * .68 * f.pu));
    fill(G.ell(ix, iy + ir * .78, ir * .55, ir * .28), U.rgba('#ffe6a8', .5));
    fill(G.ell(ix - ir * .34, iy - ir * .56, ir * .36, ir * .42), '#ffffff'); fill(G.ell(ix + ir * .42, iy + ir * .36, ir * .15, ir * .17), 'rgba(255,255,255,.9)');
    c.fillStyle = G.lg(c, 0, top, 0, top + .16, [[0, 'rgba(96,40,30,.55)'], [1, 'rgba(96,40,30,0)']]); c.fillRect(ex - .4, top, .8, .2); c.restore();
    // lashes: heavy above, whisper below
    c.strokeStyle = ink; c.lineWidth = lw * 1.7; c.stroke(open([[ex - w * 1.04, lerp(top, bot, near ? .44 : .5)], [ex - w * .72, top + hh * .2], [ex, top - .004], [ex + w * .72, top + hh * .2], [ex + w * 1.04, lerp(top, bot, near ? .5 : .42)]]));
    c.strokeStyle = U.rgba(mix(skin, ink, .7), .8); c.lineWidth = lw * .62; c.stroke(open([[ex - w * .5, bot - .008], [ex, bot + .006], [ex + w * .55, bot - .01]]));
    if (f.bag) { c.strokeStyle = U.rgba('#8a4a5a', .5 * f.bag); c.lineWidth = lw * .8; c.stroke(open([[ex - w * .6, bot + .08], [ex, bot + .12], [ex + w * .6, bot + .08]])); }
  }

  // ---- nose ----
  { const [nx, ny] = pp(0, .38, .97); if (ape) { const n = closed([[nx - .13, ny - .02], [nx - .05, ny - .08], [nx + .08, ny - .08], [nx + .15, ny - .01], [nx + .09, ny + .06], [nx - .07, ny + .06]]); fill(n, '#5a2a1c'); fill(G.ell(nx + .01, ny - .045, .07, .02), 'rgba(255,220,190,.55)'); } else { c.strokeStyle = mix(skin, ink, .5); c.lineWidth = lw * .92; c.stroke(open([[nx + .02, ny - .07], [nx + .065, ny + .01], [nx + .03, ny + .055], [nx - .045, ny + .045]])); } }

  // ---- mouth ----
  { const [mw, sm, op] = f.m, [mx0, my] = pp(0, lerp(.64, .66, hum), .74), mx = mx0 + (f.x || 0), w = mw * lerp(1.15, 1, hum), lx = mx - w * (1 + .15 * y), rx = mx + w * (1 - .22 * y), cy = my - sm * .1, dip = sm * .15;
    if (op > .03) {
      const g = f.grit > .5, up = [[lx, cy], [mx - w * .4, my + dip * .42 - op * .1], [mx + w * .35, my + dip * .42 - op * .1], [rx, cy]], lo = [[rx - .01, cy + op * .22], [mx + w * .46, my + dip * .6 + op * .5], [mx - w * .1, my + dip * .8 + op * .62], [mx - w * .66, my + dip * .5 + op * .42]], q = closed([...up, ...lo], 8);
      fill(q, g ? '#fffaf0' : '#7c1f1d'); c.save(); c.clip(q);
      if (g) { c.strokeStyle = U.rgba(ink, .75); c.lineWidth = lw * .6; c.stroke(open([[lx, my + dip * .6 + op * .14], [mx, my + dip * .6 + op * .2], [rx, my + dip * .5 + op * .1]])); for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(mx + k * w * .27, my - .4); c.lineTo(mx + k * w * .27, my + .5); c.stroke(); } }
      else { fill(G.ell(mx - w * .06, my + dip * .8 + op * .66, w * .62, op * .34), '#ee7a68'); if (op > .2 && sm > .2) fill(closed([[lx, cy - .1], [mx, my + dip * .42 - op * .26], [rx, cy - .1], [rx, cy + .03], [mx, my + dip * .5 + .03], [lx, cy + .03]]), '#fffaf0'); }
      c.restore(); line(q, lw * .62);
    } else { c.strokeStyle = ink; c.lineWidth = lw * 1.35; c.stroke(open([[lx, cy], [mx - w * .3, my + dip * .85], [mx + w * .3, my + dip * .8], [rx, cy - .01]])); if (sm > .2) { c.lineWidth = lw * .9; c.stroke(open([[lx - .035, cy - .03], [lx + .01, cy], [lx + .03, cy + .05]])); } if (op <= .03 && hum > .5) { c.strokeStyle = U.rgba(shadeSkin, .7); c.lineWidth = lw * .7; c.stroke(open([[mx - w * .2, my + dip + .13], [mx + w * .2, my + dip + .125]])); } } }

  // ---- hair, in locks ----
  if (!ape && !o.bald) {
    const j = (a, b, k) => [a, b, k];
    const fr = P.shape([j(-1.05, -.5), j(-.62, -1.08), j(-.05, -1.27), j(.42, -1.2), j(.78, -.92), j(.97, -.52), j(1.0 + wob(4), -.24, 1), j(.84, -.52), j(.76 + wob(5), -.36, 1), j(.6, -.62), j(.42 + wob(6), -.36, 1), j(.26, -.66), j(.02 + wob(7), -.3, 1), j(-.12, -.58), j(-.36 + wob(8), -.12, 1), j(-.47, -.32), j(-.6 + wob(9), .3, 1), j(-.76, 0), j(-1.0, -.1)], 8);
    line(fr); fill(fr, hair); c.save(); c.clip(fr);
    c.fillStyle = G.lg(c, .5, -1.3, -.4, .2, [[0, U.rgba(hli, .5)], [.5, U.rgba(hli, 0)], [1, U.rgba(hsh, .7)]]); c.fillRect(-2, -2, 4, 4);
    c.strokeStyle = U.rgba(hli, .85); c.lineWidth = .075; for (const q of [[[-.5, -.74], [-.34, -.9], [-.12, -.98]], [[.02, -.98], [.24, -.99], [.44, -.92]], [[.54, -.84], [.66, -.72], [.72, -.6]]]) c.stroke(open(q));
    c.strokeStyle = U.rgba(ink, .6); c.lineWidth = lw * .8; for (const q of [[[.26, -.66], [.22, -.86], [.08, -1.06]], [[-.12, -.58], [-.24, -.82], [-.2, -1.06]], [[.6, -.62], [.58, -.82], [.44, -1.02]], [[-.47, -.32], [-.6, -.58], [-.52, -.88]]]) c.stroke(open(q)); c.restore();
  } else if (ape) { // a few licks of fur over the brow
    const x0 = lerp(0, .4, y); const tf = P.shape([[x0 - .5, -.78], [x0 - .2, -1.08], [x0 + .24, -1.02], [x0 + .42, -.74], [x0 + .24, -.56, 1], [x0 + .13, -.68], [x0 + .01, -.34, 1], [x0 - .11, -.64], [x0 - .28, -.5, 1]], 7); fill(tf, fur);
    c.strokeStyle = mix(fur, '#1c0a06', .4); c.lineWidth = lw * .8; c.stroke(open([[x0 - .28, -.5], [x0 - .11, -.64], [x0 + .01, -.34], [x0 + .13, -.68], [x0 + .24, -.56]], 2));
    c.save(); c.clip(back); c.strokeStyle = U.rgba(mix(fur, '#1c0a06', .42), .8); c.lineWidth = lw * .62; for (const [a, b, r] of [[-.7, -.62, -.7], [-.34, -.92, -.35], [-.93, -.18, -1.1], [-.62, .72, -2.1], [-.3, .92, -2.5]]) { c.save(); c.translate(a, b); c.rotate(r); c.stroke(open([[-.11, .03], [-.05, -.05], [0, .02], [.05, -.06], [.11, .02]], 3)); c.restore(); } c.restore();
  }
  // brows go over the hair, so a feeling is never hidden
  for (const s of [-1, 1]) { const [bx, by] = pp(s * .4, -.27, .67), k = s < 0 ? 1 : lerp(1, .76, y), inn = -s, up = (s < 0 ? f.one || 0 : 0), bi = by - f.bi * .72 - up - (f.o > 1 ? (f.o - 1) * .3 : 0), bo = by - f.bo * .72 - up - (f.o > 1 ? (f.o - 1) * .3 : 0), w = .235 * k, th = lerp(.062, .058, hum);
    c.fillStyle = ape ? mix(fur, '#1c0a06', .5) : mix(hair, '#120806', .25); c.fill(P.rib([[bx + inn * w, bi + .02], [bx + inn * w * .2, (bi + bo) / 2 - .045], [bx - inn * w * 1.02, bo + .035]], th, q => .55 + .75 * Math.sin(Math.PI * Math.pow(q, .7)) * (1 - q * .45))); }
  if (o.over) o.over(c, { pp, y, line, fill, EY, ink, lw, t, f });
  c.restore();
}

// ---------- hands and feet ----------
/** hand at the wrist, pointing along ang (radians). th: which side the thumb is on. */
function hand(c, p, ang, h, pose, skin, ink, lw, th = -1, warm = '#b5563c') {
  c.save(); c.translate(p[0], p[1]); c.rotate(ang); c.scale(h, h * th * -1); c.lineJoin = c.lineCap = 'round'; const w = lw / h;
  const fin = (pts, r) => P.rib(pts, r, v => .92 - .22 * v * v, 7), parts = [];
  const palm = closed([[-.12, -.28], [.2, -.42], [.58, -.4], [.76, -.12], [.72, .26], [.42, .42], [.04, .34], [-.14, .22]]);
  if (pose === 'open') { parts.push(fin([[.6, -.3], [.95, -.42], [1.25, -.46]], .135), fin([[.68, -.1], [1.05, -.14], [1.38, -.14]], .14), fin([[.66, .12], [1.02, .16], [1.3, .2]], .135), fin([[.5, .3], [.8, .44], [1.02, .52]], .12), fin([[.12, -.3], [.2, -.62], [.38, -.86]], .15)); }
  else if (pose === 'point') { parts.push(fin([[.6, -.26], [1.0, -.3], [1.42, -.3]], .14), fin([[.16, -.3], [.4, -.52], [.66, -.5]], .14)); }
  else if (pose === 'reach') { parts.push(fin([[.6, -.28], [.98, -.4], [1.2, -.26]], .14), fin([[.66, -.04], [1.08, -.1], [1.32, .06]], .145), fin([[.62, .18], [.98, .22], [1.18, .36]], .135), fin([[.14, -.28], [.3, -.6], [.62, -.72]], .15)); }
  else if (pose === 'fist') { parts.push(G.ell(.42, .02, .46, .44), fin([[.12, -.3], [.36, -.42], [.62, -.24]], .15)); }
  else { parts.push(fin([[.6, -.16], [.92, -.08], [.98, .2]], .17), fin([[.54, .1], [.8, .24], [.72, .46]], .16), fin([[.14, -.28], [.42, -.46], [.72, -.36]], .145)); }
  const u = P.union(palm, ...parts); c.strokeStyle = ink; c.lineWidth = w * 2; c.stroke(u); c.fillStyle = skin; c.fill(u);
  c.save(); c.clip(u); c.fillStyle = U.rgba(mix(skin, warm, .5), .5); c.fill(closed([[-.3, .1], [.4, .22], [.9, .1], [1.4, .3], [1.4, .9], [-.3, .9]])); c.restore();
  c.strokeStyle = U.rgba(ink, .8); c.lineWidth = w * .8;
  if (pose === 'fist') for (const y of [-.06, .16]) { c.beginPath(); c.moveTo(.6, y); c.quadraticCurveTo(.76, y + .02, .84, y + .06); c.stroke(); }
  else if (pose === 'relax' || !pose) { c.beginPath(); c.moveTo(.62, .12); c.quadraticCurveTo(.8, .2, .84, .3); c.stroke(); }
  c.restore();
}
/** foot below the ankle: sole at +fh, pitched by a degrees */
function foot(c, p, a, F, fh, kind, col, ink, lw, o = {}) {
  c.save(); c.translate(p[0], p[1]); c.rotate(a * DEG); c.lineJoin = c.lineCap = 'round'; const q = (x, y) => [x * F, fh + y * F], bend = Math.max(0, a) * .012;
  const line = (d, w = lw) => { c.strokeStyle = ink; c.lineWidth = w * 2; c.stroke(d); }, fill = (d, k) => { c.fillStyle = k; c.fill(d); };
  if (kind === 'ape') { const f = closed([q(-.34, -.1), q(-.26, -.42), q(.06, -.44), q(.42, -.3), q(.8, -.24 - bend), q(.92, -.1 - bend), q(.8, 0), q(.2, .01), q(-.2, .01)]); line(f); fill(f, col); const toe = closed([q(.28, -.2), q(.5, -.36), q(.66, -.3), q(.6, -.12), q(.4, -.04)]); line(toe, lw * .8); fill(toe, col); }
  else if (kind === 'bare') { const f = closed([q(-.3, -.12), q(-.26, -.42), q(.04, -.46), q(.34, -.28), q(.66, -.2 - bend), q(.8, -.1 - bend), q(.7, 0), q(.2, .01), q(-.2, .01)]); line(f); fill(f, col); c.strokeStyle = U.rgba(ink, .7); c.lineWidth = lw * .8; for (const x of [.56, .66]) { c.beginPath(); c.moveTo(...q(x, -.02)); c.lineTo(...q(x + .02, -.1)); c.stroke(); } if (o.strap) { c.strokeStyle = o.strap; c.lineWidth = lw * 1.6; c.beginPath(); c.moveTo(...q(-.12, -.42)); c.quadraticCurveTo(...q(.2, -.2), ...q(.5, -.12)); c.stroke(); const so = closed([q(-.36, -.06), q(.2, -.03), q(.84, -.07), q(.84, .06), q(-.34, .06)]); line(so, lw * .7); fill(so, o.strap); } }
  else {
    const top = kind === 'boot' ? -.95 : kind === 'cloth' ? -.5 : -.56, f = closed([q(-.38, -.06), q(-.36, -.36), q(-.28, top), q(.12, top - .02), q(.26, -.42), q(.56, -.34), q(.86, -.24 - bend), q(.94, -.06), q(.7, .02), q(0, .02)], 8);
    line(f); fill(f, col); c.save(); c.clip(f); fill(closed([q(-.5, .1), q(-.5, -.5), q(-.1, -.18), q(.5, -.1), q(1.1, -.12), q(1.1, .1)]), U.rgba('#200a14', .22)); c.restore();
    if (o.sole) { const so = closed([q(-.4, -.13), q(.2, -.1), q(.98, -.12 - bend), q(.98, .03), q(.3, .06), q(-.38, .06)]); line(so, lw * .8); fill(so, o.sole); }
    if (o.lace) { c.strokeStyle = o.lace; c.lineWidth = lw; for (const [x, y] of [[.16, -.46], [.3, -.4], [.44, -.34]]) { c.beginPath(); c.moveTo(...q(x, y)); c.lineTo(...q(x + .1, y + .13)); c.stroke(); } }
    if (o.band) { c.strokeStyle = o.band; c.lineWidth = lw * 1.5; c.beginPath(); c.moveTo(...q(.02, -.12)); c.quadraticCurveTo(...q(.2, -.36), ...q(.4, -.12)); c.stroke(); }
  }
  c.restore();
}

// ---------- the whole of him ----------
const norm = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
/**
 * draw(c, S, f, W, o): S solved pose, f face, W clothes, o {t, gaze, blink, headOver, hold, noHead}
 * W { e, top:{c, sleeve 0..1, w, stripe, neck, len, trim, open}, legs:{c, len, w, cuff}, robe:{c, len, trim, w}, sash, shoe:{kind, c, sole..}, scarf, hat(fn), pack(fn), bandana }
 */
function draw(c, S, f, W, o = {}) {
  const e = W.e == null ? 1 : W.e, B = S.B, t = o.t == null ? S.t : o.t, ape = e < .5, ink = W.ink || INK, lw = W.lw || 3.5, hum = smooth(.45, .95, e);
  const skin = W.skin || mix(PEACH, SKIN, smooth(.2, .9, e)), fur = W.fur || FUR, flesh = ape ? fur : skin, dim = k => mix(k, '#1d0c22', .34);
  const line = (p, w = lw) => { c.strokeStyle = ink; c.lineWidth = w * 2; c.stroke(p); }, fill = (p, k) => { c.fillStyle = k; c.fill(p); };
  const clipd = (p, fn) => { c.save(); c.clip(p); fn(); c.restore(); };
  c.save(); c.lineJoin = c.lineCap = 'round';
  if (S.spin) { const q = S.spinAt || S.hip; c.translate(q[0], q[1]); c.rotate(S.spin); c.translate(-q[0], -q[1]); }
  // a tube with a soft shaded side, lit from the front
  const tube = (a, b, d, w, col, { far, end = 1, pat, open: op } = {}) => { const k = far ? dim(col) : col, p = poly(G.limb(a, b, d, w, .42, 0, { cap0: .9, cap1: end })), sh = poly(G.limb(a, b, d, w.map(v => [-v * .12, v * 1.2]), .42)), hi = poly(G.limb(a, b, d, w.map(v => [v * .84, -v * .46]), .42)); if (!op) line(p); fill(p, k); clipd(p, () => { if (pat) pat(a, b, d, w); fill(sh, U.rgba(mix(k, '#24104a', .62), .42)); fill(hi, U.rgba(mix(k, '#fff2c8', .62), far ? .1 : .3)); }); return p; };
  const tw = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

  // ---- limbs ----
  const arm = (k, far) => {
    const a = S.arms[k], T = W.top, wA = [B.wSh, B.wElb, B.wFore, B.wWr], sl = T ? (T.sleeve == null ? 1 : T.sleeve) : 0, hc = far ? dim(skin) : skin;
    if (W.behindHand && !far) W.behindHand(c, a, S);
    if (o.hold && o.hold[k] && o.hold[k].under) o.hold[k].under(c, a, S, far);
    hand(c, a.ha, a.ang, B.hand * 1.12, a.pose, hc, ink, lw, k === 'R' ? 1 : 1);
    if (sl < 1) { tube(a.sh, a.el, a.ha, wA, ape ? fur : skin, { far }); if (ape) { const w = B.wWr; c.fillStyle = far ? dim(fur) : fur; } }
    if (sl > 0) { const w = T.w || 1.22, flare = T.flare || 0; if (sl >= .62) { const end = sl >= 1 ? a.ha : tw(a.el, a.ha, (sl - .5) * 2), ex = norm(a.el, end); tube(a.sh, a.el, [end[0] - ex[0] * 3, end[1] - ex[1] * 3], [B.wSh * w, B.wElb * w * 1.06, B.wFore * w * 1.05 + flare * .5, B.wWr * w * 1.2 + flare], T.c, { far, end: .3, pat: T.pat && ((p, q, r, ww) => T.pat(c, p, q, r, ww, far)) }); if (T.cuff) { const n = [ex[1], -ex[0]], r = B.wWr * w * 1.28 + flare, m = poly([[end[0] - ex[0] * 9 + n[0] * r, end[1] - ex[1] * 9 + n[1] * r], [end[0] + n[0] * r, end[1] + n[1] * r], [end[0] - n[0] * r, end[1] - n[1] * r], [end[0] - ex[0] * 9 - n[0] * r, end[1] - ex[1] * 9 - n[1] * r]]); line(m, lw * .7); fill(m, far ? dim(T.cuff) : T.cuff); } }
      else { const en = tw(a.sh, a.el, sl * 1.55), md = tw(a.sh, en, .5); tube(a.sh, md, en, [B.wSh * w, B.wSh * w * 1.02, B.wSh * w, B.wSh * w * .98 + flare], T.c, { far, end: .3, pat: T.pat && ((p, q, r, ww) => T.pat(c, p, q, r, ww, far)) }); } }
    if (o.hold && o.hold[k] && o.hold[k].over) o.hold[k].over(c, a, S, far);
  };
  if (o.only) { arm(o.only, false); c.restore(); return; }
  const leg = (k, far) => {
    const l = S.legs[k], g = W.legs, sk = far ? dim(skin) : skin, SH = W.shoe || { kind: ape ? 'ape' : 'bare' };
    const ln = g ? (g.len == null ? 1 : g.len) : 0;
    if (ln < .98) tube(l.hip, l.kn, l.an, [B.wThigh, B.wKnee, B.wCalf, B.wAnk], ape ? fur : skin, { far });
    foot(c, l.an, l.a, B.foot, B.fh, SH.kind, far ? dim(SH.c || (ape ? skin : skin)) : SH.c || skin, ink, lw, SH);
    if (ln < .98 && (SH.kind === 'ape' || SH.kind === 'bare')) fill(G.ell(l.an[0], l.an[1] - 3, B.wAnk * .92, B.wAnk), ape ? (far ? dim(fur) : fur) : sk);
    if (g) { const w = g.w || 1.16, end = ln >= .98 ? [l.an[0], l.an[1] + 1] : tw(l.kn, l.an, Math.max(.02, ln * 2 - 1)); const kn = ln < .5 ? tw(l.hip, l.kn, .5) : l.kn, e2 = ln < .5 ? tw(l.hip, l.kn, .92) : end; tube(l.hip, kn, e2, [B.wThigh * w, B.wKnee * w * 1.12, B.wCalf * w * (g.flare ? 1.2 : 1.05), (ln < .98 ? B.wCalf * w * 1.12 : B.wAnk * w * 1.25) * (g.flare || 1)], g.c, { far, end: .3 }); if (g.cuff) { const d = norm(kn, e2), n = [d[1], -d[0]], r = B.wAnk * w * 1.4 * (g.flare || 1), m = poly([[e2[0] - d[0] * 8 + n[0] * r, e2[1] - d[1] * 8 + n[1] * r], [e2[0] + d[0] * 2 + n[0] * r, e2[1] + d[1] * 2 + n[1] * r], [e2[0] + d[0] * 2 - n[0] * r, e2[1] + d[1] * 2 - n[1] * r], [e2[0] - d[0] * 8 - n[0] * r, e2[1] - d[1] * 8 - n[1] * r]]); line(m, lw * .7); fill(m, far ? dim(g.cuff) : g.cuff); } }
  };

  // ---- trunk ----
  const [h0, s1, s2, s3] = S.spine, up = norm(h0, s3), sd = [-up[1], up[0]]; // sd points forward
  const at = (p, w) => [p[0] + sd[0] * w, p[1] + sd[1] * w], bel = Math.sin(TAU * S.phi) * 1.2;
  const lowT = W.top && W.top.len || 0, dn = k => [h0[0] - up[0] * k, h0[1] - up[1] * k];
  const trunk = (g = 0, drop = 10) => closed([at(tw(s2, s3, .96), -B.wChest * .5 - g), at(tw(s2, s3, .45), -B.wChest * .98 - g), at(s1, -B.wBelly * .98 - g), at(h0, -B.wHip * 1.02 - g), at(dn(drop), -B.wHip * .86 - g), at(dn(drop + 5), 0), at(dn(drop), B.wHip * .84 + g), at(h0, B.wHip * .98 + g), at(s1, B.wBelly * (ape ? 1.14 : 1.04) + g + bel), at(tw(s2, s3, .3), B.wChest * 1.04 + g), at(tw(s2, s3, .92), B.wChest * .62 + g)], 9);
  const torso = () => {
    const T = W.top, p = trunk(T ? 2.5 : 0, T ? 10 + lowT * 34 : 10), k = T ? T.c : flesh;
    const nb = closed([at(tw(s2, s3, .8), -B.wNeck * 1.1), at(S.neckTop, -B.wNeck), at(S.neckTop, B.wNeck), at(tw(s2, s3, .8), B.wNeck * 1.2)]); if (!ape) { line(nb); fill(nb, mix(skin, '#8f4030', .3)); }
    line(p); fill(p, k);
    clipd(p, () => {
      if (ape) { fill(closed([at(tw(s2, s3, .5), B.wChest * .1), at(tw(s2, s3, .7), B.wChest * 1.2), at(s1, B.wBelly * 1.4), at(h0, B.wHip * 1.2), at(dn(6), B.wHip * .2), at(h0, -B.wHip * .05), at(s1, B.wBelly * .02)]), mix(skin, fur, .12)); c.strokeStyle = U.rgba(mix(fur, '#1c0a06', .4), .7); c.lineWidth = lw * .55; for (const [q, w] of [[tw(s2, s3, .2), -.62], [s1, -.7], [tw(h0, s1, .3), -.55]]) { const b = at(q, B.wBelly * w); c.beginPath(); c.moveTo(b[0] - 7, b[1]); c.lineTo(b[0] - 3, b[1] + 7); c.lineTo(b[0] + 1, b[1] + 1); c.lineTo(b[0] + 5, b[1] + 8); c.stroke(); } }
      if (T && T.pat) T.pat(c, tw(s2, s3, 1), s1, dn(14 + lowT * 34), [B.wChest, B.wBelly, B.wHip, B.wHip], false, true);
      fill(closed([at(s3, -B.wChest * 1.6), at(s3, -B.wChest * .5), at(tw(s1, s2, .5), -B.wBelly * .42), at(dn(20), -B.wHip * .3), at(dn(60), B.wHip * 1.4), at(dn(60), -B.wHip * 2), at(s1, -B.wBelly * 2)]), U.rgba(mix(k, '#24104a', .62), .42));
      fill(closed([at(tw(s2, s3, .8), B.wChest * .8), at(tw(s2, s3, .2), B.wChest * .84), at(s1, B.wBelly * .86), at(s1, B.wBelly * 1.6), at(s3, B.wChest * 1.6)]), U.rgba(mix(k, '#fff2c8', .62), .34));
      if (T && !T.plain) { c.strokeStyle = U.rgba(mix(k, '#1d0c22', .62), .7); c.lineWidth = lw * .7; for (const [q, a, b] of [[tw(h0, s1, .55), -.75, -.1], [tw(h0, s1, .2), -.5, .2]]) { const u = at(q, B.wBelly * a), v = at(q, B.wBelly * b); c.beginPath(); c.moveTo(u[0], u[1]); c.quadraticCurveTo((u[0] + v[0]) / 2, u[1] + 9, v[0], v[1] + 3); c.stroke(); } }
    });
    if (T && T.neck === 'wrap') { const a = at(tw(s2, s3, .98), -B.wNeck * .3), b = at(s1, B.wBelly * .52), d = at(tw(s2, s3, .98), B.wNeck * 1.35), v = P.rib([a, tw(a, b, .55), b], 5.5, () => 1), u = P.rib([d, tw(d, b, .5), b], 5.5, () => 1); fill(closed([a, d, at(s2, B.wChest * .42)]), mix(skin, '#c9785a', .2)); for (const q of [u, v]) { line(q, lw * .7); fill(q, T.trim || '#fff4dc'); } }
    if (T && T.neck === 'crew') { const r = P.rib([at(tw(s2, s3, .98), -B.wNeck * 1.15), at(tw(s2, s3, .78), B.wNeck * .5), at(tw(s2, s3, .96), B.wNeck * 1.5)], 4.6, () => 1); line(r, lw * .7); fill(r, T.trim || T.c); }
    if (T && T.neck === 'collar') { for (const s of [-1, 1]) { const q = closed([at(tw(s2, s3, 1.04), s * B.wNeck * .5), at(tw(s2, s3, 1.02), s * B.wNeck * 1.9), at(tw(s2, s3, .66), s * B.wNeck * 1.7 + 4), at(tw(s2, s3, .72), 5)], 5); line(q, lw * .8); fill(q, T.trim || U.lighten(T.c, .12)); } if (T.buttons) for (let i = 0; i < T.buttons; i++) { const q = at(tw(tw(s2, s3, .56), dn(4), i / (T.buttons - .2)), 6); fill(G.ell(q[0], q[1], 3, 3), T.btn || '#e9d08a'); } }
    if (W.sash) { const a = at(tw(h0, s1, .28), -B.wBelly * 1.06 - 2), b = at(tw(h0, s1, .28), B.wBelly * 1.1 + 2), m = at(tw(h0, s1, .04), 0), q = P.rib([a, m, b], 7.5, () => 1); line(q, lw * .8); fill(q, W.sash); const w = Math.sin(t * 5.5) * 5, tl = P.rib([at(tw(h0, s1, .1), -B.wBelly * .82), at(dn(16), -B.wBelly * 1.2 - w), at(dn(44), -B.wBelly * 1.34 - w * 2.2)], 6.5, v => 1 - v * .25); line(tl, lw * .8); fill(tl, W.sash); }
  };
  const skirt = () => { // robe, tunic or gown: hangs from the waist and follows both knees
    const g = W.robe; if (!g) return; const L = S.legs, q = g.len, wv = Math.sin(TAU * S.phi + .8) * 4, A = [L.L, L.R].map(l => (q <= .5 ? tw(l.hip, l.kn, q * 2) : tw(l.kn, l.an, q * 2 - 1))), y = Math.max(A[0][1], A[1][1]), xb = Math.min(A[0][0], A[1][0], h0[0] - 8) - B.wThigh * (g.w || 1.05) - 4 - wv, xf = Math.max(A[0][0], A[1][0], h0[0] + 8) + B.wThigh * (g.w || 1.05) + 2 - wv * .4;
    const p = P.shape([[...at(s1, -B.wBelly - 2), 1], at(h0, -B.wHip - 6), [lerp(at(h0, -B.wHip)[0], xb, .7) - 4, lerp(h0[1], y, .6)], [xb, y - 4, 1], [lerp(xb, xf, .3), y + 5 + wv * .4], [lerp(xb, xf, .7), y + 4 - wv * .4], [xf, y - 6, 1], [lerp(at(h0, B.wHip)[0], xf, .7) + 4, lerp(h0[1], y, .5)], at(h0, B.wHip + 6), [...at(s1, B.wBelly + 3), 1]], 8);
    line(p); fill(p, g.c); clipd(p, () => { if (g.pat) g.pat(c, xb, h0[1] - 40, xf, y + 8); fill(closed([[xb - 20, h0[1] - 30], [lerp(xb, xf, .24), h0[1] - 20], [lerp(xb, xf, .34), y + 10], [xb - 20, y + 10]]), U.rgba(mix(g.c, '#24104a', .62), .42)); c.strokeStyle = U.rgba(mix(g.c, '#1d0c22', .6), .75); c.lineWidth = lw * .8; for (const u of [.4, .62, .8]) { c.beginPath(); c.moveTo(lerp(h0[0] - B.wHip * .5, h0[0] + B.wHip * .7, u), h0[1] + 6); c.quadraticCurveTo(lerp(xb, xf, u) + 4, lerp(h0[1], y, .5), lerp(xb, xf, u) - wv, y); c.stroke(); } if (g.trim) { c.strokeStyle = g.trim; c.lineWidth = 9; c.beginPath(); c.moveTo(xb, y - 2); c.quadraticCurveTo((xb + xf) / 2, y + 8, xf, y - 4); c.stroke(); } });
  };

  // ---- put him together, back to front ----
  if (W.back) W.back(c, S, { line, fill, at, tw, lw, ink, t });
  if (!o.noFar) arm('L', true); leg('L', true);
  if (!W.robe) leg('R', false); else leg('R', false);
  if (W.robe) { skirt(); torso(); } else torso();
  if (W.mid) W.mid(c, S, { line, fill, clipd, at, tw, lw, ink, t, s1, s2, s3, h0 });
  const hd = S.head, sc = (W.scarf || null);
  const scarf = () => { const n = S.neckTop, w = Math.sin(t * 6.2), tail = P.rib([[n[0] - 10, n[1] + 6], [n[0] - 44, n[1] + 2 + w * 6], [n[0] - 78, n[1] + 16 - w * 9], [n[0] - 108, n[1] + 8 + w * 10]], 11, v => .75 + .5 * v); line(tail); fill(tail, sc); clipd(tail, () => { c.strokeStyle = U.rgba(mix(sc, '#24104a', .6), .6); c.lineWidth = 3; c.beginPath(); c.moveTo(n[0] - 20, n[1] + 10); c.quadraticCurveTo(n[0] - 60, n[1] + 16 - w * 4, n[0] - 104, n[1] + 14 + w * 8); c.stroke(); }); const q = closed([[n[0] - 27, n[1] - 1], [n[0] - 20, n[1] + 17], [n[0] + 8, n[1] + 24], [n[0] + 33, n[1] + 13], [n[0] + 34, n[1] - 4], [n[0] + 4, n[1] + 5]]); line(q); fill(q, sc); clipd(q, () => fill(closed([[n[0] - 40, n[1] + 10], [n[0] + 6, n[1] + 14], [n[0] + 44, n[1] + 4], [n[0] + 40, n[1] + 40], [n[0] - 40, n[1] + 40]]), U.rgba(mix(sc, '#24104a', .6), .45))); };
  if (!W.nearArmFront) { }
  if (!o.noHead) {
    if (sc) scarf();
    c.save(); c.translate(hd.c[0], hd.c[1]); c.rotate((hd.pitch * .55 + hd.roll) * DEG); c.scale(hd.R, hd.R);
    const yw = clamp(hd.yaw / 42, -1.25, 1.25);
    if (W.hatBack) W.hatBack(c, { t, lw: lw / hd.R, ink, y: yw, open, closed });
    head(c, { e, skin: W.skin, fur: W.fur, hair: W.hair, iris: W.iris, ink, lw: lw / hd.R * 1.02 }, f, { yaw: yw, pitch: hd.pitch / 40, gaze: o.gaze, t, blink: o.blink == null ? blink(t, W.seed || 3) : o.blink, lag: S.bobv * .012, wind: o.wind, over: W.hat, noLick: W.noLick });
    c.restore();
  }
  if (!o.noArm) arm('R', false);
  if (W.front) W.front(c, S, { line, fill, at, tw, lw, ink, t });
  c.restore();
}

module.exports = { BODY, body, GAIT, FACE, blend, blink, head, hand, foot, draw, INK, SKIN, PEACH, FUR, HAIR, closed, open, L2 };

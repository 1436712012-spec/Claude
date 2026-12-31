'use strict';
// The walker's skeleton. Feet are planted in world space, so they never slide however speed or camera change.
// Local space: origin on the ground under the hips, x forward, y down (up is negative).
const { TAU, DEG, clamp, lerp, smooth, mod, hump } = require('./util');

const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mixP = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

// Two-bone inverse kinematics. dir = +1 bends the joint forward, -1 backward.
function ik(a, c, l1, l2, dir) {
  let dx = c[0] - a[0], dy = c[1] - a[1], d = Math.hypot(dx, dy) || 1e-3; const m = (l1 + l2) * .9995, n = Math.abs(l1 - l2) * 1.02 + 1;
  if (d > m) { c = [a[0] + dx / d * m, a[1] + dy / d * m]; d = m; } else if (d < n) { c = [a[0] + dx / d * n, a[1] + dy / d * n]; d = n; }
  dx = c[0] - a[0]; dy = c[1] - a[1];
  const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), ux = dx / d, uy = dy / d;
  return { j: [a[0] + ux * k + uy * h * dir, a[1] + uy * k - ux * h * dir], e: c };
}

// Body plans, in pixels for an adult about 470 tall at zoom 1.
const BODY = {
  // small nocturnal insect-eater: huge eyes, long tail
  archi: { thigh: 40, shin: 42, foot: 34, fh: 9, torso: 86, neck: 14, up: 34, fore: 36, hand: 17, R: 50, muz: .55, brow: 0, ear: 1.05, eye: 1.5, wThigh: 17, wKnee: 9, wCalf: 9, wAnk: 6, wHip: 29, wBelly: 30, wChest: 26, wNeck: 18, wSh: 11, wElb: 7, wFore: 7, wWr: 5, tail: 190, crouch: .72 },
  monkey: { thigh: 58, shin: 58, foot: 44, fh: 12, torso: 116, neck: 18, up: 60, fore: 60, hand: 24, R: 56, muz: .85, brow: .5, ear: 1.05, eye: 1.12, wThigh: 23, wKnee: 14, wCalf: 14, wAnk: 9, wHip: 36, wBelly: 40, wChest: 37, wNeck: 24, wSh: 16, wElb: 10, wFore: 11, wWr: 8, tail: 200, crouch: .8 },
  ape: { thigh: 72, shin: 68, foot: 60, fh: 17, torso: 134, neck: 20, up: 92, fore: 90, hand: 34, R: 67, muz: 1, brow: 1, ear: 1.05, eye: 1, wThigh: 32, wKnee: 22, wCalf: 22, wAnk: 14, wHip: 45, wBelly: 60, wChest: 58, wNeck: 38, wSh: 27, wElb: 17, wFore: 19, wWr: 12, tail: 0, crouch: .84 },
  lucy: { thigh: 80, shin: 76, foot: 56, fh: 16, torso: 126, neck: 20, up: 84, fore: 82, hand: 30, R: 66, muz: .8, brow: .85, ear: .95, eye: 1, wThigh: 28, wKnee: 19, wCalf: 19, wAnk: 12, wHip: 40, wBelly: 50, wChest: 48, wNeck: 30, wSh: 22, wElb: 14, wFore: 15, wWr: 10, tail: 0, crouch: .9 },
  erectus: { thigh: 100, shin: 95, foot: 54, fh: 16, torso: 120, neck: 21, up: 80, fore: 77, hand: 27, R: 61, muz: .2, brow: .7, ear: .85, eye: 1, wThigh: 25, wKnee: 16.5, wCalf: 17, wAnk: 10.5, wHip: 29, wBelly: 32, wChest: 41, wNeck: 20, wSh: 19, wElb: 12.5, wFore: 13, wWr: 8.6, tail: 0, crouch: .945 },
  sapiens: { thigh: 109, shin: 104, foot: 50, fh: 15, torso: 116, neck: 25, up: 76, fore: 73, hand: 24, R: 56, muz: 0, brow: 0, ear: .74, eye: 1, wThigh: 22.5, wKnee: 14.5, wCalf: 14.5, wAnk: 8.6, wHip: 25.5, wBelly: 26.5, wChest: 35, wNeck: 13, wSh: 15.5, wElb: 10, wFore: 10.4, wWr: 7.4, tail: 0, crouch: .962 },
};
const mixBody = (a, b, t) => { const o = {}; for (const k in a) o[k] = lerp(a[k], b[k], t); return o; };

// How the body moves. All of these can be overridden or animated per scene.
const GAIT = {
  sigma: 1.2, lift: 20, bob: 6, sway: 1, arm: 26, elbow: 22, lean: 5, hunch: 0, bias: -20, quad: 0, toe: 1, heel: 1, headBob: .5, kneeOut: 0, armBias: 4,
};
// Uniform walk helper for extras: speed px/s, steps per second.
const pace = (v, cad = 2, x0 = 0, p0 = 0) => ({ x: t => x0 + v * t, phi: t => p0 + cad * t, tOf: p => (p - p0) / cad });

function footPath(M, f, t, root, sg, bias, F, fh, lift, g) {
  const phi = M.phi(t), k = Math.floor((phi - f) / 2) * 2 + f, u = phi - k;
  const px = q => M.x(M.tOf(q + sg / 2)) + bias - root;
  const st = (q, a) => { // ankle position and pitch through stance
    const th = a < .13 ? lerp(-20 * g.toe, 0, a / .13) : a < .56 ? 0 : 58 * g.heel * ((a - .56) / .44) ** 1.7, r = th * DEG, x = px(q);
    const piv = th >= 0 ? .42 * F : -.28 * F, v = rot(-piv, -fh, r);
    return { p: [x + piv + v[0], v[1]], a: th };
  };
  if (u < sg) { const s = st(k, u / sg); return { ...s, planted: true, u: u / sg, k }; }
  const s = (u - sg) / (2 - sg), A = st(k, 1), B = st(k + 2, 0), e = s * s * (3 - 2 * s) * .75 + s * .25;
  const a = s < .4 ? lerp(A.a, 24, smooth(0, .4, s)) : lerp(24, B.a, smooth(.4, 1, s));
  return { p: [lerp(A.p[0], B.p[0], e), lerp(A.p[1], B.p[1], s) - lift * Math.sin(Math.PI * Math.pow(s, .82))], a, planted: false, u: s, k };
}

/**
 * Solve a full pose.
 * B body plan · M motion {x, phi, tOf} · G gait overrides · A acting overrides:
 *   hip:[dx,dy] torso lean/hunch, hands {R,L}: {p:[x,y], w, from:'sh'|'head'|'root'|'hip', a, pose}, feet {R,L}: {p,w,a}
 *   head {yaw,pitch,roll,dx,dy}, squash, spin, jump
 */
function solve(t, B, M, G = {}, A = {}) {
  const g = { ...GAIT, ...G }, phi = M.phi(t), root = M.x(t), c = Math.cos(Math.PI * phi), s = Math.sin(Math.PI * phi);
  const leg = B.thigh + B.shin;
  const fR = footPath(M, 0, t, root, g.sigma, g.bias, B.foot, B.fh, g.lift, g), fL = footPath(M, 1, t, root, g.sigma, g.bias, B.foot, B.fh, g.lift, g);
  const feet = { R: { ...fR }, L: { ...fL } };
  const bob = g.bob * Math.cos(TAU * (phi - .14));
  let hip = [(A.hip ? A.hip[0] : 0) + 2.5 * Math.sin(TAU * phi), -(leg * (A.crouch || B.crouch) + B.fh) + bob + (A.hip ? A.hip[1] : 0)];
  const air = A.jump || 0; hip[1] -= air;
  for (const k of ['R', 'L']) {
    const o = A.feet && A.feet[k]; if (o) { const p = o.from === 'root' ? o.p : add(hip, o.p); feet[k].p = mixP(feet[k].p, p, o.w == null ? 1 : o.w); feet[k].a = lerp(feet[k].a, o.a || 0, o.w == null ? 1 : o.w); if ((o.w == null ? 1 : o.w) > .5) feet[k].planted = false; }
    else if (air) feet[k].p = [feet[k].p[0], feet[k].p[1] - air];
  }
  // keep planted feet within reach
  if (!A.freeHip) for (const k of ['R', 'L']) if (feet[k].planted) { const dx = feet[k].p[0] - hip[0], m = leg * .998, need = feet[k].p[1] - Math.sqrt(Math.max(0, m * m - dx * dx)); if (hip[1] < need) hip[1] = need; }
  const pel = 9 * g.sway, hipR = [hip[0] + pel * c, hip[1] + 1.5 * s], hipL = [hip[0] - pel * c, hip[1] - 1.5 * s];
  const lR = ik(hipR, feet.R.p, B.thigh, B.shin, 1), lL = ik(hipL, feet.L.p, B.thigh, B.shin, 1);

  // spine: pelvis -> belly -> chest -> neck base; lean tips it forward, hunch curls the top
  const lean = (A.lean != null ? A.lean : g.lean) * DEG + .022 * Math.sin(TAU * phi + .6) * g.sway, hun = (A.hunch != null ? A.hunch : g.hunch) * DEG;
  const seg = B.torso / 3, d0 = lean - hun * .55, d1 = lean + hun * .1, d2 = lean + hun * .75;
  const up = (p, a, l) => [p[0] + Math.sin(a) * l, p[1] - Math.cos(a) * l];
  const s1 = up(hip, d0, seg), s2 = up(s1, d1, seg), s3 = up(s2, d2, seg);
  const chest = mixP(s2, s3, .62), nk = lean * .55 + hun * .9 + (A.neck || 0) * DEG, neckTop = up(s3, nk, B.neck);
  // a body turned a little toward us keeps its near shoulder back and its far one forward, whatever the arms are doing
  const tw = B.turn || 0, shw = (B.shw || 13) * g.sway * (A.shrugTwist || 1), shB = add(chest, up([0, 0], d2, seg * .12)), shR = [shB[0] - tw - shw * c, shB[1] + 2], shL = [shB[0] + tw * 1.25 + shw * c, shB[1] + 1];
  if (A.shrug) { shR[1] -= A.shrug; shL[1] -= A.shrug; }

  const hd = A.head || {}, H = { yaw: 42, pitch: 0, roll: 0, dx: 0, dy: 0, ...hd };
  const lag = Math.sin(TAU * (phi - .3)) * g.bob * g.headBob;
  const headC = [neckTop[0] + Math.sin(nk) * B.R * .55 + B.R * .1 + H.dx, neckTop[1] - Math.cos(nk) * B.R * .7 + lag * .5 + H.dy];

  // arms: gravity swing, or planted knuckles (quad), or acting targets
  const arms = {};
  for (const [k, sh, sg] of [['R', shR, -1], ['L', shL, 1]]) {
    const w = sg * Math.cos(Math.PI * phi - .28), up1 = (g.armBias + (A.armBias || 0) + w * g.arm) * DEG, bend = (g.elbow + Math.max(0, w) * g.arm * .8) * DEG;
    const el = [sh[0] + Math.sin(up1) * B.up, sh[1] + Math.cos(up1) * B.up]; let ha = [el[0] + Math.sin(up1 + bend) * B.fore, el[1] + Math.cos(up1 + bend) * B.fore], ang = Math.PI / 2 - (up1 + bend), dir = -1, pose = 'relax';
    if (g.quad > 0) { const q = footPath(M, k === 'R' ? 1 : 0, t - .06, root, 1.24, g.bias + (sh[0] - hip[0]) + (g.reach || 20), 0, 0, g.lift * 1.1, { toe: 0, heel: 0 }); const hp = [q.p[0], q.p[1] - B.hand * .62]; ha = mixP(ha, hp, g.quad); ang = lerp(ang, Math.PI / 2, g.quad); if (g.quad > .5) pose = 'knuckle'; }
    const o = A.hands && A.hands[k];
    if (o && (o.w == null || o.w > 0)) { const w0 = o.w == null ? 1 : o.w, base = o.from === 'head' ? headC : o.from === 'root' ? [0, 0] : o.from === 'hip' ? hip : o.from === 'abs' ? [0, 0] : sh; ha = mixP(ha, add(base, o.p), w0); if (o.a != null) ang = lerp(ang, o.a * DEG, w0); if (o.dir) dir = o.dir; if (w0 > .4) pose = o.pose || 'relax'; }
    const r = ik(sh, ha, B.up, B.fore, dir); arms[k] = { sh, el: r.j, ha: r.e, ang: o && o.a != null ? ang : Math.atan2(r.e[1] - r.j[1], r.e[0] - r.j[0]), pose, spread: o && o.spread };
  }
  if (g.quad > .5) for (const k of ['R', 'L']) if (!(A.hands && A.hands[k] && A.hands[k].w > .4)) arms[k].ang = Math.PI / 2;

  // tail: a travelling wave
  let tail = null;
  if (B.tail > 2) { const n = 12; tail = [add(hip, [-B.wHip * .5, -4])]; let a = Math.PI + (g.tailUp == null ? .5 : g.tailUp); for (let i = 1; i <= n; i++) { a += (g.tailCurl == null ? .1 : g.tailCurl) + .13 * Math.sin(TAU * phi * .5 - i * .55); const q = tail[i - 1]; tail.push([q[0] + Math.cos(a) * B.tail / n, q[1] + Math.sin(a) * B.tail / n]); } }

  return { t, phi, root, B, g, hip, hipR, hipL, legs: { R: { hip: hipR, kn: lR.j, an: lR.e, a: feet.R.a, planted: feet.R.planted }, L: { hip: hipL, kn: lL.j, an: lL.e, a: feet.L.a, planted: feet.L.planted } }, spine: [hip, s1, s2, s3], neckTop, chest, arms, head: { c: headC, R: B.R, ...H }, tail, lean, squash: A.squash || 1, spin: A.spin || 0, spinAt: A.spinAt, dy: A.dy || 0, bobv: -Math.sin(TAU * (phi - .14)) * g.bob };
}

module.exports = { ik, solve, BODY, mixBody, GAIT, pace, rot, add, mixP };

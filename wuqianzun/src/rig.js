import * as THREE from 'three';

// Skeleton in figure space: metres, y up, facing +z, feet on y=0.
// [name, parent, offset from parent]
const BONES = [
  ['pelvis', null, [0, 0.98, 0]],
  ['spine', 'pelvis', [0, 0.16, 0]],
  ['chest', 'spine', [0, 0.17, 0]],
  ['neck', 'chest', [0, 0.16, 0]],
  ['head', 'neck', [0, 0.115, 0.015]],
  ['shoulderL', 'chest', [0.205, 0.1, -0.01]], ['elbowL', 'shoulderL', [0, -0.29, 0]], ['wristL', 'elbowL', [0, -0.26, 0]], ['handL', 'wristL', [0, -0.15, 0]],
  ['shoulderR', 'chest', [-0.205, 0.1, -0.01]], ['elbowR', 'shoulderR', [0, -0.29, 0]], ['wristR', 'elbowR', [0, -0.26, 0]], ['handR', 'wristR', [0, -0.15, 0]],
  ['hipL', 'pelvis', [0.095, -0.05, 0]], ['kneeL', 'hipL', [0, -0.43, 0]], ['ankleL', 'kneeL', [0, -0.42, 0]], ['toeL', 'ankleL', [0, -0.05, 0.15]],
  ['hipR', 'pelvis', [-0.095, -0.05, 0]], ['kneeR', 'hipR', [0, -0.43, 0]], ['ankleR', 'kneeR', [0, -0.42, 0]], ['toeR', 'ankleR', [0, -0.05, 0.15]],
];

// Material ids (heroes): 1 fabric, 2 glove/boot, 3 helmet (visor resolved in shading), 5 pack, 6 battery, 7 ice, 8 collar ring
export const MAT = { fabric: 1, glove: 2, helmet: 3, pack: 5, battery: 6, ice: 7, ring: 8 };

const _m = new THREE.Matrix4(), _t = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion();

// pose: { root:{pos:[x,y,z], yaw, scale, head}, rot:{bone:[rx,ry,rz]} }
export function solve(pose) {
  const W = {};
  const root = new THREE.Matrix4().compose(
    new THREE.Vector3(...pose.root.pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pose.root.yaw || 0, 0)),
    new THREE.Vector3().setScalar(pose.root.scale || 1));
  const sc = pose.root.scale || 1;
  const ikQ = {};
  const toWorld = (v) => new THREE.Vector3(...v).applyMatrix4(root);
  const rotOf = (M) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(M));
  const DOWN = new THREE.Vector3(0, -1, 0);
  for (const [name, parent, off] of BONES) {
    const r = pose.rot[name] || [0, 0, 0];
    _t.makeTranslation(off[0], off[1], off[2]);
    const base = (parent ? W[parent].clone() : root.clone()).multiply(_t);
    // two-bone IK for arms and legs: aim at a wrist/ankle target with a pole hint (root-local coords)
    const limb = name.match(/^(shoulder|hip)([LR])$/);
    const ik = limb && pose.ik && pose.ik[(limb[1] === 'hip' ? 'leg' : 'arm') + limb[2]];
    if (ik) {
      const l1 = (limb[1] === 'hip' ? 0.43 : 0.29) * sc, l2 = (limb[1] === 'hip' ? 0.42 : 0.26) * sc;
      const S = new THREE.Vector3().setFromMatrixPosition(base);
      const T = toWorld(ik.target), Pp = toWorld(ik.pole);
      const st = T.clone().sub(S); const d = Math.min(st.length(), (l1 + l2) * 0.999); st.normalize();
      const a = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
      const pd = Pp.clone().sub(S); pd.sub(st.clone().multiplyScalar(pd.dot(st))).normalize();
      const E = S.clone().add(st.clone().multiplyScalar(a)).add(pd.multiplyScalar(h));
      const Tc = S.clone().add(st.clone().multiplyScalar(d));
      const qp = rotOf(base);
      const q1 = new THREE.Quaternion().setFromUnitVectors(DOWN, E.clone().sub(S).normalize().applyQuaternion(qp.clone().invert()));
      const qw = qp.clone().multiply(q1);
      const q2 = new THREE.Quaternion().setFromUnitVectors(DOWN, Tc.clone().sub(E).normalize().applyQuaternion(qw.clone().invert()));
      ikQ[name] = q1; ikQ[name.replace(limb[1], limb[1] === 'hip' ? 'knee' : 'elbow')] = q2;
    }
    if (ikQ[name]) _m.makeRotationFromQuaternion(ikQ[name]);
    else { _e.set(r[0], r[1], r[2], 'XYZ'); _m.makeRotationFromEuler(_e); }
    W[name] = base.multiply(_m);
  }
  const P = {}, Q = {};
  for (const k in W) { P[k] = new THREE.Vector3().setFromMatrixPosition(W[k]); Q[k] = new THREE.Quaternion().setFromRotationMatrix(_m.extractRotation(W[k])); }
  return { P, Q, W, scale: pose.root.scale || 1 };
}

// Build the primitive list for a solved figure. Each prim -> 4 texels (A, B, C, Q).
export function figurePrims(S, opt = {}) {
  const { P, Q, W } = S, s = S.scale, hs = opt.headScale || 1;
  const out = [];
  const loc = (bone, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(W[bone]);
  const rc = (a, b, ra, rb, k, mat, rib = 0, per = 0.07) => {
    if (a.distanceTo(b) < 1e-4) b = b.clone().add(new THREE.Vector3(0, 1e-4, 0));
    out.push([a.x, a.y, a.z, ra * s, b.x, b.y, b.z, rb * s, k * s, mat, 0, 0, rib * s, per * s, 0, 0]);
  };
  const box = (c, half, r, q, mat, noise = 0, k = 0) => out.push([c.x, c.y, c.z, 0, half[0] * s, half[1] * s, half[2] * s, r * s, k * s, mat, 1, noise * s, q.x, q.y, q.z, q.w]);
  const F = MAT.fabric;
  // torso as paired lobes -> elliptical cross-sections, quilted
  for (const sx of [1, -1]) {
    rc(loc('pelvis', 0.06 * sx, -0.04, 0), loc('spine', 0.06 * sx, 0, 0), 0.118, 0.108, 0.07, F, 0.0012, 0.07);
    rc(loc('spine', 0.06 * sx, 0, 0), loc('chest', 0.09 * sx, 0.03, 0), 0.108, 0.13, 0.07, F, 0.0012, 0.07);
    rc(loc('chest', 0.08 * sx, 0.04, 0), loc(sx > 0 ? 'shoulderL' : 'shoulderR', 0, 0.01, 0), 0.11, 0.092, 0.06, F);
  }
  rc(loc('chest', 0, 0.12, 0), loc('neck', 0, 0.06, 0), 0.085, 0.07, 0.05, F);
  rc(loc('neck', 0, -0.01, 0), loc('neck', 0, 0.035, 0), 0.126, 0.118, 0.025, MAT.ring);
  // helmet: slightly tall ellipsoid
  { const c = loc('head', 0, 0.004 * hs, 0), f = new THREE.Vector3(0, 0, 1).applyQuaternion(Q.head);
    out.push([c.x, c.y, c.z, 0.14 * hs * s, f.x, f.y, f.z, 0.108 * hs * s, 0, MAT.helmet, 2, 0, 0, 0, 0, 0]); }
  // limbs, quilted
  for (const sd of ['L', 'R']) {
    rc(P['shoulder' + sd], P['elbow' + sd], 0.082, 0.066, 0.035, F, 0.0012, 0.06);
    rc(P['elbow' + sd], P['wrist' + sd], 0.066, 0.054, 0.03, F, 0.001, 0.055);
    rc(loc('wrist' + sd, 0, -0.02, 0), loc('hand' + sd, 0, 0.02, 0.012), 0.052, 0.044, 0.02, MAT.glove);
    const tx = sd === 'L' ? -1 : 1;                                       // the thumb sits on the inside of the hand
    rc(loc('wrist' + sd, 0.03 * tx, -0.06, 0.035), loc('wrist' + sd, 0.045 * tx, -0.12, 0.07), 0.026, 0.021, 0.015, MAT.glove);
    rc(P['hip' + sd], P['knee' + sd], 0.106, 0.08, 0.05, F, 0.0012, 0.07);
    rc(P['knee' + sd], loc('ankle' + sd, 0, 0.05, 0), 0.078, 0.066, 0.035, F, 0.001, 0.065);
    rc(loc('ankle' + sd, 0, 0.02, -0.02), loc('toe' + sd, 0, 0.01, 0), 0.07, 0.055, 0.03, MAT.glove);
  }
  // life-support pack and its battery (the only warm thing in the world)
  const cq = Q.chest;
  box(loc('chest', 0, -0.06, -0.175), [0.15, 0.2, 0.065], 0.035, cq, MAT.pack);
  if (opt.battery !== false) box(loc('chest', 0, -0.13, -0.245), [0.055, 0.075, 0.022], 0.012, cq, opt.coldBattery ? MAT.pack : MAT.battery);
  else box(loc('chest', 0, -0.13, -0.236), [0.058, 0.078, 0.012], 0.006, cq, MAT.pack); // empty slot
  // a battery that is not in a pack: held in a hand (opt.held = 'L' | 'R'), still warm
  if (opt.held) box(heldPos(S, opt.held), [0.055, 0.075, 0.022], 0.012, Q['hand' + opt.held], MAT.battery);
  // the escort's chest pocket, front left: where the battery goes, and where his left hand stays
  if (opt.pocket) box(loc('chest', 0.085, 0.02, 0.118), [0.07, 0.08, 0.026], 0.014, cq, MAT.pack);
  // a pocketed battery is a little too long for the pocket: its top edge shows, a line of orange between the fingers
  if (opt.pocketed) box(loc('chest', 0.085, 0.104, 0.118), [0.05, 0.012, 0.017], 0.005, cq, MAT.battery);
  if (opt.ice) {
    const c = opt.ice.hand ? new THREE.Vector3(0, -0.02, 0.06).applyMatrix4(W['hand' + opt.ice.hand])
                           : P.handL.clone().add(P.handR).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.08 * s, 0));
    box(c, opt.ice.half, 0.025, new THREE.Quaternion().setFromEuler(new THREE.Euler(...opt.ice.rot)), MAT.ice, 0.03);
  }
  return out;
}

// where a held battery sits: in the palm, a little forward of the hand bone
export function heldPos(S, hand) { return new THREE.Vector3(0, -0.035, 0.05).applyMatrix4(S.W['hand' + hand]); }
export function pocketPos(S) { return new THREE.Vector3(0.085, 0.02, 0.15).applyMatrix4(S.W.chest); }
// where this figure's warmth is, if it has any: in the hand, in the pocket, or in the pack
export function batteryPos(S, opt = {}) {
  if (opt.held) return heldPos(S, opt.held);
  if (opt.pocketed) return pocketPos(S);
  return new THREE.Vector3(0, -0.13, -0.27).applyMatrix4(S.W.chest);
}
// how warm that light is: a battery in the open glows; one in a pocket only leaks round the hand that covers it
export function batteryGlow(opt = {}) {
  if (opt.held) return opt.glow ?? 0.9;
  if (opt.pocketed) return opt.glow ?? 0.12;
  return (opt.battery === false || opt.coldBattery) ? 0 : (opt.glow ?? 0.3);
}

// Pack figures into a float texture + per-figure bounds/ranges.
export function packFigures(figs) {
  const all = []; const bounds = []; const ranges = [];
  for (const f of figs) {
    const start = all.length;
    all.push(...f.prims);
    const c = new THREE.Vector3(); let n = 0;
    for (const p of f.prims) { c.x += p[0]; c.y += p[1]; c.z += p[2]; n++; }
    c.multiplyScalar(1 / n);
    let r = 0;
    for (const p of f.prims) {
      const a = Math.hypot(p[0] - c.x, p[1] - c.y, p[2] - c.z) + Math.max(p[3], p[10] === 2 ? 0 : p[7], p[10] === 1 ? Math.hypot(p[4], p[5], p[6]) : 0);
      const b = p[10] ? 0 : Math.hypot(p[4] - c.x, p[5] - c.y, p[6] - c.z) + p[7];
      r = Math.max(r, a, b);
    }
    bounds.push(new THREE.Vector4(c.x, c.y, c.z, r + 0.05));
    ranges.push(new THREE.Vector4(start, f.prims.length, 0, 0));
  }
  const H = Math.max(1, all.length);
  const data = new Float32Array(4 * 4 * H);
  all.forEach((p, i) => data.set(p, i * 16));
  const tex = new THREE.DataTexture(data, 4, H, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  while (bounds.length < 4) { bounds.push(new THREE.Vector4(0, -100, 0, 0)); ranges.push(new THREE.Vector4(0, 0, 0, 0)); }
  return { tex, bounds, ranges, count: figs.length };
}

// a loose prop that belongs to nobody (the ice in flight): one rounded box, posed in world space
export function propPrims({ pos, half, rot = [0, 0, 0], mat = MAT.ice, noise = -1 }) {   // noise < 0: a faceted chunk
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
  return [[pos[0], pos[1], pos[2], 0, half[0], half[1], half[2], noise < 0 ? 0.008 : 0.025, 0, mat, 1, noise, q.x, q.y, q.z, q.w]];
}


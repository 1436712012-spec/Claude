// Characters and motion. Every function is a pure function of time; poses are rig.solve() inputs.
// Figure space: metres, +z forward, feet on y=0; IK targets are in that (unscaled) root-local space.

export const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const TAU = Math.PI * 2;

// world point -> root-local (inverse of the root transform used by rig.solve)
export function toLocal(root, p) {
  const s = root.scale || 1, y = root.yaw || 0, c = Math.cos(y), sn = Math.sin(y);
  const dx = p[0] - root.pos[0], dy = p[1] - root.pos[1], dz = p[2] - root.pos[2];
  return [(c * dx - sn * dz) / s, dy / s, (sn * dx + c * dz) / s];
}
export const yawTo = (from, to) => Math.atan2(to[0] - from[0], to[2] - from[2]);

// ---------- the people ----------
export const PEOPLE = {
  victim: { scale: 1.0, hunch: 1.0, opt: { } },                    // the man whose battery was taken
  meYoung: { scale: 1.03, hunch: 0, opt: { scratch: 1, coldBattery: true, pocket: true } },   // the escort: upright, a white gouge on his helmet, a chest pocket
  meOld: { scale: 1.0, hunch: 0.15, limp: 1, opt: { scratch: 1 } },
  girl: { scale: 0.76, hunch: 0, opt: { headScale: 1.14, coldBattery: true } },
};

// ---------- walk cycle ----------
// phase in cycles; stride from speed and cadence; hunch bends spine/neck; limp shortens and lowers the left step
export function walkPose({ phase, speed = 0.9, cadence = 0.83, hunch = 0, limp = 0, armSwing = 0.32, arms = true }) {
  const L = 0.6 * speed / cadence;                  // stance covers the stride: v = L*f/0.6
  const foot = (ps, side) => {
    const lim = side > 0 ? limp : 0;
    const st = 0.6 + 0.08 * lim;                     // the bad leg stays down longer
    const len = L * (1 - 0.25 * lim);
    const lift = 0.11 * (1 - 0.55 * lim);
    let z, y;
    if (ps < st) { z = len / 2 - len * (ps / st); y = 0.085; }
    else { const s = (ps - st) / (1 - st); z = -len / 2 + len * smooth(0, 1, s); y = 0.085 + lift * Math.sin(Math.PI * s); }
    return [0.1 * side, y, z];
  };
  const pl = ((phase % 1) + 1) % 1, pr = (pl + 0.5) % 1;
  const ikL = foot(pl, 1), ikR = foot(pr, -1);
  const bob = -0.02 - 0.014 * Math.cos(TAU * 2 * phase) - 0.03 * limp * Math.max(0, Math.sin(TAU * pl)) - 0.05 * hunch;
  const sw = Math.cos(TAU * phase);
  const rot = {
    pelvis: [0.05 * hunch, 0.07 * Math.sin(TAU * phase), 0.03 * limp * Math.sin(TAU * pl)],
    spine: [0.24 * hunch + 0.03, -0.04 * Math.sin(TAU * phase), 0],
    chest: [0.3 * hunch + 0.02, -0.06 * Math.sin(TAU * phase), 0],
    neck: [0.14 * hunch, 0, 0],
    head: [-0.5 * hunch, 0, 0],
  };
  if (arms) {
    const A = armSwing * (1 - 0.5 * hunch);
    Object.assign(rot, {
      shoulderL: [A * sw - 0.42 * hunch, 0, 0.09], elbowL: [-0.28 - 0.12 * Math.max(0, -sw) - 0.15 * hunch, 0, 0],
      shoulderR: [-A * sw - 0.42 * hunch, 0, -0.09], elbowR: [-0.28 - 0.12 * Math.max(0, sw) - 0.15 * hunch, 0, 0],
    });
  }
  return {
    bob, rot,
    ik: { legL: { target: ikL, pole: [0.1, 0.5, 0.9] }, legR: { target: ikR, pole: [-0.1, 0.5, 0.9] } },
  };
}

// a walker moving along a straight line in world space
export function walker(person, { start, dir = [0, 0, 1], speed = 0.9, cadence = 0.83, t, phase0 = 0, extra = {} }) {
  const P = PEOPLE[person];
  const pos = [start[0] + dir[0] * speed * t, 0, start[2] + dir[2] * speed * t];
  const w = walkPose({ phase: phase0 + cadence * t, speed, cadence, hunch: P.hunch, limp: P.limp || 0 });
  const root = { pos: [pos[0], w.bob * P.scale, pos[2]], yaw: Math.atan2(dir[0], dir[2]), scale: P.scale };
  return { pose: { root, rot: { ...w.rot, ...(extra.rot || {}) }, ik: { ...w.ik, ...(extra.ik || {}) } }, opt: { ...P.opt, ...(extra.opt || {}) }, pos };
}

// ---------- the girl: first she points at the Sun (it is fine), then at him; then she lifts the ice ----------
// u in [0,1] over shot 10; sunDir, target (victim head, world)
export function girlAccuse(u, { pos, yaw, sunDir, target }) {
  const P = PEOPLE.girl, root = { pos: [pos[0], -0.045 * P.scale, pos[2]], yaw, scale: P.scale };
  const sh = [0.205, 1.41, -0.01];                                  // left shoulder, root-local
  const along = (d, k = 0.62) => [sh[0] + d[0] * k, sh[1] + d[1] * k, sh[2] + d[2] * k];
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const sunL = norm(toLocal({ ...root, pos: [0, 0, 0] }, sunDir));   // direction only
  const tl = toLocal(root, target);
  const himL = norm([tl[0] - sh[0], tl[1] - sh[1], tl[2] - sh[2]]);
  const rest = [0.32, 0.88, 0.12];
  const a1 = smooth(0.02, 0.14, u), a2 = smooth(0.36, 0.5, u);
  let wristL = mix3(rest, along(sunL), a1);
  wristL = mix3(wristL, along(himL), a2);
  // the jab: a small push toward him as she accuses
  const jab = Math.sin(Math.PI * smooth(0.5, 0.62, u)) * 0.06;
  wristL = [wristL[0] + himL[0] * jab * a2, wristL[1] + himL[1] * jab * a2, wristL[2] + himL[2] * jab * a2];
  const r1 = smooth(0.46, 0.74, u);
  const wristR = mix3([-0.26, 0.98, 0.22], [-0.3, 1.86, -0.3], r1);
  const look = a2 > 0.5 ? himL : sunL;
  const headUp = (1 - a2) * a1 * 0.55;
  const coil = smooth(0.6, 1, u);
  return {
    pose: {
      root,
      rot: {
        pelvis: [0, -0.12 - 0.13 * coil, 0.03], spine: [-0.06 - 0.06 * coil, -0.12 - 0.1 * coil, 0.04], chest: [-0.05 - 0.07 * coil - headUp * 0.2, -0.14 - 0.16 * coil, 0.05],
        neck: [-headUp * 0.5, Math.atan2(look[0], look[2]) * 0.4, 0], head: [-headUp, Math.atan2(look[0], look[2]) * 0.35, 0],
        wristL: [0.1, 0, 0], wristR: [-0.5 * r1, 0, 0],
        hipL: [-0.42, 0, 0.06], kneeL: [0.32, 0, 0], ankleL: [0.1, 0, 0],
        hipR: [0.38, 0, -0.06], kneeR: [0.16, 0, 0], ankleR: [-0.54, 0, 0],
      },
      ik: { armL: { target: wristL, pole: [0.6, 0.9, -0.2] }, armR: { target: wristR, pole: [-0.9, 1.2, 0.0] } },
    },
    opt: { ...P.opt, ice: { hand: 'R', half: [0.1, 0.075, 0.085], rot: [0.3, 0.5, 0.15] } },
  };
}

// ---------- layers on top of a pose ----------
export function addRot(pose, add) {
  for (const k in add) { const r = pose.rot[k] || [0, 0, 0], a = add[k]; pose.rot[k] = [r[0] + a[0], r[1] + a[1], r[2] + a[2]]; }
  return pose;
}
const scaleRot = (o, k) => Object.fromEntries(Object.entries(o).map(([n, v]) => [n, v.map((x) => x * k)]));

// 17: the ice hits his visor. The head is knocked back and to his right, the chest sways, and he walks on.
// dt: seconds since the hit. Also returns how far the crack has run (it is all there within two frames).
export function struck(dt) {
  if (dt < 0) return { rot: {}, crack: 0 };
  const j = (1 - Math.exp(-dt * 28)) * Math.exp(-dt * 2.4);
  return {
    rot: scaleRot({ head: [-0.5, -0.32, -0.2], neck: [-0.22, -0.12, 0], chest: [-0.12, -0.06, -0.1], spine: [0, 0, -0.07] }, j),
    crack: smooth(0, 0.09, dt),
  };
}
// 17: the young escort beside him does not stop it; he turns his face away, and down
export function avert(dt) {
  const a = dt < 0 ? 0 : smooth(0.35, 1.1, dt);
  return scaleRot({ neck: [0.12, -0.42, 0], head: [0.18, -0.5, 0] }, a);
}
// 20: the old man turns round, over his right shoulder, to face the man who has his battery. The upper body
// twists by TWIST; the feet step round by the rest, so that his visor ends up square to the young man's face.
// face: the yaw he must end up facing (world). Body first, the head last; he looks up at the taller man.
export const TWIST = 1.56;
export function lookBack(a, face) {
  const b = smooth(0, 0.7, a), h = smooth(0.25, 1, a);
  let yaw = face + TWIST; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  return { yaw: yaw * b, rot: { chest: [0, -0.35 * b, 0], neck: [-0.04 * h, -0.55 * h, 0], head: [0.02 * h, -0.66 * h, -0.04 * h] } };
}

// standing still: the walk pose with no stride, arms hanging
export function stand(person, { pos, yaw = 0, arms = true }) {
  const P = PEOPLE[person];
  const w = walkPose({ phase: 0.25, speed: 1e-4, hunch: P.hunch, limp: P.limp || 0, armSwing: 0, arms });
  return { pose: { root: { pos: [pos[0], w.bob * P.scale, pos[2]], yaw, scale: P.scale }, rot: w.rot, ik: w.ik }, opt: { ...P.opt }, pos };
}

// kneeling on both knees, upright, the head bowed: the hips come down 0.42 m, the shins lie on the ground behind
export function kneel(person, { pos, yaw = 0, bow = 1 }) {
  const P = PEOPLE[person], sc = P.scale, drop = 0.42 * sc;
  const root = { pos: [pos[0], (pos[1] || 0) - drop, pos[2]], yaw, scale: sc };
  const rot = {
    pelvis: [0.06, 0, 0], spine: [0.08 + 0.1 * P.hunch, 0, 0], chest: [0.06 + 0.12 * P.hunch, 0, 0],
    neck: [0.3 * bow, 0, 0], head: [0.28 * bow, 0, 0],
    shoulderL: [0.05, 0, 0.08], elbowL: [-0.3, 0, 0], shoulderR: [0.05, 0, -0.08], elbowR: [-0.3, 0, 0],
  };
  const ik = {
    legL: { target: [0.1, (0.1 / sc) + drop / sc, -0.37], pole: [0.1, 0.0, 1.2] },
    legR: { target: [-0.1, (0.1 / sc) + drop / sc, -0.37], pole: [-0.1, 0.0, 1.2] },
  };
  return { pose: { root, rot, ik }, opt: { ...P.opt }, pos };
}

// the wrist target that puts the palm on `p` (world), reaching from `shoulder` (world): the hand is ~13 cm past the wrist
export function palmOn(root, shoulder, p, back = 0.13) {
  const d = [p[0] - shoulder[0], p[1] - shoulder[1], p[2] - shoulder[2]], l = Math.hypot(...d) || 1;
  return toLocal(root, [p[0] - d[0] / l * back, p[1] - d[1] / l * back, p[2] - d[2] / l * back]);
}

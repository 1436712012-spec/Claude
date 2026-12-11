// Shots as pure functions of time. Each returns a render state (see engine.js) plus film-level fields.
import { WORLD, SHOTS, storyAt, BEAT, CUE } from './cues.js';
import { walker, girlAccuse, smooth, lerp, PEOPLE, addRot, struck, avert, lookBack, stand, kneel, palmOn, toLocal, yawTo } from './cast.js';
import * as THREE from 'three';
import { solve, batteryPos, pocketPos, heldPos } from '../rig.js';
import { schedule, OLD_MAN, COLS } from './hour.js';
const v3 = (v) => [v.x, v.y, v.z];

const ease = (u) => smooth(0, 1, u);

// ---------- the memory world (woodcut): the column, the young escort, the girl ----------
function memory(t, extra = {}) {                                   // t on the story clock
  const front = WORLD.colFront(t);
  const tt = t - WORLD.colStartT;
  const vz0 = WORLD.colStartZ + WORLD.victimRowOff;
  const victim = walker('victim', { start: [WORLD.victimFile, 0, vz0], t: tt, speed: WORLD.colSpeed, opt: {} });
  const escort = walker('meYoung', { start: [WORLD.escortX, 0, vz0 + 0.9], t: tt, speed: WORLD.colSpeed, phase0: 0.3 });
  // the ice: his head is knocked back, the visor cracks, the escort looks away
  const hit = struck(t - BEAT.HIT); addRot(victim.pose, hit.rot); victim.opt.crack = hit.crack;
  addRot(escort.pose, avert(t - BEAT.HIT));
  const vHead = [victim.pos[0], 1.62, victim.pos[2]];
  const g = WORLD.girl;
  const girl = girlAccuse(t >= BEAT.RELEASE ? 1 : extra.girlU ?? 0, { pos: [g[0], 0, g[1]], yaw: 1.95, sunDir: WORLD.sunDir, target: vHead });
  if (t >= BEAT.RELEASE) delete girl.opt.ice;                        // it has left her hand
  return {
    figs: [girl, victim, escort],
    // heroes replace the crowd figure in their cell: the victim's, and the escort walking in his place
    masks: [g, [WORLD.victimFile, front + WORLD.victimRowOff], [WORLD.escortFileX, front + WORLD.victimRowOff]],
    colFront: front, time: t, gateZ: WORLD.gateZ, shoreZ: WORLD.shoreZ, skyY: WORLD.skyY,
    lamp: WORLD.doorLight, sunDir: WORLD.sunDir,
    scene: [1, 1, 1, 0], style: 3, twos: true,
    victim, escort, vHead, girl,
  };
}

// the ice between her hand and his visor: a low arc, tumbling, from RELEASE to HIT
const ICE = (() => {
  const g = WORLD.girl, vz = (t) => WORLD.colFront(t) + WORLD.victimRowOff;
  const girl = girlAccuse(1, { pos: [g[0], 0, g[1]], yaw: 1.95, sunDir: WORLD.sunDir, target: [WORLD.victimFile, 1.62, vz(BEAT.RELEASE)] });
  const a = v3(heldPos(solve(girl.pose), 'R'));
  const vp = walker('victim', { start: [WORLD.victimFile, 0, WORLD.colStartZ + WORLD.victimRowOff], t: BEAT.HIT - WORLD.colStartT, speed: WORLD.colSpeed });
  const h = solve(vp.pose).P.head, b = [h.x + 0.05, h.y + 0.05, h.z + 0.13];   // high on the left of his visor
  return { a, b };
})();
function iceAt(t) {
  const s = (t - BEAT.RELEASE) / (BEAT.HIT - BEAT.RELEASE);
  if (s < 0 || s > 1) return null;
  const p = [lerp(ICE.a[0], ICE.b[0], s), lerp(ICE.a[1], ICE.b[1], s) + 0.45 * 4 * s * (1 - s), lerp(ICE.a[2], ICE.b[2], s)];
  return { pos: p, half: [0.1, 0.075, 0.085], rot: [0.3 + s * 2.6, 0.5 + s * 4.1, 0.15 + s * 1.3] };
}

// 20: along the young man's eyes. The old man has turned round to face him. The camera stands half a step behind
// the young man, on the line from his eyes to the cracked visor, and leaves him out of the picture: he is seen
// only where the visor gives him back, small, whole, with the orange in his hands, and behind him the whole shore.
function visorOf(S) {
  const f = new THREE.Vector3(0, 0, 1).applyQuaternion(S.Q.head), sc = S.scale || 1;
  const c = S.P.head.clone().add(new THREE.Vector3(0, 0.004, 0)).add(f.clone().multiplyScalar(0.108 * sc));
  return { c: [c.x, c.y, c.z], r: 0.089 * sc };
}
function cam20(s) {
  const e = s.ES.P.head.clone().add(new THREE.Vector3(0, 0.03, 0)), v = new THREE.Vector3(...visorOf(s.VS).c);
  const dir = v.clone().sub(e).normalize();
  const pos = e.clone().addScaledVector(dir, -0.62).add(new THREE.Vector3(0, 0.05, 0));
  const look = v.clone().add(new THREE.Vector3(0, -0.035, 0));
  return { pos: [pos.x, pos.y, pos.z], look: [look.x, look.y, look.z], dist: pos.distanceTo(v) };
}

// ---------- the shore (18-20): the escorts stop in a line at the edge; the condemned are driven down onto the ice ----------
// The old man reaches the edge at the left end of the line; the young escort standing there takes hold of his pack,
// takes his battery, and puts it in his own chest pocket.
const SH = { x: -5.625, ze: WORLD.shoreZ - 1.1, zv: WORLD.shoreZ - 0.42, arrive: BEAT.GRAB + 0.1 };
// the facing that squares his visor to the young man's eyes: aim from the feet, see where the visor really points
// once he has turned (a hunched man's head is not over his feet), and correct by the difference. Computed once.
let FACE = null;
function faceFix() {
  if (FACE !== null) return FACE;
  const ang = (v) => Math.atan2(v.x, v.z);
  let face = yawTo([SH.x + 0.08, 0, SH.zv], [SH.x, 0, SH.ze]);
  for (let i = 0; i < 3; i++) {
    const v = stand('victim', { pos: [SH.x + 0.08, 0, SH.zv] }), lb = lookBack(1, face);
    v.pose.root.yaw += lb.yaw; addRot(v.pose, lb.rot);
    const VS = solve(v.pose), n = new THREE.Vector3(0, 0, 1).applyQuaternion(VS.Q.head);
    const ES = solve(stand('meYoung', { pos: [SH.x, 0, SH.ze] }).pose);
    const want = ES.P.head.clone().sub(VS.P.head);
    let d = ang(want) - ang(n); d = Math.atan2(Math.sin(d), Math.cos(d));
    face += d;
  }
  return (FACE = face);
}
function shore(t) {
  const front = WORLD.colFront(t);
  // the old man: the last steps to the edge, then he stands, hunched; later he turns his head back
  const walking = t < SH.arrive;
  const victim = walking
    ? walker('victim', { start: [SH.x + 0.08, 0, SH.zv - WORLD.colSpeed * 3], t: Math.min(t, SH.arrive) - (SH.arrive - 3), speed: WORLD.colSpeed })
    : stand('victim', { pos: [SH.x + 0.08, 0, SH.zv] });
  victim.opt.crack = 1;
  if (t >= BEAT.BATTERY_OUT) victim.opt.battery = false;
  const lb = lookBack(smooth(BEAT.POCKET - 2.2, BEAT.POCKET - 0.4, t), faceFix());
  victim.pose.root.yaw += lb.yaw; addRot(victim.pose, lb.rot);
  const VS = solve(victim.pose);

  // the young escort, in the line, facing the sea
  const escort = stand('meYoung', { pos: [SH.x, 0, SH.ze] });
  const root = escort.pose.root, ES = solve(escort.pose);
  const shR = v3(ES.P.shoulderR), shL = v3(ES.P.shoulderL);
  const restR = [-0.24, 0.86, 0.06], restL = [0.24, 0.86, 0.06];
  const c = VS.P.chest, packTop = [c.x - 0.06, c.y + 0.06, c.z - 0.24];   // the top right of his pack (he faces +z)
  const bat = v3(batteryPos(VS));
  const pocket = v3(pocketPos(ES));
  const pocketFront = [pocket[0], pocket[1] - 0.02, pocket[2] + 0.06];
  const front_ = toLocal(root, [SH.x - 0.12, 1.14, SH.ze + 0.4]);      // holding it up in front of his chest, looking at it

  // right hand: reach for the pack -> grip it -> down to the battery -> click -> draw it back -> to the pocket -> drop
  let wR = restR;
  const k1 = smooth(BEAT.GRAB - 0.7, BEAT.GRAB, t), k2 = smooth(BEAT.BATTERY_OUT - 1.0, BEAT.BATTERY_OUT - 0.2, t);
  const k3 = smooth(BEAT.BATTERY_OUT + 0.15, BEAT.BATTERY_OUT + 0.85, t), k4 = smooth(BEAT.POCKET - 0.9, BEAT.POCKET - 0.1, t);
  const k5 = smooth(BEAT.POCKET + 0.2, BEAT.POCKET + 0.9, t);
  const mixv = (a, b, k) => a.map((x, i) => lerp(x, b[i], k));
  wR = mixv(wR, palmOn(root, shR, packTop), k1);
  wR = mixv(wR, palmOn(root, shR, [bat[0], bat[1], bat[2] - 0.03]), k2);
  wR = mixv(wR, front_, k3);
  wR = mixv(wR, palmOn(root, shR, pocketFront, 0.1), k4);
  wR = mixv(wR, restR, k5);
  // left hand: comes up and presses on the pocket, and stays there (the gesture of the next forty years)
  const kL = smooth(BEAT.POCKET - 0.15, BEAT.POCKET + 0.55, t);
  const wL = mixv(restL, palmOn(root, shL, [pocket[0] + 0.01, pocket[1], pocket[2] + 0.035], 0.11), kL);
  escort.pose.ik = { ...escort.pose.ik, armR: { target: wR, pole: [-0.6, 0.9, -0.4] }, armL: { target: wL, pole: [0.6, 0.8, -0.5] } };
  // he looks down at what he is doing; at the click he looks at it in his hand
  addRot(escort.pose, { neck: [0.25 * k1, 0, 0], head: [0.2 * k1 + 0.15 * k3 * (1 - k5), 0.15 * k3 * (1 - k5), 0] });
  if (t >= BEAT.BATTERY_OUT && t < BEAT.POCKET) escort.opt.held = 'R';
  if (t >= BEAT.POCKET) escort.opt.pocketed = true;
  const ESf = solve(escort.pose);                                   // the escort as posed (ES above is before the reach)

  return {
    figs: [victim, escort],
    masks: [[SH.x, SH.ze]],                                       // he stands where one of the line would be
    colFront: front, time: t, gateZ: WORLD.gateZ, shoreZ: WORLD.shoreZ, skyY: WORLD.skyY,
    lamp: WORLD.doorLight, sunDir: WORLD.sunDir,
    scene: [1, 1, 1, 0], style: 3, twos: true,
    victim, escort, VS, ES: ESf, bat, pocket,
  };
}

// ---------- the hour (23) and after: the five thousand frozen on the sea ice ----------
// The formation and its clock come from hour.js, the same table the thermal record (22) and the sound read.
const span = (id) => { const s = SHOTS.find((x) => x[0] === id); return s ? [s[1], s[2]] : [0, 0]; };
const [H22a, H22b] = span('22'), [H23a, H23b] = span('23');
const HOUR = schedule(H22b - H22a, H23b - H23a);
const DEATH = Float32Array.from(HOUR.t);
const SEA = -1.4;
const ST = { sp: 1.3, z0: 6 };
const statueXZ = (k) => [((k % COLS) - 49.5) * ST.sp, WORLD.shoreZ + ST.z0 + (Math.floor(k / COLS) + 0.5) * ST.sp];
const OLD_XZ = statueXZ(OLD_MAN);
function frozenOldMan() {
  const v = stand('victim', { pos: [OLD_XZ[0], 0, OLD_XZ[1]], yaw: Math.PI });   // facing the shore, like all of them
  v.pose.root.pos[1] += SEA;
  addRot(v.pose, { neck: [-0.12, 0, 0], head: [-0.22, 0.1, 0] });                   // his head lifted toward the shore
  v.opt.crack = 1; v.opt.battery = false;
  return v;
}
// the young escort on the shore: the front row of the crowd on the land side, the side the Sun is
const SHORE_ME = [(Math.floor((-6.0 + 48) / 0.95) + 0.5) * 0.95 - 48, WORLD.shoreZ - 34 + 0.475];
function hourWorld(t, extra = {}) {
  return {
    figs: [], masks: [], colFront: WORLD.shoreZ + 200, time: t, gateZ: WORLD.gateZ, shoreZ: WORLD.shoreZ, skyY: WORLD.skyY,
    lamp: WORLD.doorLight, sunDir: WORLD.sunDir, scene: [0, 0, 1, 1], style: 3, twos: true, death: DEATH, ...extra,
  };
}

const SHOT = {
  // 11: the sealed door of the Earth Engine control centre stands open. Group after group walks out of
  // the light of the hall between two seas of people. 35mm, slow crane up until the complex and the
  // engines' beams show over the wall.
  '11': (t, u) => {
    const m = memory(storyAt('11', t));
    const e = ease(u);
    return { ...m, cam: { mm: 35, pos: [1.2, lerp(1.25, 4.2, e), -8], look: [-0.8, lerp(1.9, 3.0, e), WORLD.gateZ] } };
  },
  // 14: tracking with the column from inside the left crowd, 50mm. The escort walks at the old man's side.
  '14': (t, u) => {
    const m = memory(storyAt('14', t));
    const z = m.victim.pos[2];
    const cz = z + 0.15;
    return {
      ...m,
      cam: { mm: 40, pos: [-7.7, 2.25, cz + 0.3], look: [-2.6, 1.15, z + 0.5] },
      clear: [-8.9, -5.45, cz - 1.5, cz + 1.8],
      focus: 4.8,
    };
  },
  // 15: over the girl's right shoulder, low, 28mm. She points at the Sun, then at him, then lifts the ice.
  '15': (t, u) => {
    const m = memory(storyAt('15', t), { girlU: u });
    const g = WORLD.girl, yaw = 1.95;
    const f = [Math.sin(yaw), 0, Math.cos(yaw)], r = [-f[2], 0, f[0]];   // her facing and her right
    const pos = [g[0] + r[0] * 0.7 - f[0] * 2.0, 1.38, g[1] + r[2] * 0.7 - f[2] * 2.0];
    const look = [lerp(m.vHead[0], g[0], 0.3), 0.95 + 0.12 * u, lerp(m.vHead[2], g[1], 0.3)];
    return { ...m, cam: { mm: 32, pos, look }, clear: [-7.9, -4.3, g[1] - 2.0, g[1] + 1.7] };   // the people around her step back
  },
  // 13: the vote. Low in the road, 28mm, looking back toward the door: the column comes on between two crowds,
  // and every hand goes up, on the rhythm of the tally carved round the frame.
  '13': (t, u) => {
    const m = memory(storyAt('13', t));
    const f = m.colFront;
    return { ...m, raise: t - SHOTS.find((s) => s[0] === '13')[1], cam: { mm: 28, pos: [-7.2, 3.6, f - 9], look: [-0.6, 1.2, f + 16] }, focus: 12 };
  },
  // 16: the ice in flight, overcranked. Side-on and low, 28mm, so the whole throw crosses the frame: the girl's
  // arm at the left, the old man's helmet low at the right, and behind them the engines' beams over the wall. The
  // ice leaves itself behind frame by frame like a chronophotograph, each copy cut fainter; the copies ride in one
  // prop slot with the ice.
  '16': (t, u) => {
    const st = storyAt('16', t), m = memory(st), ice = iceAt(st);
    const parts = ice ? [ice] : [];
    for (let k = 1; k <= 3; k++) { const e = iceAt(st - 0.085 * k); if (e) parts.push({ ...e, mat: 11 + k }); }
    const f = m.colFront, F = WORLD.victimFile;
    return { ...m, props: parts.length ? [{ parts }] : [], focus: 3.9,
      cam: { mm: 28, pos: [-2.1, 0.95, -18.2], look: [-3.6, 2.0, -21.9] },
      masks: [...m.masks, [F, f - 0.8], [F + 0.95, f - 0.8], [F - 0.95, f - 0.8]] };   // the front row steps out of the way
  },
  // 17: the hit. 40mm from ahead, walking backwards with them: the crack is cut into his visor, he sways and
  // walks on; the escort beside him turns his face away.
  '17': (t, u) => {
    const st = storyAt('17', t), m = memory(st), ice = iceAt(st);
    const vz = m.victim.pos[2];
    return { ...m, props: ice ? [ice] : [], focus: 3.4,
      cam: { mm: 40, pos: [-3.05, 1.58, vz + 3.4], look: [-2.85, 1.42, vz] },
      masks: [...m.masks, [WORLD.victimFile, m.colFront - 0.8], [WORLD.victimFile + 0.95, m.colFront - 0.8]] };
  },
  // 18: the shore, from behind the line of escorts: the condemned go down the step onto the ice. At the left end of
  // the line the young escort takes hold of an old man's pack. 35mm.
  '18': (t, u) => {
    const s = shore(storyAt('18', t));
    return { ...s, key: 0.45, cam: { mm: 35, pos: [-9.2, 1.8, WORLD.shoreZ - 6.8], look: [-3.6, 0.85, WORLD.shoreZ + 5] }, focus: 6.5 };
  },
  // 19: the battery, close, over the escort's right shoulder. Click; the warmth comes away in his hand. 50mm.
  '19': (t, u) => {
    const st = storyAt('19', t), s = shore(st), b = s.bat;
    // after the click the camera pans with the warmth, from the empty slot to his palm
    const k = smooth(BEAT.BATTERY_OUT + 0.1, BEAT.BATTERY_OUT + 1.0, st);
    const hp = v3(heldPos(s.ES, 'R')), L = [lerp(b[0] + 0.05, hp[0], k), lerp(b[1] - 0.03, hp[1], k), lerp(b[2] - 0.12, hp[2], k)];
    s.masks = [...s.masks, [SH.x - 1.25, SH.ze]];                    // the next man in the line stands where the camera is
    return { ...s, key: 0.3, cam: { mm: 45, pos: [b[0] - 1.05 - 0.15 * k, b[1] + 0.12, b[2] - 0.22 - 0.2 * k], look: L }, focus: 1.08 + 0.15 * k, aperture: 0.02 };
  },
  // 23: the locked point opens into the woodcut. Straight down on the old man, then sinking and tilting until the
  // camera stands on the ice a few metres in front of him, the rows of the frozen behind him to the horizon. The
  // last thirty warm crowns go out one by one on the shared clock; his is the last.
  '23': (t, u) => {
    const hour = t - H22a, warm = hour < DEATH[OLD_MAN];
    const v = frozenOldMan(), e = smooth(0, 1, Math.min(1, u * 1.15));
    const el = lerp(Math.PI / 2 - 0.001, 0.06, e), r = lerp(15, 3.3, e), ty = SEA + lerp(0.2, 1.3, e);
    const T = [OLD_XZ[0], ty, OLD_XZ[1]];
    const pos = [T[0] + 0.0, T[1] + r * Math.sin(el), T[2] - r * Math.cos(el)];
    const z0 = OLD_XZ[1];
    return hourWorld(t, {
      figs: [v], masks: [OLD_XZ], hour, frost: { fig: 0, warm },
      clear: [OLD_XZ[0] - 1.9, OLD_XZ[0] + 1.9, z0 - 6.2, z0 - 0.7],                  // the rows in front of him have made room
      cam: { mm: 35, pos, look: T, up: e < 0.5 ? [0, 0, 1] : [0, 1, 0] }, focus: r, aperture: 0.012, key: 0.6,
    });
  },
  // 24: hard cut to the shore. The crowd that watched the hour has turned its back on the sea: every face is lifted
  // to the low Sun over the land, waiting to be proved right. Among them the young escort's left hand is pressed on
  // his chest pocket, and between the fingers there is a line of orange, a third of the way down the frame, where the
  // old man's last warm point went out a moment before (a match on the point).
  '24': (t, u) => {
    const sd = WORLD.sunDir, F = [sd[0], 0, sd[2]], fl = Math.hypot(F[0], F[2]); F[0] /= fl; F[2] /= fl;
    const yaw = Math.atan2(F[0], F[2]), R = [F[2], 0, -F[0]];
    const Y = SHORE_ME;
    const me = stand('meYoung', { pos: [Y[0], 0, Y[1]], yaw });
    const S0 = solve(me.pose), pk = v3(pocketPos(S0)), shL = v3(S0.P.shoulderL);
    me.pose.ik = { ...me.pose.ik, armL: { target: palmOn(me.pose.root, shL, [pk[0], pk[1], pk[2]].map((x, i) => x + F[i] * 0.035), 0.11), pole: [0.6, 0.8, -0.5] } };
    addRot(me.pose, { neck: [-0.12, 0, 0], head: [-0.2, 0.04, 0] });
    me.opt.pocketed = true;
    const S = solve(me.pose), p = v3(pocketPos(S));
    // he stands in the front row, on the side the Sun is. From in front and a little above, 35mm: a black mass of
    // people drawn only by the white knife edge, as the frozen were, row behind row of faces lifted to the Sun and
    // engraved where its light falls, and his hand on his chest with a line of orange between the fingers.
    const d = lerp(7.4, 6.8, u), H = 2.5;
    const V = [F[0] * 0.45, 0, -0.89];                            // between straight on and the Sun's side
    const vl = Math.hypot(V[0], V[2]); V[0] /= vl; V[2] /= vl;
    const pos = [p[0] + V[0] * d, H, p[2] + V[2] * d];
    const ax = Math.atan((H - p[1]) / d) + (0.225 / 0.5) * Math.atan(5.2 / 35);
    const L = [p[0], H - d * Math.tan(ax), p[2]];
    const ke = [F[0] * 0.77, 0.64, F[2] * 0.77];                  // the key: from the Sun's side, higher than the Sun
    return hourWorld(t, {
      figs: [me], masks: [Y], scene: [0, 0, 1, 1], scene2: [1, 0, 0, 0], lookUp: lerp(0.85, 1, u), seaLight: 0.35,
      hour: 1e6, ink: true, keyDir: ke, lamp: { ...WORLD.doorLight, col: [0, 0, 0] },   // the door is too far to light them
      cam: { mm: 35, pos, look: L }, focus: d, aperture: 0.004,
    });
  },
  // 25: his eyes. The small Sun over the control centre, 24mm pushing to 135mm: the carved ring comes to the centre
  // of the frame and brightens, a crown of knife strokes growing round it.
  '25': (t, u) => {
    const sd = WORLD.sunDir, e = [SHORE_ME[0], 1.62, SHORE_ME[1]];
    const mm = 24 * Math.pow(135 / 24, smooth(0, 1, u));
    const look = [e[0] + sd[0] * 50, e[1] + sd[1] * 50 + 0.0, e[2] + sd[2] * 50];
    return hourWorld(t, { scene: [0, 0, 1, 1], scene2: [1, 0, 0, 0], lookUp: 1, star: [mm / 24, 0], cam: { mm, pos: e, look }, masks: [SHORE_ME] });
  },
  // 26: the ring bursts. Radial cuts eat the block until there is no ink left, only paper.
  '26': (t, u) => {
    const sd = WORLD.sunDir, e = [SHORE_ME[0], 1.62, SHORE_ME[1]];
    const look = [e[0] + sd[0] * 50, e[1] + sd[1] * 50, e[2] + sd[2] * 50];
    return hourWorld(t, { scene: [0, 0, 1, 1], scene2: [1, 0, 0, 0], lookUp: 1, star: [135 / 24 * (1 + 3 * u * u), smooth(0, 0.5, u)], cam: { mm: 135, pos: e, look }, masks: [SHORE_ME] });
  },
  // 36: forty years on, the grey print. In the gap between two rows of the frozen, low: the old man's statue, his
  // battery back in its slot (the one warm point), and the escort, old, kneeling behind him with a hand on the pack,
  // head bowed. One take: the camera rises out of the gap and turns a quarter round as it climbs, until it looks
  // straight down on the five thousand as one block on the white of the ice, him a black speck at its middle beside
  // the orange point; then it tilts up and up, past the shore and the horizon, and stops with the small star centred.
  '36': (t, u) => {
    const SD = [0, 0.5, -0.866];                                   // where the Sun is now: a small star over the land
    const v = frozenOldMan(); v.opt.battery = true;
    const S = solve(v.pose), slot = v3(batteryPos(S));
    const kp = [OLD_XZ[0] + 0.02, SEA, OLD_XZ[1] + 0.66];
    const me = kneel('meOld', { pos: kp, yaw: Math.PI, bow: 1 });
    const SM = solve(me.pose), shR = v3(SM.P.shoulderR), shL = v3(SM.P.shoulderL), pk = v3(pocketPos(SM));
    me.pose.ik.armR = { target: palmOn(me.pose.root, shR, [slot[0] - 0.02, slot[1] + 0.02, slot[2] + 0.06], 0.1), pole: [-0.5, -0.6, -0.4] };
    me.pose.ik.armL = { target: palmOn(me.pose.root, shL, [pk[0], pk[1], pk[2] - 0.035], 0.11), pole: [0.6, -0.6, -0.4] };
    me.opt.pocket = true; me.opt.coldBattery = true;               // his own warmth is not the film's orange
    // the take: a rise in three parts, then the tilt
    const T = [OLD_XZ[0] + 0.1, SEA + 0.85, OLD_XZ[1] + 0.6];           // the two of them
    const C = [0, SEA, WORLD.shoreZ + ST.z0 + 25 * ST.sp];               // the middle of the block
    const kr = smooth(0.06, 0.74, u), kt = smooth(0.78, 1.0, u);
    const h = SEA + 0.55 + (216 - 0.55) * (Math.exp(kr * 5.2) - 1) / (Math.exp(5.2) - 1);
    const az = lerp(0, Math.PI / 2, smooth(0.16, 0.7, u));               // out of the gap first, then the quarter turn
    const kc = smooth(0.2, 0.72, u);
    const tgt = [lerp(T[0], C[0], kc), lerp(T[1], C[1], kc), lerp(T[2], C[2], kc)];
    const off = lerp(5.5, 0.9, smooth(0.08, 0.6, u));                    // from along the gap to nearly overhead
    const dirH = [Math.cos(az), 0, Math.sin(az)];
    const pos = [tgt[0] + dirH[0] * off, h, tgt[2] + dirH[2] * off];
    // the tilt: from the block straight below to the star
    const down = [tgt[0] - pos[0], tgt[1] - pos[1], tgt[2] - pos[2]], dl = Math.hypot(...down);
    const sl = Math.hypot(...SD), star = SD.map((x) => x / sl);
    const pitch = lerp(Math.asin(down[1] / dl), Math.asin(star[1]), kt);
    const hd = kt > 0 ? [star[0], 0, star[2]] : [down[0], 0, down[2]];
    const hl = Math.hypot(hd[0], hd[2]) || 1;
    const look = [pos[0] + hd[0] / hl * Math.cos(pitch) * 50, pos[1] + Math.sin(pitch) * 50, pos[2] + hd[2] / hl * Math.cos(pitch) * 50];
    return hourWorld(t, {
      figs: [v, me], masks: [OLD_XZ], hour: 1e6, frost: { fig: 0, warm: false }, grey: true, sunDir: SD, scene: [0, 0, 1, 1], warmPoint: slot,
      lamp: { ...WORLD.doorLight, col: [0, 0, 0] }, key: 0.8,
      cam: { mm: 28, pos, look }, focus: Math.max(dl, 3), aperture: 0.004,
    });
  },
  // 20: he turns round. Behind the young man's eyes, 30mm, into the cracked visor: a convex mirror that holds the
  // young man, the orange in his hand and the shore behind him; then the battery goes into the pocket and the left
  // hand covers it. The young man is left out of the picture (hide): he is only in the mirror.
  '20': (t, u) => {
    const s = shore(storyAt('20', t)), c = cam20(shore(BEAT.POCKET - 0.4));   // held still: where his eyes are when the turn is done
    return { ...s, hide: 1, key: 0.45, mirror: visorOf(s.VS), cam: { mm: 30, pos: c.pos, look: c.look }, focus: c.dist, aperture: 0.016 };
  },
};

export function shotAt(t) {
  for (const [id, a, b] of SHOTS) if (t >= a && t < b) return { id, a, b, u: (t - a) / (b - a), fn: SHOT[id] };
  const [id, a, b] = SHOTS[SHOTS.length - 1]; return { id, a, b, u: 1, fn: SHOT[id] };
}
export const hasShot = (id) => !!SHOT[id];
export { SHOT, PEOPLE };

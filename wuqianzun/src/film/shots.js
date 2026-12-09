// Shots as pure functions of time. Each returns a render state (see engine.js) plus film-level fields.
import { WORLD, SHOTS, storyAt, BEAT, CUE } from './cues.js';
import { walker, girlAccuse, smooth, lerp, PEOPLE, addRot, struck, avert, lookBack, stand, palmOn, toLocal, yawTo } from './cast.js';
import * as THREE from 'three';
import { solve, batteryPos, pocketPos, heldPos } from '../rig.js';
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

// 20: the young man's eyes. The old man has turned round to face him; the camera is just in front of the young
// man's visor, looking down into the cracked one, which gives him back himself and the orange in his hands.
function cam20(s) {
  const e = s.ES.P.head, h = s.VS.P.head;
  // at his eyes, level: he looks down into the visor, and what his hands do happens below the frame
  const pos = e.clone().add(new THREE.Vector3(0.04, 0.05, 0.17));
  const look = new THREE.Vector3(0, 0, 1).applyQuaternion(s.VS.Q.head).multiplyScalar(0.1).add(h);
  return { pos: [pos.x, pos.y, pos.z], look: [look.x, look.y - 0.01, look.z], dist: pos.distanceTo(look) };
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
  // 16: the ice in flight, overcranked. 40mm from ahead of the column, the girl's arm still up in the foreground.
  '16': (t, u) => {
    const st = storyAt('16', t), m = memory(st), ice = iceAt(st);
    const ip = ice ? ice.pos : ICE.b;
    return { ...m, props: ice ? [ice] : [], focus: 2.2, cam: { mm: 35, pos: [-3.3, 0.95, -20.2], look: [ip[0], ip[1] + 0.15, ip[2]] },
      masks: [...m.masks, [WORLD.victimFile, m.colFront - 0.8], [WORLD.victimFile + 0.95, m.colFront - 0.8]] };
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
    return { ...s, cam: { mm: 35, pos: [-9.2, 1.8, WORLD.shoreZ - 6.8], look: [-3.6, 0.85, WORLD.shoreZ + 5] }, focus: 6.5 };
  },
  // 19: the battery, close, over the escort's right shoulder. Click; the warmth comes away in his hand. 50mm.
  '19': (t, u) => {
    const st = storyAt('19', t), s = shore(st), b = s.bat;
    // after the click the camera pans with the warmth, from the empty slot to his palm
    const k = smooth(BEAT.BATTERY_OUT + 0.1, BEAT.BATTERY_OUT + 1.0, st);
    const hp = v3(heldPos(s.ES, 'R')), L = [lerp(b[0] + 0.05, hp[0], k), lerp(b[1] - 0.03, hp[1], k), lerp(b[2] - 0.12, hp[2], k)];
    s.masks = [...s.masks, [SH.x - 1.25, SH.ze]];                    // the next man in the line stands where the camera is
    return { ...s, cam: { mm: 45, pos: [b[0] - 1.05 - 0.15 * k, b[1] + 0.12, b[2] - 0.22 - 0.2 * k], look: L }, focus: 1.08 + 0.15 * k, aperture: 0.02 };
  },
  // 20: he turns his head. From beside the escort's left shoulder, into the cracked visor: it holds the young man and
  // the orange in his hand; then the battery goes into the pocket and the left hand covers it. 40mm.
  '20': (t, u) => {
    const s = shore(storyAt('20', t)), c = cam20(shore(BEAT.POCKET - 0.4));   // held still: his eyes when the turn is done
    return { ...s, cam: { mm: 28, pos: c.pos, look: c.look }, focus: c.dist, aperture: 0.018 };
  },
};

export function shotAt(t) {
  for (const [id, a, b] of SHOTS) if (t >= a && t < b) return { id, a, b, u: (t - a) / (b - a), fn: SHOT[id] };
  const [id, a, b] = SHOTS[SHOTS.length - 1]; return { id, a, b, u: 1, fn: SHOT[id] };
}
export const hasShot = (id) => !!SHOT[id];
export { SHOT, PEOPLE };

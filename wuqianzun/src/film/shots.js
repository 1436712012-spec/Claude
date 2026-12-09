// Shots as pure functions of time. Each returns a render state (see engine.js) plus film-level fields.
import { WORLD, SHOTS, storyAt } from './cues.js';
import { walker, girlAccuse, smooth, lerp, PEOPLE } from './cast.js';

const ease = (u) => smooth(0, 1, u);

// ---------- the memory world (woodcut): the column, the young escort, the girl ----------
function memory(t, extra = {}) {                                   // t on the story clock
  const front = WORLD.colFront(t);
  const tt = t - WORLD.colStartT;
  const vz0 = WORLD.colStartZ + WORLD.victimRowOff;
  const victim = walker('victim', { start: [WORLD.victimFile, 0, vz0], t: tt, speed: WORLD.colSpeed, opt: {} });
  const escort = walker('meYoung', { start: [WORLD.escortX, 0, vz0 + 0.9], t: tt, speed: WORLD.colSpeed, phase0: 0.3 });
  const vHead = [victim.pos[0], 1.62, victim.pos[2]];
  const g = WORLD.girl;
  const girl = girlAccuse(extra.girlU ?? 0, { pos: [g[0], 0, g[1]], yaw: 1.95, sunDir: WORLD.sunDir, target: vHead });
  return {
    figs: [girl, victim, escort],
    // heroes replace the crowd figure in their cell: the victim's, and the escort walking in his place
    masks: [g, [WORLD.victimFile, front + WORLD.victimRowOff], [WORLD.escortFileX, front + WORLD.victimRowOff]],
    colFront: front, time: t, gateZ: WORLD.gateZ, shoreZ: WORLD.shoreZ, skyY: WORLD.skyY,
    lamp: WORLD.doorLight, sunDir: WORLD.sunDir,
    scene: [1, 1, 1, 0], style: 3, twos: true,
    victim, escort, vHead,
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
};

export function shotAt(t) {
  for (const [id, a, b] of SHOTS) if (t >= a && t < b) return { id, a, b, u: (t - a) / (b - a), fn: SHOT[id] };
  const [id, a, b] = SHOTS[SHOTS.length - 1]; return { id, a, b, u: 1, fn: SHOT[id] };
}
export const hasShot = (id) => !!SHOT[id];
export { SHOT, PEOPLE };

/** Deterministic "virtual player" performances with exact ground truth. */
import * as THREE from 'three';
import { POSES, mixPose, type HandPose } from './puppet';

export interface Style {
  name: string;
  seed: number;
  /** 0 = aims purely by rotating the wrist, 1 = aims mostly by moving the whole arm */
  translate: number;
  /** constant pointing error of this person (radians): people rarely point where they think */
  biasYaw: number;
  biasPitch: number;
  /** hand distance from the webcam, metres */
  dist: number;
  /** roll of the gun hand, radians (0 = thumb straight up) */
  roll: number;
  skin: number;
  light: number;
  tremor: number;
  shots: number;
  /** resting height of the hand below the webcam */
  drop: number;
}

export const STYLES: Style[] = [
  // recommended posture: muzzle raised, thumb web towards the camera
  { name: 'raised', seed: 11, translate: 0.5, biasYaw: 0.08, biasPitch: 0.80, dist: 0.46, roll: 0.75, skin: 0xe0ac8a, light: 1.0, tremor: 0.0012, shots: 14, drop: 0.10 },
  // child-like "L": finger up, thumb out, palm to the camera
  { name: 'ell', seed: 23, translate: 0.7, biasYaw: -0.05, biasPitch: 1.15, dist: 0.50, roll: 1.35, skin: 0xb98260, light: 0.75, tremor: 0.0016, shots: 14, drop: 0.12 },
  // honest pointing: the hardest view for the camera
  { name: 'pointing', seed: 37, translate: 0.45, biasYaw: 0.05, biasPitch: 0.34, dist: 0.50, roll: 0.45, skin: 0xf0c4a4, light: 1.25, tremor: 0.0015, shots: 14, drop: 0.09 },
];

export const SCREEN = { w: 0.344, h: 0.194, top: -0.012 };

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mj = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * t * (10 - 15 * t + 6 * t * t); };

export interface FrameTruth {
  t: number;
  aim: [number, number];
  onTarget: boolean;
  gestureR: 'gun' | 'palm' | 'fist' | 'relaxed' | 'sword';
  gestureL: 'palm' | 'fist';
  thumb: number;
}
export interface HandState { pose: HandPose; knuckle: THREE.Vector3; dir: THREE.Vector3; up: THREE.Vector3; }
export interface Performance {
  style: Style;
  duration: number;
  fires: { t: number; target: [number, number] }[];
  fists: { t: number; kind: 'close' | 'open' }[];
  sample(t: number): { right: HandState; left: HandState; truth: FrameTruth };
}

/** screen coordinates (0..1, origin top-left, as the player sees it) → camera space */
export const screenPoint = (x: number, y: number) =>
  new THREE.Vector3(-(x - 0.5) * SCREEN.w, SCREEN.top - y * SCREEN.h, 0);

export function makePerformance(style: Style): Performance {
  const r = rng(style.seed);
  const targets: [number, number][] = [[0.5, 0.5], [0.12, 0.15], [0.88, 0.15], [0.88, 0.85], [0.12, 0.85]];
  while (targets.length < style.shots) targets.push([0.08 + 0.84 * r(), 0.1 + 0.8 * r()]);

  // timeline: 0.8s of settling into the gun pose, then travel / dwell / shoot per target
  const segs: { from: [number, number]; to: [number, number]; t0: number; t1: number; end: number }[] = [];
  const fires: Performance['fires'] = [];
  const presses: { t: number; down: number; hold: number; up: number }[] = [];
  let t = 1.1;
  let prev: [number, number] = [0.5, 0.5];
  for (const tg of targets) {
    const d = Math.hypot(tg[0] - prev[0], tg[1] - prev[1]);
    const travel = 0.22 + 0.32 * d + 0.08 * r();
    const dwell = 0.28 + 0.16 * r();
    let e = t + travel + dwell;
    const n = r() < 0.35 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const p = { t: e, down: 0.065 + 0.03 * r(), hold: 0.05 + 0.05 * r(), up: 0.1 + 0.05 * r() };
      presses.push(p);
      fires.push({ t: e + p.down, target: tg });
      e += p.down + p.hold + p.up + 0.12 + 0.08 * r();
    }
    segs.push({ from: prev, to: tg, t0: t, t1: t + travel, end: e });
    prev = tg;
    t = e;
  }
  const duration = t + 0.4;

  const fists: Performance['fists'] = [];
  const fistSpans: [number, number][] = [];
  for (let u = 3.2; u < duration - 1.4; u += 2.6 + 1.2 * r()) {
    const len = 0.7 + 0.5 * r();
    fistSpans.push([u, u + len]);
    fists.push({ t: u + 0.09, kind: 'close' }, { t: u + len + 0.09, kind: 'open' });
  }
  const ph = [r() * 6, r() * 6, r() * 6, r() * 6];
  const jitter = (k: number, tt: number) =>
    style.tremor * (Math.sin(tt * 51.3 + ph[k % 4] + k) * 0.5 + Math.sin(tt * 27.1 + k * 2.1) * 0.6 + Math.sin(tt * 6.1 + k) * 0.9);

  return {
    style, duration, fires, fists,
    sample(tt) {
      let aim: [number, number] = [0.5, 0.5];
      let on = tt > 0.9 && tt < 1.1;
      for (const s of segs) {
        if (tt < s.t0) break;
        const k = mj((tt - s.t0) / (s.t1 - s.t0));
        aim = [s.from[0] + (s.to[0] - s.from[0]) * k, s.from[1] + (s.to[1] - s.from[1]) * k];
        on = tt >= s.t1 + 0.06 && tt <= s.end;
      }
      let press = 0;
      for (const p of presses) {
        const d = tt - p.t;
        if (d < 0 || d > p.down + p.hold + p.up) continue;
        press = d < p.down ? mj(d / p.down) : d < p.down + p.hold ? 1 : 1 - mj((d - p.down - p.hold) / p.up);
      }
      const settle = mj((tt - 0.35) / 0.35);
      const gun = mixPose(POSES.gun, POSES.fire, press);
      const pose = settle < 1 ? mixPose(POSES.relaxed, gun, settle) : gun;

      const target = screenPoint(aim[0], aim[1]);
      const centre = screenPoint(0.5, 0.5);
      const base = new THREE.Vector3(-0.105, -style.drop, -style.dist);
      const knuckle = base.clone().add(new THREE.Vector3(
        (target.x - centre.x) * style.translate, (target.y - centre.y) * style.translate, 0));
      knuckle.x += jitter(0, tt); knuckle.y += jitter(1, tt); knuckle.z += jitter(2, tt);
      // pressing the thumb makes real hands dip slightly
      knuckle.y -= press * 0.002;
      const dir = target.clone().sub(knuckle).normalize();
      const e = new THREE.Euler(
        -(style.biasPitch + jitter(3, tt) * 6 - press * 0.02), style.biasYaw + jitter(4, tt) * 6, 0, 'YXZ');
      dir.applyEuler(e);
      const up = new THREE.Vector3(Math.sin(style.roll), Math.cos(style.roll), -0.25 - Math.sin(style.biasPitch));

      // the left hand floats a lantern: open palm to the camera, sometimes a fist
      let grip = 0;
      for (const [a, b] of fistSpans) grip = Math.max(grip, mj((tt - a) / 0.16) * (1 - mj((tt - b) / 0.16)));
      const lk = new THREE.Vector3(
        0.125 + 0.05 * Math.sin(tt * 0.9 + ph[0]), -0.075 + 0.045 * Math.sin(tt * 1.3 + ph[1]), -style.dist - 0.02);
      const left: HandState = {
        pose: mixPose(POSES.palm, POSES.fist, grip), knuckle: lk,
        dir: new THREE.Vector3(0.12 * Math.sin(tt * 0.7), 1, 0.28).normalize(), up: new THREE.Vector3(-1, 0, 0.1),
      };
      return {
        right: { pose, knuckle, dir, up }, left,
        truth: {
          t: tt, aim, onTarget: on, gestureR: settle > 0.95 ? 'gun' : 'relaxed',
          gestureL: grip > 0.5 ? 'fist' : 'palm', thumb: 1 - press,
        },
      };
    },
  };
}

/** Gesture reel: both hands walk through every pose with known labels. */
const REEL: [keyof typeof POSES, keyof typeof POSES][] = [
  ['gun', 'palm'], ['fist', 'fist'], ['gun', 'palm'], ['sword', 'palm'], ['gun', 'gun'], ['palm', 'palm'], ['sword', 'fist'],
  ['fist', 'palm'], ['palm', 'fist'], ['gun', 'palm'], ['sword', 'palm'], ['gun', 'palm'],
];
export function makeReel(style: Style): Performance {
  const HOLD = 1.0, MOVE = 0.2, duration = REEL.length * HOLD;
  const face = (kind: string, left: boolean): { dir: THREE.Vector3; up: THREE.Vector3 } => {
    if (kind === 'palm' || kind === 'fist') return { dir: new THREE.Vector3(0.05, 1, 0.25), up: new THREE.Vector3(left ? -1 : 1, 0, 0.1) };
    const roll = left ? -style.roll : style.roll, el = style.biasPitch + 0.1;
    return { dir: new THREE.Vector3(left ? -0.15 : 0.15, Math.sin(el), Math.cos(el)), up: new THREE.Vector3(Math.sin(roll), Math.cos(roll), -0.25 - Math.sin(el)) };
  };
  return {
    style, duration, fires: [], fists: [],
    sample(tt) {
      const k = Math.min(REEL.length - 1, Math.floor(tt / HOLD)), u = mj((tt - k * HOLD) / MOVE), prev = REEL[Math.max(0, k - 1)], cur = REEL[k];
      const hand = (n: 0 | 1): HandState => {
        const a = face(prev[n], n === 1), b = face(cur[n], n === 1);
        const base = new THREE.Vector3(n ? 0.12 : -0.12, -0.08 + 0.02 * Math.sin(tt * 1.7 + n), -style.dist);
        base.x += 0.02 * Math.sin(tt * 2.3 + n * 2);
        return { pose: mixPose(POSES[prev[n]], POSES[cur[n]], u), knuckle: base, dir: a.dir.clone().lerp(b.dir, u).normalize(), up: a.up.clone().lerp(b.up, u).normalize() };
      };
      return { right: hand(0), left: hand(1), truth: { t: tt, aim: [0.5, 0.5], onTarget: false, gestureR: cur[0] as any, gestureL: cur[1] as any, thumb: 1 } };
    },
  };
}

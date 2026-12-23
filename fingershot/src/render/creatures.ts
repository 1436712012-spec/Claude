/** How each puppet moves. Pure posing: the game says where and how, these functions place the pieces. */
import * as THREE from 'three';
import { Frame, type Paint, type Puppets } from './sprites';

const C = new THREE.Color();
export function paint(hide: number, gold = 0xffc05a, glow = 1.7, seed = 0): Paint { C.set(hide); const r = C.r, g = C.g, b = C.b; C.set(gold); return { r, g, b, r2: C.r, g2: C.g, b2: C.b, glow, alpha: 1, burn: 0, flash: 0, seed }; }
const S = Math.sin, K = Math.cos;

export function crow(P: Puppets, x: number, y: number, z: number, s: number, t: number, p: Paint, bank = 0, tuck = 0) {
  const f = t * 9.5, a = (0.18 + 0.62 * S(f)) * (1 - tuck) - 0.85 * tuck, reach = (0.86 + 0.14 * K(f)) * (1 - 0.35 * tuck), b = Frame.at(x, y + S(f - 1.4) * 0.07 * s, bank, s);
  P.group(z);
  for (const d of [-1, 1]) P.piece('crowWing', b.to(d * 0.14, 0.14, d * a, d * reach, 1), p, [d * 0.10, 0]);
  P.piece('crowBody', b.to(0, 0, S(f * 0.5) * 0.05), p);
}
export function moth(P: Puppets, x: number, y: number, z: number, s: number, t: number, p: Paint, tilt = 0) {
  const f = K(t * 17), fold = 0.38 + 0.62 * (0.5 + 0.5 * f), b = Frame.at(x, y + f * 0.05 * s, tilt, s);
  P.group(z);
  for (const d of [-1, 1]) { P.piece('mothLower', b.to(d * 0.06, -0.02, d * 0.08 * f, d * fold, 1), { ...p, seed: p.seed + 1 }, [d * 0.5 * (1 - fold), 0]); P.piece('mothUpper', b.to(d * 0.06, 0.06, d * 0.10 * f, d * fold, 1), p, [d * 0.5 * (1 - fold), 0]); }
  P.piece('mothBody', b, p);
}
export function lanternGhost(P: Puppets, x: number, y: number, z: number, s: number, t: number, p: Paint, fuse = 0) {
  const w = S(t * 2.1 + p.seed) * 0.16, b = Frame.at(x, y + S(t * 1.7 + p.seed) * 0.14 * s, w, s * (1 + fuse * 0.14 * (0.5 + 0.5 * S(t * 34))));
  P.group(z);
  P.piece('tassel', b.to(0, -0.92, S(t * 2.1 - 0.8 + p.seed) * 0.35), p); P.piece('ghostShell', b, { ...p, glow: p.glow * (0.85 + 0.12 * S(t * 11) + fuse * 1.8) }); P.piece('tongue', b.to(0.06, -0.46, 0.1 + S(t * 3.3) * 0.22, 0.8, 0.45 + 0.3 * (0.5 + 0.5 * S(t * 1.3 + 2))), p);
}
/** open 0..1 */
export function umbrella(P: Puppets, x: number, y: number, z: number, s: number, t: number, p: Paint, open: number, spin: number) {
  const b = Frame.at(x, y + S(t * 1.9 + p.seed) * 0.16 * s, S(t * 1.3 + p.seed) * 0.10, s);
  P.group(z);
  if (open < 0.98) P.piece('umbrella', b.to(0, 0.1, 0, 1 - 0.35 * open, 1), p);
  if (open > 0.02) P.piece('canopy', b.to(0, 0, spin, open), p);
}
export function carp(P: Puppets, x: number, y: number, z: number, s: number, t: number, p: Paint, dir: number, pitch = 0, lively = 1) {
  const f = t * 7.5, b = Frame.at(x, y, dir > 0 ? pitch : -pitch, dir * s, s), h = b.to(0.35, 0, S(f) * 0.10 * lively), m = b.to(0.28, 0.0, S(f - 0.8) * 0.16 * lively), q = m.to(-0.92, 0, S(f - 1.8) * 0.36 * lively, 0.92);
  P.group(z);
  P.piece('fishFin', m.to(-0.10, 0.10, 0.5 + S(f * 0.5) * 0.3, 0.8), { ...p, seed: p.seed + 2 }); P.piece('fishTail', q, p); P.piece('fishMid', m, p); P.piece('fishHead', h, p); P.piece('fishFin', m.to(-0.02, -0.18, 0.35 + S(f * 0.5 + 1) * 0.35, 0.9), p);
}
export function jelly(P: Puppets, x: number, y: number, z: number, s: number, t: number, p: Paint, beat: number, tilt = 0) {
  const b = Frame.at(x, y, tilt, s), sx = 1 + 0.16 * beat, sy = 1 - 0.18 * beat;
  P.group(z);
  for (let i = 0; i < 5; i++) { const u = (i - 2) / 2; let f = b.to(u * 0.62 * sx, 0.02, u * 0.12 + S(t * 2.2 + i * 1.3) * 0.18, 0.95, 0.85); for (let j = 0; j < 2; j++) { P.piece('jellyArm', f, { ...p, alpha: p.alpha * (0.95 - j * 0.25) }); f = f.to(0, -0.98, S(t * 2.2 + i * 1.3 - (j + 1) * 0.9) * 0.32, 0.86); } }
  P.piece('jellyBell', b.to(0, 0, 0, sx, sy), p);
}
export function doll(P: Puppets, x: number, y: number, z: number, s: number, rot: number, p: Paint) { P.group(z); P.piece('doll', Frame.at(x, y, rot, s), p); }
export function rider(P: Puppets, x: number, y: number, z: number, s: number, t: number, p: Paint, dir: number) {
  const f = t * 10 + p.seed, b = Frame.at(x, y + Math.abs(S(f)) * 0.14 * s, S(f) * 0.06 * dir, dir * s, s);
  P.group(z);
  const far = { ...p, r: p.r * 0.6, g: p.g * 0.6, b: p.b * 0.6 };
  P.piece('horseLeg', b.to(-0.78, -0.16, 0.75 * S(f + 0.5)), far); P.piece('horseLeg', b.to(0.56, -0.16, 0.75 * S(f + 2.2)), far); P.piece('horse', b, p); P.piece('horseLeg', b.to(-0.86, -0.18, 0.75 * S(f + 1.4)), p); P.piece('horseLeg', b.to(0.48, -0.18, 0.75 * S(f + 3.1)), p);
}
/** window flower, spinning, for danmaku hearts and upgrades */
export function flower(P: Puppets, kind: number, x: number, y: number, z: number | null, s: number, rot: number, p: Paint) { P.group(z); P.piece('flower' + kind, Frame.at(x, y, rot, s), p, [0, 0], z ?? 0); }
export { S as sin };

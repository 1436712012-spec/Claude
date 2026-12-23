/**
 * Paper-flower danmaku. A pattern is a flat figure that leaves its source as a point and unfolds
 * while it flies, so all its bullets cross the player's plane at the same moment. You can read the
 * shape from far away and choose the gap; the landing marks on the plane never lie.
 */
import { Fx } from '../render/fx';

export type Ink = [number, number, number];
export const INKS = {
  ember: [1, 0.40, 0.13] as Ink, coral: [1, 0.24, 0.22] as Ink, rose: [1, 0.30, 0.55] as Ink, gold: [1, 0.72, 0.22] as Ink, jade: [0.32, 1, 0.66] as Ink, sky: [0.36, 0.78, 1] as Ink,
  violet: [0.66, 0.46, 1] as Ink, moon: [0.92, 0.94, 1] as Ink, blood: [1, 0.05, 0.09] as Ink,
};

export interface Bullet {
  kind: number; ink: Ink; r: number;
  /** soft paper can be shot down; hard ink only yields to heavy shots, blades and bursts */
  soft: boolean;
  sx: number; sy: number; sz: number; tx: number; ty: number; ox: number; oy: number;
  swirl: number; t: number; T: number; x: number; y: number; z: number; rot: number; spin: number; grazed: boolean; seek: number; mark: boolean;
  /** 0 straight unfolding; >0 opens late */
  late: number;
}
export interface Shape { kind?: number; ink?: Ink; r?: number; soft?: boolean; /** seconds from source to the player's plane */ fly?: number; swirl?: number; spin?: number; seek?: number; late?: number; mark?: boolean; }

export class Bullets {
  list: Bullet[] = [];
  /** difficulty: speed and density */
  pace = 1; density = 1;
  constructor(private max = 620) {}
  clear() { this.list.length = 0; }

  /** one bullet from a point in the depth to (tx, ty) + offset on the player's plane */
  add(from: [number, number, number], tx: number, ty: number, ox: number, oy: number, o: Shape = {}) {
    if (this.list.length >= this.max) return;
    const [sx, sy, sz] = from, T = (o.fly ?? 2.3) / this.pace, kind = o.kind ?? Fx.Blossom;
    // elongated bullets point along their flight across the screen
    const rot = kind === Fx.Rice || kind === Fx.Blade || kind === Fx.Crescent || kind === Fx.Cracker ? Math.atan2(ty + oy - sy * 0.3, tx + ox - sx * 0.3) : 0;
    this.list.push({ kind, ink: o.ink ?? INKS.ember, r: o.r ?? 0.27, soft: o.soft ?? true, sx, sy, sz, tx, ty, ox, oy, swirl: o.swirl ?? 0, t: 0, T, x: sx, y: sy, z: sz, rot, spin: o.spin ?? 0, grazed: false, seek: o.seek ?? 0, late: o.late ?? 0, mark: o.mark ?? true });
  }

  update(dt: number, cx: number, cy: number) {
    const L = this.list; let n = 0;
    for (let i = 0; i < L.length; i++) {
      const b = L[i]; b.t += dt; const k = b.t / b.T; if (b.z > 6.5) continue;
      if (b.seek && k < 0.62) { b.tx += (cx - b.tx) * b.seek * dt; b.ty += (cy - b.ty) * b.seek * dt; }
      let g = k; if (b.late && k < 1) g = Math.pow(k, 1 + b.late);
      let ox = b.ox * g, oy = b.oy * g; if (b.swirl && k < 1) { const a = b.swirl * (1 - k), c = Math.cos(a), s = Math.sin(a); [ox, oy] = [ox * c - oy * s, ox * s + oy * c]; }
      b.x = b.sx + (b.tx - b.sx) * k + ox; b.y = b.sy + (b.ty - b.sy) * k + oy; b.z = b.sz * (1 - k); b.rot += b.spin * dt; L[n++] = b;
    }
    L.length = n;
  }

  /* ------------------------------------------------------------ figures */
  private many(n: number) { return Math.max(1, Math.round(n * this.density)); }
  ring(from: [number, number, number], tx: number, ty: number, R: number, n: number, o: Shape = {}, phase = 0) { n = this.many(n); for (let i = 0; i < n; i++) { const a = phase + i / n * 6.28319; this.add(from, tx, ty, Math.cos(a) * R, Math.sin(a) * R, o); } }
  /** petals: radius breathes between inner and outer, `p` times around */
  flower(from: [number, number, number], tx: number, ty: number, R: number, p: number, o: Shape & { per?: number; inner?: number } = {}, phase = 0) {
    const per = Math.max(4, this.many(o.per ?? 7)), n = p * per, inner = o.inner ?? 0.42;
    for (let i = 0; i < n; i++) { const a = i / n * 6.28319, u = Math.abs(((i / per) % 1) * 2 - 1), q = R * (inner + (1 - inner) * Math.pow(1 - u * u, 0.8)); this.add(from, tx, ty, Math.cos(a + phase) * q, Math.sin(a + phase) * q, o); }
  }
  /** n-armed spiral laid down at once, like a paper windmill */
  windmill(from: [number, number, number], tx: number, ty: number, arms: number, len: number, R0: number, R1: number, twist: number, o: Shape = {}, phase = 0) { for (let a = 0; a < arms; a++) for (let i = 0; i < len; i++) { const k = i / Math.max(1, len - 1), an = phase + a / arms * 6.28319 + twist * k, q = R0 + (R1 - R0) * k; this.add(from, tx, ty, Math.cos(an) * q, Math.sin(an) * q, o); } }
  /** a window lattice; fly through one of its panes */
  lattice(from: [number, number, number], cx: number, cy: number, w: number, h: number, nx: number, ny: number, step: number, o: Shape = {}) {
    step /= Math.sqrt(this.density); const seen = new Set<string>(), put = (x: number, y: number) => { const k = Math.round(x * 9) + ',' + Math.round(y * 9); if (seen.has(k)) return; seen.add(k); this.add(from, cx, cy, x, y, o); };
    for (let i = 0; i <= nx; i++) for (let y = -h / 2; y <= h / 2 + 1e-3; y += step) put(-w / 2 + w * i / nx, y);
    for (let j = 0; j <= ny; j++) for (let x = -w / 2; x <= w / 2 + 1e-3; x += step) put(x, -h / 2 + h * j / ny);
  }
  /** a rolling wall with a door */
  wall(from: [number, number, number], y: number, rows: number, gapX: number, gap: number, step: number, o: Shape = {}, wave = 0.5) { step /= Math.sqrt(this.density); for (let j = 0; j < rows; j++) for (let x = -8.4; x <= 8.4; x += step) { if (Math.abs(x - gapX) < gap / 2) continue; this.add(from, 0, 0, x, y + j * step * 0.9 + Math.sin(x * 0.8 + j) * wave, o); } }
  fan(from: [number, number, number], tx: number, ty: number, n: number, gap: number, an: number, o: Shape = {}) { n = this.many(n); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * gap; this.add(from, tx, ty, Math.cos(an) * u, Math.sin(an) * u, o); } }
}

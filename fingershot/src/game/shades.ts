/**
 * The last watch has no guardian, so the night plays the four old ones once more: shadows on the sky, black and out of reach.
 * A shadow cannot be hurt. But every shot goes through it, and around the hole its own carving opens and fills with light,
 * until it is a whole painted figure that burns away. In the morning the four of them go home.
 */
import * as Cr from '../render/creatures';
import { Fx } from '../render/fx';
import type { Puppets } from '../render/sprites';
import { INKS } from './bullets';
import { Foe, ease, mix } from './foes';
import type { Co, P3, World } from './world';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** the plane of the shadows, behind every sheet; their bullets are born a little nearer */
const FAR = -120, BORN = -78;
/** hide and film of the four guardians, as they were in their own watches */
const COATS: [number, number][] = [[0xd8341c, 0xffc05a], [0x1d5fae, 0xffe0a0], [0x1a8f86, 0xffd070], [0x5a3fa4, 0xfff0b8]];
/** a circle on the screen */
export interface Round { x: number; y: number; r: number; }
interface Cut { part: number; x: number; y: number; reach: number; hole: number; t: number; }

export abstract class Shade extends Foe {
  /** light that has come through, out of what it takes */
  got = 0; need: number;
  /** 0 … 1: all of the carving is open */ lit = 0;
  /** how strongly the lamp behind the sky burns */ light = 0;
  protected show = 0; protected open = 0; protected jaw = 0; private held = 0; private holes: Cut[] = [];
  constructor(w: World, coat: number, protected size: number) {
    super(w, 0); this.solid = false; this.burnTime = 1.7; this.need = 48 * w.difficulty.hp; this.z = FAR; this.paint = Cr.paint(...COATS[coat], 2.1, -1 - this.seed); this.paint.alpha = 0; this.co.start(this.play());
  }
  /** the figure, as circles on the screen */
  abstract rounds(): Round[];
  /** where the lamp stands and how wide it shines */
  abstract lamp(): Round;
  protected abstract play(): Co;
  protected abstract dance(dt: number): void;
  /** its place on the screen seen from the plane where bullets are born */
  protected born(x: number, y: number): P3 { const k = (9 - BORN) / 9; return [x * k, y * k, BORN]; }
  get done() { return this.dying > 0; }

  covers(x: number, y: number) { return this.part(x, y) >= 0; }
  private part(x: number, y: number) { let at = -1, near = 1; if (this.dying || this.lit || this.show < 0.5) return at; this.rounds().forEach((c, i) => { const d = Math.hypot(c.x - x, c.y - y) / (c.r + 0.22); if (d < near) { near = d; at = i; } }); return at; }
  /** a shot passes at (x, y): true when it went through the figure */
  pierce(x: number, y: number, power: number) {
    const part = this.part(x, y); if (part < 0) return false; const c = this.rounds()[part], dx = x - c.x, dy = y - c.y, H = this.holes, reach = 0.42 + 0.36 * Math.sqrt(power), hole = 0.05 + 0.045 * Math.sqrt(power);
    this.got = Math.min(this.need, this.got + power); let near: Cut | null = null, d = H.length < 28 ? 0.28 : 1e9; for (const h of H) { const q = Math.hypot(h.x - dx, h.y - dy) + (h.part === part ? 0 : 9); if (q < d) { d = q; near = h; } }
    if (near) { near.reach = Math.min(2.4, Math.hypot(near.reach, reach * 0.55)); near.t = Math.min(near.t, 0.12); } else H.push({ part, x: dx, y: dy, reach, hole, t: 0 }); return true;
  }
  /** the night tires of a shadow nobody shoots at */
  tire(v: number) { this.got = Math.min(this.need, this.got + v); }
  /** holes for the picture: place on the shadow's plane, how far the carving is open, the hole itself */
  cuts(): number[][] { const R = this.rounds(), k = this.k; return this.holes.map((h) => { const c = R[h.part], o = clamp(h.t / 0.4); return [(c.x + h.x) * k, (c.y + h.y) * k, h.reach * (1 - (1 - o) ** 3) * k + 0.01, h.hole * (1 + 1.8 * Math.exp(-h.t * 8)) * k]; }); }

  override tick(dt: number) {
    super.tick(dt); for (const h of this.holes) h.t += dt; if (this.dying) { this.light = Math.max(0, 1 - this.dying * 1.25); return; }
    this.show = Math.min(1, this.show + dt / 1.3); this.light += (1 - this.light) * (1 - Math.exp(-dt / 0.45)); this.paint.alpha = clamp(this.show * 1.4 - 0.25);
    // like every puppet it comes out of the blur before it touches the paper
    this.s = this.size * this.k * (1 + 0.45 * (1 - ease.out(this.show))); this.jaw += (this.open - this.jaw) * (1 - Math.exp(-dt / 0.1));
    if (this.got >= this.need && !this.lit) { this.lit = 1e-3; this.co.stop(); this.open = 0; const c = this.lamp(); this.w.tell({ type: 'lit', at: [c.x * this.k, c.y * this.k, this.z], foe: this }); }
    if (this.lit) { this.lit = Math.min(1, this.lit + dt / 0.6); this.held += dt; if (this.held > 1.7) this.dying = 1e-4; }
  }
  override move(dt: number) { this.dance(dt); }
}

/** 百足鸢, swimming a lying eight */
class KiteShade extends Shade {
  private a = -2.2; constructor(w: World) { super(w, 0, 0.86); }
  private spot(a: number): [number, number] { return [3.0 * S(a), 1.85 + 0.95 * S(2 * a + 0.5)]; }
  rounds() { const out: Round[] = []; for (let i = 0; i <= 10; i++) { const [x, y] = this.spot(this.a - (i ? 0.13 + i * 0.235 : 0)); out.push({ x, y, r: i ? 0.52 : 0.85 }); } return out; }
  lamp() { return { x: 0.2 * this.spot(this.a)[0], y: 1.55, r: 3.05 }; }
  protected dance(dt: number) { this.a += dt * 0.46; }
  protected *play(): Co {
    yield 1.5; for (let i = 0; ; i++) {
      const c = this.at, R = this.rounds();
      if (i % 3 === 2) { for (let j = 1; j < R.length; j += 2) { this.w.bullets.ring(this.born(R[j].x, R[j].y), c[0] + (j - 5) * 0.75, c[1] + S(j * 1.7) * 1.3, 0.72, 5, { ink: INKS.ember, kind: Fx.Blossom, r: 0.24, swirl: 1.2, fly: 3.1 }, j); this.w.shotFrom(this.born(R[j].x, R[j].y)); yield 0.16; } }
      else { this.w.bullets.flower(this.born(R[0].x, R[0].y), c[0], c[1], 3.3, 5, { ink: INKS.gold, per: 6, inner: 0.42, swirl: i % 2 ? 1.5 : -1.5, fly: 3.3 }, i * 0.63); this.w.shotFrom(this.born(R[0].x, R[0].y), true); } yield 1.85;
    }
  }
  draw(P: Puppets, t: number) { const k = this.k, R = this.rounds(), g = this.s / this.size / k; for (let i = R.length - 1; i > 0; i--) Cr.kiteDisc(P, R[i].x * k, R[i].y * k, this.z, 0.40 * k * g, S(t * 0.9 + i) * 0.12, this.paint); const [bx] = this.spot(this.a - 0.2); Cr.kiteHead(P, R[0].x * k, R[0].y * k, this.z, this.s * 0.62, t, this.paint, clamp((bx - R[0].x) * 0.5, -0.5, 0.5)); }
}
/** 鲲, too large for the window; half-way it remembers that it is a bird */
class KunShade extends Shade {
  private dir = this.w.crane.x > 0 ? -1 : 1; private wings = 0; private pitch = 0; constructor(w: World) { super(w, 1, 0.60); }
  private at0(u: number, v: number, r: number): Round { const s = this.s / this.k, [x, y] = Cr.kunPoint(this.sx, this.sy, s, this.dir, this.pitch, u, v); return { x, y, r: r * s }; }
  rounds() { return [this.at0(-1.4, 0.15, 1.9), this.at0(1.7, 0, 1.6), this.at0(-4.4, 0.1, 1.3), this.at0(-6.9, 0.1, 1.5), ...(this.wings > 0.5 ? [this.at0(-1.7, 3.4, 1.9)] : [])]; }
  lamp() { return { x: this.sx - 1.3 * this.dir, y: 1.5, r: 3.25 }; }
  protected dance() { const t = this.t; this.sx = this.dir * (1.5 + 1.2 * S(t * 0.42 - 1.4)); this.sy = 1.7 + 0.42 * S(t * 0.8); this.pitch = 0.16 * C(t * 0.8); this.wings = ease.io(clamp((this.got / this.need - 0.4) / 0.3)); }
  protected *play(): Co {
    yield 1.5; let gap = this.w.crane.x * 0.5; for (let i = 0; ; i++) {
      this.open = 1; yield 0.35; const m = this.at0(2.6, -0.6, 0.3), from = this.born(m.x, m.y), c = this.at;
      if (i % 2) { this.w.bullets.ring(from, c[0], c[1], 1.4, 8, { ink: INKS.sky, kind: Fx.Bubble, r: 0.33, swirl: this.dir * 1.1, fly: 3.2 }, i); this.w.bullets.ring(from, c[0], c[1], 3.0, 16, { ink: INKS.sky, kind: Fx.Bubble, r: 0.35, swirl: -this.dir * 0.8, fly: 3.4 }, i * 0.4); }
      else { gap = clamp(gap + (this.w.rnd() < 0.5 ? -1 : 1) * this.w.range(1.8, 3.2), -5.2, 5.2); this.w.bullets.wall(from, -3.7 + (i % 4) * 0.15, 4, gap, 3.2, 0.82, { ink: INKS.jade, kind: Fx.Rice, r: 0.25, fly: 3.4 }); }
      this.w.shotFrom(from, true); yield 0.3; this.open = 0; yield 1.5;
    }
  }
  draw(P: Puppets, t: number) { Cr.kun(P, this.x, this.y, this.z, this.s, t, this.paint, this.dir, { open: this.jaw, spread: this.wings, pitch: this.pitch }); }
}
/** 年兽, hopping from one leg to the other */
class NianShade extends Shade {
  private tilt = 0; private blink = 0; constructor(w: World) { super(w, 2, 0.90); }
  rounds() { const s = this.s / this.k, x = this.sx, y = this.sy; return [{ x, y: y + 0.1 * s, r: 2.05 * s }, { x: x - 1.7 * s, y: y + 1.35 * s, r: 0.8 * s }, { x: x + 1.7 * s, y: y + 1.35 * s, r: 0.8 * s }]; }
  lamp() { return { x: this.sx * 0.6, y: 1.5, r: 2.95 }; }
  protected dance() { const t = this.t; this.sx = 1.5 * S(t * 0.75); this.sy = 1.2 + 0.42 * Math.abs(S(t * 2.1)); this.tilt = 0.10 * S(t * 2.1); this.blink = Math.max(0, S(t * 1.3 + 2) - 0.96) * 25; }
  protected *play(): Co {
    yield 1.5; for (let i = 0; ; i++) {
      const c = this.at, s = this.s / this.k;
      if (i % 3 === 2) { this.open = 1; this.w.tell({ type: 'roar', power: 0.4 }); yield 0.5; const m = this.born(this.sx, this.sy - 1.3 * s); for (let j = 0; j < 2; j++) { const a = this.at; this.w.bullets.flower(m, a[0], a[1], 3.2 + j * 0.3, 6, { ink: INKS.blood, kind: Fx.Ink, soft: false, r: 0.30, per: 4, inner: 0.40, swirl: 0.7, fly: 3.2 }, j * 0.52); this.w.shotFrom(m, true); yield 0.55; } this.open = 0; yield 1.2; }
      else { for (const d of [-1, 1]) { const e = this.born(this.sx + d * 0.98 * s, this.sy + 0.7 * s); this.w.bullets.windmill(e, c[0] + d * 1.6, c[1], 3, 5, 0.55, 2.1, d * 1.3, { ink: d > 0 ? INKS.rose : INKS.gold, kind: Fx.Blossom, r: 0.25, swirl: d * 1.6, fly: 3.1 }, i * 0.7); this.w.shotFrom(e, d > 0); } yield 1.8; }
    }
  }
  draw(P: Puppets, t: number) { const c = this.w.crane; Cr.lion(P, this.x, this.y, this.z, this.s, t, this.paint, { open: this.jaw, blink: clamp(this.blink), look: [clamp((c.x - this.sx) * 0.3, -1, 1), clamp((c.y - this.sy) * 0.3, -1, 1)], tilt: this.tilt, dizzy: 0 }); }
}
/** 天狗, still hungry: this time it is after the sun */
class DogShade extends Shade {
  private dir = 1; private pitch = 0; constructor(w: World) { super(w, 3, 0.61); }
  private at0(u: number, v: number, r: number): Round { const s = this.s / this.k, [x, y] = Cr.kunPoint(this.sx, this.sy, s, this.dir, this.pitch, u, v); return { x, y, r: r * s }; }
  rounds() { return [this.at0(-1.7, 0.7, 2.9), this.at0(1.4, 0.1, 1.5)]; }
  lamp() { return { x: this.sx - 0.5 * this.dir, y: 1.55, r: 3.05 }; }
  protected dance() { const t = this.t; this.sx = 0.9 + 1.1 * S(t * 0.5); this.sy = 1.3 + 0.25 * S(t * 1.1); this.pitch = 0.45 * this.jaw - 0.08 + 0.06 * S(t * 1.7); }
  protected *play(): Co {
    yield 1.5; for (let i = 0; ; i++) {
      this.open = 1; yield 0.4; const m = this.at0(2.2, 0, 0.3), from = this.born(m.x, m.y), c = this.at;
      if (i % 3 === 2) this.w.bullets.lattice(from, c[0] + this.w.range(-0.7, 0.7), c[1] + this.w.range(-0.4, 0.4), 9.6, 6.4, 4, 3, 0.62, { ink: INKS.gold, kind: Fx.Blossom, r: 0.23, fly: 3.4 });
      else for (let j = 0; j < 2; j++) { const door = this.w.rnd() * TAU, R = j ? 1.6 : 2.9, n = Math.round((j ? 12 : 21) * Math.sqrt(this.w.bullets.density)); for (let q = 0; q < n; q++) { const a = q / n * TAU; if (Math.abs(((a - door + Math.PI * 3) % TAU) - Math.PI) > (j ? 0.72 : 0.44)) this.w.bullets.add(from, c[0], c[1], C(a) * R, S(a) * R, { ink: INKS.moon, kind: Fx.Crescent, r: 0.27, swirl: j ? 0.8 : -0.6, fly: 3.1 + j * 0.45 }); } }
      this.w.shotFrom(from, true); yield 0.35; this.open = 0; yield 1.6;
    }
  }
  draw(P: Puppets, t: number) { Cr.dog(P, this.x, this.y, this.z, this.s, t, this.paint, this.dir, { open: this.jaw, pitch: this.pitch, mane: 0.2 + 0.4 * this.jaw }); }
}
export const SHADES: (new (w: World) => Shade)[] = [KiteShade, KunShade, NianShade, DogShade];

/** morning: a guardian on its way home into the sun, painted and lit. Nobody shoots any more */
export class Homeward extends Foe {
  static readonly TIME = 6.4; private from: [number, number];
  constructor(w: World, private n: number) { super(w, 0); this.solid = false; this.from = ([[8.5, 3.6], [-11, 1.0], [3.2, -4.2], [-9.5, -2.4]] as [number, number][])[n]; this.paint = Cr.paint(...COATS[n], 2.3, this.seed); this.go(0); }
  /** on the screen and in depth, for the head and for whatever follows it */
  private way(t: number): P3 { const k = clamp(t / Homeward.TIME), e = 1 - (1 - k) ** 1.7, bow = S(k * Math.PI) * [1.5, 0.9, 0.5, 0.7][this.n]; return [mix(this.from[0], 0, e) + S(k * 7 + this.n) * 0.35 * (1 - k), mix(this.from[1], 0.25, e) + bow + (this.n === 2 ? 0.35 * Math.abs(S(t * 5)) * (1 - k) : 0), mix(-15, -112, k ** 1.25)]; }
  private go(t: number) { const [x, y, z] = this.way(t); this.place(x, y, z); this.paint.alpha = clamp((Homeward.TIME - t) / 0.7); }
  override move() { this.go(this.t); if (this.t > Homeward.TIME) this.gone = true; }
  draw(P: Puppets, t: number) {
    const p = this.paint, dir = this.from[0] < 0 ? 1 : -1, at = (q: number): P3 => { const [x, y, z] = this.way(q), k = (9 - z) / 9; return [x * k, y * k, z]; };
    if (this.n === 0) { for (let i = 10; i > 0; i--) { const q = this.t - i * 0.13; if (q > -0.6) { const [x, y, z] = at(q); Cr.kiteDisc(P, x, y, z, 1.15, S(t * 2 + i) * 0.12, p); } } Cr.kiteHead(P, this.x, this.y, this.z, 1.9, t, p, 0.18); }
    else if (this.n === 1) Cr.kun(P, this.x, this.y, this.z, 1.9, t, p, dir, { open: 0.15, spread: 1, pitch: 0.18 });
    else if (this.n === 2) Cr.lion(P, this.x, this.y, this.z, 1.9, t, p, { open: 0.45 + 0.35 * S(t * 6), blink: clamp(S(t * 3.1) * 6 - 5), look: [0, 0.3], tilt: 0.16 * S(t * 5), dizzy: 0 });
    else Cr.dog(P, this.x, this.y, this.z, 1.9, t, p, dir, { open: 0.25 + 0.15 * S(t * 4), pitch: 0.12, mane: 0.5 });
  }
}

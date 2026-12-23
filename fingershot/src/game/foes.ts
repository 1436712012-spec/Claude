/** The night's own puppets. Positions are (sx, sy) on the screen plane plus a depth, so whatever comes closer grows without leaving its place on the screen. */
import { Fx } from '../render/fx';
import type { Puppets, Paint } from '../render/sprites';
import * as Cr from '../render/creatures';
import { INKS, type Ink, type Shape } from './bullets';
import { CAM, Runner, type Co, type P3, type Target, type World } from './world';

export const TAU = Math.PI * 2;
const S = Math.sin, C = Math.cos;
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const ease = { io: (k: number) => k * k * (3 - 2 * k), out: (k: number) => 1 - (1 - k) ** 3, in: (k: number) => k * k * k, lin: (k: number) => k, back: (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2 };
export interface Mark { x: number; y: number; r: number; k: number; }

/** hide and film colours of each watch: [main, second, third], [gold] */
export const HIDES: { hide: number[]; gold: number[]; ink: Ink[] }[] = [
  { hide: [0xd8341c, 0xe06a28, 0xc22a18], gold: [0xffc05a, 0xffd48a, 0xff9a3c], ink: [INKS.ember, INKS.gold, INKS.coral] },
  { hide: [0xf0502e, 0xf09a34, 0xe24a7c], gold: [0xffd27a, 0xfff0b0, 0xffc0a0], ink: [INKS.coral, INKS.rose, INKS.gold] },
  { hide: [0x17988a, 0x2f6fd0, 0xe4d6bc], gold: [0xffe0a0, 0xffd070, 0xff8a4a], ink: [INKS.jade, INKS.sky, INKS.moon] },
  { hide: [0xe0a030, 0xd8342c, 0xc8b8e8], gold: [0xfff0b8, 0xffd070, 0xffe0a0], ink: [INKS.gold, INKS.rose, INKS.moon] },
  { hide: [0x3a1238, 0x541a3a, 0x2a1440], gold: [0xffd070, 0xffb060, 0xffe0a0], ink: [INKS.blood, INKS.violet, INKS.ember] },
];

export abstract class Foe {
  sx = 0; sy = 0; z = -80; s = 1.6; hp = 2; max = 2; t = 0; dt = 0; flash = 0; dying = 0; gone = false; value = 1; score = 100; boss = false; seed = Math.random() * 10; contact = 0; solid = true; shield = false; cutAt = -9; burnTime = 0.75;
  paint: Paint; ink: Ink; readonly co = new Runner();
  constructor(public w: World, tone = 0) { const H = HIDES[w.stage % 5]; this.paint = Cr.paint(H.hide[tone], H.gold[tone], 1.7, this.seed); this.ink = H.ink[tone]; }
  get k() { return (CAM - this.z) / CAM; }
  get x() { return this.sx * this.k; }
  get y() { return this.sy * this.k; }
  get pos(): P3 { return [this.x, this.y, this.z]; }
  place(sx: number, sy: number, z: number) { this.sx = sx; this.sy = sy; this.z = z; return this; }
  targets(out: Target[]) { out.push({ foe: this, x: this.x, y: this.y, z: this.z, r: this.s * 0.95, mult: 1, part: 0 }); }
  /** 0 = the shot bounces off */
  guard(_t: Target, _beads: number) { return 1; }
  /** true when this was the end */
  damage(d: number, _t: Target) { this.hp -= d; return this.hp <= 0; }
  died() {}
  marks(): Mark[] { return []; }
  tick(dt: number) {
    this.dt = dt; this.t += dt; this.flash = Math.max(0, this.flash - dt * 9); this.paint.flash = this.flash * (this.boss ? 0.22 : 0.7);
    if (this.dying) { this.dying += dt / this.burnTime; this.paint.burn = Math.min(1, this.dying); this.z -= dt * 3; if (this.dying >= 1) this.gone = true; return; }
    this.co.run(dt); this.move(dt);
  }
  move(_dt: number) {}
  abstract draw(P: Puppets, t: number): void;
  *glide(to: { sx?: number; sy?: number; z?: number }, T: number, e: (k: number) => number = ease.io): Co {
    const a = { sx: this.sx, sy: this.sy, z: this.z }; let k = 0; while (k < 1) { k = Math.min(1, k + this.dt / T); const q = e(k); if (to.sx !== undefined) this.sx = mix(a.sx, to.sx, q); if (to.sy !== undefined) this.sy = mix(a.sy, to.sy, q); if (to.z !== undefined) this.z = mix(a.z, to.z, q); yield; }
  }
  /** a single bullet at the crane, slightly led by its motion */
  aimed(o: Shape = {}, spread = 0) { const c = this.w.crane; this.w.bullets.add(this.pos, c.x + c.vx * 0.12 + (this.w.rnd() - 0.5) * spread, c.y + c.vy * 0.12 + (this.w.rnd() - 0.5) * spread, 0, 0, { ink: this.ink, ...o }); this.w.shotFrom(this.pos); }
  get at(): [number, number] { return [this.w.crane.x, this.w.crane.y]; }
}

export type Path = (k: number) => [number, number, number];
/** smooth path through points given as [sx, sy, z]; depth is eased so that things seem to arrive, not to jump */
export function path(...p: [number, number, number][]): Path {
  const n = p.length - 1; return (k) => { const u = Math.max(0, Math.min(n - 1e-6, k * n)), i = Math.floor(u), f = u - i, at = (j: number) => p[Math.max(0, Math.min(n, j))], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return [0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f ** 3)) as [number, number, number]; };
}

/** 纸鸦 — flies along a path, drops a bullet on the way */
export class Crow extends Foe {
  bank = 0; private lx = 0; private fired = 0;
  constructor(w: World, private route: Path, private T: number, private o: { fire?: number[]; shape?: Shape; big?: boolean } = {}, tone = 0) { super(w, tone); this.hp = o.big ? 10 : 2; this.s = o.big ? 3 : 1.75; this.value = o.big ? 3 : 1; this.score = o.big ? 500 : 100; [this.sx, this.sy, this.z] = route(0); this.lx = this.sx; }
  override move(dt: number) {
    const k = this.t / this.T; if (k >= 1) { this.gone = true; return; } [this.sx, this.sy, this.z] = this.route(k); if (dt > 0) this.bank += ((this.lx - this.sx) / dt * 0.10 - this.bank) * Math.min(1, dt * 7); this.lx = this.sx;
    const f = this.o.fire ?? []; if (this.fired < f.length && k > f[this.fired] && this.z < -12) { this.fired++; if (this.o.big) { this.w.bullets.flower(this.pos, ...this.at, 2.6, 5, { ink: this.ink, kind: Fx.Blossom, per: 5, swirl: 1.2, ...this.o.shape }, this.w.rnd() * 6); this.w.shotFrom(this.pos, true); } else { const c = this.at, n = 3 + Math.min(2, this.w.stage), a = this.w.rnd() * Math.PI; this.w.bullets.fan(this.pos, c[0] + this.w.crane.vx * 0.12, c[1] + this.w.crane.vy * 0.12, n, 0.95, a, { ink: this.ink, kind: Fx.Rice, r: 0.25, fly: 2.2, ...this.o.shape }); this.w.shotFrom(this.pos); } }
  }
  draw(P: Puppets, t: number) { Cr.crow(P, this.x, this.y, this.z, this.s, t + this.seed, this.paint, Math.max(-0.7, Math.min(0.7, this.bank)), this.dying ? 0.8 : 0); }
}

/** 扑灯蛾 — in love with your lamp */
export class Moth extends Foe {
  private diving = 0; private goal: [number, number] = [0, 0];
  constructor(w: World, private home: [number, number], delay: number, tone = 1) { super(w, tone); this.hp = 1.6; this.s = 1.3; this.score = 120; this.place(home[0] * 1.5, home[1] + 2, -90); this.co.start(this.life(delay)); }
  private *life(delay: number): Co {
    yield* this.glide({ sx: this.home[0], sy: this.home[1], z: -27 }, 1.7, ease.out); yield delay;
    this.diving = 1e-3; this.contact = 0.55; const from = [this.sx, this.sy, this.z]; const T = 2.0 / this.w.bullets.pace; let k = 0; this.goal = [...this.at];
    while (k < 1.35) { k += this.dt / T; this.diving = k; const c = this.w.crane; if (k < 0.7) { const q = 1 - Math.exp(-this.dt * 3.2); this.goal[0] += (c.x - this.goal[0]) * q; this.goal[1] += (c.y - this.goal[1]) * q; } const e = k < 1 ? k * k * (1.6 - 0.6 * k) : 1 + (k - 1) * 1.4; const loop = S(Math.min(1, k) * Math.PI) * 1.5; this.sx = mix(from[0], this.goal[0], Math.min(1, e * 1.05)) + S(k * 7 + this.seed) * loop * 0.5; this.sy = mix(from[1], this.goal[1], Math.min(1, e * 1.05)) + C(k * 6 + this.seed) * loop * 0.35; this.z = from[2] * (1 - e); yield; }
    this.gone = true;
  }
  override move() { if (!this.diving) { this.sx = this.sx + S(this.t * 2.3 + this.seed) * this.dt * 0.9; this.sy += C(this.t * 3.1 + this.seed) * this.dt * 0.8; } }
  override marks() { return this.diving > 0.15 && this.diving < 1 ? [{ x: this.goal[0], y: this.goal[1], r: 0.62, k: this.diving }] : []; }
  draw(P: Puppets, t: number) { Cr.moth(P, this.x, this.y, this.z, this.s, t + this.seed, this.paint, S(t * 2 + this.seed) * 0.25); }
}

/** 灯笼鬼 — shoot it next to its friends */
export class LanternGhost extends Foe {
  private fuse = 0;
  constructor(w: World, private home: [number, number, number], private wait = 7, tone = 2) { super(w, tone); this.hp = 3; this.s = 1.55; this.score = 150; this.place(home[0] * 1.15, home[1] + 7, home[2] - 14); this.co.start(this.life()); }
  private *life(): Co { yield* this.glide({ sx: this.home[0], sy: this.home[1], z: this.home[2] }, 2.2, ease.out); yield this.wait; while (this.fuse < 1) { this.fuse += this.dt / 1.1; yield; } this.w.bullets.flower(this.pos, ...this.at, 2.9, 6, { ink: this.ink, per: 4, kind: Fx.Blossom, swirl: 0.8 }); this.w.shotFrom(this.pos, true); this.w.tell({ type: 'boom', at: this.pos, r: 1.2 }); this.gone = true; }
  override move(dt: number) { this.sx += S(this.t * 0.7 + this.seed) * dt * 0.22; }
  override died() { this.w.boom(this.pos, 2.5, 4, this); }
  draw(P: Puppets, t: number) { Cr.lanternGhost(P, this.x, this.y, this.z, this.s, t, this.paint, this.fuse); }
}

/** 伞妖 — open it is a shield, closed it has an eye */
export class Umbrella extends Foe {
  private open = 1; private spin = 0; private turn = 1;
  constructor(w: World, private home: [number, number, number], tone = 0, private stay = 3) { super(w, tone); this.hp = 7; this.s = 1.75; this.value = 1.6; this.score = 300; this.place(home[0] * 1.4, home[1] + 6, home[2] - 45); this.turn = w.rnd() < 0.5 ? -1 : 1; this.co.start(this.life()); }
  private *life(): Co {
    yield* this.glide({ sx: this.home[0], sy: this.home[1], z: this.home[2] }, 2, ease.out);
    for (let n = 0; n < this.stay; n++) {
      const c = this.at; for (let i = 0; i < 9; i++) { for (let a = 0; a < 3; a++) { const an = this.turn * (i * 0.42) + a * TAU / 3; this.w.bullets.add(this.pos, c[0], c[1], C(an) * (0.9 + i * 0.24), S(an) * (0.9 + i * 0.24), { ink: this.ink, kind: Fx.Rice, r: 0.25, fly: 2.4 }); } if (i % 3 === 0) this.w.shotFrom(this.pos); yield 0.09; }
      yield 0.7; let k = 0; while (k < 1) { k = Math.min(1, k + this.dt / 0.28); this.open = 1 - ease.io(k); yield; } yield 1.9; k = 0; while (k < 1) { k = Math.min(1, k + this.dt / 0.22); this.open = ease.back(k); yield; } yield 0.35;
    }
    yield* this.glide({ sy: this.sy + 9, z: -60 }, 1.6, ease.in); this.gone = true;
  }
  override move(dt: number) { this.spin += dt * this.turn * (1.2 + 3 * this.open); this.shield = this.open > 0.5; }
  override guard(_t: Target, beads: number) { return this.open > 0.5 && beads < 3 ? 0 : 1; }
  override targets(out: Target[]) { const shut = this.open < 0.5; out.push({ foe: this, x: this.x, y: this.y + (shut ? 0.28 * this.s : 0), z: this.z, r: this.s * (shut ? 0.75 : 1.25), mult: shut ? 1.8 : 1, part: 0 }); }
  draw(P: Puppets, t: number) { Cr.umbrella(P, this.x, this.y, this.z, this.s, t, this.paint, Math.max(0, Math.min(1.12, this.open)), this.spin); }
}

/** 锦鲤 — swims past, blowing bubbles */
export class Carp extends Foe {
  private pitch = 0; private next = 0.9;
  constructor(w: World, private dir: number, private y0: number, z: number, private T = 7, tone = 0, private leap = 0) { super(w, tone); this.hp = 3; this.s = 1.7; this.score = 160; this.place(-dir * 11, y0, z); }
  override move(dt: number) {
    const k = this.t / this.T; if (k > 1) { this.gone = true; return; } const oy = this.sy; this.sx = this.dir * (-10.5 + 21 * k); this.sy = this.y0 + S(k * 9 + this.seed) * 0.7 + (this.leap ? S(k * Math.PI) * this.leap : 0); this.pitch += (Math.atan2((this.sy - oy) / Math.max(dt, 1e-3), 21 / this.T) * 0.8 - this.pitch) * Math.min(1, dt * 6);
    this.next -= dt; if (this.next < 0 && Math.abs(this.sx) < 8) { this.next = 1.05; const c = this.at; this.w.bullets.ring(this.pos, c[0], c[1], 1.15, 5, { ink: INKS.sky, kind: Fx.Bubble, r: 0.34, fly: 2.7, seek: 0.25, swirl: 1.4 }, this.w.rnd() * 6); this.w.shotFrom(this.pos); }
  }
  override targets(out: Target[]) { out.push({ foe: this, x: this.x, y: this.y, z: this.z, r: this.s * 1.05, mult: 1, part: 0 }); }
  draw(P: Puppets, t: number) { Cr.carp(P, this.x, this.y, this.z, this.s, t + this.seed, this.paint, this.dir, this.pitch); }
}

/** 水母 — every heartbeat sends out a ring */
export class Jelly extends Foe {
  private beat = 0; private n = 0;
  constructor(w: World, private home: [number, number, number], private beats = 5, tone = 2) { super(w, tone); this.hp = 5; this.s = 1.7; this.value = 1.4; this.score = 220; this.place(home[0], -8, home[2] - 6); this.co.start(this.life()); }
  private *life(): Co {
    yield* this.glide({ sy: this.home[1], z: this.home[2] }, 2.6, ease.out);
    for (; this.n < this.beats; this.n++) { this.beat = 1; const c = this.at; this.w.bullets.ring(this.pos, c[0], c[1], this.n % 2 ? 1.5 : 2.5, this.n % 2 ? 9 : 14, { ink: this.ink, kind: Fx.Rice, r: 0.24, fly: 2.5, spin: 0 }, this.w.rnd()); if (this.n % 2 === 0) this.w.bullets.add(this.pos, c[0], c[1], 0, 0, { ink: INKS.moon, kind: Fx.Bubble, r: 0.4, fly: 2.5 }); this.w.shotFrom(this.pos); yield 1.75; }
    yield* this.glide({ sy: 8 }, 2.4, ease.in); this.gone = true;
  }
  override move(dt: number) { this.beat = Math.max(0, this.beat - dt * 1.7); this.sy += this.beat * dt * 0.5 - dt * 0.12; }
  draw(P: Puppets, t: number) { Cr.jelly(P, this.x, this.y, this.z, this.s, t + this.seed, this.paint, S(this.beat * Math.PI) * 1, S(t * 0.8 + this.seed) * 0.12); }
}

export interface Bit { x: number; y: number; z: number; s: number; hp: number; dying: number; flash: number; rot: number; paint: Paint; r: number; mult: number; seed: number; }
/** a creature made of parts that break one by one */
export abstract class Troupe extends Foe {
  bits: Bit[] = []; bitScore = 80;
  protected bit(hp: number, s: number, r: number, mult = 1): Bit { const b = { x: 0, y: 0, z: -90, s, hp: hp * this.w.difficulty.hp, dying: 0, flash: 0, rot: 0, paint: { ...this.paint, seed: this.w.rnd() * 9 }, r, mult, seed: this.w.rnd() * 9 }; this.bits.push(b); return b; }
  get left() { return this.bits.reduce((n, b) => n + (b.dying ? 0 : 1), 0); }
  override targets(out: Target[]) { this.bits.forEach((b, i) => { if (!b.dying) out.push({ foe: this, x: b.x, y: b.y, z: b.z, r: b.r, mult: b.mult, part: i }); }); }
  override damage(d: number, t: Target) { const b = this.bits[t.part]; if (!b || b.dying) return false; b.hp -= d; b.flash = 1; this.flash = 0; if (b.hp <= 0) { b.dying = 1e-3; this.w.score += this.bitScore * this.w.multiplier; this.w.chain++; this.w.chainT = 3.2; this.w.stats.kills++; this.w.feed(0.03); if (this.left > 0) this.w.tell({ type: 'kill', at: [b.x, b.y, b.z], foe: this, size: b.s }); this.broke(t.part); } return this.left === 0; }
  protected broke(_i: number) {}
  override tick(dt: number) { super.tick(dt); for (const b of this.bits) { b.flash = Math.max(0, b.flash - dt * 9); b.paint.flash = Math.max(b.flash, this.flash) * (this.boss ? 0.3 : 0.7); if (b.dying) b.dying += dt / 0.7; b.paint.burn = Math.min(1, Math.max(b.dying, this.dying)); } }
}

/** 拉手纸人 — a chain of paper dolls; shoot a hole into it and fly through */
export class Dolls extends Troupe {
  private swing: number[]; private wide: number;
  constructor(w: World, n: number, private y0: number, private T = 7.5, tone = 0, private x0 = 0) { super(w, tone); this.s = 1.5; this.score = 250; this.z = -78; this.swing = Array(n).fill(0); this.wide = 1.72; for (let i = 0; i < n; i++) this.bit(2.2, 1.5, 1.35); this.contact = 0.01; this.lay(); }
  private lay() { const n = this.bits.length, k = this.k; for (let i = 0; i < n; i++) { const b = this.bits[i], u = i - (n - 1) / 2, sag = -Math.cos(u / n * Math.PI) * 0.35 + 0.35; b.x = (this.x0 + u * this.wide + this.swing[i]) * k; b.y = (this.y0 + S(this.t * 2.2 + i * 0.55) * 0.16 - sag) * k; b.z = this.z; b.s = this.s * k * 0.55 + 0.35; b.r = b.s * 0.85; b.rot = S(this.t * 2.2 + i * 0.55 + 1) * 0.09 + this.swing[i] * 0.12; } }
  override move(dt: number) {
    const v = this.z < -26 ? 62 / (this.T * 0.42) * 0.42 : 26 / (this.T * 0.55); this.z += v * dt; if (this.z > 6) this.gone = true;
    // a broken chain falls open like a curtain
    const n = this.bits.length; for (let i = 0; i < n; i++) { let push = 0; for (let j = 0; j < n; j++) if (this.bits[j].dying) push += Math.sign(i - j) * 0.42 / Math.max(1, Math.abs(i - j)); this.swing[i] += (push - this.swing[i]) * Math.min(1, dt * 2.4); } this.lay();
  }
  override marks() { return this.z > -16 ? this.bits.filter((b) => !b.dying).map((b) => ({ x: b.x / this.k, y: b.y / this.k, r: 0.8, k: 1 + this.z / 16 })) : []; }
  override tick(dt: number) { super.tick(dt); const c = this.w.crane; if (!this.dying && Math.abs(this.z) < 0.6) for (const b of this.bits) if (!b.dying && Math.abs(b.x - c.x) < 0.62 && Math.abs(b.y - c.y) < 1.0) { this.w.hurt([b.x, b.y, 0]); break; } }
  draw(P: Puppets) { for (const b of this.bits) if (b.dying < 1) Cr.doll(P, b.x, b.y, b.z, b.s, b.rot, b.paint); }
}

/** 走马灯 — riders circling a lantern, in front of it and behind it */
export class Carousel extends Troupe {
  private a = 0; private R = 0; private next = 2.4; private who = 0;
  constructor(w: World, private n: number, private home: [number, number, number], tone = 1, private dir = 1, private life = 15) { super(w, tone); this.score = 400; for (let i = 0; i < n; i++) this.bit(2.6, 1.45, 1.35); this.place(home[0], home[1] + 5, home[2] - 40); this.co.start(this.go()); }
  private *go(): Co { yield* this.glide({ sx: this.home[0], sy: this.home[1], z: this.home[2] }, 2, ease.out); yield this.life; yield* this.glide({ sy: this.sy + 8, z: -60 }, 1.8, ease.in); this.gone = true; }
  override move(dt: number) {
    this.a += dt * 0.85 * this.dir; this.R += (6.4 - this.R) * Math.min(1, dt * 1.5); const n = this.bits.length;
    this.bits.forEach((b, i) => { const an = this.a + i / n * TAU; b.x = this.x + C(an) * this.R; b.z = this.z + S(an) * this.R * 0.95; b.y = this.y + S(an * 2 + i) * 0.35; b.rot = an; });
    this.next -= dt; if (this.next < 0) { this.next = 0.62; for (let q = 0; q < n; q++) { const b = this.bits[(this.who = (this.who + 1) % n)]; if (b.dying || b.z < this.z) continue; const c = this.at; for (const u of [-1, 0, 1]) this.w.bullets.add([b.x, b.y, b.z], c[0], c[1], u * 0.95 * -S(b.rot + 0.6), u * 0.8, { ink: this.ink, kind: Fx.Blade, r: 0.3, fly: 1.9 }); this.w.shotFrom([b.x, b.y, b.z]); break; } }
  }
  draw(P: Puppets, t: number) { if (!this.dying) { const p = { ...this.paint, r: this.paint.r * 0.5, g: this.paint.g * 0.5, b: this.paint.b * 0.5, glow: 2.2 }; P.group(this.z); P.piece('canopy', frameAt(this.x, this.y + 2.5, 0, 2.0, 0.55), p); P.piece('ghostShell', frameAt(this.x, this.y + 0.3, 0, 1.25, 1.9), p); } for (const b of this.bits) if (b.dying < 1) Cr.rider(P, b.x, b.y, b.z, b.s, t + b.seed, b.paint, -S(b.rot) * this.dir > 0 ? 1 : -1); }
}
import { Frame } from '../render/sprites';
export const frameAt = Frame.at;

/** 鞭炮 — hangs from the top of the box; the beast hates it */
export class Crackers extends Foe {
  lit = 0; private n = 9;
  constructor(w: World, sx: number, private len = 3.4) { super(w, 1); this.hp = 1; this.value = 0; this.score = 50; this.s = 1; this.place(sx, 9, -17); this.co.start((function* (f: Crackers): Co { yield* f.glide({ sy: 4.4 }, 1.1, ease.back); })(this)); this.paint = Cr.paint(0xe02818, 0xffd070, 2, this.seed); }
  override targets(out: Target[]) { if (!this.lit) out.push({ foe: this, x: this.x, y: this.y - this.len * 0.5 * this.k, z: this.z, r: 1.9, mult: 1, part: 0 }); }
  override damage() { if (!this.lit) { this.lit = 1e-3; this.co.start(this.burst()); } return false; }
  onBang: () => void = () => {};
  private *burst(): Co { this.onBang(); while (this.n > 0) { this.n--; const y = (this.sy - this.len * this.n / 9) * this.k; this.w.tell({ type: 'crackle', at: [this.x + (this.w.rnd() - 0.5) * 1.2, y, this.z] }); yield 0.13; } this.gone = true; }
  draw(P: Puppets, t: number) { P.group(this.z); const k = this.k; for (let i = 0; i < this.n; i++) for (const d of [-1, 1]) { const y = (this.sy - this.len * i / 9) * k, w = S(t * 2 + i * 0.4 + this.seed) * 0.12 * k * i / 9; P.piece('cracker', frameAt(this.x + d * 0.20 * k + w, y, d * 0.62 + S(t * 9 + i) * (this.lit ? 0.4 : 0), 0.52 * k), this.paint); } }
}

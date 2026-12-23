/** Four guardians of the night, and the night itself. */
import { Fx } from '../render/fx';
import type { Puppets } from '../render/sprites';
import * as Cr from '../render/creatures';
import { INKS } from './bullets';
import { Crackers, Foe, Troupe, ease, mix, type Mark } from './foes';
import { CAM, type Co, type P3, type Target, type World } from './world';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2;
const toward = (a: number, b: number, dt: number, tau: number) => a + (b - a) * (1 - Math.exp(-dt / tau));

export abstract class Boss extends Troupe {
  abstract title: string; abstract sub: string; phase = 1; limit = 85; entered = false;
  constructor(w: World, tone = 0) { super(w, tone); this.boss = true; this.value = 6; this.score = 5000; this.burnTime = 2.4; }
  protected enter() { this.entered = true; this.w.boss = this; this.w.tell({ type: 'boss', name: this.title, sub: this.sub, foe: this }); }
  override damage(d: number, t: Target) { if (!this.entered) return false; if (t.part < 90) return this.piece(d, t); this.hp -= d; this.flash = Math.max(this.flash, 0.5); if (this.phase === 1 && this.hp < this.max * 0.5) { this.phase = 2; this.w.tell({ type: 'phase', foe: this }); this.angry(); } return this.hp <= 0; }
  protected piece(_d: number, _t: Target) { return false; }
  protected angry() {}
  override died() { this.w.tell({ type: 'bossdown', foe: this }); for (let i = this.w.bullets.list.length - 1; i >= 0; i--) { const b = this.w.bullets.list[i]; this.w.tell({ type: 'pop', at: [b.x, b.y, b.z], ink: b.ink, r: b.r }); } this.w.bullets.clear(); for (const f of this.w.foes) if (f !== this && !f.dying) this.w.kill(f); this.w.boss = null; this.w.freeze = 0.5; }
  /** nobody should be stuck: after a while the night tires as well */
  override tick(dt: number) { super.tick(dt); if (this.entered && !this.dying && this.t > this.limit) { this.hp -= dt * this.max / 30; if (this.hp <= 0) this.w.kill(this); } }
  get life() { return Math.max(0, this.hp / this.max); }
}

/* ---------------------------------------------------------------- 百足鸢 */
export class Kite extends Boss {
  title = '百足鸢'; sub = '一节一盏灯，断一节，暗一节'; private trail: P3[] = []; private mode: 'free' | 'weave' | 'coil' = 'free'; private a = 0; private rot = 0; private lag: number[] = [];
  constructor(w: World) { super(w, 0); this.hp = 250; this.s = 2.2; this.place(-7, 8, -110); for (let i = 0; i < 13; i++) { this.bit(7, 1.45, 1.35); this.lag.push(i + 1); } this.bitScore = 200; this.trail = Array.from({ length: 90 }, (_, i) => [this.x - i * 0.3, this.y + i * 0.4, this.z - i * 0.8] as P3); this.co.start(this.go()); }
  private *go(): Co {
    yield* this.glide({ sx: 0, sy: 2.1, z: -27 }, 3.2, ease.out); this.enter(); this.mode = 'weave'; yield 1;
    for (;;) {
      this.mode = 'weave'; for (let i = 0; i < 9; i++) { yield 0.60; const up = this.bits.filter((b) => !b.dying && b.z < -10 && Math.abs(b.x) < 26); const b = up.length ? up[Math.floor(this.w.rnd() * up.length)] : null, from: P3 = b ? [b.x, b.y, b.z] : this.pos, c = this.at; this.w.bullets.ring(from, c[0] + this.w.range(-1.2, 1.2), c[1] + this.w.range(-0.8, 0.8), 0.95, 5, { ink: INKS.gold, kind: Fx.Blossom, r: 0.26, swirl: 2.2, fly: 2.4 }, this.w.rnd() * 6); this.w.shotFrom(from); }
      this.mode = 'coil'; yield 1.3;
      for (let i = 0; i < (this.phase > 1 ? 5 : 4); i++) { const c = this.at; this.w.bullets.flower(this.pos, c[0], c[1], 3.3, 5, { ink: this.ink, per: 7, inner: 0.40, swirl: i % 2 ? 1.5 : -1.5, fly: 2.7 }, i * 0.63); if (this.phase > 1) this.w.bullets.ring(this.pos, c[0], c[1], 0.62, 4, { ink: INKS.coral, kind: Fx.Rice, r: 0.22, swirl: -2, fly: 2.7 }, i); this.w.shotFrom(this.pos, true); yield 1.15; }
      yield 0.5; yield* this.rush();
    }
  }
  /** the whole kite flies past the player */
  private *rush(): Co {
    this.mode = 'free'; const side = this.sx > 0 ? 1 : -1; yield* this.glide({ sx: side * 5, sy: 3, z: -62 }, 1.3); this.w.tell({ type: 'roar', power: 0.6 });
    const a: P3 = [this.sx, this.sy, this.z]; let k = 0; const c = this.w.crane, goal = [c.x, c.y]; this.contact = 1.05;
    while (k < 1.25) { k += this.dt / (2.5 / this.w.difficulty.pace); if (k < 0.55) { goal[0] = toward(goal[0], c.x, this.dt, 0.25); goal[1] = toward(goal[1], c.y, this.dt, 0.25); } this.rushing = Math.min(1, k); this.goal = [goal[0], goal[1]]; const e = Math.min(1.3, k); this.sx = mix(a[0], goal[0], Math.min(1, ease.io(Math.min(1, e)))); this.sy = mix(a[1], goal[1], Math.min(1, ease.io(Math.min(1, e)))) + S(Math.min(1, e) * Math.PI) * 1.4; this.z = mix(a[2], 0, e * e * 0.55 + e * 0.45); if (this.z > 7) break; yield; }
    this.contact = 0; this.rushing = 0; this.z = 7.5; const n = this.lag.length; for (let i = 0; i < 26 + n; i++) { this.sx += this.dt * 9 * side; yield 0.04; }
    this.place(-side * 6, 7.5, -100); this.trail = Array.from({ length: 90 }, (_, i) => [this.x - side * i * 0.4, this.y + i * 0.3, this.z - i * 0.8] as P3); yield* this.glide({ sx: 0, sy: 2.2, z: -28 }, 2.2, ease.out);
  }
  private rushing = 0; private goal: [number, number] = [0, 0];
  override marks(): Mark[] { return this.rushing > 0.12 && this.z < 0 ? [{ x: this.goal[0], y: this.goal[1], r: 1.35, k: this.rushing }] : []; }
  override move(dt: number) {
    this.a += dt; const a = this.a, d = 0.55; if (this.mode === 'weave') { this.sx = toward(this.sx, 5.0 * S(a * 0.95), dt, d); this.sy = toward(this.sy, 1.3 + 2.0 * S(a * 1.9 + 0.6), dt, d); this.z = toward(this.z, -28 + 10 * S(a * 0.7), dt, d); }
    else if (this.mode === 'coil') { this.sx = toward(this.sx, 1.5 * C(a * 2.6), dt, 0.3); this.sy = toward(this.sy, 1.7 + 1.35 * S(a * 2.6), dt, 0.3); this.z = toward(this.z, -27, dt, 0.4); }
    const h = this.pos, q = this.trail[0], far = Math.hypot(h[0] - q[0], h[1] - q[1], h[2] - q[2]); if (far > 0.25) { this.trail.unshift(h); if (this.trail.length > 420) this.trail.length = 420; }
    this.rot += (Math.max(-0.5, Math.min(0.5, -(h[0] - this.trail[Math.min(6, this.trail.length - 1)][0]) * 0.14)) - this.rot) * Math.min(1, dt * 5);
    // the discs hang on the line behind the head; when one is shot the rest close up
    let n = 0; this.bits.forEach((b, i) => { if (!b.dying) n++; this.lag[i] = toward(this.lag[i], b.dying ? this.lag[i] : n, dt, 0.5); });
    let i = 0, run = 0, p = h; const order = this.bits.map((_, j) => j).sort((x, y) => this.lag[x] - this.lag[y]);
    for (const j of order) { const want = this.lag[j] * 2.05 + 0.6; while (i < this.trail.length) { const r = this.trail[i], l = Math.hypot(r[0] - p[0], r[1] - p[1], r[2] - p[2]); if (run + l >= want) break; run += l; p = r; i++; } const b = this.bits[j], r = this.trail[Math.min(i, this.trail.length - 1)], l = Math.hypot(r[0] - p[0], r[1] - p[1], r[2] - p[2]) || 1, k = Math.max(0, Math.min(1, (want - run) / l)); b.x = mix(p[0], r[0], k); b.y = mix(p[1], r[1], k) + S(this.a * 3 - j * 0.5) * 0.12; b.z = mix(p[2], r[2], k); b.rot = Math.atan2(p[1] - r[1], Math.abs(p[0] - r[0]) + 0.6) * 0.35 * Math.sign(p[0] - r[0] || 1) + S(this.a * 2.2 - j * 0.6) * 0.10; }
    if (this.contact) { const c = this.w.crane; for (const b of this.bits) if (!b.dying && Math.abs(b.z) < 0.5 && Math.hypot(b.x - c.x, b.y - c.y) < 0.95) this.w.hurt([b.x, b.y, 0]); }
  }
  override targets(out: Target[]) { out.push({ foe: this, x: this.x, y: this.y + 0.1, z: this.z, r: this.s * 0.95, mult: 1.5, part: 99 }); this.bits.forEach((b, i) => { if (!b.dying) out.push({ foe: this, x: b.x, y: b.y, z: b.z, r: 1.35, mult: 1, part: i }); }); }
  protected override piece(d: number, t: Target) { const b = this.bits[t.part]; if (!b || b.dying) return false; b.hp -= d; b.flash = 1; this.hp -= d * 0.35; if (b.hp <= 0) { b.dying = 1e-3; this.w.score += 200 * this.w.multiplier; this.w.chain++; this.w.chainT = 3.2; this.w.feed(0.04); this.w.tell({ type: 'kill', at: [b.x, b.y, b.z], foe: this, size: b.s }); this.hp -= 5; if (this.hp <= 1) this.hp = 1; } return false; }
  draw(P: Puppets, t: number) { const fade = (z: number) => Math.max(0, Math.min(1, 1 - (z - 1.5) / 4.5)); for (const b of this.bits) if (b.dying < 1 && b.z < 6.5) Cr.kiteDisc(P, b.x, b.y, b.z, b.s, b.rot, { ...b.paint, alpha: fade(b.z) }); if (this.z < 6.5) Cr.kiteHead(P, this.x, this.y, this.z, this.s, t, { ...this.paint, alpha: fade(this.z) }, this.rot); }
}

/* -------------------------------------------------------------------- 鲲 */
export class Kun extends Boss {
  title = '鲲'; sub = '其广数千里，未有知其修者'; private dir = 1; private open = 0; private jaw = 0; private spread = 0; private slap = 0; private pitch = 0; private lx = 0; private ly = 0;
  constructor(w: World) { super(w, 1); this.hp = 340; this.s = 3.1; this.paint = Cr.paint(0x1d4f8c, 0xffe0a0, 1.8, this.seed); this.place(-17, 0.5, -46); this.lx = -17; this.ly = 0.5; this.co.start(this.go()); }
  private *go(): Co {
    this.dir = 1; yield* this.glide({ sx: 17, sy: 0.9 }, 6.0, ease.lin); this.enter(); yield 0.5;
    for (;;) {
      yield* this.cruise(-1); yield 0.4; yield* this.tide(); yield* this.breach(); if (this.phase > 1) yield* this.storm(); yield* this.cruise(1); yield* this.tide(); yield* this.breach(); if (this.phase > 1) yield* this.storm();
    }
  }
  private *cruise(d: number): Co {
    this.dir = d; this.place(-d * 13, 1.5, -34); this.lx = this.sx; this.ly = this.sy; let k = 0, next = 0.16, n = 0; const y0 = this.w.range(0.4, 1.8);
    while (k < 1) { k += this.dt / 7.5; this.sx = d * mix(-12, 14, k); this.sy = y0 + S(k * 7) * 0.8; if (k > next && k < 0.86) { next += 0.135; this.open = 1; yield 0.22; const m = this.mouth, c = this.at; n++; this.w.bullets.ring(m, c[0], c[1], n % 2 ? 1.4 : 2.7, n % 2 ? 8 : 15, { ink: INKS.sky, kind: Fx.Bubble, r: 0.36, swirl: d * 1.1, fly: 2.6 }, n * 0.4); if (n % 2 === 0) this.w.bullets.add(m, c[0], c[1], 0, 0, { ink: INKS.coral, kind: Fx.Ink, r: 0.42, soft: false, fly: 2.6 }); this.w.shotFrom(m, true); k += 0.22 / 7.5; } if (this.jaw > 0.9) this.open = 0; yield; }
  }
  /** three walls of water, each with a door */
  private *tide(): Co {
    this.dir = this.w.rnd() < 0.5 ? 1 : -1; this.place(-this.dir * 3.0, 11, -48); this.lx = this.sx; this.ly = this.sy; yield* this.glide({ sy: 1.9, z: -40 }, 1.3, ease.out); let gap = this.w.crane.x * 0.5;
    for (let i = 0; i < 3; i++) { this.slap = 1; yield 0.24; this.slap = -0.7; this.w.tell({ type: 'roar', power: 0.35 }); gap = Math.max(-5.5, Math.min(5.5, gap + (this.w.rnd() < 0.5 ? -1 : 1) * this.w.range(2.0, 3.4))); this.w.bullets.wall([this.x - this.dir * 6, this.y - 4, this.z], -3.9 + (i % 2) * 0.4, 5, gap, 3.0, 0.80, { ink: INKS.jade, kind: Fx.Rice, r: 0.25, fly: 3.1 }); this.w.shotFrom(this.pos, true); yield 1.5; this.slap = 0; }
    yield 0.4; yield* this.glide({ sy: 11 }, 1.1, ease.in);
  }
  /** leaps over the water and rains */
  private *breach(): Co {
    const d = this.w.rnd() < 0.5 ? 1 : -1; this.dir = d; yield 0.5; this.w.tell({ type: 'warn', text: 'below' }); yield 0.6; let k = 0, n = 0; this.place(-d * 8, -9, -27); this.lx = this.sx; this.ly = this.sy; this.open = 0.8;
    while (k < 1) { k += this.dt / 3.3; this.sx = d * mix(-8, 9, k); this.sy = -9 + 12.6 * S(k * Math.PI); if (k > 0.22 && k < 0.8 && n < 9 && k > 0.22 + n * 0.062) { n++; const c = this.at, b: P3 = [this.x - d * 6, this.y - 2, this.z]; this.w.bullets.fan(b, c[0] + (n - 5) * 0.75, c[1], 5, 0.85, Math.PI / 2, { ink: INKS.sky, kind: Fx.Rice, r: 0.25, fly: 2.3 }); if (n % 2) this.w.shotFrom(b); } yield; }
    this.open = 0; yield 0.3;
  }
  /** wings out: the fish has become the bird */
  private *storm(): Co {
    this.dir = -this.dir; this.place(this.dir * -15, 3, -44); this.lx = this.sx; this.ly = this.sy; yield* this.glide({ sx: -this.dir * 1.0, sy: 1.2, z: -36 }, 1.6, ease.out);
    for (let i = 0; i < 4; i++) { const c = this.at; this.w.bullets.windmill(this.pos, c[0], c[1], 5, 8, 0.85, 4.6, (i % 2 ? 1 : -1) * 1.25, { ink: i % 2 ? INKS.gold : INKS.sky, kind: Fx.Blade, r: 0.29, swirl: (i % 2 ? 1 : -1) * 0.9, fly: 2.7 }, i * 0.5); this.w.shotFrom(this.pos, true); yield 1.25; }
    yield* this.glide({ sx: this.dir * 17 }, 1.7, ease.in);
  }
  protected override angry() { this.w.tell({ type: 'warn', text: 'peng' }); }
  private get mouth(): P3 { const [x, y] = Cr.kunPoint(this.x, this.y, this.s, this.dir, this.pitch, 2.6, -0.6); return [x, y, this.z + 0.5]; }
  override move(dt: number) { this.jaw = toward(this.jaw, this.open, dt, 0.09); this.spread = toward(this.spread, this.phase > 1 ? 1 : 0, dt, 0.8); const vx = (this.sx - this.lx) / Math.max(dt, 1e-3), vy = (this.sy - this.ly) / Math.max(dt, 1e-3); this.lx = this.sx; this.ly = this.sy; const want = Math.abs(vx) + Math.abs(vy) > 0.4 ? Math.max(-0.9, Math.min(0.9, Math.atan2(vy, Math.abs(vx) + 1.2))) : 0; this.pitch = toward(this.pitch, want * 0.8, dt, 0.25); }
  override targets(out: Target[]) {
    const at = (u: number, v: number, r: number, mult: number) => { const [x, y] = Cr.kunPoint(this.x, this.y, this.s, this.dir, this.pitch, u, v); out.push({ foe: this, x, y, z: this.z, r: r * this.s, mult, part: 99 }); };
    at(2.55, 0.72, 0.55, 1.6); if (this.jaw > 0.4) at(2.2, -0.75, 0.75, 2.1); at(-1.6, 0.2, 1.7, 0.75); at(-4.6, 0.1, 1.2, 0.6);
  }
  draw(P: Puppets, t: number) { Cr.kun(P, this.x, this.y, this.z, this.s, t, this.paint, this.dir, { open: this.jaw, spread: this.spread, pitch: this.pitch, slap: this.slap }); }
}

/* ------------------------------------------------------------------ 年兽 */
export class Nian extends Boss {
  title = '年兽'; sub = '怕红，怕火，怕响'; private open = 0; private jaw = 0; private blink = 1; private lid = 1; private look: [number, number] = [0, 0]; private tilt = 0; dizzy = 0; private crackers = 6;
  constructor(w: World) { super(w, 0); this.hp = 380; this.s = 2.9; this.paint = Cr.paint(0x1a8f86, 0xffd070, 1.9, this.seed); this.place(0, 9, -60); this.co.start(this.go()); }
  private *go(): Co {
    yield* this.glide({ sy: 0.9, z: -25 }, 1.4, ease.out); this.w.tell({ type: 'roar', power: 0.7 }); this.blink = 0; this.open = 1; yield 0.7; this.open = 0; this.enter(); yield 0.6;
    for (let n = 0; ; n++) { yield* this.hop(); yield* (n % 3 === 0 ? this.eyes() : n % 3 === 1 ? this.roar() : this.butt()); if (this.phase > 1 && n % 2) yield* this.roar(); }
  }
  private *hop(): Co { for (let i = 0; i < 2; i++) { const a = [this.sx, this.sy], b = [this.w.range(-3.6, 3.6), this.w.range(0.2, 1.7)]; let k = 0; while (k < 1) { k = Math.min(1, k + this.dt / 0.62); this.sx = mix(a[0], b[0], ease.io(k)); this.sy = mix(a[1], b[1], k) + S(k * Math.PI) * 1.2; this.tilt = S(k * TAU) * 0.18; yield; } this.w.tell({ type: 'roar', power: 0.15 }); yield 0.18; } }
  /** two pinwheels out of its eyes */
  private *eyes(): Co { this.blink = 1; yield 0.4; this.blink = 0; yield 0.3; for (let i = 0; i < 5; i++) { const c = this.at; for (const d of [-1, 1]) { const from: P3 = [this.x + d * 0.98 * this.s, this.y + 0.7 * this.s, this.z + 0.4]; this.w.bullets.windmill(from, c[0] + d * 1.55, c[1], 3, 5, 0.5, 2.1, d * 1.3, { ink: d > 0 ? this.ink : INKS.gold, kind: Fx.Blossom, r: 0.26, swirl: d * 1.6, fly: 2.4 }, i * 0.7); } this.w.shotFrom(this.pos, true); yield 0.95; } yield 0.4; }
  /** dark ink flowers: these cannot be shot away with a flick */
  private *roar(): Co { this.open = 1; this.w.tell({ type: 'roar', power: 0.8 }); yield 0.55; const m: P3 = [this.x, this.y - 1.4 * this.s, this.z + 0.4]; for (let i = 0; i < 3; i++) { const c = this.at; this.w.bullets.flower(m, c[0], c[1], 3.1 + i * 0.3, 6, { ink: INKS.blood, kind: Fx.Ink, soft: false, r: 0.31, per: 5, inner: 0.36, swirl: 0.7, fly: 2.8 }, i * 0.52); this.w.bullets.ring(m, c[0], c[1], 5.0, 16, { ink: this.ink, kind: Fx.Rice, r: 0.24, fly: 2.8 }, i); this.w.shotFrom(m, true); yield 1.15; } this.open = 0; yield 0.5; }
  private near = 0;
  private *butt(): Co { const a: P3 = [this.sx, this.sy, this.z]; yield* this.glide({ z: -34, sy: this.sy + 0.8 }, 0.6, ease.out); const g = this.at; let k = 0; while (k < 1) { k = Math.min(1, k + this.dt / 1.5); this.near = k; if (k < 0.5) { g[0] = toward(g[0], this.w.crane.x, this.dt, 0.2); g[1] = toward(g[1], this.w.crane.y, this.dt, 0.2); } this.spot = [g[0], g[1]]; const e = k * k; this.sx = mix(a[0], g[0], ease.io(k)); this.sy = mix(a[1] + 0.8, g[1] + 0.6, ease.io(k)); this.z = mix(-34, -0.3, e); yield; } this.near = 0; this.w.tell({ type: 'roar', power: 0.5 }); const c = this.w.crane; if (Math.hypot(c.x - this.sx, (c.y - this.sy + 0.6) * 1.1) < 2.5) this.w.hurt([c.x, c.y, 0]); yield 0.12; yield* this.glide({ sx: 0, sy: 1.2, z: -25 }, 0.9, ease.out); }
  private spot: [number, number] = [0, 0];
  override marks(): Mark[] { return this.near > 0.1 ? [{ x: this.spot[0], y: this.spot[1], r: 2.5, k: this.near }] : []; }
  private stun() { if (this.dizzy > 0 || this.dying) return; this.dizzy = 5.2; this.near = 0; const me = this; this.w.tell({ type: 'phase', foe: this }); this.co.start((function* (): Co { me.open = 1; me.blink = 0; yield* me.glide({ sx: me.sx * 0.4, sy: 0.6, z: -23 }, 0.6, ease.out); yield 4.2; me.open = 0; yield 0.4; me.dizzy = 0; for (let n = 1; ; n++) { yield* me.hop(); yield* (n % 3 === 0 ? me.eyes() : n % 3 === 1 ? me.roar() : me.butt()); } })()); }
  override move(dt: number) {
    if (this.dizzy > 0) { this.dizzy = Math.max(0.01, this.dizzy - dt); this.tilt = S(this.t * 5) * 0.16; } else { this.tilt = toward(this.tilt, 0, dt, 0.2); if (this.entered) { this.crackers -= dt; if (this.crackers < 0) { this.crackers = 15; for (const d of [-1, 1]) { const f = this.w.spawn(new Crackers(this.w, d * 6.0)); f.onBang = () => this.stun(); } } } }
    this.jaw = toward(this.jaw, this.open, dt, 0.10); this.lid = toward(this.lid, this.dizzy ? 0.25 : this.blink, dt, 0.06); const c = this.w.crane; this.look[0] = toward(this.look[0], Math.max(-1, Math.min(1, (c.x - this.sx) * 0.3)), dt, 0.15); this.look[1] = toward(this.look[1], Math.max(-1, Math.min(1, (c.y - this.sy) * 0.3)), dt, 0.15);
  }
  override targets(out: Target[]) { const s = this.s, m = this.dizzy > 0 ? 1.7 : 1; out.push({ foe: this, x: this.x, y: this.y + 1.22 * s, z: this.z, r: 0.42 * s, mult: 1.9 * m, part: 99 }); if (this.lid < 0.6) for (const d of [-1, 1]) out.push({ foe: this, x: this.x + d * 0.98 * s, y: this.y + 0.7 * s, z: this.z, r: 0.55 * s, mult: 1.6 * m, part: 99 }); if (this.jaw > 0.5) out.push({ foe: this, x: this.x, y: this.y - 1.4 * s, z: this.z, r: 0.75 * s, mult: 1.7 * m, part: 99 }); out.push({ foe: this, x: this.x, y: this.y, z: this.z, r: 1.7 * s, mult: 0.7 * m, part: 99 }); }
  draw(P: Puppets, t: number) { Cr.lion(P, this.x, this.y, this.z, this.s, t, this.paint, { open: this.jaw, blink: this.lid, look: this.look, tilt: this.tilt, dizzy: this.dizzy }); }
}

/* ------------------------------------------------------------------ 天狗 */
export class Dog extends Boss {
  title = '天狗'; sub = '它把月亮吞了下去'; private open = 0; private jaw = 0; private dir = 1; private pitch = 0; private mane = 0; private paws: { x: number; y: number; z: number; k: number; tx: number; ty: number }[] = []; swallowed = 0;
  constructor(w: World) { super(w, 1); this.hp = 430; this.s = 3.6; this.limit = 100; this.paint = Cr.paint(0x3a2a6a, 0xfff0b8, 2.4, this.seed); this.place(-15, 4, -88); this.co.start(this.go()); }
  private *go(): Co {
    // it creeps up to the moon and eats it
    this.s = 5.4; yield* this.glide({ sx: -4.6, sy: 1.0, z: -86 }, 2.6, ease.out); this.open = 1; yield 0.7; let k = 0; while (k < 1) { k = Math.min(1, k + this.dt / 1.6); this.sx = mix(-4.6, -1.8, ease.io(k)); this.swallowed = ease.io(k); yield; } this.open = 0; this.w.tell({ type: 'roar', power: 1 }); yield 0.5; k = 0; while (k < 1) { k = Math.min(1, k + this.dt / 1.1); this.w.darkness = k; yield; }
    yield* this.glide({ sx: 0, sy: 9 }, 0.9, ease.in); this.s = 3.6; this.place(-9, 1.5, -28); this.enter();
    for (let n = 0; ; n++) { yield* this.prowl(); yield* (n % 3 === 0 ? this.howl() : n % 3 === 1 ? this.claws() : this.bite()); }
  }
  private *prowl(): Co { const d = this.sx > 0 ? -1 : 1; this.dir = d; let n = 0; const y = this.w.range(0.4, 1.6), a = this.sx, T = 2.6; let k = 0; while (k < 1) { k = Math.min(1, k + this.dt / T); this.sx = mix(a, d * 4.2, ease.io(k)); this.sy = y + S(k * 9) * 0.3; if (k > 0.15 + n * 0.14 && n < 5) { n++; this.mane = 1; const c = this.at, from: P3 = [this.x - d * 1.6 * this.s, this.y + 1.5 * this.s, this.z]; for (let i = 0; i < 7; i++) { const u = (i - 3) * 0.72; this.w.bullets.add(from, c[0], c[1], u, 1.5 - u * u * 0.32 + (n % 2) * 0.5 - 0.7, { ink: this.ink, kind: Fx.Rice, r: 0.25, late: 0.5, fly: 2.3 }); } this.w.shotFrom(from); } yield; } }
  /** three rings of moonlight, doors never in line */
  private *howl(): Co { this.pitch = 0.6; this.open = 0.8; this.w.tell({ type: 'roar', power: 0.7 }); yield 0.6; const m = this.mouth; for (let i = 0; i < (this.phase > 1 ? 5 : 4); i++) { const c = this.at, door = this.w.rnd() * TAU, R = i % 2 ? 1.5 : 2.8, n = i % 2 ? 13 : 24; for (let j = 0; j < n; j++) { const a = j / n * TAU; if (Math.abs(((a - door + Math.PI * 3) % TAU) - Math.PI) < (i % 2 ? 0.75 : 0.42)) continue; this.w.bullets.add(m, c[0], c[1], C(a) * R, S(a) * R, { ink: INKS.moon, kind: Fx.Crescent, r: 0.28, swirl: i % 2 ? 0.8 : -0.8, spin: 2, fly: 2.6 }); } if (this.phase > 1) this.w.bullets.add(m, c[0], c[1], 0, 0, { ink: INKS.violet, kind: Fx.Ink, soft: false, r: 0.4, fly: 2.6 }); this.w.shotFrom(m, true); yield 0.95; } this.open = 0; this.pitch = 0; yield 0.4; }
  /** paws strike where the lamp was */
  private *claws(): Co { for (let i = 0; i < (this.phase > 1 ? 5 : 4); i++) { const c = this.at, p = { x: c[0] + (i % 2 ? 4 : -4), y: 7, z: -9, k: 0, tx: c[0], ty: c[1] }; this.paws.push(p); yield 0.85; } yield 0.9; }
  private *bite(): Co { const d = this.dir; this.open = 1; yield 0.5; const c = this.at; this.w.bullets.lattice(this.mouth, c[0] + this.w.range(-0.8, 0.8), c[1] + this.w.range(-0.5, 0.5), 9.6, 6.4, 4, 3, 0.62, { ink: INKS.gold, kind: Fx.Blossom, r: 0.24, fly: 3.0 }); this.w.shotFrom(this.mouth, true); yield 1.3; const e = this.at; this.w.bullets.lattice(this.mouth, e[0] + this.w.range(-0.8, 0.8), e[1] + this.w.range(-0.5, 0.5), 9.6, 6.4, 3, 2, 0.6, { ink: this.ink, kind: Fx.Blossom, r: 0.24, fly: 2.8 }); this.w.shotFrom(this.mouth, true); yield 1.2; this.open = 0; this.dir = d; yield 0.3; }
  private get mouth(): P3 { const [x, y] = Cr.kunPoint(this.x, this.y, this.s, this.dir, this.pitch, 2.2, 0.0); return [x, y, this.z + 0.4]; }
  override marks(): Mark[] { return this.paws.filter((p) => p.k < 1).map((p) => ({ x: p.tx, y: p.ty, r: 1.25, k: p.k })); }
  override move(dt: number) {
    this.jaw = toward(this.jaw, this.open, dt, 0.09); this.mane = toward(this.mane, 0, dt, 0.25); if (!this.pitch) this.pitch = 0;
    for (const p of this.paws) { const was = p.k; p.k += dt / (1.15 / this.w.difficulty.pace); const e = p.k < 1 ? p.k ** 3 : 1; p.x = mix(p.x, p.tx, e); p.y = mix(8.5, p.ty + 1.9, e); p.z = mix(-12, 0, Math.min(1, p.k * 1.02)); if (was < 1 && p.k >= 1) { this.w.tell({ type: 'roar', power: 0.45 }); const c = this.w.crane; if (Math.hypot(c.x - p.tx, c.y - p.ty) < 1.15) this.w.hurt([c.x, c.y, 0]); } }
    this.paws = this.paws.filter((p) => p.k < 1.5);
  }
  protected override angry() { this.w.tell({ type: 'warn', text: 'moon' }); }
  override died() { super.died(); this.w.darkness = 0; this.swallowed = 0; }
  override targets(out: Target[]) { const at = (u: number, v: number, r: number, mult: number) => { const [x, y] = Cr.kunPoint(this.x, this.y, this.s, this.dir, this.pitch, u, v); out.push({ foe: this, x, y, z: this.z, r: r * this.s, mult, part: 99 }); }; at(0.92, 1.55, 0.5, 1.7); if (this.jaw > 0.45) at(1.8, -0.15, 0.8, 2.1); at(-0.2, 1.0, 1.7, 0.75); }
  draw(P: Puppets, t: number) { Cr.dog(P, this.x, this.y, this.z, this.s, t, this.paint, this.dir, { open: this.jaw, pitch: this.pitch, mane: this.mane }); for (const p of this.paws) { const a = p.k > 1 ? Math.max(0, 1 - (p.k - 1) * 2.2) : Math.min(1, p.k * 4); Cr.paw(P, p.x, p.y, Math.min(-0.2, p.z), 1.5, S(p.k * 3) * 0.15, { ...this.paint, alpha: a * 0.92 }); } }
}
void CAM; void Foe;

/** The rules. No rendering, no sound, no camera in here: things happen and are announced. */
import { Bullets, INKS, type Ink } from './bullets';
import type { Foe } from './foes';
import type { Shade } from './shades';

export const CAM = 9;
/** the curtain of the night hangs here: whatever flies that far leaves a hole in it */
const SKY = CAM - 150;
export type P3 = [number, number, number];
/** a script is a generator: `yield 0.5` waits half a second of game time, `yield` waits one step */
export type Co = Generator<number | void, void, void>;
export class Runner {
  private wait = 0; private gen: Co | null = null;
  start(g: Co) { this.gen = g; this.wait = 0; }
  stop() { this.gen = null; }
  get busy() { return !!this.gen; }
  run(dt: number) { if (!this.gen) return; this.wait -= dt; for (let i = 0; i < 400 && this.gen && this.wait <= 0; i++) { const r = this.gen.next(); if (r.done) { this.gen = null; return; } if (r.value) this.wait += r.value; else { this.wait = 0; return; } } }
}

export interface Control {
  /** crosshair on the play plane */
  aim: [number, number]; aimSeen: boolean;
  /** shots since the last step, with the place each was aimed at */
  shots: [number, number][];
  held: boolean; hammer: number; blade: boolean;
  lamp: [number, number]; lampSeen: boolean; fist: boolean;
  /** both palms towards the screen */
  push: boolean;
}
export interface Target { foe: Foe; x: number; y: number; z: number; r: number; mult: number; part: number; }
export interface Wave { x: number; y: number; r: number; R: number; power: number; hit: Set<Foe>; kind: 'burst' | 'window'; }
/** a hole in the sky; x and y as seen from the middle of the stage */
export interface Star { x: number; y: number; size: number; stage: number; }

export type Happening =
  | { type: 'shot'; from: number; to: P3; aim: [number, number]; beads: number; auto: boolean; hit: Target | null; depth: number; twin?: boolean }
  | { type: 'pop'; at: P3; ink: Ink; r: number }
  | { type: 'hit'; at: P3; foe: Foe; dmg: number; weak: boolean; kill: boolean }
  | { type: 'block'; at: P3 }
  | { type: 'kill'; at: P3; foe: Foe; size: number }
  | { type: 'boom'; at: P3; r: number }
  | { type: 'graze'; at: P3 }
  | { type: 'touch'; at: P3 }
  | { type: 'hurt'; at: P3; left: number }
  | { type: 'gather' } | { type: 'burst'; at: P3; power: number } | { type: 'window' } | { type: 'full' } | { type: 'bead'; n: number } | { type: 'cut'; at: P3; ink: Ink } | { type: 'dry' }
  | { type: 'fire'; at: P3; heavy: boolean } | { type: 'warn'; text: string } | { type: 'boss'; name: string; sub: string; foe: Foe } | { type: 'bossdown'; foe: Foe } | { type: 'phase'; foe: Foe }
  | { type: 'roar'; power: number } | { type: 'out' } | { type: 'chain'; n: number } | { type: 'clear' } | { type: 'crackle'; at: P3 } | { type: 'star'; x: number; y: number; size: number } /* one from an earlier watch comes back */ | { type: 'life' }
  /** the last watch: a shot opened a shadow (k = how much of it), a shadow is full of light, a guardian goes home */
  | { type: 'carve'; at: P3; k: number; power: number } | { type: 'lit'; at: P3; foe: Foe } | { type: 'home'; n: number };

export type Perk = 'twin' | 'pierce' | 'rapid' | 'quick' | 'wick' | 'graze' | 'ember' | 'lead' | 'blade';
export interface Difficulty { name: string; pace: number; density: number; lives: number; assist: number; hp: number; }
export const DIFFICULTIES: Difficulty[] = [
  { name: '静夜', pace: 0.78, density: 0.72, lives: 7, assist: 1.25, hp: 0.8 },
  { name: '长夜', pace: 1, density: 1, lives: 5, assist: 1, hp: 1 },
  { name: '无明', pace: 1.2, density: 1.3, lives: 3, assist: 0.8, hp: 1.15 },
];

export class World {
  time = 0; half = { w: 8, h: 4.5 };
  /** where the player's eye is. The stage is deep: when the head moves, far things move across the screen, and a shot goes to where they are seen */
  eye = { x: 0, y: 0 };
  crane = { x: -1.5, y: -1.5, r: 0.15, inv: 0, fold: 0, vx: 0, vy: 0 };
  foes: Foe[] = []; bullets = new Bullets(); waves: Wave[] = []; stars: Star[] = [];
  energy = 0.35; lives = 5; maxLives = 5; score = 0; chain = 0; chainT = 0;
  stage = 0; perks = new Set<Perk>(); difficulty = DIFFICULTIES[1];
  /** time scale felt by everything except the crane */
  flow = 1; freeze = 0; focusing = false; gathered = 0; private hollow = false;
  /** seconds the hammer has been up → beads of light around the fingertip */
  cocked = 0; beads = 0; private auto = 0; heldFor = 0;
  edge = 1; blade = { on: false, trail: [] as { x: number; y: number; t: number }[], speed: 0 };
  /** crosshair after magnetism */
  sight: [number, number] = [2, 0]; locked: Target | null = null;
  boss: Foe | null = null; script = new Runner(); /** the watch's own background danmaku */ loom = new Runner(); idle = true; over = false; pushFor = 0;
  /** single-hand play: bullets are fewer because the crane steers itself */
  oneHand = 0; mercy = 0; assist = 0.42; darkness = 0; noFire = false;
  /** nothing can hurt the lamp while its keeper is learning */ safe = false;
  /** a ring of light to carry the lamp into */ guide: { x: number; y: number; r: number; k: number } | null = null;
  /** the last watch: the curtain itself is the target */
  sky: { need: number; got: number; open: boolean } | null = null; shade: Shade | null = null; /** the crosshair is over the shadow */ onShade = false;
  stats = { shots: 0, hits: 0, kills: 0, grazes: 0, hurts: 0, bursts: 0, windows: 0, popped: 0, maxChain: 0, seconds: 0, heavy: 0 };
  private targets: Target[] = []; private seed = 1;
  private ears: ((h: Happening) => void)[] = [];

  on(f: (h: Happening) => void) { this.ears.push(f); }
  tell(h: Happening) { for (const f of this.ears) f(h); }
  rnd() { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }
  range(a: number, b: number) { return a + (b - a) * this.rnd(); }
  reseed(n: number) { this.seed = (n * 7919 + 17) % 2147483647 || 1; }
  get multiplier() { return Math.min(8, 1 + Math.floor(this.chain / 8)); }

  /** new game */
  reset(d = this.difficulty) {
    this.difficulty = d; this.maxLives = d.lives; this.lives = d.lives; this.energy = 0.35; this.score = 0; this.chain = 0; this.perks.clear(); this.stars.length = 0; this.stage = 0; this.over = false;
    this.stats = { shots: 0, hits: 0, kills: 0, grazes: 0, hurts: 0, bursts: 0, windows: 0, popped: 0, maxChain: 0, seconds: 0, heavy: 0 }; this.wipe();
  }
  wipe() { this.foes.length = 0; this.bullets.clear(); this.waves.length = 0; this.boss = null; this.darkness = 0; this.sky = null; this.shade = null; this.onShade = false; this.guide = null; this.safe = false; this.noFire = false; this.focusing = false; this.gathered = 0; this.script.stop(); this.loom.stop(); this.freeze = 0; }
  run(g: Co) { this.script.start(g); this.idle = false; }
  spawn<T extends Foe>(f: T): T { f.max = f.hp = f.hp * this.difficulty.hp; this.foes.push(f); return f; }
  get alive() { let n = 0; for (const f of this.foes) if (!f.dying) n++; return n; }

  step(real: number, c: Control) {
    if (this.over) { this.flow += (0.12 - this.flow) * 0.1; this.motion(real * this.flow); return; }
    this.flow += ((this.focusing ? 0.40 : 1) - this.flow) * (1 - Math.exp(-real / 0.07));
    let k = this.flow; if (this.freeze > 0) { this.freeze -= real; k *= 0.06; }
    const dt = real * k; this.time += dt; this.stats.seconds += real;
    this.lamp(real, c); this.collect(); this.gun(real, c); this.sword(real, c);
    this.mercy = Math.max(0, this.mercy - real / 9);
    const thin = 1 - 0.38 * this.mercy - 0.30 * this.oneHand; this.bullets.pace = this.difficulty.pace * (1 - 0.12 * this.mercy); this.bullets.density = this.difficulty.density * thin;
    this.script.run(dt); this.loom.run(dt); if (!this.script.busy) this.idle = true;
    this.motion(dt);
    if (this.chainT > 0) { this.chainT -= dt; if (this.chainT <= 0) this.chain = 0; }
  }

  /* ---------------------------------------------------------- left hand */
  private wasFull = false;
  private lamp(real: number, c: Control) {
    const C = this.crane, ox = C.x, oy = C.y; this.oneHand += ((c.lampSeen ? 0 : 1) - this.oneHand) * (1 - Math.exp(-real / 0.8));
    const [tx, ty] = c.lamp, lim = [this.half.w - 0.7, this.half.h - 0.6], k = 1 - Math.exp(-real / (c.lampSeen ? 0.045 : 0.22));
    C.x += (Math.max(-lim[0], Math.min(lim[0], tx)) - C.x) * k; C.y += (Math.max(-lim[1], Math.min(lim[1], ty)) - C.y) * k; if (real > 0) { C.vx = (C.x - ox) / real; C.vy = (C.y - oy) / real; }
    C.inv = Math.max(0, C.inv - real);
    if (c.fist && !this.hollow && this.energy > 0.03) {
      if (!this.focusing) { this.focusing = true; this.gathered = 0; this.tell({ type: 'gather' }); }
      const d = Math.min(this.energy, real * 0.25); this.energy -= d; this.gathered = Math.min(1, this.gathered + d * 1.7); if (this.energy <= 0.001) { this.release(); this.hollow = true; }
    } else if (this.focusing) this.release();
    if (!c.fist) this.hollow = false; else if (this.energy <= 0.03 && !this.hollow) { this.hollow = true; this.tell({ type: 'dry' }); }
    C.fold += ((this.focusing ? 1 : 0) - C.fold) * (1 - Math.exp(-real / 0.06)); C.r = 0.15 - 0.06 * C.fold;
    this.pushFor = c.push ? this.pushFor + real : 0;
    if (this.pushFor > 0.22 && this.energy >= 0.995) { this.pushFor = -2; this.window(); }
    if (this.energy >= 0.999) { if (!this.wasFull) this.tell({ type: 'full' }); this.wasFull = true; } else this.wasFull = false;
  }
  feed(v: number) { this.energy = Math.min(1, this.energy + v); }
  private release() {
    this.focusing = false; if (this.gathered < 0.05) return; const g = this.gathered; this.gathered = 0; this.stats.bursts++;
    this.waves.push({ x: this.crane.x, y: this.crane.y, r: 0.2, R: 2.4 + 7.5 * g, power: 1.5 + 9 * g, hit: new Set(), kind: 'burst' }); this.crane.inv = Math.max(this.crane.inv, 0.5 + 0.6 * g);
    this.tell({ type: 'burst', at: [this.crane.x, this.crane.y, 0], power: g });
  }
  /** both palms push the window open */
  window() { this.energy = 0; this.stats.windows++; this.waves.push({ x: 0, y: 0, r: 0.4, R: 26, power: 16, hit: new Set(), kind: 'window' }); this.crane.inv = Math.max(this.crane.inv, 2); this.tell({ type: 'window' }); }

  /* --------------------------------------------------------- right hand */
  private collect() { this.targets.length = 0; for (const f of this.foes) if (!f.dying && f.solid && f.z < 2) f.targets(this.targets); }
  /** where something sits on the screen, and how large */
  private flat(t: { x: number; y: number; z: number; r: number }): [number, number, number] { const k = CAM / (CAM - t.z), e = this.eye; return [e.x + (t.x - e.x) * k, e.y + (t.y - e.y) * k, t.r * k]; }
  private aimAt(x: number, y: number, slack: number): Target | null {
    let best: Target | null = null, b = 1; for (const t of this.targets) { const [px, py, pr] = this.flat(t), d = Math.hypot(px - x, py - y) / (pr + slack) - (t.mult > 1 ? 0.12 : 0); if (d < b) { b = d; best = t; } } return best;
  }
  private gun(real: number, c: Control) {
    const slack = this.assist * this.difficulty.assist * (this.perks.has('lead') ? 1.6 : 1);
    let [x, y] = c.aim; this.locked = c.aimSeen ? this.aimAt(x, y, slack) : null;
    if (this.locked) { const [px, py, pr] = this.flat(this.locked), d = Math.hypot(px - x, py - y), pull = d < pr * 0.5 ? 0.25 : 0.55; x += (px - x) * pull * 0.6; y += (py - y) * pull * 0.6; }
    const k = 1 - Math.exp(-real / 0.022); this.sight = [this.sight[0] + (x - this.sight[0]) * k, this.sight[1] + (y - this.sight[1]) * k];
    this.onShade = !!this.shade && c.aimSeen && this.shade.covers(...this.onPlane(x, y, this.shade.z));
    if (this.noFire) { this.cocked = 0; this.beads = 0; return; }
    if (!c.aimSeen) { this.cocked = Math.max(0, this.cocked - real * 2); this.heldFor = 0; }
    else if (c.held) { this.heldFor += real; this.auto -= real; const rate = this.perks.has('rapid') ? 11.5 : 7.5; if (!c.shots.length) while (this.auto <= 0) { this.auto += 1 / rate; this.fire(this.sight[0], this.sight[1], 0, true); } }
    else { this.heldFor = 0; if (!c.blade) this.cocked += real * (this.perks.has('quick') ? 1.55 : 1); }
    const beads = Math.max(0, Math.min(6, Math.floor((this.cocked - 0.42) / 0.23))); if (beads > this.beads) this.tell({ type: 'bead', n: beads }); this.beads = beads;
    for (const s of c.shots) { this.fire(s[0], s[1], this.beads, false); this.cocked = 0; this.beads = 0; this.auto = 0.26; }
    if (c.held) this.cocked = 0;
  }
  private fire(x: number, y: number, beads: number, auto: boolean, twin = false) {
    this.stats.shots++; if (beads >= 3) this.stats.heavy++;
    const slack = this.assist * this.difficulty.assist * (this.perks.has('lead') ? 1.6 : 1), dmg = auto ? 1 : 2 + beads * 1.7, pierce = beads >= 2 ? 99 : this.perks.has('pierce') ? 1 : 0;
    const first = this.aimAt(x, y, slack); if (first) { const [px, py] = this.flat(first), q = Math.hypot(px - x, py - y); const m = q > 0.01 ? Math.min(1, slack * 1.4 / q) : 0; x += (px - x) * m; y += (py - y) * m; }
    // everything on the line of sight, nearest first
    const line = this.targets.filter((t) => { const [px, py, pr] = this.flat(t); return Math.hypot(px - x, py - y) < pr + (t === first ? slack : 0.06) + beads * 0.07; }).sort((a, b) => b.z - a.z);
    const struck: Target[] = []; if (pierce) { const seen = new Set<Foe>(); for (const t of line) { if (struck.length > pierce) break; const heavyBoss = t.foe.boss; if (!heavyBoss && seen.has(t.foe)) continue; if (heavyBoss && seen.has(t.foe) && beads < 4) continue; seen.add(t.foe); struck.push(t); } } else if (first && !first.foe.dying) struck.push(first);
    let stop = -1e9, last: Target | null = null;
    for (const t of struck) { last = t; const through = this.strike(t, dmg, beads); if (!through && !pierce) stop = t.z; if (!through && t.foe.shield && beads < 3) { stop = t.z; break; } }
    // bullets in the way: a flick clears a coin-sized gap, a charged shot a tunnel
    const R = auto ? 0.30 : 0.46 + beads * 0.16; let n = 0; const L = this.bullets.list;
    for (let i = L.length - 1; i >= 0; i--) { const b = L[i]; if (b.z > 1.5 || b.z < stop || b.z < -60 || (!b.soft && beads < 2)) continue; const [bx, by, br] = this.flat(b); if (Math.hypot(bx - x, by - y) < R + br * 0.8) { this.pop(i); n++; if (auto && n >= 1) break; } }
    if (struck.length || n) this.stats.hits++;
    const depth = stop > -1e8 ? CAM - stop : 1e9, to: P3 = last && stop > -1e8 ? [last.x, last.y, last.z] : [this.eye.x + (x - this.eye.x) * 11, this.eye.y + (y - this.eye.y) * 11, -90];
    if (depth > 1e8 && this.shade && !twin) this.carve(x, y, auto ? 1 : 2 + beads * 1.5, n > 0);
    if (depth > 1e8) { const [hx, hy] = this.onPlane(x, y, SKY); this.stars.push({ x: hx, y: hy, size: auto ? 0.6 : 1 + beads * 0.22, stage: this.stage }); }
    this.tell({ type: 'shot', from: 0, to, aim: [x, y], beads, auto, hit: last, depth, twin });
    if (this.perks.has('twin') && !twin) { let other: Target | null = null, bd = 3.4; for (const t of this.targets) { if (t.foe.dying || struck.includes(t) || (first && t.foe === first.foe && !t.foe.boss)) continue; const [px, py] = this.flat(t), d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; other = t; } } if (other) { const [px, py] = this.flat(other); this.stats.shots--; this.fire(px, py, 0, true, true); } }
  }
  /** the same place, seen from the middle of the stage */
  private onPlane(x: number, y: number, z: number): [number, number] { const q = 1 - CAM / (CAM - z); return [x - this.eye.x * q, y - this.eye.y * q]; }
  /** a shot into the sky: if a shadow was in the way, it lets light in */
  private carve(x: number, y: number, power: number, counted: boolean) {
    const s = this.shade!, [px, py] = this.onPlane(x, y, s.z), k = (CAM - s.z) / CAM; if (!s.pierce(px, py, power)) return;
    if (!counted) this.stats.hits++; this.score += Math.round(4 * power); if (this.chain) this.chainT = Math.max(this.chainT, 2); this.tell({ type: 'carve', at: [px * k, py * k, s.z + 1], k: s.got / s.need, power });
  }
  private pop(i: number, silent = false) { const L = this.bullets.list, b = L[i]; this.tell({ type: 'pop', at: [b.x, b.y, b.z], ink: b.ink, r: b.r }); L[i] = L[L.length - 1]; L.pop(); this.stats.popped++; if (!silent) { this.score += 5 * this.multiplier; this.feed(0.0035); } }
  /** returns true when the shot goes on behind the target */
  strike(t: Target, dmg: number, beads: number): boolean {
    const f = t.foe; if (f.dying) return true; const at: P3 = [t.x, t.y, t.z];
    const m = f.guard(t, beads); if (m <= 0) { this.tell({ type: 'block', at }); return false; }
    const d = dmg * m * t.mult; f.flash = 1; this.score += Math.round(4 * d); const kill = f.damage(d, t); this.tell({ type: 'hit', at, foe: f, dmg: d, weak: t.mult > 1.2, kill }); if (kill) this.kill(f); return kill;
  }
  kill(f: Foe) {
    if (f.dying) return; f.dying = 1e-4; f.flash = 1; this.stats.kills++; this.chain++; this.chainT = 3.2; this.stats.maxChain = Math.max(this.stats.maxChain, this.chain); this.score += Math.round(f.score * this.multiplier); this.feed(0.045 * f.value);
    if (this.chain % 8 === 0) this.tell({ type: 'chain', n: this.multiplier }); this.tell({ type: 'kill', at: [f.x, f.y, f.z], foe: f, size: f.s }); f.died();
    if (this.perks.has('ember') && !f.boss) this.boom([f.x, f.y, f.z], 1.5, 1.2);
  }
  /** an explosion; radius on the screen */
  boom(at: P3, R: number, dmg: number, by?: Foe) {
    this.tell({ type: 'boom', at, r: R }); const [x, y] = this.flat({ x: at[0], y: at[1], z: at[2], r: 0 }), T: Target[] = []; for (const f of this.foes) if (!f.dying && f !== by && f.solid) f.targets(T);
    const done = new Set<Foe>(); for (const t of T) { if (done.has(t.foe) || t.foe.dying) continue; const [px, py, pr] = this.flat(t); if (Math.hypot(px - x, py - y) < R + pr) { done.add(t.foe); t.foe.flash = 1; if (t.foe.damage(dmg, t)) this.kill(t.foe); } }
    for (let i = this.bullets.list.length - 1; i >= 0; i--) { const b = this.bullets.list[i], [bx, by] = this.flat(b); if (b.soft && b.z < 0 && Math.hypot(bx - x, by - y) < R) this.pop(i); }
  }

  private last: [number, number] | null = null; private sliced = 0;
  private sword(real: number, c: Control) {
    const B = this.blade, on = c.blade && this.edge > 0.02 && !this.noFire; if (on && !B.on) this.last = null; B.on = on; const now = this.stats.seconds;
    while (B.trail.length && now - B.trail[0].t > 0.24) B.trail.shift();
    if (!on) { this.edge = Math.min(1, this.edge + real * 0.34); B.speed = 0; this.last = null; return; }
    const [x, y] = c.aim, p = this.last ?? [x, y], d = Math.hypot(x - p[0], y - p[1]); B.speed += (d / Math.max(real, 1e-3) - B.speed) * (1 - Math.exp(-real / 0.04)); B.trail.push({ x, y, t: now }); this.last = [x, y];
    const wide = this.perks.has('blade') ? 1.5 : 1; this.edge = Math.max(0, this.edge - real * (B.speed > 3 ? 0.42 : 0.10) / wide); if (B.speed < 3) return;
    const vx = x - p[0], vy = y - p[1], l2 = vx * vx + vy * vy + 1e-6, near = (qx: number, qy: number) => { const k = Math.max(0, Math.min(1, ((qx - p[0]) * vx + (qy - p[1]) * vy) / l2)); return Math.hypot(qx - p[0] - vx * k, qy - p[1] - vy * k); };
    for (let i = this.bullets.list.length - 1; i >= 0; i--) { const b = this.bullets.list[i]; if (b.z < -24 || b.z > 3) continue; const [bx, by, br] = this.flat(b); if (near(bx, by) < 0.62 * wide + br) { this.tell({ type: 'cut', at: [b.x, b.y, b.z], ink: b.ink }); this.pop(i); } }
    // scissors and shadow: the blade opens a line of light
    if (this.shade) { this.sliced += d; if (this.sliced > 0.8) { this.sliced = 0; this.carve(x, y, 0.4, true); } }
    for (const t of [...this.targets]) { if (t.foe.dying || t.z < -34 || t.foe.cutAt > now - 0.22) continue; const [px, py, pr] = this.flat(t); if (near(px, py) < pr + 0.35 * wide) { t.foe.cutAt = now; this.strike(t, 2.2 * wide, 3); } }
  }

  /* ---------------------------------------------------------- the world */
  hurt(at: P3) {
    if (this.crane.inv > 0 || this.over) return; if (this.safe) { this.crane.inv = 1.2; this.tell({ type: 'touch', at }); return; } this.lives--; this.stats.hurts++; this.chain = 0; this.crane.inv = 2.4; this.mercy = 1; this.freeze = 0.16;
    for (let i = this.bullets.list.length - 1; i >= 0; i--) { const b = this.bullets.list[i]; if (b.z > -14 && Math.hypot(b.x - this.crane.x, b.y - this.crane.y) < 5.5) this.pop(i, true); }
    this.tell({ type: 'hurt', at, left: this.lives }); if (this.lives <= 0) { this.over = true; this.tell({ type: 'out' }); }
  }
  /** light the lamp again after it went out */
  relight() { this.over = false; this.lives = this.maxLives; this.energy = 0.6; this.crane.inv = 3; this.score = Math.floor(this.score * 0.6); this.bullets.clear(); this.flow = 1; this.waves.push({ x: this.crane.x, y: this.crane.y, r: 0.3, R: 16, power: 4, hit: new Set(), kind: 'burst' }); }

  private motion(dt: number) {
    const C = this.crane, B = this.bullets; B.update(dt, C.x, C.y);
    if (!this.over) for (let i = B.list.length - 1; i >= 0; i--) {
      const b = B.list[i], vz = -b.sz / b.T; if (Math.abs(b.z) > 0.32 + vz * dt * 0.5) continue; const d = Math.hypot(b.x - C.x, b.y - C.y);
      if (d < b.r * 0.62 + C.r && C.inv <= 0) { this.hurt([b.x, b.y, 0]); break; }
      if (!b.grazed && d < b.r + 0.72 + (this.perks.has('graze') ? 0.35 : 0)) { b.grazed = true; this.stats.grazes++; this.score += 15 * this.multiplier; this.feed(this.perks.has('graze') ? 0.026 : 0.014); this.tell({ type: 'graze', at: [b.x, b.y, 0] }); }
    }
    for (const f of this.foes) { f.tick(dt); if (!f.dying && f.contact > 0 && !this.over && Math.abs(f.z) < 0.7 && Math.hypot(f.x - C.x, f.y - C.y) < f.contact + C.r) this.hurt([f.x, f.y, 0]); }
    this.foes = this.foes.filter((f) => !f.gone);
    for (const w of this.waves) {
      w.r += dt * (w.kind === 'window' ? 21 : 15) * (1.15 - w.r / w.R * 0.75) ; const deep = w.kind === 'window' ? -200 : -9 - 24 * w.power / 10;
      for (let i = B.list.length - 1; i >= 0; i--) { const b = B.list[i], [bx, by] = this.flat(b); if (b.z > deep && b.z < 3 && Math.hypot(bx - w.x, by - w.y) < w.r) this.pop(i, true); }
      for (const f of this.foes) { if (f.dying || !f.solid || w.hit.has(f)) continue; const [fx, fy] = this.flat({ x: f.x, y: f.y, z: f.z, r: 0 }); if (Math.hypot(fx - w.x, fy - w.y) >= w.r + f.s * 0.3) continue; w.hit.add(f); const T: Target[] = []; f.targets(T); if (T.length) { f.flash = 1; if (f.damage(w.power * (f.boss ? 1.1 : 1), T[0])) this.kill(f); } }
    }
    this.waves = this.waves.filter((w) => w.r < w.R * 0.99);
  }
  /** enemy fire goes through here so that it is heard */
  shotFrom(at: P3, heavy = false) { this.tell({ type: 'fire', at, heavy }); }
}
export { INKS };

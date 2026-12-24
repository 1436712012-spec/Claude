/** Turns what happens in the world into light, paper scraps and holes. Owns every visible thing. */
import * as THREE from 'three';
import { Lightbox } from '../render/lightbox';
import { Atlas, Puppets } from '../render/sprites';
import { cutPuppets } from '../render/papercut/puppets';
import { PPU, paletteOf, sceneryJobs, type Scenery } from '../render/papercut/scenes';
import { Crane } from '../render/crane';
import { PuppetHand, SHAPES } from '../render/hand';
import { Art } from '../render/papercut/art';
import { Beams, Billboards, Fx, Mote, Motes } from '../render/fx';
import { paint } from '../render/creatures';
import { clamp, damp, lerp, smoothstep } from '../render/gfx';
import { CURTAIN_D, type Palette } from '../render/sheets';
import type { V2 } from '../vision/handmath';
import type { Ink } from './bullets';
import type { Control, Happening, P3, World } from './world';
import { Dog } from './bosses';
import { Shade } from './shades';

interface Flash { kind: number; x: number; y: number; z: number; a: number; b: number; t: number; T: number; c: Ink; p0: number; p1: number; rot: number; spin: number; top: boolean; }
interface Tracer { a: P3; b: P3; t: number; T: number; w: number; c: Ink; }
interface Glow { x: number; y: number; z: number; c: Ink; reach: number; t: number; T: number; }
export interface HandLook { points: V2[] | null; pose: 'none' | 'gun' | 'sword' | 'palm' | 'fist'; seen: number; }

const mixHex = (a: number, b: number, k: number) => { const f = (s: number) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, k)); return (f(16) << 16) | (f(8) << 8) | f(0); };
/** the last watch starts in the deepest dark and brightens with every hole */
const DEEP: Palette = { zenith: 0x04050f, horizon: 0x161b44, glow: 0x8a94e0, far: 0x3a4486, mid: 0x10153e, near: 0x03040e, rim: 0xc9d2ff, line: 0x9aa4e8, glassA: 0xffc060, glassB: 0xff8a40, light: 0xffe6b0, moon: { x: 0, y: -0.16, r: 0.10, color: 0xffb873, gain: 1.2 } };
/** the blue hour in between: a straight mix of night and morning would pass through grey */
const BLUE: Palette = { zenith: 0x141a5c, horizon: 0xb8486a, glow: 0xffa06a, far: 0x7a54ac, mid: 0x33246e, near: 0x0d0828, rim: 0xffcfb4, line: 0xf0a8b8, glassA: 0xffca6a, glassB: 0xff9850, light: 0xffecc0, moon: { x: 0, y: -0.07, r: 0.108, color: 0xffa860, gain: 1.45 } };
const mixPalette = (a: Palette, b: Palette, k: number): Palette => { const o = { ...b } as Palette; for (const n of ['zenith', 'horizon', 'glow', 'far', 'mid', 'near', 'rim', 'line', 'glassA', 'glassB', 'light'] as const) o[n] = mixHex(a[n], b[n], k); o.moon = { x: lerp(a.moon.x, b.moon.x, k), y: lerp(a.moon.y, b.moon.y, k), r: lerp(a.moon.r, b.moon.r, k), color: mixHex(a.moon.color, b.moon.color, k), gain: lerp(a.moon.gain ?? 1, b.moon.gain ?? 1, k) }; return o; };

const daybreak = (k: number) => (k < 0.4 ? mixPalette(DEEP, BLUE, k / 0.4) : mixPalette(BLUE, paletteOf(4), (k - 0.4) / 0.6));

export class View {
  box: Lightbox; atlas = new Atlas(2048); puppets!: Puppets; crane!: Crane; hand = new PuppetHand(); air!: Billboards; top!: Billboards; back!: Billboards; beams!: Beams; motes!: Motes;
  /** 1 = full effects, lower = gentler flashes and shakes */ comfort = 1;
  /** paused: the scenery stands still, lights keep breathing */ frozen = false;
  now = 0; stage = -1; ready = false; ppu = PPU.low;
  /** conveyor speed in sheets per second */
  cruise = 0.55; private rush = 0;
  handBase: [number, number] = [5.6, -2.5]; handHue = 0xb4632a; handScale = 25; showHand = 1; showSight = 1; showCrane = 1; private crane1 = 1; /** the finger is over a panel: no second crosshair underneath */ pointing = false; /** the night is over: the paper gun goes down */ sheathed = false;
  /** 1 = the crane has flown ahead to look at the way (while the player reads) */
  scoutTo = 0; private scout = 0; private craneAt = new THREE.Vector3();
  /** where the light leaves the fingertip */
  tip: [number, number] = [5, -1]; private tipFlash = 0; private lean = 0;
  private flashes: Flash[] = []; private tracers: Tracer[] = []; private glows: Glow[] = []; private scenery: Scenery | null = null; private old: Scenery | null = null; private jobs: (() => void)[] = []; private coming: Scenery | null = null; private n = 0;
  private swap = 0; private dawnTo = 0; private dayK = -1; eyeWant = { x: 0, y: 0 };

  constructor(canvas: HTMLCanvasElement, o: { sheets?: number; holes?: number; stars?: number } = {}) { this.box = new Lightbox(canvas, o); }

  /** cut everything; yields the progress so that the title can show it */
  *prepare(stage = 0): Generator<number, void, void> {
    cutPuppets(this.atlas); yield 0.05; this.atlas.build(this.box.baker); yield 0.25;
    const S = this.box.sheets.shared; this.puppets = new Puppets(this.atlas, S, this.box.sheets); this.crane = new Crane(S); this.air = new Billboards(S, 600); this.back = new Billboards(S, 390, 60, false); this.top = new Billboards(S, 950, 400, false); this.beams = new Beams(); this.motes = new Motes(S);
    this.box.scene.add(this.puppets.root, this.crane.root, this.back.root, this.air.root, this.top.root, this.beams.mesh, this.motes.mesh); yield 0.35;
    const { jobs, result } = sceneryJobs(this.box.baker, stage, this.ppu); for (let i = 0; i < jobs.length; i++) { jobs[i](); yield 0.35 + 0.65 * (i + 1) / jobs.length; }
    this.use(result, stage, true); this.box.sheets.deal(); this.ready = true;
  }
  /* -------------------------------------------- the title is not a picture: it is cut out of the night */
  private letters: THREE.WebGLRenderTarget[] = []; private written = 0; private closing = false;
  static readonly LETTERS = [-3.75, -1.25, 1.25, 3.75]; static readonly LETTER_Y = 2.25;
  cutLetters(word: string, font: string) {
    this.letters.forEach((t) => t.dispose()); this.letters = [...word].map((ch) => { const a = new Art(-26, -26, 52, 52, 8); a.both((g) => { g.scale(1, -1); g.font = `46px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(ch, 0, 2); }); return this.box.baker.bake(a); });
  }
  /** the night before the first letter: hardly any light, and the light will come from the writing */
  hush() { const H = this.box.sheets, p = paletteOf(0); H.clearStars(); H.script = 1; H.gloom = 0.95; this.gloomTo = 0.95; this.written = 0; this.closing = false; H.setPalette({ ...p, moon: { x: 0, y: 0.17, r: 0.0005, color: p.moon.color, gain: 0.02 } }, true); }
  /** soft: all four at once, each with less of a bang */
  strike(i: number, soft = false) {
    const q = soft ? 0.4 : 1, x = View.LETTERS[i], y = View.LETTER_Y, k = 150 / 9, H = this.box.sheets; H.inscribe(this.letters[i].texture, x * k, y * k, 52, 52); this.written++; this.gloomTo = [0.7, 0.45, 0.2, 0][i]; const at: P3 = [x, y, -40];
    this.tracers.push({ a: [this.tip[0], this.tip[1], 0.2], b: [x * 11, y * 11, -90], t: 0, T: 0.5, w: 0.07, c: [3.4, 2.4, 1.3] }); this.hand.kick = 1.4; this.tipFlash = 1.5; this.box.shake.power = 0.28 * q; this.box.post.flash = Math.max(this.box.post.flash, 0.28 * q);
    this.flash(Fx.Ring, [x, y, 0], 0.3, 2.2, 0.5, [2 * q, 1.4 * q, 0.7 * q], { p0: 0.06 }); this.flash(Fx.Flare, [x, y, 0], 0.8, 2.2, 0.3, [2.4, 1.6, 0.8], { rot: Math.random() * 3 }); const f = 49 / 9; void at; this.motes.burst(Mote.Scrap, 34, x * f, y * f, -40, 16, 0.42, 2.6, this.now, 0.10, 0.12, 0.30, 6); this.motes.burst(Mote.Spark, 26, x * f, y * f, -40, 34, 0.12, 0.8, this.now, 3, 1.7, 0.7, 4); this.glow([x, y, -3], [5 * q, 3.2 * q, 1.5 * q], 9, 0.7);
  }
  /** the paper heals, the moon rises */
  hushAway() { this.closing = true; this.gloomTo = 0; if (this.scenery) this.box.sheets.setPalette(this.scenery.palette); }
  private gloomTo = 0;

  private use(s: Scenery, stage: number, instant: boolean) {
    const H = this.box.sheets; this.old?.dispose(); this.old = this.scenery; this.scenery = s; this.stage = stage; this.n = 0; this.dayK = -1;
    H.next = () => { const d = s.designs[s.order[this.n++ % s.order.length] % s.designs.length]; return { art: d.art, x: (Math.random() - 0.5) * 2 * d.jitter, flip: Math.random() < 0.5 ? -1 : 1 }; };
    H.setPalette(stage === 4 ? DEEP : s.palette, instant); H.setMoonArt(s.moon); H.setSky(s.sky);
  }
  /** cut the next watch in the background, one sheet per frame */
  prefetch(stage: number) { if (stage === this.stage || (this.coming && this.swapStage === stage)) return; const { jobs, result } = sceneryJobs(this.box.baker, stage, this.ppu); this.jobs = jobs; this.coming = result; this.swapStage = stage; this.go = false; }
  /** fly on into the next watch */
  travel(stage: number) { this.prefetch(stage); this.go = true; }
  private go = false;
  private swapStage = 0;
  get travelling() { return (!!this.coming && this.go) || this.swap > 0 || this.rush > 0.4; }

  /** a menu was hit */ nudge() { this.hand.kick = 1.1; this.tipFlash = 1.1; }
  listen(w: World) { w.eye = this.box.eye; w.on((h) => this.hear(h)); }
  private flash(kind: number, at: ArrayLike<number>, a: number, b: number, T: number, c: Ink, o: { p0?: number; p1?: number; rot?: number; spin?: number; top?: boolean } = {}) { if (this.flashes.length < 260) this.flashes.push({ kind, x: at[0], y: at[1], z: at[2], a, b, t: 0, T, c, p0: o.p0 ?? 0.08, p1: o.p1 ?? 0.02, rot: o.rot ?? 0, spin: o.spin ?? 0, top: !!o.top }); }
  private glow(at: ArrayLike<number>, c: Ink, reach: number, T: number) { this.glows.push({ x: at[0], y: at[1], z: at[2] + 1, c, reach, t: 0, T }); if (this.glows.length > 6) this.glows.shift(); }
  private hear(h: Happening) {
    const M = this.motes, t = this.now, B = this.box, gold: Ink = [2.2, 1.2, 0.42];
    switch (h.type) {
      case 'shot': {
        const heavy = h.beads >= 2, k = h.auto ? 0.55 : 1 + h.beads * 0.28; if (!h.twin) { this.tipFlash = Math.min(1.6, 0.7 + h.beads * 0.16); this.hand.kick = Math.min(1.5, (h.auto ? 0.35 : 0.8) + h.beads * 0.12); }
        this.tracers.push({ a: h.twin ? [h.aim[0], h.aim[1], 0] : [this.tip[0], this.tip[1], 0.2], b: h.to, t: 0, T: heavy ? 0.42 : 0.20, w: 0.05 * k, c: heavy ? [3.4, 2.4, 1.3] : [2.0, 1.25, 0.55] });
        B.sheets.shoot(h.aim[0], h.aim[1], (h.auto ? 0.62 : 0.95) + h.beads * 0.13, 9.5, h.depth);
        this.flash(Fx.Ring, [h.aim[0], h.aim[1], 0], 0.12, 0.34 * k, 0.16, [1.2, 0.9, 0.5], { p0: 0.10, top: true });
        if (heavy) { B.shake.power = Math.max(B.shake.power, 0.05 + 0.035 * h.beads); this.flash(Fx.Flare, [this.tip[0], this.tip[1], 0.2], 0.5, 1.2 + h.beads * 0.16, 0.24, [2.4, 1.6, 0.8], { rot: Math.random() * 3, top: true }); this.flash(Fx.Ring, [h.aim[0], h.aim[1], 0], 0.2, 0.7 + h.beads * 0.22, 0.4, [1.6, 1.1, 0.6], { p0: 0.06 }); if (h.beads >= 5) B.post.flash = Math.max(B.post.flash, 0.10); }
        break; }
      case 'star': B.sheets.star(h.x * CURTAIN_D / 9, h.y * CURTAIN_D / 9, h.size < 1 ? h.size : 0.95 + (h.size - 1) * 0.59); if (h.size > 1.2) this.flash(Fx.Flare, [h.x, h.y, 0], 0.2, 0.75, 0.45, [1.8, 1.35, 0.8], { rot: Math.random() * 3 }); break;
      case 'pop': M.burst(Mote.Home, 2, h.at[0], h.at[1], h.at[2], 1.6, 0.075, 0.9, t, h.ink[0] * 1.6, h.ink[1] * 1.6, h.ink[2] * 1.6); M.burst(Mote.Scrap, 2, h.at[0], h.at[1], h.at[2], 2.4, 0.10, 0.8, t, h.ink[0] * 0.5, h.ink[1] * 0.5, h.ink[2] * 0.5); this.flash(Fx.Ring, h.at, h.r * 0.6, h.r * 2.6, 0.22, h.ink, { p0: 0.14 }); break;
      case 'cut': this.flash(Fx.Flare, h.at, 0.3, 0.7, 0.2, [0.9, 1.4, 1.6], { rot: Math.random() * 3 }); break;
      case 'hit': { const s = 1 - h.at[2] * 0.035; this.flash(Fx.Flare, h.at, 0.35 * s, (h.weak ? 1.0 : 0.7) * s, 0.16, h.weak ? [2.6, 1.9, 1.0] : [1.8, 1.1, 0.5], { rot: Math.random() * 3 }); M.burst(Mote.Spark, h.weak ? 9 : 5, h.at[0], h.at[1], h.at[2], 7 * s, 0.045 * s, 0.45, t, 3, 1.7, 0.6); if (h.weak) this.flash(Fx.Ring, h.at, 0.3 * s, 0.95 * s, 0.25, [1.6, 1.2, 0.6], { p0: 0.09 }); M.burst(Mote.Scrap, 2, h.at[0], h.at[1], h.at[2], 3 * s, 0.10 * s, 0.9, t, h.foe.paint.r * 0.8, h.foe.paint.g * 0.8, h.foe.paint.b * 0.8); break; }
      case 'block': { const s = 1 - h.at[2] * 0.035; this.flash(Fx.Shield, h.at, 1.3 * s, 1.55 * s, 0.22, [1, 0.8, 0.45]); M.burst(Mote.Spark, 4, h.at[0], h.at[1], h.at[2], 6 * s, 0.035 * s, 0.35, t, 2.4, 2, 1.2); break; }
      case 'kill': { const p = h.foe.paint, big = h.size * (h.foe.boss ? 1 : 1), s = 1 - h.at[2] * 0.02; M.burst(Mote.Scrap, 12, h.at[0], h.at[1], h.at[2], 4.4 * s, 0.16 * s, 1.5, t, p.r, p.g, p.b, big * 0.5); M.burst(Mote.Home, 9, h.at[0], h.at[1], h.at[2], 4 * s, 0.11, 1.35, t, ...gold, big * 0.4); this.flash(Fx.Glow, h.at, big * 1.1, big * 1.9, 0.4, [1.1, 0.5, 0.16]); this.flash(Fx.Ring, h.at, big * 0.4, big * 1.7, 0.42, [1.4, 0.8, 0.3], { p0: 0.07 }); this.glow(h.at, [2.4, 1.3, 0.5], 5, 0.4); break; }
      case 'boom': { const k = (9 - h.at[2]) / 9, R = h.r * k; this.flash(Fx.Glow, h.at, R * 0.7, R * 1.25, 0.42, [2.2, 1.0, 0.3]); this.flash(Fx.Ring, h.at, R * 0.25, R, 0.42, [2.2, 1.2, 0.5], { p0: 0.09 }); this.flash(Fx.Flare, h.at, R * 0.6, R * 1.1, 0.24, [2.6, 1.7, 0.9], { rot: Math.random() * 3 }); M.burst(Mote.Spark, 16, h.at[0], h.at[1], h.at[2], 9 * k * 0.4, 0.05 * k * 0.6, 0.6, t, 3, 1.5, 0.45); this.glow(h.at, [4, 2.0, 0.7], 8, 0.5); B.shake.power = Math.max(B.shake.power, 0.10); break; }
      case 'crackle': this.flash(Fx.Flare, h.at, 1.0, 2.6, 0.18, [2.8, 1.8, 0.8], { rot: Math.random() * 3 }); this.flash(Fx.Glow, h.at, 1.0, 2.0, 0.24, [1.8, 0.8, 0.3]); M.burst(Mote.Scrap, 7, h.at[0], h.at[1], h.at[2], 7, 0.18, 1.6, t, 0.8, 0.04, 0.03); M.burst(Mote.Spark, 8, h.at[0], h.at[1], h.at[2], 14, 0.07, 0.5, t, 3, 1.6, 0.5); this.glow(h.at, [3, 1.6, 0.6], 6, 0.2); B.shake.power = Math.max(B.shake.power, 0.07); break;
      case 'graze': M.burst(Mote.Spark, 3, h.at[0], h.at[1], 0, 2.6, 0.03, 0.3, t, 1.4, 1.8, 2.4); M.burst(Mote.Home, 1, h.at[0], h.at[1], 0, 1, 0.07, 0.45, t, 1.0, 1.4, 1.8); break;
      case 'touch': this.crane.blink = 0.5; this.flash(Fx.Ring, h.at, 0.2, 1.6, 0.4, [1.4, 0.9, 0.5], { p0: 0.08 }); break;
      case 'hurt': B.post.hurt = 1; B.shake.power = 0.55; this.crane.blink = 1; this.flash(Fx.Ring, h.at, 0.2, 3.6, 0.55, [2.4, 0.5, 0.3], { p0: 0.10 }); M.burst(Mote.Scrap, 16, h.at[0], h.at[1], 0, 3.4, 0.09, 1.4, t, 0.9, 0.82, 0.7); M.burst(Mote.Spark, 18, h.at[0], h.at[1], 0, 6, 0.05, 0.6, t, 3, 1, 0.4); break;
      case 'gather': this.flash(Fx.Ring, [this.crane.pos.x, this.crane.pos.y, 0], 2.4, 0.4, 0.3, [1.4, 0.9, 0.4], { p0: 0.04, p1: 0.09 }); break;
      case 'burst': { B.shake.power = Math.max(B.shake.power, 0.08 + 0.25 * h.power); B.post.flash = Math.max(B.post.flash, 0.10 + 0.30 * h.power); this.glow(h.at, [4 + 5 * h.power, 2.4 + 3 * h.power, 1.0 + h.power], 9, 0.6); M.burst(Mote.Drift, 20 + 50 * h.power, h.at[0], h.at[1], 0, 6 + 6 * h.power, 0.08, 1.6, t, 2.4, 1.4, 0.5); break; }
      case 'window': B.post.flash = 1.0; B.shake.power = 0.5; this.glow([0, 0, -2], [12, 9, 6], 22, 1.6); M.burst(Mote.Drift, 160, 0, 0, -3, 14, 0.12, 2.6, t, 2.6, 1.9, 1.0, 6); for (let i = 0; i < 14; i++) B.sheets.shoot((Math.random() - 0.5) * 15, (Math.random() - 0.4) * 8, 1.6 + Math.random()); if (this.stage === 4) this.dawnTo = 1; break;
      case 'full': this.flash(Fx.Ring, [this.crane.pos.x, this.crane.pos.y, 0], 0.6, 2.2, 0.6, [1.8, 1.3, 0.6], { p0: 0.07 }); break;
      case 'bead': break;
      case 'roar': B.shake.power = Math.max(B.shake.power, 0.4 * h.power); break;
      case 'phase': B.post.flash = Math.max(B.post.flash, 0.25); this.flash(Fx.Ring, h.foe.pos, 2, 13, 0.8, [2, 1.3, 0.6], { p0: 0.05 }); break;
      case 'bossdown': { B.post.flash = 0.7; B.shake.power = 0.7; const [x, y, z] = h.foe.pos; for (let i = 0; i < 6; i++) { M.burst(Mote.Scrap, 26, x, y, z, 14, 0.42, 2.8, t, h.foe.paint.r, h.foe.paint.g, h.foe.paint.b, 8); M.burst(Mote.Home, 26, x, y, z, 12, 0.16, 2.4, t, ...gold, 6); } this.flash(Fx.Ring, h.foe.pos, 2, 24, 1.2, [3, 2, 1], { p0: 0.05 }); this.flash(Fx.Glow, h.foe.pos, 8, 16, 1.0, [2.4, 1.3, 0.5]); this.glow(h.foe.pos, [9, 5, 2], 20, 1.6); break; }
      // light falls through a shadow: black scraps come off, and a little of the light goes home to the lamp
      case 'carve': { const k = (9 - h.at[2]) / 9, q = 0.42 + 0.13 * Math.sqrt(h.power); this.flash(Fx.Flare, h.at, 0.3 * k * q, 1.7 * k * q, 0.26, [3.0, 2.0, 1.0], { rot: Math.random() * 3 }); this.flash(Fx.Ring, h.at, 0.2 * k * q, 1.5 * k * q, 0.34, [1.6, 1.0, 0.5], { p0: 0.06 }); M.burst(Mote.Scrap, 3, h.at[0], h.at[1], h.at[2], 3 * k, 0.09 * k, 1.1, t, 0.02, 0.02, 0.05); M.burst(Mote.Home, h.power > 1.5 ? 2 : 1, h.at[0], h.at[1], h.at[2], 1.5 * k, 0.10, 1.6, t, ...gold); break; }
      case 'lit': { const k = (9 - h.at[2]) / 9; B.post.flash = Math.max(B.post.flash, 0.12); B.shake.power = Math.max(B.shake.power, 0.22); this.flash(Fx.Ring, h.at, 1.2 * k, 7 * k, 1.1, [2.0, 1.3, 0.6], { p0: 0.035 }); this.flash(Fx.Glow, h.at, 3 * k, 5 * k, 0.8, [0.42, 0.24, 0.09]); for (let i = 0; i < 5; i++) M.burst(Mote.Home, 16, h.at[0], h.at[1], h.at[2] + 4, 5 * k, 0.15, 2.3 + i * 0.25, t, ...gold, 2.2 * k); break; }
      case 'home': break;
      case 'fire': this.flash(Fx.Glow, h.at, h.heavy ? 1.6 : 0.9, h.heavy ? 3.2 : 1.6, 0.25, [0.9, 0.5, 0.3]); break;
    }
  }

  /** advance everything that moves by itself */
  step(real: number, w: World, c: Control, look: HandLook) {
    const dt = Math.min(real, 0.1), B = this.box; this.now += dt; const t = this.now, flow = w.flow;
    // scenery change: hurry, blink, arrive
    if (this.coming) { this.jobs.shift()?.(); if (this.go && !this.jobs.length && this.swap <= 0) { this.swap = 1; } }
    if (this.swap > 0) { const was = this.swap; this.swap -= dt / 1.5; if (was > 0.55 && this.swap <= 0.55 && this.coming) { this.use(this.coming, this.swapStage, true); this.coming = null; this.rush = 1; } B.post.fade = smoothstep(0, 0.42, this.swap) * smoothstep(1, 0.6, this.swap); if (this.swap <= 0) { this.swap = 0; B.post.fade = 0; } }
    if (this.rush > 0) this.rush = Math.max(0, this.rush - dt / 3.4);
    B.sheets.speed = lerp(this.cruise, 3.6, smoothstep(0, 0.5, this.rush) + (this.coming && this.go ? 0.35 : 0));
    const dog = w.boss instanceof Dog ? w.boss : (w.foes.find((f) => f instanceof Dog) as Dog | undefined); B.sheets.eclipse += ((dog && !dog.dying ? dog.swallowed : 0) - B.sheets.eclipse) * damp(dt, 0.35); B.sheets.gloom += (Math.max(w.darkness * 0.86, this.gloomTo) - B.sheets.gloom) * damp(dt, 0.3); if (this.closing) { B.sheets.script = Math.max(0, B.sheets.script - dt / 1.1); if (B.sheets.script <= 0) this.closing = false; } this.puppets.material.uniforms.uGloom.value = B.sheets.gloom;
    // the lamp of the shadow play follows its figure at leisure
    { const s = this.shade(w), L = B.sheets.lamp; if (s) { const q = s.lamp(), f = L.k < 0.02 ? 1 : damp(dt, 0.7); L.x += (q.x - L.x) * f; L.y += (q.y - L.y) * f; L.r += (q.r - L.r) * f; } L.k += ((s ? s.light : 0) - L.k) * damp(dt, 0.15); }
    // daybreak
    if (this.stage === 4) { const k = w.sky ? w.sky.got / w.sky.need * 0.62 : this.dawnTo ? 1 : 0; const q = Math.round(k * 24) / 24; if (q !== this.dayK) { this.dayK = q; B.sheets.setPalette(daybreak(q)); } B.sheets.dawn += ((this.dawnTo ? 0.42 : 0) - B.sheets.dawn) * damp(dt, 1.4); } else { this.dawnTo = 0; B.sheets.dawn = 0; }
    B.eye.x += (this.eyeWant.x - B.eye.x) * damp(dt, 0.12); B.eye.y += (this.eyeWant.y - B.eye.y) * damp(dt, 0.12);
    B.update(this.frozen ? 0 : dt * flow, t);
    const P = B.post; if (this.comfort < 1) { P.flash = Math.min(P.flash, 0.16); P.hurt = Math.min(P.hurt, 0.4); B.shake.power = Math.min(B.shake.power, 0.05); } P.hurt = Math.max(0, P.hurt - dt * 1.7); P.flash = Math.max(0, P.flash - P.flash * dt * 5 - dt * 0.05); P.focus += (w.crane.fold - P.focus) * damp(dt, 0.08);
    // the crane sits exactly on its hit point
    const K = this.crane; K.look = w.sight[0]; K.update(dt, w.crane.x, w.crane.y, 0.006); K.fold = w.crane.fold; K.glow = (0.62 + 0.38 * Math.max(0, w.lives) / w.maxLives) * (0.94 + 0.06 * Math.sin(t * 13)) * (1 + 1.6 * w.crane.fold) * (w.over ? 0.12 : 1); if (w.crane.inv > 0 && !w.over) K.glow *= 0.65 + 0.35 * Math.sin(t * 26);
    this.scout += clamp(this.scoutTo - this.scout, -dt / 0.9, dt / 1.2); this.motes.home.copy(K.pos);
    this.pose(dt, w, c, look);
    for (const f of this.flashes) { f.t += dt; f.rot += f.spin * dt; } this.flashes = this.flashes.filter((f) => f.t < f.T);
    for (const f of this.tracers) f.t += dt; this.tracers = this.tracers.filter((f) => f.t < f.T);
    for (const f of this.glows) f.t += dt; this.glows = this.glows.filter((f) => f.t < f.T);
    this.tipFlash = Math.max(0, this.tipFlash - dt * 7);
    if (w.focusing && Math.random() < dt * 60) { const a = Math.random() * 6.283, r = 2.2 + Math.random() * 1.6; this.motes.spawn(Mote.Home, K.pos.x + Math.cos(a) * r, K.pos.y + Math.sin(a) * r, 0, -Math.sin(a) * 2, Math.cos(a) * 2, 0, 0.07, 0.5, t, 2.0, 1.2, 0.5); }
    if (Math.random() < dt * 5) this.motes.spawn(Mote.Drift, (Math.random() - 0.5) * 34, (Math.random() - 0.5) * 16, -6 - Math.random() * 16, 0.3, 0.25, 1.4, 0.07, 6, t, 0.5, 0.36, 0.2);
  }

  private shade(w: World) { return w.shade ?? w.foes.find((f): f is Shade => f instanceof Shade); }

  /** the player's hand at the edge of the stage */
  private pose(dt: number, w: World, c: Control, look: HandLook) {
    const H = this.hand; let tau = 0.03;
    if (look.points) H.set(look.points); else { const p = look.pose === 'sword' ? 'sword' : look.pose === 'palm' ? 'palm' : look.pose === 'fist' ? 'fist' : 'gun'; if (p === 'gun') H.shape(SHAPES.fire, SHAPES.gun, clamp(c.hammer, 0, 1)); else H.shape(SHAPES[p], SHAPES[p], 0); tau = 0.05; }
    H.update(dt, tau); this.crane1 += (this.showCrane - this.crane1) * damp(dt, 0.22); this.showHand += ((look.seen > 0 && !this.sheathed ? 1 : 0) - this.showHand) * damp(dt, 0.18);
    // lean the barrel towards the sight; with a live hand only a little, it should stay your own
    const [sx, sy] = w.sight, J = H.joints, m = H.mirror, base = this.handBase, cur = Math.atan2(J[8][1] - J[5][1], (J[8][0] - J[5][0]) * m), want = Math.atan2(sy - base[1], sx - base[0]); let d = want - cur; d = Math.atan2(Math.sin(d), Math.cos(d)); this.lean += (clamp(d * (look.points ? 0.45 : 0.9), -0.75, 0.75) - this.lean) * damp(dt, 0.07);
  }

  render(w: World, c: Control, look: HandLook, out: THREE.WebGLRenderTarget | null = null) {
    const B = this.box, P = this.puppets, A = this.air, T = this.top, t = this.now, C = this.crane, hw = B.half.w;
    const shadow = this.shade(w); P.cuts(shadow ? shadow.cuts() : [], shadow ? shadow.lit : 0); P.begin(); for (const f of w.foes) f.draw(P, w.time);
    // hand
    const kick = this.hand.kick, hx = this.handBase[0] * hw / 8 + w.sight[0] * 0.10 + kick * 0.10, hy = this.handBase[1] - (1 - this.showHand) * 6.5 + w.sight[1] * 0.06 - kick * 0.12;
    if (this.showHand > 0.02) { P.group(null); this.hand.draw(P, hx, hy, this.handScale, this.lean + kick * 0.10 * -Math.sign(this.hand.mirror), paint(this.handHue, 0xffd27a, 1.3 + this.tipFlash, 0.3), Math.min(1, w.beads / 12 + this.tipFlash)); this.tip = [...this.hand.tip]; }
    P.flush(); const away = smoothstep(0, 1, this.scout), lit = this.crane1 * (1 - Math.min(1, away * 2.2)); { const z = -52 * away * away, k = (9 - z) / 9; this.craneAt.set(lerp(C.pos.x, 0.5 + 0.5 * Math.sin(t * 0.7), away) * k, (lerp(C.pos.y, 2.0 + 0.2 * Math.sin(t * 1.1), away) + 1.1 * Math.sin(Math.PI * away)) * k, z); } C.root.visible = this.crane1 > 0.02; C.apply(0.88 * this.crane1, this.craneAt);

    this.back.begin(); if (lit > 0.02) this.back.put(Fx.Glow, C.pos.x, C.pos.y + 0.1, 0, 2.1, 1.7, 0, 0.05 * C.glow * lit, 0.025 * C.glow * lit, 0.008 * lit, 1, 0.62 * lit); if (away > 0.05) this.back.put(Fx.Glow, this.craneAt.x, this.craneAt.y, this.craneAt.z, 5, 5, 0, 1.1 * away, 0.62 * away, 0.24 * away); this.back.flush();
    A.begin();
    for (const b of w.bullets.list) {
      const far = Math.max(0, -b.z), s = b.r * 1.16 * (1 + 0.55 * Math.min(1, far / 45)), a = Math.min(1, b.t * 7) * (b.z > 1 ? Math.max(0, 1 - (b.z - 1) / 4) : 1); A.put(b.kind, b.x, b.y, b.z, s, s, b.rot, b.ink[0] * 1.15, b.ink[1] * 1.15, b.ink[2] * 1.15, a, b.t);
      if (b.mark && b.z < 0) { const k = b.t / b.T; if (k > 0.42) { const x = b.tx + b.ox, y = b.ty + b.oy, d = Math.hypot(x - C.pos.x, y - C.pos.y), v = smoothstep(4.4, 1.4, d) * smoothstep(0.42, 0.62, k); if (v > 0.03) A.put(Fx.Marker, x, y, 0.02, b.r * 1.25, b.r * 1.25, 0, b.ink[0] * 0.75, b.ink[1] * 0.75, b.ink[2] * 0.75, v * 0.8, (k - 0.42) / 0.58); } }
    }
    for (const f of w.foes) if (!f.dying) for (const m of f.marks()) A.put(Fx.Marker, m.x, m.y, 0.02, m.r, m.r, t * 0.8, 1.5, 0.28, 0.16, 1, clamp(m.k, 0.15, 1));
    for (const f of this.flashes) if (!f.top) { const k = f.t / f.T, e = 1 - (1 - k) ** 3, s = lerp(f.a, f.b, e), v = (1 - k) ** 1.4; A.put(f.kind, f.x, f.y, f.z, s, s, f.rot, f.c[0] * v, f.c[1] * v, f.c[2] * v, v, lerp(f.p0, f.p1, k)); }
    for (const v of w.waves) { const k = v.r / v.R, a = (1 - k) ** 0.8, r = v.r / 0.9; A.put(Fx.Ring, v.x, v.y, 0.05, r, r, 0, 2.6 * a, 1.6 * a, 0.7 * a, 1, 0.05 + 0.03 * k); A.put(Fx.Shield, v.x, v.y, 0, r * 0.96, r * 0.96, 0, 1.0 * a, 0.62 * a, 0.28 * a, 1); }
    if (w.guide) { const q = w.guide, p = 0.7 + 0.3 * Math.sin(t * 4), kk = q.k; A.put(Fx.Glow, q.x, q.y, 0, q.r * 1.5, q.r * 1.5, 0, 0.30 * p, 0.17 * p, 0.06 * p); A.put(Fx.Ring, q.x, q.y, 0, q.r, q.r, 0, 1.6 * p, 1.05 * p, 0.45 * p, 1, 0.05); A.put(Fx.Arc, q.x, q.y, 0, q.r * 1.25, q.r * 1.25, 0, 2, 1.4, 0.6, 1, kk); for (let i = 0; i < 5; i++) { const an = t * 0.8 + i / 5 * 6.283; A.put(Fx.Blossom, q.x + Math.cos(an) * q.r, q.y + Math.sin(an) * q.r, 0, 0.17, 0.17, an, 1.4, 0.8, 0.3); } }
    // lamp: flame, energy, lives
    const x = C.pos.x, y = C.pos.y, g = C.glow * lit, life = w.over ? 0.35 : 0.72 + 0.28 * w.lives / w.maxLives, F = w.crane.fold;
    if (lit > 0.02) {
    A.put(Fx.Glow, x, y, 0.1, 1.0 + 1.2 * F, 1.0 + 1.2 * F, 0, 0.34 * g, 0.17 * g, 0.06 * g); A.put(Fx.Flame, x, y + 0.05, 0.4, 0.15 * life, 0.20 * life, 0, 1.5 * g, 0.75 * g, 0.25 * g, 1, 3); A.put(Fx.Ring, x, y, 0.4, 0.17, 0.17, 0, 0.9 * lit, 0.75 * lit, 0.5 * lit, 1, 0.10);
    const full = w.energy > 0.995, pulse = (full ? 0.75 + 0.25 * Math.sin(t * 7) : 0.55) * lit; A.put(Fx.Arc, x, y, 0.4, 1.18 - 0.42 * F, 1.18 - 0.42 * F, 0, (full ? 2.0 : 1.3) * pulse, (full ? 1.5 : 0.85) * pulse, (full ? 0.7 : 0.36) * pulse, 1, w.energy); if (w.focusing) A.put(Fx.Arc, x, y, 0.4, 1.0, 1.0, 0, 0.7, 1.1, 1.4, 1, w.gathered);
    for (let i = 0; i < w.lives; i++) { const a = -Math.PI / 2 + (i - (w.lives - 1) / 2) * 0.30, R = 1.42 - 0.42 * F; A.put(Fx.Flame, x + Math.cos(a) * R, y + Math.sin(a) * R, 0.35, 0.075, 0.105, 0, 1.3 * lit, 0.62 * lit, 0.2 * lit, 1, i * 3.1); } }
    A.flush();

    T.begin(); const [sx, sy] = w.sight, tx = this.tip[0], ty = this.tip[1];
    for (const f of this.flashes) if (f.top) { const k = f.t / f.T, s = lerp(f.a, f.b, 1 - (1 - k) ** 3), v = (1 - k) ** 1.4; T.put(f.kind, f.x, f.y, f.z, s, s, f.rot, f.c[0] * v, f.c[1] * v, f.c[2] * v, v, lerp(f.p0, f.p1, k)); }
    if (this.showHand > 0.3) { const q = 0.16 + 0.035 * w.beads + this.tipFlash * 0.4; T.put(Fx.Glow, tx, ty, 0.2, 0.30 + 0.05 * w.beads, 0.30 + 0.05 * w.beads, 0, 2.2 * q, 1.3 * q, 0.6 * q); for (let i = 0; i < w.beads; i++) { const a = t * 3.2 + i / 6 * 6.283; T.put(Fx.Glow, tx + Math.cos(a) * 0.44, ty + Math.sin(a) * 0.44, 0.2, 0.10, 0.10, 0, 1.9, 1.2, 0.55); } if (this.tipFlash > 0.05) T.put(Fx.Flare, tx, ty, 0.2, 0.5 + this.tipFlash * 0.7, 0.5 + this.tipFlash * 0.7, t * 9, 2 * this.tipFlash, 1.3 * this.tipFlash, 0.7 * this.tipFlash); }
    if (c.aimSeen && this.showSight > 0.02 && !this.pointing && !w.over) { const hot = !!w.locked || w.onShade, weak = w.locked ? w.locked.mult > 1.2 : w.onShade, col: Ink = weak ? [1.9, 1.0, 0.3] : hot ? [1.7, 0.62, 0.36] : [1.25, 1.15, 0.95]; if (w.blade.on) { T.put(Fx.Glow, sx, sy, 0, 0.5, 0.5, 0, 0.5, 0.9, 1.1); T.put(Fx.Arc, sx, sy, 0, 0.42, 0.42, 0, 0.6, 1.1, 1.3, 1, w.edge); } else T.put(Fx.Cross, sx, sy, 0, 0.52, 0.52, hot ? t * 0.7 : 0, col[0], col[1], col[2], 1, clamp(c.hammer, 0, 1) * 0.999 + w.beads * 2); }
    T.flush();

    const L = this.beams; L.begin(); for (const q of this.tracers) { const k = q.t / q.T, go = Math.min(1.02, k * 3.2), v = k < 0.3 ? 1 : (1 - (k - 0.3) / 0.7) ** 2; L.put(q.a, q.b, q.w * 1.5, q.w * (1 + (9 - q.b[2]) * 0.05), q.c[0] * v, q.c[1] * v, q.c[2] * v, go); }
    const tr = w.blade.trail; for (let i = 1; i < tr.length; i++) { const k = i / tr.length, v = k * k * clamp(w.blade.speed / 10, 0.15, 1); L.put([tr[i - 1].x, tr[i - 1].y, 0], [tr[i].x, tr[i].y, 0], 0.34 * k, 0.34 * k, 0.9 * v, 1.7 * v, 2.1 * v, 2); } L.flush(); this.motes.flush();

    // four lamps: the crane, the fingertip, and the two freshest explosions
    const G = this.glows, last = (i: number) => { const f = G[G.length - 1 - i]; if (!f) return undefined; const v = (1 - f.t / f.T) ** 1.5; return { x: f.x, y: f.y, z: f.z, r: f.c[0] * v, g: f.c[1] * v, b: f.c[2] * v, reach: f.reach }; }, lamp = g * (1 + 0.6 * B.sheets.gloom);
    const all = [{ x, y, z: 0.7, r: 1.5 * lamp, g: 0.78 * lamp, b: 0.3 * lamp, reach: 5 + 3 * B.sheets.gloom + 2 * F }, { x: tx, y: ty, z: 1, r: 1.5 * (0.15 + w.beads * 0.07 + this.tipFlash * 2.2) * this.showHand, g: 0.9 * (0.15 + w.beads * 0.07 + this.tipFlash * 2.2) * this.showHand, b: 0.45 * (0.15 + w.beads * 0.07 + this.tipFlash * 2.2) * this.showHand, reach: 4 + 9 * this.tipFlash * (0.3 + B.sheets.gloom) }]; const a0 = last(0), a1 = last(1); if (a0) all.push(a0); if (a1) all.push(a1); B.lights = all;
    B.render(out);
  }
}

/** Turns hands, or mouse and keys, into the same few intentions. */
import { HandPilot, type Hint, type Pose } from '../vision/hands';
import type { Tracker } from '../vision/tracker';
import type { V2 } from '../vision/handmath';
import type { Control } from './world';
import type { HandLook } from './view';

export interface Pad {
  readonly kind: 'hands' | 'mouse'; control: Control; look: HandLook;
  /** seconds since anything of the player was last seen */
  away: number;
  update(real: number): void;
  /** forget half-finished gestures, e.g. after a menu */
  settle(): void;
}
const blank = (): Control => ({ aim: [2, 0.5], aimSeen: false, shots: [], held: false, hammer: 1, blade: false, lamp: [-1.5, -1.6], lampSeen: false, fist: false, push: false });
export interface Half { w: number; h: number; }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class HandsPad implements Pad {
  readonly kind = 'hands' as const; control = blank(); look: HandLook = { points: null, pose: 'gun', seen: 0 }; away = 0; pilot = new HandPilot();
  /** every shot with the raw steering point, for zeroing the gun */
  onShot: ((point: V2) => void) | null = null;
  /** which hands may drive the menus */
  results = 0; light = 0.5; eye: V2 | null = null;
  private at = 0; private queue: V2[] = []; private aimLost = 9; private lampLost = 9; private pushing = 0; private eyeHome: V2 | null = null;
  constructor(public tracker: Tracker, private half: Half) { tracker.onResult = (r) => { this.pilot.latency = Math.min(0.09, tracker.stats.latency + 0.012); this.feed(r.hands, r.aspect, r.t, r.face); }; }

  /** one camera result; also the entrance for tests that replay recordings */
  feed(hands: Parameters<HandPilot['update']>[0], aspect: number, t: number, face: { x: number; y: number; eyes: number } | null = null) {
    const P = this.pilot; P.update(hands, aspect, t); this.at = performance.now(); this.results++;
    if (P.gun.fired) { this.queue.push([...P.gun.shotAim]); this.onShot?.([...P.shotPoint]); }
    if (face) { const e: V2 = [0.5 - face.x, 0.5 - face.y]; this.eyeHome ??= [...e]; for (const i of [0, 1] as const) this.eyeHome[i] += (e[i] - this.eyeHome[i]) * 0.004; this.eye = [e[0] - this.eyeHome[0], e[1] - this.eyeHome[1]]; }
  }
  /** unit screen → play plane; a little overshoot so that corners are reachable without stretching */
  plane(u: V2): V2 { return [(u[0] - 0.5) * 2 * this.half.w * 1.05, (0.5 - u[1]) * 2 * this.half.h * 1.05]; }
  settle() { this.queue.length = 0; this.pushing = 0; }

  update(real: number) {
    const c = this.control, P = this.pilot, g = P.gun, l = P.lamp, age = Math.min(0.05, (performance.now() - this.at) / 1000), stale = performance.now() - this.at > 700;
    // between two camera frames the hand keeps moving, so the crosshair does too
    const ahead = (p: V2, v: V2): V2 => { const s = clamp((Math.hypot(v[0], v[1]) - 0.25) / 0.9, 0, 1) * age; return [p[0] + v[0] * s, p[1] + v[1] * s]; };
    const aiming = !stale && g.seen && (g.pose === 'gun' || g.pose === 'sword'), carrying = !stale && l.seen;
    this.aimLost = aiming ? 0 : this.aimLost + real; this.lampLost = carrying ? 0 : this.lampLost + real; this.away = stale || (!g.seen && !l.seen) ? this.away + real : 0;
    if (aiming) c.aim = this.plane(ahead(g.aim, g.aimVel)); c.aimSeen = this.aimLost < 0.16;
    c.shots = this.queue.splice(0).map((u) => this.plane(u)) as [number, number][]; c.held = aiming && g.held; c.hammer = g.pose === 'gun' ? g.trigger.hammer : 1; c.blade = aiming && g.pose === 'sword';
    if (carrying) c.lamp = this.plane(ahead(l.pos, l.posVel)); c.lampSeen = this.lampLost < 0.35;
    // with one hand the crane trails behind the crosshair, and that hand also gathers and pushes
    if (!c.lampSeen) c.lamp = [c.aim[0] * 0.72, Math.min(1.6, c.aim[1] * 0.55 - 1.5)];
    c.fist = carrying ? l.pose === 'fist' : !c.lampSeen && !stale && g.seen && g.pose === 'fist';
    const palms = !stale && g.seen && g.pose === 'palm' && (carrying ? l.pose === 'palm' : !c.lampSeen); this.pushing = palms ? this.pushing + real : 0; c.push = this.pushing > 0.08;
    const G = P.tracks[P.gunSide]; this.look.points = g.seen && G.x ? G.x.pts : null; this.look.pose = g.pose === 'none' ? 'gun' : g.pose; this.look.seen = g.seen && !stale ? 1 : 0;
  }
  get hint(): Hint { return this.pilot.hint; }
}

export class MousePad implements Pad {
  readonly kind = 'mouse' as const; control = blank(); look: HandLook = { points: null, pose: 'gun', seen: 1 }; away = 0; /** has the player found the keys yet? */ steered = 0;
  private keys = new Set<string>(); private queue: [number, number][] = []; private down = false; private right = false; private touch: { id: number; x: number; y: number; lx: number; ly: number } | null = null; enabled = true;
  constructor(el: HTMLElement, private toPlane: (x: number, y: number) => [number, number], private half: Half) {
    const c = this.control; c.aimSeen = true; c.lampSeen = true;
    const at = (e: PointerEvent) => { c.aim = this.toPlane(e.clientX, e.clientY); };
    window.addEventListener('pointermove', (e) => { if (this.touch?.id === e.pointerId) { const [x, y] = this.toPlane(e.clientX, e.clientY); c.lamp = [this.touch.lx + (x - this.touch.x) * 1.35, this.touch.ly + (y - this.touch.y) * 1.35]; this.steered = 9; return; } at(e); });
    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return; e.preventDefault(); if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.42 && !this.touch) { const [x, y] = this.toPlane(e.clientX, e.clientY); this.touch = { id: e.pointerId, x, y, lx: c.lamp[0], ly: c.lamp[1] }; return; }
      at(e); if (e.button === 2) this.right = true; else if (e.button === 0) { this.queue.push([...c.aim]); this.down = true; }
    });
    const up = (e: PointerEvent) => { if (this.touch?.id === e.pointerId) { this.touch = null; return; } if (e.button === 2) this.right = false; else this.down = false; };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; this.keys.add(e.code); if (this.enabled && /^(Space|Arrow)/.test(e.code)) e.preventDefault(); });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code)); window.addEventListener('blur', () => { this.keys.clear(); this.down = this.right = false; });
  }
  settle() { this.queue.length = 0; this.down = this.right = false; }
  update(real: number) {
    const c = this.control, K = this.keys, has = (...k: string[]) => k.some((x) => K.has(x)); c.shots = this.queue.splice(0); c.held = this.down; c.hammer += ((this.down ? 0 : 1) - c.hammer) * (1 - Math.exp(-real / 0.03)); c.blade = this.right; c.fist = has('Space', 'ShiftLeft', 'ShiftRight'); c.push = has('KeyE', 'Enter');
    const dx = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0), dy = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0), l = Math.hypot(dx, dy); if (l) { const v = (c.fist ? 7 : 10.5) * real / l; c.lamp = [c.lamp[0] + dx * v, c.lamp[1] + dy * v]; this.steered += real; }
    c.lamp = [clamp(c.lamp[0], 0.6 - this.half.w, this.half.w - 0.6), clamp(c.lamp[1], 0.5 - this.half.h, this.half.h - 0.5)];
    this.look.pose = (c.push ? 'palm' : c.blade ? 'sword' : 'gun') as Pose;
  }
}

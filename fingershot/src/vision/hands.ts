/**
 * Two bare hands as a game controller.
 *
 *   gun hand   index finger = barrel, thumb = hammer. Aims and shoots.
 *              index + middle extended = sword fingers, a blade that cuts through bullets.
 *   lamp hand  open palm carries the lantern, a fist gathers light, opening it releases the light.
 *
 * This module is pure logic (no DOM, no camera), so it can be replayed against recordings.
 * Numbers were tuned on filmed virtual players with exact ground truth, see test/handlab.
 */
import { features, type HandFeatures, type RawHand, type V2 } from './handmath';
import { History, OneEuro, ease } from './filters';
import { ThumbTrigger, type TriggerState } from './trigger';

export type Pose = 'none' | 'gun' | 'sword' | 'palm' | 'fist';
export type Side = 'Left' | 'Right';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

/**
 * Instantaneous evidence for every pose, 0..1. A barrel aimed straight at the lens looks short and
 * bent, so the hand that is known to hold the gun gets the benefit of the doubt.
 */
export function judge(x: HandFeatures, armed = false): Record<Exclude<Pose, 'none'>, number> {
  const [, idx, mid, ring, pky] = x.ext;
  const outer = (ring + pky) / 2;
  const I = armed ? smooth(0.42, 0.72, idx) : smooth(0.62, 0.86, idx);
  const M = smooth(0.64, 0.88, mid), O = smooth(0.72, 0.9, outer);
  return {
    gun: Math.min(I, 1 - M),
    sword: Math.min(smooth(0.66, 0.86, idx), M, 1 - O),
    palm: Math.min(smooth(0.7, 0.86, idx), M, O),
    fist: Math.min(1 - I, 1 - M),
  };
}

/** one physical hand followed through time */
class Track {
  seen = false;
  /** seconds since the hand was last seen */
  lost = 99;
  pose: Pose = 'none';
  poseFor = 0;
  confidence = 0;
  x: HandFeatures | null = null;
  scale = 0;
  /** steering point in metres relative to the optical axis */
  point: V2 = [0, 0];
  vel: V2 = [0, 0];
  speed = 0;
  private cand: Pose = 'none';
  private candFor = 0;
  private filter = new OneEuro(1.1, 26, 3);
  private last = 0;
  constructor(public side: Side) {}

  setCalm(calm: number) {
    // 0 = razor sharp, 1 = very steady
    this.filter.minCutoff = 1.9 - 1.3 * calm;
    this.filter.beta = 34 - 20 * calm;
  }

  see(raw: RawHand, aspect: number, t: number, armed: boolean, pick: (x: HandFeatures) => V2, dwell: (from: Pose, to: Pose) => number) {
    const x = features(raw, aspect);
    const fresh = this.lost > 0.35;
    const dt = fresh ? 1 / 30 : clamp(t - this.last, 1e-3, 0.2);
    // distance to the camera changes slowly; its per-frame estimate is noisy
    this.scale = fresh || !this.scale ? x.scale : this.scale + (x.scale - this.scale) * ease(dt, 1.1);
    const p = pick(x), k = x.scale / this.scale;
    if (fresh) { this.filter.reset(); this.pose = 'none'; this.cand = 'none'; this.candFor = 0; this.poseFor = 0; }
    this.point = this.filter.push([p[0] * k, p[1] * k], t) as V2;
    this.vel = [this.filter.velocity[0] ?? 0, this.filter.velocity[1] ?? 0];
    this.speed = Math.hypot(this.vel[0], this.vel[1]);

    const e = judge(x, armed);
    let best: Pose = 'none', score = 0.3;
    for (const n of ['gun', 'sword', 'palm', 'fist'] as const) if (e[n] > score) { best = n; score = e[n]; }
    this.confidence += ((best === this.pose ? score : 0) - this.confidence) * ease(dt, 0.12);
    this.poseFor += dt;
    if (best === this.pose || best === 'none') { this.candFor = 0; this.cand = this.pose; }
    else {
      this.candFor = best === this.cand ? this.candFor + dt : dt;
      this.cand = best;
      if (this.pose === 'none' || this.candFor >= dwell(this.pose, best)) { this.pose = best; this.poseFor = 0; this.candFor = 0; }
    }
    this.x = x; this.seen = true; this.lost = 0; this.last = t;
  }
  miss(dt: number) { this.seen = false; this.lost += dt; if (this.lost > 0.35) { this.pose = 'none'; this.confidence = 0; } }
}

/**
 * Maps hand travel (metres) onto the unit screen. Pushing past an edge drags the window along like
 * a mouse at the end of its pad. The drag is elastic: a quick overshoot springs back, while an arm
 * that really has sunk or wandered slowly moves its home with it.
 */
export class Reach {
  origin: V2 = [0, 0];
  gain: V2;
  private home: V2 = [0, 0];
  private armed = false;
  constructor(public width: number, public height: number, private slack = 0.07) { this.gain = [1 / width, -1 / height]; }
  get ready() { return this.armed; }
  centre(p: V2, at: V2 = [0.5, 0.5]) {
    this.set([p[0] - (at[0] - 0.5) / this.gain[0], p[1] - (at[1] - 0.5) / this.gain[1]]);
  }
  set(origin: V2, gain: V2 = this.gain) { this.gain = [...gain]; this.origin = [...origin]; this.home = [...origin]; this.armed = true; }
  clear() { this.armed = false; }
  map(p: V2, dt = 0): V2 {
    if (!this.armed) this.centre(p);
    const out: V2 = [0, 0];
    for (let i = 0; i < 2; i++) {
      let v = 0.5 + (p[i] - this.origin[i]) * this.gain[i];
      const lo = -this.slack, hi = 1 + this.slack;
      if (dt > 0) {
        if (v < lo || v > hi) {
          const over = v < lo ? v - lo : v - hi;
          this.origin[i] += (over / this.gain[i]) * ease(dt, 0.06);
          this.home[i] += (this.origin[i] - this.home[i]) * ease(dt, 1.6);
        } else this.origin[i] += (this.home[i] - this.origin[i]) * ease(dt, 0.9);
      }
      out[i] = clamp(v, lo, hi);
    }
    return out;
  }
}

/** "zeroing the gun": learns this player's own reach from a handful of shots at known targets */
export class Calibration {
  samples: { p: V2; at: V2 }[] = [];
  add(p: V2, at: V2) { this.samples.push({ p: [...p], at: [...at] }); }
  reset() { this.samples.length = 0; }
  apply(r: Reach): { error: number } {
    const n = this.samples.length;
    if (!n) return { error: 1 };
    const gain: V2 = [...r.gain], origin: V2 = [...r.origin];
    for (let k = 0; k < 2; k++) {
      const mp = this.samples.reduce((s, q) => s + q.p[k], 0) / n, ma = this.samples.reduce((s, q) => s + q.at[k], 0) / n;
      let num = 0, den = 0;
      for (const q of this.samples) { num += (q.p[k] - mp) * (q.at[k] - ma); den += (q.p[k] - mp) ** 2; }
      const prior = k === 0 ? 1 / r.width : -1 / r.height;
      const w = 0.0011; // ridge towards the default reach: two sloppy shots must not wreck the aim
      const g = (num + prior * w) / (den + w);
      gain[k] = Math.sign(prior) * clamp(Math.abs(g), Math.abs(prior) * 0.55, Math.abs(prior) * 1.9);
      origin[k] = mp - (ma - 0.5) / gain[k];
    }
    r.set(origin, gain);
    const error = this.samples.reduce((s, q) => {
      const a = r.map(q.p); return s + Math.hypot(a[0] - q.at[0], (a[1] - q.at[1]) * 0.5625);
    }, 0) / n;
    return { error };
  }
}

export interface GunState {
  seen: boolean;
  pose: Pose;
  /** screen coordinates, 0..1 from the top-left */
  aim: V2;
  aimVel: V2;
  /** aim just before the thumb moved: where the player really pointed when deciding to shoot */
  shotAim: V2;
  trigger: TriggerState;
  fired: boolean;
  held: boolean;
  roll: number;
  /** 0..1, how well the camera sees this hand */
  quality: number;
}
export interface LampState {
  seen: boolean;
  pose: Pose;
  /** play-field coordinates, 0..1 from the top-left */
  pos: V2;
  posVel: V2;
  quality: number;
}
export type Hint = 'none' | 'show-hands' | 'raise-muzzle' | 'too-close' | 'too-far' | 'hands-apart' | 'back-in-frame';
export type TriggerMode = 'thumb' | 'auto';

export class HandPilot {
  gunSide: Side = 'Right';
  mode: TriggerMode = 'thumb';
  gunReach = new Reach(0.175, 0.105);
  lampReach = new Reach(0.17, 0.115, 0.03);
  calibration = new Calibration();
  gun: GunState = {
    seen: false, pose: 'none', aim: [0.5, 0.5], aimVel: [0, 0], shotAim: [0.5, 0.5], fired: false, held: false, roll: 0, quality: 0,
    trigger: { hammer: 1, pressed: false, fired: false, onset: 0, cockedFor: 0 },
  };
  lamp: LampState = { seen: false, pose: 'none', pos: [0.3, 0.6], posVel: [0, 0], quality: 0 };
  hint: Hint = 'none';
  hands = 0;
  /** seconds between capture and use, for prediction */
  latency = 0.05;
  tracks: Record<Side, Track> = { Left: new Track('Left'), Right: new Track('Right') };
  private thumb = new ThumbTrigger();
  private past = new History<number[]>(0.6);
  private rawPast = new History<number[]>(0.6);
  private lastT = -1;
  private idxAvg = 0.9;
  private idxLast = 0.9;
  private good = 0;
  private lampGood = 0;
  private swapFor = 0;

  setSteadiness(v: number) { this.tracks.Left.setCalm(v); this.tracks.Right.setCalm(v); }
  setSensitivity(v: number) { this.thumb.sensitivity = v; }
  /** steering point of the gun hand at the time of the last shot, for calibration */
  get shotPoint(): V2 { return (this.rawPast.at(this.gun.trigger.onset - 0.02) ?? this.tracks[this.gunSide].point) as V2; }
  recentre() { this.gunReach.clear(); this.lampReach.clear(); }

  private assign(raw: RawHand[]): Record<Side, RawHand | null> {
    const out: Record<Side, RawHand | null> = { Left: null, Right: null };
    const at = (h: RawHand): V2 => [0.5 - h.lm[27], 0.5 - h.lm[28]];
    const cost = (h: RawHand, side: Side) => {
      const tr = this.tracks[side], p = at(h);
      let c = h.side === side ? 0 : 0.34 * h.score;
      if (tr.x && tr.lost < 0.5) {
        const q: V2 = [tr.x.pts[9][0] * tr.x.scale, tr.x.pts[9][1] * tr.x.scale];
        c += Math.min(0.5, Math.hypot(p[0] - q[0], p[1] - q[1]));
      }
      return c;
    };
    const hs = [...raw].sort((a, b) => b.score - a.score).slice(0, 2);
    if (hs.length === 1) {
      const side: Side = cost(hs[0], 'Left') < cost(hs[0], 'Right') ? 'Left' : 'Right';
      out[side] = hs[0];
    } else if (hs.length === 2) {
      const direct = cost(hs[0], 'Left') + cost(hs[1], 'Right'), cross = cost(hs[0], 'Right') + cost(hs[1], 'Left');
      const [l, r] = direct < cross ? [hs[0], hs[1]] : [hs[1], hs[0]];
      // the same hand reported twice: keep the better one
      const a = at(l), b = at(r);
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.06) { const keep = l.score > r.score ? l : r; out[keep.side] = keep; } else { out.Left = l; out.Right = r; }
    }
    return out;
  }

  update(raw: RawHand[], aspect: number, t: number) {
    const dt = this.lastT < 0 ? 1 / 30 : clamp(t - this.lastT, 1e-3, 0.25);
    this.lastT = t;
    const got = this.assign(raw);
    this.hands = (got.Left ? 1 : 0) + (got.Right ? 1 : 0);
    const gs = this.gunSide, ls: Side = gs === 'Right' ? 'Left' : 'Right';
    const G = this.tracks[gs], L = this.tracks[ls];

    // pointing uses the index finger, carrying uses the palm
    const barrel = (x: HandFeatures): V2 => {
      const m = (i: 0 | 1) => (x.pts[5][i] + x.pts[6][i] + x.pts[7][i] + x.pts[8][i]) / 4;
      return [0.6 * x.tip[0] + 0.4 * m(0), 0.6 * x.tip[1] + 0.4 * m(1)];
    };
    if (got[gs]) G.see(got[gs]!, aspect, t, true, barrel, (from, to) => (from === 'gun' ? (to === 'sword' ? 0.12 : 0.2) : to === 'gun' ? 0.07 : 0.11)); else G.miss(dt);
    if (got[ls]) L.see(got[ls]!, aspect, t, false, (x) => x.palm, () => 0.075); else L.miss(dt);

    this.updateGun(G, L, t, dt);
    this.updateLamp(L, dt);
    this.updateHint(G, L, dt);
  }

  private updateGun(G: Track, L: Track, t: number, dt: number) {
    const g = this.gun;
    g.fired = false; g.trigger.fired = false;
    g.seen = G.lost < 0.35;
    if (!G.seen || !G.x) {
      this.good += (0 - this.good) * ease(dt, 0.4); g.quality = this.good;
      if (!g.seen) { g.pose = 'none'; g.held = false; g.aimVel = [0, 0]; this.thumb.reset(); }
      return;
    }
    const x = G.x;
    g.pose = G.pose; g.roll = x.roll;
    const a = this.gunReach.map(G.point, G.pose === 'gun' || G.pose === 'sword' ? dt : 0);
    const go = smooth(0.04, 0.16, G.speed) * clamp(this.latency, 0.02, 0.075);
    g.aimVel = [G.vel[0] * this.gunReach.gain[0], G.vel[1] * this.gunReach.gain[1]];
    g.aim = [clamp(a[0] + g.aimVel[0] * go, -0.05, 1.05), clamp(a[1] + g.aimVel[1] * go, -0.05, 1.05)];
    this.past.push(t, g.aim); this.rawPast.push(t, G.point);

    // how much is this frame's hand to be believed?
    this.idxAvg += (x.ext[1] - this.idxAvg) * ease(dt, 0.08);
    let gap = 1;
    if (L.seen && L.x) for (const i of [0, 4, 8, 9, 12, 20]) for (const j of [4, 5, 8]) gap = Math.min(gap, Math.hypot(L.x.pts[i][0] - x.pts[j][0], L.x.pts[i][1] - x.pts[j][1]));
    const glitch = Math.abs(x.ext[1] - this.idxLast) > 0.18 ? 0.3 : 1;
    this.idxLast = x.ext[1];
    const trust = smooth(0.5, 0.84, Math.min(this.idxAvg, x.ext[1] + 0.06)) * smooth(0.005, 0.05, gap) * glitch;
    this.good += (smooth(0.6, 0.9, this.idxAvg) * smooth(0.004, 0.03, gap) - this.good) * ease(dt, 0.5);
    g.quality = this.good;

    if (G.pose === 'gun') {
      const s = this.thumb.push(x.thumb, t, G.speed, trust);
      g.trigger = s;
      if (this.mode === 'auto') { g.fired = G.poseFor < dt * 1.5; g.held = true; }
      else { g.fired = s.fired; g.held = s.pressed; }
      if (s.fired) g.shotAim = (this.past.at(s.onset - 0.01) as V2) ?? g.aim;
    } else { this.thumb.reset(); g.held = false; g.trigger = this.thumb.state; }
  }

  private updateLamp(L: Track, dt: number) {
    const l = this.lamp;
    l.seen = L.lost < 0.5;
    this.lampGood += ((L.seen ? 1 : 0) - this.lampGood) * ease(dt, 0.4);
    l.quality = this.lampGood;
    if (!L.seen) { if (!l.seen) { l.pose = 'none'; l.posVel = [0, 0]; } return; }
    l.pose = L.pose;
    const a = this.lampReach.map(L.point, dt);
    const go = smooth(0.03, 0.14, L.speed) * clamp(this.latency, 0.02, 0.075);
    l.posVel = [L.vel[0] * this.lampReach.gain[0], L.vel[1] * this.lampReach.gain[1]];
    l.pos = [clamp(a[0] + l.posVel[0] * go, 0, 1), clamp(a[1] + l.posVel[1] * go, 0, 1)];
  }

  private flat = 0;
  private updateHint(G: Track, L: Track, dt: number) {
    let h: Hint = 'none';
    // image height per metre: 1.2 / distance for a common webcam
    const near = Math.max(G.seen ? G.scale : 0, L.seen ? L.scale : 0);
    this.flat += ((G.seen && G.pose !== 'palm' && G.pose !== 'fist' && this.idxAvg < 0.76 ? 1 : 0) - this.flat) * ease(dt, 0.7);
    const edge = (tr: Track) => tr.seen && tr.x && [0, 5, 9, 17].some((i) => Math.abs(tr.x!.pts[i][1] * tr.x!.scale) > 0.5);
    if (G.lost > 1 && L.lost > 1) h = 'show-hands';
    else if (near > 7.5) h = 'too-close';
    else if (near > 0 && near < 1.05) h = 'too-far';
    else if (edge(G) || edge(L)) h = 'back-in-frame';
    else if (this.flat > 0.6) h = 'raise-muzzle';
    this.hint = h;
  }

  /** let whichever hand makes a gun be the gun; used while the player is getting ready */
  autoRole(dt: number): boolean {
    const other: Side = this.gunSide === 'Right' ? 'Left' : 'Right';
    const G = this.tracks[this.gunSide], O = this.tracks[other];
    const wants = O.seen && O.pose === 'gun' && (!G.seen || G.pose === 'palm' || G.pose === 'fist' || G.pose === 'none');
    this.swapFor = wants ? this.swapFor + dt : 0;
    if (this.swapFor > 0.7) { this.gunSide = other; this.recentre(); this.thumb.reset(); this.swapFor = 0; return true; }
    return false;
  }
}

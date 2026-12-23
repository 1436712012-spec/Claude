import { smoothstep, clamp } from '../core/math.js';
import { SH } from '../gfx/shapes.js';

const TAU = Math.PI * 2;
const BEAM_LEN = 1100;
const HALF = 0.13; // cone half-angle (rad)

/**
 * Night combat: how dark it is, the tank's searchlight, and how visible each aircraft is.
 * Visibility (e.vis 0..1) drives both rendering (unlit planes are dark silhouettes) and targeting
 * (auto weapons and the auto gunner only engage what they can see). Being caught in the searchlight
 * or under a flare marks a plane as "spotted": +25% damage taken.
 */
export class Night {
  constructor() { this.k = 0; this.ang = 1.2; this.lock = null; this.sweep = 0; this.on = 0; this.len = BEAM_LEN; this.beamK = 0; }

  static darkness(phase) { return smoothstep(0.28, 0.42, phase) * (1 - smoothstep(0.86, 0.96, phase)); }

  lamp(w) { return w.tank.T(-14, 70); }

  inCone(w, x, y) {
    const p = this.lamp(w), dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    if (d > this.len || d < 1) return false;
    let da = Math.atan2(dy, dx) - this.ang;
    while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    return Math.abs(da) < HALF + 18 / d;
  }

  update(w, dt) {
    const day = w.arms.by.flare && w.arms.by.flare.day; // an artificial sun pushes the night back
    this.k = Night.darkness(w.skyPhase) * (1 - 0.85 * (day ? day.k : 0));
    const wx = w.weather;
    const sk = w.tank.sk, lance = !!(sk && sk.id === 'lance' && sk.t > 0 && !w.tank.dead); // 烛龙: the beam becomes a weapon
    this.lance = lance;
    this.len = lance ? 1350 : BEAM_LEN * (1 - 0.3 * wx.rain); // rain swallows the beam
    this.beamK = Math.max(this.k, wx.sand * 0.75, wx.rain * 0.6); // the cone shows in dust and rain even before full night
    this.rimK = Math.max(this.k, wx.sand * 0.8);
    this.on += (((this.k > 0.12 || wx.sand > 0.35 || lance) && !w.tank.dead ? 1 : 0) - this.on) * Math.min(1, dt * (lance ? 10 : 3));
    const t = w.tank, p = this.lamp(w);
    // --- aim the searchlight ---
    let want;
    const manual = w.ctrl === 'manual';
    if (manual) want = Math.atan2(t.aimY - p.y, t.aimX - p.x);
    else {
      if (this.lock && (this.lock.state === 'dying' || !w.enemies.includes(this.lock) || Math.hypot(this.lock.x - p.x, this.lock.y - p.y) > this.len)) this.lock = null;
      if (!this.lock) {
        // pick up whatever the sweeping beam touches, preferring bombers
        for (const e of w.enemies) if (e.state !== 'dying' && this.inCone(w, e.x, e.y) && (!this.lock || e.kind === 'bomber')) this.lock = e;
      }
      if (this.lock) want = Math.atan2(this.lock.y - p.y, this.lock.x - p.x);
      else { this.sweep += dt * 0.9; want = Math.PI / 2 + Math.sin(this.sweep) * 1.15; }
    }
    want = clamp(want < -Math.PI / 2 ? want + TAU : want, 0.08, Math.PI - 0.08);
    let d = want - this.ang; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
    this.ang += d * Math.min(1, dt * (manual ? 14 : this.lance ? 8 : 5));

    // --- visibility for every aircraft ---
    const flares = w.arms.by.flare ? w.arms.by.flare.flares : [];
    const lights = w.fx.lights, lr = 0.7 * (1 - 0.25 * wx.rain), tx = w.tank.x;
    const tracers = wx.rain > 0.3 ? w.tracers : null;
    for (const e of w.enemies) {
      let v = 0;
      e.spot = Math.max(0, (e.spot || 0) - dt);
      if (e.blind > 0) e.blind -= dt;
      if (this.on > 0.5 && this.inCone(w, e.x, e.y)) { v = 1; e.spot = 0.6; }
      for (const f of flares) if (Math.hypot(e.x - f.x, e.y - f.y) < f.r) { v = 1; e.spot = Math.max(e.spot, 0.4); }
      if (wx.reveal > 0) { v = 1; e.spot = Math.max(e.spot, 0.3); } // lightning: the whole sky is exposed
      if (tracers) for (const b of tracers) if (Math.abs(b.x - e.x) < 90 && Math.abs(b.y - e.y) < 90) { v = Math.max(v, 0.9); e.spot = Math.max(e.spot, 0.25); break; }
      for (const L of lights) {
        const r = L.r * lr, dd = Math.hypot(e.x - L.x, e.y - L.y);
        if (dd < r) v = Math.max(v, Math.min(1, (L.i * (L.life / L.max)) / 3) * (1 - dd / r));
      }
      if (e.state === 'dying' || e.alwaysSeen) v = 1;
      if (e.hp < e.maxHp * 0.35) v = Math.max(v, 0.55);
      if (e.inCloud > 0) v = Math.max(v, 0.5);
      if (e.stun > 0) v = Math.max(v, 0.7);
      if (!e.dark) v = Math.max(v, 0.3); // ordinary planes keep their running lights on
      const target = Math.max(v, 1 - Math.max(this.k, wx.hide(Math.abs(e.x - tx))));
      e.vis = e.vis === undefined ? target : e.vis + (target - e.vis) * Math.min(1, dt * (target > e.vis ? 12 : 2.5));
    }
  }

  lights(w, out) {
    if (this.on < 0.05) return;
    const p = this.lamp(w), c = Math.cos(this.ang), s = Math.sin(this.ang);
    const i = 1.6 * this.on * (0.4 + 0.6 * this.beamK);
    out.push({ x: p.x + c * 380, y: p.y + s * 380, z: 60, r: 300, col: [0.75, 0.9, 1], i });
    out.push({ x: p.x + c * 760, y: p.y + s * 760, z: 60, r: 340, col: [0.75, 0.9, 1], i: i * 0.8 });
  }

  draw(w, L0, LA) {
    const t = w.tank;
    if (t.dead) return;
    const p = this.lamp(w);
    // lamp housing on the turret
    L0.rbox(p.x, p.y, 6, 4.5, this.ang, 2.5, [0.14, 0.16, 0.24, 1], 2.5, 0, 0);
    if (this.on < 0.05) return;
    const k = this.on * (0.35 + 0.65 * this.beamK);
    const c = Math.cos(this.ang), s = Math.sin(this.ang);
    // volumetric cone: a soft additive triangle, apex at the lamp
    const L = this.len, hw = Math.tan(HALF) * L;
    const cx = p.x + c * L / 2, cy = p.y + s * L / 2;
    const rot = Math.atan2(-s, -c) - Math.PI / 2;
    LA.push(cx, cy, hw, L / 2, rot, 0, SH.TRI, 40, 0.55, 0.75, 1, 1, 0.12 * k, 3, 0, 0);
    LA.push(cx + c * L * 0.1, cy + s * L * 0.1, hw * 0.45, L * 0.4, rot, 0, SH.TRI, 16, 0.8, 0.9, 1, 1, 0.14 * k, 3, 0, 0);
    LA.glowLine(p.x, p.y, p.x + c * L * 0.85, p.y + s * L * 0.85, 1, 6, [0.8, 0.92, 1, 1], 0.18 * k);
    LA.glowDot(p.x + c * 5, p.y + s * 5, 5, 16, [0.9, 0.95, 1, 1], 3.2 * this.on);
  }

  /** after an aircraft has been drawn: dim it to a silhouette when it is in the dark */
  shade(e, L0, n0, LA, nA) {
    const v = e.vis === undefined ? 1 : e.vis;
    if (v > 0.98) return;
    const body = 0.08 + 0.92 * v, glow = e.dark ? v * v : 0.25 + 0.75 * v;
    for (let i = n0; i < L0.n; i++) { const o = i * 16; L0.a[o + 8] *= body; L0.a[o + 9] *= body; L0.a[o + 10] *= body; L0.a[o + 12] *= body; }
    for (let i = nA; i < LA.n; i++) LA.a[i * 16 + 12] *= glow;
    // faint red rim so a hidden plane is never completely invisible
    LA.glowDot(e.x, e.y, e.r * 0.9, e.r * 0.5, [0.7, 0.08, 0.2, 1], 0.22 * (1 - v) * (this.rimK || this.k));
  }
}

/** aircraft the auto systems are allowed to engage */
export const seen = (e) => e.state !== 'dying' && (e.vis === undefined || e.vis > 0.32);
/** looking into the artificial sun: cannot aim, bomb or shoot */
export const dazzled = (e) => e.blind > 0;

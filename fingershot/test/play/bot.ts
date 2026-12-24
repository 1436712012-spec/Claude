/** A stand-in player with human limits: finite speed, shaky aim, reaction time. Used to balance the game and to pose for photographs. */
import type { Control, Target, World } from '../../src/game/world';

export interface Skill { /** share of bullets that go unnoticed, error of the landing point */ blind?: number; aimSpeed: number; shake: number; tap: number; crane: number; react: number; charge: number; useFist: boolean; usePush: boolean; }
export const SKILLS: Record<string, Skill> = {
  still: { aimSpeed: 14, shake: 0.27, tap: 2.6, crane: 0, react: 9, charge: 0.25, useFist: false, usePush: false },
  novice: { aimSpeed: 9, shake: 0.42, tap: 1.8, crane: 4.6, react: 0.34, blind: 0.45, charge: 0, useFist: false, usePush: false },
  average: { aimSpeed: 14, shake: 0.27, tap: 2.6, crane: 7, react: 0.22, blind: 0.25, charge: 0.25, useFist: true, usePush: true },
  good: { aimSpeed: 22, shake: 0.15, tap: 3.6, crane: 10, react: 0.13, blind: 0.08, charge: 0.4, useFist: true, usePush: true },
};
export class Bot {
  c: Control = { aim: [2, 1], aimSeen: true, shots: [], held: false, hammer: 1, blade: false, lamp: [-1.5, -1.5], lampSeen: true, fist: false, push: false };
  private t = 0; private next = 1; private fistFor = 0; private hold = 0; private goal: [number, number] = [-1.5, -1.5]; private think = 0; private seed = 5; private waitCharge = 0; private rest = 0;
  constructor(public skill: Skill) {}
  private rnd() { return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; }

  /** how bad it would be to stand at (x, y) during the next second */
  private danger(w: World, x: number, y: number) {
    let d = 0; for (const b of w.bullets.list) { if (b.z > 0.2) continue; const left = b.T - b.t; if (left > 1.15) continue; const h = Math.abs(Math.sin(b.ox * 127.1 + b.oy * 311.7 + b.T * 74.7)) , bl = this.skill.blind ?? 0; if (h < bl) continue; const r = Math.hypot(b.tx + b.ox - x + (h - 0.6) * bl, b.ty + b.oy - y + (0.6 - h) * bl), safe = b.r * 0.7 + 0.42; if (r < safe) d += (safe - r) / safe * (2.4 - left) * 3; else if (r < safe + 0.4) d += 0.12 * (1.2 - left); }
    for (const f of w.foes) if (!f.dying) for (const m of f.marks()) { const r = Math.hypot(m.x - x, m.y - y); if (r < m.r + 0.7) d += (1 + (m.r + 0.7 - r)) * m.k * 4; }
    return d + Math.hypot(x + 0.5, y + 1.2) * 0.012;
  }
  update(dt: number, w: World): Control {
    const c = this.c, s = this.skill; this.t += dt; c.shots = []; c.push = false;
    // right hand
    let best: Target | null = null, score = 1e9; const T: Target[] = []; for (const f of w.foes) if (!f.dying && f.solid && f.z < 0) f.targets(T);
    const e = w.eye, see = (q: { x: number; y: number; z: number }): [number, number] => { const k = 9 / (9 - q.z); return [e.x + (q.x - e.x) * k, e.y + (q.y - e.y) * k]; }; // aims at what it sees, wherever its head is
    for (const t of T) { const [px, py] = see(t); if (Math.abs(px) > 8 || Math.abs(py) > 4.5) continue; const v = Math.hypot(px - c.aim[0], py - c.aim[1]) - t.mult * 1.6 + (t.foe.guard(t, 0) <= 0 ? 6 : 0) + (9 - t.z) * 0.02; if (v < score) { score = v; best = t; } }
    let tx = 0.5, ty = 1.4; if (best) [tx, ty] = see(best); else if (w.shade) { const R = w.shade.rounds(), q = R[Math.floor(this.t * 0.8) % R.length], k = w.shade.k, [cx, cy] = see({ x: q.x * k, y: q.y * k, z: w.shade.z }), c = { x: cx, y: cy, r: q.r }; tx = c.x + 0.6 * c.r * Math.sin(this.t * 2.3); ty = c.y + 0.6 * c.r * Math.cos(this.t * 1.7); }
    tx += Math.sin(this.t * 5.1) * s.shake; ty += Math.cos(this.t * 4.3) * s.shake; const dx = tx - c.aim[0], dy = ty - c.aim[1], d = Math.hypot(dx, dy), v = Math.min(d, s.aimSpeed * dt * Math.min(1, d / 1.2 + 0.15)); if (d > 1e-4) c.aim = [c.aim[0] + dx / d * v, c.aim[1] + dy / d * v];
    const on = (!!best && d < 0.9) || (!best && !!w.shade && w.onShade); if (!on) this.waitCharge = 0;
    this.hold -= dt; if (this.hold <= 0) c.held = false; this.next -= dt; c.hammer = c.held ? 0 : Math.min(1, c.hammer + dt * 8);
    if (on && this.next <= 0) { if (this.waitCharge === 0 && this.rnd() < s.charge) this.waitCharge = 1.3 + this.rnd() * 0.5; if (this.waitCharge > 0) { this.waitCharge -= dt; if (this.waitCharge > 0) this.next = 0; else { c.shots = [[...c.aim]]; this.next = 0.45; c.hammer = 0; this.waitCharge = 0; } } else { c.shots = [[...c.aim]]; c.held = true; c.hammer = 0; const long = this.rnd() < 0.35; this.hold = long ? 0.9 : 0.09; this.next = (long ? 1.0 : 1 / s.tap) * (0.8 + 0.4 * this.rnd()); } }
    // left hand
    this.think -= dt; if (this.think <= 0) { this.think = s.react; const [x0, y0] = [w.crane.x, w.crane.y]; let b = this.danger(w, x0, y0) - 0.15, g: [number, number] = [x0, y0]; for (let i = 0; i < 26; i++) { const a = this.rnd() * 6.283, r = 0.4 + this.rnd() * 3.2, x = Math.max(-6.8, Math.min(6.8, x0 + Math.cos(a) * r)), y = Math.max(-3.6, Math.min(2.4, y0 + Math.sin(a) * r)), q = this.danger(w, x, y) + r * 0.05; if (q < b) { b = q; g = [x, y]; } } this.goal = g; if (s.useFist && b > 2.2 && w.energy > 0.3 && this.fistFor <= 0) this.fistFor = 0.55; if (s.usePush && w.energy >= 0.995 && (w.boss || w.foes.length > 4)) c.push = true; if (w.sky?.open) c.push = this.t % 2 < 1.4; }
    if (w.energy >= 0.995 && s.usePush && (w.boss || w.sky?.open)) c.push = true;
    this.fistFor -= dt; c.fist = this.fistFor > 0; const lx = this.goal[0] - c.lamp[0], ly = this.goal[1] - c.lamp[1], l = Math.hypot(lx, ly), q = Math.min(l, s.crane * dt); if (l > 1e-4) c.lamp = [c.lamp[0] + lx / l * q, c.lamp[1] + ly / l * q];
    this.rest += dt; return c;
  }
}

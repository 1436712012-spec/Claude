import { SH } from '../gfx/shapes.js';
import { rgba } from '../core/math.js';
import { hurtTank } from './combat.js';
import { dazzled } from './night.js';

const rr = (a, b) => a + (b - a) * Math.random();
const HULL = rgba(0x170f22), HULL2 = rgba(0x2a1d3c), RIB = rgba(0x35274d), GOND = rgba(0x1c1628), METAL = rgba(0x3a4260);

// part layout in hull-local coordinates (x forward when dir = +1, y up)
const PARTS = [
  { id: 'engA', name: '引擎舱', x: -205, y: -66, r: 34, hp: 620, score: 800 },
  { id: 'engB', name: '引擎舱', x: 165, y: -70, r: 34, hp: 620, score: 800 },
  { id: 'turA', name: '炮塔', x: -78, y: -124, r: 26, hp: 460, score: 800 },
  { id: 'turB', name: '炮塔', x: 118, y: -124, r: 26, hp: 460, score: 800 },
  { id: 'bay', name: '投弹舱', x: 22, y: -120, r: 30, hp: 520, score: 800 },
  { id: 'core', name: '气囊核心', x: 0, y: 8, r: 118, hp: 2600, score: 3000 },
];

/**
 * "夜鲸号" — a multi-part airship boss. Every part is registered in w.enemies (kind 'part'), so all weapons
 * (lightning chains, rail beams, orbital strikes...) can lock onto and damage individual parts.
 */
export class Airship {
  constructor(w, side) {
    const cam = w.camera;
    this.dir = side > 0 ? -1 : 1;
    this.x = cam.x + side * (cam.halfW + 380); this.y = 515; this.y0 = 515;
    this.rot = 0; this.t = 0; this.state = 'enter'; this.deadT = 0; this.vy = 0;
    this.fireT = 2.5; this.fireAlt = 0; this.bombT = 4; this.bombQueue = 0; this.bombTick = 0;
    this.parts = {};
    const k = w.hpK ? w.hpK() : 1;
    for (const p of PARTS) {
      const e = {
        kind: 'part', part: p.id, partName: p.name, boss: this, lx: p.x, ly: p.y, x: 0, y: 0, vx: 0, vy: 0, dir: this.dir,
        hp: p.hp * k * 1.4, maxHp: p.hp * k * 1.4, r: p.r, score: p.score, flash: 0, state: 'fly', t: 0, rot: 0, inCloud: 0,
        id: ++w.uid, chained: new Set(), alwaysSeen: true, armor: p.id === 'core' ? 0.3 : 1,
      };
      this.parts[p.id] = e;
      w.enemies.push(e);
    }
    this.place();
    w.sfx('siren', this.x, {});
  }
  get maxHp() { return Object.values(this.parts).reduce((a, e) => a + e.maxHp, 0); }
  get hp() { return Object.values(this.parts).reduce((a, e) => a + Math.max(0, e.state === 'dying' ? 0 : e.hp), 0); }
  alive(id) { const e = this.parts[id]; return e && e.state !== 'dying'; }
  L(lx, ly) {
    const c = Math.cos(this.rot), s = Math.sin(this.rot), X = lx * this.dir;
    return { x: this.x + c * X - s * ly, y: this.y + s * X + c * ly };
  }
  place() {
    for (const e of Object.values(this.parts)) {
      const p = this.L(e.lx, e.ly);
      e.vx = (p.x - e.x) * 60; e.vy = (p.y - e.y) * 60;
      e.x = p.x; e.y = p.y;
    }
  }

  update(w, dt) {
    const fx = w.fx, t = w.tank;
    this.t += dt;
    for (const e of Object.values(this.parts)) { e.flash = Math.max(0, e.flash - dt * 7); e.inCloud = Math.max(0, e.inCloud - dt); }
    // parts that were destroyed: explode and drop out of the enemy list
    for (const e of Object.values(this.parts)) {
      if (e.state === 'dying' && !e.gone) {
        e.gone = true;
        const i = w.enemies.indexOf(e); if (i >= 0) w.enemies.splice(i, 1);
        fx.explosion(e.x, e.y, e.part === 'core' ? 2.2 : 1.4, { trauma: 0.2 });
        fx.debrisBurst(e.x, e.y, 24, 600, HULL2);
        fx.text(e.x, e.y + 60, e.partName + ' 击毁', '#ffd27a', 26, 1.6);
        if (e.part === 'core') { this.state = 'dying'; this.deadT = 0; fx.slow(0.9, 0.3); fx.stop(10); w.sfx('siren', this.x, {}); }
      }
    }
    // armour drops once two outer parts are gone
    const outerDown = ['engA', 'engB', 'turA', 'turB', 'bay'].filter((id) => !this.alive(id)).length;
    if (this.parts.core.armor < 1 && outerDown >= 2) {
      this.parts.core.armor = 1;
      fx.text(this.x, this.y + 140, '装甲破裂！', '#7af0ff', 32, 1.8);
      fx.shock(this.x, this.y, 400, 0.05, 0.6);
    }

    if (this.state === 'dying') { this.updateDying(w, dt); return; }

    // movement: glide in, then patrol between the tank and the town
    const engines = (this.alive('engA') ? 1 : 0) + (this.alive('engB') ? 1 : 0);
    const speed = 22 + 20 * engines;
    const home = (t.x * 0.6 + w.town.cx * 0.4) + Math.sin(this.t * 0.18) * 420;
    const dx = home - this.x;
    this.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt * (this.state === 'enter' ? 3 : 1));
    if (this.state === 'enter' && (Math.abs(dx) < 300 || Math.abs(this.x - w.camera.x) < w.camera.halfW - 120)) this.state = 'fight';
    const sink = engines === 0 ? 120 : 0;
    this.y0 += ((515 - sink) - this.y0) * Math.min(1, dt * 0.4);
    this.y = this.y0 + Math.sin(this.t * 0.7) * 10;
    this.rot = Math.sin(this.t * 0.5) * 0.025 + (engines < 2 ? 0.04 * (this.alive('engA') ? -1 : 1) * this.dir : 0);
    this.place();

    // ambient: engine exhaust, damage fire
    for (const id of ['engA', 'engB']) {
      const e = this.parts[id], p = this.L(e.lx - 48, e.ly);
      if (this.alive(id)) { if (Math.random() < 0.4) fx.smoke(p.x, p.y, -this.dir * 40, 10, 10, 1.4, false, [0.25, 0.22, 0.3]); }
      else { fx.fire(e.x, e.y, rr(-20, 20), 50, 16, 0.5); if (Math.random() < 0.5) fx.smoke(e.x, e.y, 0, 40, 20, 2.4, true, [0.08, 0.06, 0.1]); }
    }
    const core = this.parts.core, hf = core.hp / core.maxHp;
    if (hf < 0.6 && Math.random() < 0.6) { const p = this.L(rr(-260, 260), rr(-40, 50)); fx.fire(p.x, p.y, 0, 60, 14, 0.5); }
    for (const id of ['turA', 'turB', 'bay']) if (!this.alive(id) && Math.random() < 0.3) fx.smoke(this.parts[id].x, this.parts[id].y, 0, 30, 14, 2, true, [0.08, 0.06, 0.1]);
    fx.light(this.x, this.y - 100, 60, 420, [1, 0.35, 0.4], 1.6, 0.05);

    if (this.state !== 'fight') return;
    // turrets: alternate an aimed fan and a ring
    this.fireT -= dt;
    const guns = ['turA', 'turB'].filter((id) => this.alive(id) && !dazzled(this.parts[id]));
    if (this.fireT <= 0 && guns.length) {
      this.fireT = 2.6 - (2 - guns.length) * -0.6;
      const g = this.parts[guns[this.fireAlt % guns.length]];
      this.fireAlt++;
      const ring = this.fireAlt % 3 === 0;
      const n = ring ? 18 : 9, base = ring ? Math.random() * 6.28 : Math.atan2(t.y + 36 - g.y, t.x - g.x);
      for (let i = 0; i < n; i++) {
        const a = ring ? base + i / n * 6.283 : base + (i - (n - 1) / 2) * 0.13, sp = ring ? 220 : 290;
        w.ebullets.push({ x: g.x, y: g.y - 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 6, big: true });
      }
      fx.glow(g.x, g.y - 10, 30, 0.14, [1, 0.3, 0.45], 2.5);
      w.sfx('ebullet', g.x, {});
    }
    // bomb bay: a carpet of bombs
    this.bombT -= dt;
    if (this.alive('bay') && this.bombT <= 0 && !dazzled(this.parts.bay)) { this.bombT = 5.5; this.bombQueue = 6; this.bombTick = 0; }
    if (this.bombQueue > 0) {
      this.bombTick -= dt;
      if (this.bombTick <= 0) {
        this.bombTick = 0.22; this.bombQueue--;
        const b = this.parts.bay;
        w.bombs.push({ x: b.x + rr(-20, 20), y: b.y - 20, vx: this.dir * rr(20, 60) * (Math.random() < 0.5 ? 1 : -1), vy: -40, rot: 0, t: 0 });
        if (this.bombQueue % 2 === 0) w.sfx('whistle', b.x, {});
      }
    }
  }

  updateDying(w, dt) {
    const fx = w.fx, T = w.terrain;
    this.deadT += dt;
    // chain of explosions along the hull, then it noses down and falls
    if (Math.random() < 0.35) { const p = this.L(rr(-320, 320), rr(-60, 70)); fx.explosion(p.x, p.y, rr(0.6, 1.2), { debris: Math.random() < 0.5 }); w.sfx('explosion', p.x, { size: 0.8 }); }
    if (Math.random() < 0.9) { const p = this.L(rr(-300, 300), rr(-50, 60)); fx.fire(p.x, p.y, 0, 50, rr(14, 26), 0.6); }
    if (this.deadT > 1.8) {
      this.vy -= 140 * dt; this.y += this.vy * dt;
      this.rot += 0.12 * dt * this.dir;
      this.x += this.dir * 30 * dt;
    }
    const gy = T.heightAt(this.x);
    if (this.y - 60 < gy) {
      fx.explosion(this.x, gy + 20, 3.2, { trauma: 0.6 });
      fx.explosion(this.x - 200, gy + 30, 2.0);
      fx.explosion(this.x + 200, gy + 30, 2.0);
      fx.dust(this.x, gy, 120, 260, 600);
      fx.shock(this.x, gy + 60, 900, 0.08, 1.0);
      fx.ring(this.x, gy + 20, 20, 700, 10, 0.9, [1, 0.6, 0.3], 2.5);
      T.crater(this.x, 160, 50); T.crater(this.x - 220, 90, 30); T.crater(this.x + 220, 90, 30);
      fx.slow(0.8, 0.25); fx.stop(12); fx.addTrauma(1);
      fx.text(this.x, gy + 260, '夜鲸号 击沉', '#ffd27a', 44, 2.6);
      w.score += 5000; w.bossKills = (w.bossKills || 0) + 1;
      w.town.blast(w, this.x, gy, 220, 40);
      const d = Math.abs(w.tank.x - this.x);
      if (d < 300) hurtTank(w, 30 * (1 - d / 300), w.tank.x, w.tank.y + 40);
      w.sfx('explosion', this.x, { size: 3 });
      this.state = 'dead';
    }
    this.place();
  }

  draw(w, L0, LA) {
    if (this.state === 'dead') return;
    const d = this.dir, rot = this.rot, L = (x, y) => this.L(x, y);
    const fl = (id) => (this.parts[id] ? this.parts[id].flash : 0);
    const P = (lx, ly, hw, hh, r, rad, col, bevel = 4, emis = 0, mat = 1, flash = 0) => { const p = L(lx, ly); L0.rbox(p.x, p.y, hw, hh, rot + r * d, rad, col, bevel, emis, mat, flash); };
    // tail fins (behind the bag)
    const f1 = L(-318, 52), f2 = L(-318, -52);
    L0.tri(f1.x, f1.y, 46, 38, rot + d * 0.15, 6, HULL2, -0.8 * d, 8, 0, 1, 0);
    L0.tri(f2.x, f2.y, 46, 38, rot + Math.PI - d * 0.15, 6, HULL2, 0.8 * d, 8, 0, 1, 0);
    // gas bag
    const c = L(0, 8);
    L0.ell(c.x, c.y, 335, 82, rot, HULL, 34, 0, 1, fl('core') * 0.6);
    for (let i = -4; i <= 4; i++) {
      const lx = i * 66, hh = 80 * Math.sqrt(Math.max(0, 1 - (lx / 335) ** 2));
      P(lx, 8, 2.2, hh * 0.96, 0, 2, RIB, 2, 0, 1, fl('core') * 0.4);
    }
    P(0, 8, 300, 1.6, 0, 1.5, rgba(0xff2fb4), 1, 1.2, 1);
    const nose = L(328, 8);
    LA.glowDot(nose.x, nose.y, 7, 16, [1, 0.15, 0.25, 1], 2.2 * (0.6 + 0.4 * Math.sin(this.t * 4)));
    // armour plates on the core until it cracks
    if (this.parts.core.armor < 1 && this.alive('core')) for (const lx of [-150, -50, 50, 150]) P(lx, 52, 40, 10, 0, 6, METAL, 5, 0, 0, fl('core'));
    // gondola + struts
    P(22, -96, 132, 20, 0, 12, GOND, 6, 0, 0, 0);
    for (let i = 0; i < 9; i++) { const p = L(-80 + i * 24, -96); LA.glowDot(p.x, p.y, 2.2, 5, [1, 0.7, 0.35, 1], 1.1); }
    P(-60, -64, 3, 26, 0.3, 2, METAL, 2); P(100, -64, 3, 26, -0.3, 2, METAL, 2);
    // engines
    for (const id of ['engA', 'engB']) {
      const e = this.parts[id];
      if (this.alive(id)) {
        P(e.lx, e.ly, 44, 18, 0, 17, METAL, 8, 0, 0, fl(id));
        const pr = L(e.lx - 50, e.ly);
        LA.glow(pr.x, pr.y, 3, 26 * (0.8 + 0.2 * Math.sin(this.t * 40)), rot, 3, SH.ELL, 3, [0.7, 0.9, 1, 1], 0.4);
        const ex = L(e.lx - 44, e.ly); LA.glowDot(ex.x, ex.y, 5, 10, [1, 0.5, 0.2, 1], 0.9);
      } else P(e.lx, e.ly, 30, 12, 0.4, 8, rgba(0x1a1420), 5, 0, 1);
    }
    // turrets: aim at the tank
    for (const id of ['turA', 'turB']) {
      const e = this.parts[id];
      if (this.alive(id)) {
        const a = Math.atan2(w.tank.y + 30 - e.y, w.tank.x - e.x);
        L0.circle(e.x, e.y, 22, METAL, 8, 0, 0, fl(id));
        L0.rbox(e.x + Math.cos(a) * 24, e.y + Math.sin(a) * 24, 20, 4.5, a, 4, GOND, 3, 0, 0, fl(id));
        LA.glowDot(e.x, e.y, 5, 9, [1, 0.25, 0.4, 1], 1.3);
      } else L0.circle(e.x, e.y, 14, rgba(0x1a1420), 4, 0, 1);
    }
    // bomb bay
    const bay = this.parts.bay;
    if (this.alive('bay')) {
      P(bay.lx, bay.ly, 34, 12, 0, 6, METAL, 5, 0, 0, fl('bay'));
      const warn = this.bombT < 1.2 || this.bombQueue > 0;
      const p = L(bay.lx, bay.ly - 10);
      LA.glow(p.x, p.y, 28, 3, rot, 3, SH.RBOX, 6, [1, 0.45, 0.15, 1], warn ? 1.6 + Math.sin(this.t * 20) : 0.4);
    }
  }
}

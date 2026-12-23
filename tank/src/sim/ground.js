import { SH } from '../gfx/shapes.js';
import { rgba, damp, clamp } from '../core/math.js';
import { C } from '../data/palette.js';
import { dazzled } from './night.js';

const rr = (a, b) => a + (b - a) * Math.random();
const TRANS = rgba(0x2b3140), TRANS2 = rgba(0x1d2230), CANOPY = rgba(0xd9d2e6), SOLDIER = rgba(0x1a1622), TUR = rgba(0x3a2f45);

function base(w, kind, x, y, hp, r, score) {
  return { kind, x, y, vx: 0, vy: 0, dir: 1, hp, maxHp: hp, r, score, flash: 0, state: 'fly', t: 0, rot: 0, spin: 0, inCloud: 0, id: ++w.uid, chained: new Set(), speed: 0 };
}

// ---------------------------------------------------------------------------------------------
// Transport: slow, tough, drops paratroopers (and from wave 5 a turret crate) near its target
// ---------------------------------------------------------------------------------------------
export function initTransport(w, e) {
  e.y0 = rr(400, 450); e.y = e.y0; e.vx = e.dir * e.speed; e.cargo = 5 + Math.min(3, Math.floor(w.wave.n / 3)); e.turretCrate = w.wave.n >= 5 && Math.random() < 0.6;
  e.dropT = 0;
}
export function updateTransport(w, e, dt) {
  const cam = w.camera, t = w.tank;
  e.x += e.vx * dt;
  e.y = e.y0 + Math.sin(e.t * 0.7 + e.phase) * 6;
  e.rot = damp(e.rot, Math.cos(e.t * 0.7) * 0.02 * e.dir, 3, dt);
  // drop over the town while the tank defends it, otherwise over the tank
  const target = Math.abs(t.x - w.town.cx) > 900 ? t.x : w.town.cx;
  e.dropT -= dt;
  if (e.cargo > 0 && Math.abs(e.x - target) < 320 && e.dropT <= 0) {
    e.dropT = 0.32; e.cargo--;
    w.enemies.push(spawnPara(w, e.x - e.dir * 40, e.y - 18, e.vx * 0.3));
    if (e.cargo === 0 && e.turretCrate) { e.turretCrate = false; w.enemies.push(spawnTurret(w, e.x - e.dir * 30, e.y - 20)); }
    w.sfx('whistle', e.x, {});
  }
  const away = Math.sign(e.x - cam.x) === e.dir;
  if (away && Math.abs(e.x - cam.x) > cam.halfW + 420) { e.dir = -e.dir; e.vx = -e.vx; if (e.cargo === 0) e.cargo = 3; }
}
export function drawTransport(w, e, L0, LA) {
  const d = e.dir, F = e.flash, c = Math.cos(e.rot), s = Math.sin(e.rot);
  const T = (lx, ly) => ({ x: e.x + c * lx * d - s * ly, y: e.y + s * lx * d + c * ly });
  const P = (lx, ly, hw, hh, r, rad, col, bevel = 4, emis = 0, mat = 0) => { const p = T(lx, ly); L0.rbox(p.x, p.y, hw, hh, e.rot + r * d, rad, col, bevel, emis, mat, F); };
  P(-4, 9, 50, 3.5, 0.02, 3, TRANS2, 3);                       // far wing
  const fin = T(-62, 22); L0.trap(fin.x, fin.y, 16, 15, 6, e.rot, 3, TRANS2, 4, 0, 0, F);
  P(-64, 10, 20, 2.6, 0, 2, TRANS2, 2);
  P(0, 0, 72, 17, 0, 15, TRANS, 7);                             // fuselage
  P(-58, -6, 16, 9, -0.25, 7, TRANS, 5);                         // rear ramp
  const nose = T(66, 2); L0.ell(nose.x, nose.y, 14, 13, e.rot, TRANS, 7, 0, 0, F);
  P(58, 8, 9, 5, 0, 5, C.cyan, 4, 0.5, 2);
  P(-2, 16, 56, 4, -0.02, 3, TRANS2, 3);                         // near (high) wing
  for (const lx of [-24, 22]) {
    P(lx, 12, 12, 6, 0, 6, TRANS, 4);
    const pr = T(lx + 14, 12);
    LA.glow(pr.x, pr.y, 2.5, 12 * (0.8 + 0.2 * Math.sin(w.time * 38 + lx)), e.rot, 2.5, SH.ELL, 2.5, [0.7, 0.9, 1, 1], 0.28);
  }
  const ramp = T(-66, -10);
  LA.glowDot(ramp.x, ramp.y, 3, 7, [1, 0.3, 0.2, 1], e.cargo > 0 ? 1.4 : 0.4);
  const tl = T(-70, 30); LA.glowDot(tl.x, tl.y, 2, 6, C.red, 2 * ((Math.floor(w.time * 1.6) % 2) ? 1 : 0.2));
}

// ---------------------------------------------------------------------------------------------
// Paratrooper: drifts down, then walks to the nearest lit house and plants a charge
// ---------------------------------------------------------------------------------------------
export function spawnPara(w, x, y, vx) {
  const e = base(w, 'para', x, y, 14, 11, 60);
  e.phase = 'fall'; e.vx = vx; e.sway = Math.random() * 6; e.walkT = 0;
  return e;
}
function nearestHouse(w, x) {
  let best = null, bd = 1e9;
  for (const h of w.town.houses) if (h.alive && Math.abs(h.x - x) < bd) { bd = Math.abs(h.x - x); best = h; }
  return best;
}
export function updatePara(w, e, dt) {
  const T = w.terrain, t = w.tank, fx = w.fx;
  const gy = T.heightAt(e.x);
  if (e.phase === 'fall') {
    e.vx = damp(e.vx, w.wind.v * 45, 1.2, dt);
    e.x += (e.vx + Math.sin(e.t * 1.6 + e.sway) * 18) * dt;
    e.y -= 58 * dt;
    e.rot = Math.sin(e.t * 1.6 + e.sway) * 0.18;
    if (e.y <= gy + 9) { e.phase = 'walk'; e.y = gy + 9; e.rot = 0; fx.dust(e.x, gy, 6, 8, 60); }
  } else if (e.phase === 'walk') {
    const h = nearestHouse(w, e.x);
    if (!h) { e.dir = Math.sign(t.x - e.x) || 1; } else e.dir = Math.sign(h.x - e.x) || 1;
    e.x += e.dir * 34 * dt; e.y = T.heightAt(e.x) + 9; e.walkT += dt;
    if (h && Math.abs(h.x - e.x) < h.w / 2 - 4) { e.phase = 'plant'; e.plantT = 3; e.house = h; }
  } else if (e.phase === 'plant') {
    e.plantT -= dt;
    if (e.plantT <= 0) {
      fx.explosion(e.x, e.y + 4, 0.7, {});
      w.town.blast(w, e.x, e.y, 70, 75);
      w.sfx('explosion', e.x, { size: 0.7 });
      e.state = 'dying'; e.dead = true;
      return;
    }
  }
  // run them over
  if (e.phase !== 'fall' && !t.dead && !t.air && Math.abs(e.x - t.x) < 44) {
    fx.text(e.x, e.y + 40, '碾压', '#ffd27a', 20, 1);
    fx.sparks(e.x, e.y, 0, 1, 10, 260, [1, 0.6, 0.3]);
    e.state = 'dying'; e.dead = true; w.score += 80; w.kills++;
  }
}
export function drawPara(w, e, L0, LA) {
  const F = e.flash;
  if (e.phase === 'fall') {
    const c = Math.cos(e.rot), s = Math.sin(e.rot);
    const top = { x: e.x - s * 26, y: e.y + c * 26 };
    L0.ell(top.x, top.y + 2, 18, 9, e.rot, CANOPY, 5, 0, 1, F);
    L0.rbox(top.x, top.y - 4, 18, 3, e.rot, 2, rgba(0x8a7fa0), 2, 0, 1, F);
    for (const k of [-1, 1]) { const ax = top.x + c * 15 * k, ay = top.y + s * 15 * k - 4; const mx = (ax + e.x) / 2, my = (ay + e.y + 6) / 2; L0.rbox(mx, my, 0.45, Math.hypot(ax - e.x, ay - e.y - 6) / 2, Math.atan2(ay - e.y - 6, ax - e.x) - Math.PI / 2, 0.4, rgba(0x6a6080), 0.5, 0, 1); }
  }
  // soldier body
  const bob = e.phase === 'walk' ? Math.abs(Math.sin(e.walkT * 9)) * 1.5 : 0;
  L0.rbox(e.x, e.y + bob, 3.5, 7, e.rot, 2.5, SOLDIER, 2, 0, 1, F);
  L0.circle(e.x, e.y + 9 + bob, 3.2, SOLDIER, 2, 0, 1, F);
  if (e.phase === 'walk') { const sw = Math.sin(e.walkT * 9) * 3; L0.rbox(e.x - sw, e.y - 8, 1.2, 3.5, 0, 1, SOLDIER, 1, 0, 1); L0.rbox(e.x + sw, e.y - 8, 1.2, 3.5, 0, 1, SOLDIER, 1, 0, 1); }
  if (e.phase === 'plant') {
    const blink = Math.sin(w.time * (8 + (3 - e.plantT) * 10)) > 0;
    LA.glowDot(e.x + e.dir * 5, e.y - 4, 2.5, 8, C.red, blink ? 3 : 0.4);
  } else LA.glowDot(e.x, e.y + 9, 1.4, 4, [1, 0.3, 0.3, 1], 0.6);
}

// ---------------------------------------------------------------------------------------------
// Turret: crate on a parachute, deploys on the ground and fires aimed bursts at the tank
// ---------------------------------------------------------------------------------------------
export function spawnTurret(w, x, y) {
  const e = base(w, 'turret', x, y, 170, 24, 250);
  e.phase = 'fall'; e.deployT = 0; e.fireT = 2; e.ang = Math.PI / 2;
  return e;
}
export function updateTurret(w, e, dt) {
  const T = w.terrain, t = w.tank;
  const gy = T.heightAt(e.x);
  if (e.phase === 'fall') {
    e.x += w.wind.v * 30 * dt; e.y -= 70 * dt; e.rot = Math.sin(e.t * 1.3) * 0.12;
    if (e.y <= gy + 16) { e.phase = 'deploy'; e.y = gy + 16; e.rot = 0; w.fx.dust(e.x, gy, 20, 30, 160); w.fx.addTrauma(0.08); }
    return;
  }
  e.y = T.heightAt(e.x) + 16;
  if (e.phase === 'deploy') { e.deployT += dt; if (e.deployT > 1.3) e.phase = 'fire'; return; }
  const want = Math.atan2(t.y + 30 - (e.y + 14), t.x - e.x);
  e.ang += clamp(want - e.ang, -2 * dt, 2 * dt);
  e.fireT -= dt;
  if (dazzled(e)) { e.burst = 0; e.fireT = Math.max(e.fireT, 0.4); }
  if (e.fireT <= 0 && Math.abs(t.x - e.x) < 1000 && !t.dead) {
    e.fireT = 2.4; e.burst = 4; e.burstT = 0;
  }
  if (e.burst > 0) {
    e.burstT -= dt;
    if (e.burstT <= 0) {
      e.burstT = 0.12; e.burst--;
      const mx = e.x + Math.cos(e.ang) * 24, my = e.y + 14 + Math.sin(e.ang) * 24, a = e.ang + rr(-0.04, 0.04);
      w.ebullets.push({ x: mx, y: my, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, life: 2.5 });
      w.fx.glow(mx, my, 12, 0.05, [1, 0.5, 0.25], 2.5);
      w.sfx('ebullet', e.x, {});
    }
  }
}
export function drawTurret(w, e, L0, LA) {
  const F = e.flash;
  if (e.phase === 'fall') {
    const c = Math.cos(e.rot), s = Math.sin(e.rot);
    L0.ell(e.x - s * 40, e.y + c * 40, 30, 14, e.rot, CANOPY, 6, 0, 1, F);
    L0.rbox(e.x, e.y, 18, 14, e.rot, 3, TUR, 4, 0, 1, F);
    LA.glowDot(e.x, e.y, 2, 6, C.red, 1.5);
    return;
  }
  const rise = e.phase === 'deploy' ? Math.min(1, e.deployT / 1.3) : 1;
  L0.trap(e.x, e.y - 8, 26, 8, 18, 0, 3, TUR, 4, 0, 0, F);
  L0.circle(e.x, e.y + 4 + 10 * rise, 13, rgba(0x4a3d5a), 6, 0, 0, F);
  if (rise > 0.5) L0.rbox(e.x + Math.cos(e.ang) * 16, e.y + 4 + 10 * rise + Math.sin(e.ang) * 16, 15, 3.2, e.ang, 3, TRANS2, 2, 0, 0, F);
  LA.glowDot(e.x, e.y + 14 * rise, 2.4, 7, C.red, 1.5 + Math.sin(w.time * 6));
}

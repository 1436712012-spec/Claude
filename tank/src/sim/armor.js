import { SH } from '../gfx/shapes.js';
import { rgba, clamp, damp } from '../core/math.js';
import { damageEnemy, hurtTank } from './combat.js';
import { dazzled } from './night.js';

const rr = (a, b) => a + (b - a) * Math.random();
const TAU = Math.PI * 2;
export const ESHELL_G = 560;
const HULL = rgba(0x16111a), HULL2 = rgba(0x221a28), HULL3 = rgba(0x30243a), TRIM = rgba(0x0a070c), TRACK = rgba(0x0c0a10), WHEEL = rgba(0x231a2a);
const ASH = rgba(0x19141c), ASH2 = rgba(0x2a2226), CANOPY = rgba(0xcfc4dc), CANOPY2 = rgba(0xa79bb8);
const RED = [1, 0.14, 0.2, 1], HOT = [1, 0.45, 0.18, 1], EMBER = [1, 0.36, 0.12, 1];
const M = 1; // matte: metal picks up the town's warm point-light specular and washes the dark paint out to beige
const HB = 30; // hull centre height above the track bottom: e.y = ground + HB

/**
 * 铁蝎 SCORPION — enemy armour, the ground half of the fight.
 *  - rolls in from just past the edge of the view (from wave 6 half of them are dropped under three
 *    canopies and brake on retro-rockets), then holds a firing range from the player's tank;
 *  - every shot is telegraphed: the turret's red eye paints a rangefinder laser on the player and the
 *    predicted impact point is marked on the ground while the lobbed shell is in the air;
 *  - shells can be shot down: flying through a flak cloud or a tracer stream detonates them (拦截);
 *  - thin roof armour: damage arriving from above the hull is ×1.5 (air-bursts, stomps, the ion cannon);
 *  - the player can ram it, or land on it from a jump (踩扁) and bounce off;
 *  - killed: the turret is blown off spinning, the hull burns as a wreck with ammunition cooking off.
 */
export const ETANK = { hp: 260, r: 44, score: 450 };

export function spawnETank(w, side, o = {}) {
  const cam = w.camera, T = w.terrain;
  let s = side || 1;
  let x = cam.x + s * (cam.halfW + 110);
  if (x < 80 || x > T.W - 80) { s = -s; x = cam.x + s * (cam.halfW + 110); }
  if (o.drop) x = cam.x + s * rr(220, Math.max(260, cam.halfW * 0.8));
  x = clamp(o.x ?? x, 80, T.W - 80);
  const gy = T.heightAt(x), hp = ETANK.hp * (o.hpMul || 1), n = w.wave.n || 1;
  const e = {
    kind: 'etank', x, y: gy + HB, gy, vx: 0, vy: 0, dir: -s, hp, maxHp: hp, r: ETANK.r, score: ETANK.score,
    flash: 0, state: 'fly', t: 0, rot: 0, spin: 0, inCloud: 0, id: ++w.uid, chained: new Set(), phase: Math.random() * TAU,
    speed: 105 + Math.min(60, n * 6), v0: 610 + Math.min(120, n * 12),
    topArmor: true, alwaysSeen: true, ground: true, onKill: killETank,
    mode: o.drop ? 'drop' : 'move', range: rr(440, 700), reload: rr(1.4, 2.4), aimT: 0, aimMax: Math.max(0.85, 1.3 - n * 0.04),
    el: 0.35, recoil: 0, odo: 0, squash: 0, ramCd: 0, stompCd: 0, turnT: 0, lockX: x, lockY: gy, beep: 0, canT: 0, retro: false,
  };
  if (o.drop) { e.y = cam.y + cam.halfH + 160; e.vy = -240; e.rot = 0; }
  w.enemies.push(e);
  return e;
}

// ---------------------------------------------------------------------------------------------
export function updateETank(w, e, dt) {
  const T = w.terrain, t = w.tank, fx = w.fx;
  e.ramCd -= dt; e.stompCd -= dt; e.canT = Math.max(0, e.canT - dt);
  e.squash = Math.max(0, e.squash - dt * 3.2);
  e.recoil = damp(e.recoil, 0, 7, dt);
  if (e.mode === 'drop') { updateDrop(w, e, dt); return; }

  const dx = t.x - e.x, adx = Math.abs(dx), want = Math.sign(dx) || e.dir;
  const cam = w.camera, onScreen = Math.abs(e.x - cam.x) < cam.halfW - 30;
  // turn to face the player after a short hesitation (and never mid-aim)
  if (want !== e.dir && e.mode !== 'aim') { e.turnT += dt; if (e.turnT > 0.45) { e.dir = want; e.turnT = 0; } } else e.turnT = 0;

  let tv = 0;
  if (e.mode === 'move') {
    e.reload -= dt;
    if (adx > e.range + 70) tv = want * e.speed;
    else if (adx < e.range - 170) tv = -want * e.speed * 0.55; // keep its distance
    if (e.reload <= 0 && want === e.dir && adx < 1100 && onScreen && !t.dead && !dazzled(e) && w.state === 'play') {
      e.mode = 'aim'; e.aimT = 0; e.beep = 0;
    }
  } else if (e.mode === 'aim') {
    e.aimT += dt;
    // track the player until the last moment, then the lock freezes: that is the window to dodge
    // aim at the ground under the player: the shell crosses the tank on the way down, and if the player has
    // moved it lands exactly on the marker
    if (e.aimT < e.aimMax - 0.38) { e.lockX = t.x + t.vx * 0.3; e.lockY = T.heightAt(e.lockX) + 4; }
    e.el = damp(e.el, solve(e, e.lockX, e.lockY), 7, dt);
    e.beep -= dt;
    if (e.beep <= 0) { e.beep = e.aimT > e.aimMax - 0.38 ? 0.09 : 0.26; w.sfx('lock', e.x, { hi: e.aimT > e.aimMax - 0.38 }); }
    if (want !== e.dir || adx > 1250 || t.dead || dazzled(e)) { e.mode = 'move'; e.reload = 0.6; }
    else if (e.aimT >= e.aimMax) fire(w, e);
  }
  e.vx = damp(e.vx, tv, 2.6, dt);
  e.x = clamp(e.x + e.vx * dt, 60, T.W - 60);
  e.odo += e.vx * dt;
  e.gy = T.heightAt(e.x); e.y = e.gy + HB;
  e.rot = damp(e.rot, Math.atan((T.heightAt(e.x + 32) - T.heightAt(e.x - 32)) / 64), 8, dt);
  if (e.mode !== 'aim') e.el = damp(e.el, 0.42 + Math.sin(e.t * 0.8 + e.phase) * 0.08, 2, dt);
  // damage: smoke, then fire from the engine deck
  const hf = e.hp / e.maxHp;
  if (hf < 0.6 && Math.random() < (0.6 - hf) * 1.6 * fx.k) fx.smoke(e.x - e.dir * 30, e.gy + 48, w.wind.v * 20, 40, 10 + (1 - hf) * 8, 1.6, false, [0.1, 0.08, 0.12]);
  if (hf < 0.3 && Math.random() < 0.6 * fx.k) fx.fire(e.x - e.dir * 30, e.gy + 44, 0, 50, 10, 0.35);
  // engine exhaust + track dust
  if (Math.random() < 0.35 * fx.k) fx.smoke(e.x - e.dir * 48, e.gy + 40, -e.dir * 20, 30, 6, 0.9, false, [0.1, 0.08, 0.12]);
  if (Math.abs(e.vx) > 40 && Math.random() < 0.5 * fx.k) fx.dust(e.x - Math.sign(e.vx) * 50, e.gy + 2, 1, 18, 90);

  // the player's tank: land on it, or drive into it
  if (!t.dead) {
    const dxp = t.x - e.x;
    if (t.air && t.vy < -120 && Math.abs(dxp) < 80 && t.y < e.gy + 66 && t.y > e.gy + 6 && e.stompCd <= 0) stomp(w, e);
    else if (!t.air && Math.abs(dxp) < 96 && Math.abs(t.y - e.gy) < 50) {
      const sg = Math.sign(dxp) || 1, ov = 96 - Math.abs(dxp), rv = -t.vx * sg;
      if (rv > 210 && e.ramCd <= 0) ram(w, e, rv, sg);
      t.x += sg * ov * 0.65; e.x -= sg * ov * 0.35;
      if (t.vx * sg < 0) t.vx *= 0.3;
    }
  }
}

function updateDrop(w, e, dt) {
  const T = w.terrain, fx = w.fx, gy = T.heightAt(e.x);
  const h = e.y - HB - gy;
  e.x += w.wind.v * 22 * dt;
  e.rot = Math.sin(e.t * 1.3 + e.phase) * 0.07 * Math.min(1, h / 220);
  if (h > 150) e.vy = damp(e.vy, -210, 2, dt);
  else {
    if (!e.retro) { e.retro = true; w.sfx('retro', e.x, {}); fx.shock(e.x, e.y - HB, 200, 0.03, 0.35); }
    e.vy = damp(e.vy, -58, 6, dt);
    for (const sx of [-34, 34]) fx.fire(e.x + sx, e.y - HB - 4, rr(-25, 25), -rr(220, 340), rr(10, 16), 0.22);
    if (Math.random() < 0.7) fx.dust(e.x + rr(-70, 70), gy + 2, 2, 34, 220);
    fx.light(e.x, e.y - HB - 20, 40, 240, [1, 0.6, 0.3], 3.2, 0.05);
  }
  e.y += e.vy * dt;
  if (e.y - HB <= gy) {
    e.mode = 'move'; e.gy = gy; e.y = gy + HB; e.vy = 0; e.rot = 0; e.canT = 1.4; e.reload = rr(0.8, 1.6);
    fx.dust(e.x, gy + 2, 34, 70, 340);
    fx.ring(e.x, gy + 6, 10, 200, 5, 0.45, [1, 0.7, 0.4], 2.2);
    fx.shock(e.x, gy + 10, 260, 0.04, 0.4);
    fx.addTrauma(0.22);
    w.sfx('land', e.x, {});
    const t = w.tank;
    if (Math.abs(t.x - e.x) < 80 && Math.abs(t.y - gy) < 60) { hurtTank(w, 12, e.x, gy + 30); t.vx += Math.sign(t.x - e.x || 1) * 420; }
  }
}

/**
 * barrel elevation (0 = level, toward e.dir, relative to the hull) that drops a shell onto (x, y).
 * Solved from the muzzle (which moves with the elevation, hence two passes) and corrected for the hull's
 * tilt on a slope. A fast low arc at normal range; a high lob only from far away.
 */
function solve(e, x, y) {
  let el = e.el;
  for (let k = 0; k < 3; k++) {
    const p = pivot(e), a = (e.dir > 0 ? el : Math.PI - el) + e.rot;
    const mx = p.x + Math.cos(a) * 60, my = p.y + Math.sin(a) * 60;
    const X = Math.max(20, (x - mx) * e.dir), Y = y - my, v = e.v0, g = ESHELL_G;
    const disc = v ** 4 - g * (g * X * X + 2 * Y * v * v);
    const world = disc < 0 ? Math.PI / 4 : Math.atan((v * v + (X > 760 ? 1 : -1) * Math.sqrt(disc)) / (g * X));
    el = clamp(world - e.rot * e.dir, 0.04, 1.45);
  }
  return el;
}

const lp = (e, lx, ly) => { const c = Math.cos(e.rot), s = Math.sin(e.rot), sq = 1 - 0.32 * e.squash; return { x: e.x + c * lx * e.dir - s * ly * sq, y: e.y - HB + s * lx * e.dir + c * ly * sq }; };
const pivot = (e) => lp(e, 10, 47);
const barAng = (e) => (e.dir > 0 ? e.el : Math.PI - e.el) + e.rot;
function muzzle(e) { const p = pivot(e), a = barAng(e), L = 60 - e.recoil * 12; return { x: p.x + Math.cos(a) * L, y: p.y + Math.sin(a) * L, a }; }

function fire(w, e) {
  e.el = solve(e, e.lockX, e.lockY); // settle the last few hundredths of a radian the damped barrel has left
  const fx = w.fx, m = muzzle(e), T = w.terrain;
  const b = { x: m.x, y: m.y, vx: Math.cos(m.a) * e.v0, vy: Math.sin(m.a) * e.v0, life: 7, heavy: true, g: ESHELL_G, age: 0, src: e.id };
  // where it will come down: the ground marker the player reads while it is in the air
  let x = b.x, y = b.y, vx = b.vx, vy = b.vy, tt = 0;
  for (; tt < 6; tt += 1 / 60) { vy -= ESHELL_G / 60; x += vx / 60; y += vy / 60; if (y < T.heightAt(x)) break; }
  b.ix = x; b.iy = T.heightAt(x); b.tt = tt;
  w.ebullets.push(b);
  fx.muzzle(m.x, m.y, m.a, 1.15);
  fx.shock(m.x, m.y, 170, 0.03, 0.3);
  fx.light(m.x, m.y, 50, 320, [1, 0.45, 0.25], 5, 0.12);
  fx.smoke(m.x, m.y, Math.cos(m.a) * 60, Math.sin(m.a) * 60, 22, 1.4, false, [0.14, 0.11, 0.15]);
  e.recoil = 1; e.vx -= e.dir * 80;
  fx.addTrauma(0.1);
  w.sfx('eCannon', e.x, {});
  e.mode = 'move'; e.reload = rr(2.7, 3.7) * (1 - Math.min(0.3, (w.wave.n || 1) * 0.03));
}

function stomp(w, e) {
  const t = w.tank, fx = w.fx, k = t.type === 'anvil' ? 1.6 : t.type === 'swift' ? 0.85 : 1;
  const top = e.gy + 58, dmg = (80 + Math.abs(t.vy) * 0.06) * k;
  e.stompCd = 0.35; e.squash = 1;
  t.vy = 660; t.y = e.gy + 66; t.air = true; t.invuln = Math.max(t.invuln, 0.3);
  if (t.ty && t.ty.dbl) t.canDbl = true; // the swift gets its second jump back
  fx.shock(e.x, top, 280, 0.05, 0.4);
  fx.ring(e.x, top, 10, 190, 5, 0.45, [1, 0.82, 0.5], 2.6);
  fx.dust(e.x, e.gy + 2, 26, 60, 280);
  fx.sparks(e.x, top, 0, 1, 26, 560, [1, 0.78, 0.4], 1.4);
  fx.stop(7); fx.slow(0.4, 0.22); fx.addTrauma(0.38); fx.zoomPunch = Math.max(fx.zoomPunch, 0.8);
  fx.text(e.x, e.gy + 130, '踩扁!', '#ffd27a', 32, 1.1);
  w.sfx('stomp', e.x, {});
  damageEnemy(w, e, dmg, e.x, top, { stop: 0 });
}

function ram(w, e, rv, sg) {
  const t = w.tank, fx = w.fx, k = t.type === 'anvil' ? 1.8 : t.type === 'swift' ? 0.8 : 1.1;
  e.ramCd = 0.6;
  const cx = e.x + sg * 46, cy = e.gy + 26;
  e.vx -= sg * rv * 0.65; t.vx = sg * rv * 0.28;
  fx.shock(cx, cy, 220, 0.04, 0.35);
  fx.sparks(cx, cy, sg, 0.4, 24, 480, [1, 0.75, 0.4], 0.9);
  fx.addTrauma(0.3); fx.stop(5);
  fx.text(cx, cy + 90, '冲撞!', '#ffb347', 26, 1.0);
  w.sfx('tankhit', cx, { gain: 1 });
  damageEnemy(w, e, (20 + rv * 0.1) * k, cx, cy, { stop: 0 });
}

// ---------------------------------------------------------------------------------------------
// the lobbed shell; returns true once it is gone
export function updateHeavy(w, b, dt) {
  const T = w.terrain, fx = w.fx, t = w.tank;
  b.life -= dt; b.age += dt;
  b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
  if (Math.random() < 0.8 * fx.k) fx.smoke(b.x, b.y, -b.vx * 0.05, -b.vy * 0.05, 5, 0.8, false, [0.2, 0.12, 0.14]);
  if (Math.random() < 0.6) fx.ember(b.x, b.y, rr(-30, 30), rr(-30, 30), 2.2, 0.3, [1, 0.35, 0.2]);
  // shot down: a flak cloud or a stream of tracers sets it off in the air
  for (const c of w.clouds) if (Math.hypot(b.x - c.x, b.y - c.y) < c.R * 0.72) { intercept(w, b); return true; }
  for (const r of w.tracers) if (Math.abs(r.x - b.x) < 18 && Math.abs(r.y - b.y) < 18) { intercept(w, b); return true; }
  const gh = T.heightAt(b.x);
  let hit = b.y < gh;
  if (!t.dead && Math.hypot(b.x - t.x, b.y - (t.y + 30)) < 46) hit = true;
  for (const h of w.town.houses) if (h.alive && Math.abs(b.x - h.x) < h.w / 2 && b.y < T.heightAt(h.x) + h.h) hit = true;
  if (hit) { impact(w, b.x, Math.max(b.y, gh)); return true; }
  return b.life <= 0 || b.x < -300 || b.x > T.W + 300;
}

function impact(w, x, y) {
  const fx = w.fx, t = w.tank;
  fx.explosion(x, y + 4, 1.1);
  fx.dust(x, y, 34, 50, 300);
  fx.ring(x, y + 4, 8, 150, 4, 0.4, [1, 0.4, 0.3], 2.6);
  w.terrain.crater(x, 30, 14);
  w.town.blast(w, x, y, 70, 45);
  const d = Math.hypot(t.x - x, t.y + 30 - y);
  if (d < 115) hurtTank(w, 14 * (1 - d / 120) + 3, x, y + 10);
  w.sfx('explosion', x, { size: 0.9 });
}

function intercept(w, b) {
  const fx = w.fx;
  fx.explosion(b.x, b.y, 0.7);
  fx.ring(b.x, b.y, 6, 120, 3, 0.35, [1, 0.85, 0.5], 2.6);
  fx.stop(2);
  fx.text(b.x, b.y + 40, '拦截 +60', '#7af0ff', 20, 1.0);
  w.score += 60;
  if (!w.combo.odT) w.combo.meter = Math.min(100, w.combo.meter + 5);
  w.sfx('explosion', b.x, { size: 0.5 });
}

// ---------------------------------------------------------------------------------------------
/** called from killEnemy: the hull stays as a burning wreck, the turret flies */
export function killETank(w, e) {
  const fx = w.fx, T = w.terrain;
  e.state = 'dying'; e.dead = true;
  const tp = lp(e, -4, 50);
  w.wrecks.push({
    x: e.x, y: e.y, dir: e.dir, rot: e.rot, el: e.el, t: 0, air: e.mode === 'drop', vx: e.vx * 0.4, vy: e.mode === 'drop' ? e.vy : 0,
    tur: { x: tp.x, y: tp.y, vx: rr(-170, 170) - e.dir * 70, vy: rr(640, 840), a: e.rot, spin: rr(5, 10) * (Math.random() < 0.5 ? -1 : 1), bar: barAng(e) - e.rot, done: false },
    cook: [0.45, 0.95, 1.5].map((c) => c + rr(0, 0.25)),
  });
  fx.explosion(e.x, e.y + 6, 1.5, { debris: true, trauma: 0.2 });
  fx.debrisBurst(e.x, e.y + 10, 20, 560, HULL2);
  fx.shock(e.x, e.y, 440, 0.06, 0.6);
  fx.light(e.x, e.y + 20, 80, 520, [1, 0.55, 0.25], 6, 0.5);
  fx.ring(e.x, e.y, 14, 260, 6, 0.5, [1, 0.6, 0.3], 2.4);
  fx.stop(8); fx.zoomPunch = Math.max(fx.zoomPunch, 0.7);
  fx.text(e.x, e.y + 100, '击毁', '#ff9a4a', 30, 1.2);
  if (e.mode !== 'drop') T.crater(e.x, 44, 9);
  w.sfx('explosion', e.x, { size: 1.6 });
}

export function updateWrecks(w, dt) {
  const T = w.terrain, fx = w.fx;
  for (let i = w.wrecks.length - 1; i >= 0; i--) {
    const k = w.wrecks[i];
    k.t += dt;
    if (k.air) {
      // shot down under its canopies: it falls and hits the ground hard
      k.vy -= 900 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.rot += dt * 1.4 * k.dir;
      const gy = T.heightAt(k.x);
      if (k.y - HB <= gy) {
        k.air = false; k.y = gy + HB; k.rot = Math.atan((T.heightAt(k.x + 32) - T.heightAt(k.x - 32)) / 64);
        fx.explosion(k.x, gy + 10, 1.3, { debris: true }); fx.dust(k.x, gy, 40, 70, 340); T.crater(k.x, 46, 16);
        w.town.blast(w, k.x, gy, 90, 60);
        w.sfx('explosion', k.x, { size: 1.3 });
      }
    } else k.y = T.heightAt(k.x) + HB;
    // the turret, spinning through the air
    const u = k.tur;
    if (!u.done) {
      u.vy -= 900 * dt; u.x += u.vx * dt; u.y += u.vy * dt; u.a += u.spin * dt;
      if (Math.random() < 0.9) fx.fire(u.x, u.y, rr(-30, 30), rr(-10, 30), rr(9, 14), 0.3);
      if (Math.random() < 0.6 * fx.k) fx.smoke(u.x, u.y, 0, 20, 10, 1.2, false, [0.08, 0.06, 0.1]);
      const gy = T.heightAt(u.x);
      if (u.y <= gy + 10 && u.vy < 0) {
        u.done = true; u.y = gy + 10;
        fx.explosion(u.x, gy + 8, 0.7); fx.dust(u.x, gy, 20, 40, 220); T.crater(u.x, 24, 8);
        w.sfx('land', u.x, {});
        // a falling turret is a weapon too
        for (const o of w.enemies) if (o.state !== 'dying' && o.kind !== 'part' && Math.hypot(o.x - u.x, o.y - u.y) < 70 + o.r) damageEnemy(w, o, 90, u.x, u.y + 30, { chain: true, stop: 0 });
      }
    }
    // ammunition cooking off
    while (k.cook.length && k.t >= k.cook[0]) {
      k.cook.shift();
      fx.explosion(k.x + rr(-24, 24), k.y + 12, 0.5);
      for (let j = 0; j < 3; j++) fx.ember(k.x + rr(-10, 10), k.y + 20, rr(-160, 160), rr(380, 700), 3, 1.1, [1, 0.6, 0.25]);
      fx.light(k.x, k.y + 30, 60, 300, [1, 0.6, 0.3], 4, 0.18);
      w.sfx('explosion', k.x, { size: 0.4 });
    }
    // it burns down
    const heat = Math.max(0, 1 - k.t / 9);
    if (!k.air && Math.random() < 0.8 * heat) fx.fire(k.x + rr(-30, 30), k.y + 18, rr(-20, 20), rr(30, 80), rr(10, 18) * heat + 6, 0.5);
    if (Math.random() < 0.7 * fx.k * (0.3 + heat)) fx.smoke(k.x + rr(-20, 20), k.y + 26, w.wind.v * 30, rr(40, 80), rr(14, 24), 2.6, false, [0.07, 0.05, 0.08]);
    if (heat > 0) fx.light(k.x, k.y + 24, 50, 200 * heat + 60, [1, 0.5, 0.2], 2.4 * heat * (0.75 + 0.25 * Math.random()), 0.05);
    if (k.t > 10) w.wrecks.splice(i, 1);
  }
}

// ---------------------------------------------------------------------------------------------
function hullParts(L0, LA, e, F, colA, colB, colC, glowK, tm) {
  const d = e.dir, rot = e.rot, P = (lx, ly, hw, hh, r, rad, col, bevel = 3, emis = 0) => { const p = lp(e, lx, ly); L0.rbox(p.x, p.y, hw, hh * (1 - 0.32 * e.squash), rot + r * d, rad, col, bevel, emis, M, F); };
  // tracks, links and road wheels with red hubs
  P(0, 10, 57, 10, 0, 10, TRACK, 4);
  for (let i = 0; i < 16; i++) {
    const lx = ((i * 7.2 + e.odo * d) % 115 + 115) % 115 - 57.5;
    P(lx, 19.5, 2.4, 1.4, 0, 0.7, WHEEL, 1); P(lx, 0.8, 2.4, 1.4, 0, 0.7, WHEEL, 1);
  }
  for (let i = 0; i < 6; i++) {
    const p = lp(e, -45 + i * 18, 9.5);
    L0.circle(p.x, p.y, 7, WHEEL, 3, 0, M, F);
    if (glowK > 0) LA.glowDot(p.x, p.y, 1.2, 2, RED, 0.8 * glowK);
  }
  const sp = lp(e, 52, 12); L0.circle(sp.x, sp.y, 8.5, WHEEL, 3, 0, M, F);
  // segmented side plates (the scorpion's body), hull, sloped glacis
  for (let i = 0; i < 5; i++) P(-38 + i * 17, 24, 9.5, 5.2, 0.05, 2, i % 2 ? colB : colC, 2.5);
  const hp = lp(e, -2, 32);
  L0.trap(hp.x, hp.y, 52, 7 * (1 - 0.32 * e.squash), 40, rot, 3, colA, 4, 0, M, F);
  P(42, 32, 15, 4, -0.45, 2, colB, 3);
  P(-44, 32, 10, 4, 0.5, 2, colA, 2.5);
  if (glowK > 0) {
    // enemy markings: emissive red, so the tank reads as hostile under any light
    // a dark silhouette drawn in a few thin red lines (skirt, hull lip, glacis)
    P(0, 19.5, 50, 0.8, 0, 0.8, [1, 0.16, 0.22, 1], 1, 1.8 * glowK);
    P(-2, 39.5, 40, 0.6, 0, 0.6, [1, 0.16, 0.22, 1], 1, 1.4 * glowK);
    P(36, 34, 9, 0.7, -0.45, 0.6, [1, 0.16, 0.22, 1], 1, 1.6 * glowK);
    { const q = lp(e, 0, 19.5); LA.glow(q.x, q.y, 50, 0.8, e.rot, 0.8, SH.RBOX, 2.5, RED, 0.45 * glowK); }
  }
  return P;
}

export function drawETank(w, e, L0, LA) {
  const d = e.dir, F = e.flash, T = w.terrain, rot = e.rot, night = w.night ? w.night.k : 0;
  const gy = T.heightAt(e.x);
  // canopies (falling, then collapsing beside it after touchdown)
  if (e.mode === 'drop' || e.canT > 0) {
    const fall = e.mode === 'drop', k = fall ? 1 : e.canT / 1.4;
    for (const [ox, oy, s] of [[-58, 150, 0.9], [0, 172, 1.1], [58, 150, 0.9]]) {
      const cx = fall ? e.x + ox + Math.sin(e.t * 1.3 + ox) * 4 : e.x + ox * (2.2 - k) + d * (1 - k) * 60, cy = fall ? e.y + oy : gy + 14 + oy * 0.25 * k;
      L0.ell(cx, cy, 44 * s, (fall ? 18 : 10 * k + 3) * s, fall ? rot : 0, CANOPY, 6, 0, 1, 0);
      L0.ell(cx, cy - 6 * s, 40 * s, 6 * s, fall ? rot : 0, CANOPY2, 3, 0, 1, 0);
      L0.ell(cx, cy + 1, 13 * s, (fall ? 17 : 9 * k + 2) * s, fall ? rot : 0, [0.62, 0.16, 0.2, 1], 3, 0, 1, 0); // red centre panel
      if (fall) { const a = lp(e, ox * 0.3, 52); L0.rbox((a.x + cx) / 2, (a.y + cy - 14) / 2, 0.7, Math.hypot(cx - a.x, cy - 14 - a.y) / 2, Math.atan2(cy - 14 - a.y, cx - a.x) - Math.PI / 2, 0.5, CANOPY2, 0.5, 0, 0, 0); }
    }
    if (e.mode === 'drop' && e.retro) for (const sx of [-34, 34]) { const p = lp(e, sx * d, -2); LA.glowDot(p.x, p.y, 8, 20, HOT, 3); }
  }
  if (e.mode !== 'drop') L0.blob(e.x, gy + 2, 64, 7, [0, 0, 0, 0.55], 10);
  hullParts(L0, LA, e, F, HULL, HULL2, HULL3, 1);

  // barrel behind the turret
  const pv = pivot(e), a = barAng(e), rec = e.recoil * 12;
  const bc = Math.cos(a), bs = Math.sin(a);
  L0.rbox(pv.x + bc * (30 - rec), pv.y + bs * (30 - rec), 30, 3.4, a, 2, HULL2, 2, 0, M, F);
  L0.rbox(pv.x + bc * (58 - rec), pv.y + bs * (58 - rec), 5.5, 4.8, a, 1.5, TRIM, 2, 0, M, F);
  // angular turret set back on the hull, hatch, red eye
  const tp = lp(e, -6, 44);
  L0.trap(tp.x, tp.y, 27, 8.5 * (1 - 0.32 * e.squash), 18, rot, 3, HULL3, 4, 0, M, F);
  const hh = lp(e, -12, 53); L0.circle(hh.x, hh.y, 5, HULL2, 2.5, 0, M, F);
  const aiming = e.mode === 'aim', lockOn = aiming && e.aimT > e.aimMax - 0.38;
  const eye = lp(e, 17, 46);
  { const q = lp(e, -6, 52.5); L0.rbox(q.x, q.y, 17, 0.6, rot, 0.6, [1, 0.16, 0.22, 1], 1, 1.4, M, 0); } // turret roof seam
  LA.glowDot(eye.x, eye.y, 2.4, 5, RED, aiming ? (lockOn ? 3.2 : 2.2) : 1.1 + 0.4 * Math.sin(w.time * 3 + e.id));
  // scorpion-tail antenna curling over the turret, a blinking sting
  let prev = lp(e, -24, 50);
  for (let i = 1; i <= 6; i++) {
    const u = i / 6, ax = -24 + (-50 + 24) * 2 * u * (1 - u) + (-8 + 24) * u * u, ay = 50 + (98 - 50) * 2 * u * (1 - u) + (104 - 50) * u * u;
    const p = lp(e, ax, ay);
    L0.rbox((p.x + prev.x) / 2, (p.y + prev.y) / 2, Math.hypot(p.x - prev.x, p.y - prev.y) / 2 + 0.6, 1.3 - u * 0.5, Math.atan2(p.y - prev.y, p.x - prev.x), 0.6, i % 2 ? HULL3 : HULL2, 0.8, 0, M, F);
    prev = p;
  }
  LA.glowDot(prev.x, prev.y, 2, 5, RED, Math.sin(w.time * 7 + e.id) > 0 ? 2 : 0.4);
  // headlights (and their beams at night)
  const hl = lp(e, 55, 27);
  LA.glowDot(hl.x, hl.y, 2.6, 7, [1, 0.92, 0.75, 1], 2.2);
  if (night > 0.25 && e.mode !== 'drop') {
    const ad = (d > 0 ? -0.1 : Math.PI + 0.1) + rot, L = 280, c = Math.cos(ad), s = Math.sin(ad);
    LA.push(hl.x + c * L / 2, hl.y + s * L / 2, Math.tan(0.2) * L, L / 2, Math.atan2(-s, -c) - Math.PI / 2, 0, SH.TRI, 40, 1, 0.9, 0.7, 1, 0.12 * night, 3, 0, 0);
  }
  // rangefinder laser painting the player while it aims
  if (aiming) {
    const t = w.tank, m = muzzle(e), tx = e.lockX, ty = e.lockY + 22; // paint the hull, not the ground under it
    const fl = lockOn ? (Math.sin(w.time * 60) > 0 ? 1 : 0.3) : 0.55 + 0.25 * Math.sin(w.time * 25);
    LA.glowLine(eye.x, eye.y, tx, ty, lockOn ? 1.3 : 0.9, 5, lockOn ? [1, 0.55, 0.55, 1] : RED, 1.6 * fl);
    LA.push(tx, ty, 26 - 12 * Math.min(1, e.aimT / e.aimMax), 1.4, 0, 0, SH.RING, 2.5, 1, 0.2, 0.25, 1, 2 * fl, 3, 0, 0);
    LA.glowDot(m.x, m.y, 3, 5, RED, 0.8 * fl);
    if (!t.dead) LA.glowDot(tx, ty, 3, 6, RED, 2 * fl);
  }
}

export function drawHeavy(w, b, L0, LA) {
  const a = Math.atan2(b.vy, b.vx), u = Math.min(1, b.age / Math.max(0.2, b.tt));
  // impact marker on the ground: glow pool, a ring closing in as it falls, a column of light
  const pulse = 0.6 + 0.4 * Math.sin(w.time * (10 + u * 18));
  LA.glow(b.ix, b.iy + 3, 58, 5, 0, 5, SH.ELL, 8, RED, 0.9 * pulse);
  LA.push(b.ix, b.iy + 4, 18 + 46 * (1 - u), 1.6, 0, 0, SH.RING, 3, 1, 0.25, 0.25, 1, 1.4 + u, 3, 0, 0);
  LA.glowLine(b.ix, b.iy, b.ix, b.iy + 200, 1.4, 14, RED, 0.35 * pulse);
  // the shell: dark slug in a red-hot halo with a short streak
  LA.glowLine(b.x - Math.cos(a) * 34, b.y - Math.sin(a) * 34, b.x, b.y, 2.6, 9, HOT, 2.2);
  L0.rbox(b.x, b.y, 8, 3.6, a, 3, HULL3, 2, 0, 0);
  LA.glowDot(b.x, b.y, 6, 16, EMBER, 2.4);
}

export function drawWrecks(w, L0, LA) {
  const cam = w.camera;
  for (const k of w.wrecks) {
    if (Math.abs(k.x - cam.x) > cam.halfW + 200) continue;
    const heat = Math.max(0, 1 - k.t / 9);
    const e = { x: k.x, y: k.y, dir: k.dir, rot: k.rot, squash: 0, odo: 0 };
    if (!k.air) L0.blob(k.x, w.terrain.heightAt(k.x) + 2, 64, 7, [0, 0, 0, 0.55], 10);
    hullParts(L0, LA, e, 0, ASH, ASH2, ASH2, 0);
    // glowing cracks where the turret was
    const f = heat * (0.7 + 0.3 * Math.random());
    for (const [lx, ly, hw] of [[-6, 40, 20], [20, 33, 10], [-30, 30, 8]]) { const p = lp(e, lx, ly); LA.glow(p.x, p.y, hw, 1.4, k.rot, 1.4, SH.RBOX, 5, EMBER, 2.4 * f); }
    const u = k.tur;
    const tc = Math.cos(u.a), ts = Math.sin(u.a), ba = u.a + u.bar;
    L0.rbox(u.x + Math.cos(ba) * 26, u.y + Math.sin(ba) * 26, 28, 3.2, ba, 2, ASH2, 2, 0, 0, 0);
    L0.trap(u.x, u.y, 27, 8.5, 18, u.a, 3, u.done ? ASH2 : HULL3, 4, 0, 0, 0);
    if (!u.done) LA.glowDot(u.x - ts * 4, u.y + tc * 4, 14, 26, EMBER, 1.6);
    else LA.glowDot(u.x, u.y, 6, 14, EMBER, 1.2 * f);
  }
}

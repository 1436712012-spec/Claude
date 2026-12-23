import { SKILLS } from '../data/tanks.js';
import { damageEnemy, splash } from './combat.js';
import { SH } from '../gfx/shapes.js';

const rr = (a, b) => a + (b - a) * Math.random();
const TAU = Math.PI * 2;
const LANCE_T = 5, SPIN_T = 0.95, SPIN_N = 18;

/**
 * One signature skill per chassis (R / the skill button). Each is built from the game's existing
 * systems so it reads as part of the same world:
 *   烛龙 lance  — the searchlight becomes a burning lance (the Night cone, now dealing damage)
 *   天穹裂 dome — a giant shell that bursts into seven flak clouds (the cannon's own clouds, scaled up)
 *   回旋 spin   — a back-flip in bullet time spraying homing micro-missiles (the missile system)
 */
export function initSkill(t) {
  const id = t.ty.skill;
  t.sk = { id, cd: 3, max: SKILLS[id].cd, t: 0, tick: 0, shell: null, subs: [], ghosts: [], n: 0, gT: 0, dir: 1 };
  t.spinA = 0;
}

export function skillReady(t) { return !!t.sk && t.sk.cd <= 0 && t.sk.t <= 0 && !t.sk.shell && !t.dead; }

export function useSkill(w) {
  const t = w.tank, s = t.sk;
  if (!skillReady(t)) return false;
  s.cd = s.max;
  START[s.id](w, t, s);
  w.fx.text(t.x, t.y + 175, SKILLS[s.id].name, SKILLS[s.id].col, 34, 1.4);
  w.sfx('skill', t.x, { id: s.id });
  return true;
}

export function updateSkill(w, dt) {
  const t = w.tank, s = t.sk;
  if (!s) return;
  s.cd = Math.max(0, s.cd - dt * (w.combo.odT > 0 ? 1.6 : 1));
  UPDATE[s.id](w, t, s, dt);
  for (const g of s.ghosts) g.life -= dt;
  s.ghosts = s.ghosts.filter((g) => g.life > 0);
}

export function drawSkill(w, L0, LA) {
  const t = w.tank, s = t.sk;
  if (s) DRAW[s.id](w, t, s, L0, LA);
}

export function skillLights(w, out) {
  const t = w.tank, s = t.sk;
  if (!s) return;
  if (s.id === 'lance' && s.t > 0 && !t.dead) {
    const p = w.night.lamp(w), c = Math.cos(w.night.ang), sn = Math.sin(w.night.ang);
    for (const d of [260, 700]) out.push({ x: p.x + c * d, y: p.y + sn * d, z: 70, r: 380, col: [1, 0.72, 0.4], i: 2.4 * lanceK(s) });
  }
  if (s.id === 'dome' && s.shell) out.push({ x: s.shell.x, y: s.shell.y, z: 60, r: 320, col: [1, 0.7, 0.35], i: 4 });
}

const lanceK = (s) => Math.max(0, Math.min(1, (LANCE_T - s.t) / 0.25, s.t / 0.4));

// ---------------------------------------------------------------------------------------------
const START = {
  lance(w, t, s) {
    s.t = LANCE_T; s.tick = 0;
    const p = w.night.lamp(w);
    w.fx.shock(p.x, p.y, 260, 0.05, 0.5);
    w.fx.glow(p.x, p.y, 40, 0.3, [1, 0.85, 0.55], 4);
    w.fx.pulse(0.05, 0.004, 0.02);
    w.sfx('laserOn', t.x, {});
  },
  dome(w, t, s) {
    const m = t.muzzle(), gy = w.terrain.heightAt(t.aimX);
    const tx = t.aimX, ty = Math.max(t.aimY, gy + 200);
    s.shell = { x0: m.x, y0: m.y, tx, ty, cx: (m.x + tx) / 2, cy: Math.max(m.y, ty) + 260 + Math.abs(tx - m.x) * 0.15, u: 0, T: 0.62, x: m.x, y: m.y, trail: [] };
    w.fx.muzzle(m.x, m.y, t.barrelAng, 2.6);
    w.fx.shock(m.x, m.y, 320, 0.06, 0.45);
    t.recoil = 26; t.recoilV = 0; t.vx -= t.f * 260;
    w.fx.addTrauma(0.55); w.fx.stop(5); w.fx.zoomPunch = Math.max(w.fx.zoomPunch, 0.6); w.fx.pulse(0.06, 0.005, 0.03);
    w.sfx('cannon', m.x, { tier: 3 });
  },
  spin(w, t, s) {
    s.t = SPIN_T; s.n = 0; s.gT = 0; s.dir = -t.f;
    t.air = true; t.vy = Math.max(t.vy, 940); t.thrustT = 1.0; t.invuln = Math.max(t.invuln, 1.4);
    w.fx.slow(0.6, 0.38);
    w.fx.dust(t.x, t.y + 2, 30, 70, 300);
    w.fx.ring(t.x, t.y + 30, 10, 220, 5, 0.5, [0.45, 0.9, 1], 3);
    w.fx.addTrauma(0.3);
    w.sfx('jump', t.x, {});
  },
};

// ---------------------------------------------------------------------------------------------
const UPDATE = {
  lance(w, t, s, dt) {
    if (s.t <= 0) return;
    s.t -= dt;
    if (t.dead) { s.t = 0; return; }
    const N = w.night, p = N.lamp(w), fx = w.fx;
    s.tick -= dt;
    if (s.tick <= 0) {
      s.tick = 0.1;
      const dmg = 10 * (1 + 0.05 * Math.max(0, (w.wave.n || 1) - 1));
      for (const e of w.enemies) {
        if (e.state === 'dying' || e.dead || !N.inCone(w, e.x, e.y)) continue;
        damageEnemy(w, e, dmg, e.x + rr(-8, 8), e.y + rr(-6, 6), { stop: 0, sparks: 6, color: [1, 0.75, 0.35], noOD: true, dot: true });
        e.spot = 0.6;
        fx.glow(e.x, e.y, 26, 0.12, [1, 0.7, 0.35], 1.6);
      }
      // it also burns bombs and bullets out of the air
      for (let i = w.bombs.length - 1; i >= 0; i--) {
        const b = w.bombs[i];
        if (!N.inCone(w, b.x, b.y)) continue;
        fx.explosion(b.x, b.y, 0.6); w.bombs.splice(i, 1); w.score += 20;
      }
      for (let i = w.ebullets.length - 1; i >= 0; i--) {
        const b = w.ebullets[i];
        if (!N.inCone(w, b.x, b.y)) continue;
        fx.sparks(b.x, b.y, 0, 1, 4, 200, [1, 0.75, 0.35]); w.ebullets.splice(i, 1);
      }
    }
    // embers peel off the lance
    const c = Math.cos(N.ang), sn = Math.sin(N.ang);
    for (let i = 0; i < 2; i++) {
      const d = rr(60, N.len * 0.9);
      fx.ember(p.x + c * d + rr(-12, 12), p.y + sn * d + rr(-12, 12), rr(-30, 30), rr(-60, 20), 2.6, 0.7, [1, 0.6, 0.25]);
    }
    if (Math.random() < 0.3) w.sfx('laserHit', p.x + c * 300, {});
  },
  dome(w, t, s, dt) {
    const fx = w.fx;
    const sh = s.shell;
    if (sh) {
      sh.u += dt / sh.T;
      const u = Math.min(1, sh.u), a = 1 - u;
      const nx = a * a * sh.x0 + 2 * a * u * sh.cx + u * u * sh.tx, ny = a * a * sh.y0 + 2 * a * u * sh.cy + u * u * sh.ty;
      sh.trail.push([sh.x, sh.y]); if (sh.trail.length > 14) sh.trail.shift();
      sh.vx = (nx - sh.x) / Math.max(dt, 1e-4); sh.vy = (ny - sh.y) / Math.max(dt, 1e-4);
      sh.x = nx; sh.y = ny;
      fx.fire(sh.x, sh.y, -sh.vx * 0.05, -sh.vy * 0.05, 18, 0.25);
      fx.smoke(sh.x, sh.y, -sh.vx * 0.04, -sh.vy * 0.04 + 20, 14, 1.4, true, [0.22, 0.16, 0.2]);
      if (sh.u >= 1) detonate(w, t, s);
    }
    for (const b of s.subs) {
      b.t -= dt;
      if (b.t <= 0 && !b.done) { b.done = true; subBurst(w, t, b.x, b.y); }
    }
    s.subs = s.subs.filter((b) => !b.done);
  },
  spin(w, t, s, dt) {
    if (s.t <= 0) { t.spinA = 0; return; }
    s.t -= dt;
    const prog = Math.min(1, 1 - s.t / SPIN_T);
    t.spinA = prog * TAU * s.dir;
    // afterimages
    s.gT -= dt;
    if (s.gT <= 0) { s.gT = 0.035; s.ghosts.push({ x: t.x, y: t.y, a: t.ang + t.spinA, f: t.f, life: 0.32, max: 0.32 }); }
    // missiles leave the turret roof in a ring as it comes round
    const cands = w.enemies.filter((e) => e.state !== 'dying' && !e.dead && Math.abs(e.x - w.camera.x) < w.camera.halfW * 1.2);
    while (s.n < SPIN_N && prog >= s.n / SPIN_N) {
      const a = t.ang + t.spinA + Math.PI / 2 + rr(-0.12, 0.12), top = t.T(0, 62);
      const tgt = cands.length ? cands[s.n % cands.length] : null;
      w.missiles.push({ x: top.x, y: top.y, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, t: 0, target: tgt, rot: a, speed: 520, smokeT: 0, dmg: 48, sr: 58 });
      w.fx.glow(top.x, top.y, 18, 0.08, [0.6, 0.9, 1], 2.4);
      if (s.n % 3 === 0) w.sfx('missile', t.x, {});
      s.n++;
    }
    if (s.t <= 0) { t.spinA = 0; w.fx.ring(t.x, t.y + 40, 10, 160, 4, 0.4, [0.45, 0.9, 1], 2.4); }
  },
};

function detonate(w, t, s) {
  const fx = w.fx, sh = s.shell, x = sh.tx, y = sh.ty;
  s.shell = null;
  fx.shock(x, y, 760, 0.1, 0.9);
  fx.light(x, y, 300, 1400, [1, 0.7, 0.38], 4.5, 0.6);
  fx.ring(x, y, 20, 540, 7, 0.7, [1, 0.7, 0.36], 2.2);
  fx.ring(x, y, 10, 320, 3.5, 0.5, [1, 0.92, 0.75], 2.0);
  fx.glow(x, y, 120, 0.22, [1, 0.72, 0.42], 1.4);
  fx.explosion(x, y, 1.4);
  fx.addTrauma(0.8); fx.stop(7); fx.slow(0.45, 0.35); fx.pulse(0.1, 0.008, 0.03);
  w.sfx('explosion', x, { size: 3 });
  // the blast wave clears the air around it
  for (let i = w.bombs.length - 1; i >= 0; i--) { const b = w.bombs[i]; if (Math.hypot(b.x - x, b.y - y) < 470) { fx.explosion(b.x, b.y, 0.6); w.bombs.splice(i, 1); w.score += 20; } }
  for (let i = w.ebullets.length - 1; i >= 0; i--) { const b = w.ebullets[i]; if (Math.hypot(b.x - x, b.y - y) < 470) { fx.sparks(b.x, b.y, 0, 1, 3, 200, [1, 0.8, 0.5]); w.ebullets.splice(i, 1); } }
  s.subs = [{ x, y, t: 0.02 }];
  const a0 = rr(0, TAU);
  for (let k = 0; k < 6; k++) {
    const a = a0 + k * TAU / 6;
    s.subs.push({ x: x + Math.cos(a) * 175, y: y + Math.sin(a) * 145, t: 0.08 + k * 0.065 });
  }
}

function subBurst(w, t, x, y) {
  const fx = w.fx, R = 125, mult = (1 + 0.18 * (w.arms.lv('cannon') - 1)) * (t.ty.cannon || 1);
  fx.flakBurst(x, y, R, 3, false, 0.42);
  splash(w, x, y, R, 130 * mult, { color: [1, 0.7, 0.35] });
  const cl = { x, y, R: R * 0.85, age: 0, life: 5.5, dps: 38 * mult, tick: 0.2, puffs: [], plasma: false, tier: 3 };
  for (let i = 0; i < 11; i++) {
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * cl.R * 0.78;
    cl.puffs.push({ ox: Math.cos(a) * r, oy: Math.sin(a) * r * 0.85, r: cl.R * (0.34 + Math.random() * 0.26), rot: Math.random() * TAU, seed: Math.random() * 7, spin: (Math.random() - 0.5) * 0.3 });
  }
  w.clouds.push(cl);
  fx.addTrauma(0.18);
  w.sfx('flak', x, { tier: 3 });
}

// ---------------------------------------------------------------------------------------------
const DRAW = {
  lance(w, t, s, L0, LA) {
    if (s.t <= 0 || t.dead) return;
    const N = w.night, p = N.lamp(w), k = lanceK(s), fl = 0.85 + 0.15 * Math.random();
    const c = Math.cos(N.ang), sn = Math.sin(N.ang), L = N.len;
    const ex = p.x + c * L, ey = p.y + sn * L;
    // a gold cone over the searchlight's, then the white-hot core
    const hw = Math.tan(0.13) * L, rot = Math.atan2(-sn, -c) - Math.PI / 2;
    LA.push(p.x + c * L / 2, p.y + sn * L / 2, hw, L / 2, rot, 0, SH.TRI, 50, 1, 0.6, 0.25, 1, 0.16 * k, 3, 0, 0);
    LA.glowLine(p.x, p.y, ex, ey, 10, 40, [1, 0.5, 0.18, 1], 0.5 * k * fl);
    LA.glowLine(p.x, p.y, ex, ey, 2.6, 10, [1, 0.93, 0.72, 1], 2.6 * k * fl);
    LA.glowDot(p.x + c * 6, p.y + sn * 6, 10, 30, [1, 0.85, 0.6, 1], 4 * k);
  },
  dome(w, t, s, L0, LA) {
    const sh = s.shell;
    if (!sh) return;
    const tr = sh.trail;
    for (let i = 1; i < tr.length; i++) LA.glowLine(tr[i - 1][0], tr[i - 1][1], tr[i][0], tr[i][1], 4 * i / tr.length, 12, [1, 0.55, 0.2, 1], 1.4 * i / tr.length);
    const a = Math.atan2(sh.vy || 0, sh.vx || 1);
    L0.rbox(sh.x, sh.y, 16, 7, a, 6, [0.3, 0.26, 0.3, 1], 3, 0, 0);
    LA.glowDot(sh.x, sh.y, 14, 46, [1, 0.72, 0.35, 1], 4.2);
    // aim marker where it will split
    const pulse = 0.6 + 0.4 * Math.sin(w.time * 30);
    LA.push(sh.tx, sh.ty, 175, 2, 0, 0, SH.RING, 4, 1, 0.6, 0.3, 1, 0.9 * pulse, 3, 0, 0);
  },
  spin(w, t, s, L0, LA) {
    const col = t.pal.a1;
    for (const g of s.ghosts) {
      const f = g.life / g.max;
      LA.glow(g.x - Math.sin(g.a) * 40, g.y + Math.cos(g.a) * 40, 58, 22, g.a, 10, SH.RBOX, 14, col, 0.7 * f * f);
    }
  },
};

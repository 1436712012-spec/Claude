import { SH } from '../gfx/shapes.js';
import { damageEnemy, splash } from './combat.js';
import { seen } from './night.js';
import { rr, TAU, hsv, nearest, cluster, shove, segDist } from './armsutil.js';

/**
 * Evolved forms of the auxiliary weapons. A weapon at level 5 that takes its evolution card keeps its identity
 * and gains a second idea on top of it. Each entry is both the card and the behaviour:
 *   replace                       true: runs instead of the weapon's own update/draw, otherwise after them
 *   init(s)                       extra state on the weapon's slot
 *   update/draw/lights/attractors same meaning as in the weapon definitions
 */

const WHITE = [1, 1, 1, 1];
const sin = Math.sin, cos = Math.cos;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const alive = (e) => e.state !== 'dying' && !e.dead;

/** four-point glint: two crossed needles over a hot dot */
function glint(LA, x, y, r, col, i, rot = 0) {
  LA.glow(x, y, r, 0.8, rot, 0, SH.ELL, 1.2, col, i);
  LA.glow(x, y, r, 0.8, rot + Math.PI / 2, 0, SH.ELL, 1.2, col, i);
  LA.glowDot(x, y, 1.7, 3.6, WHITE, i * 0.9);
}
/** steer a small projectile {x,y,a,sp,t,seat} at one of the nearest planes; `seat` spreads a volley over several */
function chase(w, b, dt, top) {
  if (!b.tg || !alive(b.tg) || !w.enemies.includes(b.tg)) {
    const near = w.enemies.filter(seen).map((e) => [Math.hypot(e.x - b.x, e.y - b.y), e]).filter((q) => q[0] < 1100).sort((p, q) => p[0] - q[0]);
    b.tg = near.length ? near[b.seat % Math.min(5, near.length)][1] : null;
  }
  b.sp = Math.min(top, b.sp + 1500 * dt);
  if (!b.tg) return;
  let da = Math.atan2(b.tg.y - b.y, b.tg.x - b.x) - b.a;
  while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
  const turn = (6 + 12 * b.t) * dt; // tightens with age, so nothing circles its target for ever
  b.a += Math.max(-turn, Math.min(turn, da));
}
function touching(w, b, pad) {
  for (const e of w.enemies) if (e.state !== 'dying' && Math.hypot(e.x - b.x, e.y - b.y) < e.r + pad) return e;
  return null;
}
function inside(px, py, V) {
  let c = false;
  for (let i = 0, j = V.length - 1; i < V.length; j = i++) {
    const a = V[i], b = V[j];
    if ((a.y > py) !== (b.y > py) && px < (b.x - a.x) * (py - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
/** heart of the densest group, whether or not it can be seen in the dark */
function densest(w, x, range, rad) {
  let best = null, bs = 0;
  for (const e of w.enemies) {
    if (!alive(e) || Math.abs(e.x - x) > range) continue;
    let sc = 0, cx = 0, cy = 0;
    for (const o of w.enemies) if (alive(o) && Math.hypot(o.x - e.x, o.y - e.y) < rad) { const k = o.kind === 'bomber' ? 2 : 1; sc += k; cx += o.x * k; cy += o.y * k; }
    if (sc > bs) { bs = sc; best = { x: cx / sc, y: cy / sc, n: sc }; }
  }
  return best;
}
/** the prism on the turret roof, shared with the base weapon */
export function crystal(w, on, L0, LA) {
  const t = w.tank, p = t.T(14, 72);
  L0.rbox(p.x, p.y, 4.6, 6.6, t.ang + 0.78, 1.2, [0.55, 0.75, 1, 0.9], 2.5, 0.25, 2);
  L0.rbox(p.x, p.y, 3, 4.5, t.ang - 0.5, 1, [1, 0.6, 0.9, 0.7], 2, 0.4, 2);
  LA.glowDot(p.x, p.y, 3, 14, [1, 0.8, 1, 1], 1 + 2.5 * on);
}

// ---- 蜂群导弹 -> 星陨: the salvo leaves the sky, comes back as a constellation -------------------
const STARS = 10;
const STAR_RANK = { bomber: 0, etank: 0, part: 0.5, transport: 1, turret: 1, diver: 1, scout: 2, para: 3 };
const SKIES = ['北斗', '天琴', '猎户', '仙后', '天鹅', '天蝎', '御夫', '南十字'];
const missiles = {
  replace: true,
  name: '星陨', glyph: '陨',
  desc: '导弹升空连成星座，再沿连线逐颗坠落：一颗比一颗重，从正上方击穿坦克顶甲',
  stat: '10 颗 · 伤害 105 起，逐颗 +8% · 间隔 5.2s',
  init(s) { s.up = []; s.sky = null; s.falling = []; s.cd = Math.min(s.cd, 0.6); s.cdMax = 5.2; },
  /** ten stars over the visible planes, left to right; planes that take several get them side by side */
  chart(w) {
    const t = w.tank, cam = w.camera;
    const c = w.enemies.filter((e) => seen(e) && !e.dead && Math.abs(e.x - cam.x) < cam.halfW * 1.15)
      .sort((a, b) => (STAR_RANK[a.kind] ?? 2) - (STAR_RANK[b.kind] ?? 2) || Math.abs(a.x - t.x) - Math.abs(b.x - t.x));
    if (!c.length) return null;
    const out = [];
    for (let i = 0; i < STARS; i++) {
      const e = c[i % c.length], again = i >= c.length;
      const n = { e, ox: again ? rr(-95, 95) : 0, oy: (e.ground ? 46 : 0) + (again ? rr(-34, 70) : 0), hit: 0, done: false };
      n.x = e.x + n.ox; n.y = e.y + n.oy;
      out.push(n);
    }
    return out.sort((a, b) => a.x - b.x);
  },
  update(w, s, dt, rate) {
    const fx = w.fx, t = w.tank, cam = w.camera, top = cam.y + cam.halfH + 70;
    s.cd -= dt * rate;
    if (s.cd <= 0 && !s.sky) {
      const nodes = this.chart(w);
      if (!nodes) s.cd = 0.3;
      else {
        s.cd = s.cdMax;
        s.sky = { nodes, t: 0, next: 0, slant: (Math.random() < 0.5 ? -1 : 1) * rr(0.24, 0.42), run: 0, fade: 1 };
        for (let i = 0; i < STARS; i++) s.up.push({ x: t.x - t.f * 14 + (i - 4.5) * 5, y: t.y + 84, vx: (i - 4.5) * 34, vy: 380, t: -i * 0.03, sm: 0 });
        fx.addTrauma(0.22); fx.zoomPunch = Math.max(fx.zoomPunch, 0.25);
        w.sfx('missile', t.x, {});
      }
    }
    for (let i = s.up.length - 1; i >= 0; i--) {
      const m = s.up[i];
      m.t += dt; if (m.t < 0) continue;
      m.vy = Math.min(2100, m.vy + 3000 * dt); m.x += m.vx * dt; m.y += m.vy * dt; m.sm -= dt;
      if (m.sm <= 0) {
        m.sm = 0.018;
        fx.smoke(m.x, m.y - 14, -m.vx * 0.1, 20, 7, 1.0, false, [0.3, 0.26, 0.36]);
        fx.fire(m.x, m.y - 10, 0, -m.vy * 0.12, 8, 0.2);
      }
      if (m.y > top) s.up.splice(i, 1);
    }
    const K = s.sky;
    if (K) {
      const was = K.t; K.t += dt;
      if (was < 0.3 && K.t >= 0.3) {
        w.sfx('starChart', cam.x, {});
        const c = K.nodes[K.nodes.length >> 1]; fx.text(c.x, Math.max(...K.nodes.map((n) => n.y)) + 70, '星陨 · ' + SKIES[(Math.random() * SKIES.length) | 0], '#ffd9f0', 22, 1.5);
      }
      for (const n of K.nodes) {
        n.hit = Math.max(0, n.hit - dt * 3);
        if (!n.done && !alive(n.e)) { const e = nearest(w, n.x, n.y, 460); if (e) { n.e = e; n.oy = e.ground ? 46 : rr(-10, 20); n.ox = rr(-20, 20); } }
        if (alive(n.e)) { const k = Math.min(1, dt * 14); n.x += (n.e.x + n.ox - n.x) * k; n.y += (n.e.y + n.oy - n.y) * k; }
      }
      while (K.next < K.nodes.length && K.t >= 0.95 + K.next * 0.085) {
        const n = K.nodes[K.next];
        s.falling.push({ n, i: K.next, u: 0, x0: n.x + K.slant * (top - n.y), y0: top, x: 0, y: top, tx: 0, ty: top });
        K.next++;
      }
      if (K.next >= K.nodes.length && !s.falling.length) { K.fade -= dt * 2.4; if (K.fade <= 0) s.sky = null; }
    }
    for (let i = s.falling.length - 1; i >= 0; i--) {
      const f = s.falling[i], n = f.n;
      f.u = Math.min(1, f.u + dt / 0.27);
      const q = f.u * f.u * 0.55 + f.u * 0.45;
      f.x = f.x0 + (n.x - f.x0) * q; f.y = f.y0 + (n.y - f.y0) * q;
      const tq = Math.max(0, q - 0.3); f.tx = f.x0 + (n.x - f.x0) * tq; f.ty = f.y0 + (n.y - f.y0) * tq;
      fx.ember(f.x + rr(-4, 4), f.y + rr(-4, 4), rr(-40, 40), rr(20, 120), 2.6, 0.5, f.i % 2 ? [1, 0.55, 0.85] : [1, 0.85, 0.55]);
      if (f.u < 1) continue;
      s.falling.splice(i, 1);
      n.done = true; n.hit = 1;
      const dmg = 105 * (1 + 0.08 * f.i), last = f.i === STARS - 1, gy = w.terrain.heightAt(n.x);
      splash(w, n.x, n.y, last ? 130 : 92, dmg, { stop: last ? 5 : 1, sparks: 12, color: [1, 0.75, 0.9] });
      fx.sparks(n.x, n.y, 0, 1, 20, 620, [1, 0.8, 0.95], Math.PI);
      fx.glow(n.x, n.y, 30, 0.12, [1, 0.85, 0.95], 2.4);
      fx.ring(n.x, n.y, 6, last ? 190 : 96, 2.6, 0.36, [1, 0.7, 0.9], 2);
      fx.light(n.x, n.y, 60, last ? 420 : 260, [1, 0.7, 0.85], last ? 5 : 3.2, 0.28);
      fx.shock(n.x, n.y, last ? 260 : 130, last ? 0.035 : 0.014, 0.35);
      fx.addTrauma(last ? 0.3 : 0.07);
      if (n.y < gy + 70) { w.terrain.crater(n.x, 24, 11); fx.dust(n.x, gy, 14, 30, 200); }
      w.sfx('starHit', n.x, { n: f.i, last });
    }
  },
  draw(w, s, L0, L1, LA) {
    for (const m of s.up) {
      if (m.t < 0) continue;
      L0.rbox(m.x, m.y, 14, 3.2, Math.PI / 2, 3, [0.45, 0.42, 0.55, 1], 2.5, 0, 0);
      LA.glowDot(m.x, m.y - 15, 5, 13, [1, 0.6, 0.35, 1], 2.6);
    }
    const K = s.sky;
    if (K && K.t > 0.3) {
      const N = K.nodes, p = clamp01((K.t - 0.3) / 0.6) * (N.length - 1);
      for (let j = 0; j < N.length - 1; j++) {
        const k = clamp01(p - j); if (k <= 0) break;
        const a = N[j], b = N[j + 1], lit = a.done && b.done ? 0.3 : 0.75 + 0.25 * sin(w.time * 7 + j);
        LA.glowLine(a.x, a.y, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, 0.6, 2.6, [0.72, 0.8, 1, 1], 0.95 * lit * K.fade);
      }
      N.forEach((n, j) => {
        const k = clamp01(p - j + 1) * K.fade; if (k <= 0) return;
        const tw = 0.75 + 0.25 * sin(w.time * 9 + j * 2.1);
        glint(LA, n.x, n.y, 15 * tw + 46 * n.hit * n.hit, n.done ? [1, 0.75, 0.9, 1] : [0.8, 0.88, 1, 1], (n.done ? 0.5 + 2 * n.hit : 1.7) * k, 0.2 * sin(w.time * 2 + j));
      });
    }
    for (const f of s.falling) {
      LA.glowLine(f.tx, f.ty, f.x, f.y, 1.6, 7, [1, 0.45, 0.75, 1], 0.9);
      LA.glowLine((f.tx + f.x) / 2, (f.ty + f.y) / 2, f.x, f.y, 1, 3, [1, 0.92, 0.85, 1], 2.4);
      glint(LA, f.x, f.y, 24, [1, 0.9, 0.95, 1], 2.4, 0.6);
    }
  },
};

// ---- 引力奇点 -> 白洞: what the well swallowed comes back out as homing light ---------------------
const gravity = {
  name: '白洞', glyph: '白',
  desc: '黑洞记住吞掉的每颗炸弹、子弹与敌机，坍缩后翻转成白洞，化作追踪光矢全部喷回',
  stat: '光矢 14 + 吞噬数×2 · 每发 32',
  init(s) { s.whites = []; s.shards = []; s.wid = 0; },
  /** called by the weapon the moment a well collapses */
  open(w, s, g) {
    const ate = g.ate || 0;
    s.whites.push({ id: ++s.wid, x: g.x, y: g.y, r: g.r, age: 0, life: 1.9, ate, n: Math.min(44, 14 + ate * 2), out: 0, spin: g.spin });
    w.fx.text(g.x, g.y + 120, ate ? '白洞 · 吐出 ' + ate : '白洞', '#fff2c8', 28, 1.5);
    w.sfx('whiteHole', g.x, {});
  },
  k(h) { return Math.min(1, h.age / 0.18) * clamp01((h.life - h.age) / 0.35); },
  update(w, s, dt) {
    const fx = w.fx, P = fx.P;
    for (let i = s.whites.length - 1; i >= 0; i--) {
      const h = s.whites[i];
      h.age += dt; h.spin -= dt * 2.2;
      const k = this.k(h), want = Math.floor(h.n * Math.min(1, h.age / 1.35));
      fx.lens('white' + h.id, h.x, h.y, h.r * 0.5 * k, 0.012 * k);
      while (h.out < want) {
        const a = h.out * 2.39996 + h.spin; // golden angle: the shards leave as a sunflower head
        s.shards.push({ x: h.x + cos(a) * 26, y: h.y + sin(a) * 26, a, sp: 420, t: 0, seat: h.out, hue: h.out / h.n, px: h.x, py: h.y });
        h.out++;
        if (h.out % 3 === 0) w.sfx('shard', h.x, { n: h.out });
      }
      // everything still falling near it is blown away
      for (const arr of [w.bombs, w.ebullets]) for (const b of arr) {
        const dx = b.x - h.x, dy = b.y - h.y, d = Math.hypot(dx, dy) + 1;
        if (d < h.r * 1.7) { const f = (1 - d / (h.r * 1.7)) * 900 * dt; b.x += dx / d * f; b.y += dy / d * f; }
      }
      for (let q = 0; q < 4; q++) if (Math.random() < fx.k * k) {
        const a = rr(0, TAU), c = Math.random() < 0.5 ? [1, 0.9, 0.65] : [0.65, 0.9, 1];
        P.emit(h.x + cos(a) * 20, h.y + sin(a) * 20, cos(a) * rr(260, 620), sin(a) * rr(260, 620), rr(0.4, 0.9), rr(2, 3), 1, c[0], c[1], c[2]);
      }
      if (h.age >= h.life) s.whites.splice(i, 1);
    }
    for (let i = s.shards.length - 1; i >= 0; i--) {
      const b = s.shards[i];
      b.t += dt; b.px = b.x; b.py = b.y;
      if (b.t > 0.2) chase(w, b, dt, 980); else b.sp *= 1 - 1.2 * dt;
      b.x += cos(b.a) * b.sp * dt; b.y += sin(b.a) * b.sp * dt;
      const e = touching(w, b, 8), c = hsv(0.55 + 0.6 * b.hue, 0.45, 1);
      if (e) {
        damageEnemy(w, e, 32, b.x, b.y, { stop: 0, dot: true, sparks: 7, color: c });
        fx.glow(b.x, b.y, 16, 0.12, [1, 0.96, 0.85], 2.2);
      }
      if (e || b.t > 3 || b.y < w.terrain.heightAt(b.x)) s.shards.splice(i, 1);
    }
  },
  attractors(s, out) {
    let n = 0;
    for (const h of s.whites) if (n < 2) { out.push(h.x, h.y, -3600 * this.k(h), h.r * 3); n++; } // negative: particles stream outwards
    return n;
  },
  lights(s, out) { for (const h of s.whites) out.push({ x: h.x, y: h.y, z: 80, r: 460, col: [1, 0.95, 0.85], i: 2.4 * this.k(h) }); },
  draw(w, s, L0, L1, LA) {
    for (const h of s.whites) {
      const k = this.k(h), R = 30 * k;
      // six arms unwinding outwards, gold and cyan in turn
      const at = (m, u) => { const a = h.spin + m * TAU / 6 - u * 2.5, r = R * 0.7 + Math.pow(u, 0.85) * h.r * k; return [h.x + cos(a) * r, h.y + sin(a) * r * 0.8]; };
      for (let m = 0; m < 6; m++) for (let j = 0, p = at(m, 0); j < 11; j++) {
        const u = (j + 1) / 11, q = at(m, u);
        LA.glowLine(p[0], p[1], q[0], q[1], 1.3 * (1 - u) + 0.3, 3.2, m % 2 ? [0.4, 0.8, 1, 1] : [1, 0.76, 0.4, 1], 1.15 * Math.pow(1.05 - u, 1.3) * k);
        p = q;
      }
      LA.glowDot(h.x, h.y, R * 0.42, 9, [1, 0.98, 0.92, 1], 3.0 * k);
      LA.glowDot(h.x, h.y, R * 0.8, 26, [0.75, 0.88, 1, 1], 0.5 * k);
      LA.push(h.x, h.y, R * 0.9 + 4 * sin(h.age * 22), 1, 0, 0, SH.RING, 2.4, 1, 0.95, 0.8, 1, 1.8 * k, 3, 0, 0);
      glint(LA, h.x, h.y, 74 * k, [0.9, 0.95, 1, 1], 1.5 * k, h.spin * 0.25);
    }
    for (const b of s.shards) {
      const c = hsv(0.55 + 0.6 * b.hue, 0.45, 1), L = 26 + b.sp * 0.03;
      LA.glowLine(b.x - cos(b.a) * L, b.y - sin(b.a) * L, b.x, b.y, 1.1, 4, c, 1.3);
      LA.glowDot(b.x, b.y, 2, 4.5, WHITE, 2.2);
    }
  },
};

// ---- 棱镜激光 -> 万花筒: the beam folds from plane to plane into a closed figure ---------------------
const PRISM_T = 4.2, PRISM_R = 780;
const prism = {
  replace: true,
  name: '万花筒', glyph: '镜',
  desc: '光束在最多 6 架敌机之间折射，围成彩虹多边形：边与内部都会灼烧，最后碎裂爆开',
  stat: '顶点 75/s · 内部 60/s · 碎裂 90',
  init(s) { s.state = 'cool'; s.cd = Math.min(s.cd, 0.8); s.V = []; s.t = 0; s.tick = 0; s.join = 0; s.hold = 0; },
  /** keep the mirrors that still fly, recruit the nearest planes, order them by bearing so the figure never crosses itself */
  gather(w, s, o) {
    const far = (e) => Math.hypot(e.x - o.x, e.y - o.y);
    const keep = s.V.filter((e) => alive(e) && w.enemies.includes(e) && far(e) < PRISM_R * 1.2);
    const near = w.enemies.filter((e) => seen(e) && !e.dead && !keep.includes(e) && far(e) < PRISM_R).sort((a, b) => far(a) - far(b));
    while (keep.length < 6 && near.length) keep.push(near.shift());
    const brg = (e) => { const a = Math.atan2(e.y - o.y, e.x - o.x); return a < -Math.PI / 2 ? a + TAU : a; };
    s.V = keep.sort((a, b) => brg(a) - brg(b));
  },
  update(w, s, dt, rate) {
    const fx = w.fx, o = w.tank.T(14, 72);
    if (s.state === 'cool') {
      s.cd -= dt * rate;
      if (s.cd > 0) return;
      s.V = []; this.gather(w, s, o);
      if (!s.V.length) { s.cd = 0.25; return; }
      s.state = 'fire'; s.t = 0; s.tick = 0; s.join = 0.3; s.hold = s.V.length;
      w.sfx('kaleido', w.tank.x, {});
      return;
    }
    s.t += dt; s.join -= dt;
    if (s.join <= 0 || s.V.some((e) => !alive(e))) { s.join = 0.3; this.gather(w, s, o); }
    s.hold = Math.max(s.hold, s.V.length);
    if (!s.V.length || s.t > PRISM_T) {
      for (const e of s.V) {
        const n = 16;
        for (let i = 0; i < n; i++) { const a = i / n * TAU, c = hsv(i / n, 0.85, 1); if (Math.random() < fx.k) fx.P.emit(e.x, e.y, cos(a) * rr(180, 520), sin(a) * rr(180, 520), rr(0.4, 0.9), rr(2, 3), 0, c[0], c[1], c[2]); }
        fx.ring(e.x, e.y, 8, 120, 2.4, 0.4, [1, 0.85, 1], 1.8);
        damageEnemy(w, e, 90, e.x, e.y, { stop: 2, sparks: 10, color: [1, 0.8, 1] });
      }
      if (s.V.length) { fx.shock(o.x + (s.V[0].x - o.x) * 0.5, o.y + (s.V[0].y - o.y) * 0.5, 300, 0.03, 0.4); w.sfx('glass', s.V[0].x, {}); }
      s.state = 'cool'; s.cd = 2.6; s.V = [];
      return;
    }
    s.tick -= dt;
    if (s.tick <= 0) {
      s.tick += 0.1;
      const P = [o, ...s.V], m = P.length, solo = m === 2;
      for (const e of w.enemies) {
        if (e.state === 'dying') continue;
        let d = 0;
        if (s.V.includes(e)) d = solo ? 18 : 7.5; // one plane alone takes the whole bundle
        else if (solo ? segDist(e.x, e.y, o.x, o.y, P[1].x, P[1].y).d < e.r + 8 : inside(e.x, e.y, P)) d = 6;
        else if (!solo) for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % m]; if (segDist(e.x, e.y, a.x, a.y, b.x, b.y).d < e.r + 8) { d = 5; break; } }
        if (d) damageEnemy(w, e, d, e.x + rr(-10, 10), e.y + rr(-6, 6), { stop: 0, dot: true, sparks: 2, color: hsv(Math.random(), 0.7, 1) });
      }
      if (Math.random() < 0.35) w.sfx('laserHit', s.V[0] ? s.V[0].x : o.x, {});
    }
    for (const e of s.V) if (Math.random() < 0.5 * fx.k) { const c = hsv(Math.random(), 0.8, 1); fx.P.emit(e.x, e.y, rr(-220, 220), rr(-160, 260), rr(0.2, 0.5), rr(1.6, 2.4), 0, c[0], c[1], c[2]); }
  },
  centre(w, s) {
    const o = w.tank.T(14, 72); let x = o.x, y = o.y;
    for (const e of s.V) { x += e.x; y += e.y; }
    return { x: x / (s.V.length + 1), y: y / (s.V.length + 1) };
  },
  lights(s, out, w) {
    if (s.state !== 'fire' || !s.V.length) return;
    const c = this.centre(w, s);
    out.push({ x: c.x, y: c.y, z: 80, r: 420, col: hsv(s.t * 0.3, 0.45, 1), i: 1.5 });
  },
  draw(w, s, L0, L1, LA) {
    if (w.tank.dead) return;
    const on = s.state === 'fire' && s.V.length > 0;
    crystal(w, on ? 1 : 0.25, L0, LA);
    if (!on) return;
    const o = w.tank.T(14, 72), P = [o, ...s.V], m = P.length, tt = s.t;
    const close = Math.min(1, (PRISM_T - tt) / 0.25 + 0.25), open = clamp01(tt / 0.45);
    if (m === 2) {
      // a single plane: the bundle braids into a spindle
      const e = P[1], dx = e.x - o.x, dy = e.y - o.y, L = Math.hypot(dx, dy) + 1;
      for (let q = 0; q < 6; q++) {
        const bow = sin(tt * 6 + q * 1.05) * 38 * open, mx = o.x + dx / 2 - dy / L * bow, my = o.y + dy / 2 + dx / L * bow, c = hsv(q / 6 + tt * 0.15, 1, 1);
        LA.glowLine(o.x, o.y, mx, my, 0.9, 2.8, c, 1.5 * close); LA.glowLine(mx, my, e.x, e.y, 0.9, 2.8, c, 1.5 * close);
      }
    } else {
      for (let i = 0; i < m; i++) {
        const a = P[i], b = P[(i + 1) % m], k = clamp01(open * m - i); if (k <= 0) continue;
        const hx = a.x + (b.x - a.x) * k, hy = a.y + (b.y - a.y) * k, L = Math.hypot(hx - a.x, hy - a.y) + 1, nx = -(hy - a.y) / L, ny = (hx - a.x) / L;
        for (let q = -1; q <= 1; q++) { // dispersion: three colours fan apart along each side and breathe
          const sp = q * (4 + 2.5 * sin(tt * 5 + i * 1.7)), c = hsv(i / m + tt * 0.15 + q * 0.1, 1, 1);
          LA.glowLine(a.x + nx * sp * 0.4, a.y + ny * sp * 0.4, hx + nx * sp, hy + ny * sp, 0.9, 2.8, c, 1.35 * close);
        }
        LA.glowLine(a.x, a.y, hx, hy, 0.5, 1.4, WHITE, 0.45 * close);
      }
      // inside, curve stitching: strings slide along each pair of sides and wrap a moving curve round every corner
      const stitch = (a, b, c, d, S, hue, i) => {
        for (let q = 0; q < S; q++) {
          const u = (q + tt * 0.9) % S / S; // each string fades in at one end of its run and out at the other
          LA.glowLine(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, c.x + (d.x - c.x) * u, c.y + (d.y - c.y) * u, 0.45, 1.7, hsv(hue + u / m, 0.95, 1), i * 4 * u * (1 - u) * open * close);
        }
      };
      for (let i = 0; i < m; i++) {
        const V = (k) => P[(i + k) % m], hue = i / m + tt * 0.15;
        stitch(V(0), V(1), V(1), V(2), m > 5 ? 6 : 8, hue, 0.8);
        if (m > 4) stitch(V(0), V(1), V(2), V(3), 5, hue + 0.4, 0.5);
      }
    }
    for (const e of s.V) {
      glint(LA, e.x, e.y, 26 + 5 * sin(tt * 18 + e.id), [1, 0.92, 1, 1], 1.5 * close, tt * 1.4);
      LA.push(e.x, e.y, e.r * 0.8 + 3 * sin(tt * 16), 1, 0, 0, SH.RING, 2.2, 1, 0.85, 1, 1, 1.0 * close, 3, 0, 0);
    }
  },
};

// ---- 烟花榴弹 -> 千轮菊: seven seeds look for their own planes, the heart writes a character -----------
const WORDS = ['守', '夜', '灯', '火'];
const glyphs = new Map();
/** Zhang-Suen thinning: wears a bitmap down to one-pixel strokes, whatever the weight of the system font */
function skeleton(B, N) {
  for (let changed = true; changed;) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      const off = [];
      for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
        const i = y * N + x; if (!B[i]) continue;
        const p = [B[i - N], B[i - N + 1], B[i + 1], B[i + N + 1], B[i + N], B[i + N - 1], B[i - 1], B[i - N - 1]]; // clockwise from north
        let n = 0, turns = 0;
        for (let k = 0; k < 8; k++) { n += p[k]; if (!p[k] && p[(k + 1) % 8]) turns++; }
        if (n < 2 || n > 6 || turns !== 1) continue;
        if (pass ? p[0] * p[2] * p[6] || p[0] * p[4] * p[6] : p[0] * p[2] * p[4] || p[2] * p[4] * p[6]) continue;
        off.push(i);
      }
      for (const i of off) B[i] = 0;
      if (off.length) changed = true;
    }
  }
}
/** evenly spaced points along the strokes of one character, in -1..1 */
function glyphPoints(ch) {
  if (glyphs.has(ch)) return glyphs.get(ch);
  const N = 72, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `400 ${N - 8}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif`;
  g.fillText(ch, N / 2, N / 2 + 2);
  const d = g.getImageData(0, 0, N, N).data, B = new Uint8Array(N * N), out = [];
  for (let i = 0; i < N * N; i++) B[i] = d[i * 4 + 3] > 110 ? 1 : 0;
  skeleton(B, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (B[y * N + x] && !out.some((q) => Math.hypot(q[0] - x, q[1] - y) < 3.1)) out.push([x, y]);
  }
  const pts = out.map(([x, y]) => [(x + 0.5) / N * 2 - 1, 1 - (y + 0.5) / N * 2]);
  glyphs.set(ch, pts);
  return pts;
}
const firework = {
  name: '千轮菊', glyph: '菊',
  desc: '七朵子花各自飞向敌机绽放，中心的星火依次写出「守」「夜」「灯」「火」',
  stat: '星火近 200 颗 · 每颗 16 · 间隔 3s',
  init(s) { s.seeds = []; s.word = 0; },
  burst(w, s, sh) {
    const fx = w.fx, ch = WORDS[s.word++ % WORDS.length];
    // drag 0.93 per frame: every spark stops at 0.238 s of its launch speed, so the strokes open together and hold;
    // they only burn planes once they have taken their place, and rain down when they go out
    for (const p of glyphPoints(ch)) { const life = rr(1.9, 2.25); s.stars.push({ x: sh.x, y: sh.y, vx: p[0] * 820, vy: p[1] * 820, life, max: life, grav: 6, drag: 0.93, trail: 0.12, em: 0.12, hot: 0.32, dmg: 16, col: [1, 0.74, 0.3], word: rr(0, TAU) }); }
    splash(w, sh.x, sh.y, 90, 60, { stop: 2, color: [1, 0.8, 0.45] });
    for (let i = 0; i < 7; i++) {
      const a = Math.PI / 2 + i / 7 * TAU + rr(-0.15, 0.15);
      s.seeds.push({ x: sh.x, y: sh.y, vx: cos(a) * 460, vy: sin(a) * 460, t: 0, fuse: 0.5 + i * 0.09, hue: sh.hue + i / 7, tg: null });
    }
    const col = hsv(sh.hue, 0.7, 1);
    fx.glow(sh.x, sh.y, 34, 0.14, [1, 0.85, 0.55], 2.4);
    fx.ring(sh.x, sh.y, 8, 230, 2.4, 0.45, col, 1.5);
    fx.light(sh.x, sh.y, 80, 460, [1, 0.8, 0.5], 3.4, 0.9);
    fx.shock(sh.x, sh.y, 200, 0.022, 0.45);
    fx.addTrauma(0.16); fx.pulse(0.02, 0.0015);
    w.sfx('kiku', sh.x, {});
  },
  bloom(w, s, q) {
    const fx = w.fx, col = hsv(q.hue, 0.82, 1), core = hsv(q.hue + 0.12, 0.35, 1), off = rr(0, TAU);
    for (let i = 0; i < 13; i++) { const a = off + i / 13 * TAU, v = rr(185, 205); const life = rr(0.75, 0.95); s.stars.push({ x: q.x, y: q.y, vx: cos(a) * v, vy: sin(a) * v + 18, life, max: life, grav: 70, drag: 0.968, trail: 0.3, em: 0.7, dmg: 16, col }); }
    for (let i = 0; i < 5; i++) { const a = off + i / 5 * TAU; s.stars.push({ x: q.x, y: q.y, vx: cos(a) * 80, vy: sin(a) * 80 + 14, life: 0.6, max: 0.6, grav: 50, drag: 0.97, trail: 0.2, em: 0.4, dmg: 16, col: core }); }
    fx.glow(q.x, q.y, 18, 0.12, col, 2.2);
    fx.ring(q.x, q.y, 5, 74, 1.8, 0.32, col, 1.4);
    fx.light(q.x, q.y, 60, 230, col, 2.4, 0.4);
    fx.addTrauma(0.03);
    w.sfx('fwCrackle', q.x, {});
  },
  update(w, s, dt) {
    const fx = w.fx;
    for (let i = s.seeds.length - 1; i >= 0; i--) {
      const q = s.seeds[i];
      q.t += dt;
      if (q.t > 0.12 && (!q.tg || !alive(q.tg))) q.tg = nearest(w, q.x, q.y, 480, new Set(s.seeds.filter((o) => o !== q && o.tg).map((o) => o.tg.id))) || nearest(w, q.x, q.y, 480);
      let near = false;
      if (q.tg && alive(q.tg)) {
        const dx = q.tg.x - q.x, dy = q.tg.y - q.y, d = Math.hypot(dx, dy) + 1, k = Math.min(1, dt * 6);
        q.vx += (dx / d * 620 - q.vx) * k; q.vy += (dy / d * 620 - q.vy) * k;
        near = d < q.tg.r + 16;
      } else { q.vx *= 1 - 2 * dt; q.vy = q.vy * (1 - 2 * dt) - 60 * dt; }
      q.x += q.vx * dt; q.y += q.vy * dt;
      const c = hsv(q.hue, 0.6, 1);
      fx.ember(q.x, q.y, rr(-20, 20), rr(-20, 20), 2.6, 0.4, c);
      if (near || q.t >= q.fuse || q.y < w.terrain.heightAt(q.x) + 6) { s.seeds.splice(i, 1); this.bloom(w, s, q); }
    }
  },
  draw(w, s, L0, L1, LA) { for (const q of s.seeds) glint(LA, q.x, q.y, 13, hsv(q.hue, 0.6, 1), 2, q.t * 6); },
};

// ---- 蜂群无人机 -> 天网: the swarm surrounds a group, strings a web and draws it shut --------------------
const NET_R = 215;
const drones = {
  name: '天网', glyph: '网',
  desc: '无人机围住敌群拉起光网，旋转收紧：拖拽并切割网中敌机，销毁碰到的炸弹子弹',
  stat: '切割 75/s · 收网 150 · 间隔 6s',
  init(s) { s.net = null; s.netCd = 1.2; },
  update(w, s, dt, rate) {
    const fx = w.fx, t = w.tank, D = s.list, n = D.length;
    if (!s.net) {
      s.netCd -= dt * rate;
      if (s.netCd > 0 || n < 3) return;
      const c = cluster(w, t.x, t.y, 900, 240);
      if (!c || c.score < 2) { s.netCd = 0.3; return; }
      s.net = { phase: 'go', t: 0, u: 0, x: c.x, y: c.y, R: NET_R, rot: rr(0, TAU), dir: Math.random() < 0.5 ? -1 : 1, tick: 0, k: 0 };
      for (const d of D) { d.mode = 'net'; d.tg = null; }
      w.sfx('net', c.x, {});
      return;
    }
    const N = s.net;
    N.t += dt;
    // the web rides along with whatever is inside it
    let mx = 0, my = 0, m = 0;
    for (const e of w.enemies) if (alive(e) && Math.hypot(e.x - N.x, e.y - N.y) < N.R * 1.15 + e.r * 0.5) { mx += e.x; my += e.y; m++; }
    if (m) { const k = Math.min(1, dt * (N.phase === 'go' ? 5 : 2)); N.x += (mx / m - N.x) * k; N.y += (my / m - N.y) * k; }
    N.y = Math.max(N.y, w.terrain.heightAt(N.x) + 50);
    if (N.phase === 'go') N.rot += N.dir * dt * 0.7;
    else { N.u = Math.min(1, N.u + dt / 1.5); N.R = NET_R - (NET_R - 35) * N.u * N.u; N.rot += N.dir * dt * (0.9 + 5 * N.u); }
    let off = 0;
    D.forEach((d, i) => { // every drone holds one corner
      const a = N.rot + i / n * TAU, dx = N.x + cos(a) * N.R - d.x, dy = N.y + sin(a) * N.R - d.y, l = Math.hypot(dx, dy), sp = Math.min(l * 14, 1200);
      off += l; d.vx = dx / (l + 1) * sp; d.vy = dy / (l + 1) * sp;
    });
    N.k = Math.min(1, N.k + (N.phase === 'go' ? (off / n < 90 ? dt * 5 : 0) : dt * 8));
    if (N.phase === 'go') {
      if (off / n < 30 || N.t > 1.3) { N.phase = 'close'; w.sfx('netClose', N.x, {}); fx.ring(N.x, N.y, N.R * 0.9, N.R * 1.15, 2, 0.35, [0.5, 1, 0.8], 1.6); }
      return;
    }
    for (const e of w.enemies) {
      if (e.state === 'dying') continue;
      const dx = N.x - e.x, dy = N.y - e.y, d = Math.hypot(dx, dy) + 0.01, lim = Math.max(6, N.R - e.r * 0.6);
      if (d > N.R * 1.15 + e.r) continue;
      if (d > lim) { const pull = (d - lim) * Math.min(1, dt * 11); shove(e, dx / d * pull, dy / d * pull); }
      e.stun = Math.max(e.stun || 0, 0.12);
    }
    N.tick -= dt;
    if (N.tick <= 0) {
      N.tick += 0.1;
      for (const e of w.enemies) if (e.state !== 'dying' && Math.hypot(e.x - N.x, e.y - N.y) < N.R + e.r) damageEnemy(w, e, 7.5, e.x + rr(-12, 12), e.y + rr(-8, 8), { stop: 0, dot: true, sparks: 3, color: [0.5, 1, 0.8] });
    }
    for (const arr of [w.bombs, w.ebullets]) for (let j = arr.length - 1; j >= 0; j--) {
      const b = arr[j];
      if (Math.hypot(b.x - N.x, b.y - N.y) > N.R + 8) continue;
      fx.sparks(b.x, b.y, 0, 1, 5, 260, [0.6, 1, 0.8], Math.PI); fx.glow(b.x, b.y, 14, 0.1, [0.6, 1, 0.85], 1.8);
      arr.splice(j, 1); w.score += 20;
    }
    if (N.u >= 1) {
      splash(w, N.x, N.y, 140, 150, { stop: 4, sparks: 22, color: [0.6, 1, 0.85] });
      fx.shock(N.x, N.y, 300, 0.045, 0.45); fx.ring(N.x, N.y, 10, 240, 4, 0.45, [0.5, 1, 0.8], 2.2); fx.ring(N.x, N.y, 6, 130, 2.5, 0.3, [1, 1, 0.9], 2);
      fx.glow(N.x, N.y, 46, 0.16, [0.8, 1, 0.9], 3); fx.light(N.x, N.y, 80, 480, [0.6, 1, 0.8], 5, 0.35);
      fx.addTrauma(0.32); fx.slow(0.18, 0.4);
      for (let i = 0; i < n; i++) { const a = N.rot + i / n * TAU; fx.sparks(N.x, N.y, cos(a), sin(a), 9, 900, hsv(D[i].hue, 0.6, 1), 0.12); D[i].mode = 'return'; D[i].vx = cos(a) * 760; D[i].vy = sin(a) * 760; }
      w.sfx('netSnap', N.x, {});
      s.net = null; s.netCd = 6;
    }
  },
  lights(s, out) { if (s.net) out.push({ x: s.net.x, y: s.net.y, z: 70, r: 360, col: [0.5, 1, 0.8], i: 1.5 * s.net.k }); },
  draw(w, s, L0, L1, LA) {
    const N = s.net, D = s.list, n = D.length;
    if (!N || N.k <= 0) return;
    const hum = 0.85 + 0.15 * sin(w.time * 40), tight = 1 + 0.5 * N.u;
    for (let step = 1; step <= 3; step++) {
      const it = [0, 1.25, 0.6, 0.42][step] * N.k * hum * tight;
      for (let i = 0; i < n; i++) {
        const a = D[i], b = D[(i + step) % n], c = hsv(a.hue, 0.6, 1);
        LA.glowLine(a.x, a.y, a.x + (b.x - a.x) * N.k, a.y + (b.y - a.y) * N.k, step === 1 ? 0.9 : 0.5, step === 1 ? 3 : 2, c, it);
        if (step === 2) { // sparks of charge run along the strings
          const u = (w.time * 1.6 + i * 0.37) % 1;
          LA.glowDot(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, 1.6, 4, [0.9, 1, 0.95, 1], 1.8 * N.k);
        }
      }
    }
    LA.push(N.x, N.y, N.R * 0.42, 0.8, 0, 0, SH.RING, 2, 0.5, 1, 0.8, 1, 0.7 * N.k, 3, 0, 0);
  },
};

// ---- 音爆脉冲 -> 回响: three staves of sound; every bullet they sweep flies back as a note ----------------
const NOTE_CAP = 44;
const pulse = {
  replace: true,
  name: '回响', glyph: '响',
  desc: '连放三圈五线谱冲击波，扫到的炸弹与子弹变成音符飞回去，命中时为背景音乐伴奏',
  stat: '半径 620 · 伤害 66/40/28 · 间隔 4.6s',
  init(s) { s.ring = null; s.waves = []; s.next = []; s.notes = []; s.mel = 0; s.count = 0; s.cd = Math.min(s.cd, 0.5); s.cdMax = 4.6; },
  note(s, x, y, a, dmg) {
    if (s.notes.length >= NOTE_CAP) return false;
    const i = s.count++;
    s.notes.push({ x, y, a, sp: 240, t: 0, seat: i, dmg, hue: (i * 0.083) % 1, pair: i % 3 === 0, big: dmg > 60 });
    return true;
  },
  update(w, s, dt, rate) {
    const fx = w.fx, t = w.tank, cy = t.y + 40;
    s.cd -= dt * rate;
    if (s.cd <= 0) {
      let danger = 0;
      for (const b of w.bombs) if (Math.hypot(b.x - t.x, b.y - cy) < 420) danger += 1;
      for (const b of w.ebullets) if (Math.hypot(b.x - t.x, b.y - cy) < 380) danger += b.heavy ? 1 : 0.34;
      for (const e of w.enemies) if (alive(e) && Math.hypot(e.x - t.x, e.y - cy) < 320) danger += 1;
      if (danger < 1) s.cd = 0.15;
      else {
        s.cd = s.cdMax;
        s.next = [0, 1, 2].map((i) => ({ i, d: i * 0.24 }));
        for (let i = 0; i < 5; i++) this.note(s, t.x + (i - 2) * 16, cy + 46, Math.PI / 2 - (i - 2) * 0.35, 24);
      }
    }
    for (let i = s.next.length - 1; i >= 0; i--) {
      const q = s.next[i]; q.d -= dt;
      if (q.d > 0) continue;
      s.next.splice(i, 1);
      s.waves.push({ x: t.x, y: cy, t: 0, dur: 0.62, R: 620 - q.i * 50, dmg: [66, 40, 28][q.i], hit: new Set(), i: q.i });
      fx.shock(t.x, cy, 620, 0.05 - q.i * 0.012, 0.6);
      if (q.i === 0) { fx.dust(t.x, t.y, 50, 180, 480); fx.addTrauma(0.26); fx.pulse(0.03, 0.003, 0.01); }
      w.sfx('echo', t.x, { n: q.i });
    }
    for (let i = s.waves.length - 1; i >= 0; i--) {
      const r = s.waves[i];
      r.t += dt;
      const rad = this.rad(r);
      for (const e of w.enemies) {
        if (e.state === 'dying' || r.hit.has(e.id)) continue;
        if (Math.hypot(e.x - r.x, e.y - r.y) > rad + 16) continue;
        r.hit.add(e.id);
        damageEnemy(w, e, r.dmg, e.x, e.y, { stop: r.i ? 0 : 3, sparks: 12, color: [1, 0.8, 0.5] });
        if (!r.i) { shove(e, Math.sign(e.x - r.x || 1) * 70, 24); e.stun = Math.max(e.stun || 0, 0.9); }
      }
      for (const arr of [w.bombs, w.ebullets]) for (let j = arr.length - 1; j >= 0; j--) {
        const b = arr[j];
        if (Math.hypot(b.x - r.x, b.y - r.y) > rad + 16) continue;
        const dmg = arr === w.bombs ? 80 : b.heavy ? 130 : b.big ? 30 : 24;
        if (!this.note(s, b.x, b.y, Math.atan2(b.y - r.y, b.x - r.x), dmg)) fx.glow(b.x, b.y, 20, 0.12, [1, 0.8, 0.5], 2);
        fx.ring(b.x, b.y, 4, 34, 1.6, 0.25, [1, 0.9, 0.6], 1.8);
        arr.splice(j, 1); w.score += 25;
      }
      if (r.t >= r.dur) s.waves.splice(i, 1);
    }
    for (let i = s.notes.length - 1; i >= 0; i--) {
      const b = s.notes[i];
      b.t += dt;
      if (b.t > 0.22) chase(w, b, dt, 720);
      const sway = cos(b.t * 11 + b.seat) * 90; // they dance on the way
      b.x += (cos(b.a) * b.sp - sin(b.a) * sway) * dt; b.y += (sin(b.a) * b.sp + cos(b.a) * sway) * dt;
      if (Math.random() < 0.35 * fx.k) fx.ember(b.x, b.y, rr(-16, 16), rr(-16, 16), 2, 0.4, hsv(b.hue, 0.55, 1));
      const e = touching(w, b, 9);
      if (e) {
        damageEnemy(w, e, b.dmg, b.x, b.y, { stop: b.big ? 2 : 0, sparks: b.big ? 16 : 6, color: hsv(b.hue, 0.6, 1) });
        fx.ring(b.x, b.y, 5, b.big ? 80 : 40, 1.8, 0.28, hsv(b.hue, 0.6, 1), 2);
        w.sfx('note', b.x, { n: s.mel++, big: b.big });
      }
      if (e || b.t > 3.6 || b.y < w.terrain.heightAt(b.x)) s.notes.splice(i, 1);
    }
  },
  rad(r) { return r.R * (1 - Math.pow(1 - clamp01(r.t / r.dur), 2.1)); },
  draw(w, s, L0, L1, LA) {
    // each wave is a five-line stave, built from short chords so it costs little fill on a phone
    for (const r of s.waves) {
      const k = clamp01(r.t / r.dur), f = (1 - k) * (1 - k), rad = this.rad(r), c = [[1, 0.72, 0.35, 1], [1, 0.5, 0.75, 1], [0.5, 0.85, 1, 1]][r.i];
      for (let line = 0; line < 5; line++) {
        const q = rad - line * (5 + 9 * k); if (q < 12) continue;
        for (let i = 0; i < 30; i++) {
          const a = -0.12 + i / 30 * (Math.PI + 0.24), a2 = -0.12 + (i + 1) / 30 * (Math.PI + 0.24);
          LA.glowLine(r.x + cos(a) * q, r.y + sin(a) * q, r.x + cos(a2) * q, r.y + sin(a2) * q, 0.7, 2.6, c, (line === 0 ? 1.7 : 0.9) * f + 0.05);
        }
      }
    }
    for (const b of s.notes) {
      const c = hsv(b.hue, 0.6, 1), S = (b.big ? 1.6 : 1) * Math.min(1, 0.4 + b.t * 5), tilt = 0.22 * sin(b.t * 11 + b.seat), ct = cos(tilt), st = sin(tilt);
      const at = (x, y) => [b.x + (x * ct - y * st) * S, b.y + (x * st + y * ct) * S];
      const head = (x) => { const p = at(x, 0); LA.glow(p[0], p[1], 6.2 * S, 4.4 * S, tilt + 0.4, 0, SH.ELL, 2.6, c, 2.1); };
      const stem = (x) => { const p = at(x + 5.2, 1), q = at(x + 5.2, 23); LA.glowLine(p[0], p[1], q[0], q[1], 0.8 * S, 1.8, c, 1.7); return q; };
      head(0); const q = stem(0);
      if (b.pair) { head(17); const q2 = stem(17); LA.glowLine(q[0], q[1], q2[0], q2[1], 1.7 * S, 2, c, 1.8); }
      else { const f1 = at(12.5, 15), f2 = at(11, 9); LA.glowLine(q[0], q[1], f1[0], f1[1], 1 * S, 1.8, c, 1.6); LA.glowLine(f1[0], f1[1], f2[0], f2[1], 0.7 * S, 1.6, c, 1.2); }
    }
  },
};

// ---- 高射弹幕 -> 天幕: the row of bursts pulls down an aurora that nothing can fall through ----------------
const CURTAIN_W = 390;
const barrage = {
  name: '天幕', glyph: '天',
  desc: '弹幕炸开后垂下一道极光：穿过它的炸弹与子弹化为光点，闯入的敌机持续灼烧',
  stat: '宽 780 · 灼烧 80/s · 持续 6s',
  init(s) { s.curtains = []; s.hang = null; s.cdMax = 7.5; },
  /** hang between the raiders and what they are after */
  spot(w, x) {
    const t = w.tank, guard = Math.abs(t.x - w.town.cx) < 1100 ? w.town.cx : t.x;
    return x + Math.max(-420, Math.min(420, (guard - x) * 0.4));
  },
  update(w, s, dt) {
    const fx = w.fx, T = w.terrain;
    if (s.hang) {
      s.hang.t -= dt;
      if (s.hang.t <= 0) {
        const c = cluster(w, s.hang.x, 380, 700, 300), x = this.spot(w, c ? c.x : s.hang.x), gy = T.heightAt(x);
        s.curtains.push({ x, y0: gy + 165, y1: gy + 420, age: 0, life: 6, tick: 0, taps: [], ph: rr(0, 9) });
        fx.shock(x, gy + 330, 480, 0.03, 0.8);
        fx.text(x, gy + 450, '天幕', '#a8ffd8', 30, 1.5);
        w.sfx('aurora', x, {});
        s.hang = null;
      }
    }
    for (let i = s.curtains.length - 1; i >= 0; i--) {
      const c = s.curtains[i];
      c.age += dt; c.x += w.wind.v * 9 * dt;
      const half = CURTAIN_W * clamp01(c.age / 0.7), on = c.age > 0.25 && c.age < c.life - 0.2;
      for (const q of c.taps) q.t += dt;
      c.taps = c.taps.filter((q) => q.t < 0.7);
      const within = (o, pad) => Math.abs(o.x - c.x) < half + pad && o.y > c.y0 - pad && o.y < c.y1 + pad;
      if (on) for (const arr of [w.bombs, w.ebullets]) for (let j = arr.length - 1; j >= 0; j--) {
        const b = arr[j]; if (!within(b, 6)) continue;
        for (let q = 0; q < 6; q++) if (Math.random() < fx.k) fx.ember(b.x, b.y, rr(-90, 90), rr(-20, 140), 2.6, rr(0.5, 1), Math.random() < 0.6 ? [0.35, 1, 0.65] : [0.7, 0.5, 1]);
        fx.glow(b.x, b.y, 18, 0.18, [0.6, 1, 0.8], 2);
        c.taps.push({ x: b.x, t: 0 }); arr.splice(j, 1); w.score += 20;
        w.sfx('auroraTap', b.x, {});
      }
      c.tick -= dt;
      if (on && c.tick <= 0) {
        c.tick += 0.1;
        for (const e of w.enemies) if (e.state !== 'dying' && within(e, e.r * 0.5)) {
          damageEnemy(w, e, 8, e.x + rr(-16, 16), e.y + rr(-8, 8), { stop: 0, dot: true, sparks: 2, color: [0.4, 1, 0.7] });
          if (Math.random() < 0.15) c.taps.push({ x: e.x, t: 0 });
        }
      }
      if (Math.random() < 0.6 * fx.k) fx.ember(c.x + rr(-half, half), c.y0 + rr(0, 200), rr(-14, 14), rr(-46, -10), 2, rr(0.8, 1.6), Math.random() < 0.6 ? [0.3, 1, 0.6] : [0.6, 0.45, 1]);
      if (c.age >= c.life) s.curtains.splice(i, 1);
    }
  },
  lights(s, out) {
    for (const c of s.curtains) {
      const k = clamp01(c.age / 0.6) * clamp01((c.life - c.age) / 0.8);
      for (const [d, col] of [[-220, [0.35, 1, 0.65]], [220, [0.55, 0.7, 1]]]) out.push({ x: c.x + d, y: c.y0 + 110, z: 90, r: 420, col, i: 1.5 * k });
    }
  },
  draw(w, s, L0, L1, LA) {
    const STRANDS = w.fx.k < 0.8 ? 26 : 36, wide = 36 / STRANDS; // fewer, broader rays on the light effects setting
    for (const c of s.curtains) {
      const fade = clamp01((c.life - c.age) / 0.8), t = c.age, reach = CURTAIN_W * clamp01(t / 0.7);
      let px = 0, py = 0, had = false;
      for (let i = 0; i < STRANDS; i++) {
        const u = i / (STRANDS - 1) * 2 - 1, bx = u * CURTAIN_W, k = clamp01((reach - Math.abs(bx)) / 60) * fade * clamp01((1.02 - Math.abs(u)) / 0.2);
        if (k <= 0) { had = false; continue; }
        const ph = c.ph + i * 0.42 * wide;
        const x = c.x + bx + 15 * sin(t * 0.9 + ph) + 9 * sin(t * 1.7 + ph * 0.6);
        const y0 = c.y0 + 20 * sin(ph * 1.1 - t * 1.2) + 8 * sin(ph * 2.3 + t * 2), y1 = c.y1 + 30 * sin(ph * 0.8 + t * 0.7), mid = y0 + (y1 - y0) * 0.9;
        const fold = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * sin(ph * 1.9 + t * 1.6), 2); // bright pleats against dark ones
        let tap = 0; for (const q of c.taps) { const d = Math.abs(q.x - x) - q.t * 260; if (d < 46) tap = Math.max(tap, (1 - q.t / 0.7) * (1 - Math.max(0, d) / 46)); }
        const I = k * (fold + 1.3 * tap), lean = 0.05 * sin(t * 0.8 + ph);
        LA.glow(x, (y0 + mid) / 2, 12 * wide, (mid - y0) / 2, lean, 0, SH.TRI, 6.5, [0.16, 1, 0.5, 1], 0.6 * I);
        LA.glow(x + 3, y0 + (y1 - y0) * 0.6, 8 * wide, (y1 - y0) * 0.44, lean, 0, SH.ELL, 8.5, [0.48, 0.3, 1, 1], 0.38 * I);
        if (had) LA.glowLine(px, py, x, y0, 1, 3.4, [0.65, 1, 0.8, 1], 1.5 * k * (0.5 + 0.5 * fold + tap));
        px = x; py = y0; had = true;
      }
    }
  },
};

// ---- 照明弹 -> 白昼: a small sun of your own ----------------------------------------------------------
const SUN_R = 640, SUN_BURN = 430, SUN_LIFE = 8.5;
const flare = {
  replace: true,
  name: '白昼', glyph: '昼',
  desc: '升起一颗小太阳，把黑夜变成白天：照到的敌机暴露、致盲、灼伤，最后坠向敌群爆炸',
  stat: '致盲半径 430 · 坠落 240 · 间隔 13s',
  init(s) { s.shells = []; s.flares = []; s.sun = null; s.day = { k: 0, red: 0, x: 0, y: 0 }; s.cd = Math.min(s.cd, 0.8); s.cdMax = 13; },
  k(u) { return u.phase === 'fall' ? 1 : Math.min(1, u.age / 0.6); },
  update(w, s, dt, rate) {
    const fx = w.fx, t = w.tank, T = w.terrain;
    s.cd -= dt * rate;
    if (s.cd <= 0 && !s.sun && !s.shells.length) {
      const c = densest(w, t.x, 1200, 320);
      if (!c) s.cd = 0.4;
      else {
        const from = t.T(-20, 60);
        s.shells.push({ x: from.x, y: from.y, tx: c.x, ty: Math.max(c.y + 150, 540), t: 0 });
        s.cd = s.cdMax;
        fx.muzzle(from.x, from.y, Math.PI / 2, 0.5);
        w.sfx('fwLaunch', t.x, {});
      }
    }
    for (let i = s.shells.length - 1; i >= 0; i--) {
      const sh = s.shells[i], dx = sh.tx - sh.x, dy = sh.ty - sh.y, d = Math.hypot(dx, dy), sp = 950 * dt;
      sh.t += dt;
      fx.ember(sh.x, sh.y, rr(-30, 30), -50, 3, 0.6, [1, 0.8, 0.4]);
      if (d > sp && sh.t < 2) { sh.x += dx / d * sp; sh.y += dy / d * sp; continue; }
      s.shells.splice(i, 1);
      s.sun = { x: sh.tx, y: sh.ty, r: SUN_R, age: 0, phase: 'burn', tick: 0, vx: 0, vy: 0, spin: rr(0, 6) };
      fx.shock(sh.tx, sh.ty, 620, 0.04, 0.9); fx.ring(sh.tx, sh.ty, 20, 420, 4, 0.8, [1, 0.85, 0.5], 1.8);
      fx.text(sh.tx, sh.ty + 90, '白昼', '#ffe7a8', 34, 1.6);
      w.sfx('sunUp', sh.tx, {});
    }
    const u = s.sun;
    s.flares = u ? [u] : []; // night.js lights and spots everything within u.r
    // the whole scene goes by this light: day breaks with it, turns to sunset at the end, and night closes in after it
    const D = s.day, up = u && u.phase === 'burn';
    D.k += ((up ? 1 : 0) - D.k) * Math.min(1, dt * (up ? 1.8 : 1.4));
    if (!u) return;
    D.x = u.x; D.y = u.y; D.red = 1 - clamp01((SUN_LIFE - u.age) / 1.6);
    u.age += dt; u.spin += dt * 0.5;
    if (u.phase === 'burn') {
      const c = densest(w, u.x, 700, 300);
      if (c) u.x += Math.max(-46, Math.min(46, c.x - u.x)) * dt;
      u.tick -= dt;
      if (u.tick <= 0) {
        u.tick += 0.2;
        for (const e of w.enemies) {
          if (e.state === 'dying') continue;
          const d = Math.hypot(e.x - u.x, e.y - u.y);
          if (d > SUN_BURN + e.r) continue;
          e.blind = 0.5;
          damageEnemy(w, e, 4 + 9 * (1 - d / (SUN_BURN + e.r)), e.x + rr(-10, 10), e.y + 8, { stop: 0, dot: true, sparks: 2, color: [1, 0.8, 0.45] });
        }
      }
      if (Math.random() < 0.7 * fx.k) { // prominences leaving the limb
        const a = rr(0, TAU), v = rr(30, 90);
        fx.fire(u.x + cos(a) * 24, u.y + sin(a) * 24, cos(a) * v - sin(a) * 60, sin(a) * v + cos(a) * 60, rr(7, 13), rr(0.35, 0.7));
      }
      if (u.age > SUN_LIFE) {
        const c = densest(w, u.x, 900, 300);
        u.phase = 'fall'; u.fx0 = c ? c.x : u.x; u.fy0 = c ? c.y : T.heightAt(u.x);
        w.sfx('sunFall', u.x, {});
      }
      return;
    }
    // fall: a star on its way down
    const c = densest(w, u.x, 500, 240); if (c) { u.fx0 = c.x; u.fy0 = c.y; }
    const dx = u.fx0 - u.x, dy = u.fy0 - u.y, d = Math.hypot(dx, dy) + 1;
    u.v = Math.min(1500, (u.v || 120) + 1900 * dt);
    const st = Math.min(d, u.v * dt); u.x += dx / d * st; u.y += dy / d * st;
    fx.fire(u.x + rr(-12, 12), u.y + 18, rr(-30, 30), 120, rr(16, 26), 0.5);
    for (let q = 0; q < 3; q++) fx.ember(u.x + rr(-14, 14), u.y + rr(0, 24), rr(-90, 90), rr(40, 240), 3, 0.8, [1, 0.75, 0.35]);
    const gy = T.heightAt(u.x);
    if (d > 26 && u.y > gy + 14) return;
    splash(w, u.x, u.y, 250, 240, { stop: 6, sparks: 26, color: [1, 0.85, 0.5] });
    fx.explosion(u.x, u.y, 1.7, { trauma: 0.2 });
    fx.shock(u.x, u.y, 620, 0.06, 0.8); fx.ring(u.x, u.y, 20, 420, 6, 0.7, [1, 0.8, 0.4], 2.4);
    fx.light(u.x, u.y, 160, 1000, [1, 0.85, 0.6], 5, 0.7); fx.slow(0.3, 0.35);
    if (u.y < gy + 90) { T.crater(u.x, 70, 30); fx.dust(u.x, gy, 60, 90, 420); }
    w.sfx('explosion', u.x, { size: 2 });
    s.sun = null; s.flares = [];
  },
  lights(s, out) { const u = s.sun; if (u) out.push({ x: u.x, y: u.y, z: 170, r: 980, col: [1, 0.9 - 0.3 * s.day.red, 0.7 - 0.4 * s.day.red], i: 2.6 * this.k(u) }); },
  draw(w, s, L0, L1, LA) {
    for (const sh of s.shells) glint(LA, sh.x, sh.y, 20, [1, 0.9, 0.7, 1], 2.4, sh.t * 5);
    const u = s.sun;
    if (!u) return;
    const k = this.k(u), red = s.day.red, R = 27 * k, t = u.age;
    const warm = [1, 0.8 - 0.35 * red, 0.42 - 0.3 * red, 1];
    LA.glowDot(u.x, u.y, R * 1.5, 34, warm, 0.34 * k);
    for (let i = 0; i < 30; i++) { // corona: tapered needles in two layers that turn against each other
      const near = i % 2, a = (near ? u.spin : -0.6 * u.spin) + i / 30 * TAU, len = [84, 34, 52, 26, 64, 40][i % 6] * (0.8 + 0.2 * sin(t * 2.6 + i * 2.4)) * k, r = R + len / 2 - 5;
      LA.glow(u.x + cos(a) * r, u.y + sin(a) * r, len / 2, 1.3, a, 0, SH.ELL, 1.8, warm, 0.75 * k);
    }
    // the two-coloured halo that ice crystals draw round a real sun
    LA.push(u.x, u.y, 118 * k, 1, 0, 0, SH.RING, 5, 1, 0.5, 0.25, 1, 0.26 * k, 3, 0, 0);
    LA.push(u.x, u.y, 126 * k, 1, 0, 0, SH.RING, 5, 0.3, 0.6, 1, 1, 0.22 * k, 3, 0, 0);
    L0.circle(u.x, u.y, R, [1, 0.72 - 0.35 * red, 0.32 - 0.24 * red, 1], 5, 1.7, 1);
    for (let i = 0; i < 9; i++) { // convection cells drifting across the disc
      const a = i * 2.4 + t * 0.5, q = R * (0.2 + 0.62 * ((i * 0.37 + t * 0.06) % 1));
      LA.glowDot(u.x + cos(a) * q, u.y + sin(a) * q, R * 0.1, 3.6, [1, 0.9, 0.6, 1], 0.7 * k * (0.6 + 0.4 * sin(t * 4 + i)));
    }
    LA.push(u.x, u.y, R, 1, 0, 0, SH.RING, 2.4, 1, 0.75 - 0.3 * red, 0.35, 1, 1.4 * k, 3, 0, 0);
  },
};

export const EVO = { missiles, gravity, prism, firework, drones, pulse, barrage, flare };

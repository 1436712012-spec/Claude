import { clamp, smoothstep, lerp } from '../core/math.js';
import { PT } from '../gfx/particles.js';
import { WAVES } from '../data/consts.js';
import { buildBolt, polyDraw } from './armsutil.js';
import { damageEnemy } from './combat.js';

const rr = (a, b) => a + (b - a) * Math.random();

/**
 * Weather that changes how a wave plays, not just how it looks. Every kind trades a handicap for an
 * opening the player can exploit:
 *   沙暴 sand   gusting wind bends shells and smoke, distant planes vanish in the dust
 *              <-> the searchlight cuts through it, static electricity lengthens tesla chains, enemies slow down
 *   雨夜 rain   shorter searchlight, slippery ground
 *              <-> tracers burn brighter and expose (spot) every plane they pass
 *   雷暴 storm  heavy rain under a full cloud deck
 *              <-> every lightning strike exposes the whole sky (+25% damage), hits aircraft,
 *                  charges overdrive, and is drawn into gravity wells
 */
export const WEATHERS = {
  clear: { name: '晴', tip: '' },
  sand: { name: '沙暴', tip: '阵风很强 · 远处敌机隐没在沙尘里 · 探照灯能穿透沙尘 · 静电让电弧多跳 2 次 · 敌机减速' },
  rain: { name: '雨夜', tip: '探照灯射程变短 · 地面湿滑 · 曳光弹更亮，掠过的敌机会被照亮' },
  storm: { name: '雷暴', tip: '闪电亮起时敌机全部暴露、受伤 +25% · 落雷劈中敌机并为过载充能 · 会被引力奇点吸引' },
};
// the night's script: dust at dusk, rain at midnight, a thunderstorm before the airship
const PLAN = { 3: 'sand', 5: 'rain', 6: 'storm' };

// lightning brightness after a strike: the classic double flicker, then a slow fade
function flashEnv(t) {
  if (t < 0) return 0;
  if (t < 0.07) return 1;
  if (t < 0.13) return 0.22;
  if (t < 0.22) return 0.9;
  if (t < 0.27) return 0.35;
  if (t < 0.33) return 0.6;
  return 0.6 * Math.exp(-(t - 0.33) * 3.4);
}

export class Weather {
  constructor() {
    this.kind = 'clear';
    this.rain = 0; this.sand = 0; this.storm = 0; // smoothed 0..1 amounts
    this.dir = 1; // sandstorm wind direction
    this.boltT = 6; this.pre = 0; this.preX = 0; this.tgt = null;
    this.fT = 9; this.reveal = 0; this.boltX = 0;
    this.bolts = []; this.thunder = [];
    this.waveStart = 0; this.strikes = 0;
  }

  static forWave(n, rng, bossWave) {
    if (n <= WAVES) return PLAN[n] || 'clear';
    const r = rng.next();
    if (bossWave) return r < 0.6 ? 'storm' : 'rain';
    return r < 0.3 ? 'clear' : r < 0.5 ? 'sand' : r < 0.75 ? 'rain' : 'storm';
  }

  set(kind, time) {
    if (!WEATHERS[kind]) kind = 'clear';
    this.kind = kind; this.waveStart = time || 0;
    this.boltT = rr(3.5, 5); this.pre = 0; this.tgt = null;
    if (kind === 'sand') this.dir = Math.random() < 0.5 ? -1 : 1;
  }
  get info() { return WEATHERS[this.kind]; }
  /** overcast amount: hides stars, moon and sun, darkens the sky */
  get cover() { return Math.max(this.rain * 0.85, this.storm, this.sand * 0.5); }
  /** current lightning brightness 0..1 */
  get flash() { return flashEnv(this.fT); }

  /** horizontal-distance haze: how much of a plane at distance d from the tank is swallowed by weather */
  hide(d) {
    return Math.max(this.sand * 0.92 * smoothstep(320, 760, d), this.rain * 0.55 * smoothstep(520, 980, d));
  }

  update(w, dt) {
    const kind = this.kind;
    const k = Math.min(1, dt * 0.45);
    this.rain += ((kind === 'rain' ? 0.8 : kind === 'storm' ? 1 : 0) - this.rain) * k;
    this.sand += ((kind === 'sand' ? 1 : 0) - this.sand) * k;
    this.storm += ((kind === 'storm' ? 1 : 0) - this.storm) * k;
    this.fT += dt;
    this.reveal = Math.max(0, this.reveal - dt);

    // ---- gusting sandstorm wind (overrides the calm wind schedule) ----
    if (this.sand > 0.02) {
      const g = this.dir * (1.25 + 0.35 * Math.sin(w.time * 1.3) + 0.22 * Math.sin(w.time * 3.4 + 1.7));
      w.wind.v += (g - w.wind.v) * this.sand * Math.min(1, dt * 2.5);
    }

    // ---- thunder rolls in after the flash ----
    for (const th of this.thunder) { th.t -= dt; if (th.t <= 0) w.sfx('thunder', th.x, { near: th.near, size: th.size }); }
    this.thunder = this.thunder.filter((th) => th.t > 0);

    // ---- lightning ----
    for (const b of this.bolts) { b.age += dt; b.regen -= dt; if (b.regen <= 0 && b.age < b.life * 0.6) { b.regen = 0.05; b.poly = buildBolt(b.pts); } }
    this.bolts = this.bolts.filter((b) => b.age < b.life);
    const live = w.state === 'play' || w.state === 'title';
    if (this.storm > 0.6 && live) {
      this.boltT -= dt;
      if (this.boltT < 0.6 && !this.pre) { this.pre = 1; this._pick(w); }
      if (this.boltT <= 0) { this.strike(w); this.boltT = rr(4.5, 7.5); this.pre = 0; }
    }

    this._particles(w, dt);
  }

  /** choose what the next bolt will hit: a gravity well first, then aircraft (higher = likelier), else open ground */
  _pick(w) {
    const cam = w.camera, inView = (x) => Math.abs(x - cam.x) < cam.halfW * 0.95;
    const gs = w.arms.by.gravity;
    const well = gs && gs.wells.find((g) => inView(g.x));
    if (well) { this.tgt = { well }; this.preX = well.x; return; }
    const cands = w.enemies.filter((e) => e.state !== 'dying' && !e.dead && inView(e.x) && e.y > w.terrain.heightAt(e.x) + 120);
    if (cands.length) {
      let tot = 0; for (const e of cands) tot += 1 + e.y / 300;
      let r = Math.random() * tot, pick = cands[0];
      for (const e of cands) { r -= 1 + e.y / 300; if (r <= 0) { pick = e; break; } }
      this.tgt = { e: pick }; this.preX = pick.x; return;
    }
    // nothing to hit: strike open ground away from the tank and the town
    let x = cam.x + rr(-0.85, 0.85) * cam.halfW;
    if (Math.abs(x - w.tank.x) < 220) x += (x < w.tank.x ? -1 : 1) * 300;
    this.tgt = { x }; this.preX = x;
  }

  strike(w) {
    const fx = w.fx, cam = w.camera, t = this.tgt || {};
    let x, y, hitE = null;
    if (t.well && t.well.age < t.well.life) {
      x = t.well.x; y = t.well.y;
      if (!(t.well.charged > 0)) fx.text(x, y + 100, '引雷入井', '#9ad8ff', 26, 1.5);
      t.well.charged = 4.5;
    } else if (t.e && w.enemies.includes(t.e) && t.e.state !== 'dying' && !t.e.dead) {
      hitE = t.e; x = hitE.x; y = hitE.y;
    } else {
      x = t.x !== undefined ? t.x : cam.x; y = w.terrain.heightAt(x);
    }
    this.boltX = x;
    const top = cam.y + cam.halfH + 90;
    const pts = [[x + rr(-160, 160), top], [x + rr(-70, 70), lerp(top, y, 0.45)], [x + rr(-30, 30), lerp(top, y, 0.8)], [x, y]];
    this.bolts.push({ pts, poly: buildBolt(pts), age: 0, life: 0.6, regen: 0.05, w: 1 });

    // damage: the struck plane, then the charge jumps to two neighbours
    const wn = w.wave.n || 1, dmg = 70 + 8 * Math.min(wn, 12);
    if (hitE) {
      damageEnemy(w, hitE, dmg, x, y, { stop: 4, sparks: 26, color: [0.65, 0.85, 1] });
      hitE.stun = Math.max(hitE.stun || 0, 1.1);
      const near = w.enemies.filter((e) => e !== hitE && e.state !== 'dying' && !e.dead && Math.hypot(e.x - x, e.y - y) < 320)
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, 2);
      for (const e of near) {
        const p2 = [[x, y], [e.x, e.y]];
        this.bolts.push({ pts: p2, poly: buildBolt(p2), age: 0, life: 0.4, regen: 0.05, w: 0.5 });
        damageEnemy(w, e, dmg * 0.45, e.x, e.y, { stop: 0, sparks: 12, color: [0.65, 0.85, 1] });
        e.stun = Math.max(e.stun || 0, 0.8);
      }
    } else if (!t.well) {
      fx.dust(x, y, 16, 30, 260, [0.18, 0.16, 0.22]);
      fx.debrisBurst(x, y + 4, 10, 420, [0.2, 0.18, 0.24], true);
    }
    fx.sparks(x, y, 0, 1, 26, 620, [0.7, 0.88, 1], Math.PI);
    fx.light(x, y, 220, 1500, [0.62, 0.74, 1], 9, 0.5);
    fx.light(x, top - 80, 500, 2600, [0.55, 0.65, 1], 4, 0.7);
    fx.glow(x, y, 90, 0.25, [0.75, 0.88, 1], 3.2);
    fx.ring(x, y, 10, 260, 4, 0.4, [0.6, 0.8, 1], 2.4);
    fx.shock(x, y, 340, 0.05, 0.5);
    fx.addTrauma(0.34);
    this.fT = 0; this.reveal = 1.6; this.strikes++;

    // lightning is energy: every strike tops up the overdrive meter
    if (w.state === 'play' && !w.tank.dead && !(w.combo.odT > 0)) {
      w.combo.meter = Math.min(100, w.combo.meter + 12);
      const tk = w.tank;
      fx.ring(tk.x, tk.y + 40, 10, 110, 3, 0.45, [0.55, 0.85, 1], 2.2);
      if (this.strikes <= 2 || Math.random() < 0.3) fx.text(tk.x, tk.y + 140, '雷电充能 +12', '#9ad8ff', 18, 1.1);
    }
    // sound: the crack now if close, the roll after a delay that grows with distance
    const d = Math.abs(x - cam.x);
    w.sfx('thunderCrack', x, {});
    this.thunder.push({ t: 0.12 + d / 1500, x, near: d < 700, size: 1 });
  }

  _particles(w, dt) {
    const fx = w.fx, P = fx.P, cam = w.camera, T = w.terrain, q = fx.k;
    if (w.state === 'paused' || dt <= 0) return;
    // rain: splashes along the visible ground and spray from the tracks
    if (this.rain > 0.05) {
      let n = this.rain * 55 * dt * q;
      while (n > 0) {
        if (Math.random() < n) {
          const x = cam.x + rr(-1, 1) * cam.halfW, gy = T.heightAt(x);
          P.emit(x, gy + 1, rr(-35, 35), rr(60, 150), rr(0.14, 0.26), rr(1.1, 1.7), PT.SPARK, 0.32, 0.4, 0.55);
        }
        n -= 1;
      }
      const tk = w.tank;
      if (!tk.dead && !tk.air && Math.abs(tk.vx) > 120 && Math.random() < this.rain * 0.9) {
        const back = -Math.sign(tk.vx);
        for (let i = 0; i < 2; i++) P.emit(tk.x + back * rr(20, 46), T.heightAt(tk.x) + 4, back * rr(60, 200) + tk.vx * 0.2, rr(90, 240), rr(0.25, 0.45), rr(1.4, 2.2), PT.SPARK, 0.4, 0.5, 0.65);
      }
    }
    // sandstorm: dust sheets roll in from the upwind edge, sand skims the ground
    if (this.sand > 0.05) {
      const up = -Math.sign(w.wind.v || this.dir);
      let n = this.sand * 26 * dt * q;
      while (n > 0) {
        if (Math.random() < n) {
          const x = cam.x + up * (cam.halfW + 60) + rr(-40, 40), gy = T.heightAt(x);
          const y = Math.random() < 0.55 ? gy + rr(0, 90) : gy + rr(60, cam.halfH * 2.2);
          const c = rr(0.85, 1.15);
          P.emit(x, y, -up * rr(320, 620), rr(-25, 25), rr(3, 4.5), rr(24, 60), PT.DUST, 0.3 * c, 0.2 * c, 0.15 * c);
        }
        n -= 1;
      }
      let m = this.sand * 40 * dt * q;
      while (m > 0) {
        if (Math.random() < m) {
          const x = cam.x + rr(-1, 1) * cam.halfW, gy = T.heightAt(x);
          P.emit(x, gy + rr(0, 14), -up * rr(250, 480), rr(10, 60), rr(0.6, 1.2), rr(4, 9), PT.DUST, 0.38, 0.26, 0.18);
        }
        m -= 1;
      }
    }
  }

  /** wind fed to the GPU particles: storms blow smoke, embers and sparks sideways */
  particleWind(v) { return v * (1 + 520 * this.sand + 70 * this.rain); }

  /** a couple of the newest tracers glow in the rain (and so light the rain streaks around them) */
  lights(w, out) {
    if (this.rain > 0.2) {
      const tr = w.tracers;
      for (let i = tr.length - 1, n = 0; i >= 0 && n < 2; i--, n++) out.push({ x: tr[i].x, y: tr[i].y, z: 40, r: 170, col: [1, 0.7, 0.35], i: 1.3 * this.rain });
    }
  }

  draw(w, L0, LA) {
    for (const b of this.bolts) {
      const f = 1 - b.age / b.life, fl = 0.6 + 0.4 * Math.random(), k = b.w;
      for (const m of b.poly.main) {
        polyDraw(LA, m, 5 * k, 14 * k, [0.25, 0.45, 1, 1], 0.55 * f * fl);
        polyDraw(LA, m, 1.6 * k, 4, [0.92, 0.97, 1, 1], 3.4 * f * fl);
      }
      for (const br of b.poly.branches) polyDraw(LA, br, 0.9 * k, 3, [0.6, 0.8, 1, 1], 1.4 * f * fl);
    }
  }

  /** scene relight + sky/post parameters for this frame */
  apply(sky, post, cam, set) {
    const cov = this.cover, fl = this.flash * (set.reduceFlash ? 0.35 : 1);
    const pre = this.pre ? (Math.random() < 0.35 ? rr(0.1, 0.35) : 0) : 0;
    // clouds hide stars, moon and sun and swallow their light
    sky.stars *= 1 - 0.95 * cov; sky.moonVis *= 1 - 0.85 * cov; sky.sunVis *= 1 - 0.7 * cov;
    sky.rayAmt *= 1 - 0.9 * cov;
    const dim = 1 - 0.55 * cov;
    sky.sunLight = sky.sunLight.map((c) => c * dim);
    sky.ambS = sky.ambS.map((c) => c * (1 - 0.18 * cov));
    // lightning floods everything with cold light from the strike's side
    if (fl > 0.001) {
      const add = (a, b, s) => a.map((c, i) => c + b[i] * s);
      sky.ambS = add(sky.ambS, [0.55, 0.6, 0.9], fl * 0.9);
      sky.ambG = add(sky.ambG, [0.3, 0.33, 0.5], fl * 0.6);
      sky.sunLight = add(sky.sunLight, [0.7, 0.78, 1.1], fl * 1.4);
      sky.rim = add(sky.rim, [0.4, 0.5, 0.9], fl * 0.8);
      sky.sunDir = [this.boltX < cam.x ? -0.75 : 0.75, 0.55];
      post.exposure += fl * 0.22;
    }
    post.exposure *= 1 - 0.06 * this.rain;
    // dust picks up the sky's horizon colour but stays warm
    const h = sky.hor, lum = 0.3 * h[0] + 0.6 * h[1] + 0.1 * h[2];
    const b = 0.1 + 0.9 * Math.min(1, lum * 2.2);
    const dustCol = [0.5 * b + h[0] * 0.12, 0.3 * b + h[1] * 0.08, 0.15 * b + h[2] * 0.04];
    return {
      rain: this.rain, sand: this.sand, cover: cov, wet: Math.min(1, this.rain * 1.1),
      bolt: Math.max(fl, pre), boltU: this.pre ? (this.preX - cam.x) / (cam.halfW * 2) + 0.5 : (this.boltX - cam.x) / (cam.halfW * 2) + 0.5,
      dustCol, camU: cam.x / (cam.halfW * 2),
    };
  }
}

/* ---------- 40 · pigments, ink shades and the brush model ---------- */
// Absorbance per unit concentration in (R,G,B). Black ink leans cool, like pine-soot ink.
const HUES = [
  { id: 'mo', name: '墨', full: '松烟墨', pig: [1.0, 0.97, 0.9], k: 1 },
  { id: 'yanzhi', name: '胭脂', full: '胭脂', pig: [0.1, 0.95, 0.55], k: 0.8 },
  { id: 'zhusha', name: '朱砂', full: '朱磦', pig: [0.04, 0.78, 1.05], k: 0.8 },
  { id: 'tenghuang', name: '藤黄', full: '藤黄', pig: [0.02, 0.14, 1.1], k: 0.75 },
  { id: 'huaqing', name: '花青', full: '花青', pig: [0.95, 0.48, 0.16], k: 0.8 },
  { id: 'zheshi', name: '赭石', full: '赭石', pig: [0.3, 0.62, 0.92], k: 0.8 },
];
const SHADES = [
  { id: 'jiao', name: '焦', conc: 9.0, water: 0.42 },
  { id: 'nong', name: '浓', conc: 4.6, water: 0.66 },
  { id: 'zhong', name: '重', conc: 2.2, water: 0.8 },
  { id: 'dan', name: '淡', conc: 0.8, water: 0.95 },
  { id: 'qing', name: '清', conc: 0.14, water: 1.05 },
];

/* How the brush is held. `lean` is the horizontal part of the unit vector running up the handle,
 * so its length is the sine of the angle from vertical. A relaxed right hand leans the handle a
 * little to the lower right: that is why the tip enters from the upper left and why a plain dot
 * comes out as a teardrop. Screen axes here (y down); the brush itself works in lattice axes. */
const POSES = { zhong: [0.18, 0.15], ce: [0.56, 0.58] };
const LEAN_MAX = 0.88;
/* 0 while the tip simply follows the belly (中锋), 1 when the handle is laid right over (侧锋). */
const sideness = lean => smooth(0.32, 0.72, Math.hypot(lean[0], lean[1]));

/* Lean reported by a stylus, or null when it has no tilt sensor. A pen already sits 50–60° off the
 * paper in ordinary writing, so the reading is squared: only a hand that really lays the pen over
 * reaches 侧锋. */
function penLean(ev) {
  let hx, hy;
  if (typeof ev.altitudeAngle === 'number' && typeof ev.azimuthAngle === 'number' && ev.altitudeAngle < Math.PI / 2 - 1e-3) {
    const c = Math.cos(ev.altitudeAngle);
    hx = c * Math.cos(ev.azimuthAngle); hy = c * Math.sin(ev.azimuthAngle);
  } else if (ev.tiltX || ev.tiltY) {
    const tx = Math.tan(clamp(ev.tiltX || 0, -80, 80) * Math.PI / 180), ty = Math.tan(clamp(ev.tiltY || 0, -80, 80) * Math.PI / 180);
    const n = Math.hypot(tx, ty, 1);
    hx = tx / n; hy = ty / n;
  } else return null;
  const m = Math.hypot(hx, hy);
  return [hx * m, hy * m];
}

/* Turns pointer samples into brush segments. The tuft is modelled as a belly under the handle and
 * a tip lying on the paper at offset q. Friction holds the tip in place while the belly moves on;
 * once the hairs are taut the tip is towed along behind, so it swings around corners a little
 * late, folds when the hand turns back on itself (逆锋), and runs beside the belly when the handle
 * leans across the stroke. Units: lattice cells (y up) and milliseconds. */
class Brush {
  constructor(o, x, y, pressure, t, lean) {
    this.o = o;                         // {R, moisture, conc, water, pen, load}
    this.load = o.load;
    this.pen = o.pen;
    this.p = this.pen ? pressure * 0.7 : 0.54;
    this.t0 = t; this.t = t; this.n = 0;
    this.v = 0; this.dir = [1, 0];
    this.splay = 0; this.lift = 1; this.age = 0;
    this.rx = this.sx = this.mx = x; this.ry = this.sy = this.my = y;   // raw, steadied, on the path
    this.setLean(lean);
    const rest = this._rest(this._lay());
    this.q = [rest[0] * 0.25, rest[1] * 0.25];
    [this.x, this.y] = this._belly(x, y);
    this.out = [];
    this.prev = this._state();
  }
  setLean(lean) {
    this.lean = lean || [POSES.zhong[0], -POSES.zhong[1]];
    this.k = sideness(this.lean);
  }
  /* Length of hair lying on the paper: more with pressure, more with the handle laid over. */
  _lay() { return this.o.R * (0.45 + 1.9 * this.p) * (1 + 0.35 * this.k) * this.lift; }
  /* Where the tip would lie if nothing dragged it: opposite the side the handle leans to. */
  _rest(L) {
    const m = Math.hypot(this.lean[0], this.lean[1]);
    if (m < 0.02) return [0, 0];
    const f = -L * Math.min(1, 0.6 + m) / m;
    return [this.lean[0] * f, this.lean[1] * f];
  }
  /* Laid over, the footprint is long and one-sided: keep its middle, not its belly, on the pointer. */
  _belly(px, py) {
    const r = this._rest(this._lay()), c = 0.45 * this.k;
    return [px - r[0] * c, py - r[1] * c];
  }
  _state() {
    const o = this.o, vRef = Math.max(o.R * 0.05, 0.25);
    const entry = 0.4 + 0.6 * smooth(0, 120, this.age);
    const r = o.R * (0.05 + 1.07 * this.p) * entry * (1 - 0.2 * this.k) * (1 + 0.22 * this.splay) * this.lift;
    // may go below zero: a brimming brush has water in hand before its edges start to break
    const dry = clamp((1 - this.load) * 1.3 + 0.32 * this.v / vRef - 0.6 * o.moisture + 0.08 + 0.2 * this.splay + 0.12 * (1 - this.lift), -0.5, 0.93);
    // a skimming or thirsty brush leaves less water, so its streaks stay apart instead of flooding shut
    const w = o.water * (0.5 + 0.9 * o.moisture) * (0.3 + 0.7 * this.load) * (0.85 + 0.25 * this.p) * (1 - 0.62 * smooth(0.15, 0.8, dry)) * (0.5 + 0.5 * this.lift);
    const c = o.conc * (0.75 + 0.25 * this.load);
    return { x: this.x, y: this.y, qx: this.q[0], qy: this.q[1], r, dry, w, c };
  }
  _emit(s) {
    const a = this.prev;
    if (!this.n++) this.out.push(a.x, a.y, a.x, a.y, a.r, a.r, a.dry, a.dry, a.w, a.w, a.c, a.c, a.qx, a.qy, a.qx, a.qy);   // the first touch
    this.out.push(a.x, a.y, s.x, s.y, a.r, s.r, a.dry, s.dry, a.w, s.w, a.c, s.c, a.qx, a.qy, s.qx, s.qy);
    this.prev = s;
  }
  /* Move the belly to (bx, by), drag the tip, record the segment between the two poses. */
  _step(bx, by, dt) {
    const L = Math.max(this._lay(), 0.01), rest = this._rest(L);
    const dx = bx - this.x, dy = by - this.y, d = Math.hypot(dx, dy);
    let [qx, qy] = this.q, l = Math.hypot(qx, qy);
    if (d > 0.01) {
      const push = l > 0.1 ? Math.max(0, (dx * qx + dy * qy) / (d * l)) * Math.min(1, l / L) : 0;   // into the tip
      this.splay = Math.min(1, this.splay * Math.exp(-d / (2.2 * L)) + push * d / (0.8 * L));
      qx -= dx; qy -= dy;                                       // the tip stays where it was
      const swing = 1 - Math.exp(-d * (0.12 + 2.3 * this.k) / L);
      qx += (rest[0] - qx) * swing; qy += (rest[1] - qy) * swing;   // a leaning handle keeps pulling it to its side
      l = Math.hypot(qx, qy);
    }
    if (l < L) {                                                // slack: the hairs settle as they are pressed
      const g = smooth(0.1, 0.6, l / L), s = (1 - l / L) * (1 - Math.exp(-dt / 120));
      const tx = l > 1e-3 ? lerp(rest[0], qx / l * L, g) : rest[0], ty = l > 1e-3 ? lerp(rest[1], qy / l * L, g) : rest[1];
      qx += (tx - qx) * s; qy += (ty - qy) * s;
      l = Math.hypot(qx, qy);
    }
    if (l > L) { qx *= L / l; qy *= L / l; }                    // taut: towed
    this.q = [qx, qy]; this.x = bx; this.y = by;
    this._emit(this._state());
  }
  /* Follow a quadratic through the midpoints of the pointer samples, so fast arcs stay round. */
  _follow(nx, ny, dt) {
    const ax = this.mx, ay = this.my, cx = this.sx, cy = this.sy, ex = (cx + nx) / 2, ey = (cy + ny) / 2;
    const l1 = Math.hypot(cx - ax, cy - ay), l2 = Math.hypot(ex - cx, ey - cy), L = this._lay();
    let turn = 0;
    if (l1 > 0.3 && l2 > 0.3) turn = Math.acos(clamp(((cx - ax) * (ex - cx) + (cy - ay) * (ey - cy)) / (l1 * l2), -1, 1));
    const ql = Math.hypot(this.q[0], this.q[1]), d = Math.hypot(ex - ax, ey - ay);
    const off = ql > 0.3 && d > 0.3 ? 1 + ((ex - ax) * this.q[0] + (ey - ay) * this.q[1]) / (ql * d) : 0;   // 0 when the tip trails
    const n = clamp(Math.ceil(Math.max(turn / 0.25, off > 0.06 * (1 - this.k) + 0.6 * this.k ? d / Math.max(0.5 * L, 1.5) : 1)), 1, 6);
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      const b = this._belly(u * u * ax + 2 * u * t * cx + t * t * ex, u * u * ay + 2 * u * t * cy + t * t * ey);
      this._step(b[0], b[1], dt / n);
    }
    this.mx = ex; this.my = ey; this.sx = nx; this.sy = ny;
  }
  move(x, y, pressure, t) {
    const dt = Math.max(t - this.t, 1);
    const k = this.pen ? 0.75 : 0.55;           // light stabiliser
    this.rx = x; this.ry = y;
    const nx = lerp(this.sx, x, k), ny = lerp(this.sy, y, k);
    const dx = nx - this.sx, dy = ny - this.sy, d = Math.hypot(dx, dy);
    if (d < 0.05) return;
    this.v = lerp(this.v, d / dt, 0.3);
    if (d > 0.3) this.dir = [lerp(this.dir[0], dx / d, 0.5), lerp(this.dir[1], dy / d, 0.5)];
    const vRef = Math.max(this.o.R * 0.05, 0.25);
    const target = this.pen ? clamp(pressure, 0.05, 1) : clamp(1.08 - 0.5 * this.v / vRef, 0.3, 1);
    this.p = lerp(this.p, target, this.pen ? 0.5 : 0.25);
    this.load = Math.max(0, this.load - d / (this.o.R * 70 * (0.55 + this.o.moisture)));
    this.t = t; this.age = t - this.t0;
    this._follow(nx, ny, dt);
  }
  /* Brush resting on paper: keeps feeding the spot, slowly pressing down. */
  hold(t) {
    const dt = Math.max(t - this.t, 1);
    this.t = t; this.age = t - this.t0;
    this.v *= 0.8;
    if (!this.pen) this.p = lerp(this.p, 1, 0.03);
    this.load = Math.max(0, this.load - dt * 0.00012);
    this.mx = this.sx = lerp(this.mx, this.rx, 0.4); this.my = this.sy = lerp(this.my, this.ry, 0.4);
    const b = this._belly(this.mx, this.my);
    this._step(b[0], b[1], dt);
  }
  /* Lift-off: finish where the hand lifted; a fast stroke then leaves a tapering, dry-edged tail
     as the belly rises ahead of the tip (出锋). */
  end() {
    if (!this.n) {                              // a tap still leaves a dot: the whole tuft, set down once
      this.age = 999; this.p = Math.max(this.p, 0.5);
      const r = this._rest(this._lay());
      this.q = [r[0] * 0.8, r[1] * 0.8];
      this.prev = this._state();
      this._emit(this._state());
      return;
    }
    const vRef = Math.max(this.o.R * 0.05, 0.25);
    if (Math.hypot(this.rx - this.mx, this.ry - this.my) > 0.3) {
      const b = this._belly(this.rx, this.ry);
      this._step(b[0], b[1], 8);
    }
    if (this.v > 0.35 * vRef) {
      const len = Math.min(this.v * 55, this.o.R * 3), n = 5;
      const d = Math.hypot(this.dir[0], this.dir[1]) || 1, x0 = this.x, y0 = this.y;
      for (let i = 1; i <= n; i++) {
        const f = i / n;
        this.lift = 1 - f * 0.93;
        this._step(x0 + this.dir[0] / d * len * f, y0 + this.dir[1] / d * len * f, 8);
      }
    }
  }
  take() { const a = new Float32Array(this.out); this.out.length = 0; return a; }
}

/* A round mark that is not a brush stroke: constant along its length, no tip offset. */
const blot = (x0, y0, x1, y1, r0, r1, dry0, dry1, w0, w1, c0, c1) => [x0, y0, x1, y1, r0, r1, dry0, dry1, w0, w1, c0, c1, 0, 0, 0, 0];

/* Splatter drops (弹墨): a power-law spray along the flick direction. Bigger drops land with a
   tail pointing the way they were travelling. */
function sprayDrops(rng, x, y, dx, dy, speed, R, water, conc) {
  const out = [];
  const n = Math.min(40, Math.floor(speed * 6 + rng() * 2));
  const d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
  for (let i = 0; i < n; i++) {
    const along = rng() * R * 7, side = gauss(rng) * R * 1.3;
    const px = x + ux * along - uy * side, py = y + uy * along + ux * side;
    const r = clamp(R * 0.06 * Math.pow(rng() + 0.02, -0.75), 1.0, R * 0.8);
    const tail = r > 2.5 && rng() < 0.5 ? r * (1.4 + rng() * 1.8) : 0;
    out.push(px, py, px, py, r, r, 0, 0, water * 1.1, water * 1.1, conc, conc, ux * tail, uy * tail, ux * tail, uy * tail);
  }
  return out;
}

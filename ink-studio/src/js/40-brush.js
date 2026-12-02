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

/* Turns raw pointer samples into capsule segments. Units: lattice cells and milliseconds. */
class Brush {
  constructor(o, x, y, pressure, t) {
    this.o = o;                         // {R, moisture, conc, water, pen, load}
    this.load = o.load;
    this.x = x; this.y = y; this.t0 = t; this.t = t;
    this.v = 0; this.dir = [1, 0];
    this.pen = o.pen;
    this.p = this.pen ? pressure * 0.7 : 0.45;
    this.out = [];
    this.prev = this._state(0);
    this.prev.r *= 0.8;
  }
  _state(dt) {
    const o = this.o, vRef = Math.max(o.R * 0.05, 0.25);
    const age = this.t - this.t0;
    const entry = 0.6 + 0.4 * smooth(0, 110, age);
    const r = o.R * (0.22 + 0.9 * this.p) * entry;
    const dry = clamp((1 - this.load) * 1.3 + 0.32 * this.v / vRef - 0.6 * o.moisture + 0.08, 0, 0.93);
    const w = o.water * (0.5 + 0.9 * o.moisture) * (0.3 + 0.7 * this.load) * (0.85 + 0.25 * this.p);
    const c = o.conc * (0.75 + 0.25 * this.load);
    return { x: this.x, y: this.y, r, dry, w, c };
  }
  _emit(s) {
    this.n = (this.n || 0) + 1;
    const a = this.prev;
    this.out.push(a.x, a.y, s.x, s.y, a.r, s.r, a.dry, s.dry, a.w, s.w, a.c, s.c);
    this.prev = s;
  }
  move(x, y, pressure, t) {
    const dt = Math.max(t - this.t, 1);
    const k = this.pen ? 0.75 : 0.55;           // light stabiliser
    const nx = lerp(this.x, x, k), ny = lerp(this.y, y, k);
    const dx = nx - this.x, dy = ny - this.y, d = Math.hypot(dx, dy);
    if (d < 0.05) return;
    this.v = lerp(this.v, d / dt, 0.3);
    if (d > 0.3) this.dir = [lerp(this.dir[0], dx / d, 0.5), lerp(this.dir[1], dy / d, 0.5)];
    const vRef = Math.max(this.o.R * 0.05, 0.25);
    const target = this.pen ? clamp(pressure, 0.05, 1) : clamp(1.05 - 0.6 * this.v / vRef, 0.18, 1);
    this.p = lerp(this.p, target, this.pen ? 0.5 : 0.25);
    this.load = Math.max(0, this.load - d / (this.o.R * 70 * (0.55 + this.o.moisture)));
    this.x = nx; this.y = ny; this.t = t;
    this._emit(this._state(dt));
  }
  /* Brush resting on paper: keeps feeding the spot, slowly pressing down. */
  hold(t) {
    const dt = Math.max(t - this.t, 1);
    this.t = t;
    this.v *= 0.8;
    if (!this.pen) this.p = lerp(this.p, 1, 0.03);
    this.load = Math.max(0, this.load - dt * 0.00012);
    this._emit(this._state(dt));
  }
  /* Lift-off: a fast stroke leaves a tapering, dry-edged tail (出锋). */
  end(t) {
    if (!this.n) this._emit(this._state(1));   // a tap still leaves a dot
    const vRef = Math.max(this.o.R * 0.05, 0.25);
    if (this.v > 0.35 * vRef) {
      const len = Math.min(this.v * 55, this.o.R * 3);
      const n = 5;
      const d = Math.hypot(this.dir[0], this.dir[1]) || 1;
      for (let i = 1; i <= n; i++) {
        const f = i / n, s = this._state(1);
        s.x = this.x + this.dir[0] / d * len * f; s.y = this.y + this.dir[1] / d * len * f;
        s.r = this.prev.r * (1 - f * 0.92);
        s.dry = Math.min(0.93, this.prev.dry + 0.12);
        s.w = this.prev.w * (1 - f * 0.5);
        this._emit(s);
      }
    }
  }
  take() { const a = new Float32Array(this.out); this.out.length = 0; return a; }
}

/* Splatter drops (弹墨): a power-law spray along the flick direction. */
function sprayDrops(rng, x, y, dx, dy, speed, R, water, conc) {
  const out = [];
  const n = Math.min(40, Math.floor(speed * 6 + rng() * 2));
  const d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
  for (let i = 0; i < n; i++) {
    const along = rng() * R * 7, side = gauss(rng) * R * 1.3;
    const px = x + ux * along - uy * side, py = y + uy * along + ux * side;
    const r = clamp(R * 0.06 * Math.pow(rng() + 0.02, -0.75), 1.0, R * 0.8);
    const tail = r > 2.5 && rng() < 0.5 ? r * (0.6 + rng()) : 0;
    out.push(px, py, px + ux * tail, py + uy * tail, r, r * 0.7, 0, 0, water * 1.15, water, conc, conc);
  }
  return out;
}

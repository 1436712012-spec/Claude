/** One-Euro filter (Casiez et al. 2012): calm at rest, immediate in motion. */
export class OneEuro {
  private x: number[] | null = null;
  private dx: number[] = [];
  private t = 0;
  constructor(public minCutoff = 1.2, public beta = 0.02, public dCutoff = 1.0) {}
  private static a(cut: number, dt: number) { const r = 2 * Math.PI * cut * dt; return r / (r + 1); }
  reset() { this.x = null; }
  get value() { return this.x; }
  get velocity() { return this.dx; }
  push(v: number[], t: number): number[] {
    if (!this.x) { this.x = v.slice(); this.dx = v.map(() => 0); this.t = t; return v.slice(); }
    const dt = Math.min(0.2, Math.max(1e-3, t - this.t));
    this.t = t;
    const ad = OneEuro.a(this.dCutoff, dt);
    let speed = 0;
    for (let i = 0; i < v.length; i++) {
      this.dx[i] += ad * ((v[i] - this.x[i]) / dt - this.dx[i]);
      speed += this.dx[i] ** 2;
    }
    const a = OneEuro.a(this.minCutoff + this.beta * Math.sqrt(speed), dt);
    for (let i = 0; i < v.length; i++) this.x[i] += a * (v[i] - this.x[i]);
    return this.x.slice();
  }
}

/** timestamped history with interpolation: lets a shot look back to before the finger moved */
export class History<T extends number[]> {
  private buf: { t: number; v: T }[] = [];
  constructor(private span = 0.5) {}
  push(t: number, v: T) {
    this.buf.push({ t, v: v.slice() as T });
    while (this.buf.length > 2 && this.buf[0].t < t - this.span) this.buf.shift();
  }
  clear() { this.buf.length = 0; }
  at(t: number): T | null {
    const b = this.buf;
    if (!b.length) return null;
    if (t <= b[0].t) return b[0].v;
    for (let i = b.length - 1; i > 0; i--) {
      if (b[i - 1].t <= t) {
        const k = Math.min(1, (t - b[i - 1].t) / Math.max(1e-6, b[i].t - b[i - 1].t));
        return b[i].v.map((x, j) => b[i - 1].v[j] + (x - b[i - 1].v[j]) * k) as T;
      }
    }
    return b[b.length - 1].v;
  }
}

/** first-order smoothing expressed as a time constant */
export const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / Math.max(1e-4, tau));

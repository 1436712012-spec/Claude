// A 2D camera with position, zoom and rotation, eased toward a target.
// screen = C + zoom * R(angle) * (world - pos), where C is the centre of the
// visible region (the stage minus the side panel and timeline).

const TAU = Math.PI * 2;
const wrap = (a) => { let x = (a + Math.PI) % TAU; if (x < 0) x += TAU; return x - Math.PI; };

export class Camera {
  constructor() {
    this.x = 0; this.y = 0; this.zoom = 0.2; this.angle = 0;
    this.target = { x: 0, y: 0, zoom: 0.2, angle: 0 };
    this.view = { cx: 400, cy: 300, w: 800, h: 600 };
    this.shakeX = 0; this.shakeY = 0;
  }

  setView(cx, cy, w, h) { this.view = { cx, cy, w, h }; }

  aim(x, y, zoom, angle = 0) {
    const t = this.target;
    t.x = x; t.y = y; t.zoom = zoom;
    t.angle = this.angle + wrap(angle - this.angle);
  }

  snap() { Object.assign(this, { x: this.target.x, y: this.target.y, zoom: this.target.zoom, angle: this.target.angle }); }

  update(dt, tau = 0.45) {
    const k = 1 - Math.exp(-dt / tau);
    const t = this.target;
    this.x += (t.x - this.x) * k;
    this.y += (t.y - this.y) * k;
    this.zoom = Math.exp(Math.log(this.zoom) + (Math.log(t.zoom) - Math.log(this.zoom)) * k);
    this.angle += wrap(t.angle - this.angle) * k;
  }

  /** Canvas transform (device pixels). */
  apply(ctx, dpr) {
    const c = Math.cos(this.angle) * this.zoom, s = Math.sin(this.angle) * this.zoom;
    const cx = this.view.cx + this.shakeX, cy = this.view.cy + this.shakeY;
    ctx.setTransform(
      c * dpr, s * dpr, -s * dpr, c * dpr,
      (cx - (c * this.x - s * this.y)) * dpr,
      (cy - (s * this.x + c * this.y)) * dpr,
    );
  }

  toScreen(wx, wy) {
    const c = Math.cos(this.angle) * this.zoom, s = Math.sin(this.angle) * this.zoom;
    const dx = wx - this.x, dy = wy - this.y;
    return [this.view.cx + this.shakeX + c * dx - s * dy, this.view.cy + this.shakeY + s * dx + c * dy];
  }

  toWorld(sx, sy) {
    const dx = sx - this.view.cx - this.shakeX, dy = sy - this.view.cy - this.shakeY;
    const c = Math.cos(-this.angle) / this.zoom, s = Math.sin(-this.angle) / this.zoom;
    return [this.x + c * dx - s * dy, this.y + s * dx + c * dy];
  }

  /** Fit a world-space box into the visible region. */
  fit(b, margin = 0.86) {
    const w = b.maxX - b.minX, h = b.maxY - b.minY;
    const zoom = Math.min((this.view.w * margin) / w, (this.view.h * margin) / h);
    this.aim((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, zoom, 0);
  }
}

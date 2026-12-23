/**
 * The cutting table. Designs are drawn with Canvas2D in world units (y up) onto two canvases:
 *   mask  white = paper, black = nothing
 *   ink   R glass (coloured film that glows), G engraved line, B shade (0 foot … 1 crown of a shape)
 * and then turned into a signed distance field on the GPU.
 */
export type Pt = [number, number];
export type Rand = () => number;
export const TAU = Math.PI * 2;

export function rand(seed: number): Rand {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** smooth 1-d noise, -1..1 */
export function noise1(seed: number) {
  const v = Array.from({ length: 256 }, rand(seed)).map((x) => x * 2 - 1);
  return (x: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return v[i & 255] + (v[(i + 1) & 255] - v[i & 255]) * u; };
}

export class Art {
  mask: CanvasRenderingContext2D;
  ink: CanvasRenderingContext2D;
  /** world rectangle covered by the texture */
  constructor(public x0: number, public y0: number, public w: number, public h: number, public ppu: number) {
    const mk = () => {
      const c = document.createElement('canvas'); c.width = Math.round(w * ppu); c.height = Math.round(h * ppu);
      const g = c.getContext('2d', { willReadFrequently: false })!;
      g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
      g.setTransform(ppu, 0, 0, -ppu, -x0 * ppu, (y0 + h) * ppu);
      g.lineJoin = 'round'; g.lineCap = 'round';
      return g;
    };
    this.mask = mk(); this.ink = mk();
  }
  both(f: (g: CanvasRenderingContext2D) => void) { for (const g of [this.mask, this.ink]) { g.save(); f(g); g.restore(); } }
  save() { this.mask.save(); this.ink.save(); }
  restore() { this.mask.restore(); this.ink.restore(); }
  translate(x: number, y: number) { this.mask.translate(x, y); this.ink.translate(x, y); }
  rotate(a: number) { this.mask.rotate(a); this.ink.rotate(a); }
  scale(x: number, y = x) { this.mask.scale(x, y); this.ink.scale(x, y); }
  at(x: number, y: number, a: number, s: number | Pt, f: () => void) {
    this.save(); this.translate(x, y); if (a) this.rotate(a); if (Array.isArray(s)) this.scale(s[0], s[1]); else if (s !== 1) this.scale(s); f(); this.restore();
  }
  clip(p: Path2D) { this.mask.clip(p); this.ink.clip(p); }

  /** lay down paper. shade: constant, or [yBottom, yTop] for a foot-to-crown gradient */
  fill(p: Path2D, shade: number | [number, number, number?, number?] = 0.5, rule: CanvasFillRule = 'nonzero') {
    this.mask.fillStyle = '#fff'; this.mask.fill(p, rule);
    const g = this.ink; g.globalCompositeOperation = 'source-over';
    if (typeof shade === 'number') g.fillStyle = `rgb(0,0,${Math.round(shade * 255)})`;
    else { const [a, b, va = 0, vb = 1] = shade; const gr = g.createLinearGradient(0, a, 0, b); gr.addColorStop(0, `rgb(0,0,${Math.round(va * 255)})`); gr.addColorStop(1, `rgb(0,0,${Math.round(vb * 255)})`); g.fillStyle = gr; }
    g.fill(p, rule);
  }
  /** a painted band on existing paper */
  shade(p: Path2D, v: number) { const g = this.ink; g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgb(0,0,${Math.round(v * 255)})`; g.save(); g.fill(p); g.restore(); }
  stroke(p: Path2D, w: number, shade = 0.5) {
    this.mask.strokeStyle = '#fff'; this.mask.lineWidth = w; this.mask.stroke(p);
    this.ink.globalCompositeOperation = 'source-over'; this.ink.strokeStyle = `rgb(0,0,${Math.round(shade * 255)})`; this.ink.lineWidth = w; this.ink.stroke(p);
  }
  cut(p: Path2D, rule: CanvasFillRule = 'nonzero') { this.mask.fillStyle = '#000'; this.mask.fill(p, rule); }
  slit(p: Path2D, w: number) { this.mask.strokeStyle = '#000'; this.mask.lineWidth = w; this.mask.stroke(p); }
  line(p: Path2D, w: number, v = 1) { const g = this.ink; g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgb(0,${Math.round(v * 255)},0)`; g.lineWidth = w; g.stroke(p); g.globalCompositeOperation = 'source-over'; }
  dot(x: number, y: number, r: number, v = 1) { const g = this.ink; g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgb(0,${Math.round(v * 255)},0)`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; }
  glass(p: Path2D, v = 1, rule: CanvasFillRule = 'nonzero') {
    this.mask.fillStyle = '#fff'; this.mask.fill(p, rule);
    const g = this.ink; g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgb(${Math.round(v * 255)},0,0)`; g.fill(p, rule); g.globalCompositeOperation = 'source-over';
  }
}

/* ---------- paths ---------- */
export const P = (f: (p: Path2D) => void) => { const p = new Path2D(); f(p); return p; };
export const poly = (pts: Pt[], close = true) => P((p) => { pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (close) p.closePath(); });
export const circle = (x: number, y: number, r: number) => P((p) => p.arc(x, y, r, 0, TAU));
export const ellipse = (x: number, y: number, a: number, b: number, r = 0) => P((p) => p.ellipse(x, y, a, b, r, 0, TAU));
export const rect = (x: number, y: number, w: number, h: number) => P((p) => p.rect(x, y, w, h));
/** Catmull-Rom through points */
export function curve(pts: Pt[], close = false, tension = 0.5) {
  return P((p) => {
    const n = pts.length, at = (i: number) => (close ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
    p.moveTo(...at(0));
    for (let i = 0; i < (close ? n : n - 1); i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], k = tension / 3 * 2;
      p.bezierCurveTo(b[0] + (c[0] - a[0]) * k / 2, b[1] + (c[1] - a[1]) * k / 2, c[0] - (d[0] - b[0]) * k / 2, c[1] - (d[1] - b[1]) * k / 2, c[0], c[1]);
    }
    if (close) p.closePath();
  });
}
/** a stroke whose width swells and tapers: the basic gesture of both brush and knife */
export function ribbon(pts: Pt[], width: (k: number) => number, close = true) {
  const L: Pt[] = [], R: Pt[] = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const w = width(i / (n - 1)) / 2;
    L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]); R.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  return curve([...L, ...R.reverse()], close);
}
export function spiralPts(cx: number, cy: number, r0: number, r1: number, a0: number, turns: number, n = 40): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => { const k = i / n, a = a0 + turns * TAU * k, r = r0 + (r1 - r0) * k; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as Pt; });
}
/** crescent, the most common cut in Chinese paper-cutting */
export const crescent = (x: number, y: number, len: number, w: number, a: number) => P((p) => {
  const c = Math.cos(a), s = Math.sin(a), T = (u: number, v: number): Pt => [x + u * c - v * s, y + u * s + v * c];
  p.moveTo(...T(-len / 2, 0)); p.quadraticCurveTo(...T(0, w * 1.5), ...T(len / 2, 0)); p.quadraticCurveTo(...T(0, w * 0.35), ...T(-len / 2, 0)); p.closePath();
});
export const teardrop = (x: number, y: number, len: number, w: number, a: number) => P((p) => {
  const c = Math.cos(a), s = Math.sin(a), T = (u: number, v: number): Pt => [x + u * c - v * s, y + u * s + v * c];
  p.moveTo(...T(0, 0)); p.bezierCurveTo(...T(len * 0.4, w * 0.75), ...T(len, w * 0.62), ...T(len, 0)); p.bezierCurveTo(...T(len, -w * 0.62), ...T(len * 0.4, -w * 0.75), ...T(0, 0)); p.closePath();
});
/** petal with a pointed tip */
export const petal = (x: number, y: number, len: number, w: number, a: number) => P((p) => {
  const c = Math.cos(a), s = Math.sin(a), T = (u: number, v: number): Pt => [x + u * c - v * s, y + u * s + v * c];
  p.moveTo(...T(0, 0)); p.bezierCurveTo(...T(len * 0.25, w * 0.72), ...T(len * 0.7, w * 0.62), ...T(len, 0)); p.bezierCurveTo(...T(len * 0.7, -w * 0.62), ...T(len * 0.25, -w * 0.72), ...T(0, 0)); p.closePath();
});
/** sawtooth cuts along a curve: how paper-cutters draw fur and feathers */
export function teeth(art: Art, pts: Pt[], len: number, w: number, side: number, skip = 1) {
  for (let i = 1; i < pts.length - 1; i += skip) {
    const a = pts[i - 1], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, k = i / (pts.length - 1), s = Math.sin(Math.PI * k) * 0.6 + 0.4;
    const nx = -dy / l * side, ny = dx / l * side;
    art.cut(poly([[pts[i][0] - dx / l * w / 2, pts[i][1] - dy / l * w / 2], [pts[i][0] + dx / l * w / 2, pts[i][1] + dy / l * w / 2], [pts[i][0] + nx * len * s + dx / l * w * 0.7, pts[i][1] + ny * len * s + dy / l * w * 0.7]]));
  }
}
export const sample = (n: number, f: (k: number, i: number) => Pt): Pt[] => Array.from({ length: n + 1 }, (_, i) => f(i / n, i));

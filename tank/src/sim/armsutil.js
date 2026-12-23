import { seen } from './night.js';

/** Targeting and geometry helpers shared by the weapons, their evolutions and the weather. */
export const rr = (a, b) => a + (b - a) * Math.random();
export const TAU = Math.PI * 2;

export function hsv(h, s = 1, v = 1) {
  h = ((h % 1) + 1) % 1;
  const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
}
export const live = (w) => w.enemies.filter((e) => e.state !== 'dying');
export function nearest(w, x, y, range, skip) {
  let best = null, bd = range;
  for (const e of w.enemies) {
    if (!seen(e) || (skip && skip.has(e.id))) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
/** densest group of aircraft near (x,y); bombers weigh double. returns {x,y,n,score} or null */
export function cluster(w, x, y, range, rad) {
  let best = null;
  for (const e of w.enemies) {
    if (!seen(e) || Math.hypot(e.x - x, e.y - y) > range) continue;
    let sc = e.kind === 'bomber' ? 2 : 1, cx = e.x * sc, cy = e.y * sc, wt = sc, n = 1;
    for (const o of w.enemies) {
      if (o === e || o.state === 'dying') continue;
      if (Math.hypot(o.x - e.x, o.y - e.y) < rad) { const k = o.kind === 'bomber' ? 2 : 1; cx += o.x * k; cy += o.y * k; wt += k; n++; sc += k; }
    }
    if (!best || sc > best.score) best = { x: cx / wt, y: cy / wt, n, score: sc };
  }
  return best;
}
export function shove(e, dx, dy) {
  e.x += dx; e.y += dy;
  if (e.y0 !== undefined) e.y0 += dy;
  if (e.tgtY !== undefined) e.tgtY += dy;
}
export function segDist(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy + 1e-6;
  let t = ((px - x0) * dx + (py - y0) * dy) / l2; t = Math.max(0, Math.min(1, t));
  return { d: Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t)), t };
}
export function jagged(ax, ay, bx, by, levels, amp = 0.28) {
  let pts = [[ax, ay], [bx, by]];
  for (let lv = 0; lv < levels; lv++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, len = Math.hypot(x1 - x0, y1 - y0) + 1e-6;
      const nx = -(y1 - y0) / len, ny = (x1 - x0) / len, off = (Math.random() - 0.5) * len * amp * 2;
      out.push([mx + nx * off, my + ny * off], pts[i + 1]);
    }
    pts = out;
  }
  return pts;
}
export function buildBolt(pts) {
  const main = [], branches = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = jagged(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 4, 0.22);
    main.push(seg);
    for (let k = 3; k < seg.length - 3; k += 3) {
      if (Math.random() < 0.3) {
        const a = seg[k], dir = Math.atan2(seg[k + 2][1] - a[1], seg[k + 2][0] - a[0]) + (Math.random() < 0.5 ? -1 : 1) * rr(0.5, 0.9);
        const L = rr(25, 70);
        branches.push(jagged(a[0], a[1], a[0] + Math.cos(dir) * L, a[1] + Math.sin(dir) * L, 2, 0.25));
      }
    }
  }
  return { main, branches };
}
export function polyDraw(LA, poly, thick, soft, col, inten) {
  for (let i = 0; i < poly.length - 1; i++) LA.glowLine(poly[i][0], poly[i][1], poly[i + 1][0], poly[i + 1][1], thick, soft, col, inten);
}

/** The five watches of the night, as piles of cut paper. */
import type { SdfBaker } from './sdf';
import type { Palette } from '../sheets';
import type * as THREE from 'three';
import { Art, P, TAU, circle, crescent, curve, ellipse, petal, poly, rand, rect, ribbon, sample, spiralPts, type Pt, type Rand } from './art';
import { FLOOR, cloud, curl, hangLantern, inlay, land, lattice, lotusFlower, lotusLeaf, pagoda, peak, pine, reeds, roof, valley, wavePts } from './motifs';
import { CURTAIN, SHEET } from '../sheets';

export interface Design { art: THREE.Texture; jitter: number; }
export interface Scenery { palette: Palette; designs: Design[]; moon: THREE.Texture; sky: THREE.Texture; order: number[]; dispose(): void; }

type Draw = (a: Art, r: Rand) => void;
export const PPU = { high: 21.333, low: 16 };

/* ------------------------------------------------------------- 一更 · 松山 */
const pineMountain: Record<string, Draw> = {
  // great rock walls either side
  walls(a, r) {
    land(a, (x) => valley(x, 7, -7.4, 10, 26) + Math.sin(x * 0.31) * 0.5, [-12, 6, 0.05, 0.5]);
    const L: [number, number, number, number][] = [[-41, -6, 26, 27], [-27, -7, 17, 20], [-17.5, -8, 11, 11.5], [44, -6, 24, 25], [31, -7, 19, 17], [20, -8, 12, 12.5], [13.2, -8.5, 7.5, 6]];
    for (const [x, y, w, h] of L) peak(a, r, x, y, w, h, { rings: w > 14 ? 7 : 5 });
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, x = s * (12 + r() * 22); pine(a, r, x, valley(x, 7, -7.6, 10, 26), 3 + r() * 1.8, { shade: 0.3 }); }
  },
  // old pines leaning over the valley
  pines(a, r) {
    land(a, (x) => valley(x, 7.5, -7.2, 13, 24) + Math.sin(x * 0.42 + 1) * 0.45 + Math.sin(x * 1.3) * 0.12, [-12, 5, 0.05, 0.55]);
    pine(a, r, -15.5, -4.9, 13.5, { lean: 0.42, pads: 8 }); pine(a, r, 17, -4.4, 11.5, { lean: -0.5, pads: 7 });
    pine(a, r, -25, -2.6, 16, { lean: -0.2, pads: 8 }); pine(a, r, 28, -1.6, 17, { lean: 0.25, pads: 9 }); pine(a, r, -36, -1, 15, { lean: 0.3, pads: 7 }); pine(a, r, 40, 0, 14, { lean: -0.3, pads: 7 });
    for (let i = 0; i < 9; i++) { const x = (r() < 0.5 ? -1 : 1) * (9.5 + r() * 26); pine(a, r, x, valley(x, 7.5, -7.3, 13, 24), 2.2 + r() * 2.2, { pads: 5 }); }
    for (let i = 0; i < 30; i++) { const x = (r() - 0.5) * 80; const y = valley(x, 7.5, -7.2, 13, 24); a.fill(ribbon([[x, y - 0.3], [x + 0.1, y + 0.5], [x + (r() - 0.5) * 0.9, y + 1.1 + r() * 0.6]], (k) => 0.14 * (1 - k) + 0.02), 0.5); }
  },
  // clouds caught between the ranges
  mist(a, r) {
    land(a, (x) => valley(x, 9, -9.6, 7, 30) + Math.sin(x * 0.2) * 0.4, [-14, 0, 0, 0.5]);
    const C: [number, number, number, boolean, number][] = [[-20, -4.6, 3.3, false, 3], [-32, -0.4, 4.2, true, 3], [-12.6, -6.3, 2.0, true, 2], [19, -4.2, 3.0, true, 3], [30.5, -0.8, 4.4, false, 3], [12.8, -6.6, 1.9, false, 2], [42, 4.4, 3.6, true, 3], [-43, 5.2, 3.6, false, 3], [-24, 8.6, 2.2, true, 2], [26, 9.4, 2.4, false, 2]];
    for (const [x, y, s, f, h] of C) cloud(a, x, y, s, { flip: f, heads: h, tail: 3.6, shade: 0.62 });
    for (const [x, y, s] of [[-37, -5, 3.6], [36, -5.4, 3.8], [-26, -7.6, 3], [25.5, -7.8, 3]] as const) cloud(a, x, y, s, { heads: 3, flip: x > 0, shade: 0.5 });
  },
  // a temple on the hill
  temple(a, r) {
    land(a, (x) => valley(x, 8, -7.6, 12, 25) + (x > 0 ? 2.6 * Math.exp(-(((x - 19) / 6) ** 2)) : 0) + Math.sin(x * 0.33 + 2) * 0.4, [-12, 6, 0.05, 0.55]);
    peak(a, r, -33, -6, 20, 19, { rings: 7 }); peak(a, r, -21, -7.5, 13, 12, { rings: 5 }); peak(a, r, 38, -6, 22, 21, { rings: 7 });
    pagoda(a, r, 19, -1.9, 4.8, 5); pine(a, r, 13.8, -4.6, 5.6, { lean: -0.5, pads: 6 }); pine(a, r, 24.6, -1.8, 6, { lean: 0.4, pads: 6 });
    pine(a, r, -13.4, -5.3, 6.4, { lean: 0.5, pads: 6 }); pine(a, r, -17.6, -4.6, 8.2, { lean: -0.3, pads: 7 });
    for (let i = 0; i < 9; i++) { const k = i / 8, x = 11.4 + k * 6.4, y = -6.3 + k * 4.2; a.fill(rect(x, y - 0.35, 0.95, 0.2), 0.9); }
  },
  // small forest ridge and a crane pair
  ridge(a, r) {
    land(a, (x) => valley(x, 7.5, -7.4, 15, 30) + Math.sin(x * 0.27 + 4) * 0.7, [-12, 7, 0.05, 0.6]);
    for (let x = 10; x < 47; x += 3.4 + r() * 3) for (const s of [-1, 1]) { const X = s * (x + r() * 2), y = valley(X, 7.5, -7.5, 15, 30) + Math.sin(X * 0.27 + 4) * 0.7; pine(a, r, X, y - 0.1, 3.4 + r() * 4.6 + x * 0.05, { pads: 5 + Math.floor(r() * 2), shade: 0.25 + r() * 0.15 }); }
  },
};

/* ------------------------------------------------------------- 二更 · 深水 */
/** stacked bands of water, each with its own row of porcelain curls */
function sea(a: Art, r: Rand, y: (x: number) => number, rows: number, shade: number, big = 1) {
  for (let j = rows - 1; j >= 0; j--) {
    const up = j * 1.05 * big, ph = r() * 6, f = (x: number) => y(x) + up - rows * 0.35 + Math.sin(x * 0.55 + ph) * 0.22 * big;
    const pts: Pt[] = []; for (let x = SHEET.x; x <= SHEET.x + SHEET.w + 0.1; x += 0.3) pts.push([x, f(x)]);
    const p = P((q) => { q.moveTo(SHEET.x, FLOOR - 1); for (const t of pts) q.lineTo(...t); q.lineTo(SHEET.x + SHEET.w, FLOOR - 1); q.closePath(); });
    inlay(a, p, 0.05, [y(0) - 4, y(0) + 8, shade * 0.3, shade]);
    for (let k = 1; k <= 3; k++) a.line(curve(pts.filter((_, i) => i % 3 === 0).map(([x, v]) => [x, v - 0.24 * k * big - 0.05 * Math.sin(x + k)] as Pt)), 0.05, 0.85 - 0.2 * k);
  }
}
const deepWater: Record<string, Draw> = {
  // breaking waves on both sides, the channel stays open
  breakers(a, r) {
    sea(a, r, (x) => valley(x, 7, -8.2, 9, 30), 4, 0.6, 1.1);
    for (const [x, y, s, f] of [[-12.6, -4.6, 2.3, false], [-18.6, -1.7, 3.3, false], [-27.5, 1.3, 4.3, false], [-39, 3.6, 5, false], [13, -4.5, 2.4, true], [19.6, -1.4, 3.5, true], [29.5, 1.8, 4.6, true], [41, 4.2, 5, true]] as const) curl(a, x, y, s, f, 0.62);
    for (let i = 0; i < 46; i++) { const side = r() < 0.5 ? -1 : 1, x = side * (10 + r() * 30), y = valley(x, 7, -7, 9, 30) + 3 + r() * 4.5; a.fill(circle(x, y, 0.07 + r() * 0.16), 0.9); }
  },
  // lotus pond seen from the water's surface
  lotus(a, r) {
    land(a, (x) => valley(x, 8, -8.8, 9, 34) + Math.sin(x * 0.6) * 0.15, [-13, 0, 0.05, 0.45]);
    const L: [number, number, number][] = [[-11, -5.6, 2.0], [-15.6, -3.4, 2.9], [-22, -1.0, 3.8], [-31, 1.6, 4.8], [-41, 3.4, 5.6], [11.6, -5.4, 2.2], [17.2, -2.9, 3.2], [25, -0.2, 4.0], [35, 2.6, 5.2], [44.5, 4.0, 5]];
    for (const [x, y, s] of L) { a.fill(ribbon(sample(12, (k) => [x + Math.sin(k * 2.4 + x) * 0.5 * (1 - k), FLOOR + (y - FLOOR) * k]), (k) => 0.24 - 0.10 * k), 0.3); lotusLeaf(a, x, y, s, 0.30 + r() * 0.12, 0.5); }
    for (const [x, y, s] of [[-13.4, -1.0, 1.5], [-19.0, 2.1, 2.1], [-27, 4.6, 2.7], [14.6, -0.4, 1.7], [21.4, 3.0, 2.3], [30.4, 5.9, 2.9], [-36, 7.8, 3], [40.5, 8.4, 3.1]] as const) { a.fill(ribbon(sample(12, (k) => [x + Math.sin(k * 2.1 + x) * 0.6 * (1 - k), FLOOR + (y - FLOOR) * k]), (k) => 0.20 - 0.07 * k), 0.35); lotusFlower(a, x, y, s, 0.92); }
    for (const [x, y] of [[-16.8, 0.9], [18.8, 1.4], [-24.4, 3.8], [27.6, 4.4]] as const) { a.fill(ribbon(sample(10, (k) => [x + Math.sin(k * 3) * 0.4, FLOOR + (y - FLOOR) * k]), () => 0.13), 0.35); a.fill(petal(x, y - 0.15, 1.5, 0.62, Math.PI / 2), 0.85); a.line(P((p) => { p.moveTo(x, y); p.lineTo(x, y + 1.0); }), 0.05, 0.9); }
  },
  // reeds and a dragonfly
  reedbed(a, r) {
    land(a, (x) => valley(x, 8.5, -8.0, 8, 30) + Math.sin(x * 0.5 + 2) * 0.3, [-13, 1, 0.05, 0.5]);
    for (const [x, h, n, w] of [[-12.6, 7, 9, 3.6], [-18, 10.5, 13, 6], [-26, 13, 16, 9], [-37, 15, 18, 12], [13, 7.5, 9, 3.6], [19.6, 11, 14, 6.5], [29, 14, 17, 10], [41, 15.5, 18, 12]] as const) reeds(a, r, x, valley(x, 8.5, -8.2, 8, 30) - 0.4, h, n, w, 0.34);
    for (const [x, y, s, an] of [[-14.6, 4.2, 1.7, 0.5], [16.4, 5.8, 2.0, -0.55]] as const) a.at(x, y, an, s, () => { a.fill(ribbon([[-1.5, 0], [0, 0], [0.7, 0.02]], (k) => 0.05 + 0.08 * k), 0.6); a.fill(circle(0.82, 0.02, 0.15), 0.8); for (const [p, q, l, z] of [[0.35, 0.05, 1.4, 1.9], [0.1, 0.05, 1.25, 2.2], [0.35, -0.02, 1.3, -1.8], [0.1, -0.02, 1.15, -2.2]] as const) { a.glass(petal(p, q, l, 0.30, z), 0.45); a.stroke(petal(p, q, l, 0.30, z), 0.035, 0.7); } });
  },
  // an island with a lit moon bridge and a pavilion on stilts
  bridge(a, r) {
    sea(a, r, (x) => valley(x, 9, -9.0, 5, 32), 3, 0.5);
    peak(a, r, -34, -6, 18, 15, { rings: 6 }); peak(a, r, -24.5, -7, 11, 9, { rings: 4 }); peak(a, r, 40, -6, 19, 17, { rings: 6 });
    // pavilion
    const px = 20, py = -3.2; a.fill(rect(px - 4.4, py, 8.8, 0.5), 0.6); for (let i = 0; i < 6; i++) { const x = px - 4 + i * 1.6; a.fill(rect(x - 0.12, py - 6, 0.24, 6), 0.3); }
    for (let i = 0; i < 3; i++) lattice(a, r, px - 2.7 + i * 1.86, py + 0.7, 1.6, 2.2, 0.085, i === 1 ? 3 : 2, 0.9); for (const x of [-3.2, 3.2]) a.fill(rect(px + x - 0.13, py + 0.4, 0.26, 3), 0.5);
    const y2 = roof(a, px, py + 3.2, 9.4, 1.9, { horns: false }); a.fill(rect(px - 1.7, y2 - 0.1, 3.4, 1.3), 0.5); lattice(a, r, px - 1.2, y2 + 0.1, 2.4, 0.95, 0.07, 0, 0.9); roof(a, px, y2 + 1.25, 5.6, 1.5);
    for (const s of [-1, 1]) hangLantern(a, px + s * 4.55, py + 3.45, 1.15, { cord: 0.4 });
    // bridge
    const bx = -19.5, by = -7.4, R = 4.6; a.fill(P((p) => { p.moveTo(bx - R - 2.6, by - 1); p.quadraticCurveTo(bx - R * 0.6, by + R * 1.08, bx, by + R * 1.10); p.quadraticCurveTo(bx + R * 0.6, by + R * 1.08, bx + R + 2.6, by - 1); p.lineTo(bx + R * 0.72, by - 1); p.arc(bx, by - 1, R * 0.72, 0, Math.PI); p.closePath(); }), [by, by + R * 1.2, 0.2, 0.8]);
    for (let i = 0; i <= 10; i++) { const k = i / 5 - 1, x = bx + k * (R + 1.2), y = by + R * 1.10 - k * k * R * 0.92; a.fill(rect(x - 0.10, y - 0.1, 0.2, 0.95), 0.7); if (i < 10) { const k2 = (i + 1) / 5 - 1, x2 = bx + k2 * (R + 1.2), y3 = by + R * 1.10 - k2 * k2 * R * 0.92; a.stroke(P((p) => { p.moveTo(x, y + 0.78); p.lineTo(x2, y3 + 0.78); }), 0.13, 0.8); } }
    for (let i = 0; i < 15; i++) { const an = Math.PI * (i + 0.5) / 15; a.slit(P((p) => { p.moveTo(bx + Math.cos(an) * R * 0.76, by - 1 + Math.sin(an) * R * 0.76); p.lineTo(bx + Math.cos(an) * R * 0.90, by - 1 + Math.sin(an) * R * 0.90); }), 0.05); }
  },
  // junks at anchor, sails like bat wings
  junk(a, r) {
    sea(a, r, (x) => valley(x, 8, -8.4, 7, 30), 3, 0.55);
    const boat = (x: number, y: number, s: number) => a.at(x, y, 0.02, [s, Math.abs(s)], () => {
      a.fill(P((p) => { p.moveTo(-3.6, 1.0); p.quadraticCurveTo(-3.0, -0.5, -1.6, -0.6); p.lineTo(2.2, -0.6); p.quadraticCurveTo(3.4, -0.3, 4.0, 1.4); p.quadraticCurveTo(2.6, 0.55, 0, 0.55); p.quadraticCurveTo(-2.4, 0.55, -3.6, 1.0); p.closePath(); }), [-0.6, 1.4, 0.2, 0.8]);
      for (let i = 0; i < 3; i++) a.line(curve(sample(8, (k) => [-3.1 + 6.3 * k, 0.36 - 0.28 * i + 0.5 * (k - 0.5) ** 2 * 2])), 0.05, 0.8);
      a.fill(rect(-2.6, 0.5, 1.9, 0.95), 0.4); lattice(a, r, -2.4, 0.62, 1.5, 0.62, 0.06, 0, 0.95); a.fill(P((p) => { p.moveTo(-3.0, 1.38); p.quadraticCurveTo(-1.65, 2.0, -0.35, 1.38); p.closePath(); }), 0.6);
      for (const [mx, h, w] of [[0.5, 6.2, 3.3], [2.7, 4.2, 2.2]] as const) { a.fill(rect(mx - 0.07, 0.4, 0.14, h + 0.4), 0.4); const sail = P((p) => { p.moveTo(mx - w * 0.34, 1.0); p.lineTo(mx + w * 0.66, 1.25); p.quadraticCurveTo(mx + w * 0.86, h * 0.55, mx + w * 0.42, h * 0.98); p.lineTo(mx - w * 0.22, h * 1.02); p.quadraticCurveTo(mx - w * 0.52, h * 0.5, mx - w * 0.34, 1.0); }); inlay(a, sail, 0.05, [1, h, 0.35, 0.95]); a.save(); a.clip(sail); for (let i = 1; i < 7; i++) { const y = 1.0 + (h - 1) * i / 7; a.slit(P((p) => { p.moveTo(mx - w, y - 0.05); p.lineTo(mx + w, y + 0.18); }), 0.075); } a.restore(); }
      a.stroke(P((p) => { p.moveTo(-2.9, 1.2); p.lineTo(-3.1, 2.4); }), 0.07, 0.5); hangLantern(a, -3.1, 2.5, 0.85, { cord: 0.12 });
    });
    boat(-18, -3.0, 1.35); boat(20, -2.6, -1.6); boat(-34.5, 1.2, 1.9); boat(38.5, 2.0, -2.0);
    for (const [x, y, s, f] of [[-11.8, -5.6, 1.5, false], [12.2, -5.4, 1.6, true], [-26, -1.5, 2.6, false], [28, -1.2, 2.8, true]] as const) curl(a, x, y, s, f, 0.6);
  },
};

/* ------------------------------------------------------------- 三更 · 长街灯市 */
/** a house front with eaves; the street side is at x, the body grows outwards (dir) */
function house(a: Art, r: Rand, x: number, dir: number, y: number, w: number, floors: number, o: { shade?: number } = {}) {
  const sh = o.shade ?? 0.4, cx = x + dir * w / 2; let yy = y, ww = w;
  a.fill(rect(cx - w / 2, FLOOR - 1, w, y - FLOOR + 1), sh * 0.6);
  for (let f = 0; f < floors; f++) {
    const h = ww * (f ? 0.36 : 0.44); a.fill(rect(cx - ww * 0.44, yy, ww * 0.88, h * 1.1), [yy, yy + h, sh * 0.4, sh]);
    const n = Math.max(2, Math.round(ww / 1.75)), cw = ww * 0.88 / n;
    for (let i = 0; i < n; i++) { if (r() < 0.10) continue; lattice(a, r, cx - ww * 0.44 + cw * (i + 0.12), yy + h * 0.12, cw * 0.76, h * 0.74, Math.min(0.12, ww * 0.012), Math.floor(r() * 4), 0.55 + r() * 0.45); }
    // balustrade
    if (f) { a.fill(rect(cx - ww * 0.50, yy + h * 0.02, ww, h * 0.05), sh * 1.6); for (let i = 0; i <= n * 2; i++) a.fill(rect(cx - ww * 0.50 + ww * i / (n * 2) - 0.05, yy - h * 0.05, 0.10, h * 0.24), sh * 1.5); a.fill(rect(cx - ww * 0.50, yy + h * 0.17, ww, h * 0.035), sh * 1.8); }
    roof(a, cx, yy + h * 1.02, ww * 1.10, ww * (f === floors - 1 ? 0.30 : 0.17), { shade: sh * 1.1, horns: f === floors - 1 });
    // lanterns below the street-side eave
    for (let i = 0; i < 2; i++) hangLantern(a, cx - dir * ww * (0.52 - 0.20 * i), yy + h * 1.0, Math.min(1.25, ww * 0.12), { cord: 0.3, round: i === 0 });
    yy += h * 1.02 + ww * (f === floors - 1 ? 0.30 : 0.155); ww *= 0.86;
  }
  return yy;
}
/** a sagging string with lanterns */
function garland(a: Art, x0: number, y0: number, x1: number, y1: number, sag: number, n: number, s: number, r: Rand) {
  const f = (k: number): Pt => [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - sag * 4 * k * (1 - k)];
  a.stroke(curve(sample(20, f)), 0.075, 0.5); for (let i = 0; i < n; i++) { const [x, y] = f((i + 0.5) / n); hangLantern(a, x, y, s * (0.8 + 0.4 * r()), { cord: 0.18, round: r() < 0.6 }); }
}
const lanternStreet: Record<string, Draw> = {
  houses(a, r) {
    a.fill(rect(SHEET.x, FLOOR - 1, SHEET.w, 8.2), 0.15); for (let i = 0; i < 5; i++) for (let x = -47 + (i % 2) * 1.4; x < 47; x += 2.8) a.line(rect(x, -8.9 - i * 0.7, 2.6, 0.6), 0.04, 0.5);
    house(a, r, -11.5, -1, -7.6, 9, 2); house(a, r, -21.5, -1, -7.4, 13, 3); house(a, r, -35, -1, -7.4, 14, 3); house(a, r, 12, 1, -7.6, 10, 2); house(a, r, 23, 1, -7.4, 12, 3); house(a, r, 36, 1, -7.4, 14, 2);
  },
  // lantern strings across the street
  strings(a, r) {
    for (const [x, h] of [[-12.4, 13.4], [12.8, 13.0], [-24, 16], [25, 16.6], [-38, 18], [39, 18]] as const) { a.fill(ribbon([[x, FLOOR - 1], [x, h - 6.5]], () => 0.42), 0.35); a.fill(poly([[x - 1.1, h - 6.6], [x + 1.1, h - 6.6], [x + 0.6, h - 6.2], [x - 0.6, h - 6.2]]), 0.8); a.fill(crescent(x, h - 5.9, 1.6, 0.4, 0), 0.8); a.fill(circle(x, h - 5.4, 0.28), 0.9); }
    garland(a, -12.4, 6.6, 12.8, 6.2, 1.5, 9, 1.3, r); garland(a, -24, 9.2, -12.4, 6.4, 1.2, 4, 1.3, r); garland(a, 12.8, 6, 25, 9.6, 1.2, 4, 1.3, r); garland(a, -38, 11.4, -24, 9, 1.4, 5, 1.4, r); garland(a, 25, 9.4, 39, 11.4, 1.4, 5, 1.4, r);
    garland(a, -24, 6.6, -12.4, 2.6, 1.0, 4, 1.15, r); garland(a, 12.8, 2.2, 25, 6.4, 1.0, 4, 1.15, r);
    land(a, (x) => -8.6 + Math.abs(x) * 0.02, [-13, -8, 0.05, 0.4]);
    // stalls
    for (const [x, s] of [[-17.5, 1], [18.4, 1], [-30, 1.25], [31.5, 1.2]] as const) a.at(x, -8.5, 0, s, () => { a.fill(rect(-3, 0, 6, 1.6), 0.4); for (const u of [-2.8, 2.8]) a.fill(rect(u - 0.1, 0, 0.2, 4.8), 0.5); a.fill(P((p) => { p.moveTo(-3.7, 4.2); for (let i = 0; i < 8; i++) p.quadraticCurveTo(-3.7 + 0.925 * (i + 0.5), 3.4, -3.7 + 0.925 * (i + 1), 4.2); p.lineTo(2.9, 5.6); p.lineTo(-2.9, 5.6); p.closePath(); }), [3.6, 5.6, 0.5, 0.95]); for (let i = 1; i < 8; i++) a.slit(P((p) => { p.moveTo(-3.7 + 0.925 * i, 4.2); p.lineTo(-2.9 + 0.725 * i, 5.6); }), 0.06); for (let i = 0; i < 4; i++) hangLantern(a, -2.1 + i * 1.4, 3.7, 0.72, { cord: 0.1, round: i % 2 === 0 }); for (let i = 0; i < 5; i++) a.fill(ellipse(-2.2 + i * 1.1, 1.75, 0.42, 0.22), 0.8); });
  },
  // memorial archway that the player flies through
  archway(a, r) {
    a.fill(rect(SHEET.x, FLOOR - 1, SHEET.w, 8), 0.2);
    for (const s of [-1, 1]) { a.fill(rect(s * 11.2 - 0.62, FLOOR - 1, 1.24, 25.2), [-9, 9, 0.15, 0.6]); a.fill(rect(s * 19.2 - 0.55, FLOOR - 1, 1.1, 21.4), [-9, 6, 0.15, 0.6]); a.fill(poly([[s * 11.2 - 1.2, -9], [s * 11.2 + 1.2, -9], [s * 11.2 + 0.8, -6.6], [s * 11.2 - 0.8, -6.6]]), 0.7); a.fill(poly([[s * 19.2 - 1.1, -9], [s * 19.2 + 1.1, -9], [s * 19.2 + 0.7, -7], [s * 19.2 - 0.7, -7]]), 0.7);
      for (let i = 0; i < 5; i++) a.cut(ribbon(spiralPts(s * 11.2, -4 + i * 2.4, 0.42, 0.10, 0, 1.2, 20), () => 0.09));
      a.fill(rect(Math.min(s * 11.2, s * 19.2), 4.2, 8, 0.9), 0.6); roof(a, s * 15.2, 5.3, 10.4, 1.9, { horns: false }); for (let i = 0; i < 3; i++) hangLantern(a, s * (13.1 + i * 2.1), 4.2, 1.05, { cord: 0.35, round: i === 1 }); }
    a.fill(rect(-11.8, 6.4, 23.6, 0.8), 0.6); a.fill(rect(-11.8, 8.4, 23.6, 0.75), 0.6); for (let i = 0; i < 9; i++) lattice(a, r, -11 + i * 2.46, 7.25, 2.2, 1.12, 0.075, i % 2 ? 2 : 0, 0.85);
    roof(a, 0, 9.3, 27, 3, { shade: 0.45 }); for (let i = 0; i < 6; i++) if (i !== 2 && i !== 3) hangLantern(a, -9 + i * 3.6, 6.4, 1.3, { cord: 0.4, round: i % 2 === 0 });
    house(a, r, -26, -1, -7.4, 13, 2, { shade: 0.34 }); house(a, r, 26.5, 1, -7.4, 13, 3, { shade: 0.34 });
  },
  // the drum tower, big and far
  tower(a, r) {
    a.fill(rect(SHEET.x, FLOOR - 1, SHEET.w, 8.4), 0.2); pagoda(a, r, 19.5, -7.8, 9.5, 5, { shade: 0.42 }); house(a, r, -12.8, -1, -7.7, 8.5, 2); house(a, r, -22.4, -1, -7.6, 11, 2);
    pagoda(a, r, -36.5, -7.8, 9, 4, { shade: 0.4 }); house(a, r, 28, 1, -7.6, 12, 2); garland(a, -14, 1.4, -34, 5.2, 1.4, 6, 1.1, r); garland(a, 14, 0.8, 30, 5, 1.2, 4, 1.1, r);
    for (const [x, h] of [[11.4, 6], [-10.6, 5]] as const) { a.fill(ribbon(sample(12, (k) => [x + Math.sin(k * 3) * 0.4, -9 + h * 1.5 * k]), (k) => 0.4 * (1 - k) + 0.08), 0.4); for (let i = 0; i < 26; i++) { const an = r() * Math.PI, R = 1 + r() * 2.4; a.fill(ribbon(sample(8, (k) => [x + Math.cos(an) * R * k, -9 + h * 1.5 + Math.sin(an) * 1.2 * Math.sin(k * 2.2) - k * k * (2.4 + 2 * r())]), (k) => 0.12 * (1 - k) + 0.03), 0.5); } }
  },
};

/* ------------------------------------------------------------- 四更 · 天阙蚀月 */
/** bank of clouds standing in for the ground */
function cloudBank(a: Art, r: Rand, y: (x: number) => number, s: number, shade: number, from = 9) {
  land(a, (x) => y(x) - s * 0.4, [-14, 2, 0.05, shade * 0.7]);
  for (let x = from; x < 48; x += s * 2.1) for (const d of [-1, 1]) { const X = d * (x + r() * s * 0.6); cloud(a, X, y(X) - s * 0.2, s * (0.8 + 0.5 * r()), { flip: d > 0, heads: 2 + Math.floor(r() * 2), tail: 2.4, shade }); }
}
/** hall of the celestial palace */
function hall(a: Art, r: Rand, x: number, y: number, w: number, tiers: number) {
  a.fill(poly([[x - w * 0.62, y - w * 0.10], [x + w * 0.62, y - w * 0.10], [x + w * 0.54, y + w * 0.02], [x - w * 0.54, y + w * 0.02]]), 0.6); for (let i = 0; i < 13; i++) a.fill(rect(x - w * 0.52 + w * 1.04 * i / 12 - 0.06, y + w * 0.01, 0.12, w * 0.06), 0.8);
  let yy = y, ww = w; for (let t = 0; t < tiers; t++) { const h = ww * 0.25; a.fill(rect(x - ww * 0.42, yy, ww * 0.84, h * 1.1), [yy, yy + h, 0.2, 0.5]); const n = 7 - t * 2; for (let i = 0; i < n; i++) { const cw = ww * 0.84 / n; lattice(a, r, x - ww * 0.42 + cw * (i + 0.16), yy + h * 0.10, cw * 0.68, h * 0.76, ww * 0.008, i === (n >> 1) ? 3 : 0, 0.95); } for (let i = 0; i <= n; i++) a.fill(rect(x - ww * 0.42 + ww * 0.84 * i / n - ww * 0.009, yy, ww * 0.018, h), 0.7); roof(a, x, yy + h * 1.02, ww * 1.12, ww * 0.20, { horns: t === tiers - 1, shade: 0.45 }); yy += h * 1.02 + ww * 0.175; ww *= 0.74; }
  return yy;
}
const palace: Record<string, Draw> = {
  halls(a, r) { hall(a, r, -20, -4.6, 13, 2); hall(a, r, 22.5, -3.8, 15, 3); hall(a, r, -38, -2, 14, 3); cloudBank(a, r, (x) => valley(x, 8, -8, 10, 30) - 0.6, 2.6, 0.62); },
  // jade gates to fly through
  gate(a, r) {
    for (const s of [-1, 1]) for (const [x, w, h] of [[10.8, 1.25, 25], [17.8, 1.1, 21]] as const) { a.fill(rect(s * x - w / 2, FLOOR - 1, w, h), [-9, 8, 0.15, 0.7]); a.stroke(P((p) => { for (let i = 0; i <= 60; i++) { const k = i / 60, y = -10 + k * (h - 8), u = s * x + Math.sin(k * 21) * w * 0.62; i ? p.lineTo(u, y) : p.moveTo(u, y); } }), w * 0.34, 0.85); a.slit(P((p) => { for (let i = 0; i <= 60; i++) { const k = i / 60, y = -10 + k * (h - 8), u = s * x + Math.sin(k * 21) * w * 0.62 + 0.22; i ? p.lineTo(u, y) : p.moveTo(u, y); } }), 0.05); }
    a.fill(rect(-18.6, 6.0, 37.2, 0.8), 0.7); a.fill(rect(-11.6, 8.0, 23.2, 0.8), 0.7); for (let i = 0; i < 7; i++) { const x = -9.6 + i * 3.2; a.cut(ribbon(spiralPts(x, 7.4, 0.5, 0.1, i % 2 ? 0 : Math.PI, 1.3, 24), () => 0.10)); a.glass(circle(x + 1.6, 7.4, 0.36), 0.9); a.stroke(circle(x + 1.6, 7.4, 0.42), 0.12, 0.8); }
    roof(a, 0, 9.1, 25, 2.6); for (const s of [-1, 1]) roof(a, s * 14.4, 7.0, 9.4, 1.7, { horns: false }); cloudBank(a, r, (x) => valley(x, 9, -8.4, 8, 30) - 0.6, 2.2, 0.6, 10);
  },
  // floating mountains
  isles(a, r) {
    for (const [x, y, w] of [[-18.5, 0.2, 11], [21, 2.0, 13], [-36, 5.5, 15], [39, 7, 14]] as const) { a.fill(P((p) => { p.moveTo(x - w * 0.55, y); p.quadraticCurveTo(x, y + w * 0.06, x + w * 0.55, y); p.quadraticCurveTo(x + w * 0.30, y - w * 0.18, x + w * 0.16, y - w * 0.40); p.quadraticCurveTo(x + w * 0.04, y - w * 0.42, x - w * 0.03, y - w * 0.66); p.quadraticCurveTo(x - w * 0.16, y - w * 0.34, x - w * 0.30, y - w * 0.24); p.closePath(); }), [y - w * 0.6, y, 0.05, 0.7]); for (let i = 1; i < 5; i++) a.line(curve([[x - w * 0.40 + i * 0.5, y - w * 0.07 * i], [x, y - w * 0.11 * i], [x + w * 0.38 - i * 0.5, y - w * 0.07 * i]]), 0.06, 0.7); pagoda(a, r, x + w * 0.10, y + w * 0.02, w * 0.30, 3); pine(a, r, x - w * 0.28, y, w * 0.42, { pads: 6 }); pine(a, r, x + w * 0.40, y, w * 0.28, { pads: 5, lean: 0.4 }); cloud(a, x - w * 0.2, y - w * 0.52, w * 0.13, { heads: 3, shade: 0.7 }); }
    cloudBank(a, r, (x) => valley(x, 9, -10, 4, 34), 2.8, 0.55, 8);
  },
  // sea of clouds
  clouds(a, r) { cloudBank(a, r, (x) => valley(x, 8, -8.6, 13, 30), 3.4, 0.66, 9); for (const [x, y, s, f] of [[-15, 1.4, 1.6, false], [16.5, 3.4, 1.8, true], [-27, 7.6, 2.4, false], [29, 9.4, 2.4, true]] as const) cloud(a, x, y, s, { flip: f, tail: 4.6, heads: 3, shade: 0.7 }); },
};

/* ------------------------------------------------------------- 五更 · 破晓 */
const bird = (a: Art, x: number, y: number, s: number, an = 0) => a.at(x, y, an, s, () => { a.fill(P((p) => { p.moveTo(-1.5, 0.45); p.quadraticCurveTo(-0.7, 0.62, 0, 0); p.quadraticCurveTo(0.7, 0.62, 1.5, 0.45); p.quadraticCurveTo(0.8, 0.30, 0.10, -0.20); p.quadraticCurveTo(0, -0.3, -0.10, -0.20); p.quadraticCurveTo(-0.8, 0.30, -1.5, 0.45); }), 0.8); });
function blossomTree(a: Art, r: Rand, x: number, y: number, h: number, lean: number) {
  const limb = (px: number, py: number, an: number, l: number, w: number, d: number): void => { const pts = sample(8, (k) => { const q = an + Math.sin(k * 3 + px) * 0.24; return [px + Math.cos(q) * l * k, py + Math.sin(q) * l * k] as Pt; }); a.fill(ribbon(pts, (k) => w * (1 - 0.45 * k)), 0.4); const e = pts[8]; if (d > 0) for (let i = 0; i < (d > 2 ? 3 : 2); i++) limb(...(pts[d > 2 && i === 2 ? 5 : 8]), an + (i === 0 ? -0.5 : i === 1 ? 0.45 : -0.9) * (0.8 + 0.5 * r()), l * (0.62 + 0.18 * r()), w * 0.55, d - 1); if (d < 3) for (let i = 0; i < 3; i++) { const bx = e[0] + (r() - 0.5) * l * 0.8, by = e[1] + (r() - 0.5) * l * 0.8, s = h * (0.022 + 0.022 * r()); for (let j = 0; j < 5; j++) a.fill(petal(bx, by, s * 1.5, s * 1.1, j * TAU / 5 + bx), 0.95); a.cut(circle(bx, by, s * 0.22)); } };
  limb(x, y, Math.PI / 2 + lean, h * 0.34, h * 0.055, 4);
}
const daybreak: Record<string, Draw> = {
  hills(a, r) { land(a, (x) => valley(x, 9, -8.2, 11, 26) + Math.sin(x * 0.24) * 0.9, [-12, 6, 0.1, 0.7]); for (const [x, y, w, h] of [[-36, -5, 25, 19], [-22, -7, 16, 11], [35, -5, 26, 21], [22, -7, 15, 12]] as const) peak(a, r, x, y, w, h, { rings: 7 }); for (const [x, y, s] of [[-13, 5, 1], [-10.6, 6.2, 0.7], [-15.4, 6.6, 0.8], [14.5, 7.2, 0.9], [17, 6, 0.7]] as const) bird(a, x, y, s, 0.1 * s); },
  blossom(a, r) { land(a, (x) => valley(x, 8.5, -7.8, 11, 26) + Math.sin(x * 0.36 + 1) * 0.5, [-12, 6, 0.1, 0.7]); for (const [x, h, l] of [[-15.5, 13, -0.25], [17, 14.5, 0.2], [-29, 17, 0.15], [32, 18, -0.15]] as const) blossomTree(a, r, x, valley(x, 8.5, -8.2, 11, 26), h, l); },
  village(a, r) { land(a, (x) => valley(x, 8.5, -7.9, 9, 28) + Math.sin(x * 0.31) * 0.5, [-12, 4, 0.1, 0.6]); for (const [x, y, w] of [[-14.6, -5.2, 5], [-22.5, -3.4, 6.5], [15.6, -5.0, 5.4], [25, -2.8, 7]] as const) { a.fill(rect(x - w * 0.42, y - 1, w * 0.84, w * 0.34 + 1), 0.5); lattice(a, r, x - w * 0.14, y + 0.1, w * 0.28, w * 0.26, 0.08, 0, 0.8); roof(a, x, y + w * 0.33, w * 1.15, w * 0.30, { horns: false }); for (let i = 0; i < 3; i++) a.fill(ribbon(sample(14, (k) => [x + w * 0.24 + Math.sin(k * 5 + i) * 0.4 * k + k * 1.6, y + w * 0.6 + k * (3.4 + i * 1.2)]), (k) => (0.34 - 0.08 * i) * Math.sin(Math.PI * Math.min(1, k + 0.12)) * 0.6 + 0.02), 0.9); } pine(a, r, -31, -1, 10, { pads: 7 }); pine(a, r, 35, 0, 11, { pads: 7 }); },
  haze(a, r) { land(a, (x) => valley(x, 9, -9.8, 7, 30), [-14, 0, 0.1, 0.6]); for (const [x, y, s, f] of [[-19, -4, 3, false], [20, -3.6, 3.1, true], [-32, 0.6, 4, true], [33, 1.2, 4.2, false], [-13, -6.4, 1.8, true], [13.4, -6.4, 1.9, false]] as const) cloud(a, x, y, s, { flip: f, tail: 3.8, heads: 3, shade: 0.8 }); void r; },
};

/** the curtain's own cutting, in units of ten: long clouds drifting across the night */
const skies: Draw[] = [
  (a, r) => {
    const C: [number, number, number, boolean, number, number][] = [[-6.3, 4.6, 0.62, false, 3, 6], [5.2, 5.5, 0.72, true, 3, 6.5], [9.6, 3.1, 0.5, false, 2, 5], [-10.8, 2.4, 0.55, true, 3, 5], [1.2, 6.9, 0.45, false, 2, 6], [3.6, 2.35, 0.34, false, 2, 5], [-3.2, 1.45, 0.30, true, 2, 5], [12.6, 6.4, 0.6, true, 3, 5], [-12.8, 6.6, 0.6, false, 3, 5]];
    for (const [x, y, s, f, h, t] of C) cloud(a, x, y, s, { flip: f, heads: h, tail: t, shade: 0.6 });
    for (let i = 0; i < 16; i++) { const x = (r() - 0.5) * 26, y = 0.9 + r() * 6.4, L = 1.2 + r() * 2.4; a.fill(ribbon(sample(10, (k) => [x + L * k, y + 0.06 * Math.sin(k * 6 + i)]), (k) => 0.055 * Math.sin(Math.PI * k) + 0.004), 0.5); }
  },
  // ripples of light seen from below the surface
  (a, r) => { for (let j = 0; j < 17; j++) { const y = -0.4 + j * 0.52, n = 3 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const x = -14.4 + (i + r()) * 29 / n, L = 1.8 + r() * 3.6, ph = r() * 6; a.fill(ribbon(sample(16, (k) => [x + L * k, y + 0.13 * Math.sin(k * 9 + ph)]), (k) => (0.05 + 0.012 * j) * Math.sin(Math.PI * k) + 0.004), 0.35 + 0.03 * j); } } for (const [x, y, s, f] of [[-7.6, 6.2, 0.5, false], [6.4, 6.6, 0.56, true], [11.4, 4.6, 0.42, true]] as const) cloud(a, x, y, s, { flip: f, heads: 3, tail: 5, shade: 0.55 }); },
  // a sky full of small paper lamps
  (a, r) => { for (let i = 0; i < 46; i++) { const x = (r() - 0.5) * 28, y = 0.7 + Math.pow(r(), 0.8) * 6.6, s = 0.12 + 0.20 * r(); a.fill(P((p) => { p.moveTo(x - s * 0.5, y - s * 0.7); p.quadraticCurveTo(x - s * 1.05, y + s * 0.5, x, y + s); p.quadraticCurveTo(x + s * 1.05, y + s * 0.5, x + s * 0.5, y - s * 0.7); p.closePath(); }), 1); a.cut(ellipse(x, y - s * 0.45, s * 0.22, s * 0.14)); } for (const [x, y, s, f] of [[-9, 6.6, 0.5, false], [8.4, 6.9, 0.55, true]] as const) cloud(a, x, y, s, { flip: f, heads: 2, tail: 4, shade: 0.5 }); },
  // rings of heaven around the darkened moon
  (a, r) => { const cx = 0, cy = 3.3; for (let i = 0; i < 6; i++) { const R = 2.7 + i * 1.32, n = 5 + i * 2; for (let j = 0; j < n; j++) { const a0 = (j + r() * 0.4) * TAU / n, w = TAU / n * (0.45 + 0.35 * r()); a.fill(ribbon(sample(22, (k) => [cx + Math.cos(a0 + w * k) * R, cy + Math.sin(a0 + w * k) * R]), (k) => 0.10 * Math.sin(Math.PI * k) + 0.006), 0.7 - 0.07 * i); } } for (const [x, y, s, f] of [[-9.6, 1.6, 0.8, false], [9.8, 1.9, 0.85, true], [-5.6, 7.4, 0.5, true], [5.4, 7.2, 0.5, false]] as const) cloud(a, x, y, s, { flip: f, heads: 3, tail: 5, shade: 0.6 }); },
  // long morning clouds
  (a, r) => { for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * 29, y = 0.2 + r() * 5.8, L = 2.4 + r() * 4.5; a.fill(ribbon(sample(14, (k) => [x + L * (k - 0.5), y + 0.10 * Math.sin(k * 5 + i)]), (k) => (0.12 + 0.12 * r()) * Math.sin(Math.PI * k) + 0.006), 0.8); } for (const [x, y, s, f] of [[-8.4, 4.8, 0.7, false], [7.6, 5.4, 0.75, true]] as const) cloud(a, x, y, s, { flip: f, heads: 3, tail: 6, shade: 0.8 }); },
];

function moonArt(b: SdfBaker): THREE.WebGLRenderTarget {
  const a = new Art(-1, -1, 2, 2, 256), r = rand(5);
  a.fill(rect(-1, -1, 2, 2), 0);
  // osmanthus tree and the hare that pounds the elixir
  const S = 1;
  a.shade(ribbon(sample(14, (k) => [0.34 - 0.10 * Math.sin(k * 3), -0.62 + k * 0.95]), (k) => 0.11 * (1 - k) + 0.035), S);
  for (const [x, y, q] of [[0.30, 0.42, 0.27], [0.06, 0.34, 0.20], [0.52, 0.28, 0.20], [0.18, 0.60, 0.20], [0.44, 0.56, 0.18], [-0.08, 0.50, 0.13]] as const) for (let i = 0; i < 16; i++) { const an = r() * TAU, d = Math.sqrt(r()) * q; a.shade(ellipse(x + Math.cos(an) * d, y + Math.sin(an) * d, 0.055, 0.03, an), S); }
  a.shade(ellipse(-0.30, -0.36, 0.17, 0.21, 0.2), S); a.shade(ellipse(-0.20, -0.11, 0.10, 0.095, 0.3), S);
  a.shade(ellipse(-0.27, 0.09, 0.034, 0.15, 0.16), S); a.shade(ellipse(-0.17, 0.09, 0.034, 0.15, -0.14), S); a.shade(ellipse(-0.42, -0.53, 0.12, 0.06, 0.1), S); a.shade(circle(-0.47, -0.42, 0.05), S);
  a.shade(ribbon([[-0.18, -0.24], [-0.06, -0.21], [0.02, -0.15]], () => 0.05), S); a.shade(ribbon([[0.02, 0.10], [0.03, -0.42]], (k) => 0.028 + (k > 0.7 ? 0.05 : 0)), S); a.shade(poly([[-0.09, -0.40], [0.15, -0.40], [0.11, -0.62], [-0.05, -0.62]]), S);
  a.shade(ellipse(0, -0.72, 0.62, 0.10), S);
  return b.bake(a);
}

/** the sun and the three-legged golden crow that lives in it */
function sunArt(b: SdfBaker): THREE.WebGLRenderTarget {
  const a = new Art(-1, -1, 2, 2, 256), S = 1; a.fill(rect(-1, -1, 2, 2), 0);
  for (const d of [-1, 1]) for (let i = 0; i < 8; i++) { const an = 0.02 + i * 0.17, L = 0.74 - Math.abs(i - 2.4) * 0.055, x0 = d * (0.07 + 0.012 * i), y0 = 0.06 - i * 0.012; a.shade(ribbon(sample(12, (k) => [x0 + d * Math.cos(an + 0.35 * k * k) * L * k, y0 + Math.sin(an + 0.35 * k * k) * L * k * 0.92]), (k) => 0.105 * Math.sin(Math.PI * Math.min(1, 0.22 + 0.78 * k)) + 0.006), S); }
  a.shade(ellipse(0, -0.02, 0.115, 0.23), S); a.shade(circle(0.0, 0.27, 0.092), S); a.shade(poly([[0.05, 0.31], [0.21, 0.27], [0.05, 0.23]]), S);
  for (let i = 0; i < 3; i++) a.shade(ribbon(sample(10, (k) => [-0.02 + i * 0.02 - 0.05 * Math.sin(k * 5 + i), 0.34 + k * (0.17 + 0.03 * i)]), (k) => 0.035 * (1 - k) + 0.006), S);
  for (let i = -2; i <= 2; i++) a.shade(ribbon(sample(12, (k) => [i * 0.035 + i * 0.15 * k * k, -0.18 - k * (0.50 - Math.abs(i) * 0.05)]), (k) => 0.075 * Math.sin(Math.PI * Math.min(1, 0.25 + 0.75 * k)) + 0.006), S);
  for (const x of [-0.11, 0, 0.11]) { const y = -0.50; a.shade(ribbon([[x * 0.6, -0.2], [x * 1.5, -0.36], [x * 1.7, y]], () => 0.026), S); for (const q of [-0.6, 0, 0.6]) a.shade(ribbon([[x * 1.7, y], [x * 1.7 + Math.sin(q) * 0.08, y - Math.cos(q) * 0.08]], (k) => 0.024 * (1 - k * 0.6)), S); }
  return b.bake(a);
}

const STAGES: { palette: Palette; draws: Record<string, Draw>; order: number[]; jitter: number }[] = [
  {
    palette: { zenith: 0x060a26, horizon: 0x2c3f86, glow: 0xe8b98a, far: 0x4a62b0, mid: 0x14205c, near: 0x03051a, rim: 0xffd6a0, line: 0xd9b888, glassA: 0xffb347, glassB: 0xff7a3c, light: 0xffc36b, moon: { x: -0.20, y: 0.20, r: 0.11, color: 0xffecc6 } },
    draws: pineMountain, order: [0, 2, 1, 4, 2, 0, 3], jitter: 3,
  },
  {
    palette: { zenith: 0x021c26, horizon: 0x17707a, glow: 0x9fe8cf, far: 0x3a9a98, mid: 0x0b4450, near: 0x020f16, rim: 0xbff5dc, line: 0x9fe0cc, glassA: 0xffb45c, glassB: 0xff7a66, light: 0xa8ffe2, moon: { x: 0.16, y: 0.21, r: 0.095, color: 0xdcfff0 } },
    draws: deepWater, order: [0, 1, 4, 2, 0, 3, 1, 2], jitter: 2,
  },
  {
    palette: { zenith: 0x1c0a26, horizon: 0x8c2c38, glow: 0xffb070, far: 0xa8484a, mid: 0x4a1430, near: 0x12040f, rim: 0xffc27a, line: 0xf0a860, glassA: 0xb86a16, glassB: 0xa83312, light: 0xffb24d, moon: { x: -0.05, y: 0.245, r: 0.075, color: 0xffd9a0 } },
    draws: lanternStreet, order: [0, 1, 3, 0, 2, 1], jitter: 0.6,
  },
  {
    palette: { zenith: 0x07040f, horizon: 0x3a2a72, glow: 0xc9a7ff, far: 0x7a68b8, mid: 0x261c56, near: 0x07050f, rim: 0xffe2a0, line: 0xe8c878, glassA: 0xffd873, glassB: 0xffa040, light: 0xffe6a8, moon: { x: 0, y: 0.22, r: 0.135, color: 0xfff0cc } },
    draws: palace, order: [0, 3, 2, 1, 3, 0, 2], jitter: 1,
  },
  {
    palette: { zenith: 0x5a5aa8, horizon: 0xffa97a, glow: 0xffe0a8, far: 0xf0a08c, mid: 0x8a3c66, near: 0x1a0a26, rim: 0xfff0cf, line: 0xffe2b8, glassA: 0xffd27a, glassB: 0xffb060, light: 0xfff2cf, moon: { x: 0, y: 0.05, r: 0.115, color: 0xffb873, gain: 1.7 } },
    draws: daybreak, order: [0, 3, 1, 2, 3], jitter: 2,
  },
];

/** cutting a watch takes about half a second, so it comes as a list of small jobs that can be spread over frames */
export function sceneryJobs(b: SdfBaker, stage: number, ppu = PPU.high, only?: string): { jobs: (() => void)[]; result: Scenery } {
  const n = stage % STAGES.length, S = STAGES[n], targets: THREE.WebGLRenderTarget[] = []; const keep = (t: THREE.WebGLRenderTarget) => { targets.push(t); return t.texture; };
  const result: Scenery = { palette: S.palette, designs: [], moon: null!, sky: null!, order: only ? [0] : S.order, dispose: () => targets.forEach((t) => t.dispose()) };
  const jobs = Object.entries(S.draws).filter(([k]) => !only || k === only).map(([, draw], i) => () => { const a = new Art(SHEET.x, SHEET.y, SHEET.w, SHEET.h, ppu); draw(a, rand(stage * 100 + i + 1)); result.designs[i] = { art: keep(b.bake(a)), jitter: S.jitter }; });
  jobs.push(() => { const sky = new Art(CURTAIN.x / 10, CURTAIN.y / 10, CURTAIN.w / 10, CURTAIN.h / 10, 2048 / (CURTAIN.w / 10)); skies[n](sky, rand(stage + 77)); result.sky = keep(b.bake(sky)); });
  jobs.push(() => { result.moon = keep(n === 4 ? sunArt(b) : moonArt(b)); });
  return { jobs, result };
}
export function buildScenery(b: SdfBaker, stage: number, ppu = PPU.high, only?: string): Scenery { const s = sceneryJobs(b, stage, ppu, only); s.jobs.forEach((j) => j()); return s.result; }
export const paletteOf = (stage: number) => STAGES[stage % STAGES.length].palette;
void wavePts;

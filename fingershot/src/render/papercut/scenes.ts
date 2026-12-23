/** The five watches of the night, as piles of cut paper. */
import type { SdfBaker } from './sdf';
import type { Palette } from '../sheets';
import type * as THREE from 'three';
import { Art, P, TAU, circle, crescent, curve, ellipse, petal, poly, rand, rect, ribbon, sample, type Pt, type Rand } from './art';
import { FLOOR, cloud, land, pagoda, peak, pine, needlePad, reeds, roof, valley } from './motifs';
import { CURTAIN, SHEET } from '../sheets';

export interface Design { art: THREE.Texture; jitter: number; }
export interface Scenery { palette: Palette; designs: Design[]; moon: THREE.Texture; sky: THREE.Texture; order: number[]; }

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

/** the curtain's own cutting, in units of ten: long clouds drifting across the night */
const skies: Draw[] = [
  (a, r) => {
    const C: [number, number, number, boolean, number, number][] = [[-6.3, 4.6, 0.62, false, 3, 6], [5.2, 5.5, 0.72, true, 3, 6.5], [9.6, 3.1, 0.5, false, 2, 5], [-10.8, 2.4, 0.55, true, 3, 5], [1.2, 6.9, 0.45, false, 2, 6], [3.6, 2.35, 0.34, false, 2, 5], [-3.2, 1.45, 0.30, true, 2, 5], [12.6, 6.4, 0.6, true, 3, 5], [-12.8, 6.6, 0.6, false, 3, 5]];
    for (const [x, y, s, f, h, t] of C) cloud(a, x, y, s, { flip: f, heads: h, tail: t, shade: 0.6 });
    for (let i = 0; i < 16; i++) { const x = (r() - 0.5) * 26, y = 0.9 + r() * 6.4, L = 1.2 + r() * 2.4; a.fill(ribbon(sample(10, (k) => [x + L * k, y + 0.06 * Math.sin(k * 6 + i)]), (k) => 0.055 * Math.sin(Math.PI * k) + 0.004), 0.5); }
  },
];

function moonArt(b: SdfBaker) {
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
  return b.bake(a).texture;
}

const STAGES: { palette: Palette; draws: Record<string, Draw>; order: number[]; jitter: number }[] = [
  {
    palette: { zenith: 0x060a26, horizon: 0x2c3f86, glow: 0xe8b98a, far: 0x4a62b0, mid: 0x14205c, near: 0x03051a, rim: 0xffd6a0, line: 0xd9b888, glassA: 0xffb347, glassB: 0xff7a3c, light: 0xffc36b, moon: { x: -0.20, y: 0.20, r: 0.11, color: 0xffecc6 } },
    draws: pineMountain, order: [0, 2, 1, 4, 2, 0, 3], jitter: 3,
  },
];

export function buildScenery(b: SdfBaker, stage: number, ppu = PPU.high, only?: string): Scenery {
  const S = STAGES[stage % STAGES.length];
  const designs = Object.entries(S.draws).filter(([n]) => !only || n === only).map(([, draw], i) => { const a = new Art(SHEET.x, SHEET.y, SHEET.w, SHEET.h, ppu); draw(a, rand(stage * 100 + i + 1)); return { art: b.bake(a).texture, jitter: S.jitter }; });
  const sky = new Art(CURTAIN.x / 10, CURTAIN.y / 10, CURTAIN.w / 10, CURTAIN.h / 10, 2048 / (CURTAIN.w / 10)); skies[stage % skies.length](sky, rand(stage + 77));
  return { palette: S.palette, designs, moon: moonArt(b), sky: b.bake(sky).texture, order: only ? [0] : S.order };
}
void FLOOR; void crescent; void curve; void petal; void P; void needlePad; void reeds; void roof; void ([] as Pt[]);

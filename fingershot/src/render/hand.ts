/**
 * The player's own hand as a shadow puppet: palm, fifteen finger pieces and a cuff on golden
 * rivets, placed on the 21 joints the camera sees. If the tracking is off, you see it at once.
 */
import { Frame, type Paint, type Puppets } from './sprites';
import type { V2 } from '../vision/handmath';

const mm = (a: number[][]): V2[] => a.map(([x, y]) => [x / 1000, y / 1000]);
/** typical hand shapes, measured; used with the mouse and as the seed before the camera sees a hand */
export const SHAPES = {
  gun: mm([[0,0],[-27,10],[-46,26],[-62,37],[-77,45],[-22,50],[-26,73],[-28,91],[-29,106],[-3,48],[-21,31],[-21,15],[-16,10],[11,36],[-6,13],[-6,2],[-1,1],[21,21],[10,1],[10,-7],[14,-8]]),
  fire: mm([[0,0],[-27,11],[-39,31],[-38,49],[-41,67],[-21,52],[-25,73],[-29,89],[-31,104],[-3,51],[-22,30],[-22,13],[-17,8],[11,39],[-8,13],[-7,1],[-3,1],[21,24],[8,1],[9,-8],[13,-7]]),
  sword: mm([[0,0],[-33,6],[-52,21],[-57,32],[-45,37],[-29,60],[-33,88],[-35,106],[-35,123],[-9,58],[-9,84],[-11,106],[-13,126],[5,45],[-6,30],[-9,14],[-9,10],[14,29],[3,8],[6,-3],[14,0]]),
  palm: mm([[0,0],[-36,10],[-60,26],[-83,33],[-105,35],[-26,76],[-20,110],[-14,131],[-9,148],[-6,75],[1,114],[5,139],[9,160],[13,68],[21,104],[26,125],[31,143],[31,59],[38,86],[43,102],[48,116]]),
  fist: mm([[0,0],[-16,5],[-14,19],[12,27],[39,25],[-19,61],[1,52],[6,35],[2,30],[1,60],[23,50],[25,31],[22,26],[20,54],[37,42],[34,26],[27,25],[33,49],[44,38],[45,27],[43,25]]),
};
/** where the same joints sit on the drawn palm */
const ANCHOR: [number, V2, number][] = [[0, [0, 0], 2], [5, [0.31, 1.0], 1.5], [9, [0.09, 1.05], 1], [13, [-0.135, 1.01], 1], [17, [-0.35, 0.90], 1.4], [1, [0.27, 0.22], 0.5]];

export class PuppetHand {
  /** joints relative to the wrist, smoothed */
  joints: V2[] = SHAPES.gun.map((p) => [...p] as V2);
  private goal: V2[] = SHAPES.gun.map((p) => [...p] as V2);
  /** fingertip on the play plane after the last draw */
  tip: V2 = [0, 0]; root: V2 = [0, 0];
  mirror = 1;
  kick = 0;

  set(pts: V2[]) { const [wx, wy] = pts[0]; for (let i = 0; i < 21; i++) this.goal[i] = [(pts[i][0] - wx) * this.mirror, pts[i][1] - wy]; }
  shape(a: V2[], b: V2[], k: number) { for (let i = 0; i < 21; i++) this.goal[i] = [a[i][0] + (b[i][0] - a[i][0]) * k, a[i][1] + (b[i][1] - a[i][1]) * k]; }
  update(dt: number, tau = 0.035) { const k = 1 - Math.exp(-dt / tau); for (let i = 0; i < 21; i++) { this.joints[i][0] += (this.goal[i][0] - this.joints[i][0]) * k; this.joints[i][1] += (this.goal[i][1] - this.joints[i][1]) * k; } this.kick *= Math.exp(-dt * 13); }

  /** the knuckle of the index finger is pinned to (x, y); scale in play units per metre */
  draw(P: Puppets, x: number, y: number, scale: number, rot: number, p: Paint, tipGlow = 0) {
    const J = this.joints, base = J[5], c = Math.cos(rot), s = Math.sin(rot), m = this.mirror;
    const at = (i: number): V2 => { const u = (J[i][0] - base[0]) * scale * m, v = (J[i][1] - base[1]) * scale; return [x + u * c - v * s, y + u * s + v * c]; };
    const Q = J.map((_, i) => at(i)); this.tip = Q[8]; this.root = Q[0];
    // least squares affine fit of the drawn palm onto the joints, softened so that it never collapses to a line
    let W = 0, mx = 0, my = 0, ux = 0, uy = 0; for (const [i, a, w] of ANCHOR) { W += w; mx += a[0] * w; my += a[1] * w; ux += Q[i][0] * w; uy += Q[i][1] * w; } mx /= W; my /= W; ux /= W; uy /= W;
    let xx = 1e-6, xy = 0, yy = 1e-6, X0 = 0, X1 = 0, Y0 = 0, Y1 = 0; for (const [i, a, w] of ANCHOR) { const px = a[0] - mx, py = a[1] - my, qx = Q[i][0] - ux, qy = Q[i][1] - uy; xx += w * px * px; xy += w * px * py; yy += w * py * py; X0 += w * px * qx; X1 += w * py * qx; Y0 += w * px * qy; Y1 += w * py * qy; }
    const D = xx * yy - xy * xy; let A = (X0 * yy - X1 * xy) / D, B = (Y0 * yy - Y1 * xy) / D, Cc = (X1 * xx - X0 * xy) / D, Dd = (Y1 * xx - Y0 * xy) / D;
    const unit = 0.082 * scale, l1 = Math.hypot(A, B), l2 = Math.hypot(Cc, Dd); const grow = (l: number, min: number) => (l < min ? min / Math.max(l, 1e-4) : 1); const g1 = Math.min(3, grow(l1, unit * 0.62)), g2 = Math.min(3, grow(l2, unit * 0.62)); A *= g1; B *= g1; Cc *= g2; Dd *= g2;
    const palm = new Frame(A, B, Cc, Dd, ux - A * mx - Cc * my, uy - B * mx - Dd * my);
    const side = Math.sign(A * Dd - B * Cc) || 1;
    const bone = (n: string, i: number, j: number, wide: number, dim: number) => { const a = Q[i], b = Q[j], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.max(Math.hypot(dx, dy), unit * 0.10), r = Math.atan2(dy, dx) - Math.PI / 2; P.piece(n, Frame.at(a[0], a[1], r, wide * unit * side, L * 1.04), { ...p, r: p.r * dim, g: p.g * dim, b: p.b * dim }); };
    const finger = (f: number, wide: number, dim: number) => { bone('bone3', f + 2, f + 3, wide * 0.90, dim); bone('bone2', f + 1, f + 2, wide * 0.98, dim); bone('bone1', f, f + 1, wide * 1.06, dim); };
    finger(17, 0.50, 0.55); finger(13, 0.55, 0.66); finger(9, 0.57, 0.78);
    P.piece('palm', palm, p);
    // the cuff follows the forearm, which is the line from the knuckles through the wrist, pulled towards the edge of the screen
    const k9 = Q[9], w0 = Q[0]; let ang = Math.atan2(k9[1] - w0[1], k9[0] - w0[0]) - Math.PI / 2; ang = ang * 0.45 + 0.10 * -m; P.piece('cuff', Frame.at(w0[0], w0[1], ang, unit * 1.15 * side, unit * 1.35), { ...p, r: p.r * 0.42, g: p.g * 0.30, b: p.b * 0.75 });
    bone('bone3', 7, 8, 0.54, 1.05 + tipGlow * 1.1); bone('bone2', 6, 7, 0.58, 1.02 + tipGlow * 0.4); bone('bone1', 5, 6, 0.62, 1);
    bone('bone3', 3, 4, 0.60, 1.08); bone('bone2', 2, 3, 0.66, 1.04); bone('bone1', 1, 2, 0.78, 0.94);
  }
}
